import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, FileCode2, Loader2 } from "lucide-react";
import type { Citation } from "../types/api";

interface PreviewLine {
  lineNo: number;
  text: string;
}

interface CitationCardProps {
  citation: Citation;
  isActive?: boolean;
  onSelect: (citation: Citation) => void;
  onGetSnippet?: (
    path: string,
    startLine: number,
    endLine: number
  ) => Promise<PreviewLine[]>;
}

export function CitationCard({
  citation,
  isActive = false,
  onSelect,
  onGetSnippet,
}: CitationCardProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [previewLines, setPreviewLines] = useState<PreviewLine[] | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const hoverTimerRef = useRef<number | null>(null);

  const lineRange =
    citation.start_line === citation.end_line
      ? `L${citation.start_line}`
      : `L${citation.start_line}–L${citation.end_line}`;

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current !== null) {
        window.clearTimeout(hoverTimerRef.current);
      }
    };
  }, []);

  const handleEnter = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
    }
    hoverTimerRef.current = window.setTimeout(() => {
      setIsHovered(true);
      if (
        onGetSnippet &&
        previewLines === null &&
        !isLoadingPreview &&
        !previewFailed
      ) {
        setIsLoadingPreview(true);
        void onGetSnippet(
          citation.file_path,
          citation.start_line,
          citation.end_line
        )
          .then((lines) => {
            setPreviewLines(lines);
          })
          .catch(() => {
            setPreviewFailed(true);
          })
          .finally(() => {
            setIsLoadingPreview(false);
          });
      }
    }, 180);
  };

  const handleLeave = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setIsHovered(false);
  };

  return (
    <div
      className="relative"
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
    >
      <button
        type="button"
        onClick={() => onSelect(citation)}
        onFocus={handleEnter}
        onBlur={handleLeave}
        className={`group w-full rounded-[10px] border px-3 py-2 text-left transition duration-150 cursor-pointer ${
          isActive
            ? "border-[#8B5CF6]/60 bg-[#8B5CF6]/12"
            : "border-[#27272F] bg-[#17171F] hover:border-[#3B3B4B] hover:bg-[#1C1C26]"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#8B5CF6]" />
            <span className="truncate font-mono text-xs font-medium text-zinc-100">
              {citation.file_path}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="rounded-md border border-[#8B5CF6]/30 bg-[#8B5CF6]/12 px-1.5 py-0.5 font-mono text-[11px] font-medium text-violet-300">
              {lineRange}
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#8B5CF6]" />
          </div>
        </div>

        {citation.reason && (
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            {citation.reason}
          </p>
        )}
      </button>

      {/* Hover Citation Code Preview */}
      {isHovered && (
        <div
          role="tooltip"
          className="pointer-events-none absolute right-0 bottom-full z-40 mb-2 w-full min-w-[280px] max-w-[380px] overflow-hidden rounded-[12px] border border-[#27272F] bg-[#111116]/98 shadow-2xl backdrop-blur-md transition duration-150"
        >
          <div className="flex items-center justify-between border-b border-[#27272F] bg-[#17171F] px-3 py-1.5">
            <span className="truncate font-mono text-[11px] font-medium text-zinc-200">
              {citation.file_path}
            </span>
            <span className="shrink-0 font-mono text-[10px] text-violet-300">
              {lineRange}
            </span>
          </div>

          <div className="max-h-44 overflow-hidden bg-[#09090B] py-2 font-mono text-[11px] leading-4">
            {isLoadingPreview ? (
              <div className="flex items-center gap-2 px-3 py-3 text-zinc-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8B5CF6] motion-reduce:animate-none" />
                <span>Loading snippet preview...</span>
              </div>
            ) : previewLines && previewLines.length > 0 ? (
              previewLines.map((line) => (
                <div
                  key={line.lineNo}
                  className="flex border-l-2 border-[#8B5CF6]/70 bg-[#8B5CF6]/8 px-2.5"
                >
                  <span className="w-8 shrink-0 select-none pr-2 text-right text-violet-400/75">
                    {line.lineNo}
                  </span>
                  <span className="truncate whitespace-pre text-zinc-200">
                    {line.text || " "}
                  </span>
                </div>
              ))
            ) : (
              <div className="px-3 py-2 text-zinc-400">
                Click to jump to {citation.file_path} ({lineRange})
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
