import { cn } from "../utils/cn";

interface LogoProps {
  variant?: "light" | "dark";
  showWordmark?: boolean;
  className?: string;
}

export default function Logo({
  variant = "dark",
  showWordmark = true,
  className,
}: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-gradient-to-br from-accent-400 to-accent-600 shadow-[0_8px_20px_-10px_rgb(16_185_129_/_0.85)]">
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5 text-white"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 3.5 5 6v5.4c0 4.4 2.9 7.4 7 9.1 4.1-1.7 7-4.7 7-9.1V6l-7-2.5Z"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M9 16.2 12 8l3 8.2M10.1 13.8h3.8"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      {showWordmark && (
        <span
          className={cn(
            "text-[17px] font-semibold tracking-[-0.02em]",
            variant === "light"
              ? "text-white"
              : "text-brand-950 dark:text-white"
          )}
        >
          Advance
          <span
            className={
              variant === "light"
                ? "text-accent-400"
                : "text-accent-600 dark:text-accent-400"
            }
          >
            rex
          </span>
        </span>
      )}
    </span>
  );
}
