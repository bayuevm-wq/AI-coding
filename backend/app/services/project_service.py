import asyncio
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Dict, Set, Any
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging import logger
from app.core.security import validate_project_path
from app.models.project import Project, IndexingJob
from app.models.file import FileMetadata, FileChunk
from app.indexing.engine import IndexingEngine
from app.embeddings.pipeline import get_embedding_pipeline
from app.websocket.manager import ws_manager

class ProjectService:
    def __init__(self):
        self.engine = IndexingEngine()
        self.pipeline = get_embedding_pipeline()

    async def get_project_status(self, db: AsyncSession, project_id: int) -> Dict[str, Any]:
        """Gets indexing status and file counts for a project."""
        stmt = select(Project).where(Project.id == project_id)
        res = await db.execute(stmt)
        project = res.scalar_one_or_none()
        if not project:
            return {"error": "Project not found"}

        # Get file count
        files_stmt = select(FileMetadata).where(FileMetadata.project_id == project_id)
        files_res = await db.execute(files_stmt)
        file_count = len(files_res.scalars().all())

        # Get latest job
        job_stmt = (
            select(IndexingJob)
            .where(IndexingJob.project_id == project_id)
            .order_by(IndexingJob.started_at.desc())
            .limit(1)
        )
        job_res = await db.execute(job_stmt)
        latest_job = job_res.scalar_one_or_none()

        return {
            "project_id": project.id,
            "name": project.name,
            "path": project.path,
            "file_count": file_count,
            "last_indexed_at": project.last_indexed_at,
            "latest_job": {
                "id": latest_job.id,
                "status": latest_job.status,
                "progress": latest_job.progress,
                "processed_files": latest_job.processed_files,
                "total_files": latest_job.total_files,
                "error_message": latest_job.error_message,
                "started_at": latest_job.started_at,
                "completed_at": latest_job.completed_at
            } if latest_job else None
        }

    async def index_project(self, db_session_maker, project_id: int, job_id: str):
        """
        Background worker task. Performs incremental scanning, parses files,
        generates embeddings, updates DB, and broadcasts progress updates.
        """
        # We instantiate a fresh AsyncSession specifically for this background coroutine
        async with db_session_maker() as db:
            # 1. Fetch project and job records
            project_stmt = select(Project).where(Project.id == project_id)
            project_res = await db.execute(project_stmt)
            project = project_res.scalar_one_or_none()

            job_stmt = select(IndexingJob).where(IndexingJob.id == job_id)
            job_res = await db.execute(job_stmt)
            job = job_res.scalar_one_or_none()

            if not project or not job:
                logger.error(f"Project {project_id} or Job {job_id} missing. Indexing aborted.")
                return

            try:
                logger.info(f"Starting indexing for project: {project.name} (Job: {job.id})")
                job.status = "running"
                await db.commit()

                # Validate project path
                project_root = Path(project.path).resolve()
                
                # 2. Scan project folders for supported files
                disk_files = self.engine.scan_project(str(project_root))
                total_files = len(disk_files)
                job.total_files = total_files
                await db.commit()

                # 3. Initialize/Fetch Vector Store Collection
                collection_name = self.pipeline.get_collection_name(project.path)
                await self.pipeline.initialize_store(collection_name)

                # 4. Fetch existing database file records to perform incremental diffing
                existing_files_stmt = select(FileMetadata).where(FileMetadata.project_id == project_id)
                existing_files_res = await db.execute(existing_files_stmt)
                db_files = {f.file_path: f for f in existing_files_res.scalars().all()}

                # Determine relative path sets to identify modifications & deletions
                active_rel_paths = set()
                files_to_process: List[Path] = []

                for file_path in disk_files:
                    rel_path = str(file_path.relative_to(project_root)).replace("\\", "/")
                    active_rel_paths.add(rel_path)
                    
                    # Compute hash and compare
                    file_hash = self.engine.compute_sha256(file_path)
                    
                    if rel_path in db_files:
                        db_file = db_files[rel_path]
                        if db_file.file_hash != file_hash:
                            files_to_process.append(file_path)  # Modified
                    else:
                        files_to_process.append(file_path)  # New

                # 5. Handle Deleted Files (files in DB but not on disk)
                deleted_db_files = await self.engine.detect_deletions(db, project_id, active_rel_paths)
                for del_file in deleted_db_files:
                    # Query all chunks belonging to deleted file to purge from Vector DB
                    chunks_stmt = select(FileChunk).where(FileChunk.file_metadata_id == del_file.id)
                    chunks_res = await db.execute(chunks_stmt)
                    await self.pipeline.delete_file_embeddings(collection_name, chunks_res.scalars().all())
                
                # Delete files from SQLite/PostgreSQL
                for del_file in deleted_db_files:
                    await db.delete(del_file)
                await db.commit()

                # 6. Process New & Modified Files
                total_to_process = len(files_to_process)
                logger.info(f"Incremental scan: {total_to_process} files out of {total_files} require parsing/embedding.")

                # If no files need updates, complete immediately
                if total_to_process == 0:
                    job.status = "completed"
                    job.progress = 100.0
                    job.processed_files = total_files
                    job.completed_at = datetime.now(timezone.utc)
                    project.last_indexed_at = datetime.now(timezone.utc)
                    await db.commit()
                    
                    await ws_manager.broadcast_to_channel("indexing", {
                        "event": "REINDEX_COMPLETED",
                        "project_id": project_id,
                        "processed": total_files,
                        "total": total_files,
                        "progress": 100.0
                    })
                    return

                processed_count = 0
                
                # Loop through files and index them
                for file_path in files_to_process:
                    # Allow graceful task cancellation
                    await asyncio.sleep(0.001)

                    try:
                        db_file, chunk_objects = await self.engine.index_file(
                            db=db,
                            project_id=project_id,
                            file_path=file_path,
                            project_root=project_root
                        )
                        
                        # Generate and save vector embeddings for this file's chunks
                        if chunk_objects:
                            await self.pipeline.embed_chunks(db, project_id, collection_name, chunk_objects)

                        await db.commit()

                    except Exception as fe:
                        logger.error(f"Failed to index file {file_path}: {fe}", exc_info=True)
                        # We continue indexing other files even if one file fails

                    processed_count += 1
                    progress = round((processed_count / total_to_process) * 100.0, 2)
                    
                    # Update job status in DB periodically (e.g. every 5 files or on completion)
                    if processed_count % 5 == 0 or processed_count == total_to_process:
                        job.progress = progress
                        job.processed_files = processed_count
                        await db.commit()

                    # Broadcast progress through WebSocket
                    await ws_manager.broadcast_to_channel("indexing", {
                        "event": "PROGRESS",
                        "project_id": project_id,
                        "processed": processed_count,
                        "total": total_to_process,
                        "progress": progress,
                        "current_file": str(file_path.name)
                    })

                # 7. Finalize Job
                job.status = "completed"
                job.progress = 100.0
                job.completed_at = datetime.now(timezone.utc)
                project.last_indexed_at = datetime.now(timezone.utc)
                await db.commit()
                
                await ws_manager.broadcast_to_channel("indexing", {
                    "event": "REINDEX_COMPLETED",
                    "project_id": project_id,
                    "processed": total_to_process,
                    "total": total_to_process,
                    "progress": 100.0
                })

            except asyncio.CancelledError:
                logger.warning(f"Indexing job {job_id} cancelled by user.")
                # Reload job using a new query to avoid state conflicts
                job.status = "stopped"
                job.completed_at = datetime.now(timezone.utc)
                await db.commit()
                
                await ws_manager.broadcast_to_channel("indexing", {
                    "event": "REINDEX_STOPPED",
                    "project_id": project_id,
                    "message": "Indexing stopped by user."
                })
                raise

            except Exception as e:
                logger.error(f"Indexing job {job_id} failed: {e}", exc_info=True)
                job.status = "failed"
                job.error_message = str(e)[:1024]
                job.completed_at = datetime.now(timezone.utc)
                await db.commit()
                
                await ws_manager.broadcast_to_channel("indexing", {
                    "event": "REINDEX_FAILED",
                    "project_id": project_id,
                    "error": str(e)
                })
