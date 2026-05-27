import sqlite3
import json
import hashlib
from pathlib import Path
from typing import List, Optional
from app.core.config import settings
from app.core.logging import logger

class EmbeddingCache:
    def __init__(self):
        self.db_path = Path(settings.EMBEDDING_CACHE_DB)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_db()

    def _init_db(self):
        """Initializes SQLite cache database."""
        conn = sqlite3.connect(self.db_path)
        try:
            with conn:
                conn.execute("""
                    CREATE TABLE IF NOT EXISTS embedding_cache (
                        content_hash TEXT PRIMARY KEY,
                        model_name TEXT,
                        vector TEXT,
                        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                    )
                """)
                conn.execute(
                    "CREATE INDEX IF NOT EXISTS idx_model ON embedding_cache (model_name)"
                )
        except Exception as e:
            logger.error(f"Failed to initialize embedding cache database: {e}")
        finally:
            conn.close()

    def _compute_content_hash(self, content: str) -> str:
        return hashlib.sha256(content.encode("utf-8")).hexdigest()

    def get(self, content: str, model_name: str) -> Optional[List[float]]:
        """Retrieves a cached embedding vector if it exists."""
        content_hash = self._compute_content_hash(content)
        conn = sqlite3.connect(self.db_path)
        try:
            cursor = conn.cursor()
            cursor.execute(
                "SELECT vector FROM embedding_cache WHERE content_hash = ? AND model_name = ?",
                (content_hash, model_name)
            )
            row = cursor.fetchone()
            if row:
                return json.loads(row[0])
        except Exception as e:
            logger.error(f"Error reading from embedding cache: {e}")
        finally:
            conn.close()
        return None

    def set(self, content: str, model_name: str, vector: List[float]) -> None:
        """Saves an embedding vector to the cache."""
        content_hash = self._compute_content_hash(content)
        vector_str = json.dumps(vector)
        conn = sqlite3.connect(self.db_path)
        try:
            with conn:
                conn.execute(
                    "INSERT OR REPLACE INTO embedding_cache (content_hash, model_name, vector) VALUES (?, ?, ?)",
                    (content_hash, model_name, vector_str)
                )
        except Exception as e:
            logger.error(f"Error writing to embedding cache: {e}")
        finally:
            conn.close()
            
    def clear(self) -> None:
        """Clears all cached embeddings."""
        conn = sqlite3.connect(self.db_path)
        try:
            with conn:
                conn.execute("DELETE FROM embedding_cache")
        except Exception as e:
            logger.error(f"Error clearing embedding cache: {e}")
        finally:
            conn.close()
