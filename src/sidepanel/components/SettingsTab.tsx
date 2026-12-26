import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Save,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  isDomainMenuEnabled,
  setDomainMenuEnabled,
} from "../../shared/storage";
import type {
  GeminiModel,
  ProviderId,
  ProviderKeyTestResult,
  ProviderMode,
  TranslateLang,
} from "../../shared/types/ai";
import type { ExtensionSettings } from "../../shared/types/storage";
import { isValidHttpUrl } from "../../shared/utils/url";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Card, CardHeader } from "./ui/Card";
import { Input } from "./ui/Input";
import { Select } from "./ui/Select";
import { Switch } from "./ui/Switch";

interface SettingsTabProps {
  settings: ExtensionSettings;
  currentDomain: string;
  restricted: boolean;
  onSaveSettings: (patch: Partial<ExtensionSettings>) => Promise<ExtensionSettings>;
  onNotify: (text: string, tone?: "info" | "success" | "warning") => void;
}

export function SettingsTab({
  settings,
  currentDomain,
  restricted,
  onSaveSettings,
  onNotify,
}: SettingsTabProps) {
  const [geminiKey, setGeminiKey] = useState(settings.geminiApiKey);
  const [geminiModel, setGeminiModel] = useState<GeminiModel>(settings.geminiModel);
  const [groqKey, setGroqKey] = useState(settings.groqApiKey);
  const [cmsUrl, setCmsUrl] = useState(settings.cmsUrl);
  const [cmsToken, setCmsToken] = useState(settings.cmsToken);

  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showGroqKey, setShowGroqKey] = useState(false);
  const [showGeminiForVision, setShowGeminiForVision] = useState(false);
  const [saving, setSaving] = useState(false);

  const [testingGemini, setTestingGemini] = useState(false);
  const [testingGroq, setTestingGroq] = useState(false);
  const [geminiTest, setGeminiTest] = useState<ProviderKeyTestResult | null>(null);
  const [groqTest, setGroqTest] = useState<ProviderKeyTestResult | null>(null);

  useEffect(() => {
    setGeminiKey(settings.geminiApiKey);
    setGeminiModel(settings.geminiModel);
    setGroqKey(settings.groqApiKey);
    setCmsUrl(settings.cmsUrl);
    setCmsToken(settings.cmsToken);
  }, [
    settings.geminiApiKey,
    settings.geminiModel,
    settings.groqApiKey,
    settings.cmsUrl,
    settings.cmsToken,
  ]);

  const cmsUrlInvalid = cmsUrl.trim().length > 0 && !isValidHttpUrl(cmsUrl);
  const domainEnabled = isDomainMenuEnabled(settings, currentDomain);

  const handleSave = async () => {
    if (cmsUrlInvalid) {
      onNotify("Укажите корректный URL CMS (начинается с http:// или https://).", "warning");
      return;
    }

    setSaving(true);
    try {
      await onSaveSettings({
        geminiApiKey: geminiKey.trim(),
        geminiModel,
        groqApiKey: groqKey.trim(),
        cmsUrl: cmsUrl.trim() || "http://localhost:3000",
        cmsToken: cmsToken.trim(),
      });
      onNotify("Настройки сохранены в chrome.storage.local.", "success");
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Ошибка сохранения настроек.",
        "warning",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTestKey = async (provider: ProviderId) => {
    const key = provider === "gemini" ? geminiKey.trim() : groqKey.trim();
    if (!key) {
      onNotify(
        `Сначала введите API-ключ ${provider === "gemini" ? "Gemini" : "Groq"}.`,
        "warning",
      );
      return;
    }

    if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) {
      onNotify("Проверка ключей выполняется через Background Service Worker в Chrome.", "info");
      return;
    }

    if (provider === "gemini") {
      setTestingGemini(true);
      setGeminiTest(null);
    } else {
      setTestingGroq(true);
      setGroqTest(null);
    }

    try {
      const result = (await chrome.runtime.sendMessage({
        type: "TEST_PROVIDER_KEY",
        provider,
        apiKey: key,
        geminiModel,
      })) as ProviderKeyTestResult;

      if (provider === "gemini") {
        setGeminiTest(result);
      } else {
        setGroqTest(result);
      }

      if (result.ok) {
        onNotify(
          `Ключ ${provider === "gemini" ? "Gemini" : "Groq"} работает (${result.latencyMs} мс).`,
          "success",
        );
      } else {
        onNotify(result.error ?? "Ошибка проверки ключа.", "warning");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Ошибка связи с Service Worker.";
      const failed: ProviderKeyTestResult = {
        ok: false,
        provider,
        model: provider === "gemini" ? geminiModel : "openai/gpt-oss-120b",
        latencyMs: 0,
        error: message,
      };
      if (provider === "gemini") setGeminiTest(failed);
      else setGroqTest(failed);
      onNotify(message, "warning");
    } finally {
      if (provider === "gemini") setTestingGemini(false);
      else setTestingGroq(false);
    }
  };

  const handleToggleGlobalMenu = async (checked: boolean) => {
    await onSaveSettings({ selectionMenuEnabled: checked });
    onNotify(
      checked
        ? "Мини-меню выделения включено глобально."
        : "Мини-меню выделения отключено на всех сайтах.",
      "info",
    );
  };

  const handleToggleCurrentDomain = async (checked: boolean) => {
    const updated = await setDomainMenuEnabled(currentDomain, checked);
    await onSaveSettings({ disabledDomains: updated.disabledDomains });
    onNotify(
      checked
        ? `Мини-меню включено для ${currentDomain}.`
        : `Мини-меню отключено для ${currentDomain}.`,
      "info",
    );
  };

  const handleRemoveDisabledDomain = async (domain: string) => {
    const next = settings.disabledDomains.filter((d) => d !== domain);
    await onSaveSettings({ disabledDomains: next });
    onNotify(`Домен ${domain} удалён из исключений.`, "info");
  };

  const renderTestStatus = (result: ProviderKeyTestResult | null) => {
    if (!result) return null;
    if (result.ok) {
      return (
        <div className="flex items-center gap-1.5 text-[11px] text-[var(--success)]">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span className="tabular-nums">
            Подключено ({result.model} · {result.latencyMs} мс)
          </span>
        </div>
      );
    }
    return (
      <div className="flex items-start gap-1.5 text-[11px] text-[var(--danger)]">
        <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
        <span>{result.error}</span>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-3 pb-4">
      <Card>
        <CardHeader
          title="LLM-провайдеры"
          subtitle="Fallback работает только для текстовых задач"
          action={<KeyRound className="h-4 w-4 text-[var(--accent)]" />}
        />
        <div className="p-3 flex flex-col gap-3">
          <Select
            label="Режим работы"
            value={settings.providerMode}
            onChange={(e) => {
              const mode = e.target.value as ProviderMode;
              if (mode === "groq") {
                setShowGeminiForVision(false);
              }
              onSaveSettings({ providerMode: mode }).catch(() => undefined);
            }}
            options={[
              { value: "auto", label: "Авто (Gemini + Groq fallback)" },
              { value: "gemini", label: "Только Gemini" },
              { value: "groq", label: "Только Groq (текст)" },
            ]}
          />

          {settings.providerMode === "auto" ||
          settings.providerMode === "gemini" ||
          showGeminiForVision ? (
            <div className="border-t border-[var(--border-default)] pt-3 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                  Google Gemini
                </span>
                <div className="flex items-center gap-1.5">
                  <Badge variant={settings.geminiApiKey ? "success" : "neutral"}>
                    {settings.geminiApiKey ? "Ключ задан" : "Vision + Текст"}
                  </Badge>
                  {settings.providerMode === "groq" ? (
                    <button
                      type="button"
                      onClick={() => setShowGeminiForVision(false)}
                      className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      Скрыть
                    </button>
                  ) : null}
                </div>
              </div>
              <Input
                type={showGeminiKey ? "text" : "password"}
                value={geminiKey}
                onChange={(e) => {
                  setGeminiKey(e.target.value);
                  setGeminiTest(null);
                }}
                placeholder="AIza..."
                autoComplete="off"
                rightSlot={
                  <button
                    type="button"
                    onClick={() => setShowGeminiKey((v) => !v)}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    aria-label="Показать или скрыть ключ Gemini"
                  >
                    {showGeminiKey ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                }
              />
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <Select
                    label="Модель Gemini"
                    value={geminiModel}
                    onChange={(e) => {
                      const nextModel = e.target.value as GeminiModel;
                      setGeminiModel(nextModel);
                      setGeminiTest(null);
                    }}
                    options={[
                      {
                        value: "gemini-3.5-flash-lite",
                        label: "Gemini 3.5 Flash Lite (gemini-3.5-flash-lite)",
                      },
                      {
                        value: "gemini-4-hydrogen",
                        label: "Gemini 4 Hydrogen (gemini-4-hydrogen)",
                      },
                      {
                        value: "gemini-3.1-flash-lite",
                        label: "Gemini 3.1 Flash Lite (gemini-3.1-flash-lite)",
                      },
                    ]}
                  />
                </div>
                <Button
                  variant="secondary"
                  loading={testingGemini}
                  icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                  onClick={() => handleTestKey("gemini")}
                >
                  Проверить
                </Button>
              </div>
              {renderTestStatus(geminiTest)}
            </div>
          ) : null}

          {settings.providerMode === "auto" ||
          settings.providerMode === "groq" ? (
            <div className="border-t border-[var(--border-default)] pt-3 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                  Groq Cloud
                </span>
                <Badge variant={settings.groqApiKey ? "success" : "neutral"}>
                  {settings.groqApiKey ? "Ключ задан" : "openai/gpt-oss-120b"}
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <Input
                    type={showGroqKey ? "text" : "password"}
                    value={groqKey}
                    onChange={(e) => {
                      setGroqKey(e.target.value);
                      setGroqTest(null);
                    }}
                    placeholder="gsk_..."
                    autoComplete="off"
                    rightSlot={
                      <button
                        type="button"
                        onClick={() => setShowGroqKey((v) => !v)}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        aria-label="Показать или скрыть ключ Groq"
                      >
                        {showGroqKey ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    }
                  />
                </div>
                <Button
                  variant="secondary"
                  loading={testingGroq}
                  icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                  onClick={() => handleTestKey("groq")}
                >
                  Проверить
                </Button>
              </div>
              {renderTestStatus(groqTest)}
            </div>
          ) : null}

          {settings.providerMode === "groq" && !showGeminiForVision ? (
            <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)]/70 px-2.5 py-2 text-[11px] text-[var(--text-muted)] flex flex-col gap-1">
              <span>
                Для текстовых задач используется только Groq (openai/gpt-oss-120b).
                Если понадобится Vision-захват блоков (вкладка «Захват»), можно
                отдельно добавить ключ Gemini.
              </span>
              <button
                type="button"
                onClick={() => setShowGeminiForVision(true)}
                className="self-start text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                Показать настройки Gemini для Vision
              </button>
            </div>
          ) : null}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Мини-меню выделения текста"
          subtitle="Плавающая панель Shadow DOM"
        />
        <div className="p-3 flex flex-col gap-3">
          <Switch
            checked={settings.selectionMenuEnabled}
            onChange={(checked) => {
              handleToggleGlobalMenu(checked).catch(() => undefined);
            }}
            label="Включить на всех сайтах"
            description="Показывать панель при выделении текста"
          />
          <Switch
            checked={domainEnabled && !restricted}
            disabled={restricted || !settings.selectionMenuEnabled}
            onChange={(checked) => {
              handleToggleCurrentDomain(checked).catch(() => undefined);
            }}
            label={`Для домена ${currentDomain}`}
            description="Отдельное исключение для текущей вкладки"
          />
          {settings.disabledDomains.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                Отключено на доменах:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {settings.disabledDomains.map((domain) => (
                  <span
                    key={domain}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]"
                  >
                    <span className="font-mono">{domain}</span>
                    <button
                      type="button"
                      onClick={() => {
                        handleRemoveDisabledDomain(domain).catch(() => undefined);
                      }}
                      className="text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                      aria-label={`Удалить ${domain} из исключений`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          <Select
            label="Язык перевода по умолчанию"
            value={settings.defaultTranslateLang}
            onChange={(e) => {
              const lang = e.target.value as TranslateLang;
              onSaveSettings({ defaultTranslateLang: lang }).catch(() => undefined);
            }}
            options={[
              { value: "RU", label: "Русский (RU)" },
              { value: "UZ", label: "O'zbekcha (UZ)" },
              { value: "EN", label: "English (EN)" },
            ]}
          />
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Подключение к CMS"
          subtitle="Для экспорта блоков из вкладки «Захват»"
        />
        <div className="p-3 flex flex-col gap-2.5">
          <Input
            label="URL моей CMS"
            value={cmsUrl}
            onChange={(e) => setCmsUrl(e.target.value)}
            placeholder="http://localhost:3000"
            error={
              cmsUrlInvalid ? "URL должен начинаться с http:// или https://" : undefined
            }
            hint="Поддерживаются локальный URL (sitecraft-cms) и домен Vercel"
          />
          <Input
            label="Bearer-токен (необязательно)"
            type="password"
            value={cmsToken}
            onChange={(e) => setCmsToken(e.target.value)}
            placeholder="Оставьте пустым, если CMS без токена"
            autoComplete="off"
          />
        </div>
      </Card>

      <Button
        variant="primary"
        className="w-full"
        loading={saving}
        disabled={cmsUrlInvalid}
        icon={<Save className="h-4 w-4" />}
        onClick={handleSave}
      >
        Сохранить настройки
      </Button>

      <div className="flex items-start gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)]/70 px-3 py-2 text-[11px] text-[var(--text-muted)]">
        <ShieldCheck className="h-4 w-4 text-[var(--accent)] shrink-0 mt-0.5" />
        <span>
          Все ключи, токены и история чатов хранятся исключительно локально в{" "}
          <code className="font-mono text-[10.5px]">chrome.storage.local</code>.
        </span>
      </div>
    </div>
  );
}
