import { cn } from "../../utils/cn";
import { initials } from "../../utils/format";

type AvatarSize = "sm" | "md" | "lg";
type AvatarTone = "navy" | "amber" | "light";

const SIZE_CLASSES: Record<AvatarSize, string> = {
  sm: "h-8 w-8 text-[11px]",
  md: "h-10 w-10 text-xs",
  lg: "h-12 w-12 text-sm",
};

const TONE_CLASSES: Record<AvatarTone, string> = {
  navy: "bg-[#1E4D8C] text-white dark:bg-[#1E4D8C]",
  amber: "bg-[#EFF5FF] text-[#0369A1] ring-1 ring-inset ring-[#BAE6FD] dark:bg-sky-500/20 dark:text-[#93C5FD] dark:ring-sky-500/30",
  light: "bg-[#F8FAFC] text-[#475569] ring-1 ring-inset ring-[#E2E8F0] dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
};

interface AvatarProps {
  name: string;
  size?: AvatarSize;
  tone?: AvatarTone;
  className?: string;
}

export default function Avatar({
  name,
  size = "md",
  tone = "navy",
  className,
}: AvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold",
        SIZE_CLASSES[size],
        TONE_CLASSES[tone],
        className
      )}
    >
      {initials(name)}
    </span>
  );
}
