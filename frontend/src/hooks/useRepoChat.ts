import { useCallback, useEffect, useState } from "react";
import { extractApiError } from "../services/apiClient";
import { repoService } from "../services/repoService";
import { storageService } from "../services/storageService";
import type { ChatTurn } from "../types/chat";

export function useRepoChat(repoId: string, isReady: boolean) {
  const [turns, setTurns] = useState<ChatTurn[]>(() =>
    storageService.loadChatHistory(repoId)
  );
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    setTurns(storageService.loadChatHistory(repoId));
    setIsSending(false);
  }, [repoId]);

  useEffect(() => {
    storageService.saveChatHistory(repoId, turns);
  }, [repoId, turns]);

  const sendQuestion = useCallback(
    async (rawQuestion: string) => {
      const question = rawQuestion.trim();
      if (!question || !isReady || isSending) return;

      const userTurn: ChatTurn = {
        id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: "user",
        content: question,
        createdAt: new Date().toISOString(),
      };

      const historyPayload = turns
        .filter((t) => !t.error)
        .map((t) => ({ role: t.role, content: t.content }));

      setTurns((prev) => [...prev, userTurn]);
      setIsSending(true);

      try {
        const res = await repoService.chatWithRepository(repoId, {
          question,
          history: historyPayload,
        });

        const assistantTurn: ChatTurn = {
          id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          role: "assistant",
          content: res.answer_markdown,
          citations: res.citations,
          createdAt: new Date().toISOString(),
        };
        setTurns((prev) => [...prev, assistantTurn]);
      } catch (err) {
        const msg = extractApiError(err, "Failed to generate answer.");
        const errorTurn: ChatTurn = {
          id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          role: "assistant",
          content: msg,
          error: msg,
          createdAt: new Date().toISOString(),
        };
        setTurns((prev) => [...prev, errorTurn]);
      } finally {
        setIsSending(false);
      }
    },
    [repoId, isReady, isSending, turns]
  );

  const clearHistory = useCallback(() => {
    setTurns([]);
    storageService.clearChatHistory(repoId);
  }, [repoId]);

  return {
    turns,
    isSending,
    sendQuestion,
    clearHistory,
  };
}
