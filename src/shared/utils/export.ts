import type { CompareResult } from "../types/compare";

function escapeMarkdownCell(value: string): string {
  return value.replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();
}

export function compareResultToMarkdown(result: CompareResult): string {
  const lines: string[] = [];
  const dateStr = new Date(result.createdAt).toLocaleString("ru-RU");

  lines.push("# Сравнение вкладок");
  lines.push("");
  lines.push(`**Дата:** ${dateStr}`);
  if (result.goal.trim()) {
    lines.push(`**Критерий / цель:** ${result.goal.trim()}`);
  }
  lines.push("");

  lines.push("## Итоговый вердикт");
  lines.push("");
  lines.push(result.verdict.trim());
  lines.push("");

  lines.push("## Сравнительная таблица");
  lines.push("");

  const headerCells = [
    "Критерий",
    ...result.columns.map(
      (col) =>
        `[${escapeMarkdownCell(col.title)} (${escapeMarkdownCell(col.domain)})](${col.url})`,
    ),
  ];
  lines.push(`| ${headerCells.join(" | ")} |`);
  lines.push(`| ${headerCells.map(() => "---").join(" | ")} |`);

  for (const row of result.rows) {
    const cells = [
      `**${escapeMarkdownCell(row.criterion)}**`,
      ...row.values.map((val, idx) => {
        const clean = escapeMarkdownCell(val);
        return row.bestIndex === idx ? `**${clean} ★**` : clean;
      }),
    ];
    lines.push(`| ${cells.join(" | ")} |`);
  }

  lines.push("");
  lines.push(
    `_Провайдер: ${result.provider === "gemini" ? "Gemini" : "Groq"} · ${result.model}${result.fallbackUsed ? " (fallback)" : ""}_`,
  );

  return lines.join("\n");
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/\r?\n/g, " ").trim();
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function compareResultToCsv(result: CompareResult): string {
  const BOM = "\uFEFF";
  const rows: string[] = [];

  const header = [
    "Критерий",
    ...result.columns.map((col) => `${col.title} (${col.domain})`),
    "Лучший вариант",
    "Примечание",
  ];
  rows.push(header.map(escapeCsvCell).join(";"));

  for (const row of result.rows) {
    const bestLabel =
      row.bestIndex !== null && result.columns[row.bestIndex]
        ? result.columns[row.bestIndex].title
        : "";
    rows.push(
      [
        row.criterion,
        ...row.values,
        bestLabel,
        row.note ?? "",
      ]
        .map(escapeCsvCell)
        .join(";"),
    );
  }

  rows.push("");
  rows.push(["Итоговый вердикт", result.verdict].map(escapeCsvCell).join(";"));

  return BOM + rows.join("\r\n");
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
