import type { ProviderId } from "./ai";

export interface TabSummary {
  id: number;
  title: string;
  url: string;
  domain: string;
  favIconUrl?: string;
  restricted: boolean;
  reason?: string;
}

export interface CompareCriterionRow {
  criterion: string;
  values: string[];
  bestIndex: number | null;
  note?: string;
}

export interface CompareColumn {
  tabId: number;
  title: string;
  domain: string;
  url: string;
}

export interface CompareResult {
  goal: string;
  columns: CompareColumn[];
  rows: CompareCriterionRow[];
  verdict: string;
  provider: ProviderId;
  model: string;
  fallbackUsed?: boolean;
  createdAt: string;
}
