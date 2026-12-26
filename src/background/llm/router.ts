import {
  DEFAULT_GEMINI_MODEL,
  GROQ_MODEL,
  VisionRequiredError,
  type GeminiModel,
  type ProviderId,
  type ProviderKeyTestResult,
  type TextCompletionRequest,
  type TextCompletionResult,
  type VisionCompletionRequest,
  type VisionCompletionResult,
} from "../../shared/types/ai";
import type { ExtensionSettings } from "../../shared/types/storage";
import {
  callGeminiText,
  callGeminiVision,
  streamGeminiChat,
  testGeminiKey,
} from "./gemini";
import { callGroqText, streamGroqChat, testGroqKey } from "./groq";

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

function getProviderOrder(settings: ExtensionSettings): ProviderId[] {
  const hasGemini = Boolean(settings.geminiApiKey.trim());
  const hasGroq = Boolean(settings.groqApiKey.trim());

  if (settings.providerMode === "gemini") {
    return hasGemini ? ["gemini"] : [];
  }
  if (settings.providerMode === "groq") {
    return hasGroq ? ["groq"] : [];
  }

  const order: ProviderId[] = [];
  if (hasGemini) order.push("gemini");
  if (hasGroq) order.push("groq");
  return order;
}

export async function runTextCompletion(
  settings: ExtensionSettings,
  req: TextCompletionRequest,
  signal?: AbortSignal,
): Promise<TextCompletionResult> {
  const order = getProviderOrder(settings);
  if (order.length === 0) {
    if (settings.providerMode === "gemini") {
      throw new Error("Не указан API-ключ Gemini. Откройте вкладку «Настройки».");
    }
    if (settings.providerMode === "groq") {
      throw new Error("Не указан API-ключ Groq. Откройте вкладку «Настройки».");
    }
    throw new Error(
      "Добавьте хотя бы один API-ключ (Gemini или Groq) во вкладке «Настройки».",
    );
  }

  let firstError: string | undefined;

  for (let i = 0; i < order.length; i++) {
    const provider = order[i];
    const isFallback = i > 0;
    try {
      if (provider === "gemini") {
        const text = await callGeminiText(
          settings.geminiApiKey,
          settings.geminiModel,
          req,
          signal,
        );
        return {
          text,
          provider: "gemini",
          model: settings.geminiModel,
          fallbackUsed: isFallback,
          fallbackReason: isFallback ? firstError : undefined,
        };
      } else {
        const text = await callGroqText(settings.groqApiKey, req, signal);
        return {
          text,
          provider: "groq",
          model: GROQ_MODEL,
          fallbackUsed: isFallback,
          fallbackReason: isFallback ? firstError : undefined,
        };
      }
    } catch (err) {
      if (isAbortError(err)) throw err;
      const message = err instanceof Error ? err.message : String(err);
      if (i === 0) firstError = message;
      if (i === order.length - 1) {
        if (order.length > 1 && firstError) {
          throw new Error(
            `Оба провайдера недоступны. ${order[0]}: ${firstError} | ${provider}: ${message}`,
          );
        }
        throw new Error(message);
      }
    }
  }

  throw new Error("Не удалось выполнить запрос к LLM.");
}

export async function runChatStream(
  settings: ExtensionSettings,
  req: TextCompletionRequest,
  onChunk: (delta: string) => void,
  signal?: AbortSignal,
): Promise<{
  provider: ProviderId;
  model: string;
  fallbackUsed: boolean;
  fullText: string;
}> {
  const order = getProviderOrder(settings);
  if (order.length === 0) {
    throw new Error(
      "Добавьте API-ключ Gemini или Groq во вкладке «Настройки», чтобы начать чат.",
    );
  }

  let firstError: string | undefined;

  for (let i = 0; i < order.length; i++) {
    const provider = order[i];
    const isFallback = i > 0;
    let emitted = false;

    const safeChunk = (delta: string) => {
      emitted = true;
      onChunk(delta);
    };

    try {
      if (provider === "gemini") {
        const fullText = await streamGeminiChat(
          settings.geminiApiKey,
          settings.geminiModel,
          req,
          safeChunk,
          signal,
        );
        return {
          provider: "gemini",
          model: settings.geminiModel,
          fallbackUsed: isFallback,
          fullText,
        };
      } else {
        const fullText = await streamGroqChat(
          settings.groqApiKey,
          req,
          safeChunk,
          signal,
        );
        return {
          provider: "groq",
          model: GROQ_MODEL,
          fallbackUsed: isFallback,
          fullText,
        };
      }
    } catch (err) {
      if (isAbortError(err)) throw err;
      const message = err instanceof Error ? err.message : String(err);
      if (emitted || i === order.length - 1) {
        if (order.length > 1 && firstError && !emitted) {
          throw new Error(
            `Оба провайдера недоступны. ${order[0]}: ${firstError} | ${provider}: ${message}`,
          );
        }
        throw new Error(message);
      }
      firstError = message;
    }
  }

  throw new Error("Не удалось запустить потоковый ответ.");
}

/**
 * STRICT Vision-only execution for Block Clipper.
 * Never falls back to Groq or any text-only model.
 */
export async function runVisionTask(
  settings: ExtensionSettings,
  req: VisionCompletionRequest,
  signal?: AbortSignal,
): Promise<VisionCompletionResult> {
  const apiKey = settings.geminiApiKey.trim();
  if (!apiKey) {
    throw new VisionRequiredError(
      "Для визуального захвата блоков требуется API-ключ Google Gemini. Добавьте его во вкладке «Настройки» — текстовый fallback для Vision отключён.",
      false,
    );
  }

  if (!req.frames || req.frames.length === 0) {
    throw new VisionRequiredError(
      "Отсутствуют скриншоты блока для анализа Gemini Vision. Повторите захват.",
      true,
    );
  }

  try {
    return await callGeminiVision(apiKey, settings.geminiModel, req, signal);
  } catch (err) {
    if (isAbortError(err)) throw err;
    const message = err instanceof Error ? err.message : String(err);
    throw new VisionRequiredError(
      `Ошибка Gemini Vision: ${message} Текстовый fallback отключён — нажмите «Повторить».`,
      true,
    );
  }
}

export async function testProviderKey(
  provider: ProviderId,
  apiKey: string,
  geminiModel: GeminiModel = DEFAULT_GEMINI_MODEL,
): Promise<ProviderKeyTestResult> {
  if (provider === "gemini") {
    return testGeminiKey(apiKey, geminiModel);
  }
  return testGroqKey(apiKey);
}
