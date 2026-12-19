import { FormEvent, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Code2,
  FolderGit2,
  GitBranch,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { StatusBadge } from "../components/StatusBadge";
import type { HealthState } from "../hooks/useHealthCheck";
import type { RepositoryResponse } from "../types/api";
import { analyzeRepositoryLanguages } from "../utils/languageUtils";

interface DashboardPageProps {
  health: HealthState;
  repositories: RepositoryResponse[];
  isSyncingList: boolean;
  isAdding: boolean;
  addError: string | null;
  onClearAddError: () => void;
  onAddRepository: (githubUrl: string) => Promise<RepositoryResponse | null>;
  onSelectRepository: (repoId: string) => void;
  onRefreshList: () => void;
  onRemoveRepository: (repoId: string) => void;
}

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function DashboardPage({
  health,
  repositories,
  isSyncingList,
  isAdding,
  addError,
  onClearAddError,
  onAddRepository,
  onSelectRepository,
  onRefreshList,
  onRemoveRepository,
}: DashboardPageProps) {
  const [githubUrl, setGithubUrl] = useState("");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const created = await onAddRepository(githubUrl);
    if (created) {
      setGithubUrl("");
      onSelectRepository(created.id);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#09090B] text-zinc-100">
      {/* Subtle animated grid and sparse ambient glow */}
      <div
        className="rl-grid-bg pointer-events-none fixed inset-0 z-0"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none fixed inset-x-0 top-0 z-0 h-[420px]"
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(ellipse 60% 50% at 50% -10%, rgba(139, 92, 246, 0.11), transparent 72%)",
        }}
      />

      {/* Header */}
      <header className="relative z-10 border-b border-[#27272F]/80 bg-[#09090B]/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <BrandLogo size="md" />

          <div className="flex items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-medium transition duration-150 ${
                health === "online"
                  ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                  : health === "offline"
                    ? "border-rose-500/25 bg-rose-500/10 text-rose-300"
                    : "border-[#27272F] bg-[#111116] text-zinc-400"
              }`}
            >
              <span className="relative flex h-2 w-2">
                {health === "online" && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:animate-none" />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    health === "online"
                      ? "bg-emerald-400"
                      : health === "offline"
                        ? "bg-rose-400"
                        : "bg-zinc-500"
                  }`}
                />
              </span>
              {health === "online"
                ? "API Connected"
                : health === "offline"
                  ? "API Offline"
                  : "Connecting..."}
            </span>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="relative z-10 mx-auto w-full max-w-5xl flex-1 px-4 pt-12 pb-16 sm:px-6 sm:pt-16">
        {/* Hero */}
        <section className="mx-auto max-w-3xl text-center">
          <div className="mb-5 flex justify-center">
            <BrandLogo size="lg" />
          </div>

          <h1 className="text-3xl font-semibold tracking-[-0.035em] text-zinc-50 sm:text-5xl sm:leading-[1.1]">
            Understand any codebase.{" "}
            <span className="text-[#8B5CF6]">Instantly.</span>
          </h1>

          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-zinc-400 sm:text-base">
            AI-powered repository intelligence. Index public GitHub repositories with AST-aware parsing and ask architectural questions backed by exact file and line citations.
          </p>

          {/* Glowing GitHub URL Input */}
          <form onSubmit={handleSubmit} className="mt-8">
            <div className="flex flex-col gap-2.5 rounded-[14px] border border-[#27272F] bg-[#111116] p-2 transition duration-200 focus-within:border-[#8B5CF6]/70 focus-within:ring-4 focus-within:ring-[#8B5CF6]/12 sm:flex-row sm:items-center">
              <div className="relative flex flex-1 items-center">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-zinc-500" />
                <input
                  type="url"
                  required
                  value={githubUrl}
                  onChange={(e) => {
                    setGithubUrl(e.target.value);
                    if (addError) onClearAddError();
                  }}
                  placeholder="https://github.com/owner/repository"
                  aria-label="GitHub repository URL"
                  className="w-full bg-transparent py-2.5 pl-10 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={isAdding || !githubUrl.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#8B5CF6] px-5 py-2.5 text-sm font-medium text-white transition duration-150 hover:bg-[#7C3AED] active:scale-[0.98] disabled:bg-[#17171F] disabled:text-zinc-500 cursor-pointer disabled:cursor-not-allowed shrink-0"
              >
                {isAdding ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                    Indexing...
                  </>
                ) : (
                  <>
                    Analyze Repository
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>

            {addError && (
              <div className="mt-3 flex items-start gap-2 rounded-[10px] border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-left text-xs text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{addError}</span>
              </div>
            )}
          </form>
        </section>

        {/* Recently Analyzed Repositories */}
        <section className="mt-14">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <h2 className="text-sm font-semibold tracking-tight text-zinc-200">
                Recently Analyzed Repositories
              </h2>
              <span className="rounded-md border border-[#27272F] bg-[#111116] px-2 py-0.5 font-mono text-xs text-zinc-400">
                {repositories.length}
              </span>
            </div>

            {repositories.length > 0 && (
              <button
                type="button"
                onClick={onRefreshList}
                disabled={isSyncingList}
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#27272F] bg-[#111116] px-2.5 py-1 text-xs text-zinc-400 transition duration-150 hover:border-[#3A3A48] hover:bg-[#17171F] hover:text-zinc-200 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    isSyncingList ? "animate-spin motion-reduce:animate-none" : ""
                  }`}
                />
                Sync
              </button>
            )}
          </div>

          {repositories.length === 0 ? (
            <div className="rounded-[14px] border border-dashed border-[#27272F] bg-[#111116]/60 px-6 py-14 text-center">
              <div className="mx-auto mb-3.5 flex h-11 w-11 items-center justify-center rounded-[10px] border border-[#27272F] bg-[#17171F] text-zinc-400">
                <FolderGit2 className="h-5 w-5" />
              </div>
              <p className="text-sm font-medium text-zinc-200">
                No repositories analyzed yet
              </p>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-zinc-500">
                Paste any public GitHub repository URL above and click Analyze Repository to build a searchable vector index.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {repositories.map((repo) => {
                const { primaryLanguage, primaryColor } =
                  analyzeRepositoryLanguages(repo.files);

                return (
                  <article
                    key={repo.id}
                    className="group relative flex flex-col justify-between rounded-[12px] border border-[#27272F] bg-[#111116] p-4 transition duration-200 hover:-translate-y-0.5 hover:border-[#3A3A48] hover:bg-[#14141B]"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => onSelectRepository(repo.id)}
                          className="min-w-0 text-left cursor-pointer"
                        >
                          <div className="text-xs font-medium text-zinc-500">
                            {repo.owner}
                          </div>
                          <h3 className="truncate text-[15px] font-semibold tracking-tight text-zinc-100 transition-colors duration-150 group-hover:text-violet-300">
                            {repo.repo_name}
                          </h3>
                        </button>

                        <StatusBadge status={repo.status} />
                      </div>

                      {repo.status === "indexing" && (
                        <div className="mt-3">
                          <div className="rl-progress-bar h-1 w-full rounded-full" />
                        </div>
                      )}

                      <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                        {primaryLanguage && (
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#27272F] bg-[#17171F] px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: primaryColor ?? "#8B5CF6" }}
                            />
                            {primaryLanguage}
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-400">
                          <Layers className="h-3 w-3 text-zinc-500" />
                          {repo.chunk_count} chunks
                        </span>

                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-400">
                          <Code2 className="h-3 w-3 text-zinc-500" />
                          {repo.files.length} files
                        </span>

                        {repo.default_branch && (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-500">
                            <GitBranch className="h-3 w-3" />
                            {repo.default_branch}
                          </span>
                        )}
                      </div>

                      {repo.status === "failed" && repo.error_message && (
                        <p className="mt-3 line-clamp-2 rounded-[8px] border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300">
                          {repo.error_message}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#27272F] pt-3">
                      <span className="text-[11px] text-zinc-500">
                        {formatRelativeDate(repo.created_at)}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onRemoveRepository(repo.id)}
                          title="Remove from list"
                          aria-label={`Remove ${repo.owner}/${repo.repo_name}`}
                          className="rounded-[8px] p-1.5 text-zinc-500 transition duration-150 hover:bg-[#17171F] hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onSelectRepository(repo.id)}
                          className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#27272F] bg-[#17171F] px-3 py-1 text-xs font-medium text-zinc-200 transition duration-150 hover:border-[#8B5CF6]/50 hover:bg-[#8B5CF6]/15 hover:text-violet-200 cursor-pointer"
                        >
                          Open Workspace
                          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
