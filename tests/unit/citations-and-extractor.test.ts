// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { extractPageContentFromDocument } from "../../src/shared/extract-page";
import {
  parseCitationsFromText,
  stripIncompleteCitationTag,
} from "../../src/shared/utils/citations";

describe("citations parser", () => {
  it("extracts and deduplicates [[quote:...]] and [[цитата:...]] markers", () => {
    const raw = `Ответ по договору.
[[quote: «Автоматическое продление на 12 месяцев»]]
[[цитата: Автоматическое продление на 12 месяцев]]
[[quote: Комиссия за возврат составляет 15%]]`;

    const parsed = parseCitationsFromText(raw);
    expect(parsed.cleanText).toBe("Ответ по договору.");
    expect(parsed.quotes).toEqual([
      "Автоматическое продление на 12 месяцев",
      "Комиссия за возврат составляет 15%",
    ]);
  });

  it("hides incomplete trailing citation tag during streaming", () => {
    const streaming = "Оплата за год выгоднее.[[quote: Стоимость тарифа";
    expect(stripIncompleteCitationTag(streaming)).toBe("Оплата за год выгоднее.");
  });
});

describe("extractPageContentFromDocument", () => {
  it("removes noise and preserves headings, lists, prices and markdown tables", () => {
    document.title = "Тарифы Бизнес";
    document.body.innerHTML = `
      <nav>Навигация меню</nav>
      <div class="cookie-banner">Примите cookies</div>
      <div class="ad-container">Рекламный баннер</div>
      <main>
        <h1>Тариф «Бизнес Про»</h1>
        <p>Базовая стоимость составляет 490 000 сум в месяц, либо $99 за корпоративный пакет. Включает поддержку 24/7 и резервное копирование всех рабочих данных компании с высокой надёжностью.</p>
        <ul>
          <li>До 10 пользователей в команде</li>
          <li>50 ГБ облачного хранилища</li>
        </ul>
        <table>
          <thead><tr><th>Параметр</th><th>Значение</th></tr></thead>
          <tbody><tr><td>SLA</td><td>99,5%</td></tr></tbody>
        </table>
      </main>
      <script>window.__evil = true;</script>
      <style>.x { color: red; }</style>
      <footer>Подвал сайта</footer>
    `;

    const payload = extractPageContentFromDocument(document);
    expect(payload.title).toBe("Тарифы Бизнес");
    expect(payload.text).toContain("# Тариф «Бизнес Про»");
    expect(payload.text).toContain("- До 10 пользователей в команде");
    expect(payload.text).toContain("| SLA | 99,5% |");
    expect(payload.tablesCount).toBe(1);
    expect(payload.prices.some((p) => p.includes("490 000"))).toBe(true);
    expect(payload.prices.some((p) => p.includes("$99"))).toBe(true);

    expect(payload.text).not.toContain("Примите cookies");
    expect(payload.text).not.toContain("Рекламный баннер");
    expect(payload.text).not.toContain("window.__evil");
    expect(payload.text).not.toContain("Навигация меню");
    expect(payload.text).not.toContain("Подвал сайта");
  });
});
