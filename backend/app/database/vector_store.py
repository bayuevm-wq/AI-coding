import asyncio
import uuid
from abc import ABC, abstractmethod
from typing import List, Dict, Any, Optional
from app.core.config import settings
from app.core.logging import logger

class VectorPoint:
    def __init__(self, id: str, vector: List[float], payload: Dict[str, Any]):
        self.id = id
        self.vector = vector
        self.payload = payload

class VectorStore(ABC):
    @abstractmethod
    async def initialize_collection(self, collection_name: str, vector_size: int) -> None:
        """Creates collection if it does not exist."""
        pass

    @abstractmethod
    async def upsert_points(self, collection_name: str, points: List[VectorPoint]) -> None:
        """Inserts or updates points in the vector store."""
        pass

    @abstractmethod
    async def delete_points(self, collection_name: str, point_ids: List[str]) -> None:
        """Deletes points by their string IDs."""
        pass

    @abstractmethod
    async def search(
        self,
        collection_name: str,
        query_vector: List[float],
        limit: int = 5,
        score_threshold: float = 0.0,
        filter_dict: Optional[Dict[str, Any]] = None
    ) -> List[Dict[str, Any]]:
        """Performs cosine-similarity search."""
        pass

    @abstractmethod
    async def delete_collection(self, collection_name: str) -> None:
        """Deletes collection."""
        pass


class QdrantVectorStore(VectorStore):
    def __init__(self):
        from qdrant_client import AsyncQdrantClient
        if settings.QDRANT_URL.lower() == "memory":
            logger.info("Initializing in-memory Qdrant client")
            self.client = AsyncQdrantClient(location=":memory:")
        else:
            logger.info(f"Initializing Qdrant client at {settings.QDRANT_URL}")
            self.client = AsyncQdrantClient(url=settings.QDRANT_URL)

    def _normalize_id(self, point_id: str) -> str:
        """
        Qdrant requires IDs to be UUIDs or integers.
        Converts any string (like SHA256 hex) into a deterministic UUID.
        """
        try:
            # Check if it's already a valid UUID
            return str(uuid.UUID(point_id))
        except ValueError:
            # Generate deterministic UUIDv5 using namespace
            return str(uuid.uuid5(uuid.NAMESPACE_URL, f"assistant://chunks/{point_id}"))

    async def initialize_collection(self, collection_name: str, vector_size: int) -> None:
        from qdrant_client.models import Distance, VectorParams
        collections = await self.client.get_collections()
        col_names = [c.name for c in collections.collections]
        
        if collection_name not in col_names:
            logger.info(f"Creating Qdrant collection: {collection_name} (dimensions: {vector_size})")
            await self.client.create_collection(
                collection_name=collection_name,
                vectors_config=VectorParams(size=vector_size, distance=Distance.COSINE)
            )

    async def upsert_points(self, collection_name: str, points: List[VectorPoint]) -> None:
        from qdrant_client.models import PointStruct
        qdrant_points = []
        for p in points:
            uuid_id = self._normalize_id(p.id)
            qdrant_points.append(
                PointStruct(
                    id=uuid_id,
                    vector=p.vector,
                    payload=p.payload
                )
            )
        if qdrant_points:
            await self.client.upsert(
                collection_name=collection_name,
                points=qdrant_points
            )

    async def delete_points(self, collection_name: str, point_ids: List[str]) -> None:
        from qdrant_client.models import PointIdsList
        uuid_ids = [self._normalize_id(pid) for pid in point_ids]
        if uuid_ids:
            await self.client.delete(
                collection_name=collection_name,
                points_selector=PointIdsList(points=uuid_ids)
            )

    async def search(
        self,
        collection_name: str,
        query_vector: List[float],
        limit: int = 5,
        score_threshold: float = 0.0,
        filter_dict: Optional[Dict[str, Any]] = None
    ) -> List[Dict[str, Any]]:
        from qdrant_client.models import Filter, FieldCondition, MatchValue
        
        # Build filter query if filter_dict is provided
        qdrant_filter = None
        if filter_dict:
            conditions = []
            for k, v in filter_dict.items():
                conditions.append(
                    FieldCondition(key=k, match=MatchValue(value=v))
                )
            if conditions:
                qdrant_filter = Filter(must=conditions)

        results = await self.client.search(
            collection_name=collection_name,
            query_vector=query_vector,
            limit=limit,
            score_threshold=score_threshold if score_threshold > 0.0 else None,
            query_filter=qdrant_filter
        )
        
        output = []
        for r in results:
            payload = r.payload or {}
            output.append({
                "id": str(r.id),
                "score": r.score,
                "payload": payload
            })
        return output

    async def delete_collection(self, collection_name: str) -> None:
        await self.client.delete_collection(collection_name)


class ChromaVectorStore(VectorStore):
    def __init__(self):
        import chromadb
        logger.info(f"Initializing Chroma persistent client at {settings.CHROMA_PERSIST_DIRECTORY}")
        self.client = chromadb.PersistentClient(path=settings.CHROMA_PERSIST_DIRECTORY)
        self.lock = asyncio.Lock()

    def _run_sync(self, func, *args, **kwargs):
        """Helper to run synchronous Chroma operations in the main executor thread pool."""
        loop = asyncio.get_running_loop()
        return loop.run_in_executor(None, lambda: func(*args, **kwargs))

    async def initialize_collection(self, collection_name: str, vector_size: int) -> None:
        # Chroma handles distance parameter when creating collection. We use cosine.
        async with self.lock:
            await self._run_sync(
                self.client.get_or_create_collection,
                name=collection_name,
                metadata={"hnsw:space": "cosine"}
            )

    async def upsert_points(self, collection_name: str, points: List[VectorPoint]) -> None:
        async with self.lock:
            collection = await self._run_sync(self.client.get_collection, name=collection_name)
            
            ids = [p.id for p in points]
            embeddings = [p.vector for p in points]
            metadatas = [p.payload for p in points]
            documents = [p.payload.get("content", "") for p in points]
            
            if ids:
                await self._run_sync(
                    collection.upsert,
                    ids=ids,
                    embeddings=embeddings,
                    metadatas=metadatas,
                    documents=documents
                )

    async def delete_points(self, collection_name: str, point_ids: List[str]) -> None:
        async with self.lock:
            collection = await self._run_sync(self.client.get_collection, name=collection_name)
            if point_ids:
                await self._run_sync(collection.delete, ids=point_ids)

    async def search(
        self,
        collection_name: str,
        query_vector: List[float],
        limit: int = 5,
        score_threshold: float = 0.0,
        filter_dict: Optional[Dict[str, Any]] = None
    ) -> List[Dict[str, Any]]:
        async with self.lock:
            collection = await self._run_sync(self.client.get_collection, name=collection_name)
            
            # Chroma accepts query_embeddings, n_results, and where filter dict
            res = await self._run_sync(
                collection.query,
                query_embeddings=[query_vector],
                n_results=limit,
                where=filter_dict
            )
            
            output = []
            if res and res["ids"] and len(res["ids"][0]) > 0:
                for i in range(len(res["ids"][0])):
                    score_distance = res["distances"][0][i] if "distances" in res and res["distances"] else 0.0
                    # Cosine distance in Chroma is 1 - CosineSimilarity.
                    # Convert distance to similarity score
                    score = 1.0 - score_distance
                    
                    if score >= score_threshold:
                        output.append({
                            "id": res["ids"][0][i],
                            "score": score,
                            "payload": res["metadatas"][0][i] or {}
                        })
            return output

    async def delete_collection(self, collection_name: str) -> None:
        async with self.lock:
            await self._run_sync(self.client.delete_collection, name=collection_name)


# VectorStore factory function
_vector_store_instance: Optional[VectorStore] = None

def get_vector_store() -> VectorStore:
    global _vector_store_instance
    if _vector_store_instance is None:
        if settings.VECTOR_DB_TYPE.lower() == "qdrant":
            _vector_store_instance = QdrantVectorStore()
        elif settings.VECTOR_DB_TYPE.lower() == "chroma":
            _vector_store_instance = ChromaVectorStore()
        else:
            raise ValueError(f"Unsupported VECTOR_DB_TYPE: {settings.VECTOR_DB_TYPE}")
    return _vector_store_instance
