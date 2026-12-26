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
    background: rgba(20, 184, 166, 0.12);
    border-radius: 4px;
    box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.35);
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
    border: 1px solid rgba(45, 212, 191, 0.55);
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
    padding: 6px 12px;
    border-radius: 9999px;
    background: rgba(15, 23, 42, 0.92);
    color: #e2e8f0;
    border: 1px solid rgba(148, 163, 184, 0.3);
    font-size: 11.5px;
    box-shadow: 0 10px 24px -10px rgba(0, 0, 0, 0.6);
    white-space: nowrap;
  }
`;

export class BlockInspectorOverlay {
  private host: HTMLDivElement | null = null;
  private box: HTMLDivElement | null = null;
  private badge: HTMLDivElement | null = null;
  private active = false;
  private currentEl: Element | null = null;

  private readonly onMouseMove = (event: MouseEvent) => {
    if (!this.active) return;
    const target = document.elementFromPoint(event.clientX, event.clientY);
    if (!target || target === this.host || target.hasAttribute("data-aixray-host")) {
      return;
    }
    this.highlightElement(target);
  };

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (!this.active) return;
    if (event.key === "Escape") {
      event.preventDefault();
      this.stop();
    } else if (event.key === "ArrowUp" && this.currentEl?.parentElement) {
      event.preventDefault();
      if (this.currentEl.parentElement !== document.documentElement) {
        this.highlightElement(this.currentEl.parentElement);
      }
    } else if (event.key === "ArrowDown" && this.currentEl?.firstElementChild) {
      event.preventDefault();
      this.highlightElement(this.currentEl.firstElementChild);
    }
  };

  start(): void {
    if (this.active) return;
    this.active = true;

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
    hint.textContent = "↑/↓ или Alt+колесо — уровень · Esc — отмена";

    shadow.append(style, box, badge, hint);
    document.documentElement.appendChild(host);

    this.host = host;
    this.box = box;
    this.badge = badge;

    document.addEventListener("mousemove", this.onMouseMove, true);
    document.addEventListener("keydown", this.onKeyDown, true);
  }

  stop(): void {
    this.active = false;
    this.currentEl = null;
    document.removeEventListener("mousemove", this.onMouseMove, true);
    document.removeEventListener("keydown", this.onKeyDown, true);
    this.host?.remove();
    this.host = null;
    this.box = null;
    this.badge = null;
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
    this.badge.style.left = `${Math.max(6, Math.min(window.innerWidth - 180, rect.left))}px`;
    this.badge.style.top = `${rect.top > 28 ? rect.top - 26 : Math.max(6, rect.top + 6)}px`;
  }
}
