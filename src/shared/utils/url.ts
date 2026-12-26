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
  if (!url || !url.trim()) return "новая вкладка";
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
