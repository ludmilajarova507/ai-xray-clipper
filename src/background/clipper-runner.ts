import { getSettings } from "../shared/storage";
import type {
  CapturedBlockData,
  GeneratedBlockResult,
} from "../shared/types/clipper";
import { extractJsonFromText, stripCodeFences } from "./llm/json-parse";
import { buildClipperDesignPrompt, buildClipperHtmlPrompt } from "./llm/prompts";
import { runVisionTask } from "./llm/router";

/**
 * Cleans generated block HTML while intentionally PRESERVING safe inline <script>
 * blocks (no external src, no Tailwind CDN) for sandbox preview, CMS and ZIP export.
 */
export function sanitizeGeneratedBlockHtml(rawHtml: string): string {
  let html = stripCodeFences(rawHtml);

  // Strip external <script src="..."> tags
  html = html.replace(
    /<script\b[^>]*\bsrc\s*=\s*["'][^"']*["'][^>]*>[\s\S]*?<\/script>/gi,
    "",
  );
  // Strip Tailwind CDN or external script links
  html = html.replace(
    /<link\b[^>]*cdn\.tailwindcss\.com[^>]*\/?>/gi,
    "",
  );
  // Neutralize javascript: / vbscript: links
  html = html.replace(
    /\b(href|action|formaction)\s*=\s*(["'])\s*(?:javascript|vbscript):[^"']*\2/gi,
    '$1="#"',
  );
  // Ensure referrerpolicy="no-referrer" on <img> tags
  html = html.replace(/<img\b([^>]*)>/gi, (full, attrs: string) => {
    if (/\breferrerpolicy\s*=/i.test(attrs)) return full;
    return `<img referrerpolicy="no-referrer"${attrs}>`;
  });

  return html.trim();
}

export function extractDataFieldsFromHtml(html: string): Record<string, string> {
  const fields: Record<string, string> = {};
  const pairedRegex =
    /<([a-z][a-z0-9-]*)\b[^>]*\bdata-field\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/\1>/gi;
  let match: RegExpExecArray | null;
  while ((match = pairedRegex.exec(html)) !== null) {
    const key = match[2].trim();
    if (!key || Object.prototype.hasOwnProperty.call(fields, key)) continue;
    const text = match[3]
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    fields[key] = text;
  }
  return fields;
}

interface RawBlockJson {
  html?: string;
  fields?: {
    ru?: Record<string, string>;
    uz?: Record<string, string>;
  };
}

export async function generateClipperHtml(
  captured: CapturedBlockData,
): Promise<GeneratedBlockResult> {
  const settings = await getSettings();
  const { systemPrompt, userPrompt } = buildClipperHtmlPrompt(captured);

  const vision = await runVisionTask(settings, {
    systemPrompt,
    prompt: userPrompt,
    frames: captured.frames.map((dataUrl, i) => ({
      dataUrl,
      label:
        captured.frames.length > 1
          ? `Фаза анимации ${i + 1} из ${captured.frames.length}`
          : "Основной снимок блока",
    })),
    jsonMode: true,
    temperature: 0.2,
    maxOutputTokens: 8192,
  });

  const parsed = extractJsonFromText<RawBlockJson>(vision.text);
  const sanitized = sanitizeGeneratedBlockHtml(parsed.html ?? "");
  if (!sanitized) {
    throw new Error("Gemini Vision вернул пустой HTML блока. Нажмите «Повторить».");
  }

  const extractedRu = extractDataFieldsFromHtml(sanitized);
  const ru: Record<string, string> = {
    ...extractedRu,
    ...(parsed.fields?.ru ?? {}),
  };
  const uz: Record<string, string> = {
    ...(parsed.fields?.uz ?? {}),
  };

  return {
    html: sanitized,
    fields: { ru, uz },
    model: vision.model,
    generatedAt: new Date().toISOString(),
  };
}

export async function generateClipperDesignPrompt(
  captured: CapturedBlockData,
): Promise<{ designPrompt: string; model: string }> {
  const settings = await getSettings();
  const { systemPrompt, userPrompt } = buildClipperDesignPrompt(captured);

  const vision = await runVisionTask(settings, {
    systemPrompt,
    prompt: userPrompt,
    frames: captured.frames.map((dataUrl, i) => ({
      dataUrl,
      label:
        captured.frames.length > 1
          ? `Фаза движения ${i + 1} из ${captured.frames.length}`
          : "Основной снимок блока",
    })),
    jsonMode: false,
    temperature: 0.3,
    maxOutputTokens: 4096,
  });

  return {
    designPrompt: stripCodeFences(vision.text),
    model: vision.model,
  };
}
