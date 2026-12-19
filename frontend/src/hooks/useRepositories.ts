import { useCallback, useEffect, useRef, useState } from "react";
import { extractApiError } from "../services/apiClient";
import { repoService } from "../services/repoService";
import { storageService } from "../services/storageService";
import type { RepositoryResponse } from "../types/api";

interface UseRepositoriesOptions {
  onStatusTransition?: (repo: RepositoryResponse) => void;
}

export function useRepositories(options?: UseRepositoriesOptions) {
  const [repositories, setRepositories] = useState<RepositoryResponse[]>(() =>
    storageService.loadRepositories()
  );
  const [isSyncingList, setIsSyncingList] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const transitionCbRef = useRef(options?.onStatusTransition);
  transitionCbRef.current = options?.onStatusTransition;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    storageService.saveRepositories(repositories);
  }, [repositories]);

  const upsertRepo = useCallback((updated: RepositoryResponse) => {
    setRepositories((prev) => {
      const idx = prev.findIndex((r) => r.id === updated.id);
      if (idx === -1) return [updated, ...prev];
      const existing = prev[idx];
      if (existing.status === "indexing" && updated.status !== "indexing") {
        transitionCbRef.current?.(updated);
      }
      const next = [...prev];
      next[idx] = updated;
      return next;
    });
  }, []);

  const syncStoredRepositories = useCallback(async () => {
    const current = storageService.loadRepositories();
    if (current.length === 0) return;

    setIsSyncingList(true);
    try {
      const results = await Promise.allSettled(
        current.map((repo) => repoService.getRepository(repo.id))
      );
      if (!mountedRef.current) return;

      setRepositories((prev) =>
        prev.map((existing) => {
          const idx = current.findIndex((c) => c.id === existing.id);
          if (idx === -1) return existing;
          const res = results[idx];
          if (res.status !== "fulfilled") return existing;
          if (existing.status === "indexing" && res.value.status !== "indexing") {
            transitionCbRef.current?.(res.value);
          }
          return res.value;
        })
      );
    } finally {
      if (mountedRef.current) {
        setIsSyncingList(false);
      }
    }
  }, []);

  useEffect(() => {
    void syncStoredRepositories();
  }, [syncStoredRepositories]);

  const indexingIdsKey = repositories
    .filter((r) => r.status === "indexing")
    .map((r) => r.id)
    .sort()
    .join(",");

  useEffect(() => {
    if (!indexingIdsKey) return;
    const ids = indexingIdsKey.split(",");

    const pollOnce = async () => {
      const settled = await Promise.allSettled(
        ids.map((id) => repoService.getRepository(id))
      );
      if (!mountedRef.current) return;
      settled.forEach((result) => {
        if (result.status === "fulfilled") {
          upsertRepo(result.value);
        }
      });
    };

    const timer = window.setInterval(() => {
      void pollOnce();
    }, 1800);

    return () => window.clearInterval(timer);
  }, [indexingIdsKey, upsertRepo]);

  const addRepository = useCallback(
    async (githubUrl: string): Promise<RepositoryResponse | null> => {
      const trimmed = githubUrl.trim();
      if (!trimmed) {
        setAddError("Please enter a public GitHub repository URL.");
        return null;
      }

      setIsAdding(true);
      setAddError(null);
      try {
        const created = await repoService.ingestRepository(trimmed);
        if (mountedRef.current) {
          upsertRepo(created);
        }
        return created;
      } catch (err) {
        if (mountedRef.current) {
          setAddError(extractApiError(err, "Failed to start repository ingestion."));
        }
        return null;
      } finally {
        if (mountedRef.current) {
          setIsAdding(false);
        }
      }
    },
    [upsertRepo]
  );

  const refreshRepository = useCallback(
    async (repoId: string): Promise<RepositoryResponse | null> => {
      try {
        const fresh = await repoService.getRepository(repoId);
        if (mountedRef.current) {
          upsertRepo(fresh);
        }
        return fresh;
      } catch {
        return null;
      }
    },
    [upsertRepo]
  );

  const removeRepository = useCallback((repoId: string) => {
    setRepositories((prev) => prev.filter((r) => r.id !== repoId));
    storageService.clearChatHistory(repoId);
  }, []);

  const clearAddError = useCallback(() => setAddError(null), []);

  return {
    repositories,
    isSyncingList,
    isAdding,
    addError,
    clearAddError,
    addRepository,
    refreshRepository,
    removeRepository,
    syncStoredRepositories,
  };
}
