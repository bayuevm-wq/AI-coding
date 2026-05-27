from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List

from app.database.session import get_db
from app.models.file import FileMetadata
from app.schemas.monitor import FileListItem

router = APIRouter(prefix="/monitoring", tags=["monitoring"])

@router.get("/files", response_model=List[FileListItem])
async def get_indexed_files(
    project_id: int,
    db: AsyncSession = Depends(get_db)
):
    """
    Returns a listing of all currently indexed files in a project,
    including the numbers of classes, functions, and imports extracted.
    """
    stmt = select(FileMetadata).where(FileMetadata.project_id == project_id)
    res = await db.execute(stmt)
    files = res.scalars().all()
    
    output = []
    for f in files:
        classes_list = f.classes or []
        funcs_list = f.functions or []
        imports_list = f.imports or []
        
        output.append(FileListItem(
            id=f.id,
            file_path=f.file_path,
            language=f.language,
            last_modified=f.last_modified,
            classes_count=len(classes_list),
            functions_count=len(funcs_list),
            imports_count=len(imports_list)
        ))
        
    return output

from pathlib import Path
from app.core.security import is_safe_path
from app.models.project import Project

@router.get("/file-content")
async def get_file_content(
    project_id: int,
    file_path: str,
    db: AsyncSession = Depends(get_db)
):
    """
    Safely reads and returns the file content of a file in the project directory.
    Uses path safety checks to prevent traversal attacks.
    """
    stmt = select(Project).where(Project.id == project_id)
    res = await db.execute(stmt)
    project = res.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    project_root = Path(project.path).resolve()
    target_file = (project_root / file_path).resolve()
    
    # Path safety checks
    if not is_safe_path(project_root, target_file):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, 
            detail="Forbidden: Path traversal blocked."
        )

    if not target_file.exists() or not target_file.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found")

    try:
        with open(target_file, "r", encoding="utf-8", errors="replace") as f:
            content = f.read()
        return {"content": content}
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to read file: {e}"
        )

