import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../../shared/utils/cn";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function Card({ className, children, ...props }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)]",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

interface CardHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
}

export function CardHeader({ title, subtitle, action, className }: CardHeaderProps) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-2 px-3 py-2.5 border-b border-[var(--border-default)]",
        className,
      )}
    >
      <div className="min-w-0">
        <h3 className="text-[12.5px] font-semibold text-[var(--text-primary)] leading-snug">
          {title}
        </h3>
        {subtitle ? (
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{subtitle}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
