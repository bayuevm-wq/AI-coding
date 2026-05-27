import json
import re
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Dict, Any

from app.database.session import get_db
from app.schemas.ai import ChatRequest, CodeRequest, DocGenRequest, RefactorResponse
from app.services.ai_service import AIService

router = APIRouter(prefix="/ai", tags=["ai"])
ai_service = AIService()

@router.post("/chat")
async def chat_with_repository(
    request: ChatRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Two-way chat with context retrieval. Streams tokens back to the developer
    and persists history in the database.
    """
    # 1. Retrieve or create session
    try:
        session = await ai_service.get_or_create_session(
            db=db,
            project_id=request.project_id,
            session_id=request.session_id
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to load chat session: {e}"
        )

    # 2. Return StreamingResponse
    async def event_generator():
        # First send session metadata
        yield f"__session_id__:{session.id}\n"
        async for token in ai_service.chat_with_repo(
            db=db,
            session_id=session.id,
            question=request.question,
            project_id=request.project_id
        ):
            yield token

    return StreamingResponse(event_generator(), media_type="text/event-stream")

@router.post("/explain")
async def explain_code(request: CodeRequest):
    """
    Streams a structural and logical explanation of the provided source code.
    """
    return StreamingResponse(
        ai_service.explain_code(request.code),
        media_type="text/event-stream"
    )

@router.post("/refactor", response_model=RefactorResponse)
async def refactor_code(request: CodeRequest):
    """
    Analyzes code for smells, bugs, complexity, and SOLID violations.
    Returns structured recommendations and replacement code.
    """
    raw_response = await ai_service.refactor_recommendation(request.code)
    
    # Extract JSON block from markdown response if present (common with LLMs)
    json_match = re.search(r"```json\s*(.*?)\s*```", raw_response, re.DOTALL)
    if json_match:
        json_str = json_match.group(1)
    else:
        # Check if there is a raw JSON block
        json_match = re.search(r"(\{.*?\})", raw_response, re.DOTALL)
        json_str = json_match.group(1) if json_match else raw_response

    try:
        data = json.loads(json_str)
        # Validate that the structure matches RefactorResponse
        if "issues" not in data:
            data = {"issues": [{"issue": "Unstructured issues identified", "severity": "medium", "recommendation": raw_response}]}
        return data
    except (json.JSONDecodeError, TypeError) as e:
        # Fallback in case LLM output isn't parseable JSON
        return {
            "issues": [
                {
                    "issue": "Failed to parse structured LLM recommendations.",
                    "severity": "low",
                    "recommendation": "Review the raw output recommendations below.",
                    "refactored_code": raw_response
                }
            ]
        }

@router.post("/generate-docs", response_model=Dict[str, str])
async def generate_documentation(request: DocGenRequest):
    """
    Generates inline comment additions, JSDoc/docstrings, or a README description for a code block.
    """
    docs = await ai_service.generate_docs(request.code, request.format)
    return {"documentation": docs}

@router.post("/generate-tests", response_model=Dict[str, str])
async def generate_unit_tests(request: CodeRequest):
    """
    Generates ready-to-run pytest test cases with mocks and parameterized options.
    """
    tests = await ai_service.generate_tests(request.code)
    return {"test_cases": tests}
