import { useSettingsStore } from "../stores/useSettingsStore";
import { useAuthStore } from "../stores/useAuthStore";
import { Project, ProjectStatus, FileMetadata, SearchResult, RefactorResponse } from "../types";

async function request(path: string, options: RequestInit = {}) {
  const { apiUrl, mockMode } = useSettingsStore.getState();
  const { token } = useAuthStore.getState();

  // If mockMode is on, let the calling function handle mock interception
  if (mockMode) {
    throw new Error("Mock Mode Enabled");
  }

  const headers = new Headers(options.headers || {});
  headers.set("Content-Type", "application/json");
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${apiUrl}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || `HTTP error ${response.status}`);
  }

  return response.json();
}

export const api = {
  // --- Projects ---
  async getProjects(): Promise<ProjectStatus[]> {
    const { mockMode } = useSettingsStore.getState();
    if (mockMode) {
      return [
        {
          project_id: 1,
          name: "Local AI Code Assistant",
          path: "d:/Coding/AntiGravity/AI-coding",
          file_count: 32,
          last_indexed_at: new Date(Date.now() - 3600000).toISOString(),
          latest_job: {
            id: "job-1",
            project_id: 1,
            status: "completed",
            progress: 100.0,
            processed_files: 32,
            total_files: 32,
            started_at: new Date(Date.now() - 3700000).toISOString(),
            completed_at: new Date(Date.now() - 3600000).toISOString(),
          }
        },
        {
          project_id: 2,
          name: "E-Commerce Microservices Backend",
          path: "c:/Projects/Microservices-API",
          file_count: 512,
          last_indexed_at: new Date(Date.now() - 86400000).toISOString(),
          latest_job: {
            id: "job-2",
            project_id: 2,
            status: "completed",
            progress: 100.0,
            processed_files: 512,
            total_files: 512,
            started_at: new Date(Date.now() - 87000000).toISOString(),
            completed_at: new Date(Date.now() - 86400000).toISOString(),
          }
        }
      ];
    }
    return request("/api/v1/projects/status");
  },

  async indexProject(path: string, name: string): Promise<{ project: any; job: any }> {
    const { mockMode } = useSettingsStore.getState();
    if (mockMode) {
      await new Promise(resolve => setTimeout(resolve, 500));
      return {
        project: { id: 3, name, path, is_active: true, created_at: new Date().toISOString() },
        job: { id: "job-mock-3", status: "running", progress: 0, processed_files: 0, total_files: 100, started_at: new Date().toISOString() }
      };
    }
    return request("/api/v1/projects/index", {
      method: "POST",
      body: JSON.stringify({ path, name })
    });
  },

  async deleteProjectIndex(projectId: number): Promise<{ message: string }> {
    const { mockMode } = useSettingsStore.getState();
    if (mockMode) {
      await new Promise(resolve => setTimeout(resolve, 300));
      return { message: "Successfully deleted project index." };
    }
    return request(`/api/v1/projects/index?project_id=${projectId}`, {
      method: "DELETE"
    });
  },

  // --- Search ---
  async searchSemantic(projectId: number, query: string, topK = 5): Promise<SearchResult[]> {
    const { mockMode } = useSettingsStore.getState();
    if (mockMode) {
      await new Promise(resolve => setTimeout(resolve, 400));
      return getMockSearchResults(query);
    }
    return request("/api/v1/search/semantic", {
      method: "POST",
      body: JSON.stringify({ project_id: projectId, query, top_k: topK })
    });
  },

  async searchHybrid(projectId: number, query: string, topK = 5): Promise<SearchResult[]> {
    const { mockMode } = useSettingsStore.getState();
    if (mockMode) {
      await new Promise(resolve => setTimeout(resolve, 500));
      return getMockSearchResults(query);
    }
    return request("/api/v1/search/hybrid", {
      method: "POST",
      body: JSON.stringify({ project_id: projectId, query, top_k: topK })
    });
  },

  // --- AI Code assistant functions ---
  async explainCode(code: string): Promise<string> {
    const { mockMode } = useSettingsStore.getState();
    if (mockMode) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      return `### Code Explanation Summary
This segment implements a standard decorator or utility middleware. 
Here is a breakdown of what the code does:
1. **Importing Modules**: Imports the required libraries like \`functools\` or \`time\` to carry out execution tracing.
2. **State and Context Binding**: The wrapper logs details before entering execution and measures duration after completion.
3. **Execution safety**: In case the inner call errors, the wrapper cleanly logs it and raises it further.`;
    }
    
    // HTTP non-streaming fallback
    const res = await request("/api/v1/ai/explain", {
      method: "POST",
      body: JSON.stringify({ code })
    });
    return res;
  },

  async refactorCode(code: string): Promise<RefactorResponse> {
    const { mockMode } = useSettingsStore.getState();
    if (mockMode) {
      await new Promise(resolve => setTimeout(resolve, 1200));
      return {
        issues: [
          {
            issue: "High Cognitive Complexity in nested branches",
            severity: "high",
            recommendation: "Flatten nested if-statements by utilizing guard clauses early in the function execution flow.",
            refactored_code: `// Refactored with early returns
function processOrder(order) {
  if (!order) return { success: false, reason: "No order provided" };
  if (order.status !== 'pending') return { success: false, reason: "Order is not pending" };
  if (!order.items || order.items.length === 0) return { success: false, reason: "Empty items list" };
  
  return executeOrderProcess(order);
}`
          },
          {
            issue: "Unused imports detected",
            severity: "low",
            recommendation: "Remove 'import os' and 'import sys' if they are not referenced in the file logic.",
            refactored_code: `// Removed unused imports
// Only kept necessary path utils
import { Path } from "path";`
          }
        ]
      };
    }
    return request("/api/v1/ai/refactor", {
      method: "POST",
      body: JSON.stringify({ code })
    });
  },

  async generateDocs(code: string, format = "markdown"): Promise<{ documentation: string }> {
    const { mockMode } = useSettingsStore.getState();
    if (mockMode) {
      await new Promise(resolve => setTimeout(resolve, 900));
      return {
        documentation: `## API Endpoint Documentation
### Description
This utility calculates session properties.

### Parameters
- \`code_snippet\` (string): Source code text.
- \`format_type\` (string): Format output type (default: 'markdown').

### Output
Returns a markdown string containing generated inline commentaries.`
      };
    }
    return request("/api/v1/ai/generate-docs", {
      method: "POST",
      body: JSON.stringify({ code, format })
    });
  },

  async generateTests(code: string): Promise<{ test_cases: string }> {
    const { mockMode } = useSettingsStore.getState();
    if (mockMode) {
      await new Promise(resolve => setTimeout(resolve, 1100));
      return {
        test_cases: `import pytest
from unittest.mock import Mock

@pytest.mark.asyncio
async def test_execution_flow():
    # Setup mock dependency
    mock_db = Mock()
    mock_db.execute.return_value = "success"
    
    # Run target test execution
    res = await process_workflow(db=mock_db, data="payload")
    assert res == "success"
`
      };
    }
    return request("/api/v1/ai/generate-tests", {
      method: "POST",
      body: JSON.stringify({ code })
    });
  },

  // --- Monitoring ---
  async getIndexedFiles(projectId: number): Promise<FileMetadata[]> {
    const { mockMode } = useSettingsStore.getState();
    if (mockMode) {
      return [
        { id: 1, file_path: "app/main.py", language: "python", last_modified: new Date().toISOString(), classes_count: 0, functions_count: 5, imports_count: 8 },
        { id: 2, file_path: "app/core/config.py", language: "python", last_modified: new Date().toISOString(), classes_count: 1, functions_count: 1, imports_count: 4 },
        { id: 3, file_path: "app/parsers/base.py", language: "python", last_modified: new Date().toISOString(), classes_count: 4, functions_count: 8, imports_count: 3 },
        { id: 4, file_path: "app/indexing/engine.py", language: "python", last_modified: new Date().toISOString(), classes_count: 1, functions_count: 4, imports_count: 9 },
        { id: 5, file_path: "app/websocket/manager.py", language: "python", last_modified: new Date().toISOString(), classes_count: 1, functions_count: 4, imports_count: 3 },
      ];
    }
    return request(`/api/v1/monitoring/files?project_id=${projectId}`);
  }
};

// --- Mock Search Helpers ---
function getMockSearchResults(query: string): SearchResult[] {
  const q = query.toLowerCase();
  if (q.includes("auth") || q.includes("jwt")) {
    return [
      {
        score: 0.945,
        file: "app/core/security.py",
        function: "verify_token",
        class: "",
        code_snippet: `def verify_token(token: str) -> Union[str, None]:
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        return payload.get("sub")
    except JWTError:
        return None`,
        language: "python",
        start_line: 25,
        end_line: 32,
        chunk_id: "chunk-sec-1"
      },
      {
        score: 0.892,
        file: "app/api/auth.py",
        function: "login_user",
        class: "",
        code_snippet: `async def login_user(form_data: OAuth2PasswordRequestForm = Depends(), db: AsyncSession = Depends(get_db)):
    user = await authenticate_user(db, form_data.username, form_data.password)
    access_token = create_access_token(subject=user.username)
    return {"access_token": access_token, "token_type": "bearer"}`,
        language: "python",
        start_line: 12,
        end_line: 18,
        chunk_id: "chunk-auth-1"
      }
    ];
  }
  
  if (q.includes("parser") || q.includes("tree")) {
    return [
      {
        score: 0.923,
        file: "app/parsers/python.py",
        function: "_walk_node",
        class: "PythonParser",
        code_snippet: `def _walk_node(self, node: Node, code_bytes: bytes, code_str: str, result: ParserResult, parent: Optional[Node] = None):
    node_type = node.type
    if node_type == "class_definition":
        name_node = node.child_by_field_name("name")
        class_name = self._get_node_text(name_node, code_bytes) if name_node else "UnknownClass"
        docstring = self._get_docstring(node, code_bytes)
        # ... add ParsedDefinition to results ...`,
        language: "python",
        start_line: 12,
        end_line: 24,
        chunk_id: "chunk-parser-py"
      }
    ];
  }

  // Default mock results
  return [
    {
      score: 0.812,
      file: "app/main.py",
      function: "lifespan",
      class: "",
      code_snippet: `@asynccontextmanager
async def lifespan(app: FastAPI):
    setup_logging()
    await init_db()
    # Resume watching projects
    yield
    logger.info("Shutdown completed.")`,
      language: "python",
      start_line: 15,
      end_line: 26,
      chunk_id: "chunk-main-life"
    }
  ];
}
export type { SearchResult };
