import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import Prism from "prismjs";
import "prismjs/components/prism-python";
import "prismjs/components/prism-javascript";
import "prismjs/components/prism-typescript";
import "prismjs/components/prism-jsx";
import "prismjs/components/prism-tsx";
import "prismjs/components/prism-json";
import "prismjs/components/prism-yaml";
import "prismjs/components/prism-sql";
import "prismjs/components/prism-bash";
import "prismjs/components/prism-markdown";
import "prismjs/components/prism-css";
import {
  AlertCircle,
  Check,
  ChevronRight,
  Code2,
  Copy,
  FileCode2,
  Sparkles,
  X,
} from "lucide-react";
import type { CodeSelection } from "../types/chat";
import { CodeViewerSkeleton } from "./Skeleton";

interface CodeViewerProps {
  selection: CodeSelection | null;
  content: string | null;
  isLoading: boolean;
  error: string | null;
  onClearHighlight: () => void;
  onCopyPath?: (path: string) => void;
}

function getPrismLanguage(path: string): string {
  const lower = path.toLowerCase();
  const ext = lower.split(".").pop() ?? "";
  const map: Record<string, string> = {
    py: "python",
    js: "javascript",
    mjs: "javascript",
    cjs: "javascript",
    jsx: "jsx",
    ts: "typescript",
    tsx: "tsx",
    json: "json",
    yml: "yaml",
    yaml: "yaml",
    sql: "sql",
    sh: "bash",
    bash: "bash",
    zsh: "bash",
    md: "markdown",
    css: "css",
    scss: "css",
    html: "markup",
    xml: "markup",
    svg: "markup",
  };
  return map[ext] ?? "clike";
}

function splitHighlightedHtmlByLines(html: string): string[] {
  const lines: string[] = [];
  const openTags: string[] = [];
  let current = "";
  let i = 0;

  while (i < html.length) {
    if (html[i] === "<") {
      const closeIdx = html.indexOf(">", i);
      if (closeIdx !== -1) {
        const tag = html.slice(i, closeIdx + 1);
        if (tag.startsWith("</")) {
          openTags.pop();
        } else if (!tag.endsWith("/>")) {
          openTags.push(tag);
        }
        current += tag;
        i = closeIdx + 1;
        continue;
      }
    }

    if (html[i] === "\n") {
      current += openTags.map(() => "</span>").join("");
      lines.push(current);
      current = openTags.join("");
      i += 1;
      continue;
    }

    if (html[i] !== "\r") {
      current += html[i];
    }
    i += 1;
  }

  lines.push(current);
  return lines;
}

export function CodeViewer({
  selection,
  content,
  isLoading,
  error,
  onClearHighlight,
  onCopyPath,
}: CodeViewerProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [copied, setCopied] = useState(false);

  const langKey = selection ? getPrismLanguage(selection.path) : "clike";
  const hasGrammar = Boolean(Prism.languages[langKey]);

  const lines = useMemo(() => {
    if (content === null || !selection) return [];
    const grammar = Prism.languages[langKey];
    if (!grammar) {
      return content.split(/\r?\n/);
    }
    const highlighted = Prism.highlight(content, grammar, langKey);
    return splitHighlightedHtmlByLines(highlighted);
  }, [content, selection, langKey]);

  useEffect(() => {
    if (!selection?.startLine || isLoading || content === null) return;
    const container = scrollRef.current;
    if (!container) return;

    const frame = window.requestAnimationFrame(() => {
      const target = container.querySelector<HTMLElement>(
        `[data-line="${selection.startLine}"]`
      );
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [selection, isLoading, content]);

  const handleCopyPath = async () => {
    if (!selection) return;
    try {
      await navigator.clipboard.writeText(selection.path);
      setCopied(true);
      onCopyPath?.(selection.path);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const hasRange =
    selection?.startLine !== undefined && selection?.endLine !== undefined;
  const pathSegments = selection ? selection.path.split("/").filter(Boolean) : [];

  return (
    <section className="flex h-full min-w-0 flex-col border-r border-[#27272F] bg-[#09090B]">
      {/* Sticky Breadcrumb Bar */}
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[#27272F] bg-[#111116] px-4 py-2.5 shrink-0">
        {selection ? (
          <div className="flex min-w-0 items-center gap-1.5 font-mono text-xs">
            <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#8B5CF6]" />
            <nav
              aria-label="File breadcrumb"
              className="flex min-w-0 flex-wrap items-center gap-0.5"
            >
              {pathSegments.map((seg, idx) => {
                const isLast = idx === pathSegments.length - 1;
                return (
                  <Fragment key={`${seg}-${idx}`}>
                    {idx > 0 && (
                      <ChevronRight className="h-3 w-3 shrink-0 text-zinc-600" />
                    )}
                    <span
                      className={
                        isLast
                          ? "truncate font-medium text-zinc-100"
                          : "truncate text-zinc-500"
                      }
                    >
                      {seg}
                    </span>
                  </Fragment>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={() => void handleCopyPath()}
              title="Copy file path"
              aria-label="Copy file path"
              className="ml-1 rounded-[6px] p-1 text-zinc-500 transition duration-150 hover:bg-[#17171F] hover:text-zinc-200 cursor-pointer"
            >
              {copied ? (
                <Check className="h-3 w-3 text-emerald-400" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <Code2 className="h-3.5 w-3.5" />
            <span>Code Viewer</span>
          </div>
        )}

        <div className="flex items-center gap-2">
          {content !== null && (
            <span className="font-mono text-[11px] text-zinc-500">
              {lines.length} lines
            </span>
          )}
          {hasRange && (
            <span className="rounded-md border border-[#8B5CF6]/35 bg-[#8B5CF6]/12 px-2 py-0.5 font-mono text-[11px] font-medium text-violet-300">
              L{selection?.startLine}–L{selection?.endLine}
            </span>
          )}
        </div>
      </div>

      {/* Active citation callout */}
      {hasRange && selection?.reason && (
        <div className="flex items-start justify-between gap-3 border-b border-[#8B5CF6]/25 bg-[#8B5CF6]/10 px-4 py-2 text-xs shrink-0">
          <div className="flex min-w-0 items-start gap-2">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8B5CF6]" />
            <p className="leading-relaxed text-zinc-200">
              <span className="font-medium text-violet-300">
                Cited L{selection.startLine}–L{selection.endLine}:
              </span>{" "}
              {selection.reason}
            </p>
          </div>
          <button
            type="button"
            onClick={onClearHighlight}
            aria-label="Clear line highlight"
            className="shrink-0 rounded p-0.5 text-zinc-400 transition duration-150 hover:bg-[#8B5CF6]/20 hover:text-zinc-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Editor Body */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-auto font-mono text-[12.5px] leading-[1.5rem] repolens-scroll"
      >
        {isLoading ? (
          <CodeViewerSkeleton />
        ) : error ? (
          <div className="m-4 flex items-start gap-2.5 rounded-[10px] border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : content === null || !selection ? (
          <div className="flex h-full flex-col items-center justify-center p-8 text-center">
            <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-[12px] border border-[#27272F] bg-[#111116] text-zinc-500">
              <Code2 className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-zinc-200">
              Select a file to inspect
            </p>
            <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-zinc-500">
              Browse files in the Explorer on the left, or click any source citation in the AI Assistant to jump directly to the referenced lines.
            </p>
          </div>
        ) : (
          <div className="min-w-max py-3">
            {lines.map((lineHtml, idx) => {
              const lineNo = idx + 1;
              const isHighlighted =
                hasRange &&
                lineNo >= (selection.startLine ?? 0) &&
                lineNo <= (selection.endLine ?? 0);

              return (
                <div
                  key={lineNo}
                  data-line={lineNo}
                  className={`flex pr-5 transition-colors duration-150 ${
                    isHighlighted
                      ? "border-l-2 border-[#8B5CF6] bg-[#8B5CF6]/12"
                      : "border-l-2 border-transparent hover:bg-[#111116]"
                  }`}
                >
                  <span
                    className={`w-13 shrink-0 select-none pr-4 text-right ${
                      isHighlighted
                        ? "font-medium text-[#8B5CF6]"
                        : "text-zinc-600"
                    }`}
                  >
                    {lineNo}
                  </span>
                  {hasGrammar && lineHtml ? (
                    <span
                      className="whitespace-pre text-zinc-200"
                      dangerouslySetInnerHTML={{ __html: lineHtml }}
                    />
                  ) : (
                    <span className="whitespace-pre text-zinc-200">
                      {lineHtml || " "}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
