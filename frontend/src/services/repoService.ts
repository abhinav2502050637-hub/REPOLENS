import { apiClient } from "./apiClient";
import type {
  ChatRequest,
  FileContentResponse,
  HealthResponse,
  IngestRequest,
  RagResponse,
  RepositoryResponse,
} from "../types/api";

export const repoService = {
  async checkHealth(): Promise<HealthResponse> {
    const { data } = await apiClient.get<HealthResponse>("/api/health", {
      timeout: 5000,
    });
    return data;
  },

  async ingestRepository(githubUrl: string): Promise<RepositoryResponse> {
    const payload: IngestRequest = { github_url: githubUrl };
    const { data } = await apiClient.post<RepositoryResponse>(
      "/api/repos/ingest",
      payload
    );
    return data;
  },

  async getRepository(repoId: string): Promise<RepositoryResponse> {
    const { data } = await apiClient.get<RepositoryResponse>(
      `/api/repos/${encodeURIComponent(repoId)}`
    );
    return data;
  },

  async getRepositoryFile(
    repoId: string,
    path: string
  ): Promise<FileContentResponse> {
    const { data } = await apiClient.get<FileContentResponse>(
      `/api/repos/${encodeURIComponent(repoId)}/file`,
      { params: { path } }
    );
    return data;
  },

  async chatWithRepository(
    repoId: string,
    payload: ChatRequest
  ): Promise<RagResponse> {
    const { data } = await apiClient.post<RagResponse>(
      `/api/repos/${encodeURIComponent(repoId)}/chat`,
      payload,
      { timeout: 120000 }
    );
    return data;
  },
};
