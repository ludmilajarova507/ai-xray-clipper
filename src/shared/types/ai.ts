export type ProviderMode = "auto" | "gemini" | "groq";
export type ProviderId = "gemini" | "groq";
export const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-4-hydrogen",
  "gemini-3.1-flash-lite",
] as const;
export type GeminiModel = (typeof GEMINI_MODELS)[number];
export const DEFAULT_GEMINI_MODEL: GeminiModel = "gemini-3.5-flash-lite";
export const GROQ_MODEL = "openai/gpt-oss-120b" as const;

export type TranslateLang = "RU" | "UZ" | "EN";
export type SelectionAction = "explain" | "translate" | "catch" | "chat";

export interface LlmMessage {
  role: "user" | "assistant";
  content: string;
}

export interface TextCompletionRequest {
  systemPrompt?: string;
  messages: LlmMessage[];
  temperature?: number;
  maxOutputTokens?: number;
  jsonMode?: boolean;
}

export interface TextCompletionResult {
  text: string;
  provider: ProviderId;
  model: string;
  fallbackUsed: boolean;
  fallbackReason?: string;
}

export interface VisionImageFrame {
  dataUrl: string;
  label?: string;
}

export interface VisionCompletionRequest {
  systemPrompt?: string;
  prompt: string;
  frames: VisionImageFrame[];
  temperature?: number;
  maxOutputTokens?: number;
  jsonMode?: boolean;
}

export interface VisionCompletionResult {
  text: string;
  provider: "gemini";
  model: GeminiModel;
}

export interface ProviderKeyTestResult {
  ok: boolean;
  provider: ProviderId;
  model: string;
  latencyMs: number;
  error?: string;
}

export class VisionRequiredError extends Error {
  readonly code = "VISION_REQUIRED_ERROR" as const;
  readonly retryable: boolean;

  constructor(message: string, retryable = true) {
    super(message);
    this.name = "VisionRequiredError";
    this.retryable = retryable;
  }
}
