import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "../../../shared/utils/cn";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  rightSlot?: ReactNode;
}

export function Input({
  label,
  hint,
  error,
  rightSlot,
  className,
  id,
  ...props
}: InputProps) {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);
  return (
    <div className="flex flex-col gap-1">
      {label ? (
        <label
          htmlFor={inputId}
          className="text-[11.5px] font-medium text-[var(--text-secondary)]"
        >
          {label}
        </label>
      ) : null}
      <div className="relative flex items-center">
        <input
          id={inputId}
          className={cn(
            "w-full h-8.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15 transition-colors",
            rightSlot && "pr-8",
            error && "border-[var(--danger)]",
            className,
          )}
          {...props}
        />
        {rightSlot ? (
          <div className="absolute right-1.5 flex items-center">{rightSlot}</div>
        ) : null}
      </div>
      {error ? (
        <span className="text-[11px] text-[var(--danger)]">{error}</span>
      ) : hint ? (
        <span className="text-[11px] text-[var(--text-muted)]">{hint}</span>
      ) : null}
    </div>
  );
}
