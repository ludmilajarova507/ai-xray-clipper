import fs from "node:fs";
import path from "node:path";
import { chromium, expect, test, type BrowserContext, type Page } from "@playwright/test";
import { startFixtureServer, type FixtureServer } from "./fixture-server";

const DIST_PATH = path.resolve(process.cwd(), "dist");
const EXACT_CLAUSE =
  "Автоматическое продление договора на 12 месяцев происходит без дополнительного уведомления.";

let fixture: FixtureServer;
let context: BrowserContext;
let extensionId = "";
let capturedVisionFramesCount = 0;

function makeGeneratedBlockHtml(baseUrl: string): string {
  return `<section class="cb-block-dark-e2e">
  <style>
    .cb-block-dark-e2e {
      background: linear-gradient(180deg, #0b1120 0%, #0f172a 100%);
      color: #f1f5f9;
      padding: 40px 28px;
      font-family: Inter, system-ui, sans-serif;
    }
    .cb-block-dark-e2e .cb-tabs { display: flex; gap: 8px; margin-bottom: 16px; }
    .cb-block-dark-e2e .cb-tab {
      border: 1px solid rgba(148,163,184,0.3);
      background: transparent;
      color: #cbd5e1;
      padding: 8px 14px;
      border-radius: 8px;
      cursor: pointer;
    }
    .cb-block-dark-e2e .cb-tab[aria-selected="true"] {
      background: #14b8a6;
      color: #042f2e;
      border-color: #14b8a6;
    }
    .cb-block-dark-e2e .cb-panel[hidden] { display: none; }
    .cb-block-dark-e2e img { width: 100%; height: 120px; object-fit: cover; border-radius: 8px; background: linear-gradient(135deg,#0f766e,#0f172a); }
  </style>
  <h2 data-field="title">Платформа автоматизации</h2>
  <div class="cb-tabs" role="tablist">
    <button type="button" class="cb-tab" data-tab="overview" aria-selected="true">Обзор</button>
    <button type="button" class="cb-tab" data-tab="details" aria-selected="false">Детали</button>
  </div>
  <div class="cb-panel" data-panel="overview">
    <img referrerpolicy="no-referrer" src="${baseUrl}/assets/card.svg" alt="Аналитика" />
    <p data-field="overview_text">Панель обзора активна.</p>
  </div>
  <div class="cb-panel" data-panel="details" hidden>
    <p data-field="details_text">Детальные анимации и метрики открыты.</p>
  </div>
  <script>
    (function () {
      var root = document.currentScript.parentElement;
      var tabs = root.querySelectorAll(".cb-tab");
      var panels = root.querySelectorAll(".cb-panel");
      tabs.forEach(function (btn) {
        btn.addEventListener("click", function () {
          var key = btn.getAttribute("data-tab");
          tabs.forEach(function (t) {
            t.setAttribute("aria-selected", t === btn ? "true" : "false");
          });
          panels.forEach(function (p) {
            if (p.getAttribute("data-panel") === key) {
              p.removeAttribute("hidden");
            } else {
              p.setAttribute("hidden", "");
            }
          });
        });
      });
    })();
  </script>
</section>`;
}

function buildGeminiMockResponse(url: string, bodyText: string): {
  status: number;
  contentType: string;
  body: string;
} {
  if (url.includes(":streamGenerateContent")) {
    const chunks = [
      "По договору действует ",
      "автопродление на 12 месяцев.\n",
      `[[quote: ${EXACT_CLAUSE}]]`,
    ];
    const sse = chunks
      .map(
        (text) =>
          `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] })}\n\n`,
      )
      .join("");
    return { status: 200, contentType: "text/event-stream", body: sse };
  }

  let parsedBody: {
    contents?: Array<{ parts?: Array<{ text?: string; inline_data?: unknown }> }>;
    systemInstruction?: { parts?: Array<{ text?: string }> };
  } = {};
  try {
    parsedBody = JSON.parse(bodyText);
  } catch {
    parsedBody = {};
  }

  const userParts = parsedBody.contents?.[0]?.parts ?? [];
  const inlineImages = userParts.filter((p) => Boolean(p.inline_data));
  const systemText = parsedBody.systemInstruction?.parts?.[0]?.text ?? "";
  const userText = userParts.map((p) => p.text ?? "").join(" ");

  if (inlineImages.length > 0) {
    capturedVisionFramesCount = inlineImages.length;
    if (systemText.includes("арт-директор")) {
      return {
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: "## Композиция и сетка\nТёмная секция с 3 карточками.\n\n## Анимации и микровзаимодействия\n- transition: transform 220ms ease\n- @keyframes floatGlow 3s ease-in-out infinite\n- :hover translateY(-4px)",
                  },
                ],
              },
            },
          ],
        }),
      };
    }
    return {
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    html: makeGeneratedBlockHtml(fixture.baseUrl),
                    fields: {
                      ru: {
                        title: "Платформа автоматизации",
                        overview_text: "Панель обзора активна.",
                        details_text: "Детальные анимации и метрики открыты.",
                      },
                      uz: {
                        title: "Avtomatlashtirish platformasi",
                        overview_text: "Ko'rib chiqish paneli faol.",
                        details_text: "Animatsiyalar va metrikalar ochildi.",
                      },
                    },
                  }),
                },
              ],
            },
          },
        ],
      }),
    };
  }

  if (systemText.includes("сравнения предложений")) {
    return {
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    rows: [
                      {
                        criterion: "Цена в месяц",
                        values: ["390 000 сум", "490 000 сум"],
                        bestIndex: 0,
                      },
                      {
                        criterion: "Хранилище",
                        values: ["20 ГБ", "120 ГБ"],
                        bestIndex: 1,
                      },
                      {
                        criterion: "Поддержка",
                        values: ["Рабочие часы", "24/7"],
                        bestIndex: 1,
                      },
                    ],
                    verdict: "План Про выгоднее благодаря 120 ГБ и поддержке 24/7.",
                  }),
                },
              ],
            },
          },
        ],
      }),
    };
  }

  if (systemText.includes("анализу веб-страниц")) {
    return {
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    pageType: "тарифы",
                    summary: "Корпоративный тариф 490 000 сум/мес с годовым автопродлением.",
                    facts: [
                      { label: "Годовая цена", value: "490 000 сум", quote: "490 000 сум в месяц" },
                      { label: "Помесячная цена", value: "640 000 сум", quote: "640 000 сум" },
                      { label: "Пользователи", value: "до 10", quote: "До 10 пользователей" },
                      { label: "Хранилище", value: "50 ГБ SSD", quote: "50 ГБ облачного пространства" },
                      { label: "SLA", value: "99,5%", quote: "99,5% доступность" },
                    ],
                    risks: [
                      {
                        id: "r1",
                        level: "high",
                        title: "Автопродление на год",
                        explanation: "Списание произойдёт автоматически.",
                        quote: EXACT_CLAUSE,
                      },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      }),
    };
  }

  return {
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      candidates: [
        {
          content: {
            parts: [
              {
                text: `Простое объяснение: вы платите сразу за год со скидкой (${userText.slice(0, 30)}…).`,
              },
            ],
          },
        },
      ],
    }),
  };
}

function findCachedChromiumExe(): string | undefined {
  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData) return undefined;
  const cacheDir = path.join(localAppData, "ms-playwright");
  if (!fs.existsSync(cacheDir)) return undefined;
  const dirs = fs
    .readdirSync(cacheDir)
    .filter((name) => name.startsWith("chromium-"))
    .sort()
    .reverse();
  for (const dir of dirs) {
    const candidate = path.join(cacheDir, dir, "chrome-win64", "chrome.exe");
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

test.beforeAll(async () => {
  expect(fs.existsSync(path.join(DIST_PATH, "manifest.json"))).toBe(true);
  fixture = await startFixtureServer();

  const cachedExe = findCachedChromiumExe();
  context = await chromium.launchPersistentContext("", {
    ...(cachedExe ? { executablePath: cachedExe } : { channel: "chromium" }),
    headless: true,
    viewport: { width: 1280, height: 800 },
    args: [
      `--disable-extensions-except=${DIST_PATH}`,
      `--load-extension=${DIST_PATH}`,
    ],
  });

  await context.route("https://generativelanguage.googleapis.com/**", async (route) => {
    const req = route.request();
    const mock = buildGeminiMockResponse(req.url(), req.postData() ?? "");
    await route.fulfill({
      status: mock.status,
      contentType: mock.contentType,
      body: mock.body,
    });
  });

  let [sw] = context.serviceWorkers();
  if (!sw) {
    sw = await context.waitForEvent("serviceworker");
  }
  extensionId = sw.url().split("/")[2];

  await sw.evaluate(
    async ({ cmsUrl }) => {
      await chrome.storage.local.set({
        settings: {
          theme: "dark",
          providerMode: "gemini",
          geminiApiKey: "test-gemini-key",
          geminiModel: "gemini-3.5-flash-lite",
          groqApiKey: "test-groq-key",
          selectionMenuEnabled: true,
          disabledDomains: [],
          defaultTranslateLang: "RU",
          cmsUrl,
          cmsToken: "e2e-secret-token",
        },
      });
    },
    { cmsUrl: fixture.baseUrl },
  );
});

test.afterAll(async () => {
  await context?.close();
  await fixture?.close();
});

async function openSidePanelPage(): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/sidepanel.html`);
  await page.waitForLoadState("domcontentloaded");
  return page;
}

test("full E2E flow across real dist/ extension", async () => {
  // 1. Open target tariff page in normal window & test Shadow DOM selection menu
  const tariffPage = await context.newPage();
  await tariffPage.goto(`${fixture.baseUrl}/tariff.html`);
  await tariffPage.waitForLoadState("domcontentloaded");

  const clauseBox = await tariffPage.locator("#target-clause").boundingBox();
  expect(clauseBox).not.toBeNull();
  await tariffPage.mouse.move(clauseBox!.x + 10, clauseBox!.y + 12);
  await tariffPage.mouse.down();
  await tariffPage.mouse.move(clauseBox!.x + 220, clauseBox!.y + 12);
  await tariffPage.mouse.up();

  const selHost = tariffPage.locator('[data-aixray-host="selection"]');
  await expect(selHost).toBeAttached();
  await selHost.locator(".ax-btn", { hasText: "Объяснить проще" }).click();
  await expect(selHost.locator(".ax-pop-body")).toContainText("Простое объяснение");
  await tariffPage.keyboard.press("Escape");
  await expect(selHost.locator(".ax-root")).toBeHidden();

  // 2. Open Side Panel, run X-Ray, streaming chat, and click citation highlight
  const sidePanel = await openSidePanelPage();
  await tariffPage.bringToFront();

  // Force sidepanel to know the active normal tab via tabs helper
  const [sw] = context.serviceWorkers();
  const tariffTabId = await sw.evaluate(async (targetUrl) => {
    const tabs = await chrome.tabs.query({});
    const found = tabs.find((t) => t.url === targetUrl);
    if (found?.id) {
      await chrome.tabs.update(found.id, { active: true });
    }
    return found?.id;
  }, `${fixture.baseUrl}/tariff.html`);
  expect(tariffTabId).toBeDefined();

  // Use a dedicated popup window for Side Panel so tariffPage stays active in normal window
  const panelPopupPromise = context.waitForEvent("page", {
    predicate: (p) => p.url().includes("sidepanel.html"),
  });
  await sidePanel.close();
  await sw.evaluate(async () => {
    await chrome.windows.create({
      url: chrome.runtime.getURL("sidepanel.html"),
      type: "popup",
      width: 440,
      height: 820,
    });
  });
  const panel = await panelPopupPromise;
  await panel.waitForLoadState("domcontentloaded");

  await panel.getByRole("button", { name: "Выжимка за 30 секунд" }).click();
  await expect(panel.getByText("Автопродление на год")).toBeVisible();
  await expect(panel.getByRole("button", { name: /Годовая цена 490 000 сум/ })).toBeVisible();

  await panel.getByPlaceholder("Спросить строго по этой странице…").fill("Есть автопродление?");
  await panel.getByRole("button", { name: "Отправить сообщение" }).click();
  await expect(panel.getByText("По договору действует автопродление на 12 месяцев.")).toBeVisible();

  const citationBtn = panel.getByRole("button", { name: EXACT_CLAUSE }).first();
  await citationBtn.click();
  await expect(tariffPage.locator("mark.aixray-citation-mark").first()).toBeVisible();

  // 3. Multi-Tab Comparison (2 web tabs + 1 restricted about:blank)
  const cmpA = await context.newPage();
  await cmpA.goto(`${fixture.baseUrl}/compare-a.html`);
  const cmpB = await context.newPage();
  await cmpB.goto(`${fixture.baseUrl}/compare-b.html`);
  const blankTab = await context.newPage();
  await blankTab.goto("about:blank");

  await panel.getByRole("button", { name: "Сравнение" }).click();
  await expect(panel.getByText("План Старт — CloudA")).toBeVisible();
  await expect(panel.getByText("План Про — CloudB")).toBeVisible();

  // Check restricted blank tab is disabled
  const disabledCheckboxes = panel.locator('input[type="checkbox"][disabled]');
  expect(await disabledCheckboxes.count()).toBeGreaterThanOrEqual(1);

  await panel.locator("label", { hasText: "План Старт — CloudA" }).click();
  await panel.locator("label", { hasText: "План Про — CloudB" }).click();
  await panel.getByRole("button", { name: /Сравнить выбранные \(2\)/ }).click();

  await expect(panel.getByText("План Про выгоднее благодаря 120 ГБ и поддержке 24/7.")).toBeVisible();
  await expect(panel.getByText("★ Лучший").first()).toBeVisible();

  // 4. 3-frame capture of dark section with cards and animations
  const darkPage = await context.newPage();
  await darkPage.goto(`${fixture.baseUrl}/dark-section.html`);
  await darkPage.waitForLoadState("networkidle");
  await darkPage.bringToFront();
  await sw.evaluate(async (targetUrl) => {
    const tabs = await chrome.tabs.query({});
    const found = tabs.find((t) => t.url === targetUrl);
    if (found?.id) await chrome.tabs.update(found.id, { active: true });
  }, `${fixture.baseUrl}/dark-section.html`);

  await panel.getByRole("button", { name: "Захват" }).click();
  await expect(panel.getByLabel(/Захватить движение/)).toBeChecked();
  await panel.getByRole("button", { name: "Выбрать блок на странице" }).click();

  const inspectorHost = darkPage.locator('[data-aixray-host="inspector"]');
  await expect(inspectorHost).toBeAttached();

  const cardBox = await darkPage.locator("#card-1").boundingBox();
  expect(cardBox).not.toBeNull();
  await darkPage.mouse.move(cardBox!.x + 40, cardBox!.y + 40);
  await expect(inspectorHost.locator(".cb-badge")).toBeVisible();

  // Expand up to #dark-features via ArrowUp (img/h3 -> card -> .grid -> #dark-features)
  for (let step = 0; step < 4; step++) {
    const badgeText = (await inspectorHost.locator(".cb-badge").textContent()) ?? "";
    if (badgeText.startsWith("section")) break;
    await darkPage.keyboard.press("ArrowUp");
  }
  await expect(inspectorHost.locator(".cb-badge")).toContainText("section");

  // Micro-movement (5px) must NOT reset selected level
  await darkPage.mouse.move(cardBox!.x + 44, cardBox!.y + 43);
  await expect(inspectorHost.locator(".cb-badge")).toContainText("section");

  // Click to capture 3 frames
  await darkPage.mouse.click(cardBox!.x + 44, cardBox!.y + 43);

  await expect(panel.getByText("3 кадр.", { exact: true })).toBeVisible({ timeout: 15000 });
  await expect(panel.getByText(/Тёмная/)).toBeVisible();
  await expect(panel.getByAltText("Кадр 3")).toBeVisible();

  // 5. Generate HTML + CSS via Gemini Vision (3 frames) & click tabs inside MV3 sandbox
  await panel.getByRole("button", { name: "Воссоздать блок (HTML + CSS)" }).click();
  await expect.poll(() => capturedVisionFramesCount).toBe(3);

  const sandboxFrame = panel.frameLocator(
    'iframe[src*="preview-sandbox.html"][sandbox="allow-scripts"]',
  );
  await expect(sandboxFrame.getByText("Панель обзора активна.")).toBeVisible();
  await expect(sandboxFrame.getByText("Детальные анимации и метрики открыты.")).toBeHidden();

  await sandboxFrame.getByRole("button", { name: "Детали" }).click();
  await expect(sandboxFrame.getByText("Детальные анимации и метрики открыты.")).toBeVisible();

  // Also generate design prompt
  await panel.getByRole("button", { name: "Дизайн-промпт под блок" }).click();
  await expect(panel.getByText("Анимации и микровзаимодействия")).toBeVisible();

  // 6. Export to mock CMS endpoint (POST /api/blocks/import)
  await panel.getByLabel("Название блока").fill("E2E Dark Features");
  await panel.getByLabel("Категория").selectOption("features");
  await panel.getByRole("button", { name: "Отправить в CMS" }).click();

  await expect(
    panel.getByText("Блок сохранён в CMS (HTTP 201 · ID: chr-e2e-001)."),
  ).toBeVisible();
  expect(fixture.receivedImports.length).toBe(1);
  const imported = fixture.receivedImports[0];
  expect(imported.authorization).toBe("Bearer e2e-secret-token");
  expect(imported.body.name).toBe("E2E Dark Features");
  expect(imported.body.category).toBe("features");
  expect(String(imported.body.html)).toContain("<script>");
  expect(String(imported.body.designPrompt)).toContain("Анимации и микровзаимодействия");
  if (typeof imported.body.previewImage === "string") {
    expect(imported.body.previewImage.length).toBeLessThanOrEqual(2000);
  }
});
