import os
import hashlib
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Set, Tuple, Dict
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.logging import logger
from app.core.security import is_safe_path
from app.models.project import Project, IndexingJob
from app.models.file import FileMetadata, FileChunk
from app.parsers.factory import get_parser_for_file
from app.indexing.chunker import SemanticChunker, CodeChunk

class IndexingEngine:
    def __init__(self):
        self.chunker = SemanticChunker(
            target_chunk_size=1500,
            chunk_overlap=200
        )

    def should_ignore(self, path: Path, project_root: Path) -> bool:
        """
        Determines if a path should be ignored based on settings.EXCLUDE_PATTERNS.
        """
        # Resolve path
        try:
            rel_path = path.relative_to(project_root)
        except ValueError:
            return True

        parts = rel_path.parts
        for part in parts:
            if part in settings.EXCLUDE_PATTERNS:
                return True
            # Ignore hidden files/directories (starting with dot) except when explicitly supported
            if part.startswith(".") and part != ".env":
                return True

        return False

    def scan_project(self, project_path: str) -> List[Path]:
        """
        Recursively scans the project path and returns a list of supported source files.
        """
        root = Path(project_path).resolve()
        files_to_index = []

        for dirpath, dirnames, filenames in os.walk(root):
            # Prune directories in place for os.walk
            dirnames[:] = [d for d in dirnames if not self.should_ignore(Path(dirpath) / d, root)]
            
            for filename in filenames:
                file_path = Path(dirpath) / filename
                if self.should_ignore(file_path, root):
                    continue
                
                # Check extension
                ext = file_path.suffix.lower()
                if ext in settings.SUPPORTED_EXTENSIONS:
                    # Check size
                    try:
                        size = file_path.stat().st_size
                        if size <= settings.MAX_FILE_SIZE_BYTES:
                            files_to_index.append(file_path)
                    except Exception as e:
                        logger.warning(f"Error accessing file size for {file_path}: {e}")
                        
        return files_to_index

    def compute_sha256(self, file_path: Path) -> str:
        """
        Computes SHA-256 hash of a file.
        """
        sha256_hash = hashlib.sha256()
        with open(file_path, "rb") as f:
            for byte_block in iter(lambda: f.read(4096), b""):
                sha256_hash.update(byte_block)
        return sha256_hash.hexdigest()

    async def index_file(
        self,
        db: AsyncSession,
        project_id: int,
        file_path: Path,
        project_root: Path
    ) -> Tuple[FileMetadata, List[CodeChunk]]:
        """
        Parses a single file, saves its metadata and chunks to the DB,
        and returns the DB record along with the chunk objects.
        """
        file_path_resolved = file_path.resolve()
        # Ensure path traversal protection
        if not is_safe_path(project_root, file_path_resolved):
            raise ValueError(f"Path traversal detected! File {file_path} is outside project {project_root}")

        rel_path = str(file_path_resolved.relative_to(project_root.resolve())).replace("\\", "/")
        file_hash = self.compute_sha256(file_path_resolved)
        last_modified = datetime.fromtimestamp(file_path_resolved.stat().st_mtime, tz=timezone.utc)
        ext = file_path_resolved.suffix.lower()
        language = settings.SUPPORTED_EXTENSIONS.get(ext, "unknown")

        # Read file code
        with open(file_path_resolved, "r", encoding="utf-8", errors="replace") as f:
            code = f.read()

        # Parse file
        parser = get_parser_for_file(str(file_path_resolved))
        parse_result = None
        if parser:
            parse_result = parser.parse(code)

        # Chunk file
        chunks = self.chunker.chunk_file(rel_path, code, parse_result)

        # Build metadata elements
        classes_data = [c.model_dump() for c in parse_result.classes] if parse_result else []
        functions_data = [f.model_dump() for f in parse_result.functions] if parse_result else []
        imports_data = [i.model_dump() for i in parse_result.imports] if parse_result else []
        dependencies_data = parse_result.dependencies if parse_result else []

        # Find existing FileMetadata in DB
        stmt = select(FileMetadata).where(
            FileMetadata.project_id == project_id,
            FileMetadata.file_path == rel_path
        )
        res = await db.execute(stmt)
        db_file = res.scalar_one_or_none()

        if db_file:
            # Update existing
            db_file.file_hash = file_hash
            db_file.last_modified = last_modified
            db_file.classes = classes_data
            db_file.functions = functions_data
            db_file.imports = imports_data
            db_file.dependencies = dependencies_data
            
            # Clear old chunks first (cascades)
            delete_chunks_stmt = select(FileChunk).where(FileChunk.file_metadata_id == db_file.id)
            chunks_res = await db.execute(delete_chunks_stmt)
            for old_c in chunks_res.scalars().all():
                await db.delete(old_c)
        else:
            # Create new FileMetadata
            db_file = FileMetadata(
                project_id=project_id,
                file_path=rel_path,
                language=language,
                file_hash=file_hash,
                last_modified=last_modified,
                classes=classes_data,
                functions=functions_data,
                imports=imports_data,
                dependencies=dependencies_data
            )
            db.add(db_file)
            await db.flush()  # Flush to populate db_file.id

        # Insert new chunks into DB
        db_chunks = []
        for chunk in chunks:
            db_chunk = FileChunk(
                file_metadata_id=db_file.id,
                chunk_id=chunk.chunk_id,
                content=chunk.content,
                start_line=chunk.start_line,
                end_line=chunk.end_line,
                token_count=chunk.token_count,
                class_name=chunk.class_name,
                function_name=chunk.function_name
            )
            db.add(db_chunk)
            db_chunks.append(db_chunk)

        await db.flush()
        return db_file, chunks

    async def detect_deletions(
        self,
        db: AsyncSession,
        project_id: int,
        active_rel_paths: Set[str]
    ) -> List[FileMetadata]:
        """
        Compares DB files with active files on disk, deletes missing files from the DB,
        and returns the list of deleted FileMetadata objects (so their vector embeddings can be deleted too).
        """
        # Find all files stored in DB for this project
        stmt = select(FileMetadata).where(FileMetadata.project_id == project_id)
        res = await db.execute(stmt)
        db_files = res.scalars().all()

        deleted_files = []
        for db_file in db_files:
            if db_file.file_path not in active_rel_paths:
                deleted_files.append(db_file)
                await db.delete(db_file)
                logger.info(f"File deletion detected: {db_file.file_path}. Removed from database.")

        if deleted_files:
            await db.flush()
            
        return deleted_files
