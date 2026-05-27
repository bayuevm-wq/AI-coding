import os
from pathlib import Path
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from app.core.config import settings
from app.core.logging import logger
from app.database.base import Base

# Ensure SQLite parent directories exist if sqlite is used
if settings.DATABASE_URL.startswith("sqlite"):
    # extract path from sqlite+aiosqlite:///path
    db_path_str = settings.DATABASE_URL.split(":///")[1]
    db_path = Path(db_path_str)
    db_path.parent.mkdir(parents=True, exist_ok=True)

# Create Async engine
# For SQLite, we add connect_args={"check_same_thread": False}
connect_args = {}
if settings.DATABASE_URL.startswith("sqlite"):
    connect_args["check_same_thread"] = False

engine = create_async_engine(
    settings.DATABASE_URL,
    echo=False,
    connect_args=connect_args
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False
)

async def get_db():
    """
    Dependency injection for FastAPI routes to get database sessions.
    """
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception as e:
            await session.rollback()
            logger.error(f"Database session error: {e}")
            raise
        finally:
            await session.close()

async def init_db():
    """
    Creates all database tables. Should be called on application startup.
    """
    logger.info("Initializing database...")
    try:
        async with engine.begin() as conn:
            # We import all models here to register them with Base
            from app.models.project import Project, IndexingJob
            from app.models.file import FileMetadata, FileChunk
            from app.models.session import AIChatSession, ChatMessage
            
            await conn.run_sync(Base.metadata.create_all)
        logger.info("Database tables initialized successfully.")
    except Exception as e:
        logger.critical(f"Failed to initialize database: {e}")
        raise
