import JSZip from "jszip";
import type { CmsCategory } from "../types/clipper";

export interface ExportBlockZipInput {
  name: string;
  category: CmsCategory;
  sourceUrl: string;
  html: string;
  designPrompt?: string;
  fields: {
    ru: Record<string, string>;
    uz: Record<string, string>;
  };
}

function buildStandaloneHtmlDocument(title: string, blockHtml: string): string {
  const safeTitle = title
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

  return `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
    <style>
      html, body {
        margin: 0;
        padding: 0;
        font-family: Inter, "Segoe UI", system-ui, -apple-system, sans-serif;
      }
    </style>
  </head>
  <body>
${blockHtml}
  </body>
</html>
`;
}

export async function exportBlockAsZip(input: ExportBlockZipInput): Promise<Blob> {
  const zip = new JSZip();
  zip.file("index.html", buildStandaloneHtmlDocument(input.name, input.html));
  zip.file("block.html", input.html);
  zip.file(
    "block.json",
    JSON.stringify(
      {
        name: input.name,
        category: input.category,
        sourceUrl: input.sourceUrl,
        fields: input.fields,
        exportedAt: new Date().toISOString(),
      },
      null,
      2,
    ),
  );

  if (input.designPrompt?.trim()) {
    zip.file("design-prompt.md", input.designPrompt.trim());
  }

  return zip.generateAsync({ type: "blob" });
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
