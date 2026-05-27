import asyncio
from pathlib import Path
from typing import Dict, Set, Tuple, Any
from watchfiles import awatch, Change
from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.core.config import settings
from app.core.logging import logger
from app.core.security import is_safe_path
from app.indexing.engine import IndexingEngine
from app.embeddings.pipeline import get_embedding_pipeline
from app.websocket.manager import ws_manager
from app.models.project import Project
from app.models.file import FileMetadata, FileChunk

class FileWatcherService:
    def __init__(self):
        self._watch_tasks: Dict[int, asyncio.Task] = {}
        self.engine = IndexingEngine()
        self.pipeline = get_embedding_pipeline()
        self.debounce_sec = settings.WATCH_DEBOUNCE_SEC

    async def start_watching(self, project_id: int, project_path: str, db_session_maker: async_sessionmaker):
        """
        Spawns a background watch loop for a project directory.
        """
        if project_id in self._watch_tasks:
            logger.info(f"Project {project_id} is already being watched. Skipping.")
            return

        task = asyncio.create_task(
            self._watch_loop(project_id, project_path, db_session_maker)
        )
        self._watch_tasks[project_id] = task
        logger.info(f"Started real-time file watcher for project {project_id} at {project_path}")

    def stop_watching(self, project_id: int):
        """
        Cancels the background watch loop for a project.
        """
        task = self._watch_tasks.pop(project_id, None)
        if task:
            task.cancel()
            logger.info(f"Stopped file watcher for project {project_id}")

    async def _watch_loop(self, project_id: int, project_path: str, db_session_maker: async_sessionmaker):
        project_root = Path(project_path).resolve()
        
        # Buffer to accumulate change events during debounce period
        event_buffer: Dict[str, Change] = {}
        buffer_lock = asyncio.Lock()
        
        async def process_buffer():
            """Processes the buffered changes after debounce timeout."""
            await asyncio.sleep(self.debounce_sec)
            async with buffer_lock:
                if not event_buffer:
                    return
                
                # Copy buffer and clear it
                changes = event_buffer.copy()
                event_buffer.clear()

            logger.info(f"Processing {len(changes)} debounced file watcher events for project {project_id}")
            
            async with db_session_maker() as db:
                # Resolve project collection name
                stmt = select(Project).where(Project.id == project_id)
                res = await db.execute(stmt)
                project = res.scalar_one_or_none()
                if not project:
                    logger.error(f"Project {project_id} not found when processing file changes.")
                    return
                collection_name = self.pipeline.get_collection_name(project.path)

                # Process each change
                for file_path_str, change_type in changes.items():
                    file_path = Path(file_path_str).resolve()
                    
                    # Ensure path safety
                    if not is_safe_path(project_root, file_path):
                        continue
                        
                    # Calculate relative path
                    rel_path = str(file_path.relative_to(project_root)).replace("\\", "/")
                    
                    # Ignore path if it matches exclusion rules
                    if self.engine.should_ignore(file_path, project_root):
                        continue
                        
                    ext = file_path.suffix.lower()
                    if ext not in settings.SUPPORTED_EXTENSIONS:
                        continue

                    # Handle Deletions
                    if change_type == Change.deleted:
                        logger.info(f"File watcher detected deletion: {rel_path}")
                        
                        # Find DB file metadata
                        meta_stmt = select(FileMetadata).where(
                            FileMetadata.project_id == project_id,
                            FileMetadata.file_path == rel_path
                        )
                        meta_res = await db.execute(meta_stmt)
                        meta_file = meta_res.scalar_one_or_none()
                        
                        if meta_file:
                            # Fetch chunks to delete vector store records
                            chunks_stmt = select(FileChunk).where(FileChunk.file_metadata_id == meta_file.id)
                            chunks_res = await db.execute(chunks_stmt)
                            await self.pipeline.delete_file_embeddings(collection_name, chunks_res.scalars().all())
                            
                            # Delete from DB
                            await db.delete(meta_file)
                            await db.commit()
                            
                            await ws_manager.broadcast_to_channel("indexing", {
                                "event": "FILE_DELETED",
                                "project_id": project_id,
                                "file_path": rel_path
                            })

                    # Handle Additions or Modifications
                    elif change_type in (Change.added, Change.modified):
                        logger.info(f"File watcher detected change: {rel_path} ({change_type.name})")
                        try:
                            # Re-index metadata and chunk
                            db_file, chunk_objects = await self.engine.index_file(
                                db=db,
                                project_id=project_id,
                                file_path=file_path,
                                project_root=project_root
                            )
                            
                            # Generate and save vector embeddings
                            if chunk_objects:
                                await self.pipeline.embed_chunks(db, project_id, collection_name, chunk_objects)
                                
                            await db.commit()
                            
                            await ws_manager.broadcast_to_channel("indexing", {
                                "event": "FILE_UPDATED" if change_type == Change.modified else "FILE_CREATED",
                                "project_id": project_id,
                                "file_path": rel_path
                            })
                        except Exception as ex:
                            logger.error(f"Error handling file change for {rel_path}: {ex}", exc_info=True)
                            await db.rollback()

        # Inner loop watcher task
        debounce_task = None

        try:
            # awatch yields sets of changes
            async for changes in awatch(str(project_root)):
                async with buffer_lock:
                    for change_type, filepath in changes:
                        event_buffer[filepath] = change_type

                    # Reset debounce timer
                    if debounce_task and not debounce_task.done():
                        debounce_task.cancel()
                    
                    debounce_task = asyncio.create_task(process_buffer())

        except asyncio.CancelledError:
            if debounce_task:
                debounce_task.cancel()
            raise
        except Exception as e:
            logger.error(f"Error in watcher loop for project {project_id}: {e}", exc_info=True)
            # Try to restart watching after a brief delay
            await asyncio.sleep(5)
            # Note: in production, we could hook a restart mechanism.

# Singleton watcher service
watcher_service = FileWatcherService()
