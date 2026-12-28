import JSZip from "jszip";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sanitizeGeneratedBlockHtml } from "../../src/background/clipper-runner";
import { selectCompatiblePreviewImage } from "../../src/background/cms-client";
import { testGroqKey } from "../../src/background/llm/groq";
import { runTextCompletion, runVisionTask } from "../../src/background/llm/router";
import { VisionRequiredError } from "../../src/shared/types/ai";
import { DEFAULT_SETTINGS } from "../../src/shared/types/storage";
import { exportBlockAsZip } from "../../src/shared/utils/zip";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("LLM router", () => {
  it("falls back from Gemini to Groq for text tasks in auto mode", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { message: "boom" } }), { status: 500 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: "Ответ от Groq" } }],
          }),
          { status: 200 },
        ),
      );

    const res = await runTextCompletion(
      {
        ...DEFAULT_SETTINGS,
        providerMode: "auto",
        geminiApiKey: "gem-key",
        groqApiKey: "groq-key",
      },
      { messages: [{ role: "user", content: "Привет" }] },
    );

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(res.provider).toBe("groq");
    expect(res.fallbackUsed).toBe(true);
    expect(res.text).toBe("Ответ от Groq");
  });

  it("STRICTLY refuses text fallback in runVisionTask when Gemini key is missing", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    await expect(
      runVisionTask(
        {
          ...DEFAULT_SETTINGS,
          providerMode: "auto",
          geminiApiKey: "",
          groqApiKey: "groq-key-present",
        },
        {
          prompt: "Воссоздай блок",
          frames: [{ dataUrl: "data:image/jpeg;base64,/9j/4AAQ" }],
        },
      ),
    ).rejects.toThrow(VisionRequiredError);

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("STRICTLY refuses Groq fallback when Gemini Vision returns 500", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { message: "Internal" } }), { status: 500 }),
      );

    await expect(
      runVisionTask(
        {
          ...DEFAULT_SETTINGS,
          providerMode: "auto",
          geminiApiKey: "gem-key",
          groqApiKey: "groq-key",
        },
        {
          prompt: "Воссоздай блок",
          frames: [{ dataUrl: "data:image/jpeg;base64,/9j/4AAQ" }],
        },
      ),
    ).rejects.toMatchObject({ code: "VISION_REQUIRED_ERROR", retryable: true });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0][0])).toContain("generativelanguage.googleapis.com");
  });

  it("tests Groq key with reasoning_effort=low and max_completion_tokens=256", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: { content: "", reasoning: "User asked to reply OK." },
              },
            ],
          }),
          { status: 200 },
        ),
      );

    const result = await testGroqKey("gsk_test_123");
    expect(result.ok).toBe(true);
    expect(result.provider).toBe("groq");

    const sentBody = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body));
    expect(sentBody.max_completion_tokens).toBe(256);
    expect(sentBody.reasoning_effort).toBe("low");
  });
});

describe("Block Clipper sanitization, CMS previewImage, and ZIP", () => {
  it("strips external scripts and Tailwind CDN while preserving safe inline script", () => {
    const raw = `<section class="cb-block-test">
      <link rel="stylesheet" href="https://cdn.tailwindcss.com/app.css" />
      <script src="https://evil.example/tracker.js"></script>
      <a href="javascript:alert(1)">Link</a>
      <img src="https://cdn.example/pic.jpg" alt="pic" />
      <script>console.log("tabs-ready");</script>
    </section>`;

    const clean = sanitizeGeneratedBlockHtml(raw);
    expect(clean).not.toContain("evil.example/tracker.js");
    expect(clean).not.toContain("cdn.tailwindcss.com");
    expect(clean).not.toContain("javascript:alert(1)");
    expect(clean).toContain('referrerpolicy="no-referrer"');
    expect(clean).toContain('console.log("tabs-ready")');
  });

  it("keeps CMS previewImage <= 1900 chars or falls back to https image URL", () => {
    expect(selectCompatiblePreviewImage("data:image/jpeg;base64,short")).toBe(
      "data:image/jpeg;base64,short",
    );
    const tooLong = `data:image/jpeg;base64,${"A".repeat(2500)}`;
    expect(
      selectCompatiblePreviewImage(tooLong, ["https://example.com/photo.jpg"]),
    ).toBe("https://example.com/photo.jpg");
    expect(
      selectCompatiblePreviewImage(tooLong, [`https://example.com/${"x".repeat(2100)}`]),
    ).toBeUndefined();
  });

  it("exports standalone ZIP containing index.html, block.html, block.json and design-prompt.md", async () => {
    const blob = await exportBlockAsZip({
      name: "Dark Features",
      category: "features",
      sourceUrl: "https://example.com/features",
      html: `<section class="cb-x"><script>window.ok=1;</script></section>`,
      designPrompt: "## Анимации и микровзаимодействия\nHover 220ms",
      fields: {
        ru: { title: "Заголовок" },
        uz: { title: "Sarlavha" },
      },
    });

    const loaded = await JSZip.loadAsync(await blob.arrayBuffer());
    expect(Object.keys(loaded.files)).toEqual(
      expect.arrayContaining([
        "index.html",
        "block.html",
        "block.json",
        "design-prompt.md",
      ]),
    );
    const indexHtml = await loaded.file("index.html")!.async("string");
    expect(indexHtml).toContain("<script>window.ok=1;</script>");
  });
});
