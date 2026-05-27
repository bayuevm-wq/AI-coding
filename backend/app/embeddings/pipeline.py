import time
import asyncio
from typing import List, Dict, Any, Tuple
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.logging import logger
from app.ai.client import OllamaClient
from app.embeddings.cache import EmbeddingCache
from app.database.vector_store import get_vector_store, VectorPoint
from app.models.file import FileChunk, FileMetadata

class EmbeddingPipeline:
    def __init__(self):
        self.ai_client = OllamaClient()
        self.cache = EmbeddingCache()
        self.vector_store = get_vector_store()
        self.model_name = settings.OLLAMA_EMBED_MODEL

    async def initialize_store(self, project_path_hash: str) -> str:
        """
        Calculates collection name for the project (safe format) and initializes it.
        We name the collection: "proj_{project_path_hash}"
        """
        collection_name = f"proj_{project_path_hash}"
        
        # Test get a sample embedding to know vector dimensions dynamically!
        # This is a robust way to support any model (nomic: 768, bge: 384/1024, etc.)
        try:
            sample_vector = await self.ai_client.get_embedding("hello", self.model_name)
            vector_size = len(sample_vector)
            logger.info(f"Detected embedding model {self.model_name} dimensions: {vector_size}")
        except Exception as e:
            logger.warning(f"Could not connect to Ollama to determine embedding size ({e}). Defaulting to 768 dimensions.")
            vector_size = 768

        await self.vector_store.initialize_collection(collection_name, vector_size)
        return collection_name

    async def embed_chunks(
        self,
        db: AsyncSession,
        project_id: int,
        collection_name: str,
        chunks_to_embed: List[FileChunk]
    ) -> Dict[str, Any]:
        """
        Takes a list of file chunks, generates embeddings using cache + local Ollama,
        and saves them to the vector store.
        """
        if not chunks_to_embed:
            return {"total": 0, "cached": 0, "generated": 0, "failed": 0, "duration": 0.0}

        start_time = time.time()
        
        # 1. Filter out duplicates inside the current batch (unique content)
        unique_chunks: Dict[str, FileChunk] = {}
        for c in chunks_to_embed:
            # chunk_id is already a hash of content and path, but content hash is used for embedding cache.
            # We can use chunk_id as the primary key.
            unique_chunks[c.chunk_id] = c

        total_count = len(chunks_to_embed)
        unique_count = len(unique_chunks)
        
        logger.info(f"Processing {total_count} chunks (unique: {unique_count}) for vector embedding.")

        # 2. Check cache first
        cached_vectors: Dict[str, List[float]] = {}
        chunks_needing_embeddings: List[FileChunk] = []

        for cid, chunk in unique_chunks.items():
            cached_vec = self.cache.get(chunk.content, self.model_name)
            if cached_vec:
                cached_vectors[cid] = cached_vec
            else:
                chunks_needing_embeddings.append(chunk)

        cached_count = len(cached_vectors)
        to_generate_count = len(chunks_needing_embeddings)
        logger.info(f"Cache hit: {cached_count} chunks. Need to generate: {to_generate_count} chunks.")

        # 3. Generate remaining embeddings in batches (e.g. 20 chunks per batch)
        generated_vectors: Dict[str, List[float]] = {}
        failed_count = 0
        batch_size = 20

        if to_generate_count > 0:
            for i in range(0, to_generate_count, batch_size):
                batch = chunks_needing_embeddings[i : i + batch_size]
                batch_texts = [c.content for c in batch]
                
                try:
                    vectors = await self.ai_client.get_embeddings_batch(batch_texts, self.model_name)
                    
                    for chunk_obj, vec in zip(batch, vectors):
                        if vec and len(vec) > 0:
                            generated_vectors[chunk_obj.chunk_id] = vec
                            # Store in sqlite cache
                            self.cache.set(chunk_obj.content, self.model_name, vec)
                        else:
                            failed_count += 1
                            logger.error(f"Ollama returned empty vector for chunk {chunk_obj.chunk_id}")
                except Exception as e:
                    failed_count += len(batch)
                    logger.error(f"Failed to generate embeddings batch: {e}")
                    # In a production system, we'd add failed ones to a retry queue.
                    # Here we log and continue.

        # 4. Combine cached and generated vectors
        all_vectors = {**cached_vectors, **generated_vectors}

        # 5. Load file paths from DB to enrich vector payloads (so we search by relative path)
        # Fetch file metadata records for mapping
        file_meta_ids = list(set(c.file_metadata_id for c in chunks_to_embed))
        stmt = select(FileMetadata).where(FileMetadata.id.in_(file_meta_ids))
        res = await db.execute(stmt)
        file_metas = {m.id: m for m in res.scalars().all()}

        # 6. Prepare vector store payload points
        vector_points = []
        for chunk in chunks_to_embed:
            vec = all_vectors.get(chunk.chunk_id)
            if not vec:
                continue  # Skip if generation failed

            meta = file_metas.get(chunk.file_metadata_id)
            file_path = meta.file_path if meta else "unknown"
            language = meta.language if meta else "unknown"

            # Build metadata payload for semantic search filters
            payload = {
                "chunk_id": chunk.chunk_id,
                "content": chunk.content,
                "file_path": file_path,
                "start_line": chunk.start_line,
                "end_line": chunk.end_line,
                "class_name": chunk.class_name or "",
                "function_name": chunk.function_name or "",
                "language": language,
                "project_id": project_id
            }

            vector_points.append(
                VectorPoint(
                    id=chunk.chunk_id,
                    vector=vec,
                    payload=payload
                )
            )

        # 7. Upsert to Vector Database
        if vector_points:
            await self.vector_store.upsert_points(collection_name, vector_points)

        duration = time.time() - start_time
        logger.info(
            f"Embedding pipeline finished. Total: {total_count}, "
            f"Cached: {cached_count}, Generated: {len(generated_vectors)}, "
            f"Failed: {failed_count}. Duration: {duration:.2f}s"
        )

        return {
            "total": total_count,
            "cached": cached_count,
            "generated": len(generated_vectors),
            "failed": failed_count,
            "duration": round(duration, 2)
        }

    async def delete_file_embeddings(self, collection_name: str, file_chunks: List[FileChunk]):
        """
        Removes vector representations of chunks belonging to a deleted or updated file.
        """
        chunk_ids = [c.chunk_id for c in file_chunks]
        if chunk_ids:
            logger.info(f"Deleting {len(chunk_ids)} point vectors from collection {collection_name}")
            await self.vector_store.delete_points(collection_name, chunk_ids)
            
    async def purge_collection(self, collection_name: str):
        """
        Completely drops a vector collection.
        """
        try:
            await self.vector_store.delete_collection(collection_name)
            logger.info(f"Purged vector collection: {collection_name}")
        except Exception as e:
            logger.error(f"Failed to purge collection {collection_name}: {e}")
            raise
        
_embedding_pipeline_instance: Optional[EmbeddingPipeline] = None

def get_embedding_pipeline() -> EmbeddingPipeline:
    global _embedding_pipeline_instance
    if _embedding_pipeline_instance is None:
        _embedding_pipeline_instance = EmbeddingPipeline()
    return _embedding_pipeline_instance
