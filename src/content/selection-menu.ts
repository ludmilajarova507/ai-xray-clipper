import { getSettings, isDomainMenuEnabled } from "../shared/storage";
import type { SelectionAction, TranslateLang } from "../shared/types/ai";
import type { ExtensionSettings } from "../shared/types/storage";
import { DEFAULT_SETTINGS } from "../shared/types/storage";

interface SelectionActionResponse {
  ok: boolean;
  text?: string;
  provider?: "gemini" | "groq";
  model?: string;
  fallbackUsed?: boolean;
  error?: string;
}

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
    --danger: #dc2626;
    --danger-soft: #fef2f2;
    --shadow: 0 14px 36px -12px rgba(15, 23, 42, 0.3), 0 2px 8px rgba(15, 23, 42, 0.08);
    position: fixed;
    pointer-events: auto;
    color: var(--text);
    font-size: 12px;
    line-height: 1.45;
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
    --danger: #f87171;
    --danger-soft: rgba(239, 68, 68, 0.14);
    --shadow: 0 18px 40px -12px rgba(0, 0, 0, 0.65), 0 2px 10px rgba(0, 0, 0, 0.4);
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

  .ax-btn.muted {
    color: var(--muted);
    padding: 5px 6px;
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
    margin-left: 1px;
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
    font-family: inherit;
    font-size: 10.5px;
    font-weight: 600;
    cursor: pointer;
  }

  .ax-lang.active {
    background: var(--bg);
    color: var(--accent);
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.14);
  }

  .ax-popover {
    width: 340px;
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

  .ax-pop-meta {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .ax-badge {
    display: inline-flex;
    align-items: center;
    padding: 1px 6px;
    border-radius: 5px;
    background: var(--accent-soft);
    color: var(--accent-text);
    font-size: 10px;
    font-weight: 600;
  }

  .ax-pop-body {
    padding: 10px 12px;
    font-size: 12.2px;
    color: var(--text);
    line-height: 1.55;
    max-height: 240px;
    overflow-y: auto;
    white-space: pre-wrap;
    word-break: break-word;
  }

  .ax-loading {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--muted);
    font-size: 12px;
  }

  .ax-spinner {
    width: 14px;
    height: 14px;
    border: 2px solid var(--border);
    border-top-color: var(--accent);
    border-radius: 50%;
    animation: ax-spin 0.7s linear infinite;
  }

  @keyframes ax-spin {
    to {
      transform: rotate(360deg);
    }
  }

  .ax-error {
    padding: 8px 10px;
    border-radius: 8px;
    background: var(--danger-soft);
    color: var(--danger);
    font-size: 11.8px;
    display: flex;
    flex-direction: column;
    gap: 8px;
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

const ACTION_TITLES: Record<Exclude<SelectionAction, "chat">, string> = {
  explain: "Объяснить проще",
  translate: "Перевод",
  catch: "Разбор подвохов",
};

function isEditableTarget(node: Node | null): boolean {
  if (!node) return false;
  const el = node instanceof Element ? node : node.parentElement;
  if (!el) return false;
  if (el.closest("input, textarea, [contenteditable='true'], [contenteditable='']")) {
    return true;
  }
  return false;
}

export class SelectionMenuOverlay {
  private host: HTMLDivElement | null = null;
  private shadow: ShadowRoot | null = null;
  private root: HTMLDivElement | null = null;

  private settings: ExtensionSettings = DEFAULT_SETTINGS;
  private selectedText = "";
  private lang: TranslateLang = "RU";
  private visible = false;
  private anchor = { left: 16, top: 16 };
  private lastRect: DOMRect | null = null;

  private activeAction: Exclude<SelectionAction, "chat"> | null = null;
  private status: "idle" | "loading" | "success" | "error" = "idle";
  private resultText = "";
  private providerLabel = "";
  private errorText = "";
  private requestSeq = 0;

  private readonly onMouseUp = (event: MouseEvent) => {
    if (this.host && event.composedPath().includes(this.host)) return;
    window.setTimeout(() => this.handleSelectionChange(), 12);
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

  private readonly onStorageChange = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string,
  ) => {
    if (areaName === "local" && changes.settings) {
      this.syncSettings();
    }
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

    this.syncSettings();

    document.addEventListener("mouseup", this.onMouseUp);
    document.addEventListener("keydown", this.onKeyDown);
    document.addEventListener("mousedown", this.onPointerDown, true);
    chrome.storage?.onChanged?.addListener(this.onStorageChange);
  }

  destroy(): void {
    document.removeEventListener("mouseup", this.onMouseUp);
    document.removeEventListener("keydown", this.onKeyDown);
    document.removeEventListener("mousedown", this.onPointerDown, true);
    chrome.storage?.onChanged?.removeListener(this.onStorageChange);
    this.host?.remove();
    this.host = null;
    this.shadow = null;
    this.root = null;
  }

  triggerFromContextMenu(
    action: Exclude<SelectionAction, "chat">,
    text: string,
    lang?: TranslateLang,
  ): void {
    const trimmed = text.trim().slice(0, 4000);
    if (!trimmed) return;

    this.selectedText = trimmed;
    if (lang) {
      this.lang = lang;
    }

    const selection = window.getSelection();
    const rect =
      selection && selection.rangeCount > 0
        ? selection.getRangeAt(0).getBoundingClientRect()
        : null;

    if (rect && (rect.width > 0 || rect.height > 0)) {
      this.lastRect = rect;
      this.computeAnchor(rect, true);
    } else {
      this.lastRect = null;
      this.anchor = {
        left: Math.max(12, window.innerWidth - 376),
        top: 20,
      };
    }

    this.visible = true;
    this.runAction(action);
  }

  private syncSettings(): void {
    getSettings()
      .then((loaded) => {
        this.settings = loaded;
        this.lang = loaded.defaultTranslateLang;
        if (this.visible) {
          this.render();
        }
      })
      .catch(() => undefined);
  }

  private handleSelectionChange(): void {
    if (!isDomainMenuEnabled(this.settings, window.location.hostname)) {
      return;
    }

    const selection = window.getSelection();
    const text = selection?.toString().trim() ?? "";
    if (!selection || text.length < 2 || selection.rangeCount === 0) {
      return;
    }

    if (
      isEditableTarget(selection.anchorNode) ||
      isEditableTarget(selection.focusNode)
    ) {
      return;
    }

    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    this.selectedText = text.slice(0, 4000);
    this.lastRect = rect;
    this.activeAction = null;
    this.status = "idle";
    this.resultText = "";
    this.providerLabel = "";
    this.errorText = "";
    this.computeAnchor(rect, false);
    this.visible = true;
    this.render();
  }

  private computeAnchor(rect: DOMRect, withPopover: boolean): void {
    const maxWidth = 390;
    const left = Math.max(12, Math.min(window.innerWidth - maxWidth, rect.left));
    const estimatedHeight = withPopover ? 320 : 48;
    let top = rect.bottom + 8;

    if (top + estimatedHeight > window.innerHeight - 12) {
      const above = rect.top - (withPopover ? 260 : 48);
      top = Math.max(12, Math.min(above, window.innerHeight - estimatedHeight - 12));
    }

    this.anchor = { left, top: Math.max(12, top) };
  }

  private isDarkTheme(): boolean {
    if (this.settings.theme === "dark") return true;
    if (this.settings.theme === "light") return false;
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  }

  private hide(): void {
    this.requestSeq++;
    this.visible = false;
    this.activeAction = null;
    this.status = "idle";
    this.resultText = "";
    this.providerLabel = "";
    this.errorText = "";
    if (this.root) {
      this.root.style.display = "none";
    }
  }

  private runAction(action: Exclude<SelectionAction, "chat">): void {
    const seq = ++this.requestSeq;
    this.activeAction = action;
    this.status = "loading";
    this.resultText = "";
    this.providerLabel = "";
    this.errorText = "";

    if (this.lastRect) {
      this.computeAnchor(this.lastRect, true);
    }
    this.render();

    chrome.runtime.sendMessage(
      {
        type: "RUN_SELECTION_ACTION",
        action,
        text: this.selectedText,
        lang: this.lang,
      },
      (response: SelectionActionResponse | undefined) => {
        if (seq !== this.requestSeq) return;

        const runtimeErr = chrome.runtime.lastError;
        if (runtimeErr) {
          this.status = "error";
          this.errorText = runtimeErr.message ?? "Ошибка связи с расширением.";
          this.render();
          return;
        }

        if (!response || !response.ok) {
          this.status = "error";
          this.errorText =
            response?.error ?? "Не удалось получить ответ от нейросети.";
          this.render();
          return;
        }

        this.status = "success";
        this.resultText = response.text ?? "";
        const name = response.provider === "gemini" ? "Gemini" : "Groq";
        const model = response.model ? ` · ${response.model}` : "";
        const fb = response.fallbackUsed ? " (fallback)" : "";
        this.providerLabel = `${name}${model}${fb}`;
        this.render();
      },
    );
  }

  private sendToSidePanel(kind: "chat_fragment" | "selection_result"): void {
    chrome.runtime.sendMessage(
      {
        type: "OPEN_SIDE_PANEL_WITH_CONTEXT",
        payload: {
          kind,
          action: this.activeAction ?? "chat",
          text: this.selectedText,
          resultText: kind === "selection_result" ? this.resultText : undefined,
          lang: this.lang,
          provider: this.providerLabel || undefined,
          sourceUrl: window.location.href,
          createdAt: Date.now(),
        },
      },
      () => {
        void chrome.runtime.lastError;
      },
    );
    this.hide();
  }

  private disableForCurrentDomain(): void {
    const domain = window.location.hostname;
    chrome.runtime.sendMessage(
      {
        type: "TOGGLE_DOMAIN_MENU",
        domain,
        enabled: false,
      },
      () => {
        void chrome.runtime.lastError;
      },
    );
    this.hide();
  }

  private render(): void {
    if (!this.root || !this.shadow) return;

    this.root.className = this.isDarkTheme() ? "ax-root dark" : "ax-root";
    this.root.style.display = this.visible ? "block" : "none";
    this.root.style.left = `${this.anchor.left}px`;
    this.root.style.top = `${this.anchor.top}px`;

    this.root.replaceChildren();

    const bar = document.createElement("div");
    bar.className = "ax-bar";

    const addBtn = (
      label: string,
      onClick: () => void,
      className = "ax-btn",
      title?: string,
    ) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = className;
      btn.textContent = label;
      if (title) btn.title = title;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        onClick();
      });
      bar.appendChild(btn);
    };

    addBtn(
      "Объяснить проще",
      () => this.runAction("explain"),
      this.activeAction === "explain" ? "ax-btn accent" : "ax-btn",
    );
    addBtn(
      "Перевести",
      () => this.runAction("translate"),
      this.activeAction === "translate" ? "ax-btn accent" : "ax-btn",
    );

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
        chrome.runtime.sendMessage(
          { type: "SAVE_SETTINGS", patch: { defaultTranslateLang: code } },
          () => void chrome.runtime.lastError,
        );
        if (this.activeAction === "translate") {
          this.runAction("translate");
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

    addBtn(
      "Найти подвох",
      () => this.runAction("catch"),
      this.activeAction === "catch" ? "ax-btn accent" : "ax-btn",
    );
    addBtn("В чат", () => this.sendToSidePanel("chat_fragment"));
    addBtn(
      "✕",
      () => this.disableForCurrentDomain(),
      "ax-btn muted",
      `Отключить мини-меню на ${window.location.hostname}`,
    );

    this.root.appendChild(bar);

    if (this.activeAction && this.status !== "idle") {
      const pop = document.createElement("div");
      pop.className = "ax-popover";

      const head = document.createElement("div");
      head.className = "ax-pop-head";

      const titleText =
        this.activeAction === "translate"
          ? `Перевод → ${this.lang}`
          : ACTION_TITLES[this.activeAction];

      const meta = document.createElement("div");
      meta.className = "ax-pop-meta";
      const title = document.createElement("span");
      title.textContent = titleText;
      meta.appendChild(title);

      if (this.status === "success" && this.providerLabel) {
        const badge = document.createElement("span");
        badge.className = "ax-badge";
        badge.textContent = this.providerLabel;
        meta.appendChild(badge);
      }

      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "ax-btn muted";
      closeBtn.textContent = "×";
      closeBtn.setAttribute("aria-label", "Закрыть");
      closeBtn.addEventListener("click", () => this.hide());
      head.append(meta, closeBtn);

      const body = document.createElement("div");
      body.className = "ax-pop-body";

      if (this.status === "loading") {
        const loading = document.createElement("div");
        loading.className = "ax-loading";
        const spinner = document.createElement("span");
        spinner.className = "ax-spinner";
        const label = document.createElement("span");
        label.textContent = "Анализирую выделенный фрагмент…";
        loading.append(spinner, label);
        body.appendChild(loading);
      } else if (this.status === "error") {
        const errBox = document.createElement("div");
        errBox.className = "ax-error";
        const errMsg = document.createElement("div");
        errMsg.textContent = this.errorText;
        const retryBtn = document.createElement("button");
        retryBtn.type = "button";
        retryBtn.className = "ax-btn accent";
        retryBtn.style.alignSelf = "flex-start";
        retryBtn.textContent = "Повторить";
        retryBtn.addEventListener("click", () => {
          if (this.activeAction) this.runAction(this.activeAction);
        });
        errBox.append(errMsg, retryBtn);
        body.appendChild(errBox);
      } else {
        body.textContent = this.resultText;
      }

      pop.append(head, body);

      if (this.status === "success") {
        const foot = document.createElement("div");
        foot.className = "ax-pop-foot";

        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "ax-btn";
        copyBtn.textContent = "Копировать";
        copyBtn.addEventListener("click", () => {
          navigator.clipboard?.writeText(this.resultText).catch(() => undefined);
          copyBtn.textContent = "Скопировано ✓";
          window.setTimeout(() => {
            copyBtn.textContent = "Копировать";
          }, 1800);
        });

        const openBtn = document.createElement("button");
        openBtn.type = "button";
        openBtn.className = "ax-btn accent";
        openBtn.textContent = "Открыть в боковой панели";
        openBtn.addEventListener("click", () =>
          this.sendToSidePanel("selection_result"),
        );

        foot.append(copyBtn, openBtn);
        pop.appendChild(foot);
      }

      this.root.appendChild(pop);
    }
  }
}
