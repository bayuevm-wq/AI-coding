from pydantic import BaseModel
from typing import List, Dict, Any
from datetime import datetime

class FileListItem(BaseModel):
    id: int
    file_path: str
    language: str
    last_modified: datetime
    classes_count: int
    functions_count: int
    imports_count: int

    class Config:
        from_attributes = True
