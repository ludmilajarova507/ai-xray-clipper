import { useEffect, useState } from "react";
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Code2,
  Copy,
  Crosshair,
  Eye,
  FileText,
  Layers,
  Send,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import { getLastCapturedBlock, saveLastCapturedBlock } from "../../shared/storage";
import type {
  CapturedBlockData,
  CmsCategory,
  CmsImportResponse,
  GeneratedBlockResult,
} from "../../shared/types/clipper";
import { cn } from "../../shared/utils/cn";
import { downloadBlob, exportBlockAsZip } from "../../shared/utils/zip";
import { PreviewFrame, type PreviewViewport } from "./PreviewFrame";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Card, CardHeader } from "./ui/Card";
import { Input } from "./ui/Input";
import { Select } from "./ui/Select";

type ResultView = "preview" | "code" | "prompt";

const CMS_CATEGORIES: Array<{ value: CmsCategory; label: string }> = [
  { value: "hero", label: "Hero (первый экран)" },
  { value: "features", label: "Features (преимущества)" },
  { value: "pricing", label: "Pricing (тарифы)" },
  { value: "testimonials", label: "Testimonials (отзывы)" },
  { value: "cta", label: "CTA (призыв к действию)" },
  { value: "footer", label: "Footer (подвал)" },
  { value: "custom", label: "Custom (произвольный)" },
];

interface ClipperTabProps {
  restricted: boolean;
  cmsUrl: string;
  onNotify: (text: string, tone?: "info" | "success" | "warning") => void;
}

function defaultNameForBlock(captured: CapturedBlockData): string {
  const host = (() => {
    try {
      return new URL(captured.sourceUrl).hostname.replace(/^www\./i, "");
    } catch {
      return "site";
    }
  })();
  return `${captured.tagName.toUpperCase()} · ${host}`;
}

export function ClipperTab({ restricted, cmsUrl, onNotify }: ClipperTabProps) {
  const [captureMotion, setCaptureMotion] = useState(true);
  const [inspectorActive, setInspectorActive] = useState(false);

  const [captured, setCaptured] = useState<CapturedBlockData | null>(null);
  const [generated, setGenerated] = useState<GeneratedBlockResult | null>(null);
  const [designPrompt, setDesignPrompt] = useState<string>("");

  const [generatingHtml, setGeneratingHtml] = useState(false);
  const [generatingPrompt, setGeneratingPrompt] = useState(false);
  const [htmlError, setHtmlError] = useState<string | null>(null);
  const [promptError, setPromptError] = useState<string | null>(null);

  const [viewport, setViewport] = useState<PreviewViewport>("desktop");
  const [view, setView] = useState<ResultView>("preview");

  const [blockName, setBlockName] = useState("");
  const [category, setCategory] = useState<CmsCategory>("features");
  const [exportingCms, setExportingCms] = useState(false);
  const [cmsStatus, setCmsStatus] = useState<CmsImportResponse | null>(null);

  useEffect(() => {
    let mounted = true;
    getLastCapturedBlock()
      .then((saved) => {
        if (mounted && saved) {
          setCaptured(saved);
          setBlockName((prev) => prev || defaultNameForBlock(saved));
        }
      })
      .catch(() => undefined);

    const handleStorage = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName === "local" && changes.lastCapturedBlock) {
        const nextBlock = (changes.lastCapturedBlock.newValue ?? null) as CapturedBlockData | null;
        setInspectorActive(false);
        setCaptured(nextBlock);
        setGenerated(null);
        setDesignPrompt("");
        setHtmlError(null);
        setPromptError(null);
        setCmsStatus(null);
        if (nextBlock) {
          setBlockName(defaultNameForBlock(nextBlock));
          onNotify(
            `Блок захвачен: ${nextBlock.tagName} · ${nextBlock.width}×${nextBlock.height}px (${nextBlock.frames.length} кадр.)`,
            "success",
          );
        }
      }
    };

    const handleRuntime = (msg: { type?: string }) => {
      if (msg?.type === "INSPECTOR_STOPPED") {
        setInspectorActive(false);
      }
    };

    if (typeof chrome !== "undefined") {
      chrome.storage?.onChanged?.addListener(handleStorage);
      chrome.runtime?.onMessage?.addListener(handleRuntime);
    }

    return () => {
      mounted = false;
      if (typeof chrome !== "undefined") {
        chrome.storage?.onChanged?.removeListener(handleStorage);
        chrome.runtime?.onMessage?.removeListener(handleRuntime);
      }
    };
  }, [onNotify]);

  const handleToggleInspector = async () => {
    if (restricted) {
      onNotify("Инспектор недоступен на защищённой странице.", "warning");
      return;
    }
    if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) {
      onNotify("Инспектор работает внутри Google Chrome.", "warning");
      return;
    }

    const next = !inspectorActive;
    try {
      const response = (await chrome.runtime.sendMessage({
        type: next ? "START_INSPECTOR" : "STOP_INSPECTOR",
        ...(next ? { captureMotion } : {}),
      })) as { ok: boolean; error?: string };

      if (!response?.ok && next) {
        onNotify(
          response?.error ?? "Обновите страницу (F5), чтобы подключить инспектор.",
          "warning",
        );
        return;
      }
      setInspectorActive(next);
      onNotify(
        next
          ? "Инспектор включён: наведите курсор, ↑/↓ или Alt+колесо — уровень, клик — захват."
          : "Инспектор выключен.",
        "info",
      );
    } catch {
      onNotify("Не удалось включить инспектор. Обновите страницу (F5).", "warning");
    }
  };

  const handleClearBlock = () => {
    setCaptured(null);
    setGenerated(null);
    setDesignPrompt("");
    setHtmlError(null);
    setPromptError(null);
    setCmsStatus(null);
    setBlockName("");
    saveLastCapturedBlock(null).catch(() => undefined);
  };

  const handleGenerateHtml = async () => {
    if (!captured) return;
    setGeneratingHtml(true);
    setHtmlError(null);

    try {
      const response = (await chrome.runtime.sendMessage({
        type: "GENERATE_CLIPPER_BLOCK",
        captured,
      })) as {
        ok: boolean;
        result?: GeneratedBlockResult;
        error?: string;
        code?: string;
      };

      if (!response?.ok || !response.result) {
        throw new Error(
          response?.error ?? "Gemini Vision не смог воссоздать блок.",
        );
      }

      setGenerated(response.result);
      setView("preview");
      onNotify(`Блок воссоздан (${response.result.model}).`, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Ошибка Vision-генерации.";
      setHtmlError(msg);
      onNotify(msg, "warning");
    } finally {
      setGeneratingHtml(false);
    }
  };

  const handleGeneratePrompt = async () => {
    if (!captured) return;
    setGeneratingPrompt(true);
    setPromptError(null);

    try {
      const response = (await chrome.runtime.sendMessage({
        type: "GENERATE_CLIPPER_PROMPT",
        captured,
      })) as {
        ok: boolean;
        designPrompt?: string;
        model?: string;
        error?: string;
      };

      if (!response?.ok || !response.designPrompt) {
        throw new Error(
          response?.error ?? "Не удалось сгенерировать дизайн-промпт.",
        );
      }

      setDesignPrompt(response.designPrompt);
      setView("prompt");
      onNotify("Дизайн-промпт готов.", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Ошибка генерации промпта.";
      setPromptError(msg);
      onNotify(msg, "warning");
    } finally {
      setGeneratingPrompt(false);
    }
  };

  const handleCopy = async () => {
    const payload = view === "prompt" ? designPrompt : generated?.html ?? "";
    if (!payload) return;
    try {
      await navigator.clipboard.writeText(payload);
      onNotify(
        view === "prompt"
          ? "Дизайн-промпт скопирован."
          : "Код HTML + CSS + inline JS скопирован.",
        "success",
      );
    } catch {
      onNotify("Не удалось получить доступ к буферу обмена.", "warning");
    }
  };

  const handleDownloadZip = async () => {
    if (!captured || !generated?.html) return;
    try {
      const blob = await exportBlockAsZip({
        name: blockName.trim() || defaultNameForBlock(captured),
        category,
        sourceUrl: captured.sourceUrl,
        html: generated.html,
        designPrompt: designPrompt || undefined,
        fields: generated.fields,
      });
      const slug = (blockName.trim() || captured.tagName)
        .toLowerCase()
        .replace(/[^a-z0-9а-яё]+/gi, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40) || "block";
      downloadBlob(`${slug}.zip`, blob);
      onNotify("ZIP-архив блока скачан.", "success");
    } catch {
      onNotify("Ошибка создания ZIP-архива.", "warning");
    }
  };

  const handleExportCms = async () => {
    if (!captured || !generated?.html) {
      onNotify("Сначала воссоздайте блок (HTML + CSS).", "warning");
      return;
    }

    const name = blockName.trim() || defaultNameForBlock(captured);
    setExportingCms(true);
    setCmsStatus(null);

    try {
      const response = (await chrome.runtime.sendMessage({
        type: "EXPORT_BLOCK_TO_CMS",
        payload: {
          name,
          category,
          sourceUrl: captured.sourceUrl,
          previewImage: captured.previewThumbnail,
          html: generated.html,
          designPrompt: designPrompt || undefined,
          fields: generated.fields,
        },
        fallbackImageUrls: captured.images.map((img) => img.url),
      })) as CmsImportResponse;

      setCmsStatus(response);
      if (response.ok) {
        onNotify(
          `Отправлено в CMS (HTTP ${response.status}${response.blockId ? ` · ${response.blockId}` : ""}).`,
          "success",
        );
      } else {
        onNotify(response.error ?? "Ошибка отправки в CMS.", "warning");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Ошибка связи с CMS.";
      setCmsStatus({ ok: false, status: 0, error: msg });
      onNotify(msg, "warning");
    } finally {
      setExportingCms(false);
    }
  };

  const fieldCount = generated ? Object.keys(generated.fields.ru).length : 0;

  return (
    <div className="flex flex-col gap-3 pb-4">
      <Card>
        <div className="p-3 flex flex-col gap-2.5">
          <Button
            variant={inspectorActive ? "danger" : "primary"}
            className="w-full"
            disabled={restricted}
            icon={<Crosshair className="h-4 w-4" />}
            onClick={() => {
              handleToggleInspector().catch(() => undefined);
            }}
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
          <p className="m-0 text-[10.5px] text-[var(--text-muted)]">
            Управление: ArrowUp/ArrowDown или Alt+колесо — уровень · Esc — отмена.
          </p>
        </div>
      </Card>

      {captured ? (
        <Card>
          <CardHeader
            title="Захваченный блок"
            subtitle={captured.sourceUrl}
            action={
              <div className="flex items-center gap-1">
                <Badge variant="neutral" className="font-mono tabular-nums">
                  {captured.tagName} · {captured.width}×{captured.height}px
                </Badge>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleClearBlock}
                  icon={<Trash2 className="h-3.5 w-3.5" />}
                  title="Очистить захваченный блок"
                />
              </div>
            }
          />
          <div className="p-3 flex flex-col gap-2.5">
            {captured.frames.length > 0 ? (
              <div
                className={cn(
                  "grid gap-1.5",
                  captured.frames.length >= 3 ? "grid-cols-3" : "grid-cols-1",
                )}
              >
                {captured.frames.map((frame, i) => (
                  <div
                    key={i}
                    className="relative overflow-hidden rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)]"
                  >
                    <img
                      src={frame}
                      alt={`Кадр ${i + 1}`}
                      className="w-full h-20 object-cover block"
                    />
                    {captured.frames.length > 1 ? (
                      <span className="absolute bottom-1 right-1 rounded bg-slate-950/75 px-1.5 py-0.5 text-[9.5px] font-medium text-white tabular-nums">
                        {i + 1}/{captured.frames.length}
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="accent">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full border border-white/40"
                  style={{ backgroundColor: captured.styles.effectiveBackground }}
                />
                {captured.styles.theme === "dark" ? "Тёмная" : "Светлая"} ·{" "}
                <span className="font-mono">{captured.styles.effectiveBackground}</span>
              </Badge>
              <Badge variant="neutral" className="tabular-nums">
                {captured.frames.length} кадр.
              </Badge>
              <Badge variant="neutral" className="tabular-nums">
                {captured.images.length} фото
              </Badge>
              <Badge variant="neutral" className="tabular-nums">
                <Layers className="h-3 w-3" />
                {captured.animations.webAnimations.length} anim ·{" "}
                {captured.animations.transitions.length} trans ·{" "}
                {captured.animations.keyframes.length} @kf ·{" "}
                {captured.animations.hoverRules.length} :hover
              </Badge>
            </div>

            {captured.styles.palette.length > 0 ? (
              <div className="flex items-center gap-1">
                {captured.styles.palette.map((hex) => (
                  <div
                    key={hex}
                    title={hex}
                    className="h-4 flex-1 rounded border border-[var(--border-default)]"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-1.5 pt-0.5">
              <Button
                variant="primary"
                loading={generatingHtml}
                disabled={generatingPrompt}
                icon={<Wand2 className="h-3.5 w-3.5" />}
                onClick={() => {
                  handleGenerateHtml().catch(() => undefined);
                }}
              >
                Воссоздать блок (HTML + CSS)
              </Button>
              <Button
                variant="secondary"
                loading={generatingPrompt}
                disabled={generatingHtml}
                icon={<Sparkles className="h-3.5 w-3.5" />}
                onClick={() => {
                  handleGeneratePrompt().catch(() => undefined);
                }}
              >
                Дизайн-промпт под блок
              </Button>
            </div>

            {htmlError ? (
              <div className="rounded-lg border border-red-200/80 dark:border-red-500/30 bg-[var(--danger-soft)] p-2.5 flex flex-col gap-2 text-[11.5px] text-[var(--danger)]">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{htmlError}</span>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  className="self-start"
                  onClick={() => {
                    handleGenerateHtml().catch(() => undefined);
                  }}
                >
                  Повторить
                </Button>
              </div>
            ) : null}

            {promptError ? (
              <div className="rounded-lg border border-red-200/80 dark:border-red-500/30 bg-[var(--danger-soft)] p-2.5 flex flex-col gap-2 text-[11.5px] text-[var(--danger)]">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{promptError}</span>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  className="self-start"
                  onClick={() => {
                    handleGeneratePrompt().catch(() => undefined);
                  }}
                >
                  Повторить
                </Button>
              </div>
            ) : null}
          </div>
        </Card>
      ) : (
        <Card>
          <div className="p-4 text-center flex flex-col items-center gap-2">
            <Crosshair className="h-6 w-6 text-[var(--accent)]" />
            <div className="text-[12.5px] font-semibold text-[var(--text-primary)]">
              Выберите секцию на сайте
            </div>
            <p className="text-[11.5px] text-[var(--text-muted)] m-0 max-w-[260px]">
              Инспектор снимет скриншоты (1 или 3 кадра), effectiveBackground, шрифты,
              реальные изображения, CSS/WAAPI-анимации и :hover-эффекты.
            </p>
          </div>
        </Card>
      )}

      {generated || designPrompt ? (
        <Card>
          <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border-default)]">
            <div className="inline-flex rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-0.5">
              {(
                [
                  { id: "preview", label: "Превью", icon: Eye, enabled: Boolean(generated?.html) },
                  { id: "code", label: "Код", icon: Code2, enabled: Boolean(generated?.html) },
                  { id: "prompt", label: "Промпт", icon: FileText, enabled: Boolean(designPrompt) },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    disabled={!tab.enabled}
                    onClick={() => setView(tab.id)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed",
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
                onClick={() => {
                  handleCopy().catch(() => undefined);
                }}
                icon={<Copy className="h-3.5 w-3.5" />}
                title="Копировать"
              />
              {generated?.html ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    handleDownloadZip().catch(() => undefined);
                  }}
                  icon={<Archive className="h-3.5 w-3.5" />}
                  title="Скачать ZIP"
                />
              ) : null}
            </div>
          </div>

          <div className="p-3 flex flex-col gap-2">
            {view === "preview" && generated?.html ? (
              <PreviewFrame
                html={generated.html}
                viewport={viewport}
                onViewportChange={setViewport}
              />
            ) : view === "code" && generated?.html ? (
              <pre className="m-0 max-h-[320px] overflow-auto rounded-lg border border-[var(--border-default)] bg-[var(--bg-app)] p-2.5 text-[11px] leading-relaxed text-[var(--text-primary)] font-mono">
                {generated.html}
              </pre>
            ) : (
              <pre className="m-0 max-h-[320px] overflow-auto whitespace-pre-wrap rounded-lg border border-[var(--border-default)] bg-[var(--bg-app)] p-2.5 text-[11.5px] leading-relaxed text-[var(--text-secondary)] font-sans">
                {designPrompt || "Нажмите «Дизайн-промпт под блок», чтобы сформировать промпт."}
              </pre>
            )}

            {fieldCount > 0 ? (
              <div className="text-[11px] text-[var(--text-muted)]">
                Полей <code className="font-mono">data-field</code>: {fieldCount} (словари RU / UZ)
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}

      {captured && generated?.html ? (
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
              onChange={(e) => setCategory(e.target.value as CmsCategory)}
              options={CMS_CATEGORIES}
            />
            <Button
              variant="primary"
              loading={exportingCms}
              icon={<Send className="h-3.5 w-3.5" />}
              onClick={() => {
                handleExportCms().catch(() => undefined);
              }}
            >
              Отправить в CMS
            </Button>

            {cmsStatus ? (
              <div
                className={cn(
                  "flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[11.5px]",
                  cmsStatus.ok
                    ? "border-emerald-200/80 dark:border-emerald-500/30 bg-[var(--success-soft)] text-[var(--success)]"
                    : "border-red-200/80 dark:border-red-500/30 bg-[var(--danger-soft)] text-[var(--danger)]",
                )}
              >
                {cmsStatus.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                )}
                <span>
                  {cmsStatus.ok
                    ? `Блок сохранён в CMS (HTTP ${cmsStatus.status}${cmsStatus.blockId ? ` · ID: ${cmsStatus.blockId}` : ""}).`
                    : cmsStatus.error}
                </span>
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
