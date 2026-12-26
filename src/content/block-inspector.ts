import type { CapturedBlockData } from "../shared/types/clipper";
import { extractAnimationMetadata } from "./animation-extractor";
import { extractHtmlSkeletonAndImages } from "./html-skeleton";
import {
  captureBlockFrames,
  createCompactPreviewThumbnail,
} from "./image-cropper";
import { extractComputedStyles } from "./style-extractor";

const INSPECTOR_CSS = `
  :host {
    all: initial;
    position: fixed;
    inset: 0;
    z-index: 2147483646;
    pointer-events: none;
    font-family: Inter, "Segoe UI", system-ui, -apple-system, sans-serif;
  }

  .cb-box {
    position: fixed;
    border: 2px solid #14b8a6;
    background: rgba(20, 184, 166, 0.14);
    border-radius: 4px;
    box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.4);
    transition: top 70ms ease, left 70ms ease, width 70ms ease, height 70ms ease;
    pointer-events: none;
  }

  .cb-badge {
    position: fixed;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 3px 8px;
    border-radius: 6px;
    background: #0f172a;
    color: #f8fafc;
    border: 1px solid rgba(45, 212, 191, 0.6);
    font-size: 11px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;
    box-shadow: 0 8px 20px -8px rgba(0, 0, 0, 0.55);
    white-space: nowrap;
  }

  .cb-hint {
    position: fixed;
    bottom: 14px;
    left: 50%;
    transform: translateX(-50%);
    padding: 7px 14px;
    border-radius: 9999px;
    background: rgba(15, 23, 42, 0.94);
    color: #e2e8f0;
    border: 1px solid rgba(45, 212, 191, 0.35);
    font-size: 11.5px;
    box-shadow: 0 10px 24px -10px rgba(0, 0, 0, 0.65);
    white-space: nowrap;
  }
`;

function buildSelector(el: Element): string {
  const tag = el.tagName.toLowerCase();
  if (el.id) return `${tag}#${el.id}`;
  const rawClass = typeof el.className === "string" ? el.className.trim() : "";
  if (rawClass) {
    return `${tag}.${rawClass.split(/\s+/).slice(0, 2).join(".")}`;
  }
  return tag;
}

function waitFrames(count: number): Promise<void> {
  return new Promise((resolve) => {
    const step = (left: number) => {
      if (left <= 0) {
        resolve();
      } else {
        requestAnimationFrame(() => step(left - 1));
      }
    };
    step(count);
  });
}

const MICRO_MOVE_LOCK_PX = 16;

export class BlockInspectorOverlay {
  private host: HTMLDivElement | null = null;
  private box: HTMLDivElement | null = null;
  private badge: HTMLDivElement | null = null;
  private hint: HTMLDivElement | null = null;

  private active = false;
  private capturing = false;
  private captureMotion = false;
  private currentEl: Element | null = null;
  private descendantStack: Element[] = [];
  private lockAnchor: { x: number; y: number } | null = null;
  private lastPointer = { x: 0, y: 0 };

  private readonly onMouseMove = (event: MouseEvent) => {
    if (!this.active || this.capturing) return;
    this.lastPointer = { x: event.clientX, y: event.clientY };

    // Prevent micro-movement from resetting ArrowUp/ArrowDown or Alt+wheel level
    if (this.lockAnchor) {
      const dist = Math.hypot(
        event.clientX - this.lockAnchor.x,
        event.clientY - this.lockAnchor.y,
      );
      if (dist < MICRO_MOVE_LOCK_PX) return;
      this.lockAnchor = null;
    }

    const target = document.elementFromPoint(event.clientX, event.clientY);
    if (!target || target === this.host || target.hasAttribute("data-aixray-host")) {
      return;
    }
    this.descendantStack = [];
    this.highlightElement(target);
  };

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (!this.active || this.capturing) return;

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      this.stop();
      chrome.runtime.sendMessage({ type: "INSPECTOR_STOPPED" }, () => {
        void chrome.runtime.lastError;
      });
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      this.expandSelection();
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();
      this.shrinkSelection();
    }
  };

  private readonly onWheel = (event: WheelEvent) => {
    if (!this.active || this.capturing || !event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.deltaY < 0) {
      this.expandSelection();
    } else if (event.deltaY > 0) {
      this.shrinkSelection();
    }
  };

  private readonly onClick = (event: MouseEvent) => {
    if (!this.active || this.capturing) return;
    event.preventDefault();
    event.stopPropagation();

    const target = this.currentEl;
    if (!target) return;

    this.captureElement(target).catch(() => {
      if (this.hint) {
        this.hint.textContent = "Ошибка захвата. Попробуйте ещё раз или Esc.";
      }
      this.capturing = false;
      if (this.host) this.host.style.visibility = "visible";
    });
  };

  private readonly onScroll = () => {
    if (this.active && this.currentEl && !this.capturing) {
      this.highlightElement(this.currentEl);
    }
  };

  start(options?: { captureMotion?: boolean }): void {
    this.captureMotion = Boolean(options?.captureMotion);
    if (this.active) {
      this.updateHintText();
      return;
    }

    this.active = true;
    this.capturing = false;
    this.descendantStack = [];
    this.lockAnchor = null;

    const host = document.createElement("div");
    host.setAttribute("data-aixray-host", "inspector");
    const shadow = host.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = INSPECTOR_CSS;

    const box = document.createElement("div");
    box.className = "cb-box";
    box.style.display = "none";

    const badge = document.createElement("div");
    badge.className = "cb-badge";
    badge.style.display = "none";

    const hint = document.createElement("div");
    hint.className = "cb-hint";

    shadow.append(style, box, badge, hint);
    document.documentElement.appendChild(host);

    this.host = host;
    this.box = box;
    this.badge = badge;
    this.hint = hint;
    this.updateHintText();

    document.addEventListener("mousemove", this.onMouseMove, true);
    document.addEventListener("keydown", this.onKeyDown, true);
    document.addEventListener("wheel", this.onWheel, { passive: false, capture: true });
    document.addEventListener("click", this.onClick, true);
    window.addEventListener("scroll", this.onScroll, { passive: true, capture: true });
  }

  stop(): void {
    this.active = false;
    this.capturing = false;
    this.currentEl = null;
    this.descendantStack = [];
    this.lockAnchor = null;

    document.removeEventListener("mousemove", this.onMouseMove, true);
    document.removeEventListener("keydown", this.onKeyDown, true);
    document.removeEventListener("wheel", this.onWheel, true);
    document.removeEventListener("click", this.onClick, true);
    window.removeEventListener("scroll", this.onScroll, true);

    this.host?.remove();
    this.host = null;
    this.box = null;
    this.badge = null;
    this.hint = null;
  }

  private updateHintText(): void {
    if (!this.hint) return;
    const mode = this.captureMotion ? "3 кадра" : "1 кадр";
    this.hint.textContent = `Клик — захват (${mode}) · ↑/↓ или Alt+колесо — уровень · Esc — отмена`;
  }

  private expandSelection(): void {
    if (!this.currentEl?.parentElement) return;
    if (this.currentEl.parentElement === document.documentElement) return;
    this.descendantStack.push(this.currentEl);
    this.lockAnchor = { ...this.lastPointer };
    this.highlightElement(this.currentEl.parentElement);
  }

  private shrinkSelection(): void {
    if (!this.currentEl) return;
    const next = this.descendantStack.pop() ?? this.currentEl.firstElementChild;
    if (!next) return;
    this.lockAnchor = { ...this.lastPointer };
    this.highlightElement(next);
  }

  private highlightElement(el: Element): void {
    if (!this.box || !this.badge) return;
    this.currentEl = el;
    const rect = el.getBoundingClientRect();

    this.box.style.display = "block";
    this.box.style.top = `${Math.max(0, rect.top)}px`;
    this.box.style.left = `${Math.max(0, rect.left)}px`;
    this.box.style.width = `${Math.max(0, rect.width)}px`;
    this.box.style.height = `${Math.max(0, rect.height)}px`;

    const tag = el.tagName.toLowerCase();
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);

    this.badge.style.display = "inline-flex";
    this.badge.textContent = `${tag} · ${w}×${h}px`;
    this.badge.style.left = `${Math.max(6, Math.min(window.innerWidth - 190, rect.left))}px`;
    this.badge.style.top = `${rect.top > 28 ? rect.top - 26 : Math.max(6, rect.top + 6)}px`;
  }

  private async requestScreenshot(): Promise<string> {
    const response = (await chrome.runtime.sendMessage({
      type: "CAPTURE_TAB_SCREENSHOT",
    })) as { ok: boolean; dataUrl?: string; error?: string };

    if (!response?.ok || !response.dataUrl) {
      throw new Error(response?.error ?? "Не удалось сделать снимок вкладки.");
    }
    return response.dataUrl;
  }

  private async captureElement(el: Element): Promise<void> {
    this.capturing = true;
    const rect = el.getBoundingClientRect();

    if (this.hint) {
      this.hint.textContent = this.captureMotion
        ? "Захват движения (3 кадра)…"
        : "Захват блока…";
    }

    // Hide overlay so borders/badges do not appear on the screenshot
    if (this.host) {
      this.host.style.visibility = "hidden";
    }
    await waitFrames(2);

    const frames = await captureBlockFrames(el, this.captureMotion, () =>
      this.requestScreenshot(),
    );

    const { htmlSkeleton, images } = extractHtmlSkeletonAndImages(el);
    const styles = extractComputedStyles(el);
    const animations = extractAnimationMetadata(el);
    const previewThumbnail =
      frames[0] ? await createCompactPreviewThumbnail(frames[0], 1850) : undefined;

    const captured: CapturedBlockData = {
      tagName: el.tagName.toLowerCase(),
      selector: buildSelector(el),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      sourceUrl: window.location.href,
      htmlSkeleton,
      images,
      styles,
      animations,
      frames,
      previewThumbnail,
      capturedAt: new Date().toISOString(),
    };

    this.stop();
    chrome.runtime.sendMessage({ type: "BLOCK_CAPTURED", captured }, () => {
      void chrome.runtime.lastError;
    });
  }
}
