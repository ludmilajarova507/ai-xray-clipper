import {
  GROQ_MODEL,
  type ProviderKeyTestResult,
  type TextCompletionRequest,
} from "../../shared/types/ai";

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

interface GroqMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface GroqResponse {
  choices?: Array<{
    message?: { content?: string };
    delta?: { content?: string };
  }>;
  error?: { message?: string };
}

async function parseGroqError(res: Response): Promise<string> {
  let details = "";
  try {
    const json = (await res.json()) as GroqResponse;
    details = json.error?.message ?? "";
  } catch {
    try {
      details = (await res.text()).slice(0, 200);
    } catch {
      details = "";
    }
  }

  if (res.status === 401 || res.status === 403) {
    return "Неверный API-ключ Groq. Проверьте ключ во вкладке «Настройки».";
  }
  if (res.status === 429) {
    return "Превышен лимит запросов Groq API. Подождите немного или переключитесь на Gemini.";
  }
  if (res.status >= 500) {
    return `Временная ошибка сервера Groq (${res.status}).`;
  }
  return details
    ? `Ошибка Groq API (${res.status}): ${details}`
    : `Ошибка Groq API (${res.status}).`;
}

function buildGroqMessages(req: TextCompletionRequest): GroqMessage[] {
  const result: GroqMessage[] = [];
  if (req.systemPrompt) {
    result.push({ role: "system", content: req.systemPrompt });
  }
  for (const msg of req.messages) {
    result.push({ role: msg.role, content: msg.content });
  }
  return result;
}

export async function callGroqText(
  apiKey: string,
  req: TextCompletionRequest,
  signal?: AbortSignal,
): Promise<string> {
  const body: Record<string, unknown> = {
    model: GROQ_MODEL,
    messages: buildGroqMessages(req),
    temperature: req.temperature ?? 0.3,
    max_tokens: req.maxOutputTokens ?? 2048,
    ...(req.jsonMode ? { response_format: { type: "json_object" } } : {}),
  };

  const res = await fetch(GROQ_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    throw new Error(await parseGroqError(res));
  }

  const data = (await res.json()) as GroqResponse;
  const text = data.choices?.[0]?.message?.content?.trim() ?? "";
  if (!text) {
    throw new Error("Groq вернул пустой ответ.");
  }
  return text;
}

export async function streamGroqChat(
  apiKey: string,
  req: TextCompletionRequest,
  onChunk: (delta: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const body: Record<string, unknown> = {
    model: GROQ_MODEL,
    messages: buildGroqMessages(req),
    temperature: req.temperature ?? 0.3,
    max_tokens: req.maxOutputTokens ?? 2048,
    stream: true,
  };

  const res = await fetch(GROQ_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    throw new Error(await parseGroqError(res));
  }

  if (!res.body) {
    throw new Error("Groq не вернул поток данных.");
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
        const parsed = JSON.parse(payload) as GroqResponse;
        const delta = parsed.choices?.[0]?.delta?.content ?? "";
        if (delta) {
          fullText += delta;
          onChunk(delta);
        }
      } catch {
        // Ignore partial chunk
      }
    }
  }

  if (!fullText.trim()) {
    throw new Error("Groq завершил поток без текста.");
  }
  return fullText;
}

export async function testGroqKey(apiKey: string): Promise<ProviderKeyTestResult> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return {
      ok: false,
      provider: "groq",
      model: GROQ_MODEL,
      latencyMs: 0,
      error: "Введите API-ключ Groq.",
    };
  }

  const start = performance.now();
  try {
    await callGroqText(trimmed, {
      messages: [{ role: "user", content: "Ответь одним словом: OK" }],
      temperature: 0,
      maxOutputTokens: 16,
    });
    return {
      ok: true,
      provider: "groq",
      model: GROQ_MODEL,
      latencyMs: Math.round(performance.now() - start),
    };
  } catch (err) {
    return {
      ok: false,
      provider: "groq",
      model: GROQ_MODEL,
      latencyMs: Math.round(performance.now() - start),
      error: err instanceof Error ? err.message : "Не удалось проверить ключ Groq.",
    };
  }
}
