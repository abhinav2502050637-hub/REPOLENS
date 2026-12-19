import axios, { AxiosError } from "axios";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() || "http://127.0.0.1:8000";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  headers: {
    "Content-Type": "application/json",
  },
});

export function extractApiError(error: unknown, fallback = "Unexpected error"): string {
  if (axios.isAxiosError(error)) {
    const axiosErr = error as AxiosError<{ detail?: string }>;
    if (axiosErr.response?.data?.detail) {
      return axiosErr.response.data.detail;
    }
    if (axiosErr.code === "ERR_NETWORK" || !axiosErr.response) {
      return `Unable to reach RepoLens API at ${API_BASE_URL}. Ensure the FastAPI server is running.`;
    }
    if (axiosErr.code === "ECONNABORTED") {
      return "Request timed out while waiting for the server.";
    }
    return axiosErr.message || fallback;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}
