import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Quote,
  RefreshCw,
  ScanText,
  Send,
  Square,
  Trash2,
} from "lucide-react";
import {
  getChatHistory,
  getXRayCache,
  saveChatHistory,
} from "../../shared/storage";
import type { StreamPortServerMessage } from "../../shared/types/messages";
import type { PendingSidePanelAction } from "../../shared/types/storage";
import type {
  ChatMessage,
  PageContentPayload,
  RiskLevel,
  XRayResult,
} from "../../shared/types/xray";
import {
  parseCitationsFromText,
  stripIncompleteCitationTag,
} from "../../shared/utils/citations";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Card, CardHeader } from "./ui/Card";

interface XRayChatTabProps {
  activeUrl: string;
  restricted: boolean;
  incomingAction?: PendingSidePanelAction | null;
  onConsumeIncomingAction?: () => void;
  onNotify: (text: string, tone?: "info" | "success" | "warning") => void;
}

const riskLabel: Record<RiskLevel, string> = {
  high: "Высокий",
  medium: "Средний",
  low: "Низкий",
};

const selectionActionLabel: Record<PendingSidePanelAction["action"], string> = {
  explain: "Объяснить проще",
  translate: "Перевод",
  catch: "Найти подвох",
  chat: "Фрагмент",
};

export function XRayChatTab({
  activeUrl,
  restricted,
  incomingAction = null,
  onConsumeIncomingAction,
  onNotify,
}: XRayChatTabProps) {
  const [xray, setXray] = useState<XRayResult | null>(null);
  const [xrayFromCache, setXrayFromCache] = useState(false);
  const [xrayError, setXrayError] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const pageContentRef = useRef<PageContentPayload | null>(null);
  const portRef = useRef<chrome.runtime.Port | null>(null);
  const activeRequestIdRef = useRef<string | null>(null);
  const activeAssistantIdRef = useRef<string | null>(null);
  const activeUrlRef = useRef(activeUrl);
  const messagesRef = useRef<ChatMessage[]>([]);
  const streamRawRef = useRef("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    activeUrlRef.current = activeUrl;
  }, [activeUrl]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const abortStream = useCallback(() => {
    const reqId = activeRequestIdRef.current;
    if (reqId && portRef.current) {
      try {
        portRef.current.postMessage({ type: "CHAT_STREAM_ABORT", requestId: reqId });
      } catch {
        // Ignore disconnected port
      }
    }
    setStreaming(false);
    activeRequestIdRef.current = null;
  }, []);

  // Load cached X-Ray and chat history when active tab URL changes
  useEffect(() => {
    let cancelled = false;
    pageContentRef.current = null;
    setXrayError(null);
    setChatError(null);
    abortStream();

    if (restricted || !activeUrl) {
      setXray(null);
      setMessages([]);
      setXrayFromCache(false);
      return;
    }

    Promise.all([getXRayCache(activeUrl), getChatHistory(activeUrl)])
      .then(([cachedXRay, history]) => {
        if (cancelled) return;
        setXray(cachedXRay);
        setXrayFromCache(Boolean(cachedXRay));
        setMessages(history);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [activeUrl, restricted, abortStream]);

  // Manage persistent chrome.runtime.Port for chat streaming
  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome.runtime?.connect) return;

    const connectPort = () => {
      const port = chrome.runtime.connect({ name: "chat-stream" });
      portRef.current = port;

      port.onMessage.addListener((msg: StreamPortServerMessage) => {
        if (msg.requestId !== activeRequestIdRef.current) return;
        const assistantId = activeAssistantIdRef.current;
        if (!assistantId) return;

        if (msg.type === "CHAT_STREAM_CHUNK") {
          streamRawRef.current += msg.chunk;
          const display = stripIncompleteCitationTag(streamRawRef.current);
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: display } : m)),
          );
          return;
        }

        if (msg.type === "CHAT_STREAM_DONE") {
          const { cleanText, quotes } = parseCitationsFromText(msg.fullText);
          const providerLabel = `${msg.provider === "gemini" ? "Gemini" : "Groq"} · ${msg.model}${msg.fallbackUsed ? " (fallback)" : ""}`;
          const next = messagesRef.current.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: cleanText,
                  quotes: quotes.length > 0 ? quotes : undefined,
                  provider: providerLabel,
                }
              : m,
          );
          setMessages(next);
          saveChatHistory(activeUrlRef.current, next).catch(() => undefined);
          setStreaming(false);
          activeRequestIdRef.current = null;
          activeAssistantIdRef.current = null;
          return;
        }

        if (msg.type === "CHAT_STREAM_ABORTED") {
          const { cleanText, quotes } = parseCitationsFromText(streamRawRef.current);
          const next = messagesRef.current.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: cleanText
                    ? `${cleanText}\n\n[Остановлено пользователем]`
                    : "[Генерация остановлена]",
                  quotes: quotes.length > 0 ? quotes : undefined,
                }
              : m,
          );
          setMessages(next);
          saveChatHistory(activeUrlRef.current, next).catch(() => undefined);
          setStreaming(false);
          activeRequestIdRef.current = null;
          activeAssistantIdRef.current = null;
          return;
        }

        if (msg.type === "CHAT_STREAM_ERROR") {
          setChatError(msg.error);
          setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.content.trim()));
          setStreaming(false);
          activeRequestIdRef.current = null;
          activeAssistantIdRef.current = null;
        }
      });

      port.onDisconnect.addListener(() => {
        if (portRef.current === port) {
          portRef.current = null;
        }
      });
    };

    connectPort();

    return () => {
      portRef.current?.disconnect();
      portRef.current = null;
    };
  }, []);

  // Handle incoming fragment / result from Shadow DOM menu or contextMenus
  useEffect(() => {
    if (!incomingAction) return;

    if (incomingAction.kind === "chat_fragment") {
      setDraft(`Поясни этот фрагмент: «${incomingAction.text}»`);
      onNotify("Фрагмент передан в поле чата.", "info");
      window.setTimeout(() => textareaRef.current?.focus(), 60);
    } else if (incomingAction.kind === "selection_result") {
      const label =
        incomingAction.action === "translate" && incomingAction.lang
          ? `Перевод → ${incomingAction.lang}`
          : selectionActionLabel[incomingAction.action];
      const now = new Date().toISOString();
      const stamp = Date.now();
      const next: ChatMessage[] = [
        ...messagesRef.current,
        {
          id: `sel-u-${stamp}`,
          role: "user",
          content: `${label}: «${incomingAction.text}»`,
          createdAt: now,
        },
        {
          id: `sel-a-${stamp}`,
          role: "assistant",
          content: incomingAction.resultText ?? "",
          quotes: [incomingAction.text.slice(0, 140)],
          provider: incomingAction.provider ?? "Мини-меню",
          createdAt: now,
        },
      ];
      setMessages(next);
      if (activeUrlRef.current && !restricted) {
        saveChatHistory(activeUrlRef.current, next).catch(() => undefined);
      }
      onNotify("Ответ перенесён из мини-меню.", "success");
    }

    onConsumeIncomingAction?.();
  }, [incomingAction, onConsumeIncomingAction, onNotify, restricted]);

  const ensurePageContent = useCallback(
    async (forceRefresh = false): Promise<PageContentPayload> => {
      if (!forceRefresh && pageContentRef.current) {
        return pageContentRef.current;
      }
      if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) {
        throw new Error("Откройте расширение в Google Chrome для анализа страницы.");
      }

      const response = (await chrome.runtime.sendMessage({
        type: "EXTRACT_PAGE_CONTENT",
      })) as { ok: boolean; page?: PageContentPayload; error?: string };

      if (!response?.ok || !response.page) {
        throw new Error(response?.error ?? "Не удалось извлечь текст со страницы.");
      }
      if (!response.page.text.trim()) {
        throw new Error("На этой странице не обнаружен текстовый контент.");
      }

      pageContentRef.current = response.page;
      return response.page;
    },
    [],
  );

  const handleAnalyze = async (force = false) => {
    if (restricted) {
      onNotify("Рентген недоступен на защищённой странице.", "warning");
      return;
    }

    setAnalyzing(true);
    setXrayError(null);

    try {
      const page = await ensurePageContent(force);
      const response = (await chrome.runtime.sendMessage({
        type: "ANALYZE_PAGE_XRAY",
        page,
        force,
      })) as { ok: boolean; result?: XRayResult; cached?: boolean; error?: string };

      if (!response?.ok || !response.result) {
        throw new Error(response?.error ?? "Не удалось выполнить AI-рентген.");
      }

      setXray(response.result);
      setXrayFromCache(Boolean(response.cached));
      onNotify(
        response.cached
          ? "Загружен сохранённый рентген страницы."
          : "Рентген страницы готов.",
        "success",
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Ошибка анализа страницы.";
      setXrayError(msg);
      onNotify(msg, "warning");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleQuoteClick = async (quote: string) => {
    if (!quote.trim()) return;
    if (restricted) {
      onNotify("Подсветка недоступна на защищённой странице.", "warning");
      return;
    }

    if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) {
      onNotify("Подсветка работает внутри Chrome.", "info");
      return;
    }

    try {
      const res = (await chrome.runtime.sendMessage({
        type: "HIGHLIGHT_QUOTE",
        quote,
      })) as { ok: boolean; error?: string };

      if (res?.ok) {
        onNotify("Цитата найдена и подсвечена на странице.", "success");
      } else {
        onNotify(
          res?.error ?? "Точный фрагмент не найден на открытой странице.",
          "warning",
        );
      }
    } catch {
      onNotify("Не удалось подсветить цитату. Обновите страницу (F5).", "warning");
    }
  };

  const handleSend = async () => {
    const trimmed = draft.trim();
    if (!trimmed || streaming || restricted) return;

    setChatError(null);
    setStreaming(true);

    let page: PageContentPayload;
    try {
      page = await ensurePageContent(false);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Ошибка чтения страницы.");
      setStreaming(false);
      return;
    }

    if (!portRef.current && typeof chrome !== "undefined" && chrome.runtime?.connect) {
      portRef.current = chrome.runtime.connect({ name: "chat-stream" });
    }
    if (!portRef.current) {
      setChatError("Потоковый канал недоступен вне Chrome.");
      setStreaming(false);
      return;
    }

    const now = new Date().toISOString();
    const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
      createdAt: now,
    };
    const assistantMsg: ChatMessage = {
      id: `a-${Date.now() + 1}`,
      role: "assistant",
      content: "",
      createdAt: now,
    };

    const historyForModel = [...messagesRef.current, userMsg]
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content }));

    const nextMessages = [...messagesRef.current, userMsg, assistantMsg];
    setMessages(nextMessages);
    setDraft("");

    activeRequestIdRef.current = requestId;
    activeAssistantIdRef.current = assistantMsg.id;
    streamRawRef.current = "";

    portRef.current.postMessage({
      type: "CHAT_STREAM_START",
      requestId,
      page,
      messages: historyForModel,
    });
  };

  const handleClearChat = () => {
    abortStream();
    setMessages([]);
    setChatError(null);
    if (activeUrl && !restricted) {
      saveChatHistory(activeUrl, []).catch(() => undefined);
    }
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
          onClick={() => handleAnalyze(false)}
        >
          Выжимка за 30 секунд
        </Button>
        {xray ? (
          <Button
            variant="secondary"
            size="md"
            disabled={restricted || analyzing}
            onClick={() => handleAnalyze(true)}
            icon={<RefreshCw className="h-3.5 w-3.5" />}
            title="Перезапустить анализ страницы"
          />
        ) : null}
      </div>

      {xrayError ? (
        <div className="rounded-lg border border-red-200/80 dark:border-red-500/30 bg-[var(--danger-soft)] p-2.5 flex flex-col gap-2 text-[12px] text-[var(--danger)]">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{xrayError}</span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="self-start"
            onClick={() => handleAnalyze(true)}
          >
            Повторить
          </Button>
        </div>
      ) : null}

      {xray ? (
        <>
          <Card>
            <CardHeader
              title="Главная суть"
              subtitle={xray.title}
              action={
                <div className="flex items-center gap-1">
                  <Badge variant="accent">{xray.pageType}</Badge>
                  {xrayFromCache ? <Badge variant="neutral">Кэш</Badge> : null}
                </div>
              }
            />
            <div className="p-3 flex flex-col gap-3">
              <p className="text-[12.5px] text-[var(--text-secondary)] leading-relaxed m-0">
                {xray.summary}
              </p>

              <div className="grid grid-cols-1 gap-1.5">
                {xray.facts.map((fact, idx) => (
                  <button
                    key={`${fact.label}-${idx}`}
                    type="button"
                    onClick={() => handleQuoteClick(fact.quote)}
                    disabled={!fact.quote}
                    className="group flex items-center justify-between gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-app)] px-2.5 py-1.5 text-left hover:border-[var(--accent)] transition-colors cursor-pointer disabled:cursor-default"
                    title={fact.quote ? `Подсветить цитату: ${fact.quote}` : undefined}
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

              <div className="text-[10.5px] text-[var(--text-muted)] flex items-center justify-between">
                <span>
                  {xray.provider === "gemini" ? "Gemini" : "Groq"} · {xray.model}
                  {xray.fallbackUsed ? " (fallback)" : ""}
                </span>
                <span>{new Date(xray.analyzedAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}</span>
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
              {xray.risks.length === 0 ? (
                <div className="text-[12px] text-[var(--text-muted)]">
                  Существенных рисков не обнаружено.
                </div>
              ) : (
                xray.risks.map((risk) => (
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
                    {risk.quote ? (
                      <button
                        type="button"
                        onClick={() => handleQuoteClick(risk.quote)}
                        className="inline-flex items-start gap-1.5 text-left text-[11px] text-[var(--accent)] hover:underline cursor-pointer mt-0.5"
                      >
                        <Quote className="h-3 w-3 shrink-0 mt-0.5" />
                        <span className="line-clamp-2">{risk.quote}</span>
                      </button>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </Card>
        </>
      ) : (
        <Card>
          <div className="p-4 text-center flex flex-col items-center gap-2">
            <ScanText className="h-6 w-6 text-[var(--accent)]" />
            <div className="text-[12.5px] font-semibold text-[var(--text-primary)]">
              Рентген текущей страницы
            </div>
            <p className="text-[11.5px] text-[var(--text-muted)] m-0 max-w-[260px]">
              Нажмите «Выжимка за 30 секунд», чтобы получить суть, 5 фактов и риски с кликабельными цитатами.
            </p>
          </div>
        </Card>
      )}

      <Card>
        <CardHeader
          title="Контекстный чат по странице"
          subtitle="Потоковый ответ · история по URL"
          action={
            <Button
              variant="ghost"
              size="sm"
              aria-label="Очистить историю чата"
              onClick={handleClearChat}
              icon={<Trash2 className="h-3.5 w-3.5" />}
            />
          }
        />
        <div className="p-3 flex flex-col gap-2.5">
          {messages.length === 0 ? (
            <div className="text-center py-4 text-[12px] text-[var(--text-muted)]">
              Задайте вопрос строго по тексту открытой страницы.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={
                    msg.role === "user"
                      ? "self-end max-w-[90%] rounded-xl rounded-br-sm bg-[var(--accent)] text-white dark:text-slate-950 px-3 py-2 text-[12px] leading-snug whitespace-pre-wrap"
                      : "self-start max-w-[95%] rounded-xl rounded-bl-sm border border-[var(--border-default)] bg-[var(--bg-app)] px-3 py-2 text-[12px] text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap"
                  }
                >
                  <div>
                    {msg.content || (streaming && msg.id === activeAssistantIdRef.current ? "Печатает…" : "")}
                  </div>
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

          {chatError ? (
            <div className="rounded-lg border border-red-200/80 dark:border-red-500/30 bg-[var(--danger-soft)] px-2.5 py-2 text-[11.5px] text-[var(--danger)]">
              {chatError}
            </div>
          ) : null}

          <div className="flex items-end gap-1.5 pt-1">
            <textarea
              ref={textareaRef}
              rows={2}
              value={draft}
              disabled={restricted}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend().catch(() => undefined);
                }
              }}
              placeholder="Спросить строго по этой странице…"
              className="flex-1 resize-none rounded-lg border border-[var(--border-default)] bg-[var(--bg-app)] px-2.5 py-1.5 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15 disabled:opacity-60"
            />
            {streaming ? (
              <Button
                variant="danger"
                size="md"
                onClick={abortStream}
                icon={<Square className="h-3.5 w-3.5" />}
                title="Остановить генерацию"
              >
                Стоп
              </Button>
            ) : (
              <Button
                variant="primary"
                size="md"
                disabled={!draft.trim() || restricted}
                onClick={() => {
                  handleSend().catch(() => undefined);
                }}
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
