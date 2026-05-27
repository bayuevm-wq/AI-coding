import os
from pathlib import Path
from typing import List
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore"
    )

    # Core settings
    PROJECT_NAME: str = "Local AI Code Assistant"
    API_V1_STR: str = "/api/v1"
    SECRET_KEY: str = "supersecretkeychangeinproduction1234567890!"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    JWT_ALGORITHM: str = "HS256"

    # Database settings
    # Default to a local sqlite file in the workspace's data folder
    DATABASE_URL: str = "sqlite+aiosqlite:///d:/Coding/AntiGravity/AI-coding/backend/data/metadata.db"
    
    # Vector Database settings
    VECTOR_DB_TYPE: str = "qdrant"  # "qdrant" or "chroma"
    QDRANT_URL: str = "memory"  # Use "http://localhost:6333" for Docker Qdrant, or "memory" for in-memory
    CHROMA_PERSIST_DIRECTORY: str = "d:/Coding/AntiGravity/AI-coding/backend/data/chroma"

    # AI & Ollama settings
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_CHAT_MODEL: str = "qwen2.5-coder:7b"  # Default coding model
    OLLAMA_EMBED_MODEL: str = "nomic-embed-text" # Default embedding model
    
    # Embeddings cache
    EMBEDDING_CACHE_DB: str = "d:/Coding/AntiGravity/AI-coding/backend/data/embedding_cache.db"

    # Watchdog / file monitoring settings
    WATCH_DEBOUNCE_SEC: float = 2.0

    # Indexing settings
    EXCLUDE_PATTERNS: List[str] = [
        "node_modules",
        ".git",
        "build",
        "dist",
        "venv",
        ".venv",
        "target",
        ".idea",
        ".vscode",
        "__pycache__",
        ".pytest_cache",
        "egg-info",
        ".next",
        "out"
    ]
    
    MAX_FILE_SIZE_BYTES: int = 1024 * 1024 * 2  # 2MB max file size to index
    
    # Supported programming languages extensions
    SUPPORTED_EXTENSIONS: dict[str, str] = {
        ".py": "python",
        ".js": "javascript",
        ".jsx": "javascript",
        ".ts": "typescript",
        ".tsx": "typescript",
        ".cpp": "cpp",
        ".hpp": "cpp",
        ".c": "cpp",
        ".h": "cpp",
        ".cc": "cpp",
        ".go": "go",
        ".rs": "rust"
    }

    # Security settings
    API_KEY_NAME: str = "access_token"
    RATE_LIMIT_PER_MINUTE: int = 100

    @property
    def DATA_DIR(self) -> Path:
        path = Path("d:/Coding/AntiGravity/AI-coding/backend/data")
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def LOG_DIR(self) -> Path:
        path = Path("d:/Coding/AntiGravity/AI-coding/backend/logs")
        path.mkdir(parents=True, exist_ok=True)
        return path

settings = Settings()
