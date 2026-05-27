from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List

from app.database.session import get_db
from app.schemas.search import SearchRequest, SearchResultResponse
from app.services.search_service import SearchService

router = APIRouter(prefix="/search", tags=["search"])
search_service = SearchService()

@router.post("/semantic", response_model=List[SearchResultResponse])
async def search_semantic(
    request: SearchRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Performs cosine-similarity semantic vector search.
    """
    try:
        results = await search_service.semantic_search(
            db=db,
            project_id=request.project_id,
            query=request.query,
            top_k=request.top_k
        )
        return results
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(ve))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Semantic search failed: {e}"
        )

@router.post("/hybrid", response_model=List[SearchResultResponse])
async def search_hybrid(
    request: SearchRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Performs hybrid search combining semantic vector search and substring keyword match
    ranked using Reciprocal Rank Fusion (RRF).
    """
    try:
        results = await search_service.hybrid_search(
            db=db,
            project_id=request.project_id,
            query=request.query,
            top_k=request.top_k
        )
        return results
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(ve))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Hybrid search failed: {e}"
        )
