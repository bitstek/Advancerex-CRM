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
  navy: "bg-brand-900 text-white dark:bg-brand-700",
  amber: "bg-accent-100 text-accent-800 dark:bg-accent-400/20 dark:text-accent-300",
  light: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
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
