import { useState } from "react";
import {
  Archive,
  Code2,
  Copy,
  Crosshair,
  Eye,
  FileText,
  Layers,
  Send,
  Sparkles,
  Wand2,
} from "lucide-react";
import { cn } from "../../shared/utils/cn";
import { CMS_CATEGORIES, DEMO_CAPTURED_BLOCK } from "../mocks/demo-data";
import { PreviewFrame, type PreviewViewport } from "./PreviewFrame";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Card, CardHeader } from "./ui/Card";
import { Input } from "./ui/Input";
import { Select } from "./ui/Select";

type ResultView = "preview" | "code" | "prompt";

interface ClipperTabProps {
  restricted: boolean;
  cmsUrl: string;
  onNotify: (text: string, tone?: "info" | "success" | "warning") => void;
}

export function ClipperTab({ restricted, cmsUrl, onNotify }: ClipperTabProps) {
  const [captureMotion, setCaptureMotion] = useState(true);
  const [inspectorActive, setInspectorActive] = useState(false);
  const [viewport, setViewport] = useState<PreviewViewport>("desktop");
  const [view, setView] = useState<ResultView>("preview");
  const [blockName, setBlockName] = useState("Dark Features Tabs");
  const [category, setCategory] = useState("features");

  const handleToggleInspector = async () => {
    if (restricted) {
      onNotify("Инспектор недоступен на защищённой странице.", "warning");
      return;
    }

    const next = !inspectorActive;
    setInspectorActive(next);

    if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
      try {
        await chrome.runtime.sendMessage({
          type: next ? "START_INSPECTOR" : "STOP_INSPECTOR",
        });
      } catch {
        // Ignore when running outside active extension tab
      }
    }

    onNotify(
      next
        ? "Инспектор включён: наведите курсор на блок (Esc — выход)."
        : "Инспектор выключен.",
      "info",
    );
  };

  const handleCopy = async () => {
    const payload =
      view === "prompt"
        ? DEMO_CAPTURED_BLOCK.designPrompt
        : DEMO_CAPTURED_BLOCK.html;
    try {
      await navigator.clipboard.writeText(payload);
      onNotify(
        view === "prompt" ? "Дизайн-промпт скопирован." : "Код HTML + CSS + JS скопирован.",
        "success",
      );
    } catch {
      onNotify("Не удалось получить доступ к буферу обмена.", "warning");
    }
  };

  return (
    <div className="flex flex-col gap-3 pb-4">
      <Card>
        <div className="p-3 flex flex-col gap-2.5">
          <Button
            variant={inspectorActive ? "danger" : "primary"}
            className="w-full"
            disabled={restricted}
            icon={<Crosshair className="h-4 w-4" />}
            onClick={handleToggleInspector}
          >
            {inspectorActive ? "Остановить инспектор (Esc)" : "Выбрать блок на странице"}
          </Button>

          <label className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={captureMotion}
              onChange={(e) => setCaptureMotion(e.target.checked)}
              className="accent-[var(--accent)] h-3.5 w-3.5 rounded"
            />
            <span>Захватить движение (3 кадра · пауза 350 мс)</span>
          </label>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Захваченный блок (демо)"
          subtitle={DEMO_CAPTURED_BLOCK.sourceUrl}
          action={
            <Badge variant="neutral" className="font-mono tabular-nums">
              {DEMO_CAPTURED_BLOCK.tagName} · {DEMO_CAPTURED_BLOCK.width}×
              {DEMO_CAPTURED_BLOCK.height}px
            </Badge>
          }
        />
        <div className="p-3 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="accent">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full border border-white/40"
                style={{ backgroundColor: DEMO_CAPTURED_BLOCK.effectiveBackground }}
              />
              {DEMO_CAPTURED_BLOCK.theme === "dark" ? "Тёмная тема" : "Светлая тема"} ·{" "}
              <span className="font-mono">{DEMO_CAPTURED_BLOCK.effectiveBackground}</span>
            </Badge>
            <Badge variant="neutral" className="tabular-nums">
              {DEMO_CAPTURED_BLOCK.framesCount} кадра
            </Badge>
            <Badge variant="neutral" className="tabular-nums">
              {DEMO_CAPTURED_BLOCK.imagesCount} фото
            </Badge>
            <Badge variant="neutral" className="tabular-nums">
              <Layers className="h-3 w-3" />
              {DEMO_CAPTURED_BLOCK.animationsCount} anim ·{" "}
              {DEMO_CAPTURED_BLOCK.transitionsCount} trans ·{" "}
              {DEMO_CAPTURED_BLOCK.keyframesCount} @kf
            </Badge>
          </div>

          <div className="flex items-center gap-1.5">
            {DEMO_CAPTURED_BLOCK.palette.map((hex) => (
              <div
                key={hex}
                title={hex}
                className="h-5 flex-1 rounded-md border border-[var(--border-default)]"
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>

          <div className="grid grid-cols-1 gap-1.5 pt-0.5">
            <Button
              variant="primary"
              icon={<Wand2 className="h-3.5 w-3.5" />}
              onClick={() => {
                setView("preview");
                onNotify("Показано демо Vision-генерации. Gemini Vision подключится на Шаге 6.", "info");
              }}
            >
              Воссоздать блок (HTML + CSS)
            </Button>
            <Button
              variant="secondary"
              icon={<Sparkles className="h-3.5 w-3.5" />}
              onClick={() => {
                setView("prompt");
                onNotify("Открыт демо дизайн-промпт с разделом анимаций.", "info");
              }}
            >
              Дизайн-промпт под блок
            </Button>
          </div>
        </div>
      </Card>

      <Card>
        <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border-default)]">
          <div className="inline-flex rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-0.5">
            {(
              [
                { id: "preview", label: "Превью", icon: Eye },
                { id: "code", label: "Код", icon: Code2 },
                { id: "prompt", label: "Промпт", icon: FileText },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setView(tab.id)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                    view === tab.id
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                  )}
                >
                  <Icon className="h-3 w-3" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleCopy}
              icon={<Copy className="h-3.5 w-3.5" />}
              title="Копировать"
            />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onNotify("Экспорт в ZIP подключится на Шаге 6.", "info")}
              icon={<Archive className="h-3.5 w-3.5" />}
              title="Скачать ZIP"
            />
          </div>
        </div>

        <div className="p-3">
          {view === "preview" ? (
            <PreviewFrame
              html={DEMO_CAPTURED_BLOCK.html}
              viewport={viewport}
              onViewportChange={setViewport}
            />
          ) : view === "code" ? (
            <pre className="m-0 max-h-[300px] overflow-auto rounded-lg border border-[var(--border-default)] bg-[var(--bg-app)] p-2.5 text-[11px] leading-relaxed text-[var(--text-primary)] font-mono">
              {DEMO_CAPTURED_BLOCK.html}
            </pre>
          ) : (
            <pre className="m-0 max-h-[300px] overflow-auto whitespace-pre-wrap rounded-lg border border-[var(--border-default)] bg-[var(--bg-app)] p-2.5 text-[11.5px] leading-relaxed text-[var(--text-secondary)] font-sans">
              {DEMO_CAPTURED_BLOCK.designPrompt}
            </pre>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Отправка в CMS"
          subtitle={`POST ${cmsUrl.replace(/\/$/, "")}/api/blocks/import`}
        />
        <div className="p-3 flex flex-col gap-2.5">
          <Input
            label="Название блока"
            value={blockName}
            onChange={(e) => setBlockName(e.target.value)}
            placeholder="Например: Hero тёмный с карточками"
          />
          <Select
            label="Категория"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            options={CMS_CATEGORIES}
          />
          <Button
            variant="primary"
            icon={<Send className="h-3.5 w-3.5" />}
            onClick={() =>
              onNotify(
                `Отправка «${blockName}» (${category}) в CMS подключится на Шаге 6.`,
                "info",
              )
            }
          >
            Отправить в CMS
          </Button>
        </div>
      </Card>
    </div>
  );
}
