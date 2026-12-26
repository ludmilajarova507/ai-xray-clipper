import { getSettings } from "../shared/storage";
import type {
  CompareColumn,
  CompareCriterionRow,
  CompareResult,
  TabSummary,
} from "../shared/types/compare";
import type { PageContentPayload } from "../shared/types/xray";
import { extractDomain, isRestrictedUrl } from "../shared/utils/url";
import { extractJsonFromText } from "./llm/json-parse";
import { buildComparePrompt } from "./llm/prompts";
import { runTextCompletion } from "./llm/router";

function getRestrictedReason(url?: string): string {
  if (!url || !url.trim() || url.startsWith("about:blank") || url.startsWith("chrome://newtab")) {
    return "Пустая вкладка";
  }
  const lower = url.toLowerCase();
  if (lower.includes("chromewebstore.google.com") || lower.includes("chrome.google.com/webstore")) {
    return "Chrome Web Store";
  }
  return "Системная страница браузера";
}

export async function getWindowTabsSummary(): Promise<TabSummary[]> {
  let tabs = await chrome.tabs.query({ currentWindow: true });
  const extOrigin = chrome.runtime.getURL("");
  const allExtensionPages =
    tabs.length > 0 && tabs.every((t) => (t.url ?? "").startsWith(extOrigin));
  if (allExtensionPages) {
    tabs = await chrome.tabs.query({ windowType: "normal" });
  }
  return tabs
    .filter((tab): tab is chrome.tabs.Tab & { id: number } => tab.id !== undefined)
    .map((tab) => {
      const url = tab.url ?? "";
      const restricted = isRestrictedUrl(url);
      const domain = extractDomain(url);
      return {
        id: tab.id,
        title: tab.title?.trim() || domain,
        url,
        domain,
        favIconUrl:
          tab.favIconUrl && /^https?:\/\//i.test(tab.favIconUrl)
            ? tab.favIconUrl
            : undefined,
        restricted,
        reason: restricted ? getRestrictedReason(url) : undefined,
      };
    });
}

/**
 * Self-contained DOM extractor executed inside target tabs via chrome.scripting.executeScript.
 * Must NOT reference any external imports or outer-scope variables.
 */
function injectedExtractPage(): PageContentPayload {
  const normalize = (value: string): string =>
    value.replace(/\u00a0/g, " ").replace(/[ \t\r\f]+/g, " ").trim();

  const url = window.location.href;
  const title = normalize(document.title ?? "") || "Без заголовка";
  let domain = url;
  try {
    domain = new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    domain = url;
  }

  const preferred = document.querySelector("main, article, [role='main']");
  const sourceRoot =
    preferred && (preferred.textContent?.trim().length ?? 0) >= 250
      ? preferred
      : document.body;

  if (!sourceRoot) {
    return {
      url,
      title,
      domain,
      lang: (document.documentElement?.lang || "ru").slice(0, 8),
      text: "",
      prices: [],
      tablesCount: 0,
      wordCount: 0,
      extractedAt: new Date().toISOString(),
    };
  }

  const clone = sourceRoot.cloneNode(true) as HTMLElement;
  const noise = [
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

  clone.querySelectorAll(noise).forEach((el) => el.remove());

  const blocks: string[] = [];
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
  let tablesCount = 0;

  const walk = (node: Element) => {
    const tag = node.tagName.toUpperCase();
    if (tag === "TABLE") {
      const rows = Array.from(node.querySelectorAll("tr"));
      const lines: string[] = [];
      for (let i = 0; i < rows.length; i++) {
        const cells = Array.from(rows[i].querySelectorAll("th, td"))
          .map((c) => normalize(c.textContent ?? "").replace(/\|/g, "\\|"))
          .filter(Boolean);
        if (cells.length === 0) continue;
        lines.push(`| ${cells.join(" | ")} |`);
      }
      if (lines.length > 0) {
        tablesCount++;
        blocks.push(lines.join("\n"));
      }
      return;
    }

    if (blockTags.has(tag)) {
      const txt = normalize(node.textContent ?? "");
      if (!txt) return;
      if (/^H[1-6]$/.test(tag)) {
        blocks.push(`${"#".repeat(Number(tag[1]))} ${txt}`);
      } else if (tag === "LI") {
        blocks.push(`- ${txt}`);
      } else {
        blocks.push(txt);
      }
      return;
    }

    const children = Array.from(node.children);
    if (children.length === 0) {
      const txt = normalize(node.textContent ?? "");
      if (txt.length >= 20) blocks.push(txt);
      return;
    }

    let hasBlock = false;
    for (const child of children) {
      const ct = child.tagName.toUpperCase();
      if (
        blockTags.has(ct) ||
        ct === "DIV" ||
        ct === "SECTION" ||
        ct === "ARTICLE" ||
        ct === "UL" ||
        ct === "OL"
      ) {
        hasBlock = true;
        break;
      }
    }

    if (!hasBlock) {
      const txt = normalize(node.textContent ?? "");
      if (txt.length >= 16) blocks.push(txt);
      return;
    }

    for (const child of children) {
      walk(child);
    }
  };

  walk(clone);

  let text = blocks.join("\n\n").trim();
  if (!text) {
    text = normalize(clone.textContent ?? "");
  }
  if (text.length > 10000) {
    text = text.slice(0, 10000);
  }

  const priceRegex =
    /(?:[$€£₽]\s?\d[\d\s.,]{0,14}|\d[\d\s.,]{0,14}\s?(?:сум|сумов|so'm|som|UZS|руб\.?|₽|USD|EUR|\$|€|%))/gi;
  const priceMatches = text.match(priceRegex) ?? [];
  const seen = new Set<string>();
  const prices: string[] = [];
  for (const raw of priceMatches) {
    const clean = normalize(raw);
    const key = clean.toLowerCase();
    if (clean.length >= 2 && clean.length <= 32 && !seen.has(key)) {
      seen.add(key);
      prices.push(clean);
      if (prices.length >= 20) break;
    }
  }

  return {
    url,
    title,
    domain,
    lang: (document.documentElement?.lang || "ru").slice(0, 8),
    text,
    prices,
    tablesCount,
    wordCount: text ? text.split(/\s+/).filter(Boolean).length : 0,
    extractedAt: new Date().toISOString(),
  };
}

interface RawCompareJson {
  rows?: Array<{
    criterion?: string;
    values?: string[];
    bestIndex?: number | null;
    note?: string;
  }>;
  verdict?: string;
}

export async function compareSelectedTabs(
  tabIds: number[],
  goal?: string,
): Promise<{ ok: true; result: CompareResult; warnings: string[] }> {
  const uniqueIds = Array.from(new Set(tabIds));
  if (uniqueIds.length < 2 || uniqueIds.length > 5) {
    throw new Error("Выберите от 2 до 5 открытых вкладок для сравнения.");
  }

  const validTabs: Array<{ id: number; title: string; url: string; domain: string }> = [];
  const warnings: string[] = [];

  for (const id of uniqueIds) {
    try {
      const tab = await chrome.tabs.get(id);
      if (!tab.url || isRestrictedUrl(tab.url)) {
        warnings.push(`Вкладка «${tab.title || id}» защищена и пропущена.`);
        continue;
      }
      validTabs.push({
        id,
        title: tab.title?.trim() || extractDomain(tab.url),
        url: tab.url,
        domain: extractDomain(tab.url),
      });
    } catch {
      warnings.push(`Не удалось получить доступ к вкладке #${id}.`);
    }
  }

  if (validTabs.length < 2) {
    throw new Error(
      "Для сравнения нужно минимум 2 доступные веб-страницы (не системные вкладки).",
    );
  }

  const settled = await Promise.allSettled(
    validTabs.map((tab) =>
      chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: injectedExtractPage,
      }),
    ),
  );

  const columns: CompareColumn[] = [];
  const pages: PageContentPayload[] = [];

  settled.forEach((outcome, idx) => {
    const tab = validTabs[idx];
    if (outcome.status === "rejected") {
      warnings.push(`Не удалось прочитать «${tab.title}» (${tab.domain}).`);
      return;
    }
    const payload = outcome.value?.[0]?.result as PageContentPayload | undefined;
    if (!payload || !payload.text.trim()) {
      warnings.push(`На вкладке «${tab.title}» не найден текст для сравнения.`);
      return;
    }
    columns.push({
      tabId: tab.id,
      title: tab.title,
      domain: tab.domain,
      url: tab.url,
    });
    pages.push(payload);
  });

  if (pages.length < 2) {
    throw new Error(
      "Удалось извлечь текст менее чем с 2 вкладок. Попробуйте обновить вкладки и повторить.",
    );
  }

  const settings = await getSettings();
  const { systemPrompt, userPrompt } = buildComparePrompt(pages, goal);
  const completion = await runTextCompletion(settings, {
    systemPrompt,
    messages: [{ role: "user", content: userPrompt }],
    jsonMode: true,
    temperature: 0.2,
    maxOutputTokens: 3072,
  });

  const parsed = extractJsonFromText<RawCompareJson>(completion.text);
  const rows: CompareCriterionRow[] = Array.isArray(parsed.rows)
    ? parsed.rows
        .filter((r) => r && r.criterion)
        .map((r) => {
          const rawValues = Array.isArray(r.values) ? r.values : [];
          const normalizedValues = columns.map((_, i) =>
            String(rawValues[i] ?? "не указано").trim() || "не указано",
          );
          const best =
            typeof r.bestIndex === "number" &&
            Number.isInteger(r.bestIndex) &&
            r.bestIndex >= 0 &&
            r.bestIndex < columns.length
              ? r.bestIndex
              : null;

          return {
            criterion: String(r.criterion ?? "").trim(),
            values: normalizedValues,
            bestIndex: best,
            note: typeof r.note === "string" && r.note.trim() ? r.note.trim() : undefined,
          };
        })
    : [];

  const result: CompareResult = {
    goal: goal?.trim() ?? "",
    columns,
    rows,
    verdict:
      String(parsed.verdict ?? "").trim() ||
      "Сравнение выполнено — изучите ключевые отличия в таблице ниже.",
    provider: completion.provider,
    model: completion.model,
    fallbackUsed: completion.fallbackUsed,
    createdAt: new Date().toISOString(),
  };

  return { ok: true, result, warnings };
}
