import hashlib
from typing import List, Dict, Any, Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.logging import logger
from app.ai.client import OllamaClient
from app.database.vector_store import get_vector_store
from app.models.project import Project
from app.models.file import FileChunk, FileMetadata

class SearchService:
    def __init__(self):
        self.ai_client = OllamaClient()
        self.vector_store = get_vector_store()

    def get_collection_name(self, project_path: str) -> str:
        hasher = hashlib.md5()
        hasher.update(project_path.encode("utf8"))
        return f"proj_{hasher.hexdigest()}"

    async def _get_project_or_raise(self, db: AsyncSession, project_id: int) -> Project:
        stmt = select(Project).where(Project.id == project_id)
        res = await db.execute(stmt)
        project = res.scalar_one_or_none()
        if not project:
            raise ValueError(f"Project with ID {project_id} not found.")
        return project

    async def semantic_search(
        self,
        db: AsyncSession,
        project_id: int,
        query: str,
        top_k: int = 5,
        score_threshold: float = 0.0
    ) -> List[Dict[str, Any]]:
        """
        Runs a vector semantic search against the project's vector collection.
        """
        project = await self._get_project_or_raise(db, project_id)
        collection_name = self.get_collection_name(project.path)

        # 1. Embed query
        try:
            query_vector = await self.ai_client.get_embedding(query, settings.OLLAMA_EMBED_MODEL)
        except Exception as e:
            logger.error(f"Failed to embed search query: {e}")
            return []

        # 2. Query Vector DB
        try:
            filter_dict = {"project_id": project_id}
            results = await self.vector_store.search(
                collection_name=collection_name,
                query_vector=query_vector,
                limit=top_k,
                score_threshold=score_threshold,
                filter_dict=filter_dict
            )
        except Exception as e:
            logger.error(f"Vector search failed for collection {collection_name}: {e}")
            return []

        # 3. Format output
        search_results = []
        for r in results:
            payload = r["payload"]
            search_results.append({
                "score": round(r["score"], 4),
                "file": payload.get("file_path", ""),
                "function": payload.get("function_name", ""),
                "class": payload.get("class_name", ""),
                "code_snippet": payload.get("content", ""),
                "language": payload.get("language", ""),
                "start_line": payload.get("start_line", 0),
                "end_line": payload.get("end_line", 0),
                "chunk_id": payload.get("chunk_id", r["id"])
            })
            
        return search_results

    async def keyword_search(
        self,
        db: AsyncSession,
        project_id: int,
        query: str,
        top_k: int = 5
    ) -> List[Dict[str, Any]]:
        """
        Performs simple SQL-based substring keyword search across chunks.
        """
        # Split query into words and search for chunks containing all/most keywords
        words = [w.strip() for w in query.split() if len(w.strip()) > 1]
        if not words:
            # Fallback to the whole string if short
            words = [query]

        # Build query
        stmt = (
            select(FileChunk, FileMetadata)
            .join(FileMetadata, FileChunk.file_metadata_id == FileMetadata.id)
            .where(FileMetadata.project_id == project_id)
        )
        
        # Apply keywords filter (AND matching for all words)
        for word in words:
            stmt = stmt.where(FileChunk.content.icontains(word))

        stmt = stmt.limit(top_k * 2)  # Get extra candidates for ranking
        res = await db.execute(stmt)
        rows = res.all()

        # Score candidates based on keyword occurrence counts
        scored_results = []
        for chunk, meta in rows:
            content_lower = chunk.content.lower()
            score = 0
            for word in words:
                score += content_lower.count(word.lower())

            scored_results.append((score, chunk, meta))

        # Sort by score descending
        scored_results.sort(key=lambda x: x[0], reverse=True)

        # Format and take top_k
        results = []
        for score, chunk, meta in scored_results[:top_k]:
            results.append({
                "score": float(score),
                "file": meta.file_path,
                "function": chunk.function_name or "",
                "class": chunk.class_name or "",
                "code_snippet": chunk.content,
                "language": meta.language,
                "start_line": chunk.start_line,
                "end_line": chunk.end_line,
                "chunk_id": chunk.chunk_id
            })

        return results

    async def hybrid_search(
        self,
        db: AsyncSession,
        project_id: int,
        query: str,
        top_k: int = 5
    ) -> List[Dict[str, Any]]:
        """
        Combines Semantic Search and Keyword Search results using
        Reciprocal Rank Fusion (RRF).
        """
        # Fetch 2x candidates from each search engine
        cand_k = top_k * 2
        semantic_task = self.semantic_search(db, project_id, query, top_k=cand_k)
        keyword_task = self.keyword_search(db, project_id, query, top_k=cand_k)
        
        semantic_res, keyword_res = await asyncio.gather(semantic_task, keyword_task)

        # RRF Constants
        RRF_CONSTANT = 60
        rrf_scores: Dict[str, float] = {}
        # Keep references to the payload objects mapped by chunk_id
        chunk_map: Dict[str, Dict[str, Any]] = {}

        # Process Semantic ranks
        for rank, item in enumerate(semantic_res):
            cid = item["chunk_id"]
            chunk_map[cid] = item
            rrf_scores[cid] = rrf_scores.get(cid, 0.0) + (1.0 / (RRF_CONSTANT + rank + 1))

        # Process Keyword ranks
        for rank, item in enumerate(keyword_res):
            cid = item["chunk_id"]
            chunk_map[cid] = item
            rrf_scores[cid] = rrf_scores.get(cid, 0.0) + (1.0 / (RRF_CONSTANT + rank + 1))

        # Sort chunk IDs by fused RRF scores
        sorted_cids = sorted(rrf_scores.keys(), key=lambda cid: rrf_scores[cid], reverse=True)

        # Select top_k items
        final_results = []
        for cid in sorted_cids[:top_k]:
            item = chunk_map[cid].copy()
            # Overlay the hybrid fusion score
            item["score"] = round(rrf_scores[cid], 5)
            final_results.append(item)

        return final_results
