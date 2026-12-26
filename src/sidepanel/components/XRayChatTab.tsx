import { useState } from "react";
import {
  AlertTriangle,
  Quote,
  ScanText,
  Send,
  Square,
  Trash2,
} from "lucide-react";
import {
  DEMO_CHAT_MESSAGES,
  DEMO_XRAY,
  type DemoChatMessage,
  type RiskLevel,
} from "../mocks/demo-data";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Card, CardHeader } from "./ui/Card";

interface XRayChatTabProps {
  restricted: boolean;
  onNotify: (text: string, tone?: "info" | "success" | "warning") => void;
}

const riskLabel: Record<RiskLevel, string> = {
  high: "Высокий",
  medium: "Средний",
  low: "Низкий",
};

export function XRayChatTab({ restricted, onNotify }: XRayChatTabProps) {
  const [analyzing, setAnalyzing] = useState(false);
  const [messages, setMessages] = useState<DemoChatMessage[]>(DEMO_CHAT_MESSAGES);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState(false);

  const handleAnalyze = () => {
    setAnalyzing(true);
    setTimeout(() => {
      setAnalyzing(false);
      onNotify("Демо-рентген обновлён. Реальный LLM-анализ подключится на Шаге 4.", "info");
    }, 550);
  };

  const handleQuoteClick = (quote: string) => {
    if (restricted) {
      onNotify("Подсветка недоступна на защищённой странице.", "warning");
      return;
    }
    onNotify(`Переход к цитате: «${quote.slice(0, 42)}…» (демо Шага 1)`, "success");
  };

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed || streaming) return;

    const userMsg: DemoChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setDraft("");
    setStreaming(true);

    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content:
            "Демо-ответ UI-каркаса: на Шаге 4 здесь будет потоковый вывод ответа через chrome.runtime.Port строго по тексту открытой страницы с кликабельными цитатами.",
          quotes: [DEMO_XRAY.facts[0].quote],
          provider: "UI-демо",
        },
      ]);
      setStreaming(false);
    }, 650);
  };

  return (
    <div className="flex flex-col gap-3 pb-4">
      <div className="flex items-center gap-2">
        <Button
          variant="primary"
          className="flex-1"
          loading={analyzing}
          disabled={restricted}
          icon={<ScanText className="h-4 w-4" />}
          onClick={handleAnalyze}
        >
          Выжимка за 30 секунд
        </Button>
        <Badge variant="neutral">Демо</Badge>
      </div>

      <Card>
        <CardHeader
          title="Главная суть"
          subtitle={DEMO_XRAY.title}
          action={<Badge variant="accent">5 фактов</Badge>}
        />
        <div className="p-3 flex flex-col gap-3">
          <p className="text-[12.5px] text-[var(--text-secondary)] leading-relaxed m-0">
            {DEMO_XRAY.summary}
          </p>

          <div className="grid grid-cols-1 gap-1.5">
            {DEMO_XRAY.facts.map((fact) => (
              <button
                key={fact.label}
                type="button"
                onClick={() => handleQuoteClick(fact.quote)}
                className="group flex items-center justify-between gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-app)] px-2.5 py-1.5 text-left hover:border-[var(--accent)] transition-colors cursor-pointer"
                title="Нажмите, чтобы подсветить цитату на странице"
              >
                <span className="text-[11.5px] text-[var(--text-muted)] truncate">
                  {fact.label}
                </span>
                <span className="text-[12px] font-semibold text-[var(--text-primary)] tabular-nums shrink-0 group-hover:text-[var(--accent)]">
                  {fact.value}
                </span>
              </button>
            ))}
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="На что обратить внимание"
          subtitle="Возможные риски и скрытые условия"
          action={<AlertTriangle className="h-4 w-4 text-[var(--warning)]" />}
        />
        <div className="p-3 flex flex-col gap-2">
          {DEMO_XRAY.risks.map((risk) => (
            <div
              key={risk.id}
              className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-app)] p-2.5 flex flex-col gap-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[12px] font-semibold text-[var(--text-primary)] leading-snug">
                  {risk.title}
                </span>
                <Badge variant={risk.level}>{riskLabel[risk.level]}</Badge>
              </div>
              <p className="text-[11.5px] text-[var(--text-secondary)] m-0 leading-snug">
                {risk.explanation}
              </p>
              <button
                type="button"
                onClick={() => handleQuoteClick(risk.quote)}
                className="inline-flex items-start gap-1.5 text-left text-[11px] text-[var(--accent)] hover:underline cursor-pointer mt-0.5"
              >
                <Quote className="h-3 w-3 shrink-0 mt-0.5" />
                <span className="line-clamp-2">{risk.quote}</span>
              </button>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Контекстный чат по странице"
          subtitle="История сохраняется по URL"
          action={
            <Button
              variant="ghost"
              size="sm"
              aria-label="Очистить историю чата"
              onClick={() => setMessages([])}
              icon={<Trash2 className="h-3.5 w-3.5" />}
            />
          }
        />
        <div className="p-3 flex flex-col gap-2.5">
          {messages.length === 0 ? (
            <div className="text-center py-4 text-[12px] text-[var(--text-muted)]">
              Задайте вопрос по тексту открытой страницы.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={
                    msg.role === "user"
                      ? "self-end max-w-[90%] rounded-xl rounded-br-sm bg-[var(--accent)] text-white dark:text-slate-950 px-3 py-2 text-[12px] leading-snug"
                      : "self-start max-w-[95%] rounded-xl rounded-bl-sm border border-[var(--border-default)] bg-[var(--bg-app)] px-3 py-2 text-[12px] text-[var(--text-primary)] leading-relaxed"
                  }
                >
                  <div>{msg.content}</div>
                  {msg.quotes && msg.quotes.length > 0 ? (
                    <div className="mt-2 pt-2 border-t border-[var(--border-default)] flex flex-col gap-1">
                      {msg.quotes.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => handleQuoteClick(q)}
                          className="inline-flex items-start gap-1 text-left text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          <Quote className="h-3 w-3 shrink-0 mt-0.5" />
                          <span>{q}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                  {msg.provider ? (
                    <div className="mt-1.5 text-[10.5px] text-[var(--text-muted)]">
                      {msg.provider}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}

          <div className="flex items-end gap-1.5 pt-1">
            <textarea
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Спросить строго по этой странице…"
              className="flex-1 resize-none rounded-lg border border-[var(--border-default)] bg-[var(--bg-app)] px-2.5 py-1.5 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15"
            />
            {streaming ? (
              <Button
                variant="danger"
                size="md"
                onClick={() => setStreaming(false)}
                icon={<Square className="h-3.5 w-3.5" />}
                title="Остановить генерацию"
              >
                Стоп
              </Button>
            ) : (
              <Button
                variant="primary"
                size="md"
                disabled={!draft.trim()}
                onClick={handleSend}
                icon={<Send className="h-3.5 w-3.5" />}
                aria-label="Отправить сообщение"
              />
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
