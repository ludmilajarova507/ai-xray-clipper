import { CheckCircle2, Info, AlertTriangle } from "lucide-react";
import { cn } from "../../../shared/utils/cn";

export interface ToastMessage {
  id: number;
  text: string;
  tone?: "info" | "success" | "warning";
}

interface ToastProps {
  toast: ToastMessage | null;
}

export function Toast({ toast }: ToastProps) {
  if (!toast) return null;

  const tone = toast.tone ?? "info";
  const Icon =
    tone === "success"
      ? CheckCircle2
      : tone === "warning"
        ? AlertTriangle
        : Info;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "fixed bottom-3 left-3 right-3 z-50 flex items-center gap-2 rounded-lg border px-3 py-2 text-[12px] shadow-md",
        "bg-[var(--bg-elevated)] border-[var(--border-strong)] text-[var(--text-primary)]",
      )}
    >
      <Icon
        className={cn(
          "h-4 w-4 shrink-0",
          tone === "success" && "text-[var(--success)]",
          tone === "warning" && "text-[var(--warning)]",
          tone === "info" && "text-[var(--accent)]",
        )}
      />
      <span className="truncate">{toast.text}</span>
    </div>
  );
}
