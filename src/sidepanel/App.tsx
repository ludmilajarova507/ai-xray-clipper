import { useCallback, useEffect, useRef, useState } from "react";
import {
  Columns2,
  Crosshair,
  Moon,
  ScanText,
  Settings,
  ShieldAlert,
  Sun,
} from "lucide-react";
import {
  consumePendingSidePanelAction,
  getSettings,
  saveSettings,
} from "../shared/storage";
import {
  DEFAULT_SETTINGS,
  type ExtensionSettings,
  type PendingSidePanelAction,
} from "../shared/types/storage";
import { cn } from "../shared/utils/cn";
import { extractDomain, isRestrictedUrl } from "../shared/utils/url";
import { ClipperTab } from "./components/ClipperTab";
import { CompareTab } from "./components/CompareTab";
import { SettingsTab } from "./components/SettingsTab";
import { XRayChatTab } from "./components/XRayChatTab";
import { Badge } from "./components/ui/Badge";
import { Toast, type ToastMessage } from "./components/ui/Toast";

type TabId = "xray" | "compare" | "clipper" | "settings";

function getSystemTheme(): "light" | "dark" {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function App() {
  const [tab, setTab] = useState<TabId>("xray");
  const [settings, setSettings] = useState<ExtensionSettings>({
    ...DEFAULT_SETTINGS,
    theme: getSystemTheme(),
  });
  const [activeUrl, setActiveUrl] = useState("https://example.com/tariffs/business-pro");
  const [incomingAction, setIncomingAction] =
    useState<PendingSidePanelAction | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let mounted = true;
    getSettings()
      .then((loaded) => {
        if (mounted) setSettings(loaded);
      })
      .catch(() => undefined);

    consumePendingSidePanelAction()
      .then((pending) => {
        if (mounted && pending) {
          setTab("xray");
          setIncomingAction(pending);
        }
      })
      .catch(() => undefined);

    const handleStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== "local") return;
      if (changes.settings) {
        getSettings()
          .then((loaded) => {
            if (mounted) setSettings(loaded);
          })
          .catch(() => undefined);
      }
      if (changes.pendingSidePanelAction?.newValue) {
        consumePendingSidePanelAction()
          .then((pending) => {
            if (mounted && pending) {
              setTab("xray");
              setIncomingAction(pending);
            }
          })
          .catch(() => undefined);
      }
    };

    if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener(handleStorageChange);
    }

    return () => {
      mounted = false;
      if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
        chrome.storage.onChanged.removeListener(handleStorageChange);
      }
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", settings.theme === "dark");
  }, [settings.theme]);

  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome.tabs?.query) return;

    const refreshActiveTab = () => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const extOrigin = chrome.runtime?.getURL?.("") ?? "";
        const url = tabs[0]?.url;
        if (extOrigin && typeof url === "string" && url.startsWith(extOrigin)) {
          chrome.tabs.query({ active: true, windowType: "normal" }, (normalTabs) => {
            const normalUrl = normalTabs[0]?.url;
            if (typeof normalUrl === "string") {
              setActiveUrl(normalUrl);
            }
          });
          return;
        }
        if (typeof url === "string") {
          setActiveUrl(url);
        }
      });
    };

    refreshActiveTab();
    chrome.tabs.onActivated?.addListener(refreshActiveTab);
    chrome.tabs.onUpdated?.addListener(refreshActiveTab);

    return () => {
      chrome.tabs.onActivated?.removeListener(refreshActiveTab);
      chrome.tabs.onUpdated?.removeListener(refreshActiveTab);
    };
  }, []);

  const notify = useCallback(
    (text: string, tone: "info" | "success" | "warning" = "info") => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ id: Date.now(), text, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 3200);
    },
    [],
  );

  const handleUpdateSettings = useCallback(
    async (patch: Partial<ExtensionSettings>) => {
      const next = await saveSettings(patch);
      setSettings(next);
      return next;
    },
    [],
  );

  const toggleTheme = () => {
    const nextTheme = settings.theme === "dark" ? "light" : "dark";
    handleUpdateSettings({ theme: nextTheme }).catch(() => undefined);
  };

  const restricted = isRestrictedUrl(activeUrl);
  const currentDomain = extractDomain(activeUrl);

  const navItems: { id: TabId; label: string; icon: typeof ScanText }[] = [
    { id: "xray", label: "Рентген", icon: ScanText },
    { id: "compare", label: "Сравнение", icon: Columns2 },
    { id: "clipper", label: "Захват", icon: Crosshair },
    { id: "settings", label: "Настройки", icon: Settings },
  ];

  const hasAnyKey = Boolean(settings.geminiApiKey || settings.groqApiKey);
  const providerBadgeLabel =
    settings.providerMode === "auto"
      ? hasAnyKey
        ? "Авто"
        : "Нет ключа"
      : settings.providerMode === "gemini"
        ? "Gemini"
        : "Groq";

  return (
    <div className="min-h-full h-full flex flex-col bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Header */}
      <header className="shrink-0 sticky top-0 z-20 border-b border-[var(--border-default)] bg-[var(--bg-surface)]/95 backdrop-blur px-3 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-7 w-7 rounded-lg bg-slate-900 dark:bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
            <div className="h-3.5 w-3.5 border-2 border-teal-400 rounded-[3px] relative">
              <span className="absolute left-0.5 right-0.5 top-1/2 -translate-y-1/2 h-[2px] bg-teal-300" />
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold leading-tight tracking-tight truncate">
              AI X-Ray
            </div>
            <div className="text-[11px] text-[var(--text-muted)] truncate leading-tight">
              {currentDomain}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Badge variant={hasAnyKey ? "accent" : "medium"}>
            {providerBadgeLabel}
          </Badge>
          <button
            type="button"
            onClick={toggleTheme}
            className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-[var(--border-default)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            aria-label="Переключить тему"
            title={settings.theme === "dark" ? "Светлая тема" : "Тёмная тема"}
          >
            {settings.theme === "dark" ? (
              <Sun className="h-3.5 w-3.5" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </header>

      {/* Tabs navigation */}
      <nav
        aria-label="Разделы панели"
        className="shrink-0 border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1.5 grid grid-cols-4 gap-1"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium transition-colors cursor-pointer",
                active
                  ? "bg-[var(--accent-soft)] text-[var(--accent-soft-text)]"
                  : "text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Restricted page banner */}
      {restricted ? (
        <div className="mx-3 mt-3 flex items-start gap-2 rounded-lg border border-amber-200/80 dark:border-amber-500/30 bg-[var(--warning-soft)] px-2.5 py-2 text-[11.5px] text-[var(--warning)]">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            Защищённая страница браузера (<span className="font-mono">{currentDomain}</span>).
            Чтение, подсветка и захват недоступны — откройте обычный сайт.
          </span>
        </div>
      ) : null}

      {/* Main scrollable content */}
      <main className="flex-1 overflow-y-auto px-3 pt-3">
        {tab === "xray" ? (
          <XRayChatTab
            activeUrl={activeUrl}
            restricted={restricted}
            incomingAction={incomingAction}
            onConsumeIncomingAction={() => setIncomingAction(null)}
            onNotify={notify}
          />
        ) : tab === "compare" ? (
          <CompareTab onNotify={notify} />
        ) : tab === "clipper" ? (
          <ClipperTab
            restricted={restricted}
            cmsUrl={settings.cmsUrl}
            onNotify={notify}
          />
        ) : (
          <SettingsTab
            settings={settings}
            currentDomain={currentDomain}
            restricted={restricted}
            onSaveSettings={handleUpdateSettings}
            onNotify={notify}
          />
        )}
      </main>

      <Toast toast={toast} />
    </div>
  );
}
