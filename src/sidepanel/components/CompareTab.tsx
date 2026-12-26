import { useState } from "react";
import {
  Check,
  Columns2,
  Download,
  ExternalLink,
  Lock,
  Sparkles,
} from "lucide-react";
import { DEMO_COMPARE_RESULT, DEMO_TABS } from "../mocks/demo-data";
import { cn } from "../../shared/utils/cn";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Card, CardHeader } from "./ui/Card";
import { Input } from "./ui/Input";

interface CompareTabProps {
  onNotify: (text: string, tone?: "info" | "success" | "warning") => void;
}

export function CompareTab({ onNotify }: CompareTabProps) {
  const [selectedIds, setSelectedIds] = useState<number[]>([101, 102]);
  const [goal, setGoal] = useState(DEMO_COMPARE_RESULT.criterionGoal);
  const [comparing, setComparing] = useState(false);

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

  const handleCompare = () => {
    setComparing(true);
    setTimeout(() => {
      setComparing(false);
      onNotify("Демо-сравнение готово. Сбор реальных вкладок подключится на Шаге 5.", "info");
    }, 500);
  };

  const canCompare = selectedIds.length >= 2 && selectedIds.length <= 5;

  return (
    <div className="flex flex-col gap-3 pb-4">
      <Card>
        <CardHeader
          title="Открытые вкладки окна"
          subtitle="Выберите от 2 до 5 страниц"
          action={
            <Badge variant={canCompare ? "accent" : "neutral"} className="tabular-nums">
              {selectedIds.length} / 5
            </Badge>
          }
        />
        <div className="p-2.5 flex flex-col gap-1.5">
          {DEMO_TABS.map((tab) => {
            const checked = selectedIds.includes(tab.id);
            return (
              <label
                key={tab.id}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg border px-2.5 py-2 transition-colors",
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
          })}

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
            onClick={handleCompare}
          >
            Сравнить выбранные ({selectedIds.length})
          </Button>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Итоговый вердикт"
          subtitle="Автоматическое сравнение параметров"
          action={<Sparkles className="h-4 w-4 text-[var(--accent)]" />}
        />
        <div className="p-3 flex flex-col gap-3">
          <div className="rounded-lg bg-[var(--accent-soft)]/50 border border-[var(--accent)]/25 p-2.5 text-[12px] text-[var(--text-primary)] leading-relaxed">
            {DEMO_COMPARE_RESULT.verdict}
          </div>

          <div className="overflow-x-auto -mx-3 px-3">
            <table className="w-full border-collapse text-[11.5px]">
              <thead>
                <tr>
                  <th className="text-left font-medium text-[var(--text-muted)] py-1.5 pr-2 border-b border-[var(--border-default)]">
                    Критерий
                  </th>
                  {DEMO_COMPARE_RESULT.columns.map((col) => (
                    <th
                      key={col.tabId}
                      className="text-left font-semibold text-[var(--text-primary)] py-1.5 px-2 border-b border-[var(--border-default)] min-w-[115px]"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onNotify(`Переход к вкладке «${col.title}» (демо)`, "info")
                        }
                        className="inline-flex items-center gap-1 text-left hover:text-[var(--accent)] cursor-pointer"
                      >
                        <span className="truncate max-w-[110px]">{col.title}</span>
                        <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
                      </button>
                      <div className="text-[10.5px] font-normal text-[var(--text-muted)]">
                        {col.domain}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DEMO_COMPARE_RESULT.rows.map((row) => (
                  <tr key={row.criterion}>
                    <td className="py-2 pr-2 border-b border-[var(--border-default)] text-[var(--text-secondary)] font-medium align-top">
                      {row.criterion}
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
                          {val}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              className="flex-1"
              icon={<Download className="h-3.5 w-3.5" />}
              onClick={() => onNotify("Экспорт в Markdown подключится на Шаге 5.", "info")}
            >
              Markdown
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="flex-1"
              icon={<Download className="h-3.5 w-3.5" />}
              onClick={() => onNotify("Экспорт в CSV (UTF-8 BOM) подключится на Шаге 5.", "info")}
            >
              CSV (UTF-8)
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
