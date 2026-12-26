import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Lock,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import type { CompareResult, TabSummary } from "../../shared/types/compare";
import { cn } from "../../shared/utils/cn";
import {
  compareResultToCsv,
  compareResultToMarkdown,
  downloadTextFile,
} from "../../shared/utils/export";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Card, CardHeader } from "./ui/Card";
import { Input } from "./ui/Input";

interface CompareTabProps {
  onNotify: (text: string, tone?: "info" | "success" | "warning") => void;
}

function TabFavicon({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />;
  }
  return (
    <img
      src={src}
      alt=""
      className="h-3.5 w-3.5 shrink-0 rounded-[3px] object-contain"
      onError={() => setFailed(true)}
    />
  );
}

export function CompareTab({ onNotify }: CompareTabProps) {
  const [tabs, setTabs] = useState<TabSummary[]>([]);
  const [loadingTabs, setLoadingTabs] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [goal, setGoal] = useState("");
  const [comparing, setComparing] = useState(false);
  const [result, setResult] = useState<CompareResult | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadTabs = useCallback(async () => {
    if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) {
      return;
    }
    setLoadingTabs(true);
    try {
      const response = (await chrome.runtime.sendMessage({
        type: "GET_WINDOW_TABS",
      })) as { ok: boolean; tabs?: TabSummary[]; error?: string };

      if (response?.ok && Array.isArray(response.tabs)) {
        setTabs(response.tabs);
        const availableSet = new Set(
          response.tabs.filter((t) => !t.restricted).map((t) => t.id),
        );
        setSelectedIds((prev) => prev.filter((id) => availableSet.has(id)));
      }
    } catch {
      // ignore transient error
    } finally {
      setLoadingTabs(false);
    }
  }, []);

  useEffect(() => {
    loadTabs().catch(() => undefined);

    if (typeof chrome === "undefined" || !chrome.tabs) return;
    const refresh = () => {
      loadTabs().catch(() => undefined);
    };
    chrome.tabs.onCreated?.addListener(refresh);
    chrome.tabs.onRemoved?.addListener(refresh);
    chrome.tabs.onUpdated?.addListener(refresh);

    return () => {
      chrome.tabs.onCreated?.removeListener(refresh);
      chrome.tabs.onRemoved?.removeListener(refresh);
      chrome.tabs.onUpdated?.removeListener(refresh);
    };
  }, [loadTabs]);

  const toggleTab = (id: number) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 5) {
        onNotify("Можно выбрать максимум 5 вкладок.", "warning");
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleCompare = async () => {
    if (selectedIds.length < 2 || selectedIds.length > 5) return;
    if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) {
      onNotify("Сравнение работает внутри Google Chrome.", "warning");
      return;
    }

    setComparing(true);
    setError(null);
    setWarnings([]);

    try {
      const response = (await chrome.runtime.sendMessage({
        type: "COMPARE_TABS",
        tabIds: selectedIds,
        goal: goal.trim() || undefined,
      })) as {
        ok: boolean;
        result?: CompareResult;
        warnings?: string[];
        error?: string;
      };

      if (!response?.ok || !response.result) {
        throw new Error(response?.error ?? "Не удалось выполнить сравнение вкладок.");
      }

      setResult(response.result);
      setWarnings(response.warnings ?? []);
      onNotify("Сравнение вкладок готово.", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Ошибка сравнения вкладок.";
      setError(msg);
      onNotify(msg, "warning");
    } finally {
      setComparing(false);
    }
  };

  const handleActivateTab = async (tabId: number) => {
    if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) return;
    try {
      await chrome.runtime.sendMessage({ type: "ACTIVATE_TAB", tabId });
    } catch {
      onNotify("Не удалось переключиться на вкладку.", "warning");
    }
  };

  const handleExportMd = () => {
    if (!result) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    const md = compareResultToMarkdown(result);
    downloadTextFile(
      `comparison-${dateStamp}.md`,
      md,
      "text/markdown;charset=utf-8",
    );
    onNotify("Файл Markdown сохранён.", "success");
  };

  const handleCopyMd = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(compareResultToMarkdown(result));
      onNotify("Markdown скопирован в буфер обмена.", "success");
    } catch {
      onNotify("Не удалось скопировать в буфер обмена.", "warning");
    }
  };

  const handleExportCsv = () => {
    if (!result) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    const csv = compareResultToCsv(result);
    downloadTextFile(
      `comparison-${dateStamp}.csv`,
      csv,
      "text/csv;charset=utf-8",
    );
    onNotify("CSV (UTF-8 BOM) сохранён.", "success");
  };

  const canCompare = selectedIds.length >= 2 && selectedIds.length <= 5;

  return (
    <div className="flex flex-col gap-3 pb-4">
      <Card>
        <CardHeader
          title="Открытые вкладки окна"
          subtitle="Выберите от 2 до 5 страниц"
          action={
            <div className="flex items-center gap-1.5">
              <Badge variant={canCompare ? "accent" : "neutral"} className="tabular-nums">
                {selectedIds.length} / 5
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                loading={loadingTabs}
                onClick={() => loadTabs().catch(() => undefined)}
                icon={<RefreshCw className="h-3 w-3" />}
                title="Обновить список вкладок"
              />
            </div>
          }
        />
        <div className="p-2.5 flex flex-col gap-1.5">
          {tabs.length === 0 ? (
            <div className="py-4 text-center text-[12px] text-[var(--text-muted)]">
              {loadingTabs
                ? "Загрузка вкладок…"
                : "Откройте минимум 2 вкладки в текущем окне Chrome."}
            </div>
          ) : (
            tabs.map((tab) => {
              const checked = selectedIds.includes(tab.id);
              return (
                <label
                  key={tab.id}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border px-2.5 py-2 transition-colors",
                    tab.restricted
                      ? "border-[var(--border-default)] bg-[var(--bg-subtle)]/60 opacity-60 cursor-not-allowed"
                      : checked
                        ? "border-[var(--accent)] bg-[var(--accent-soft)]/35 cursor-pointer"
                        : "border-[var(--border-default)] bg-[var(--bg-app)] hover:border-[var(--border-strong)] cursor-pointer",
                  )}
                >
                  <input
                    type="checkbox"
                    disabled={tab.restricted}
                    checked={checked}
                    onChange={() => toggleTab(tab.id)}
                    className="sr-only"
                  />
                  <span
                    className={cn(
                      "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                      tab.restricted
                        ? "border-[var(--border-strong)] bg-[var(--bg-subtle)]"
                        : checked
                          ? "border-[var(--accent)] bg-[var(--accent)] text-white dark:text-slate-950"
                          : "border-[var(--border-strong)] bg-[var(--bg-surface)]",
                    )}
                  >
                    {tab.restricted ? (
                      <Lock className="h-2.5 w-2.5 text-[var(--text-muted)]" />
                    ) : checked ? (
                      <Check className="h-3 w-3 stroke-[3]" />
                    ) : null}
                  </span>

                  <TabFavicon src={tab.favIconUrl} />

                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-medium text-[var(--text-primary)] truncate">
                      {tab.title}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate">
                      {tab.domain}
                      {tab.reason ? ` · ${tab.reason}` : ""}
                    </div>
                  </div>
                </label>
              );
            })
          )}

          <div className="pt-2">
            <Input
              label="Критерий / цель выбора (необязательно)"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Например: максимум выгоды до 5 млн сум"
            />
          </div>

          <Button
            variant="primary"
            className="w-full mt-1"
            disabled={!canCompare}
            loading={comparing}
            icon={<Columns2 className="h-4 w-4" />}
            onClick={() => {
              handleCompare().catch(() => undefined);
            }}
          >
            Сравнить выбранные ({selectedIds.length})
          </Button>
        </div>
      </Card>

      {error ? (
        <div className="rounded-lg border border-red-200/80 dark:border-red-500/30 bg-[var(--danger-soft)] p-2.5 flex flex-col gap-2 text-[12px] text-[var(--danger)]">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="self-start"
            onClick={() => {
              handleCompare().catch(() => undefined);
            }}
          >
            Повторить
          </Button>
        </div>
      ) : null}

      {warnings.length > 0 ? (
        <div className="rounded-lg border border-amber-200/80 dark:border-amber-500/30 bg-[var(--warning-soft)] p-2.5 text-[11.5px] text-[var(--warning)] flex flex-col gap-1">
          {warnings.map((w, i) => (
            <div key={i}>• {w}</div>
          ))}
        </div>
      ) : null}

      {result ? (
        <Card>
          <CardHeader
            title="Итоговый вердикт"
            subtitle={`${result.provider === "gemini" ? "Gemini" : "Groq"} · ${result.model}${result.fallbackUsed ? " (fallback)" : ""}`}
            action={<Sparkles className="h-4 w-4 text-[var(--accent)]" />}
          />
          <div className="p-3 flex flex-col gap-3">
            <div className="rounded-lg bg-[var(--accent-soft)]/50 border border-[var(--accent)]/25 p-2.5 text-[12px] text-[var(--text-primary)] leading-relaxed">
              {result.verdict}
            </div>

            <div className="overflow-x-auto -mx-3 px-3">
              <table className="w-full border-collapse text-[11.5px]">
                <thead>
                  <tr>
                    <th className="text-left font-medium text-[var(--text-muted)] py-1.5 pr-2 border-b border-[var(--border-default)] min-w-[95px]">
                      Критерий
                    </th>
                    {result.columns.map((col) => (
                      <th
                        key={col.tabId}
                        className="text-left font-semibold text-[var(--text-primary)] py-1.5 px-2 border-b border-[var(--border-default)] min-w-[125px]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            handleActivateTab(col.tabId).catch(() => undefined);
                          }}
                          className="inline-flex items-center gap-1 text-left hover:text-[var(--accent)] cursor-pointer"
                          title={`Перейти к вкладке: ${col.title}`}
                        >
                          <span className="truncate max-w-[115px]">{col.title}</span>
                          <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
                        </button>
                        <div className="text-[10.5px] font-normal text-[var(--text-muted)] truncate">
                          {col.domain}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row) => (
                    <tr key={row.criterion}>
                      <td className="py-2 pr-2 border-b border-[var(--border-default)] text-[var(--text-secondary)] font-medium align-top">
                        <div>{row.criterion}</div>
                        {row.note ? (
                          <div className="text-[10.5px] font-normal text-[var(--text-muted)] mt-0.5">
                            {row.note}
                          </div>
                        ) : null}
                      </td>
                      {row.values.map((val, idx) => {
                        const isBest = row.bestIndex === idx;
                        return (
                          <td
                            key={`${row.criterion}-${idx}`}
                            className={cn(
                              "py-2 px-2 border-b border-[var(--border-default)] align-top tabular-nums",
                              isBest
                                ? "bg-[var(--success-soft)] text-[var(--success)] font-semibold"
                                : "text-[var(--text-primary)]",
                            )}
                          >
                            <div>{val}</div>
                            {isBest ? (
                              <span className="inline-block mt-0.5 text-[10px] font-semibold opacity-90">
                                ★ Лучший
                              </span>
                            ) : null}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                className="flex-1"
                icon={<Download className="h-3.5 w-3.5" />}
                onClick={handleExportMd}
              >
                Markdown
              </Button>
              <Button
                variant="ghost"
                size="sm"
                icon={<Copy className="h-3.5 w-3.5" />}
                onClick={() => {
                  handleCopyMd().catch(() => undefined);
                }}
                title="Копировать Markdown"
              />
              <Button
                variant="secondary"
                size="sm"
                className="flex-1"
                icon={<Download className="h-3.5 w-3.5" />}
                onClick={handleExportCsv}
              >
                CSV (UTF-8)
              </Button>
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
