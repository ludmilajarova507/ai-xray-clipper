import type {
  GeminiModel,
  ProviderKeyTestResult,
  TextCompletionRequest,
  VisionCompletionRequest,
  VisionCompletionResult,
} from "../../shared/types/ai";

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

interface GeminiPart {
  text?: string;
  inline_data?: {
    mime_type: string;
    data: string;
  };
}

interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
    finishReason?: string;
  }>;
  error?: {
    message?: string;
    code?: number;
    status?: string;
  };
}

function extractTextFromCandidate(data: GeminiResponse): string {
  const parts = data.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .map((p) => (typeof p.text === "string" ? p.text : ""))
    .join("");
}

async function parseGeminiError(res: Response): Promise<string> {
  let details = "";
  try {
    const json = (await res.json()) as GeminiResponse;
    details = json.error?.message ?? "";
  } catch {
    try {
      details = (await res.text()).slice(0, 200);
    } catch {
      details = "";
    }
  }

  if (res.status === 400 && /api key/i.test(details)) {
    return "Неверный API-ключ Gemini. Проверьте ключ во вкладке «Настройки».";
  }
  if (res.status === 401 || res.status === 403) {
    return "Доступ к Gemini API запрещён (проверьте ключ и регион/квоты проекта).";
  }
  if (res.status === 404) {
    return "Модель Gemini не найдена. Попробуйте переключиться на gemini-3.5-flash-lite или gemini-4-hydrogen.";
  }
  if (res.status === 429) {
    return "Превышен лимит запросов Gemini API. Подождите минуту или используйте Groq.";
  }
  if (res.status >= 500) {
    return `Временная ошибка сервера Gemini (${res.status}).`;
  }
  return details
    ? `Ошибка Gemini API (${res.status}): ${details}`
    : `Ошибка Gemini API (${res.status}).`;
}

export function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const match = /^data:([^;,]+);base64,(.+)$/i.exec(dataUrl.trim());
  if (!match) {
    throw new Error("Некорректный формат кадра изображения (ожидается data URL base64).");
  }
  return { mimeType: match[1], base64: match[2] };
}

function buildGeminiContents(req: TextCompletionRequest): GeminiContent[] {
  return req.messages.map((msg) => ({
    role: msg.role === "assistant" ? "model" : "user",
    parts: [{ text: msg.content }],
  }));
}

export async function callGeminiText(
  apiKey: string,
  model: GeminiModel,
  req: TextCompletionRequest,
  signal?: AbortSignal,
): Promise<string> {
  const body: Record<string, unknown> = {
    contents: buildGeminiContents(req),
    generationConfig: {
      temperature: req.temperature ?? 0.3,
      maxOutputTokens: req.maxOutputTokens ?? 2048,
      ...(req.jsonMode ? { responseMimeType: "application/json" } : {}),
    },
  };

  if (req.systemPrompt) {
    body.systemInstruction = {
      parts: [{ text: req.systemPrompt }],
    };
  }

  const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    throw new Error(await parseGeminiError(res));
  }

  const data = (await res.json()) as GeminiResponse;
  const text = extractTextFromCandidate(data).trim();
  if (!text) {
    throw new Error("Gemini вернул пустой ответ.");
  }
  return text;
}

export async function streamGeminiChat(
  apiKey: string,
  model: GeminiModel,
  req: TextCompletionRequest,
  onChunk: (delta: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const body: Record<string, unknown> = {
    contents: buildGeminiContents(req),
    generationConfig: {
      temperature: req.temperature ?? 0.3,
      maxOutputTokens: req.maxOutputTokens ?? 2048,
    },
  };

  if (req.systemPrompt) {
    body.systemInstruction = {
      parts: [{ text: req.systemPrompt }],
    };
  }

  const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    throw new Error(await parseGeminiError(res));
  }

  if (!res.body) {
    throw new Error("Gemini не вернул поток данных.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullText = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;

      try {
        const parsed = JSON.parse(payload) as GeminiResponse;
        const delta = extractTextFromCandidate(parsed);
        if (delta) {
          fullText += delta;
          onChunk(delta);
        }
      } catch {
        // Skip malformed partial SSE chunk
      }
    }
  }

  if (buffer.trim().startsWith("data:")) {
    const payload = buffer.trim().slice(5).trim();
    if (payload && payload !== "[DONE]") {
      try {
        const parsed = JSON.parse(payload) as GeminiResponse;
        const delta = extractTextFromCandidate(parsed);
        if (delta) {
          fullText += delta;
          onChunk(delta);
        }
      } catch {
        // Ignore trailing noise
      }
    }
  }

  if (!fullText.trim()) {
    throw new Error("Gemini завершил поток без текста.");
  }
  return fullText;
}

export async function callGeminiVision(
  apiKey: string,
  model: GeminiModel,
  req: VisionCompletionRequest,
  signal?: AbortSignal,
): Promise<VisionCompletionResult> {
  const parts: GeminiPart[] = [{ text: req.prompt }];

  req.frames.forEach((frame, idx) => {
    const { mimeType, base64 } = parseDataUrl(frame.dataUrl);
    if (frame.label) {
      parts.push({ text: `Кадр ${idx + 1}: ${frame.label}` });
    }
    parts.push({
      inline_data: {
        mime_type: mimeType,
        data: base64,
      },
    });
  });

  const body: Record<string, unknown> = {
    contents: [{ role: "user", parts }],
    generationConfig: {
      temperature: req.temperature ?? 0.25,
      maxOutputTokens: req.maxOutputTokens ?? 8192,
      ...(req.jsonMode ? { responseMimeType: "application/json" } : {}),
    },
  };

  if (req.systemPrompt) {
    body.systemInstruction = {
      parts: [{ text: req.systemPrompt }],
    };
  }

  const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    throw new Error(await parseGeminiError(res));
  }

  const data = (await res.json()) as GeminiResponse;
  const text = extractTextFromCandidate(data).trim();
  if (!text) {
    throw new Error("Gemini Vision вернул пустой ответ.");
  }

  return {
    text,
    provider: "gemini",
    model,
  };
}

export async function testGeminiKey(
  apiKey: string,
  model: GeminiModel,
): Promise<ProviderKeyTestResult> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return {
      ok: false,
      provider: "gemini",
      model,
      latencyMs: 0,
      error: "Введите API-ключ Gemini.",
    };
  }

  const start = performance.now();
  try {
    await callGeminiText(trimmed, model, {
      messages: [{ role: "user", content: "Ответь одним словом: OK" }],
      temperature: 0,
      maxOutputTokens: 16,
    });
    return {
      ok: true,
      provider: "gemini",
      model,
      latencyMs: Math.round(performance.now() - start),
    };
  } catch (err) {
    return {
      ok: false,
      provider: "gemini",
      model,
      latencyMs: Math.round(performance.now() - start),
      error: err instanceof Error ? err.message : "Не удалось проверить ключ Gemini.",
    };
  }
}
