export type RepoStatus = "indexing" | "ready" | "failed";

export interface HealthResponse {
  status: string;
}

export interface IngestRequest {
  github_url: string;
}

export interface RepositoryResponse {
  id: string;
  github_url: string;
  owner: string;
  repo_name: string;
  default_branch: string;
  file_tree: string;
  files: string[];
  chunk_count: number;
  status: RepoStatus;
  error_message: string | null;
  created_at: string;
}

export interface FileContentResponse {
  repo_id: string;
  path: string;
  content: string;
  line_count: number;
}

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ChatRequest {
  question: string;
  history: ChatMessage[];
}

export interface Citation {
  file_path: string;
  start_line: number;
  end_line: number;
  reason: string;
}

export interface RagResponse {
  answer_markdown: string;
  citations: Citation[];
}
