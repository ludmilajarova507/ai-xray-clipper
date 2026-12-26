const RESTRICTED_PREFIXES = [
  "chrome://",
  "chrome-extension://",
  "edge://",
  "about:",
  "devtools://",
  "view-source:",
  "brave://",
  "opera://",
];

const RESTRICTED_HOSTS = [
  "chromewebstore.google.com",
  "chrome.google.com",
];

export function isRestrictedUrl(url?: string): boolean {
  if (!url || !url.trim()) return true;
  const trimmed = url.trim().toLowerCase();

  if (RESTRICTED_PREFIXES.some((prefix) => trimmed.startsWith(prefix))) {
    return true;
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return true;
    }
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
    if (RESTRICTED_HOSTS.includes(host)) {
      if (host === "chrome.google.com") {
        return parsed.pathname.startsWith("/webstore");
      }
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

export function extractDomain(url?: string): string {
  if (!url || !url.trim()) return "неизвестно";
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "chrome:" || parsed.protocol === "edge:") {
      return `${parsed.protocol}//${parsed.hostname}`;
    }
    return parsed.hostname.replace(/^www\./i, "") || parsed.protocol;
  } catch {
    return "неизвестно";
  }
}

export function normalizeDomain(domain: string): string {
  return domain.trim().toLowerCase().replace(/^www\./, "");
}

export function normalizeUrlForCache(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    const pathname =
      parsed.pathname.length > 1
        ? parsed.pathname.replace(/\/+$/, "")
        : parsed.pathname;
    return `${parsed.origin}${pathname}${parsed.search}`;
  } catch {
    return url.split("#")[0].trim();
  }
}

export function normalizeCmsUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return "http://localhost:3000";
  const withoutTrailing = trimmed.replace(/\/+$/, "");
  try {
    const parsed = new URL(withoutTrailing);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "http://localhost:3000";
    }
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
  } catch {
    return withoutTrailing;
  }
}

export function isValidHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}
