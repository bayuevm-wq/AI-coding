from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime

class ProjectCreate(BaseModel):
    path: str = Field(..., description="Absolute path to local project folder")
    name: str = Field(..., description="Descriptive name of the project")

class IndexingJobResponse(BaseModel):
    id: str
    status: str
    progress: float
    processed_files: int
    total_files: int
    error_message: Optional[str] = None
    started_at: datetime
    completed_at: Optional[datetime] = None

    class Config:
        from_attributes = True

class ProjectResponse(BaseModel):
    id: int
    name: str
    path: str
    created_at: datetime
    last_indexed_at: Optional[datetime] = None
    is_active: bool

    class Config:
        from_attributes = True

class ProjectStatusResponse(BaseModel):
    project_id: int
    name: str
    path: str
    file_count: int
    last_indexed_at: Optional[datetime] = None
    latest_job: Optional[IndexingJobResponse] = None
