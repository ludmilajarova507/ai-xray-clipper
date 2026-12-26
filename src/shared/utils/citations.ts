const CITATION_REGEX = /\[\[(?:quote|цитата)\s*:\s*([^\]]+)\]\]/gi;

function cleanQuoteText(raw: string): string {
  return raw
    .trim()
    .replace(/^[«"'“„]+/, "")
    .replace(/[»"'”"]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseCitationsFromText(raw: string): {
  cleanText: string;
  quotes: string[];
} {
  const quotes: string[] = [];
  const seen = new Set<string>();

  const stripped = raw.replace(CITATION_REGEX, (_match, inner: string) => {
    const cleaned = cleanQuoteText(inner);
    if (cleaned.length >= 6) {
      const key = cleaned.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        quotes.push(cleaned);
      }
    }
    return "";
  });

  const cleanText = stripped
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { cleanText, quotes };
}

export function stripIncompleteCitationTag(raw: string): string {
  const { cleanText } = parseCitationsFromText(raw);
  return cleanText.replace(/\[\[(?:quote|цитата)\s*:[^\]]*$/i, "").trimEnd();
}
