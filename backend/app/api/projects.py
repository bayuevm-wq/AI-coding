from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, Optional

from app.core.config import settings
from app.core.logging import logger
from app.core.security import validate_project_path
from app.database.session import get_db, AsyncSessionLocal
from app.models.project import Project, IndexingJob
from app.schemas.project import ProjectCreate, ProjectResponse, ProjectStatusResponse, IndexingJobResponse
from app.services.project_service import ProjectService
from app.workers.task_queue import background_task_manager
from app.monitoring.watcher import watcher_service

router = APIRouter(prefix="/projects", tags=["projects"])
project_service = ProjectService()

@router.post("/index", response_model=Dict[str, Any], status_code=status.HTTP_201_CREATED)
async def create_and_index_project(
    project_in: ProjectCreate,
    db: AsyncSession = Depends(get_db)
):
    """
    Submits a project folder path to be indexed.
    If the project is new, creates records, starts background indexing, and registers file system watching.
    If the project is already indexed, runs an incremental scan.
    """
    # 1. Path Safety & Validation
    resolved_path = validate_project_path(project_in.path)
    path_str = str(resolved_path).replace("\\", "/")

    # 2. Check if project already registered
    stmt = select(Project).where(Project.path == path_str)
    res = await db.execute(stmt)
    project = res.scalar_one_or_none()

    if not project:
        project = Project(name=project_in.name, path=path_str)
        db.add(project)
        await db.flush()  # Populates project.id
    else:
        project.name = project_in.name  # Update name if changed
        project.is_active = True
        await db.flush()

    # 3. Create Indexing Job record
    job = IndexingJob(project_id=project.id, status="pending")
    db.add(job)
    await db.flush()  # Populates job.id
    
    # Commit transaction to ensure other threads/tasks can query this job status
    await db.commit()

    # 4. Spawn background indexing task
    background_task_manager.start_task(
        job_id=job.id,
        coro_func=lambda: project_service.index_project(
            db_session_maker=AsyncSessionLocal,
            project_id=project.id,
            job_id=job.id
        )
    )

    # 5. Start real-time file watching
    await watcher_service.start_watching(
        project_id=project.id,
        project_path=project.path,
        db_session_maker=AsyncSessionLocal
    )

    return {
        "message": "Indexing job queued successfully.",
        "project": {
            "id": project.id,
            "name": project.name,
            "path": project.path
        },
        "job": {
            "id": job.id,
            "status": job.status,
            "started_at": job.started_at
        }
    }

@router.get("/status", response_model=List[ProjectStatusResponse])
async def list_projects_status(
    project_id: Optional[int] = None,
    db: AsyncSession = Depends(get_db)
):
    """
    Retrieves the status of a specific project (if project_id provided),
    or returns status lists for all active projects.
    """
    if project_id:
        status_data = await project_service.get_project_status(db, project_id)
        if "error" in status_data:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=status_data["error"])
        return [status_data]

    # Return all projects
    stmt = select(Project).where(Project.is_active == True)
    res = await db.execute(stmt)
    projects = res.scalars().all()

    output = []
    for proj in projects:
        status_data = await project_service.get_project_status(db, proj.id)
        output.append(status_data)
    return output

@router.delete("/index", status_code=status.HTTP_200_OK)
async def delete_project_index(
    project_id: int,
    db: AsyncSession = Depends(get_db)
):
    """
    Deletes the project from database, cancels running index jobs,
    removes directory observers, and purges the Vector DB collection.
    """
    stmt = select(Project).where(Project.id == project_id)
    res = await db.execute(stmt)
    project = res.scalar_one_or_none()
    
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project with ID {project_id} not found."
        )

    # 1. Stop active jobs
    jobs_stmt = select(IndexingJob).where(
        IndexingJob.project_id == project_id,
        IndexingJob.status.in_(["pending", "running"])
    )
    jobs_res = await db.execute(jobs_stmt)
    active_jobs = jobs_res.scalars().all()
    
    for job in active_jobs:
        background_task_manager.cancel_task(job.id)
        job.status = "stopped"
        await db.commit()

    # 2. Stop file watcher
    watcher_service.stop_watching(project_id)

    # 3. Purge Vector Collection
    collection_name = project_service.pipeline.get_collection_name(project.path)
    await project_service.pipeline.purge_collection(collection_name)

    # 4. Delete project from DB (Cascade will delete FileMetadata, FileChunks, IndexingJobs)
    await db.delete(project)
    await db.commit()

    return {"message": f"Successfully deleted all index data for project: {project.name}"}

# Fast Python Dict definition helper dependency injection
from typing import Dict, Any
