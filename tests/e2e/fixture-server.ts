import http from "node:http";
import type { AddressInfo } from "node:net";

export interface RecordedCmsImport {
  authorization: string | undefined;
  body: Record<string, unknown>;
}

export interface FixtureServer {
  baseUrl: string;
  receivedImports: RecordedCmsImport[];
  close: () => Promise<void>;
}

const CARD_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="220" viewBox="0 0 400 220">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f766e"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
  </defs>
  <rect width="400" height="220" fill="url(#g)"/>
  <circle cx="310" cy="70" r="46" fill="#2dd4bf" fill-opacity="0.28"/>
  <rect x="28" y="150" width="180" height="16" rx="8" fill="#f1f5f9" fill-opacity="0.85"/>
  <rect x="28" y="176" width="120" height="10" rx="5" fill="#94a3b8" fill-opacity="0.65"/>
</svg>`;

const TARIFF_HTML = `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="UTF-8" />
    <title>Тариф Бизнес Про — условия</title>
    <style>
      body { font-family: system-ui, sans-serif; margin: 0; padding: 32px; color: #0f172a; line-height: 1.6; }
      .cookie-banner { background: #fef3c7; padding: 10px; margin-bottom: 16px; }
      table { border-collapse: collapse; margin: 16px 0; }
      td, th { border: 1px solid #cbd5e1; padding: 8px 12px; }
    </style>
  </head>
  <body>
    <nav><a href="#">Главная</a> <a href="#">О компании</a></nav>
    <div class="cookie-banner">Мы используем cookies для аналитики.</div>
    <main>
      <h1>Тариф «Бизнес Про»</h1>
      <p id="target-clause">Стоимость тарифа составляет 490 000 сум в месяц при оплате за год. При помесячной оплате действует ставка 640 000 сум.</p>
      <p>Автоматическое продление договора на 12 месяцев происходит без дополнительного уведомления.</p>
      <ul>
        <li>До 10 пользователей в одной команде</li>
        <li>50 ГБ облачного пространства SSD</li>
      </ul>
      <table>
        <thead><tr><th>Опция</th><th>Условие</th></tr></thead>
        <tbody><tr><td>SLA</td><td>99,5% доступность</td></tr></tbody>
      </table>
      <p style="margin-top: 900px;">Нижний раздел договора: возврат средств при досрочном расторжении не предусмотрен.</p>
    </main>
    <footer>© 2026 Demo Tariff</footer>
  </body>
</html>`;

const COMPARE_A_HTML = `<!doctype html>
<html lang="ru">
  <head><meta charset="UTF-8" /><title>План Старт — CloudA</title></head>
  <body>
    <main>
      <h1>CloudA — План Старт</h1>
      <p>Цена: 390 000 сум в месяц. Включает 5 пользователей и 20 ГБ хранилища. Поддержка в рабочие часы.</p>
      <p>Автопродление включено по умолчанию.</p>
    </main>
  </body>
</html>`;

const COMPARE_B_HTML = `<!doctype html>
<html lang="ru">
  <head><meta charset="UTF-8" /><title>План Про — CloudB</title></head>
  <body>
    <main>
      <h1>CloudB — План Про</h1>
      <p>Цена: 490 000 сум в месяц. Включает 15 пользователей и 120 ГБ хранилища. Поддержка 24/7.</p>
      <p>Есть пропорциональный возврат за неиспользованные месяцы.</p>
    </main>
  </body>
</html>`;

const DARK_SECTION_HTML = `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="UTF-8" />
    <title>Dark Features Showcase</title>
    <style>
      * { box-sizing: border-box; }
      body {
        margin: 0;
        padding: 40px 24px;
        background: #020617;
        color: #f1f5f9;
        font-family: Inter, system-ui, sans-serif;
      }
      @keyframes floatGlow {
        0%, 100% { box-shadow: 0 0 0 0 rgba(20, 184, 166, 0.25); }
        50% { box-shadow: 0 0 24px 2px rgba(20, 184, 166, 0.55); }
      }
      #dark-features {
        max-width: 1120px;
        margin: 0 auto;
        padding: 40px 28px;
        border-radius: 20px;
        background: linear-gradient(180deg, #0b1120 0%, #0f172a 100%);
        border: 1px solid rgba(148, 163, 184, 0.2);
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 16px;
        margin-top: 24px;
      }
      .feature-card {
        background: rgba(15, 23, 42, 0.92);
        border: 1px solid rgba(148, 163, 184, 0.2);
        border-radius: 14px;
        padding: 16px;
        transition: transform 220ms ease, box-shadow 220ms ease, border-color 220ms ease;
        animation: floatGlow 3s ease-in-out infinite;
      }
      .feature-card:hover {
        transform: translateY(-4px);
        border-color: #14b8a6;
        box-shadow: 0 18px 36px -18px rgba(20, 184, 166, 0.5);
      }
      .feature-card img {
        width: 100%;
        height: 110px;
        object-fit: cover;
        border-radius: 8px;
        display: block;
        margin-bottom: 12px;
      }
    </style>
  </head>
  <body>
    <section id="dark-features">
      <h2 style="margin:0;font-size:28px;">Платформа автоматизации</h2>
      <div class="grid">
        <article class="feature-card" id="card-1">
          <img src="/assets/card.svg" alt="Аналитика" />
          <h3 style="margin:0 0 6px;">Моментальный рентген</h3>
          <p style="margin:0;color:#94a3b8;font-size:13px;">Проверка договоров и условий за 30 секунд.</p>
        </article>
        <article class="feature-card">
          <img src="/assets/card.svg" alt="Сравнение" />
          <h3 style="margin:0 0 6px;">Сравнение вкладок</h3>
          <p style="margin:0;color:#94a3b8;font-size:13px;">Таблица критериев и экспорт CSV с UTF-8 BOM.</p>
        </article>
        <article class="feature-card">
          <img src="/assets/card.svg" alt="Экспорт" />
          <h3 style="margin:0 0 6px;">Захват для CMS</h3>
          <p style="margin:0;color:#94a3b8;font-size:13px;">Перенос тёмных секций и анимаций в конструктор.</p>
        </article>
      </div>
    </section>
    <script>
      const first = document.getElementById("card-1");
      if (first && first.animate) {
        first.animate(
          [{ transform: "translateY(0px)" }, { transform: "translateY(-6px)" }, { transform: "translateY(0px)" }],
          { duration: 1400, iterations: Infinity, easing: "ease-in-out" }
        );
      }
    </script>
  </body>
</html>`;

export async function startFixtureServer(): Promise<FixtureServer> {
  const receivedImports: RecordedCmsImport[] = [];

  const server = http.createServer((req, res) => {
    const url = req.url ?? "/";

    if (req.method === "OPTIONS" && url === "/api/blocks/import") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
      });
      res.end();
      return;
    }

    if (req.method === "POST" && url === "/api/blocks/import") {
      const auth = req.headers.authorization;
      let raw = "";
      req.on("data", (chunk) => {
        raw += String(chunk);
      });
      req.on("end", () => {
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Content-Type", "application/json");
        if (auth !== "Bearer e2e-secret-token") {
          res.writeHead(401);
          res.end(JSON.stringify({ error: "Unauthorized" }));
          return;
        }
        try {
          const body = JSON.parse(raw) as Record<string, unknown>;
          if (
            typeof body.previewImage === "string" &&
            body.previewImage.length > 2000
          ) {
            res.writeHead(400);
            res.end(JSON.stringify({ error: "previewImage exceeds max(2000)" }));
            return;
          }
          receivedImports.push({ authorization: auth, body });
          res.writeHead(201);
          res.end(JSON.stringify({ block: { id: "chr-e2e-001" } }));
        } catch {
          res.writeHead(400);
          res.end(JSON.stringify({ error: "Invalid JSON" }));
        }
      });
      return;
    }

    if (url === "/assets/card.svg") {
      res.writeHead(200, { "Content-Type": "image/svg+xml" });
      res.end(CARD_SVG);
      return;
    }

    if (url === "/tariff.html") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(TARIFF_HTML);
      return;
    }

    if (url === "/compare-a.html") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(COMPARE_A_HTML);
      return;
    }

    if (url === "/compare-b.html") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(COMPARE_B_HTML);
      return;
    }

    if (url === "/dark-section.html") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(DARK_SECTION_HTML);
      return;
    }

    res.writeHead(404);
    res.end("Not found");
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    receivedImports,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      ),
  };
}
