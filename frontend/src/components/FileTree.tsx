import { useEffect, useMemo, useState } from "react";
import {
  Braces,
  ChevronDown,
  ChevronRight,
  Database,
  File,
  FileCode2,
  FileJson,
  FileText,
  Folder,
  FolderOpen,
  Search,
  Settings,
  Terminal,
  X,
} from "lucide-react";
import { FileTreeSkeleton } from "./Skeleton";

interface TreeNode {
  name: string;
  path: string;
  isDir: boolean;
  children: TreeNode[];
}

function buildTree(paths: string[]): TreeNode[] {
  interface MutableNode {
    name: string;
    path: string;
    isDir: boolean;
    childrenMap: Map<string, MutableNode>;
  }

  const root = new Map<string, MutableNode>();

  for (const fullPath of paths) {
    const parts = fullPath.split("/").filter(Boolean);
    let currentMap = root;
    let accumPath = "";
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i];
      accumPath = accumPath ? `${accumPath}/${part}` : part;
      const isDir = i < parts.length - 1;
      let node = currentMap.get(part);
      if (!node) {
        node = {
          name: part,
          path: accumPath,
          isDir,
          childrenMap: new Map(),
        };
        currentMap.set(part, node);
      } else if (isDir) {
        node.isDir = true;
      }
      currentMap = node.childrenMap;
    }
  }

  const toSorted = (map: Map<string, MutableNode>): TreeNode[] =>
    Array.from(map.values())
      .sort((a, b) => {
        if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
        return a.name.localeCompare(b.name);
      })
      .map((n) => ({
        name: n.name,
        path: n.path,
        isDir: n.isDir,
        children: toSorted(n.childrenMap),
      }));

  return toSorted(root);
}

function getFileIcon(filename: string) {
  const lower = filename.toLowerCase();
  const ext = lower.includes(".") ? lower.split(".").pop() ?? "" : "";

  if (ext === "py") {
    return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-sky-400" />;
  }
  if (ext === "ts" || ext === "tsx") {
    return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#6366F1]" />;
  }
  if (ext === "js" || ext === "jsx" || ext === "mjs" || ext === "cjs") {
    return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-amber-400" />;
  }
  if (ext === "json") {
    return <FileJson className="h-3.5 w-3.5 shrink-0 text-emerald-400" />;
  }
  if (ext === "sql") {
    return <Database className="h-3.5 w-3.5 shrink-0 text-[#8B5CF6]" />;
  }
  if (ext === "sh" || ext === "bash" || ext === "zsh" || lower === "dockerfile") {
    return <Terminal className="h-3.5 w-3.5 shrink-0 text-teal-400" />;
  }
  if (ext === "css" || ext === "scss" || ext === "html") {
    return <Braces className="h-3.5 w-3.5 shrink-0 text-pink-400" />;
  }
  if (
    ext === "yml" ||
    ext === "yaml" ||
    ext === "toml" ||
    ext === "ini" ||
    lower.startsWith(".env")
  ) {
    return <Settings className="h-3.5 w-3.5 shrink-0 text-zinc-400" />;
  }
  if (ext === "md" || ext === "txt" || ext === "rst") {
    return <FileText className="h-3.5 w-3.5 shrink-0 text-zinc-400" />;
  }
  return <File className="h-3.5 w-3.5 shrink-0 text-zinc-500" />;
}

interface FileTreeProps {
  files: string[];
  activePath: string | null;
  onSelectFile: (path: string) => void;
  isIndexing?: boolean;
}

export function FileTree({
  files,
  activePath,
  onSelectFile,
  isIndexing = false,
}: FileTreeProps) {
  const [search, setSearch] = useState("");
  const [collapsedDirs, setCollapsedDirs] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!activePath) return;
    const parts = activePath.split("/").filter(Boolean);
    if (parts.length <= 1) return;

    setCollapsedDirs((prev) => {
      let changed = false;
      const next = new Set(prev);
      let accum = "";
      for (let i = 0; i < parts.length - 1; i += 1) {
        accum = accum ? `${accum}/${parts[i]}` : parts[i];
        if (next.delete(accum)) {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [activePath]);

  const filteredFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return files;
    return files.filter((f) => f.toLowerCase().includes(q));
  }, [files, search]);

  const tree = useMemo(() => buildTree(filteredFiles), [filteredFiles]);

  const toggleDir = (dirPath: string) => {
    setCollapsedDirs((prev) => {
      const next = new Set(prev);
      if (next.has(dirPath)) next.delete(dirPath);
      else next.add(dirPath);
      return next;
    });
  };

  const renderNode = (node: TreeNode, depth: number) => {
    if (node.isDir) {
      const isExpanded = search.trim().length > 0 || !collapsedDirs.has(node.path);
      return (
        <div key={node.path}>
          <button
            type="button"
            onClick={() => toggleDir(node.path)}
            className="flex w-full items-center gap-1.5 rounded-[8px] px-2 py-1 text-left text-xs text-zinc-300 transition duration-150 hover:bg-[#17171F] hover:text-zinc-100 cursor-pointer"
            style={{ paddingLeft: `${depth * 14 + 8}px` }}
          >
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
            )}
            {isExpanded ? (
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#8B5CF6]/80" />
            ) : (
              <Folder className="h-3.5 w-3.5 shrink-0 text-[#6366F1]/75" />
            )}
            <span className="truncate font-medium">{node.name}</span>
          </button>
          {isExpanded && (
            <div className="relative">
              {node.children.map((child) => renderNode(child, depth + 1))}
            </div>
          )}
        </div>
      );
    }

    const isActive = activePath === node.path;
    return (
      <button
        key={node.path}
        type="button"
        onClick={() => onSelectFile(node.path)}
        title={node.path}
        className={`flex w-full items-center gap-1.5 rounded-[8px] border-l-2 py-1 pr-2 text-left text-xs transition duration-150 cursor-pointer ${
          isActive
            ? "border-[#8B5CF6] bg-[#8B5CF6]/12 font-medium text-zinc-100"
            : "border-transparent text-zinc-400 hover:bg-[#17171F] hover:text-zinc-200"
        }`}
        style={{ paddingLeft: `${depth * 14 + 20}px` }}
      >
        {getFileIcon(node.name)}
        <span className="truncate">{node.name}</span>
      </button>
    );
  };

  return (
    <aside className="flex h-full min-w-0 flex-col border-r border-[#27272F] bg-[#111116]">
      <div className="flex items-center justify-between border-b border-[#27272F] px-3.5 py-2.5 shrink-0">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          Explorer
        </span>
        <span className="rounded-md border border-[#27272F] bg-[#17171F] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
          {files.length}
        </span>
      </div>

      <div className="border-b border-[#27272F] p-2 shrink-0">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter files..."
            aria-label="Search repository files"
            className="w-full rounded-[8px] border border-[#27272F] bg-[#09090B] py-1.5 pl-8 pr-7 text-xs text-zinc-200 placeholder:text-zinc-500 outline-none transition duration-150 focus:border-[#8B5CF6]/70 focus:ring-2 focus:ring-[#8B5CF6]/15"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear file search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 transition duration-150 hover:text-zinc-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-1.5 repolens-scroll">
        {isIndexing && files.length === 0 ? (
          <FileTreeSkeleton />
        ) : files.length === 0 ? (
          <div className="px-3 py-10 text-center text-xs text-zinc-500">
            No indexed files available for this repository.
          </div>
        ) : tree.length === 0 ? (
          <div className="px-3 py-10 text-center text-xs text-zinc-500">
            No files match &ldquo;{search}&rdquo;.
          </div>
        ) : (
          <div className="space-y-0.5">{tree.map((node) => renderNode(node, 0))}</div>
        )}
      </div>
    </aside>
  );
}
