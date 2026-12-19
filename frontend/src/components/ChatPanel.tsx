import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertCircle,
  ArrowUpRight,
  Bot,
  Send,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import type { Citation } from "../types/api";
import type { ChatTurn, CodeSelection } from "../types/chat";
import { CitationCard } from "./CitationCard";
import { ChatThinkingSkeleton } from "./Skeleton";

const STARTER_PROMPTS = [
  "How is this repository structured?",
  "Where are the main entry points and routes?",
  "Trace the core data flow end to end",
];

interface ChatPanelProps {
  turns: ChatTurn[];
  isReady: boolean;
  isSending: boolean;
  activeSelection: CodeSelection | null;
  onSendQuestion: (question: string) => void;
  onSelectCitation: (citation: Citation) => void;
  onGetSnippet?: (
    path: string,
    startLine: number,
    endLine: number
  ) => Promise<Array<{ lineNo: number; text: string }>>;
  onClearHistory: () => void;
}

export function ChatPanel({
  turns,
  isReady,
  isSending,
  activeSelection,
  onSendQuestion,
  onSelectCitation,
  onGetSnippet,
  onClearHistory,
}: ChatPanelProps) {
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns, isSending]);

  const submit = () => {
    const trimmed = input.trim();
    if (!trimmed || !isReady || isSending) return;
    onSendQuestion(trimmed);
    setInput("");
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <aside className="flex h-full min-w-0 flex-col bg-[#111116]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#27272F] px-4 py-2.5 shrink-0">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-[#8B5CF6]" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
            AI Assistant
          </span>
        </div>

        {turns.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            disabled={isSending}
            title="Clear conversation history"
            className="inline-flex items-center gap-1 rounded-[8px] px-2 py-1 text-[11px] text-zinc-500 transition duration-150 hover:bg-[#17171F] hover:text-zinc-200 disabled:opacity-40 cursor-pointer"
          >
            <Trash2 className="h-3 w-3" />
            Clear
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4 repolens-scroll">
        {turns.length === 0 && (
          <div className="rounded-[12px] border border-[#27272F] bg-[#17171F]/70 p-4">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-[8px] border border-[#8B5CF6]/30 bg-[#8B5CF6]/12 text-[#8B5CF6]">
                <Sparkles className="h-3.5 w-3.5" />
              </div>
              <div>
                <h2 className="text-xs font-semibold text-zinc-100">
                  Ask anything about this codebase
                </h2>
                <p className="text-[11px] text-zinc-500">
                  Answers grounded in indexed AST chunks
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-1.5">
              <p className="text-[11px] font-medium text-zinc-500">
                Suggested questions
              </p>
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={!isReady || isSending}
                  onClick={() => onSendQuestion(prompt)}
                  className="group flex w-full items-center justify-between gap-2 rounded-[9px] border border-[#27272F] bg-[#111116] px-3 py-2 text-left text-xs text-zinc-300 transition duration-150 hover:border-[#8B5CF6]/40 hover:bg-[#17171F] hover:text-zinc-100 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                >
                  <span>{prompt}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-600 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#8B5CF6]" />
                </button>
              ))}
            </div>
          </div>
        )}

        {turns.map((turn) => (
          <div key={turn.id} className="space-y-2">
            <div className="flex items-start gap-2.5">
              {turn.role === "user" ? (
                <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border border-[#6366F1]/35 bg-[#6366F1]/15 text-indigo-300">
                  <User className="h-3.5 w-3.5" />
                </div>
              ) : (
                <div
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border ${
                    turn.error
                      ? "border-rose-500/30 bg-rose-500/15 text-rose-300"
                      : "border-[#8B5CF6]/35 bg-[#8B5CF6]/15 text-violet-300"
                  }`}
                >
                  {turn.error ? (
                    <AlertCircle className="h-3.5 w-3.5" />
                  ) : (
                    <Bot className="h-3.5 w-3.5" />
                  )}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="mb-1 text-[11px] font-medium text-zinc-500">
                  {turn.role === "user" ? "You" : "RepoLens"}
                </div>

                {turn.role === "user" ? (
                  <div className="rounded-[10px] border border-[#27272F] bg-[#17171F] px-3.5 py-2.5 text-sm leading-relaxed text-zinc-100 whitespace-pre-wrap">
                    {turn.content}
                  </div>
                ) : turn.error ? (
                  <div className="rounded-[10px] border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-300">
                    {turn.error}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="repolens-markdown">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {turn.content}
                      </ReactMarkdown>
                    </div>

                    {turn.citations && turn.citations.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                            Sources ({turn.citations.length})
                          </span>
                          <span className="text-[10px] text-zinc-600">
                            Hover to preview · Click to jump
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {turn.citations.map((citation, idx) => {
                            const isActive =
                              activeSelection?.path === citation.file_path &&
                              activeSelection?.startLine === citation.start_line &&
                              activeSelection?.endLine === citation.end_line;
                            return (
                              <CitationCard
                                key={`${citation.file_path}-${citation.start_line}-${citation.end_line}-${idx}`}
                                citation={citation}
                                isActive={isActive}
                                onSelect={onSelectCitation}
                                onGetSnippet={onGetSnippet}
                              />
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}

        {isSending && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5 text-xs text-zinc-400">
              <div className="flex items-center gap-1" aria-hidden="true">
                <span className="rl-typing-dot" />
                <span className="rl-typing-dot" />
                <span className="rl-typing-dot" />
              </div>
              <span>Analyzing code chunks &amp; crafting response...</span>
            </div>
            <ChatThinkingSkeleton />
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-[#27272F] bg-[#111116] p-3 shrink-0"
      >
        <div className="rounded-[12px] border border-[#27272F] bg-[#17171F] p-2.5 transition duration-150 focus-within:border-[#8B5CF6]/70 focus-within:ring-2 focus-within:ring-[#8B5CF6]/15">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={!isReady || isSending}
            placeholder={
              isReady
                ? "Ask a question about the codebase..."
                : "Repository must finish indexing before chatting..."
            }
            aria-label="Ask a question about the repository"
            className="w-full resize-none bg-transparent px-1 py-0.5 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none disabled:opacity-50"
          />
          <div className="mt-1.5 flex items-center justify-between px-1">
            <div className="flex items-center gap-2 text-[11px] text-zinc-500">
              <span className="inline-flex items-center gap-1">
                <kbd className="rounded border border-[#27272F] bg-[#111116] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                  Enter
                </kbd>
                send
              </span>
              <span className="hidden sm:inline-flex items-center gap-1">
                <kbd className="rounded border border-[#27272F] bg-[#111116] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                  Shift+Enter
                </kbd>
                newline
              </span>
            </div>
            <button
              type="submit"
              disabled={!isReady || isSending || !input.trim()}
              aria-label="Send question"
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#8B5CF6] px-3 py-1.5 text-xs font-medium text-white transition duration-150 hover:bg-[#7C3AED] active:scale-[0.98] disabled:bg-[#27272F] disabled:text-zinc-500 cursor-pointer disabled:cursor-not-allowed"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </div>
        </div>
      </form>
    </aside>
  );
}
