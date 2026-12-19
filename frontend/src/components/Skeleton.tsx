export function FileTreeSkeleton() {
  const widths = ["w-3/4", "w-1/2", "w-2/3", "w-4/5", "w-3/5", "w-2/3", "w-1/2", "w-3/4"];
  return (
    <div className="space-y-2.5 p-3" aria-busy="true" aria-hidden="true">
      {widths.map((w, idx) => (
        <div key={idx} className="flex items-center gap-2">
          <div className="rl-skeleton-bar h-3.5 w-3.5 rounded" />
          <div className={`rl-skeleton-bar h-3 ${w} rounded`} />
        </div>
      ))}
    </div>
  );
}

export function CodeViewerSkeleton() {
  const lineWidths = [
    "w-2/5",
    "w-3/4",
    "w-1/2",
    "w-5/6",
    "w-2/3",
    "w-1/3",
    "w-4/5",
    "w-3/5",
    "w-1/2",
    "w-2/3",
    "w-3/4",
    "w-2/5",
  ];
  return (
    <div className="space-y-2.5 p-4 font-mono" aria-busy="true" aria-hidden="true">
      {lineWidths.map((w, idx) => (
        <div key={idx} className="flex items-center gap-4">
          <div className="rl-skeleton-bar h-3 w-7 rounded opacity-50" />
          <div className={`rl-skeleton-bar h-3 ${w} rounded`} />
        </div>
      ))}
    </div>
  );
}

export function ChatThinkingSkeleton() {
  return (
    <div
      className="space-y-2 rounded-[10px] border border-[#27272F] bg-[#17171F] p-3.5"
      aria-busy="true"
      aria-hidden="true"
    >
      <div className="rl-skeleton-bar h-3 w-4/5 rounded" />
      <div className="rl-skeleton-bar h-3 w-full rounded" />
      <div className="rl-skeleton-bar h-3 w-2/3 rounded" />
    </div>
  );
}
