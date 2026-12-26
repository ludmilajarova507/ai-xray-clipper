export type RiskLevel = "high" | "medium" | "low";

export interface DemoQuote {
  id: string;
  text: string;
}

export interface DemoRisk {
  id: string;
  level: RiskLevel;
  title: string;
  explanation: string;
  quote: string;
}

export interface DemoXRay {
  url: string;
  title: string;
  summary: string;
  facts: { label: string; value: string; quote: string }[];
  risks: DemoRisk[];
  analyzedAt: string;
}

export interface DemoChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  quotes?: string[];
  provider?: string;
}

export interface DemoTabItem {
  id: number;
  title: string;
  domain: string;
  url: string;
  restricted?: boolean;
  reason?: string;
}

export interface DemoCompareRow {
  criterion: string;
  values: string[];
  bestIndex: number | null;
}

export interface DemoCompareResult {
  criterionGoal: string;
  columns: { tabId: number; title: string; domain: string }[];
  rows: DemoCompareRow[];
  verdict: string;
}

export interface DemoCapturedBlock {
  tagName: string;
  width: number;
  height: number;
  sourceUrl: string;
  theme: "dark" | "light";
  effectiveBackground: string;
  fonts: string[];
  palette: string[];
  imagesCount: number;
  animationsCount: number;
  transitionsCount: number;
  keyframesCount: number;
  framesCount: number;
  html: string;
  designPrompt: string;
  fields: {
    ru: Record<string, string>;
    uz: Record<string, string>;
  };
}

export const DEMO_XRAY: DemoXRay = {
  url: "https://example.com/tariffs/business-pro",
  title: "Тариф «Бизнес Про» — условия обслуживания",
  summary:
    "Корпоративный план с базовой платой 490 000 сум/мес при оплате за год. Включает 50 ГБ облачного хранилища, до 10 пользователей и круглосуточную поддержку, но содержит автоматическое продление и комиссию за досрочное расторжение.",
  facts: [
    {
      label: "Базовая цена (год)",
      value: "490 000 сум/мес",
      quote: "Стоимость тарифа составляет 490 000 сум в месяц при единовременной оплате за 12 месяцев.",
    },
    {
      label: "Помесячная оплата",
      value: "640 000 сум/мес",
      quote: "При помесячной оплате действует стандартная ставка 640 000 сум.",
    },
    {
      label: "Участники команды",
      value: "до 10 аккаунтов",
      quote: "В пакет включено до 10 активных рабочих мест без дополнительной платы.",
    },
    {
      label: "Хранилище",
      value: "50 ГБ SSD",
      quote: "Каждой организации выделяется 50 ГБ защищённого облачного пространства.",
    },
    {
      label: "SLA доступности",
      value: "99,5% в месяц",
      quote: "Провайдер гарантирует уровень доступности сервиса не ниже 99,5%.",
    },
  ],
  risks: [
    {
      id: "r1",
      level: "high",
      title: "Автопродление с полным списанием",
      explanation:
        "Подписка продлевается автоматически ещё на 12 месяцев, если не отключить её минимум за 14 дней.",
      quote: "Если клиент не уведомил об отказе за 14 календарных дней, договор продлевается на новый годовой срок.",
    },
    {
      id: "r2",
      level: "medium",
      title: "Нет возврата при досрочном выходе",
      explanation:
        "При отказе от годового плана перерасчёт за неиспользованные месяцы не выполняется.",
      quote: "Оплаченная сумма за годовой период не подлежит возврату при одностороннем расторжении.",
    },
    {
      id: "r3",
      level: "low",
      title: "Доп. хранилище оплачивается отдельно",
      explanation:
        "После 50 ГБ автоматически подключаются пакеты по 10 ГБ стоимостью 45 000 сум/мес.",
      quote: "Превышение лимита 50 ГБ тарифицируется по 45 000 сум за каждые дополнительные 10 ГБ.",
    },
  ],
  analyzedAt: "Демо-данные",
};

export const DEMO_CHAT_MESSAGES: DemoChatMessage[] = [
  {
    id: "m1",
    role: "user",
    content: "Что будет, если мы захотим отключиться через 4 месяца?",
  },
  {
    id: "m2",
    role: "assistant",
    content:
      "При годовой оплате остаток средств за 8 месяцев не вернут. Если есть риск сменить сервис раньше года, выгоднее начать с помесячной оплаты — переплата за 4 месяца составит 600 000 сум вместо потери 3,92 млн сум.",
    quotes: [
      "Оплаченная сумма за годовой период не подлежит возврату при одностороннем расторжении.",
      "При помесячной оплате действует стандартная ставка 640 000 сум.",
    ],
    provider: "Gemini 3.5 Flash Lite",
  },
];

export const DEMO_TABS: DemoTabItem[] = [
  {
    id: 101,
    title: "Тарифы CloudOffice — Бизнес Про",
    domain: "cloudoffice.uz",
    url: "https://cloudoffice.uz/pricing",
  },
  {
    id: 102,
    title: "TeamDesk — Корпоративные планы",
    domain: "teamdesk.io",
    url: "https://teamdesk.io/plans",
  },
  {
    id: 103,
    title: "WorkFlow Suite — Цены для команд",
    domain: "workflow.app",
    url: "https://workflow.app/tariffs",
  },
  {
    id: 104,
    title: "Расширения — Chrome",
    domain: "chrome://extensions",
    url: "chrome://extensions",
    restricted: true,
    reason: "Защищённая страница",
  },
];

export const DEMO_COMPARE_RESULT: DemoCompareResult = {
  criterionGoal: "максимум выгоды для команды из 8 человек",
  columns: [
    { tabId: 101, title: "CloudOffice Про", domain: "cloudoffice.uz" },
    { tabId: 102, title: "TeamDesk Team", domain: "teamdesk.io" },
  ],
  rows: [
    {
      criterion: "Цена в месяц (год)",
      values: ["490 000 сум", "560 000 сум"],
      bestIndex: 0,
    },
    {
      criterion: "Пользователей в пакете",
      values: ["до 10", "до 15"],
      bestIndex: 1,
    },
    {
      criterion: "Хранилище",
      values: ["50 ГБ", "120 ГБ"],
      bestIndex: 1,
    },
    {
      criterion: "Возврат при отказе",
      values: ["Нет (штраф / удержание)", "Пропорциональный возврат"],
      bestIndex: 1,
    },
    {
      criterion: "Скрытые нюансы",
      values: ["Автопродление за 14 дней", "API только в тарифе Enterprise"],
      bestIndex: null,
    },
  ],
  verdict:
    "Для команды из 8 человек с риском смены сервиса выгоднее TeamDesk Team: при доплате 70 000 сум/мес вы получаете в 2,4 раза больше хранилища и право пропорционального возврата. CloudOffice Про выигрывает только по минимальной стартовой цене.",
};

export const DEMO_BLOCK_HTML = `<section class="cb-block-demo">
  <style>
    .cb-block-demo {
      background: linear-gradient(180deg, #0b1120 0%, #0f172a 100%);
      color: #f1f5f9;
      padding: 56px 28px;
      font-family: Inter, "Segoe UI", system-ui, sans-serif;
    }
    .cb-block-demo * { box-sizing: border-box; }
    .cb-block-demo .cb-wrap {
      max-width: 1120px;
      margin: 0 auto;
    }
    .cb-block-demo .cb-head {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 20px;
      margin-bottom: 28px;
    }
    .cb-block-demo .cb-eyebrow {
      display: inline-block;
      font-size: 12px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #5eead4;
      margin-bottom: 8px;
    }
    .cb-block-demo .cb-title {
      margin: 0;
      font-size: clamp(24px, 3vw, 36px);
      line-height: 1.15;
      letter-spacing: -0.02em;
      color: #f8fafc;
    }
    .cb-block-demo .cb-tabs {
      display: inline-flex;
      gap: 6px;
      padding: 4px;
      border-radius: 10px;
      background: rgba(30, 41, 59, 0.85);
      border: 1px solid rgba(148, 163, 184, 0.18);
    }
    .cb-block-demo .cb-tab {
      border: 0;
      background: transparent;
      color: #94a3b8;
      padding: 8px 14px;
      border-radius: 7px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: background 180ms ease, color 180ms ease;
    }
    .cb-block-demo .cb-tab[aria-selected="true"] {
      background: #14b8a6;
      color: #042f2e;
    }
    .cb-block-demo .cb-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
    }
    .cb-block-demo .cb-card {
      background: rgba(15, 23, 42, 0.9);
      border: 1px solid rgba(148, 163, 184, 0.16);
      border-radius: 14px;
      padding: 20px;
      transition: transform 220ms cubic-bezier(.22,.61,.36,1), border-color 220ms ease, box-shadow 220ms ease;
    }
    .cb-block-demo .cb-card:hover {
      transform: translateY(-4px);
      border-color: rgba(45, 212, 191, 0.45);
      box-shadow: 0 18px 36px -18px rgba(20, 184, 166, 0.45);
    }
    .cb-block-demo .cb-card h3 {
      margin: 0 0 8px;
      font-size: 16px;
      color: #f8fafc;
    }
    .cb-block-demo .cb-card p {
      margin: 0;
      font-size: 13.5px;
      line-height: 1.5;
      color: #94a3b8;
    }
    .cb-block-demo .cb-metric {
      display: inline-block;
      margin-top: 14px;
      font-size: 12px;
      font-weight: 600;
      color: #2dd4bf;
    }
    .cb-block-demo .cb-panel[hidden] {
      display: none;
    }
  </style>
  <div class="cb-wrap">
    <div class="cb-head">
      <div>
        <span class="cb-eyebrow" data-field="eyebrow">Демо-блок</span>
        <h2 class="cb-title" data-field="title">Аналитика и автоматизация в одном окне</h2>
      </div>
      <div class="cb-tabs" role="tablist">
        <button class="cb-tab" type="button" role="tab" aria-selected="true" data-tab="speed">Скорость</button>
        <button class="cb-tab" type="button" role="tab" aria-selected="false" data-tab="control">Контроль</button>
      </div>
    </div>

    <div class="cb-panel cb-grid" data-panel="speed">
      <article class="cb-card">
        <h3 data-field="card1_title">Моментальная сборка</h3>
        <p data-field="card1_text">Получайте готовый HTML + CSS и интерактивное превью без внешних зависимостей.</p>
        <span class="cb-metric">0.8 сек отклик</span>
      </article>
      <article class="cb-card">
        <h3 data-field="card2_title">Снимок движения</h3>
        <p data-field="card2_text">Захват 3 кадров с интервалом 350 мс и разбор @keyframes и :hover-эффектов.</p>
        <span class="cb-metric">3 кадра · 350 мс</span>
      </article>
      <article class="cb-card">
        <h3 data-field="card3_title">Чистый экспорт в CMS</h3>
        <p data-field="card3_text">Единый JSON со словарями RU/UZ и сохранением безопасного inline JS.</p>
        <span class="cb-metric">HTTP 201 Ready</span>
      </article>
    </div>

    <div class="cb-panel cb-grid" data-panel="control" hidden>
      <article class="cb-card">
        <h3>Изоляция стилей</h3>
        <p>Scoped CSS с уникальным префиксом не ломает дизайн целевого сайта и конструктора.</p>
        <span class="cb-metric">Shadow + Sandbox</span>
      </article>
      <article class="cb-card">
        <h3>Проверка контраста</h3>
        <p>Автоопределение effectiveBackground и светлой/тёмной темы родительских слоёв.</p>
        <span class="cb-metric">Точная палитра</span>
      </article>
    </div>
  </div>
  <script>
    (function () {
      var root = document.currentScript.parentElement;
      if (!root) return;
      var tabs = root.querySelectorAll(".cb-tab");
      var panels = root.querySelectorAll(".cb-panel");
      tabs.forEach(function (btn) {
        btn.addEventListener("click", function () {
          var target = btn.getAttribute("data-tab");
          tabs.forEach(function (t) {
            t.setAttribute("aria-selected", t === btn ? "true" : "false");
          });
          panels.forEach(function (p) {
            if (p.getAttribute("data-panel") === target) {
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

export const DEMO_CAPTURED_BLOCK: DemoCapturedBlock = {
  tagName: "section",
  width: 1280,
  height: 540,
  sourceUrl: "https://example.com/features",
  theme: "dark",
  effectiveBackground: "#0f172a",
  fonts: ["Inter", "system-ui"],
  palette: ["#0b1120", "#0f172a", "#14b8a6", "#f1f5f9", "#94a3b8"],
  imagesCount: 3,
  animationsCount: 2,
  transitionsCount: 4,
  keyframesCount: 1,
  framesCount: 3,
  html: DEMO_BLOCK_HTML,
  designPrompt: `## Композиция и сетка
Тёмная секция преимуществ шириной до 1120px с внутренними отступами 56px 28px. В шапке расположены заголовок и переключатель табов; ниже — адаптивная сетка repeat(auto-fit, minmax(220px, 1fr)) с gap 16px.

## Цветовые токены
- Фон секции: linear-gradient(180deg, #0b1120 0%, #0f172a 100%)
- Карточка: rgba(15, 23, 42, 0.9), рамка rgba(148, 163, 184, 0.16)
- Акцент: #14b8a6 / #2dd4bf
- Текст: #f8fafc (основной), #94a3b8 (вторичный)

## Типографика
Inter / system-ui; eyebrow 12px uppercase (0.08em), H2 clamp(24px, 3vw, 36px), заголовки карточек 16px, основной текст 13.5px / 1.5.

## Анимации и микровзаимодействия
- Табы: transition background 180ms ease, color 180ms ease.
- Карточки (:hover): translateY(-4px), border-color -> rgba(45, 212, 191, 0.45), box-shadow 0 18px 36px -18px rgba(20, 184, 166, 0.45), timing 220ms cubic-bezier(.22,.61,.36,1).
- Появление при скролле: каскадное fade-in + translateY(16px -> 0) через IntersectionObserver.`,
  fields: {
    ru: {
      eyebrow: "Демо-блок",
      title: "Аналитика и автоматизация в одном окне",
      card1_title: "Моментальная сборка",
      card1_text: "Получайте готовый HTML + CSS и интерактивное превью без внешних зависимостей.",
    },
    uz: {
      eyebrow: "Demo blok",
      title: "Tahlil va avtomatlashtirish bir oynada",
      card1_title: "Tezkor yig'ish",
      card1_text: "Tashqi bog'liqliklarsiz tayyor HTML + CSS va interaktiv ko'rinishni oling.",
    },
  },
};

export const CMS_CATEGORIES = [
  { value: "hero", label: "Hero (первый экран)" },
  { value: "features", label: "Features (преимущества)" },
  { value: "pricing", label: "Pricing (тарифы)" },
  { value: "testimonials", label: "Testimonials (отзывы)" },
  { value: "cta", label: "CTA (призыв к действию)" },
  { value: "footer", label: "Footer (подвал)" },
  { value: "custom", label: "Custom (произвольный)" },
];
