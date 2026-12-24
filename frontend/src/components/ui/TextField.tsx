import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";

import { cn } from "../../utils/cn";

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
  leadingIcon?: ReactNode;
  trailing?: ReactNode;
  labelAction?: ReactNode;
  containerClassName?: string;
}

export default function TextField({
  label,
  hint,
  error,
  leadingIcon,
  trailing,
  labelAction,
  containerClassName,
  id,
  className,
  ...props
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const describedBy = error
    ? `${inputId}-error`
    : hint
      ? `${inputId}-hint`
      : undefined;

  return (
    <div className={cn("w-full", containerClassName)}>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label
          htmlFor={inputId}
          className="text-[13px] font-medium text-slate-700 dark:text-slate-300"
        >
          {label}
        </label>
        {labelAction}
      </div>
      <div className="relative">
        {leadingIcon && (
          <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400 dark:text-slate-500">
            {leadingIcon}
          </span>
        )}
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            "h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-slate-900 transition-colors placeholder:text-slate-400 dark:bg-slate-950/70 dark:text-slate-100 dark:placeholder:text-slate-500",
            leadingIcon && "pl-10",
            trailing && "pr-11",
            error
              ? "border-rose-300 focus:border-rose-400 dark:border-rose-500/50"
              : "border-slate-200 hover:border-slate-300 focus:border-brand-400 dark:border-slate-700 dark:hover:border-slate-600 dark:focus:border-accent-400",
            className
          )}
          {...props}
        />
        {trailing && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-1.5">
            {trailing}
          </div>
        )}
      </div>
      {error ? (
        <p
          id={`${inputId}-error`}
          role="alert"
          className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
        >
          {error}
        </p>
      ) : hint ? (
        <p
          id={`${inputId}-hint`}
          className="mt-1.5 text-xs text-slate-500 dark:text-slate-400"
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}
