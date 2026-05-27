from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any

class ChatRequest(BaseModel):
    project_id: int = Field(..., description="Project context ID")
    session_id: Optional[str] = Field(None, description="Active session ID, if omitted a new one is created")
    question: str = Field(..., description="Developer question/prompt")

class CodeRequest(BaseModel):
    code: str = Field(..., description="Raw source code snippet to analyze")

class DocGenRequest(BaseModel):
    code: str = Field(..., description="Raw source code snippet to document")
    format: Optional[str] = Field("markdown", description="Output format (e.g. markdown, html, json)")

class RefactorIssue(BaseModel):
    issue: str
    severity: str
    recommendation: str
    refactored_code: Optional[str] = None

class RefactorResponse(BaseModel):
    issues: List[RefactorIssue]
