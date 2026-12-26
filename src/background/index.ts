import {
  getSettings,
  getXRayCache,
  saveLastCapturedBlock,
  saveSettings,
  saveXRayCache,
  setDomainMenuEnabled,
  setPendingSidePanelAction,
} from "../shared/storage";
import {
  DEFAULT_GEMINI_MODEL,
  VisionRequiredError,
  type SelectionAction,
  type TranslateLang,
} from "../shared/types/ai";
import type {
  RuntimeMessage,
  StreamPortClientMessage,
  StreamPortServerMessage,
} from "../shared/types/messages";
import type { PageContentPayload, RiskLevel, XRayResult } from "../shared/types/xray";
import { isRestrictedUrl } from "../shared/utils/url";
import {
  generateClipperDesignPrompt,
  generateClipperHtml,
} from "./clipper-runner";
import { exportBlockToCms } from "./cms-client";
import { compareSelectedTabs, getWindowTabsSummary } from "./compare-runner";
import { extractJsonFromText } from "./llm/json-parse";
import {
  buildPageChatSystemPrompt,
  buildSelectionPrompt,
  buildXRayPrompt,
} from "./llm/prompts";
import { runChatStream, runTextCompletion, testProviderKey } from "./llm/router";

const MENU_IDS = {
  root: "aixray-root",
  explain: "aixray-explain",
  translateRu: "aixray-translate-ru",
  translateUz: "aixray-translate-uz",
  translateEn: "aixray-translate-en",
  catch: "aixray-catch",
  chat: "aixray-chat",
} as const;

function registerContextMenus(): void {
  if (!chrome.contextMenus) return;
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_IDS.root,
      title: "AI X-Ray",
      contexts: ["selection"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.explain,
      parentId: MENU_IDS.root,
      title: "Объяснить проще (с примером)",
      contexts: ["selection"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.translateRu,
      parentId: MENU_IDS.root,
      title: "Перевести → RU",
      contexts: ["selection"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.translateUz,
      parentId: MENU_IDS.root,
      title: "Перевести → UZ",
      contexts: ["selection"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.translateEn,
      parentId: MENU_IDS.root,
      title: "Перевести → EN",
      contexts: ["selection"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.catch,
      parentId: MENU_IDS.root,
      title: "Найти подвох",
      contexts: ["selection"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.chat,
      parentId: MENU_IDS.root,
      title: "Отправить в чат Side Panel",
      contexts: ["selection"],
    });
  });
}

async function executeSelectionAction(
  action: Exclude<SelectionAction, "chat">,
  text: string,
  lang?: TranslateLang,
): Promise<{
  ok: true;
  text: string;
  provider: "gemini" | "groq";
  model: string;
  fallbackUsed: boolean;
}> {
  const settings = await getSettings();
  const targetLang = lang ?? settings.defaultTranslateLang;
  const { systemPrompt, userPrompt } = buildSelectionPrompt(action, text, targetLang);
  const result = await runTextCompletion(settings, {
    systemPrompt,
    messages: [{ role: "user", content: userPrompt }],
    temperature: action === "translate" ? 0.15 : 0.35,
    maxOutputTokens: 1024,
  });

  return {
    ok: true,
    text: result.text,
    provider: result.provider,
    model: result.model,
    fallbackUsed: result.fallbackUsed,
  };
}

interface RawXRayJson {
  pageType?: string;
  summary?: string;
  facts?: Array<{ label?: string; value?: string; quote?: string }>;
  risks?: Array<{
    id?: string;
    level?: string;
    title?: string;
    explanation?: string;
    quote?: string;
  }>;
}

function normalizeRiskLevel(value?: string): RiskLevel {
  const lower = (value ?? "").toLowerCase();
  if (lower === "high" || lower === "medium" || lower === "low") {
    return lower;
  }
  return "medium";
}

async function analyzePageXRay(
  page: PageContentPayload,
  force = false,
): Promise<{ ok: true; result: XRayResult; cached: boolean }> {
  if (!force) {
    const cached = await getXRayCache(page.url);
    if (cached) {
      return { ok: true, result: cached, cached: true };
    }
  }

  const settings = await getSettings();
  const { systemPrompt, userPrompt } = buildXRayPrompt(page);
  const completion = await runTextCompletion(settings, {
    systemPrompt,
    messages: [{ role: "user", content: userPrompt }],
    jsonMode: true,
    temperature: 0.2,
    maxOutputTokens: 2048,
  });

  const parsed = extractJsonFromText<RawXRayJson>(completion.text);
  const facts = Array.isArray(parsed.facts)
    ? parsed.facts
        .filter((f) => f && (f.label || f.value))
        .slice(0, 5)
        .map((f) => ({
          label: String(f.label ?? "Факт").trim(),
          value: String(f.value ?? "—").trim(),
          quote: String(f.quote ?? "").trim(),
        }))
    : [];

  const risks = Array.isArray(parsed.risks)
    ? parsed.risks
        .filter((r) => r && (r.title || r.explanation))
        .slice(0, 6)
        .map((r, idx) => ({
          id: String(r.id ?? `r-${idx + 1}`),
          level: normalizeRiskLevel(r.level),
          title: String(r.title ?? "Обратите внимание").trim(),
          explanation: String(r.explanation ?? "").trim(),
          quote: String(r.quote ?? "").trim(),
        }))
    : [];

  const result: XRayResult = {
    url: page.url,
    title: page.title,
    pageType: String(parsed.pageType ?? "страница").trim(),
    summary: String(parsed.summary ?? "").trim() || "Не удалось сформировать выжимку.",
    facts,
    risks,
    provider: completion.provider,
    model: completion.model,
    fallbackUsed: completion.fallbackUsed,
    analyzedAt: new Date().toISOString(),
  };

  await saveXRayCache(page.url, result);
  return { ok: true, result, cached: false };
}

function forwardToActiveTab(
  message: RuntimeMessage,
  sendResponse: (response: unknown) => void,
): void {
  const sendToTab = (activeTab: chrome.tabs.Tab | undefined) => {
    if (!activeTab?.id || isRestrictedUrl(activeTab.url)) {
      sendResponse({
        ok: false,
        error: "Недоступно на защищённой странице браузера.",
      });
      return;
    }

    chrome.tabs.sendMessage(activeTab.id, message, (response) => {
      const err = chrome.runtime.lastError;
      if (err) {
        sendResponse({
          ok: false,
          error: "Обновите страницу (F5), чтобы подключить скрипт расширения.",
        });
        return;
      }
      sendResponse(response ?? { ok: true });
    });
  };

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const extOrigin = chrome.runtime.getURL("");
    const current = tabs[0];
    if (current?.url && current.url.startsWith(extOrigin)) {
      chrome.tabs.query({ active: true, windowType: "normal" }, (normalTabs) => {
        sendToTab(normalTabs[0]);
      });
      return;
    }
    sendToTab(current);
  });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel
    ?.setPanelBehavior?.({ openPanelOnActionClick: true })
    .catch(() => undefined);
  registerContextMenus();
});

chrome.runtime.onStartup?.addListener(() => {
  registerContextMenus();
});

chrome.action.onClicked.addListener((tab) => {
  if (tab.windowId !== undefined && chrome.sidePanel?.open) {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => undefined);
  }
});

chrome.contextMenus?.onClicked.addListener((info, tab) => {
  const selected = (info.selectionText ?? "").trim().slice(0, 4000);
  if (!selected) return;

  if (info.menuItemId === MENU_IDS.chat) {
    if (tab?.windowId !== undefined && chrome.sidePanel?.open) {
      chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => undefined);
    } else if (tab?.id !== undefined && chrome.sidePanel?.open) {
      chrome.sidePanel.open({ tabId: tab.id }).catch(() => undefined);
    }

    setPendingSidePanelAction({
      kind: "chat_fragment",
      action: "chat",
      text: selected,
      sourceUrl: tab?.url,
      createdAt: Date.now(),
    }).catch(() => undefined);
    return;
  }

  let action: Exclude<SelectionAction, "chat"> | null = null;
  let lang: TranslateLang | undefined;

  if (info.menuItemId === MENU_IDS.explain) {
    action = "explain";
  } else if (info.menuItemId === MENU_IDS.catch) {
    action = "catch";
  } else if (info.menuItemId === MENU_IDS.translateRu) {
    action = "translate";
    lang = "RU";
  } else if (info.menuItemId === MENU_IDS.translateUz) {
    action = "translate";
    lang = "UZ";
  } else if (info.menuItemId === MENU_IDS.translateEn) {
    action = "translate";
    lang = "EN";
  }

  if (!action) return;

  if (tab?.id !== undefined && !isRestrictedUrl(tab.url)) {
    const triggerMsg: RuntimeMessage = {
      type: "TRIGGER_SELECTION_ACTION",
      action,
      text: selected,
      lang,
    };

    chrome.tabs.sendMessage(tab.id, triggerMsg, () => {
      if (chrome.runtime.lastError) {
        if (tab.windowId !== undefined && chrome.sidePanel?.open) {
          chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => undefined);
        }
        executeSelectionAction(action, selected, lang)
          .then((res) =>
            setPendingSidePanelAction({
              kind: "selection_result",
              action,
              text: selected,
              resultText: res.text,
              lang,
              provider: `${res.provider === "gemini" ? "Gemini" : "Groq"} · ${res.model}${res.fallbackUsed ? " (fallback)" : ""}`,
              sourceUrl: tab.url,
              createdAt: Date.now(),
            }),
          )
          .catch((err) =>
            setPendingSidePanelAction({
              kind: "selection_result",
              action,
              text: selected,
              resultText: err instanceof Error ? err.message : String(err),
              lang,
              provider: "Ошибка",
              sourceUrl: tab.url,
              createdAt: Date.now(),
            }),
          );
      }
    });
  }
});

// Streaming Port for contextual page chat
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "chat-stream") return;

  const controllers = new Map<string, AbortController>();
  let disconnected = false;

  const safePost = (payload: StreamPortServerMessage) => {
    if (disconnected) return;
    try {
      port.postMessage(payload);
    } catch {
      disconnected = true;
    }
  };

  port.onDisconnect.addListener(() => {
    disconnected = true;
    for (const controller of controllers.values()) {
      controller.abort();
    }
    controllers.clear();
  });

  port.onMessage.addListener((rawMsg: StreamPortClientMessage) => {
    if (!rawMsg || typeof rawMsg !== "object") return;

    if (rawMsg.type === "CHAT_STREAM_ABORT") {
      const controller = controllers.get(rawMsg.requestId);
      if (controller) {
        controller.abort();
        controllers.delete(rawMsg.requestId);
      }
      return;
    }

    if (rawMsg.type === "CHAT_STREAM_START") {
      const { requestId, page, messages } = rawMsg;
      const controller = new AbortController();
      controllers.set(requestId, controller);

      getSettings()
        .then((settings) => {
          const systemPrompt = buildPageChatSystemPrompt(page);
          return runChatStream(
            settings,
            {
              systemPrompt,
              messages,
              temperature: 0.25,
              maxOutputTokens: 2048,
            },
            (chunk) => {
              safePost({ type: "CHAT_STREAM_CHUNK", requestId, chunk });
            },
            controller.signal,
          );
        })
        .then((result) => {
          safePost({
            type: "CHAT_STREAM_DONE",
            requestId,
            provider: result.provider,
            model: result.model,
            fallbackUsed: result.fallbackUsed,
            fullText: result.fullText,
          });
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === "AbortError") {
            safePost({ type: "CHAT_STREAM_ABORTED", requestId });
          } else {
            safePost({
              type: "CHAT_STREAM_ERROR",
              requestId,
              error: err instanceof Error ? err.message : String(err),
            });
          }
        })
        .finally(() => {
          controllers.delete(requestId);
        });
    }
  });
});

chrome.runtime.onMessage.addListener(
  (message: RuntimeMessage, sender, sendResponse) => {
    if (!message || typeof message !== "object") return;

    if (message.type === "PING") {
      sendResponse({ ok: true, serviceWorker: true });
      return;
    }

    if (message.type === "GET_SETTINGS") {
      getSettings()
        .then((settings) => sendResponse({ ok: true, settings }))
        .catch((err) =>
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          }),
        );
      return true;
    }

    if (message.type === "SAVE_SETTINGS") {
      saveSettings(message.patch)
        .then((settings) => sendResponse({ ok: true, settings }))
        .catch((err) =>
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          }),
        );
      return true;
    }

    if (message.type === "TOGGLE_DOMAIN_MENU") {
      setDomainMenuEnabled(message.domain, message.enabled)
        .then((settings) => sendResponse({ ok: true, settings }))
        .catch((err) =>
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          }),
        );
      return true;
    }

    if (message.type === "TEST_PROVIDER_KEY") {
      testProviderKey(
        message.provider,
        message.apiKey,
        message.geminiModel ?? DEFAULT_GEMINI_MODEL,
      )
        .then((result) => sendResponse(result))
        .catch((err) =>
          sendResponse({
            ok: false,
            provider: message.provider,
            model:
              message.provider === "gemini"
                ? (message.geminiModel ?? DEFAULT_GEMINI_MODEL)
                : "openai/gpt-oss-120b",
            latencyMs: 0,
            error: err instanceof Error ? err.message : String(err),
          }),
        );
      return true;
    }

    if (message.type === "RUN_SELECTION_ACTION") {
      executeSelectionAction(message.action, message.text, message.lang)
        .then((res) => sendResponse(res))
        .catch((err) =>
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          }),
        );
      return true;
    }

    if (message.type === "OPEN_SIDE_PANEL_WITH_CONTEXT") {
      if (sender.tab?.windowId !== undefined && chrome.sidePanel?.open) {
        chrome.sidePanel
          .open({ windowId: sender.tab.windowId })
          .catch(() => undefined);
      }
      setPendingSidePanelAction(message.payload)
        .then(() => sendResponse({ ok: true }))
        .catch((err) =>
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          }),
        );
      return true;
    }

    if (message.type === "ANALYZE_PAGE_XRAY") {
      analyzePageXRay(message.page, message.force)
        .then((res) => sendResponse(res))
        .catch((err) =>
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          }),
        );
      return true;
    }

    if (message.type === "GET_WINDOW_TABS") {
      getWindowTabsSummary()
        .then((tabs) => sendResponse({ ok: true, tabs }))
        .catch((err) =>
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          }),
        );
      return true;
    }

    if (message.type === "COMPARE_TABS") {
      compareSelectedTabs(message.tabIds, message.goal)
        .then((res) => sendResponse(res))
        .catch((err) =>
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          }),
        );
      return true;
    }

    if (message.type === "ACTIVATE_TAB") {
      chrome.tabs.update(message.tabId, { active: true }, (tab) => {
        const err = chrome.runtime.lastError;
        if (err) {
          sendResponse({ ok: false, error: err.message });
          return;
        }
        if (tab?.windowId !== undefined) {
          chrome.windows.update(tab.windowId, { focused: true }, () => {
            void chrome.runtime.lastError;
          });
        }
        sendResponse({ ok: true });
      });
      return true;
    }

    if (message.type === "CAPTURE_TAB_SCREENSHOT") {
      const windowId = sender.tab?.windowId;
      chrome.tabs.captureVisibleTab(
        windowId ?? chrome.windows.WINDOW_ID_CURRENT,
        { format: "png" },
        (dataUrl) => {
          const err = chrome.runtime.lastError;
          if (err || !dataUrl) {
            sendResponse({
              ok: false,
              error: err?.message ?? "Не удалось захватить скриншот вкладки.",
            });
            return;
          }
          sendResponse({ ok: true, dataUrl });
        },
      );
      return true;
    }

    if (message.type === "BLOCK_CAPTURED") {
      saveLastCapturedBlock(message.captured)
        .then(() => sendResponse({ ok: true }))
        .catch((err) =>
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          }),
        );
      return true;
    }

    if (message.type === "INSPECTOR_STOPPED") {
      sendResponse({ ok: true });
      return;
    }

    if (message.type === "GENERATE_CLIPPER_BLOCK") {
      generateClipperHtml(message.captured)
        .then((result) => sendResponse({ ok: true, result }))
        .catch((err) => {
          if (err instanceof VisionRequiredError) {
            sendResponse({
              ok: false,
              code: err.code,
              retryable: err.retryable,
              error: err.message,
            });
            return;
          }
          sendResponse({
            ok: false,
            retryable: true,
            error: err instanceof Error ? err.message : String(err),
          });
        });
      return true;
    }

    if (message.type === "GENERATE_CLIPPER_PROMPT") {
      generateClipperDesignPrompt(message.captured)
        .then((result) => sendResponse({ ok: true, ...result }))
        .catch((err) => {
          if (err instanceof VisionRequiredError) {
            sendResponse({
              ok: false,
              code: err.code,
              retryable: err.retryable,
              error: err.message,
            });
            return;
          }
          sendResponse({
            ok: false,
            retryable: true,
            error: err instanceof Error ? err.message : String(err),
          });
        });
      return true;
    }

    if (message.type === "EXPORT_BLOCK_TO_CMS") {
      exportBlockToCms(message.payload, message.fallbackImageUrls)
        .then((res) => sendResponse(res))
        .catch((err) =>
          sendResponse({
            ok: false,
            status: 0,
            error: err instanceof Error ? err.message : String(err),
          }),
        );
      return true;
    }

    if (
      message.type === "EXTRACT_PAGE_CONTENT" ||
      message.type === "HIGHLIGHT_QUOTE" ||
      message.type === "START_INSPECTOR" ||
      message.type === "STOP_INSPECTOR"
    ) {
      forwardToActiveTab(message, sendResponse);
      return true;
    }
  },
);
