import type { ProviderId } from "./ai";

export type RiskLevel = "high" | "medium" | "low";

export interface PageContentPayload {
  url: string;
  title: string;
  domain: string;
  lang: string;
  text: string;
  prices: string[];
  tablesCount: number;
  wordCount: number;
  extractedAt: string;
}

export interface XRayFact {
  label: string;
  value: string;
  quote: string;
}

export interface XRayRisk {
  id: string;
  level: RiskLevel;
  title: string;
  explanation: string;
  quote: string;
}

export interface XRayResult {
  url: string;
  title: string;
  pageType: string;
  summary: string;
  facts: XRayFact[];
  risks: XRayRisk[];
  provider: ProviderId;
  model: string;
  fallbackUsed?: boolean;
  analyzedAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  quotes?: string[];
  provider?: string;
  createdAt: string;
}
