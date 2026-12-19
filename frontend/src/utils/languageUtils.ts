export interface LanguageStat {
  name: string;
  count: number;
  percentage: number;
  color: string;
  isCode: boolean;
}

interface ExtMeta {
  name: string;
  color: string;
  isCode: boolean;
}

const EXTENSION_LANGUAGE_MAP: Record<string, ExtMeta> = {
  py: { name: "Python", color: "#38bdf8", isCode: true },
  ts: { name: "TypeScript", color: "#6366f1", isCode: true },
  tsx: { name: "TypeScript", color: "#8b5cf6", isCode: true },
  js: { name: "JavaScript", color: "#facc15", isCode: true },
  jsx: { name: "JavaScript", color: "#facc15", isCode: true },
  mjs: { name: "JavaScript", color: "#facc15", isCode: true },
  cjs: { name: "JavaScript", color: "#facc15", isCode: true },
  go: { name: "Go", color: "#22d3ee", isCode: true },
  rs: { name: "Rust", color: "#fb923c", isCode: true },
  java: { name: "Java", color: "#f87171", isCode: true },
  rb: { name: "Ruby", color: "#fb7185", isCode: true },
  php: { name: "PHP", color: "#818cf8", isCode: true },
  cs: { name: "C#", color: "#a78bfa", isCode: true },
  cpp: { name: "C++", color: "#60a5fa", isCode: true },
  c: { name: "C", color: "#94a3b8", isCode: true },
  sql: { name: "SQL", color: "#c084fc", isCode: true },
  sh: { name: "Shell", color: "#2dd4bf", isCode: true },
  bash: { name: "Shell", color: "#2dd4bf", isCode: true },
  css: { name: "CSS", color: "#f472b6", isCode: true },
  scss: { name: "SCSS", color: "#f472b6", isCode: true },
  html: { name: "HTML", color: "#fb7185", isCode: true },
  json: { name: "JSON", color: "#34d399", isCode: false },
  yml: { name: "YAML", color: "#94a3b8", isCode: false },
  yaml: { name: "YAML", color: "#94a3b8", isCode: false },
  toml: { name: "TOML", color: "#94a3b8", isCode: false },
  md: { name: "Markdown", color: "#71717a", isCode: false },
};

export function analyzeRepositoryLanguages(files: string[]): {
  primaryLanguage: string | null;
  primaryColor: string | null;
  languages: LanguageStat[];
} {
  if (files.length === 0) {
    return { primaryLanguage: null, primaryColor: null, languages: [] };
  }

  const counts = new Map<string, { count: number; color: string; isCode: boolean }>();

  for (const path of files) {
    const filename = path.split("/").pop() ?? "";
    const lower = filename.toLowerCase();
    let meta: ExtMeta | undefined;

    if (lower === "dockerfile") {
      meta = { name: "Docker", color: "#38bdf8", isCode: false };
    } else if (lower.includes(".")) {
      const ext = lower.split(".").pop() ?? "";
      meta = EXTENSION_LANGUAGE_MAP[ext];
    }

    if (!meta) continue;
    const prev = counts.get(meta.name);
    if (prev) {
      prev.count += 1;
    } else {
      counts.set(meta.name, { count: 1, color: meta.color, isCode: meta.isCode });
    }
  }

  if (counts.size === 0) {
    return { primaryLanguage: "Text", primaryColor: "#71717a", languages: [] };
  }

  const totalKnown = Array.from(counts.values()).reduce((sum, item) => sum + item.count, 0);
  const sorted: LanguageStat[] = Array.from(counts.entries())
    .map(([name, info]) => ({
      name,
      count: info.count,
      percentage: Math.round((info.count / totalKnown) * 100),
      color: info.color,
      isCode: info.isCode,
    }))
    .sort((a, b) => b.count - a.count);

  const primary = sorted.find((l) => l.isCode) ?? sorted[0];
  return {
    primaryLanguage: primary?.name ?? null,
    primaryColor: primary?.color ?? null,
    languages: sorted,
  };
}
