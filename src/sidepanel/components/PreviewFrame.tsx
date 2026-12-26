import { useCallback, useEffect, useRef, useState } from "react";
import { Monitor, Smartphone } from "lucide-react";
import { cn } from "../../shared/utils/cn";

export type PreviewViewport = "desktop" | "mobile";

interface PreviewFrameProps {
  html: string;
  viewport: PreviewViewport;
  onViewportChange: (viewport: PreviewViewport) => void;
}

export function PreviewFrame({
  html,
  viewport,
  onViewportChange,
}: PreviewFrameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [sandboxReady, setSandboxReady] = useState(false);
  const [containerWidth, setContainerWidth] = useState(360);
  const [rawHeight, setRawHeight] = useState(360);
  const [sandboxError, setSandboxError] = useState<string | null>(null);

  const sendRender = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    setSandboxError(null);
    win.postMessage({ type: "SANDBOX_RENDER", html, viewport }, "*");
  }, [html, viewport]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateWidth = () => {
      setContainerWidth(Math.max(220, el.clientWidth - 2));
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const iframeWin = iframeRef.current?.contentWindow;
      if (!iframeWin || event.source !== iframeWin) return;
      const data = event.data as { type?: string; height?: number; message?: string } | null;
      if (!data || typeof data !== "object") return;

      if (data.type === "SANDBOX_READY") {
        setSandboxReady(true);
      } else if (data.type === "SANDBOX_HEIGHT" && typeof data.height === "number") {
        setRawHeight(Math.max(120, Math.min(2600, Math.ceil(data.height))));
      } else if (data.type === "SANDBOX_ERROR" && data.message) {
        setSandboxError(data.message);
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  useEffect(() => {
    if (sandboxReady) {
      sendRender();
    }
  }, [sandboxReady, sendRender]);

  const targetWidth = viewport === "desktop" ? 1280 : 390;
  const scale = Math.min(1, containerWidth / targetWidth);
  const scaledHeight = Math.ceil(rawHeight * scale);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-0.5">
          <button
            type="button"
            onClick={() => onViewportChange("desktop")}
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
              viewport === "desktop"
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
            )}
          >
            <Monitor className="h-3 w-3" />
            Desktop · 1280
          </button>
          <button
            type="button"
            onClick={() => onViewportChange("mobile")}
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
              viewport === "mobile"
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
            )}
          >
            <Smartphone className="h-3 w-3" />
            Mobile · 390
          </button>
        </div>
        <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
          {Math.round(scale * 100)}% · {rawHeight}px
        </span>
      </div>

      <div
        ref={containerRef}
        className="w-full overflow-hidden rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] flex justify-center"
        style={{ height: `${scaledHeight + 2}px` }}
      >
        <div
          style={{
            width: `${targetWidth}px`,
            height: `${rawHeight}px`,
            transform: `scale(${scale})`,
            transformOrigin: "top center",
            flexShrink: 0,
          }}
        >
          <iframe
            ref={iframeRef}
            title="Песочница превью блока"
            src="preview-sandbox.html"
            sandbox="allow-scripts"
            className="w-full h-full border-0 block bg-transparent"
          />
        </div>
      </div>

      {sandboxError ? (
        <div className="text-[11px] text-[var(--danger)] rounded-md border border-red-200/70 dark:border-red-500/30 bg-[var(--danger-soft)] px-2.5 py-1.5">
          Ошибка в скрипте превью: {sandboxError}
        </div>
      ) : null}
    </div>
  );
}
