import type { HTMLAttributes } from "react";
import { cn } from "../../../shared/utils/cn";

type BadgeVariant = "neutral" | "accent" | "high" | "medium" | "low" | "success";

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const variantStyles: Record<BadgeVariant, string> = {
  neutral:
    "bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-default)]",
  accent:
    "bg-[var(--accent-soft)] text-[var(--accent-soft-text)] border border-transparent",
  high: "bg-[var(--danger-soft)] text-[var(--danger)] border border-red-200/70 dark:border-red-500/25",
  medium:
    "bg-[var(--warning-soft)] text-[var(--warning)] border border-amber-200/70 dark:border-amber-500/25",
  low: "bg-[var(--info-soft)] text-[var(--info)] border border-sky-200/70 dark:border-sky-500/25",
  success:
    "bg-[var(--success-soft)] text-[var(--success)] border border-emerald-200/70 dark:border-emerald-500/25",
};

export function Badge({
  variant = "neutral",
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium leading-tight whitespace-nowrap",
        variantStyles[variant],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}
