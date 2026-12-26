import type { SelectHTMLAttributes } from "react";
import { cn } from "../../../shared/utils/cn";

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  options: SelectOption[];
}

export function Select({
  label,
  hint,
  options,
  className,
  id,
  ...props
}: SelectProps) {
  const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);
  return (
    <div className="flex flex-col gap-1">
      {label ? (
        <label
          htmlFor={selectId}
          className="text-[11.5px] font-medium text-[var(--text-secondary)]"
        >
          {label}
        </label>
      ) : null}
      <select
        id={selectId}
        className={cn(
          "w-full h-8.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-[12.5px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15 transition-colors cursor-pointer",
          className,
        )}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {hint ? (
        <span className="text-[11px] text-[var(--text-muted)]">{hint}</span>
      ) : null}
    </div>
  );
}
