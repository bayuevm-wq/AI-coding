from pydantic import BaseModel, Field
from typing import Optional

class SearchRequest(BaseModel):
    project_id: int = Field(..., description="The ID of the project to search within")
    query: str = Field(..., description="The keyword or natural language query string")
    top_k: int = Field(5, description="Number of results to retrieve")

class SearchResultResponse(BaseModel):
    score: float = Field(..., description="Relevance score (cosine similarity or RRF weight)")
    file: str = Field(..., description="Relative file path")
    function: str = Field("", description="Parsed function name, if matching a function block")
    class_name: str = Field("", alias="class", description="Parsed class name, if matching a class block")
    code_snippet: str = Field(..., description="Raw text code contents of the matched chunk")
    language: str = Field(..., description="File programming language")
    start_line: int = Field(..., description="Start line of the chunk (1-indexed)")
    end_line: int = Field(..., description="End line of the chunk (1-indexed)")

    class Config:
        populate_by_name = True
