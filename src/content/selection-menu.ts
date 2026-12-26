type TranslateLang = "RU" | "UZ" | "EN";
type MenuAction = "explain" | "translate" | "catch" | "chat";

const OVERLAY_CSS = `
  :host {
    all: initial;
    position: fixed;
    top: 0;
    left: 0;
    z-index: 2147483647;
    pointer-events: none;
    font-family: Inter, "Segoe UI", system-ui, -apple-system, sans-serif;
  }

  .ax-root {
    --bg: #ffffff;
    --bg-subtle: #f1f5f9;
    --border: #e2e8f0;
    --text: #0f172a;
    --muted: #475569;
    --accent: #0f766e;
    --accent-soft: #ccfbf1;
    --accent-text: #115e59;
    --shadow: 0 12px 32px -12px rgba(15, 23, 42, 0.28), 0 2px 6px rgba(15, 23, 42, 0.08);
    position: fixed;
    pointer-events: auto;
    color: var(--text);
    font-size: 12px;
    line-height: 1.4;
  }

  .ax-root.dark {
    --bg: #111827;
    --bg-subtle: #1e293b;
    --border: #334155;
    --text: #f1f5f9;
    --muted: #94a3b8;
    --accent: #14b8a6;
    --accent-soft: rgba(20, 184, 166, 0.18);
    --accent-text: #5eead4;
    --shadow: 0 16px 36px -12px rgba(0, 0, 0, 0.6), 0 2px 8px rgba(0, 0, 0, 0.35);
  }

  .ax-bar {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 4px;
    border-radius: 10px;
    background: var(--bg);
    border: 1px solid var(--border);
    box-shadow: var(--shadow);
  }

  .ax-btn {
    appearance: none;
    border: 0;
    background: transparent;
    color: var(--text);
    padding: 5px 8px;
    border-radius: 7px;
    font-family: inherit;
    font-size: 11.5px;
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
    transition: background 140ms ease, color 140ms ease;
  }

  .ax-btn:hover {
    background: var(--bg-subtle);
  }

  .ax-btn.accent {
    color: var(--accent-text);
    background: var(--accent-soft);
  }

  .ax-sep {
    width: 1px;
    height: 16px;
    background: var(--border);
    margin: 0 2px;
  }

  .ax-langs {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    margin-left: 2px;
    padding: 2px;
    border-radius: 6px;
    background: var(--bg-subtle);
  }

  .ax-lang {
    appearance: none;
    border: 0;
    background: transparent;
    color: var(--muted);
    padding: 2px 5px;
    border-radius: 4px;
    font-size: 10.5px;
    font-weight: 600;
    cursor: pointer;
  }

  .ax-lang.active {
    background: var(--bg);
    color: var(--accent);
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.12);
  }

  .ax-popover {
    width: 320px;
    max-width: calc(100vw - 24px);
    margin-top: 6px;
    border-radius: 12px;
    background: var(--bg);
    border: 1px solid var(--border);
    box-shadow: var(--shadow);
    overflow: hidden;
  }

  .ax-pop-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    border-bottom: 1px solid var(--border);
    font-size: 11.5px;
    font-weight: 600;
  }

  .ax-pop-body {
    padding: 10px;
    font-size: 12px;
    color: var(--muted);
    line-height: 1.5;
    max-height: 220px;
    overflow-y: auto;
  }

  .ax-pop-foot {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
    padding: 7px 10px;
    border-top: 1px solid var(--border);
    background: var(--bg-subtle);
  }
`;

export class SelectionMenuOverlay {
  private host: HTMLDivElement | null = null;
  private shadow: ShadowRoot | null = null;
  private root: HTMLDivElement | null = null;
  private selectedText = "";
  private lang: TranslateLang = "RU";
  private visible = false;
  private popoverTitle: string | null = null;
  private popoverBody: string | null = null;
  private anchor = { left: 16, top: 16 };

  private readonly onMouseUp = () => {
    window.setTimeout(() => this.handleSelectionChange(), 10);
  };

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && this.visible) {
      this.hide();
    }
  };

  private readonly onPointerDown = (event: MouseEvent) => {
    if (!this.visible || !this.host) return;
    const path = event.composedPath();
    if (path.includes(this.host)) return;
    this.hide();
  };

  mount(): void {
    if (this.host) return;

    const host = document.createElement("div");
    host.setAttribute("data-aixray-host", "selection");
    const shadow = host.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = OVERLAY_CSS;

    const root = document.createElement("div");
    root.className = "ax-root";
    root.style.display = "none";

    shadow.append(style, root);
    document.documentElement.appendChild(host);

    this.host = host;
    this.shadow = shadow;
    this.root = root;

    document.addEventListener("mouseup", this.onMouseUp);
    document.addEventListener("keydown", this.onKeyDown);
    document.addEventListener("mousedown", this.onPointerDown, true);
  }

  destroy(): void {
    document.removeEventListener("mouseup", this.onMouseUp);
    document.removeEventListener("keydown", this.onKeyDown);
    document.removeEventListener("mousedown", this.onPointerDown, true);
    this.host?.remove();
    this.host = null;
    this.shadow = null;
    this.root = null;
  }

  private handleSelectionChange(): void {
    const selection = window.getSelection();
    const text = selection?.toString().trim() ?? "";
    if (!selection || text.length < 3 || selection.rangeCount === 0) {
      return;
    }

    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    this.selectedText = text.slice(0, 2000);
    this.popoverTitle = null;
    this.popoverBody = null;
    this.anchor = {
      left: Math.max(12, Math.min(window.innerWidth - 360, rect.left)),
      top: Math.max(12, rect.bottom + 8),
    };
    this.visible = true;
    this.render();
  }

  private isDarkTheme(): boolean {
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  }

  private hide(): void {
    this.visible = false;
    this.popoverTitle = null;
    this.popoverBody = null;
    if (this.root) {
      this.root.style.display = "none";
    }
  }

  private handleAction(action: MenuAction): void {
    const preview = this.selectedText.slice(0, 110);
    const suffix = this.selectedText.length > 110 ? "…" : "";

    if (action === "explain") {
      this.popoverTitle = "Объяснить проще";
      this.popoverBody = `UI-каркас Shadow DOM. На Шаге 3 здесь появится простое объяснение с жизненным примером для: «${preview}${suffix}»`;
    } else if (action === "translate") {
      this.popoverTitle = `Перевод → ${this.lang}`;
      this.popoverBody = `UI-каркас Shadow DOM. На Шаге 3 здесь появится перевод на ${this.lang} для: «${preview}${suffix}»`;
    } else if (action === "catch") {
      this.popoverTitle = "Найти подвох";
      this.popoverBody = `UI-каркас Shadow DOM. На Шаге 3 здесь появится разбор манипуляций, скрытых условий и неточностей для: «${preview}${suffix}»`;
    } else {
      this.popoverTitle = "Отправлено в чат";
      this.popoverBody = `Передача фрагмента в Side Panel подключится на Шаге 3: «${preview}${suffix}»`;
    }
    this.render();
  }

  private render(): void {
    if (!this.root || !this.shadow) return;

    this.root.className = this.isDarkTheme() ? "ax-root dark" : "ax-root";
    this.root.style.display = this.visible ? "block" : "none";
    this.root.style.left = `${this.anchor.left}px`;
    this.root.style.top = `${Math.min(this.anchor.top, window.innerHeight - 280)}px`;

    this.root.replaceChildren();

    const bar = document.createElement("div");
    bar.className = "ax-bar";

    const addBtn = (label: string, action: MenuAction, accent = false) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = accent ? "ax-btn accent" : "ax-btn";
      btn.textContent = label;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.handleAction(action);
      });
      bar.appendChild(btn);
    };

    addBtn("Объяснить проще", "explain", true);
    addBtn("Перевести", "translate");

    const langs = document.createElement("div");
    langs.className = "ax-langs";
    (["RU", "UZ", "EN"] as TranslateLang[]).forEach((code) => {
      const lb = document.createElement("button");
      lb.type = "button";
      lb.className = code === this.lang ? "ax-lang active" : "ax-lang";
      lb.textContent = code;
      lb.addEventListener("click", (e) => {
        e.stopPropagation();
        this.lang = code;
        if (this.popoverTitle?.startsWith("Перевод")) {
          this.handleAction("translate");
        } else {
          this.render();
        }
      });
      langs.appendChild(lb);
    });
    bar.appendChild(langs);

    const sep = document.createElement("div");
    sep.className = "ax-sep";
    bar.appendChild(sep);

    addBtn("Найти подвох", "catch");
    addBtn("В чат", "chat");

    this.root.appendChild(bar);

    if (this.popoverTitle && this.popoverBody) {
      const pop = document.createElement("div");
      pop.className = "ax-popover";

      const head = document.createElement("div");
      head.className = "ax-pop-head";
      const title = document.createElement("span");
      title.textContent = this.popoverTitle;
      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "ax-btn";
      closeBtn.textContent = "×";
      closeBtn.setAttribute("aria-label", "Закрыть");
      closeBtn.addEventListener("click", () => this.hide());
      head.append(title, closeBtn);

      const body = document.createElement("div");
      body.className = "ax-pop-body";
      body.textContent = this.popoverBody;

      const foot = document.createElement("div");
      foot.className = "ax-pop-foot";
      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "ax-btn";
      copyBtn.textContent = "Копировать";
      copyBtn.addEventListener("click", () => {
        navigator.clipboard?.writeText(this.popoverBody ?? "").catch(() => undefined);
        copyBtn.textContent = "Скопировано";
      });
      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "ax-btn accent";
      openBtn.textContent = "Открыть в боковой панели";
      openBtn.addEventListener("click", () => this.hide());
      foot.append(copyBtn, openBtn);

      pop.append(head, body, foot);
      this.root.appendChild(pop);
    }
  }
}
