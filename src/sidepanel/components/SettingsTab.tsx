import { useState } from "react";
import { CheckCircle2, Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Card, CardHeader } from "./ui/Card";
import { Input } from "./ui/Input";
import { Select } from "./ui/Select";
import { Switch } from "./ui/Switch";

export type ProviderMode = "auto" | "gemini" | "groq";

interface SettingsTabProps {
  currentDomain: string;
  restricted: boolean;
  providerMode: ProviderMode;
  onProviderModeChange: (mode: ProviderMode) => void;
  cmsUrl: string;
  onCmsUrlChange: (url: string) => void;
  onNotify: (text: string, tone?: "info" | "success" | "warning") => void;
}

export function SettingsTab({
  currentDomain,
  restricted,
  providerMode,
  onProviderModeChange,
  cmsUrl,
  onCmsUrlChange,
  onNotify,
}: SettingsTabProps) {
  const [geminiKey, setGeminiKey] = useState("");
  const [geminiModel, setGeminiModel] = useState("gemini-2.5-flash");
  const [groqKey, setGroqKey] = useState("");
  const [cmsToken, setCmsToken] = useState("");
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showGroqKey, setShowGroqKey] = useState(false);
  const [menuGlobal, setMenuGlobal] = useState(true);
  const [menuDomain, setMenuDomain] = useState(true);
  const [translateLang, setTranslateLang] = useState("RU");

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
            value={providerMode}
            onChange={(e) => onProviderModeChange(e.target.value as ProviderMode)}
            options={[
              { value: "auto", label: "Авто (Gemini + Groq fallback)" },
              { value: "gemini", label: "Только Gemini" },
              { value: "groq", label: "Только Groq (текст)" },
            ]}
          />

          <div className="border-t border-[var(--border-default)] pt-3 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                Google Gemini
              </span>
              <Badge variant="neutral">Vision + Текст</Badge>
            </div>
            <Input
              type={showGeminiKey ? "text" : "password"}
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder="AIza..."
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
                  onChange={(e) => setGeminiModel(e.target.value)}
                  options={[
                    { value: "gemini-2.5-flash", label: "gemini-2.5-flash" },
                    { value: "gemini-3.1-flash-lite", label: "gemini-3.1-flash-lite" },
                  ]}
                />
              </div>
              <Button
                variant="secondary"
                icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                onClick={() =>
                  onNotify("Проверка ключа Gemini подключится на Шаге 2.", "info")
                }
              >
                Проверить
              </Button>
            </div>
          </div>

          <div className="border-t border-[var(--border-default)] pt-3 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                Groq Cloud
              </span>
              <Badge variant="neutral">openai/gpt-oss-120b</Badge>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <Input
                  type={showGroqKey ? "text" : "password"}
                  value={groqKey}
                  onChange={(e) => setGroqKey(e.target.value)}
                  placeholder="gsk_..."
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
                icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                onClick={() =>
                  onNotify("Проверка ключа Groq подключится на Шаге 2.", "info")
                }
              >
                Проверить
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Мини-меню выделения текста"
          subtitle="Плавающая панель Shadow DOM"
        />
        <div className="p-3 flex flex-col gap-3">
          <Switch
            checked={menuGlobal}
            onChange={setMenuGlobal}
            label="Включить на всех сайтах"
            description="Показывать панель при выделении текста"
          />
          <Switch
            checked={menuDomain && !restricted}
            disabled={restricted || !menuGlobal}
            onChange={setMenuDomain}
            label={`Для домена ${currentDomain}`}
            description="Отдельное исключение для текущей вкладки"
          />
          <Select
            label="Язык перевода по умолчанию"
            value={translateLang}
            onChange={(e) => setTranslateLang(e.target.value)}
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
            onChange={(e) => onCmsUrlChange(e.target.value)}
            placeholder="http://localhost:3000"
            hint="Поддерживаются локальный URL и домен Vercel"
          />
          <Input
            label="Bearer-токен (необязательно)"
            type="password"
            value={cmsToken}
            onChange={(e) => setCmsToken(e.target.value)}
            placeholder="Оставьте пустым, если CMS без токена"
          />
        </div>
      </Card>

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
