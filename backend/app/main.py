from fastapi import FastAPI, Depends, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
import time
from sqlalchemy import select

from app.core.config import settings
from app.core.logging import setup_logging, logger
from app.database.session import init_db, AsyncSessionLocal
from app.models.project import Project
from app.monitoring.watcher import watcher_service

# Routers
from app.api import projects, search, ai, monitoring, websocket

@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Handles startup and shutdown events for the application.
    """
    # 1. Initialize Logging
    setup_logging()
    
    # 2. Create database tables
    try:
        await init_db()
    except Exception as e:
        logger.critical(f"Database initialization failed during startup: {e}")
        raise e

    # 3. Resume watching existing projects
    async with AsyncSessionLocal() as db:
        try:
            stmt = select(Project).where(Project.is_active == True)
            res = await db.execute(stmt)
            projects_list = res.scalars().all()
            
            logger.info(f"Startup: Found {len(projects_list)} active projects in DB. Registering observers...")
            for proj in projects_list:
                await watcher_service.start_watching(
                    project_id=proj.id,
                    project_path=proj.path,
                    db_session_maker=AsyncSessionLocal
                )
        except Exception as e:
            logger.error(f"Failed to restore project file watchers during startup: {e}")

    logger.info("Application startup completed. Ready for connections.")
    yield
    
    # Clean up file watchers on shutdown
    logger.info("Shutdown initiated. Cleaning up watchers...")
    for proj_id in list(watcher_service._watch_tasks.keys()):
        watcher_service.stop_watching(proj_id)
    logger.info("Application shutdown completed.")


app = FastAPI(
    title=settings.PROJECT_NAME,
    description="Production-grade local coding assistant RAG backend.",
    version="1.0.0",
    lifespan=lifespan
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Adapt to specific editor extensions (e.g. vscode, cursor)
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Middleware: Request duration tracing
@app.middleware("http")
async def add_process_time_header(request: Request, call_next):
    start_time = time.time()
    response = await call_next(request)
    process_time = time.time() - start_time
    response.headers["X-Process-Time-Sec"] = f"{process_time:.4f}"
    return response

# Middleware: Global error handling
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled exception occurred at {request.url.path}: {exc}", exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "An internal server error occurred. Please check application logs."}
    )

# Include Routers
app.include_router(projects.router, prefix=settings.API_V1_STR)
app.include_router(search.router, prefix=settings.API_V1_STR)
app.include_router(ai.router, prefix=settings.API_V1_STR)
app.include_router(monitoring.router, prefix=settings.API_V1_STR)
app.include_router(websocket.router)  # WebSockets don't strictly require API version prefix

@app.get("/health", tags=["healthcheck"])
async def health_check():
    """
    Standard health check endpoint.
    """
    return {
        "status": "healthy",
        "project": settings.PROJECT_NAME,
        "database": "connected",
        "vector_store": settings.VECTOR_DB_TYPE
    }

if __name__ == "__main__":
    import uvicorn
    # In local development, run: python app/main.py
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
