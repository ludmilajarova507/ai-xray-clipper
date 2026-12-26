import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODELS,
  type GeminiModel,
} from "./types/ai";
import type { CapturedBlockData } from "./types/clipper";
import {
  DEFAULT_SETTINGS,
  type ExtensionSettings,
  type PendingSidePanelAction,
} from "./types/storage";
import type { ChatMessage, XRayResult } from "./types/xray";
import { normalizeCmsUrl, normalizeDomain, normalizeUrlForCache } from "./utils/url";

const SETTINGS_KEY = "settings";
const CHAT_HISTORY_KEY = "chatHistoryByUrl";
const XRAY_CACHE_KEY = "xrayCacheByUrl";
const PENDING_ACTION_KEY = "pendingSidePanelAction";
const LAST_BLOCK_KEY = "lastCapturedBlock";

const MAX_CHAT_URLS = 40;
const MAX_XRAY_URLS = 30;
const FALLBACK_PREFIX = "aixray-local:";

function hasChromeStorage(): boolean {
  return typeof chrome !== "undefined" && Boolean(chrome.storage?.local);
}

async function readKey<T>(key: string): Promise<T | undefined> {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(key);
    return result[key] as T | undefined;
  }
  try {
    const raw = localStorage.getItem(`${FALLBACK_PREFIX}${key}`);
    if (!raw) return undefined;
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

async function writeKey<T>(key: string, value: T): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [key]: value });
    return;
  }
  try {
    localStorage.setItem(`${FALLBACK_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // ignore storage quota errors in dev preview
  }
}

async function removeKey(key: string): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.remove(key);
    return;
  }
  try {
    localStorage.removeItem(`${FALLBACK_PREFIX}${key}`);
  } catch {
    // ignore
  }
}

function mergeSettings(raw: Partial<ExtensionSettings> | undefined): ExtensionSettings {
  const merged: ExtensionSettings = {
    ...DEFAULT_SETTINGS,
    ...(raw ?? {}),
  };

  merged.theme = merged.theme === "dark" ? "dark" : "light";
  merged.providerMode =
    merged.providerMode === "gemini" || merged.providerMode === "groq"
      ? merged.providerMode
      : "auto";
  merged.geminiModel = GEMINI_MODELS.includes(merged.geminiModel as GeminiModel)
    ? (merged.geminiModel as GeminiModel)
    : DEFAULT_GEMINI_MODEL;
  merged.defaultTranslateLang =
    merged.defaultTranslateLang === "UZ" || merged.defaultTranslateLang === "EN"
      ? merged.defaultTranslateLang
      : "RU";
  merged.geminiApiKey = typeof merged.geminiApiKey === "string" ? merged.geminiApiKey.trim() : "";
  merged.groqApiKey = typeof merged.groqApiKey === "string" ? merged.groqApiKey.trim() : "";
  merged.cmsToken = typeof merged.cmsToken === "string" ? merged.cmsToken.trim() : "";
  merged.cmsUrl = normalizeCmsUrl(typeof merged.cmsUrl === "string" ? merged.cmsUrl : "");
  merged.selectionMenuEnabled = Boolean(merged.selectionMenuEnabled);
  merged.disabledDomains = Array.isArray(merged.disabledDomains)
    ? Array.from(new Set(merged.disabledDomains.map(normalizeDomain).filter(Boolean)))
    : [];

  return merged;
}

export async function getSettings(): Promise<ExtensionSettings> {
  const raw = await readKey<Partial<ExtensionSettings>>(SETTINGS_KEY);
  return mergeSettings(raw);
}

export async function saveSettings(
  patch: Partial<ExtensionSettings>,
): Promise<ExtensionSettings> {
  const current = await getSettings();
  const next = mergeSettings({ ...current, ...patch });
  await writeKey(SETTINGS_KEY, next);
  return next;
}

export function isDomainMenuEnabled(
  settings: ExtensionSettings,
  domain: string,
): boolean {
  if (!settings.selectionMenuEnabled) return false;
  const normalized = normalizeDomain(domain);
  if (!normalized) return settings.selectionMenuEnabled;
  return !settings.disabledDomains.includes(normalized);
}

export async function setDomainMenuEnabled(
  domain: string,
  enabled: boolean,
): Promise<ExtensionSettings> {
  const normalized = normalizeDomain(domain);
  const current = await getSettings();
  if (!normalized) return current;

  const nextSet = new Set(current.disabledDomains);
  if (enabled) {
    nextSet.delete(normalized);
  } else {
    nextSet.add(normalized);
  }
  return saveSettings({ disabledDomains: Array.from(nextSet).sort() });
}

function trimMap<T>(record: Record<string, T>, maxEntries: number): Record<string, T> {
  const keys = Object.keys(record);
  if (keys.length <= maxEntries) return record;
  const keep = keys.slice(keys.length - maxEntries);
  const trimmed: Record<string, T> = {};
  for (const k of keep) {
    trimmed[k] = record[k];
  }
  return trimmed;
}

export async function getChatHistory(url: string): Promise<ChatMessage[]> {
  const key = normalizeUrlForCache(url);
  const map = (await readKey<Record<string, ChatMessage[]>>(CHAT_HISTORY_KEY)) ?? {};
  return Array.isArray(map[key]) ? map[key] : [];
}

export async function saveChatHistory(
  url: string,
  messages: ChatMessage[],
): Promise<void> {
  const key = normalizeUrlForCache(url);
  const map = (await readKey<Record<string, ChatMessage[]>>(CHAT_HISTORY_KEY)) ?? {};
  if (messages.length === 0) {
    delete map[key];
  } else {
    delete map[key];
    map[key] = messages.slice(-80);
  }
  await writeKey(CHAT_HISTORY_KEY, trimMap(map, MAX_CHAT_URLS));
}

export async function getXRayCache(url: string): Promise<XRayResult | null> {
  const key = normalizeUrlForCache(url);
  const map = (await readKey<Record<string, XRayResult>>(XRAY_CACHE_KEY)) ?? {};
  return map[key] ?? null;
}

export async function saveXRayCache(
  url: string,
  result: XRayResult,
): Promise<void> {
  const key = normalizeUrlForCache(url);
  const map = (await readKey<Record<string, XRayResult>>(XRAY_CACHE_KEY)) ?? {};
  delete map[key];
  map[key] = result;
  await writeKey(XRAY_CACHE_KEY, trimMap(map, MAX_XRAY_URLS));
}

export async function setPendingSidePanelAction(
  action: PendingSidePanelAction | null,
): Promise<void> {
  if (!action) {
    await removeKey(PENDING_ACTION_KEY);
    return;
  }
  await writeKey(PENDING_ACTION_KEY, action);
}

export async function consumePendingSidePanelAction(): Promise<PendingSidePanelAction | null> {
  const action = await readKey<PendingSidePanelAction>(PENDING_ACTION_KEY);
  if (action) {
    await removeKey(PENDING_ACTION_KEY);
  }
  return action ?? null;
}

export async function getLastCapturedBlock(): Promise<CapturedBlockData | null> {
  const block = await readKey<CapturedBlockData>(LAST_BLOCK_KEY);
  return block ?? null;
}

export async function saveLastCapturedBlock(
  captured: CapturedBlockData | null,
): Promise<void> {
  if (!captured) {
    await removeKey(LAST_BLOCK_KEY);
    return;
  }
  await writeKey(LAST_BLOCK_KEY, captured);
}
