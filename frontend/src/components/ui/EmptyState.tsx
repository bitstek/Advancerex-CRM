import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../../utils/cn";
import Badge from "./Badge";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  badge?: string;
  action?: ReactNode;
  className?: string;
}

export default function EmptyState({
  icon: Icon,
  title,
  description,
  badge,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center px-6 py-12 text-center",
        className
      )}
    >
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100 dark:bg-brand-800/40 dark:text-accent-300 dark:ring-brand-700/60">
        <Icon size={24} strokeWidth={1.7} aria-hidden="true" />
      </span>
      {badge && (
        <Badge tone="accent" className="mt-4">
          {badge}
        </Badge>
      )}
      <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
        {title}
      </h2>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500 dark:text-slate-400">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
