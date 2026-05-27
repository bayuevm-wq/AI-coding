export interface Project {
  id: number;
  name: string;
  path: string;
  created_at: string;
  last_indexed_at?: string;
  is_active: boolean;
}

export type IndexingStatus = "pending" | "running" | "completed" | "failed" | "stopped";

export interface IndexingJob {
  id: string;
  project_id: number;
  status: IndexingStatus;
  progress: number;
  processed_files: number;
  total_files: number;
  error_message?: string;
  started_at: string;
  completed_at?: string;
}

export interface ProjectStatus {
  project_id: number;
  name: string;
  path: string;
  file_count: number;
  last_indexed_at?: string;
  latest_job?: IndexingJob;
}

export interface FileMetadata {
  id: number;
  file_path: string;
  language: string;
  last_modified: string;
  classes_count: number;
  functions_count: number;
  imports_count: number;
}

export interface ChatSource {
  file: string;
  start_line: number;
  end_line: number;
  function?: string;
  score: number;
}

export interface ChatMessage {
  id?: number;
  role: "system" | "user" | "assistant";
  content: string;
  context_sources?: ChatSource[];
  created_at?: string;
}

export interface ChatSession {
  id: string;
  project_id: number;
  title: string;
  created_at: string;
  messages: ChatMessage[];
}

export interface SearchResult {
  score: number;
  file: string;
  function: string;
  class: string;
  code_snippet: string;
  language: string;
  start_line: number;
  end_line: number;
  chunk_id: string;
}

export interface RefactorIssue {
  issue: string;
  severity: "high" | "medium" | "low";
  recommendation: string;
  refactored_code?: string;
}

export interface RefactorResponse {
  issues: RefactorIssue[];
}

export interface APIError {
  detail: string;
}
