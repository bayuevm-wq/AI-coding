# Local AI Code Assistant Backend

A production-grade, offline-first backend service for AI-powered local code assistants. This system automatically indexes, parses, and implements semantic search on local code projects using Local LLMs (Ollama) and local Vector Databases (Qdrant or ChromaDB).

---

## Key Features

1. **Incremental Project Indexing**: Scans project folders recursively, respects exclusions (`.git`, `node_modules`, etc.), checks file hashes to index only modified or new files, and cleans deleted files from metadata and vector databases.
2. **AST Parsing via Tree-sitter**: Extracts classes, functions, methods, docstrings, imports, and dependencies across Python, JavaScript, TypeScript, C++, Go, and Rust.
3. **Semantic Chunker**: Cuts source files along structural boundaries (e.g. keeping functions or classes intact) for superior RAG context.
4. **Caching Embedding Pipeline**: Batches embedding requests, implements exponential backoff retries, and maintains a local SQLite cache to avoid regenerating embeddings for unchanged code.
5. **Hybrid Search (Semantic + Keyword)**: Merges vector cosine similarity search with relational SQL substring searches using Reciprocal Rank Fusion (RRF) for search precision.
6. **Local LLM RAG & Code Generator**: Interfaces with Ollama to stream responses, pack contexts, explain code, refactor code, generate docs, and build `pytest` unit tests.
7. **Real-time File Monitor**: Uses an async file watcher to observer active projects, applies debouncing logic, and auto-updates indexes on save.
8. **Full-Duplex WebSockets**: Includes channels for tracking live indexing progress updates and two-way streaming chat interactions.

---

## System Architecture

The project follows a **Modular Monolith** combined with **Clean Architecture** patterns:

```
backend/
├── app/
│   ├── api/             # FastAPI request routers
│   ├── core/            # Config, security, logging
│   ├── database/        # Async SQLAlchemy and Vector Store client
│   ├── models/          # Relational database models
│   ├── schemas/         # Pydantic request/response structures
│   ├── parsers/         # Tree-sitter parser implementations
│   ├── indexing/        # Scanning and semantic chunking engines
│   ├── embeddings/      # Embeddings queue, batching, and cache
│   ├── rag/             # Prompt templates and context building
│   ├── ai/              # Local Ollama client
│   ├── services/        # Business logic layer (Service Pattern)
│   ├── monitoring/      # Watchdog/watchfiles system observer
│   └── websocket/       # WebSocket connection registry
```

---

## Getting Started

### Prerequisites
- Python 3.12+
- Ollama (installed locally)
- C compiler (GCC/Clang, needed in rare cases for compiled Tree-sitter parsers)

---

### Local Setup

1. **Install and run Ollama**:
   - Download Ollama from [ollama.com](https://ollama.com).
   - Download the code generation model and embedding model:
     ```bash
     ollama pull qwen2.5-coder:7b
     ollama pull nomic-embed-text
     ```
   - Ensure Ollama is running (`http://localhost:11434`).

2. **Clone and navigate to backend**:
   ```bash
   cd backend
   ```

3. **Configure Environment**:
   Create a `.env` file in the `backend` folder:
   ```env
   PROJECT_NAME="Local AI Code Assistant"
   DATABASE_URL=sqlite+aiosqlite:///d:/Coding/AntiGravity/AI-coding/backend/data/metadata.db
   VECTOR_DB_TYPE=qdrant
   QDRANT_URL=memory  # Set to "http://localhost:6333" if running Qdrant in docker
   OLLAMA_BASE_URL=http://localhost:11434
   OLLAMA_CHAT_MODEL=qwen2.5-coder:7b
   OLLAMA_EMBED_MODEL=nomic-embed-text
   ```

4. **Install Dependencies**:
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows use: venv\Scripts\activate
   pip install -r requirements.txt
   ```

5. **Run the Application**:
   Start the FastAPI development server:
   ```bash
   python app/main.py
   # Or using uvicorn directly:
   uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
   ```
   Open `http://localhost:8000/docs` in your browser to view the Swagger API interface.

---

### Running via Docker Compose

Docker Compose will set up Qdrant as a dedicated container and run the FastAPI app.

1. **Run Docker Compose**:
   ```bash
   cd backend
   docker-compose -f docker/docker-compose.yml up --build
   ```
   - *Note*: The docker setup uses `host.docker.internal` to connect to your host's Ollama instance, taking full advantage of your local GPU accelerator.

---

## API Endpoints Guide

### 1. Project Indexing API
- **Index a Project**:
  ```bash
  curl -X POST "http://localhost:8000/api/v1/projects/index" \
       -H "Content-Type: application/json" \
       -d '{"path": "d:/Coding/AntiGravity/AI-coding/backend", "name": "AI Assistant Backend"}'
  ```
- **Check Project status**:
  ```bash
  curl -X GET "http://localhost:8000/api/v1/projects/status?project_id=1"
  ```
- **Delete Project Index**:
  ```bash
  curl -X DELETE "http://localhost:8000/api/v1/projects/index?project_id=1"
  ```

### 2. Search API
- **Semantic Search**:
  ```bash
  curl -X POST "http://localhost:8000/api/v1/search/semantic" \
       -H "Content-Type: application/json" \
       -d '{"project_id": 1, "query": "watchfiles observer", "top_k": 3}'
  ```
- **Hybrid Search (Semantic + Keywords)**:
  ```bash
  curl -X POST "http://localhost:8000/api/v1/search/hybrid" \
       -H "Content-Type: application/json" \
       -d '{"project_id": 1, "query": "Tree-sitter parser", "top_k": 3}'
  ```

### 3. AI Assistant API
- **Explain Code**:
  ```bash
  curl -X POST "http://localhost:8000/api/v1/ai/explain" \
       -H "Content-Type: application/json" \
       -d '{"code": "def hello(): print(\"hi\")"}'
  ```
- **Refactor Code**:
  ```bash
  curl -X POST "http://localhost:8000/api/v1/ai/refactor" \
       -H "Content-Type: application/json" \
       -d '{"code": "def calculate(a,b): return a+b"}'
  ```

---

## WebSocket Integrations

### Indexing Channel (`ws://localhost:8000/ws/indexing`)
Connect to this socket to receive real-time updates of background indexing progress.
- Payload events:
  - `{"event": "PROGRESS", "processed": 5, "total": 20, "progress": 25.0}`
  - `{"event": "REINDEX_COMPLETED", "progress": 100.0}`

### Chat Channel (`ws://localhost:8000/ws/chat`)
Full-duplex chat stream.
1. Send JSON:
   ```json
   {
     "project_id": 1,
     "question": "How do we initialize the vector store?"
   }
   ```
2. Server Streams back JSON messages:
   - `{"event": "SESSION", "session_id": "uuid-here"}`
   - `{"event": "TOKEN", "token": "The"}`
   - `{"event": "TOKEN", "token": " vector"}`
   - `{"event": "DONE"}`

---

## Running Tests
Run tests using pytest:
```bash
pytest tests/
```
