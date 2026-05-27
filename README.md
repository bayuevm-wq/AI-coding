# Antigravity: Local AI Code Assistant

Antigravity is a production-grade, local-first AI coding companion designed to index, analyze, search, and refactor codebases completely offline. It leverages AST tree parsing, vector databases, hybrid search pipelines, and local large language models (LLMs) to deliver an experience similar to GitHub Copilot or Cursor while keeping your source code 100% private.

---

## 🌟 Key Features

### 🔌 Backend Engine (`/backend`)
- **Multi-Language AST Parsing**: Extract syntax nodes, classes, functions, and imports using **Tree-sitter**.
- **Hybrid Search Pipeline**: Combined keyword search (**BM25**) and semantic vector search using **Qdrant** for high-precision context retrieval.
- **Dynamic File Watcher**: Observes the local filesystem in real-time, executing debounced incremental re-indexing on file modifications.
- **Ollama Integration**: Streams chat completion tokens offline using models like `qwen2.5-coder:7b` and embedding generators like `nomic-embed-text`.
- **Full-Duplex WebSockets**: Broadcasts real-time workspace indexing stats, parser counts, and connection statuses.

### 💻 Web UI Dashboard (`/frontend`)
- **Next.js 15+ & Tailwind CSS v4**: A premium, dark-mode developer interface with sleek transitions.
- **Integrated Monaco Code Editor**: Interactive code explorer panels with inline triggers for code explanations, tests, and documentation generation.
- **SOLID Diagnostics Dashboard**: Highlights syntax issues and code smell violations categorized by severity (High, Medium, Low) with side-by-side diff comparisons.

### 📱 Mobile Companion App (`/mobile`)
- **React Native Expo & TypeScript**: A mobile-first developer panel optimized for phone viewports.
- **Monaco-like Native Code Viewer**: Lightweight, regex-based syntax highlighting scroll panel with horizontal/vertical scrolling.
- **WebSocket progress indicator**: Watch index metrics, file feeds, and streaming AI outputs on physical devices.
- **Interactive Sandbox Mode**: Offers a fully simulated offline mock pipeline for quick demo sessions without spinning up Ollama or Docker.

---

## 🏗️ System Architecture

```mermaid
graph TD
    User([Developer / IDE]) -->|NextJS Web Dashboard| Web[Web Client]
    User -->|React Native App| Mobile[Mobile Client]
    
    Web -->|Zustand State| WebZustand[Zustand Web Stores]
    Web -->|HTTP requests| WebAPI[api.ts Web Client]
    Web -->|WebSocket| WebWS[useWebSocket Hook]
    
    Mobile -->|Zustand State| MobZustand[Zustand Mobile Stores]
    Mobile -->|HTTP requests| MobAPI[api.ts Mobile Client]
    Mobile -->|WebSocket| MobWS[useWebSocket Hook]
    
    subgraph Local Python Backend
        FastAPI[FastAPI Server]
        SQLDB[(SQLite Metadata)]
        VectorDB[(Qdrant Vector DB)]
        Ollama[Ollama LLM Instance]
        FSWatcher[watchfiles OS Observer]
    end
    
    WebAPI -->|HTTP REST| FastAPI
    WebWS -->|WS Event Streams| FastAPI
    
    MobAPI -->|HTTP REST via 10.0.2.2| FastAPI
    MobWS -->|WebSocket via 10.0.2.2| FastAPI
    
    FastAPI --> SQLDB
    FastAPI --> VectorDB
    FastAPI --> Ollama
    FSWatcher -->|FS Events| FastAPI
```

---

## 🚀 Getting Started

### Prerequisites
- Python 3.12+
- Node.js 18+ & npm
- Docker (for Qdrant vector database)
- [Ollama](https://ollama.com/)

---

### 1. Setting Up the Local Backend

1. **Clone the repository and enter the backend directory**:
   ```bash
   cd backend
   ```

2. **Create a virtual environment and install dependencies**:
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows use: venv\Scripts\activate
   pip install -r requirements.txt
   ```

3. **Spin up the Qdrant database via Docker**:
   ```bash
   docker run -p 6333:6333 -p 6334:6334 -v qdrant_storage:/qdrant/storage qdrant/qdrant
   ```

4. **Prepare local LLM models using Ollama**:
   ```bash
   ollama pull qwen2.5-coder:7b
   ollama pull nomic-embed-text
   ```

5. **Configure environment parameters**:
   Create a `.env` file in the root of `/backend`:
   ```ini
   DATABASE_URL=sqlite:///./assistant.db
   QDRANT_HOST=localhost
   QDRANT_PORT=6333
   OLLAMA_BASE_URL=http://localhost:11434
   CHAT_MODEL=qwen2.5-coder:7b
   EMBEDDING_MODEL=nomic-embed-text
   ```

6. **Run the FastAPI server**:
   ```bash
   uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
   ```
   The backend API documentation will be available at `http://127.0.0.1:8000/docs`.

---

### 2. Setting Up the Web Dashboard

1. **Navigate to the frontend folder**:
   ```bash
   cd ../frontend
   ```

2. **Install Node packages**:
   ```bash
   npm install
   ```

3. **Run the developer server**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.

---

### 3. Setting Up the Mobile Companion App

1. **Navigate to the mobile folder**:
   ```bash
   cd ../mobile
   ```

2. **Install Expo packages**:
   ```bash
   npm install
   ```

3. **Run the mobile app bundle**:
   ```bash
   npm run android  # Or 'npm run ios' / 'npm run web'
   ```
   *Note: If running on the Android Emulator, the application defaults its target API host to `10.0.2.2:8000` to automatically tunnel back to the host machine's localhost.*

---

## 🧪 Running Tests

To verify AST parsers and semantic chunking engines, run the Python test suite:
```bash
cd backend
pytest
```

To typecheck the React Native application:
```bash
cd mobile
npx tsc --noEmit
```

---

## 💡 Sandbox Mode (Offline Mode)
Both the web frontend and mobile companion applications support **Sandbox Mode**. If you do not have Docker running, or if Ollama is not active:
1. Turn on the **Demo Sandbox Mode** pill in the top header section.
2. The UI client will automatically intercept requests and inject simulated metadata feeds (projects, file structure, structural code diagnostics, and typing streaming models). This allows full UI evaluation instantly.

---

## 📄 License
This project is licensed under the MIT License - see the LICENSE file for details.
