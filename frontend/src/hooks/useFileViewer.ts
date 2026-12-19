import { useCallback, useEffect, useRef, useState } from "react";
import { extractApiError } from "../services/apiClient";
import { repoService } from "../services/repoService";
import type { CodeSelection } from "../types/chat";

export function useFileViewer(repoId: string) {
  const [selection, setSelection] = useState<CodeSelection | null>(null);
  const [content, setContent] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cacheRef = useRef<Map<string, string>>(new Map());
  const inflightRef = useRef<Map<string, Promise<string>>>(new Map());
  const requestIdRef = useRef(0);

  useEffect(() => {
    setSelection(null);
    setContent(null);
    setIsLoading(false);
    setError(null);
  }, [repoId]);

  const fetchCachedContent = useCallback(
    async (path: string): Promise<string> => {
      const cacheKey = `${repoId}:${path}`;
      const cached = cacheRef.current.get(cacheKey);
      if (cached !== undefined) return cached;

      const existing = inflightRef.current.get(cacheKey);
      if (existing) return existing;

      const promise = repoService
        .getRepositoryFile(repoId, path)
        .then((res) => {
          cacheRef.current.set(cacheKey, res.content);
          return res.content;
        })
        .finally(() => {
          inflightRef.current.delete(cacheKey);
        });

      inflightRef.current.set(cacheKey, promise);
      return promise;
    },
    [repoId]
  );

  const openFile = useCallback(
    async (
      path: string,
      opts?: { startLine?: number; endLine?: number; reason?: string }
    ) => {
      const nextSelection: CodeSelection = {
        path,
        startLine: opts?.startLine,
        endLine: opts?.endLine,
        reason: opts?.reason,
        nonce: Date.now() + Math.random(),
      };
      setSelection(nextSelection);
      setError(null);

      const cacheKey = `${repoId}:${path}`;
      const cached = cacheRef.current.get(cacheKey);
      if (cached !== undefined) {
        setContent(cached);
        setIsLoading(false);
        return;
      }

      const currentReq = ++requestIdRef.current;
      setIsLoading(true);
      try {
        const text = await fetchCachedContent(path);
        if (requestIdRef.current === currentReq) {
          setContent(text);
        }
      } catch (err) {
        if (requestIdRef.current === currentReq) {
          setContent(null);
          setError(extractApiError(err, "Failed to load file contents."));
        }
      } finally {
        if (requestIdRef.current === currentReq) {
          setIsLoading(false);
        }
      }
    },
    [repoId, fetchCachedContent]
  );

  const getSnippetPreview = useCallback(
    async (
      path: string,
      startLine: number,
      endLine: number
    ): Promise<Array<{ lineNo: number; text: string }>> => {
      const fullText = await fetchCachedContent(path);
      const allLines = fullText.split(/\r?\n/);
      const clampedStart = Math.max(1, startLine);
      const clampedEnd = Math.min(allLines.length, Math.max(clampedStart, endLine), clampedStart + 7);
      const result: Array<{ lineNo: number; text: string }> = [];
      for (let ln = clampedStart; ln <= clampedEnd; ln += 1) {
        result.push({ lineNo: ln, text: allLines[ln - 1] ?? "" });
      }
      return result;
    },
    [fetchCachedContent]
  );

  const clearCitationHighlight = useCallback(() => {
    setSelection((prev) =>
      prev
        ? {
            path: prev.path,
            nonce: prev.nonce,
          }
        : null
    );
  }, []);

  return {
    selection,
    content,
    isLoading,
    error,
    openFile,
    getSnippetPreview,
    clearCitationHighlight,
  };
}
