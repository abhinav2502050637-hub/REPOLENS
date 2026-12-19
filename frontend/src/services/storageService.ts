import type { RepositoryResponse } from "../types/api";
import type { ChatTurn } from "../types/chat";

const REPOS_STORAGE_KEY = "repolens.repositories.v1";
const CHAT_STORAGE_PREFIX = "repolens.chat.v1.";

export const storageService = {
  loadRepositories(): RepositoryResponse[] {
    try {
      const raw = window.localStorage.getItem(REPOS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as RepositoryResponse[]) : [];
    } catch {
      return [];
    }
  },

  saveRepositories(repos: RepositoryResponse[]): void {
    try {
      window.localStorage.setItem(REPOS_STORAGE_KEY, JSON.stringify(repos));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  },

  loadChatHistory(repoId: string): ChatTurn[] {
    try {
      const raw = window.localStorage.getItem(`${CHAT_STORAGE_PREFIX}${repoId}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as ChatTurn[]) : [];
    } catch {
      return [];
    }
  },

  saveChatHistory(repoId: string, turns: ChatTurn[]): void {
    try {
      window.localStorage.setItem(
        `${CHAT_STORAGE_PREFIX}${repoId}`,
        JSON.stringify(turns)
      );
    } catch {
      // Ignore storage errors
    }
  },

  clearChatHistory(repoId: string): void {
    try {
      window.localStorage.removeItem(`${CHAT_STORAGE_PREFIX}${repoId}`);
    } catch {
      // Ignore storage errors
    }
  },
};
