import { describe, expect, it } from "vitest";
import type { CompareResult } from "../../src/shared/types/compare";
import {
  compareResultToCsv,
  compareResultToMarkdown,
} from "../../src/shared/utils/export";
import {
  extractDomain,
  isRestrictedUrl,
  normalizeCmsUrl,
  normalizeUrlForCache,
} from "../../src/shared/utils/url";

describe("url utils", () => {
  it("detects restricted browser URLs accurately", () => {
    expect(isRestrictedUrl("")).toBe(true);
    expect(isRestrictedUrl("chrome://extensions")).toBe(true);
    expect(isRestrictedUrl("chrome://newtab/")).toBe(true);
    expect(isRestrictedUrl("edge://settings")).toBe(true);
    expect(isRestrictedUrl("about:blank")).toBe(true);
    expect(isRestrictedUrl("chrome-extension://abcdef/sidepanel.html")).toBe(true);
    expect(isRestrictedUrl("https://chromewebstore.google.com/detail/foo")).toBe(true);
    expect(isRestrictedUrl("https://chrome.google.com/webstore/category/extensions")).toBe(true);

    expect(isRestrictedUrl("https://example.com/pricing")).toBe(false);
    expect(isRestrictedUrl("http://localhost:3000/editor")).toBe(false);
    expect(isRestrictedUrl("https://chrome.google.com/docs")).toBe(false);
  });

  it("normalizes URLs, domains and CMS base URL", () => {
    expect(normalizeUrlForCache("https://example.com/page/#section")).toBe(
      "https://example.com/page",
    );
    expect(extractDomain("https://www.cloudoffice.uz/tariffs")).toBe("cloudoffice.uz");
    expect(normalizeCmsUrl("https://my-cms.vercel.app///")).toBe(
      "https://my-cms.vercel.app",
    );
    expect(normalizeCmsUrl("")).toBe("http://localhost:3000");
  });
});

describe("compare exporters", () => {
  const sample: CompareResult = {
    goal: "максимум выгоды до 5 млн сум",
    columns: [
      { tabId: 1, title: "План Старт", domain: "a.example", url: "https://a.example" },
      { tabId: 2, title: "План Про", domain: "b.example", url: "https://b.example" },
    ],
    rows: [
      {
        criterion: "Цена в месяц",
        values: ["390 000 сум", "490 000 сум"],
        bestIndex: 0,
      },
      {
        criterion: "Хранилище",
        values: ["10 ГБ", '50 ГБ "SSD"'],
        bestIndex: 1,
        note: "Выгоднее на ГБ",
      },
    ],
    verdict: "План Про выгоднее при большом объёме данных.",
    provider: "gemini",
    model: "gemini-3.5-flash-lite",
    createdAt: "2026-12-26T10:00:00.000Z",
  };

  it("exports Markdown with best-value star and verdict", () => {
    const md = compareResultToMarkdown(sample);
    expect(md).toContain("# Сравнение вкладок");
    expect(md).toContain("**390 000 сум ★**");
    expect(md).toContain("План Про выгоднее при большом объёме данных.");
    expect(md).toContain("[План Старт (a.example)](https://a.example)");
  });

  it("exports CSV with UTF-8 BOM and properly escaped quotes", () => {
    const csv = compareResultToCsv(sample);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"50 ГБ ""SSD"""');
    expect(csv).toContain('"Итоговый вердикт"');
  });
});
