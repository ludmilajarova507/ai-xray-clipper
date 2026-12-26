import type { SelectionAction, TranslateLang } from "../../shared/types/ai";
import type { CapturedBlockData } from "../../shared/types/clipper";
import type { PageContentPayload } from "../../shared/types/xray";

const LANG_NAMES: Record<TranslateLang, string> = {
  RU: "русский",
  UZ: "узбекский (латиница)",
  EN: "английский",
};

export function buildSelectionPrompt(
  action: Exclude<SelectionAction, "chat">,
  text: string,
  lang: TranslateLang = "RU",
): { systemPrompt: string; userPrompt: string } {
  const clipped = text.trim().slice(0, 4000);

  if (action === "explain") {
    return {
      systemPrompt:
        "Ты помогаешь человеку мгновенно понять сложный фрагмент текста. Отвечай на русском языке кратко (3–5 предложений): сначала суть простыми словами, затем один конкретный жизненный пример. Без воды и канцелярита.",
      userPrompt: `Объясни этот фрагмент проще и приведи жизненный пример:\n\n"""${clipped}"""`,
    };
  }

  if (action === "translate") {
    return {
      systemPrompt: `Ты точный переводчик. Переведи текст на ${LANG_NAMES[lang]}. Сохраняй смысл, числа, термины и структуру. Верни только сам перевод без вступительных фраз.`,
      userPrompt: clipped,
    };
  }

  return {
    systemPrompt:
      "Ты критический аналитик договоров, маркетинга и новостей. Отвечай на русском языке в виде короткого маркированного списка. Найди возможные подвохи: манипуляции, скрытые условия, автопродления, умалчивание, маркетинговые уловки, оценочные суждения и неточности. Если явного подвоха нет — прямо скажи об этом и укажи, что стоит перепроверить.",
    userPrompt: `Разбери этот фрагмент и найди возможные подвохи:\n\n"""${clipped}"""`,
  };
}

export function buildXRayPrompt(page: PageContentPayload): {
  systemPrompt: string;
  userPrompt: string;
} {
  const content = page.text.slice(0, 18000);
  const priceLine =
    page.prices.length > 0 ? `\nНайденные цены/суммы: ${page.prices.slice(0, 20).join(", ")}` : "";

  return {
    systemPrompt: `Ты эксперт по анализу веб-страниц (договоров, тарифов, новостей, карточек товаров).
Работай СТРОГО по переданному тексту — не выдумывай факты или цены.
Верни строго валидный JSON без markdown-обёрток со схемой:
{
  "pageType": "договор | тарифы | товар | новость | статья | лендинг | другое",
  "summary": "2–3 ёмких предложения — главная суть страницы",
  "facts": [
    { "label": "Короткое название", "value": "Ключевой факт/цифра", "quote": "Точная короткая цитата (4–20 слов) дословно из текста страницы" }
  ],
  "risks": [
    {
      "id": "r1",
      "level": "high | medium | low",
      "title": "Короткий заголовок нюанса",
      "explanation": "Почему это важно (1–2 предложения)",
      "quote": "Точная короткая цитата (4–20 слов) дословно из текста страницы"
    }
  ]
}
Требования:
- Массив "facts" должен содержать ровно 5 ключевых фактов или цифр.
- Массив "risks" должен содержать от 2 до 5 пунктов «На что обратить внимание / возможные риски».
- Каждая цитата "quote" должна быть точной подстрокой из переданного текста.`,
    userPrompt: `URL: ${page.url}
Заголовок: ${page.title}${priceLine}

Текст страницы:
${content}`,
  };
}

export function buildPageChatSystemPrompt(page: PageContentPayload): string {
  const content = page.text.slice(0, 18000);
  return `Ты контекстный ассистент строго по открытой веб-странице.
Правила:
1. Отвечай на русском языке, опираясь ТОЛЬКО на текст страницы ниже.
2. Если в тексте нет ответа, честно напиши: «На этой странице этой информации нет».
3. После ответа добавь 1–3 точные короткие цитаты из текста, подтверждающие твой вывод, строго в формате на отдельных строках:
[[quote: точная дословная цитата из текста]]
4. Цитата должна быть короткой (4–22 слова) и дословно совпадать с текстом страницы.

---
URL: ${page.url}
Заголовок: ${page.title}
Текст страницы:
${content}`;
}

export function buildComparePrompt(
  pages: PageContentPayload[],
  goal?: string,
): { systemPrompt: string; userPrompt: string } {
  const goalText = goal?.trim()
    ? `Критерий / цель выбора пользователя: ${goal.trim()}`
    : "Критерий пользователя не задан — оцени по общей выгоде, условиям и рискам.";

  const docs = pages
    .map(
      (p, i) => `### ВАРИАНТ ${i} (индекс ${i})
Заголовок: ${p.title}
Домен: ${p.domain}
URL: ${p.url}
Найденные цены: ${p.prices.slice(0, 15).join(", ") || "не обнаружены"}
Текст:
${p.text.slice(0, 7500)}`,
    )
    .join("\n\n---\n\n");

  return {
    systemPrompt: `Ты объективный аналитик для сравнения предложений с разных сайтов.
Работай СТРОГО по переданному тексту вкладок. Не выдумывай отсутствующие характеристики — пиши «не указано».
Верни строго валидный JSON без markdown-обёрток:
{
  "rows": [
    {
      "criterion": "Название критерия (например: Цена, Основные параметры, Плюсы, Минусы, Скрытые нюансы)",
      "values": ["значение для варианта 0", "значение для варианта 1", "..."],
      "bestIndex": 0,
      "note": "необязательное короткое пояснение"
    }
  ],
  "verdict": "Чёткий практичный итоговый вердикт (2–4 предложения) с учётом цели пользователя."
}
Требования:
- Длина массива "values" в каждой строке строго равна ${pages.length}.
- "bestIndex" — число от 0 до ${pages.length - 1} (индекс лучшего варианта в строке) или null, если явного лидера нет.
- Обязательно включи критерии цены/стоимости (если применимо), ключевых параметров, плюсов, минусов и скрытых нюансов.`,
    userPrompt: `${goalText}\n\n${docs}`,
  };
}

export function buildClipperHtmlPrompt(captured: CapturedBlockData): {
  systemPrompt: string;
  userPrompt: string;
} {
  const scopeClass = `cb-block-${captured.tagName}-${captured.width}x${captured.height}`
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "");

  return {
    systemPrompt: `Ты senior frontend-архитектор. Воссоздай захваченную секцию сайта по скриншоту(ам) и извлечённым метаданным.
Верни строго валидный JSON без markdown-обёрток:
{
  "html": "<section class=\\"${scopeClass}\\">...<style>...</style><script>...</script></section>",
  "fields": {
    "ru": { "title": "...", "subtitle": "..." },
    "uz": { "title": "...", "subtitle": "..." }
  }
}
Обязательные требования к html:
1. Полностью самодостаточный HTML + встроенный <style> со scoped CSS (все селекторы начинаются с .${scopeClass}). ЗАПРЕЩЕНО подключать внешний Tailwind CDN или внешние JS-библиотеки.
2. Сохрани точную тему (${captured.styles.theme === "dark" ? "ТЁМНАЯ" : "СВЕТЛАЯ"}) и effectiveBackground: ${captured.styles.effectiveBackground}. Не превращай тёмный блок в светлый.
3. Используй реальные абсолютные URL изображений из списка ниже (если есть). На каждом <img> обязательно добавь referrerpolicy="no-referrer", style="object-fit: cover;" (или в CSS) и градиентный background-заглушку.
4. Добавь атрибуты data-field="имя_поля" для ключевых редактируемых текстов и изображений; продублируй их в fields.ru и переведи на узбекский (латиница) в fields.uz.
5. Если на блоке есть табы, фильтры, аккордеоны, каскадное появление при скролле (IntersectionObserver), свечение или 3D-наклон карточек при наведении — реализуй их лёгким безопасным inline <script> без внешних библиотек (используй document.currentScript.parentElement как корень блока).
6. Адаптивность: аккуратный вид как на 1280px, так и на 390px. Не используй window.location или отправку форм.`,
    userPrompt: `Параметры блока:
- Тег: <${captured.tagName}>, размер: ${captured.width}×${captured.height}px
- URL источника: ${captured.sourceUrl}
- Кадров захвачено: ${captured.frames.length}
- effectiveBackground: ${captured.styles.effectiveBackground}
- backgroundImage: ${captured.styles.backgroundImage || "none"}
- Тема: ${captured.styles.theme}
- Палитра: ${captured.styles.palette.join(", ")}
- Шрифты: ${captured.styles.fonts.join(", ")}
- Сетка: display=${captured.styles.display}, grid=${captured.styles.gridTemplateColumns || "none"}, gap=${captured.styles.gap || "none"}
- Стили карточек: ${captured.styles.cardStyles.slice(0, 4).join(" | ") || "нет"}
- Стили кнопок: ${captured.styles.buttonStyles.slice(0, 4).join(" | ") || "нет"}

Изображения (используй реальные URL, до 10 шт.):
${captured.images.map((img, i) => `${i + 1}. [${img.source}] ${img.url} (alt: "${img.alt}")`).join("\n") || "Изображений не найдено"}

Метаданные анимаций:
- getAnimations(): ${JSON.stringify(captured.animations.webAnimations.slice(0, 8))}
- transitions: ${JSON.stringify(captured.animations.transitions.slice(0, 8))}
- @keyframes: ${captured.animations.keyframes.slice(0, 6).map((k) => k.cssText).join("\n") || "нет"}
- :hover правила: ${captured.animations.hoverRules.slice(0, 8).map((h) => h.cssText).join("\n") || "нет"}

Очищенный HTML-скелет:
${captured.htmlSkeleton.slice(0, 12000)}`,
  };
}

export function buildClipperDesignPrompt(captured: CapturedBlockData): {
  systemPrompt: string;
  userPrompt: string;
} {
  return {
    systemPrompt: `Ты арт-директор и UI/motion-дизайнер. По скриншоту(ам), стилям и реальным метаданным анимаций составь подробный, технически точный дизайн-промпт на русском языке, по которому дизайнер или ИИ-верстальщик сможет точно воспроизвести блок.
Обязательные разделы (Markdown):
## Композиция и сетка
## Цветовые токены
## Типографика
## Отступы, скругления и адаптивность (Desktop 1280px → Mobile 390px)
## Анимации и микровзаимодействия
В разделе анимаций обязательно укажи реальные длительности, timing-functions/easing, :hover-эффекты карточек/кнопок, @keyframes и поведение при скролле (опираясь на переданные кадры и метаданные).`,
    userPrompt: `Блок: <${captured.tagName}> ${captured.width}×${captured.height}px (${captured.sourceUrl})
Кадров: ${captured.frames.length}
effectiveBackground: ${captured.styles.effectiveBackground} (${captured.styles.theme})
backgroundImage: ${captured.styles.backgroundImage || "none"}
Палитра: ${captured.styles.palette.join(", ")}
Шрифты: ${captured.styles.fonts.join(", ")}
Размеры шрифтов: ${captured.styles.fontSizes.join(", ")}
Сетка: display=${captured.styles.display}, grid=${captured.styles.gridTemplateColumns || "none"}, gap=${captured.styles.gap || "none"}
Web Animations: ${JSON.stringify(captured.animations.webAnimations.slice(0, 10))}
Transitions: ${JSON.stringify(captured.animations.transitions.slice(0, 10))}
@keyframes: ${captured.animations.keyframes.slice(0, 8).map((k) => k.cssText).join("\n") || "нет"}
:hover: ${captured.animations.hoverRules.slice(0, 10).map((h) => h.cssText).join("\n") || "нет"}`,
  };
}
