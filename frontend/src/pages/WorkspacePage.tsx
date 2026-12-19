import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Code2,
  Files,
  FolderTree,
  GitBranch,
  Layers,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
} from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { ChatPanel } from "../components/ChatPanel";
import { CodeViewer } from "../components/CodeViewer";
import { FileTree } from "../components/FileTree";
import { StatusBadge } from "../components/StatusBadge";
import { useFileViewer } from "../hooks/useFileViewer";
import { useRepoChat } from "../hooks/useRepoChat";
import type { Citation, RepositoryResponse } from "../types/api";
import { analyzeRepositoryLanguages } from "../utils/languageUtils";

interface WorkspacePageProps {
  repo: RepositoryResponse;
  onBack: () => void;
  onRefreshRepo: (repoId: string) => Promise<RepositoryResponse | null>;
  onCopyPath?: (path: string) => void;
  onClearChat?: () => void;
}

type MobileTab = "files" | "code" | "chat";

export function WorkspacePage({
  repo,
  onBack,
  onRefreshRepo,
  onCopyPath,
  onClearChat,
}: WorkspacePageProps) {
  const [mobileTab, setMobileTab] = useState<MobileTab>("chat");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const isReady = repo.status === "ready";

  const {
    selection,
    content,
    isLoading: isLoadingFile,
    error: fileError,
    openFile,
    getSnippetPreview,
    clearCitationHighlight,
  } = useFileViewer(repo.id);

  const {
    turns,
    isSending,
    sendQuestion,
    clearHistory,
  } = useRepoChat(repo.id, isReady);

  const { languages } = useMemo(
    () => analyzeRepositoryLanguages(repo.files),
    [repo.files]
  );

  // Keyboard shortcut Ctrl/Cmd + B to toggle explorer sidebar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setIsSidebarCollapsed((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleSelectFile = (path: string) => {
    void openFile(path);
    setMobileTab("code");
  };

  const handleSelectCitation = (citation: Citation) => {
    void openFile(citation.file_path, {
      startLine: citation.start_line,
      endLine: citation.end_line,
      reason: citation.reason,
    });
    setMobileTab("code");
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await onRefreshRepo(repo.id);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleClearHistory = () => {
    clearHistory();
    onClearChat?.();
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#09090B] text-zinc-100">
      {/* Top Workspace Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#27272F] bg-[#111116] px-3.5 py-2 shrink-0">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#27272F] bg-[#17171F] px-2.5 py-1 text-xs font-medium text-zinc-300 transition duration-150 hover:border-[#3A3A48] hover:text-zinc-100 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Repositories</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSidebarCollapsed((prev) => !prev)}
            title={
              isSidebarCollapsed
                ? "Expand explorer sidebar (Ctrl+B)"
                : "Collapse explorer sidebar (Ctrl+B)"
            }
            aria-label={
              isSidebarCollapsed
                ? "Expand explorer sidebar"
                : "Collapse explorer sidebar"
            }
            className="hidden lg:inline-flex items-center justify-center rounded-[8px] border border-[#27272F] bg-[#17171F] p-1.5 text-zinc-400 transition duration-150 hover:border-[#3A3A48] hover:text-zinc-100 cursor-pointer"
          >
            {isSidebarCollapsed ? (
              <PanelLeftOpen className="h-3.5 w-3.5" />
            ) : (
              <PanelLeftClose className="h-3.5 w-3.5" />
            )}
          </button>

          <div className="hidden md:block">
            <BrandLogo size="sm" />
          </div>

          <span className="hidden md:inline text-zinc-700">/</span>

          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate font-mono text-xs font-semibold text-zinc-100">
              {repo.owner}/{repo.repo_name}
            </span>
            {repo.default_branch && (
              <span className="hidden sm:inline-flex items-center gap-1 rounded-md border border-[#27272F] bg-[#09090B] px-1.5 py-0.5 font-mono text-[11px] text-zinc-400">
                <GitBranch className="h-3 w-3 text-zinc-500" />
                {repo.default_branch}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <StatusBadge status={repo.status} />

          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={isRefreshing}
            title="Refresh repository status"
            aria-label="Refresh repository status"
            className="rounded-[8px] border border-[#27272F] bg-[#17171F] p-1.5 text-zinc-400 transition duration-150 hover:border-[#3A3A48] hover:text-zinc-100 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                isRefreshing ? "animate-spin motion-reduce:animate-none" : ""
              }`}
            />
          </button>
        </div>
      </header>

      {/* Repository Overview Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#27272F] bg-[#09090B] px-4 py-2 text-xs shrink-0">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5 text-zinc-400">
            <Files className="h-3.5 w-3.5 text-zinc-500" />
            <span className="font-mono font-medium text-zinc-200">
              {repo.files.length}
            </span>
            <span>files</span>
          </div>

          <div className="flex items-center gap-1.5 text-zinc-400">
            <Layers className="h-3.5 w-3.5 text-zinc-500" />
            <span className="font-mono font-medium text-zinc-200">
              {repo.chunk_count}
            </span>
            <span>code chunks</span>
          </div>
        </div>

        {languages.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            {/* Compact proportional language bar */}
            <div
              className="hidden sm:flex h-1.5 w-28 overflow-hidden rounded-full bg-[#17171F]"
              aria-hidden="true"
            >
              {languages.slice(0, 5).map((lang) => (
                <div
                  key={lang.name}
                  style={{
                    width: `${Math.max(lang.percentage, 4)}%`,
                    backgroundColor: lang.color,
                  }}
                  title={`${lang.name}: ${lang.percentage}%`}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {languages.slice(0, 4).map((lang) => (
                <span
                  key={lang.name}
                  className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: lang.color }}
                  />
                  <span>{lang.name}</span>
                  <span className="font-mono text-zinc-500">
                    {lang.percentage}%
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Indexing Progress Bar or Failure Notice */}
      {repo.status === "indexing" && (
        <div className="border-b border-[#8B5CF6]/25 bg-[#111116] px-4 py-2 shrink-0">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-medium text-violet-300">
              Indexing repository AST chunks and vector embeddings...
            </span>
            <span className="font-mono text-[11px] text-zinc-500">
              Auto-syncing
            </span>
          </div>
          <div className="rl-progress-bar mt-1.5 h-1 w-full rounded-full" />
        </div>
      )}

      {repo.status === "failed" && (
        <div className="flex items-center gap-2 border-b border-rose-500/25 bg-rose-500/10 px-4 py-2 text-xs text-rose-300 shrink-0">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>
            Indexing failed: {repo.error_message || "An error occurred during ingestion."}
          </span>
        </div>
      )}

      {/* Mobile / Tablet Panel Switcher */}
      <div className="grid grid-cols-3 border-b border-[#27272F] bg-[#111116] lg:hidden shrink-0">
        <button
          type="button"
          onClick={() => setMobileTab("files")}
          className={`flex items-center justify-center gap-1.5 border-b-2 py-2 text-xs font-medium transition duration-150 cursor-pointer ${
            mobileTab === "files"
              ? "border-[#8B5CF6] text-violet-300"
              : "border-transparent text-zinc-400"
          }`}
        >
          <FolderTree className="h-3.5 w-3.5" />
          Explorer
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("code")}
          className={`flex items-center justify-center gap-1.5 border-b-2 py-2 text-xs font-medium transition duration-150 cursor-pointer ${
            mobileTab === "code"
              ? "border-[#8B5CF6] text-violet-300"
              : "border-transparent text-zinc-400"
          }`}
        >
          <Code2 className="h-3.5 w-3.5" />
          Code
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("chat")}
          className={`flex items-center justify-center gap-1.5 border-b-2 py-2 text-xs font-medium transition duration-150 cursor-pointer ${
            mobileTab === "chat"
              ? "border-[#8B5CF6] text-violet-300"
              : "border-transparent text-zinc-400"
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          Assistant
        </button>
      </div>

      {/* Three-Panel IDE Layout */}
      <main
        className={`grid flex-1 min-h-0 grid-cols-1 transition-all duration-200 ${
          isSidebarCollapsed
            ? "lg:grid-cols-[0px_minmax(0,1.45fr)_minmax(0,1fr)]"
            : "lg:grid-cols-[260px_minmax(0,1.35fr)_minmax(0,1fr)]"
        }`}
      >
        <div
          className={`min-h-0 overflow-hidden ${
            mobileTab === "files" ? "block h-full" : "hidden"
          } ${isSidebarCollapsed ? "lg:hidden" : "lg:block"}`}
        >
          <FileTree
            files={repo.files}
            activePath={selection?.path ?? null}
            onSelectFile={handleSelectFile}
            isIndexing={repo.status === "indexing"}
          />
        </div>

        <div
          className={`min-h-0 ${
            mobileTab === "code" ? "block h-full" : "hidden"
          } lg:block`}
        >
          <CodeViewer
            selection={selection}
            content={content}
            isLoading={isLoadingFile}
            error={fileError}
            onClearHighlight={clearCitationHighlight}
            onCopyPath={onCopyPath}
          />
        </div>

        <div
          className={`min-h-0 ${
            mobileTab === "chat" ? "block h-full" : "hidden"
          } lg:block`}
        >
          <ChatPanel
            turns={turns}
            isReady={isReady}
            isSending={isSending}
            activeSelection={selection}
            onSendQuestion={(q) => void sendQuestion(q)}
            onSelectCitation={handleSelectCitation}
            onGetSnippet={getSnippetPreview}
            onClearHistory={handleClearHistory}
          />
        </div>
      </main>
    </div>
  );
}
