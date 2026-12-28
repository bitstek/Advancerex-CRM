import type { HTMLAttributes } from "react";

import { cn } from "../../utils/cn";

export type BadgeTone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "accent";

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral:
    "bg-[#F8FAFC] text-[#475569] ring-1 ring-inset ring-[#E2E8F0] dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
  info: "bg-[#F0F9FF] text-[#0369A1] dark:bg-sky-500/15 dark:text-sky-300",
  success:
    "bg-emerald-50 text-[#16A34A] dark:bg-emerald-500/15 dark:text-emerald-300",
  warning:
    "bg-[#FFFBEB] text-[#92400E] ring-1 ring-inset ring-[#FDE68A] dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30",
  danger:
    "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  accent:
    "bg-[#EFF5FF] text-[#1E4D8C] dark:bg-sky-500/15 dark:text-[#93C5FD]",
};

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

export default function Badge({
  tone = "neutral",
  className,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none",
        TONE_CLASSES[tone],
        className
      )}
      {...props}
    />
  );
}
