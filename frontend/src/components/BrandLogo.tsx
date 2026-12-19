interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
}

export function BrandLogo({ size = "md" }: BrandLogoProps) {
  const iconBox =
    size === "lg"
      ? "h-10 w-10 rounded-[11px]"
      : size === "sm"
        ? "h-7 w-7 rounded-[8px]"
        : "h-8 w-8 rounded-[9px]";

  const svgSize = size === "lg" ? 20 : size === "sm" ? 14 : 16;
  const textClass =
    size === "lg"
      ? "text-xl font-semibold tracking-[-0.03em]"
      : size === "sm"
        ? "text-sm font-semibold tracking-[-0.02em]"
        : "text-[15px] font-semibold tracking-[-0.02em]";

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`relative flex ${iconBox} items-center justify-center border border-[#27272F] bg-[#17171F] text-zinc-100`}
      >
        <svg
          width={svgSize}
          height={svgSize}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M8 7L4 12L8 17"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M16 7L20 12L16 17"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle
            cx="12"
            cy="12"
            r="2.4"
            fill="#8B5CF6"
          />
        </svg>
      </div>
      <span className={`${textClass} text-zinc-100`}>RepoLens</span>
    </div>
  );
}
