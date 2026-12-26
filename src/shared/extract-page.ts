import type { PageContentPayload } from "./types/xray";
import { extractDomain } from "./utils/url";

const NOISE_SELECTORS = [
  "script",
  "style",
  "noscript",
  "template",
  "svg",
  "iframe",
  "canvas",
  "audio",
  "video",
  "form",
  "[hidden]",
  "[aria-hidden='true']",
  "[data-aixray-host]",
  "nav",
  "footer",
  "aside",
  "ins.adsbygoogle",
  "[data-ad]",
  "[role='banner']",
  "[role='navigation']",
  "[role='contentinfo']",
  "[class*='cookie' i]",
  "[id*='cookie' i]",
  "[class*='consent' i]",
  "[id*='consent' i]",
  "[class*='ad-' i]",
  "[class*='ads-' i]",
  "[class*='advert' i]",
  "[id*='ad-' i]",
].join(",");

const PRICE_REGEX =
  /(?:[$€£₽]\s?\d[\d\s.,]{0,14}|\d[\d\s.,]{0,14}\s?(?:сум|сумов|so'm|som|UZS|руб\.?|₽|USD|EUR|\$|€|%))/gi;

const MAX_TEXT_LENGTH = 24000;

function normalizeWhitespace(text: string): string {
  return text.replace(/\u00a0/g, " ").replace(/[ \t\r\f]+/g, " ").trim();
}

function tableToMarkdown(table: HTMLTableElement): string {
  const rows = Array.from(table.querySelectorAll("tr"));
  const lines: string[] = [];

  for (let i = 0; i < rows.length; i++) {
    const cells = Array.from(rows[i].querySelectorAll("th, td"))
      .map((cell) => normalizeWhitespace(cell.textContent ?? "").replace(/\|/g, "\\|"))
      .filter((c) => c.length > 0);
    if (cells.length === 0) continue;
    lines.push(`| ${cells.join(" | ")} |`);
    if (i === 0 && rows[i].querySelectorAll("th").length > 0) {
      lines.push(`| ${cells.map(() => "---").join(" | ")} |`);
    }
  }

  return lines.join("\n");
}

function extractPrices(text: string): string[] {
  const matches = text.match(PRICE_REGEX) ?? [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of matches) {
    const cleaned = normalizeWhitespace(raw);
    if (cleaned.length < 2 || cleaned.length > 32) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= 30) break;
  }

  return result;
}

export function extractPageContentFromDocument(doc: Document): PageContentPayload {
  const url = doc.location?.href ?? "";
  const title = normalizeWhitespace(doc.title ?? "") || "Без заголовка";
  const domain = extractDomain(url);
  const lang = (doc.documentElement?.lang || "ru").slice(0, 8);

  const preferred = doc.querySelector("main, article, [role='main']");
  const sourceRoot =
    preferred && (preferred.textContent?.trim().length ?? 0) >= 250
      ? preferred
      : doc.body;

  if (!sourceRoot) {
    return {
      url,
      title,
      domain,
      lang,
      text: "",
      prices: [],
      tablesCount: 0,
      wordCount: 0,
      extractedAt: new Date().toISOString(),
    };
  }

  const clone = sourceRoot.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(NOISE_SELECTORS).forEach((el) => el.remove());

  const blocks: string[] = [];
  const visitedTables = new WeakSet<Element>();
  let tablesCount = 0;

  const blockTags = new Set([
    "H1",
    "H2",
    "H3",
    "H4",
    "H5",
    "H6",
    "P",
    "LI",
    "BLOCKQUOTE",
    "PRE",
    "TABLE",
    "DT",
    "DD",
  ]);

  const walk = (node: Element) => {
    if (visitedTables.has(node)) return;
    const tag = node.tagName.toUpperCase();

    if (tag === "TABLE") {
      visitedTables.add(node);
      const md = tableToMarkdown(node as HTMLTableElement);
      if (md) {
        tablesCount++;
        blocks.push(md);
      }
      return;
    }

    if (blockTags.has(tag)) {
      const txt = normalizeWhitespace(node.textContent ?? "");
      if (!txt) return;

      if (/^H[1-6]$/.test(tag)) {
        const level = Number(tag[1]);
        blocks.push(`${"#".repeat(level)} ${txt}`);
      } else if (tag === "LI") {
        blocks.push(`- ${txt}`);
      } else {
        blocks.push(txt);
      }
      return;
    }

    const children = Array.from(node.children);
    if (children.length === 0) {
      const txt = normalizeWhitespace(node.textContent ?? "");
      if (txt.length >= 20) {
        blocks.push(txt);
      }
      return;
    }

    // Handle direct meaningful text nodes mixed with inline elements
    let hasBlockChild = false;
    for (const child of children) {
      if (
        blockTags.has(child.tagName.toUpperCase()) ||
        ["DIV", "SECTION", "ARTICLE", "UL", "OL", "HEADER"].includes(
          child.tagName.toUpperCase(),
        )
      ) {
        hasBlockChild = true;
        break;
      }
    }

    if (!hasBlockChild) {
      const txt = normalizeWhitespace(node.textContent ?? "");
      if (txt.length >= 16) {
        blocks.push(txt);
      }
      return;
    }

    for (const child of children) {
      walk(child);
    }
  };

  walk(clone);

  // Deduplicate adjacent identical lines and join neatly
  const deduped: string[] = [];
  for (const block of blocks) {
    if (deduped.length > 0 && deduped[deduped.length - 1] === block) continue;
    deduped.push(block);
  }

  let text = deduped.join("\n\n").trim();
  if (!text) {
    text = normalizeWhitespace(clone.textContent ?? "");
  }
  if (text.length > MAX_TEXT_LENGTH) {
    text = text.slice(0, MAX_TEXT_LENGTH);
  }

  const prices = extractPrices(text);
  const wordCount = text ? text.split(/\s+/).filter(Boolean).length : 0;

  return {
    url,
    title,
    domain,
    lang,
    text,
    prices,
    tablesCount,
    wordCount,
    extractedAt: new Date().toISOString(),
  };
}
