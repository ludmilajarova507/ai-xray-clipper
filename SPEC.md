# SPEC — Техническая спецификация AI X-Ray & Block Clipper

## 1. Стек технологий

- **Ядро**: TypeScript 5.x, React 19, Tailwind CSS v4, Vite 6.
- **Иконки**: `lucide-react`.
- **Архивы**: `jszip` (экспорт блока в автономный ZIP).
- **Качество кода**: ESLint 9 (flat config), `tsc --noEmit`.
- **Тестирование**: Vitest (юнит-тесты), Playwright (E2E-тесты реального собранного расширения из `dist/`).
- **Сборка**: 3-проходный Node.js-скрипт `scripts/build-extension.mjs`.
- **Примечание для Windows PowerShell**: из-за политики выполнения `.ps1` все команды npm/npx выполняются через `npm.cmd` / `npx.cmd`.

## 2. Структура проекта и артефакты сборки `dist/`

```text
ai-xray-clipper/
├── public/
│   ├── manifest.json
│   └── icons/                  # icon-16.png, icon-32.png, icon-48.png, icon-128.png
├── scripts/
│   ├── build-extension.mjs     # 3-проходная сборка Vite -> dist/
│   └── generate-icons.mjs      # генерация PNG-иконок (16/32/48/128)
├── src/
│   ├── shared/
│   │   ├── types/
│   │   │   ├── ai.ts           # LLM-провайдеры, запросы, ошибки (VISION_REQUIRED_ERROR)
│   │   │   ├── clipper.ts      # Захват, стили, анимации, результат генерации, CMS
│   │   │   ├── compare.ts      # Вкладки, критерии, таблица сравнения
│   │   │   ├── messages.ts     # Дискриминированный union сообщений runtime и Port
│   │   │   ├── storage.ts      # Схема chrome.storage.local
│   │   │   └── xray.ts         # Извлечённый контент, рентген, чат, цитаты
│   │   └── utils/
│   │       ├── export.ts       # Markdown и CSV (UTF-8 BOM)
│   │       ├── theme.ts        # Переключение и хранение темы
│   │       ├── url.ts          # Проверка защищённых страниц, нормализация домена
│   │       └── zip.ts          # Упаковка HTML/CSS/JS + метаданных в ZIP
│   ├── background/
│   │   ├── index.ts            # Service Worker: роутер, Port, contextMenus, tabs
│   │   ├── llm/
│   │   │   ├── gemini.ts       # Gemini REST API (текст, JSON, SSE, Vision 1/3 кадра)
│   │   │   ├── groq.ts         # Groq REST API (openai/gpt-oss-120b, JSON, SSE)
│   │   │   ├── prompts.ts      # Системные промпты для всех модулей
│   │   │   └── router.ts       # Auto/Gemini/Groq, fallback только для текста
│   │   ├── cms-client.ts       # POST {cmsUrl}/api/blocks/import + thumbnail <= 1900 симв.
│   │   ├── compare-runner.ts   # Параллельный сбор вкладок через executeScript
│   │   └── screenshot.ts       # chrome.tabs.captureVisibleTab
│   ├── content/
│   │   ├── index.ts            # Точка входа IIFE, слушатель команд, init Shadow DOM
│   │   ├── extractor.ts        # Очистка DOM (заголовки, текст, списки, цены, таблицы)
│   │   ├── highlighter.ts      # Поиск точной цитаты, scrollIntoView, пульсация
│   │   ├── selection-menu.ts   # Shadow DOM мини-меню выделения и поповер ответа
│   │   ├── block-inspector.ts  # Shadow DOM инспектор (hover, ArrowUp/Down, Alt+wheel, Esc)
│   │   ├── style-extractor.ts  # effectiveBackground, тема, палитра, шрифты, сетка
│   │   ├── animation-extractor.ts # getAnimations(), transition, @keyframes, :hover (CORS-safe)
│   │   └── image-cropper.ts    # Кроп на <canvas> (JPEG ~0.82, maxWidth 1280, 3 кадра)
│   ├── sidepanel/
│   │   ├── index.html          # -> dist/sidepanel.html
│   │   ├── main.tsx
│   │   ├── App.tsx             # Оболочка, навигация по вкладкам, баннер защищённой страницы
│   │   ├── styles/global.css   # Tailwind v4 + дизайн-токены светлой/тёмной тем
│   │   ├── components/
│   │   │   ├── ui/             # Button, Badge, Card, Input, Select, Switch, Tabs, Toast
│   │   │   ├── XRayChatTab.tsx # Рентген страницы за 30 с + потоковый чат + цитаты
│   │   │   ├── CompareTab.tsx  # Выбор 2–5 вкладок, критерий, таблица, экспорт MD/CSV
│   │   │   ├── ClipperTab.tsx  # Инспектор, 3 кадра, Vision-генерация, превью, ZIP, CMS
│   │   │   ├── PreviewFrame.tsx # Обёртка над preview-sandbox.html (Desktop/Mobile, scale)
│   │   │   └── SettingsTab.tsx # Ключи, выбор провайдера, проверка, меню по домену, CMS
│   │   └── mocks/              # Мок-состояния для UI-каркаса Шага 1 (позже заменяются)
│   └── sandbox/
│       └── preview-sandbox.html # -> dist/preview-sandbox.html (официальная MV3-песочница)
└── tests/
    ├── unit/                   # Vitest юнит-тесты
    └── e2e/                    # Playwright E2E-тесты реального dist/
```

### Артефакты в `dist/`

1. `dist/background.js` — единый ES-бандл Service Worker (`format: 'es'`).
2. `dist/content.js` — самодостаточный IIFE-бандл (`format: 'iife'`, без внешних chunk-импортов).
3. `dist/sidepanel.html` + ассеты React/CSS.
4. `dist/preview-sandbox.html` — самодостаточный HTML песочницы с inline-контроллером `postMessage`.
5. `dist/manifest.json` и `dist/icons/icon-{16,32,48,128}.png`.

## 3. Контракт `manifest.json` (Manifest V3)

```json
{
  "manifest_version": 3,
  "name": "AI X-Ray & Block Clipper",
  "version": "1.0.0",
  "permissions": ["sidePanel", "storage", "activeTab", "tabs", "scripting", "contextMenus"],
  "host_permissions": ["<all_urls>"],
  "background": {
    "service_worker": "background.js",
    "type": "module"
  },
  "side_panel": {
    "default_path": "sidepanel.html"
  },
  "action": {
    "default_title": "AI X-Ray & Block Clipper"
  },
  "content_scripts": [
    {
      "matches": ["http://*/*", "https://*/*"],
      "js": ["content.js"],
      "run_at": "document_idle"
    }
  ],
  "sandbox": {
    "pages": ["preview-sandbox.html"]
  },
  "content_security_policy": {
    "extension_pages": "script-src 'self'; object-src 'self';",
    "sandbox": "sandbox allow-scripts; script-src 'self' 'unsafe-inline' 'unsafe-eval'; img-src * data: blob:; style-src 'self' 'unsafe-inline' https:;"
  }
}
```

## 4. Контракт MV3-песочницы (`preview-sandbox.html`)

- Использует inline-контроллер `postMessage`, чтобы не зависеть от загрузки ES-модулей из непрозрачного origin `null`.
- Протокол сообщений:
  - `parent → sandbox`: `{ type: 'SANDBOX_RENDER', html, viewport: 'desktop' | 'mobile' }`.
  - `sandbox → parent`: `{ type: 'SANDBOX_READY' }`, `{ type: 'SANDBOX_HEIGHT', height: number }`, `{ type: 'SANDBOX_ERROR', message: string }`.
- Внутри документа:
  - Перехват кликов по `<a>` (`preventDefault`) и отправки `<form>` (`preventDefault`).
  - Вставка HTML/CSS и повторное создание безопасных inline `<script>` для выполнения (`IntersectionObserver`, табы, фильтры, аккордеоны, эффекты при наведении).
  - `ResizeObserver` отправляет актуальную высоту в Side Panel.
- Родитель (`PreviewFrame.tsx`) отображает:
  - **Desktop**: внутренняя ширина `1280px` с пропорциональным CSS `transform: scale(...)` под ширину Side Panel и пересчитанной высотой контейнера.
  - **Mobile**: ширина `390px` с центрированием и автоподстройкой высоты.

## 5. Контракт LLM-провайдеров и роутера

- **Gemini REST API**:
  - Модели: `gemini-2.5-flash` (по умолчанию) и `gemini-3.1-flash-lite` (выбираемая в настройках).
  - Текстовые ответы и Structured Output (`generationConfig.responseMimeType = "application/json"`).
  - Потоковый чат: `POST .../models/{model}:streamGenerateContent?alt=sse`.
  - Vision (Block Clipper): передача `inline_data` (1 или 3 JPEG-кадра base64) + HTML-скелет + `effectiveBackground` + `computedStyle` + метаданные анимаций.
- **Groq REST API**:
  - Модель: `openai/gpt-oss-120b`.
  - OpenAI-совместимый `POST https://api.groq.com/openai/v1/chat/completions` (`stream: true` для SSE-стриминга, `response_format: { type: "json_object" }` для структурированных задач).
- **Роутер (`src/background/llm/router.ts`)**:
  - Режимы: `auto`, `gemini`, `groq`.
  - **Текстовые задачи** (мини-меню, рентген, чат, сравнение): в режиме `auto` выполняется автоматический fallback между Gemini и Groq (если основной провайдер вернул ошибку или у него нет ключа).
  - **Vision-задачи («Воссоздать блок (HTML + CSS)»)**: строгий Vision-режим **без слепого fallback на текстовую модель**. При отсутствии ключа Gemini или ошибке Vision-запроса возвращается типизированная ошибка `VISION_REQUIRED_ERROR` с понятным сообщением и кнопкой «Повторить».
  - **Дизайн-промпт под блок**: использует Gemini Vision при наличии ключа Gemini; при ошибке явно сообщает пользователю без скрытой потери визуального контекста.

## 6. Схема `chrome.storage.local`

- `settings`:
  - `theme`: `'light' | 'dark' | 'system'`
  - `providerMode`: `'auto' | 'gemini' | 'groq'`
  - `geminiApiKey`: `string`
  - `geminiModel`: `'gemini-2.5-flash' | 'gemini-3.1-flash-lite'`
  - `groqApiKey`: `string`
  - `selectionMenuEnabled`: `boolean` (по умолчанию `true`)
  - `disabledDomains`: `string[]` (список доменов, где мини-меню отключено)
  - `defaultTranslateLang`: `'RU' | 'UZ' | 'EN'`
  - `cmsUrl`: `string` (по умолчанию `'http://localhost:3000'`)
  - `cmsToken`: `string` (опциональный Bearer-токен)
- `chatHistoryByUrl`: `Record<string, ChatMessage[]>` (ключ — нормализованный URL без hash).
- `xrayCacheByUrl`: `Record<string, XRayResult>` (последний рентген страницы).
- `pendingSidePanelAction`: временный буфер передачи фрагмента текста или результата из мини-меню / контекстного меню в Side Panel.

## 7. Контракт интеграции с CMS (`sitecraft-cms`)

- Метод и URL: `POST {cmsUrl}/api/blocks/import` (выполняется из Background Service Worker).
- Заголовки:
  - `Content-Type: application/json`
  - `Authorization: Bearer {cmsToken}` (только если токен задан).
- Тело JSON:
  ```json
  {
    "name": "Dark Features Bento",
    "category": "features",
    "sourceUrl": "https://example.com/landing",
    "previewImage": "https://... или компактный data:image/jpeg;base64,...",
    "html": "<section class=\"cb-block-xyz\">...</section><style>...</style><script>...</script>",
    "designPrompt": "...",
    "fields": {
      "ru": { "title": "..." },
      "uz": { "title": "..." }
    }
  }
  ```
- Категории: `'hero' | 'features' | 'pricing' | 'testimonials' | 'cta' | 'footer' | 'custom'`.
- **Важный нюанс совместимости с `sitecraft-cms`**: `sitecraft-cms/src/app/api/blocks/import/route.ts` валидирует поле `previewImage` ограничением `z.string().max(2000)`. Поэтому:
  - Полный скриншот (до 1280px, JPEG 0.82) используется для Gemini Vision и отображения в интерфейсе расширения.
  - В поле `previewImage` для отправки в CMS подставляется либо первый абсолютный URL изображения блока (`<= 1900` символов), либо специально сжатый мини-thumbnail `data:image/jpeg;base64,...` (`<= 1900` символов), либо поле опускается. Это гарантирует совместимость (HTTP 201) с `sitecraft-cms` и аналогичными CMS.

## 8. Извлечение стилей, анимаций и генерация блока

- **`effectiveBackground`**: подъём по `parentElement` до `document.documentElement`, пока не будет найден первый непрозрачный `backgroundColor` (`alpha > 0.05`) или непустой `backgroundImage` (градиент). На его основе рассчитывается относительная яркость и флаг `theme: 'light' | 'dark'`.
- **Анимации**:
  1. `element.getAnimations({ subtree: true })` → селектор/тег, `animationName`, `duration`, `easing`, `iterations`, `getKeyframes()`.
  2. `getComputedStyle(el).transition` (фильтр непустых значений, исключая `all 0s ease 0s`).
  3. Обход `document.styleSheets` в `try/catch` (защита от `SecurityError` при CORS) с рекурсивным обходом `CSSMediaRule` / `CSSSupportsRule` / `CSSLayerBlockRule` и сбором `@keyframes` и `:hover`-правил (`transform`, `box-shadow`, `border-color`, `opacity`).
- **Кроп скриншотов**:
  - `captureVisibleTab` в Background возвращает data URL видимой вкладки.
  - Content Script на `<canvas>` вырезает `DOMRect` элемента с учётом `devicePixelRatio`, ограничивает ширину до `1280px` и кодирует в JPEG (`0.82`).
  - При включённом «Захватить движение (3 кадра)» выполняется 3 цикла (замер + пауза `350` мс).
- **Очистка и сохранение `<script>`**:
  - В сгенерированном коде удаляются любые внешние `<script src="...">`, но **безопасный inline `<script>` без внешних библиотек сохраняется** для живого превью в MV3-песочнице, экспорта в ZIP и передачи в JSON для CMS.
  - На изображениях обязательно `referrerpolicy="no-referrer"`, `object-fit: cover` и градиентный фон-заглушка.

## 9. Дизайн-система

- **Стиль**: спокойный профессиональный инструментальный UI (без неоновых фиолетовых градиентов и визуального шума).
- **Поверхности**:
  - Светлая тема: фон `#F8FAFC`, карточки `#FFFFFF`, границы `#E2E8F0`, текст `#0F172A` / `#475569`.
  - Тёмная тема: фон `#0B1120`, карточки `#111827`, границы `#1E293B`, текст `#F1F5F9` / `#94A3B8`.
- **Акцент**: функциональный бирюзово-изумрудный `#0F766E` (Light) / `#14B8A6` (Dark), семантические статусы для рисков (`high`: `#DC2626`, `medium`: `#D97706`, `low`: `#0284C7`).
- **Типографика**: `Inter`, `Segoe UI`, `system-ui` (UI) и `JetBrains Mono` / `ui-monospace` (код, селекторы, размеры), `tabular-nums` для метрик и цен.
- **Shadow DOM**: использует изолированный CSS с теми же токенами, чтобы мини-меню и инспектор визуально выглядели частью единого продукта.

## 10. Стратегия тестирования

- **После каждого шага**: `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run build`.
- **Юнит-тесты (Vitest)**: роутер LLM (включая запрет fallback для Vision), парсер цитат, экспорт Markdown/CSV с UTF-8 BOM, сборка ZIP, проверка защищённых URL, расчёт `effectiveBackground` и CMS-пейлоад (`previewImage <= 1900`).
- **Playwright E2E-тесты (финальный Шаг 7)**: запуск Chromium с реальным расширением из `dist/` (`--load-extension`), локальный тестовый HTTP-стенд и проверка сценариев:
  1. Shadow DOM мини-меню выделения текста и поповер.
  2. AI-рентген страницы и потоковый чат с кнопкой остановки.
  3. Кликабельная цитата и пульсирующая подсветка на странице.
  4. Сравнение 2+ открытых вкладок и экспорт MD/CSV.
  5. 3-кадровый захват тёмной секции с карточками и анимациями.
  6. Клик по табам внутри MV3-песочницы превью.
  7. Экспорт блока в локальный mock-endpoint CMS (`POST /api/blocks/import`).
