import type { ComputedStyleSnapshot } from "../shared/types/clipper";

interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export function parseRgba(input: string): RgbaColor | null {
  const value = input.trim().toLowerCase();
  if (!value || value === "transparent") return null;

  const rgbaMatch =
    /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+))?\s*\)$/i.exec(
      value,
    );
  if (rgbaMatch) {
    return {
      r: Math.min(255, Math.max(0, Number(rgbaMatch[1]))),
      g: Math.min(255, Math.max(0, Number(rgbaMatch[2]))),
      b: Math.min(255, Math.max(0, Number(rgbaMatch[3]))),
      a: rgbaMatch[4] === undefined ? 1 : Math.min(1, Math.max(0, Number(rgbaMatch[4]))),
    };
  }

  const hexMatch = /^#([0-9a-f]{3,8})$/i.exec(value);
  if (hexMatch) {
    const hex = hexMatch[1];
    if (hex.length === 3) {
      return {
        r: parseInt(hex[0] + hex[0], 16),
        g: parseInt(hex[1] + hex[1], 16),
        b: parseInt(hex[2] + hex[2], 16),
        a: 1,
      };
    }
    if (hex.length === 6 || hex.length === 8) {
      return {
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16),
        a: hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1,
      };
    }
  }

  return null;
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.round(Math.min(255, Math.max(0, n)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function relativeLuminance(r: number, g: number, b: number): number {
  const normalize = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * normalize(r) + 0.7152 * normalize(g) + 0.0722 * normalize(b);
}

function extractFirstColorFromGradient(bgImage: string): RgbaColor | null {
  const match = /(rgba?\([^)]+\)|#[0-9a-f]{3,8})/i.exec(bgImage);
  if (!match) return null;
  return parseRgba(match[1]);
}

export function resolveEffectiveBackground(el: Element): {
  effectiveBackground: string;
  backgroundImage: string;
  theme: "dark" | "light";
} {
  let current: Element | null = el;
  let capturedBgImage = "";

  while (current) {
    const style = window.getComputedStyle(current);
    const bgImage = style.backgroundImage;
    const bgColor = parseRgba(style.backgroundColor);

    if (!capturedBgImage && bgImage && bgImage !== "none") {
      capturedBgImage = bgImage;
    }

    if (bgColor && bgColor.a > 0.05) {
      const lum = relativeLuminance(bgColor.r, bgColor.g, bgColor.b);
      return {
        effectiveBackground: rgbToHex(bgColor.r, bgColor.g, bgColor.b),
        backgroundImage: capturedBgImage,
        theme: lum < 0.42 ? "dark" : "light",
      };
    }

    if (bgImage && bgImage !== "none" && /gradient/i.test(bgImage)) {
      const firstGradColor = extractFirstColorFromGradient(bgImage);
      if (firstGradColor) {
        const lum = relativeLuminance(
          firstGradColor.r,
          firstGradColor.g,
          firstGradColor.b,
        );
        return {
          effectiveBackground: rgbToHex(
            firstGradColor.r,
            firstGradColor.g,
            firstGradColor.b,
          ),
          backgroundImage: bgImage,
          theme: lum < 0.42 ? "dark" : "light",
        };
      }
    }

    current = current.parentElement;
  }

  return {
    effectiveBackground: "#ffffff",
    backgroundImage: capturedBgImage,
    theme: "light",
  };
}

function cleanFontFamily(fontFamily: string): string[] {
  return fontFamily
    .split(",")
    .map((part) => part.trim().replace(/^["']|["']$/g, ""))
    .filter((name) => name.length > 0 && name.length < 48);
}

function summarizeCardStyle(el: Element): string | null {
  const s = window.getComputedStyle(el);
  const bg = parseRgba(s.backgroundColor);
  const hasBorder = parseFloat(s.borderTopWidth) > 0;
  const hasShadow = s.boxShadow && s.boxShadow !== "none";
  const hasRadius = parseFloat(s.borderRadius) >= 4;
  if (!bg && !hasBorder && !hasShadow && !hasRadius) return null;

  const parts: string[] = [];
  if (bg && bg.a > 0.03) parts.push(`bg=${s.backgroundColor}`);
  if (hasBorder) parts.push(`border=${s.borderTopWidth} ${s.borderTopColor}`);
  if (hasRadius) parts.push(`radius=${s.borderRadius}`);
  if (hasShadow) parts.push(`shadow=${s.boxShadow.slice(0, 60)}`);
  parts.push(`pad=${s.padding}`);
  return parts.join(", ");
}

export function extractComputedStyles(el: Element): ComputedStyleSnapshot {
  const rootStyle = window.getComputedStyle(el);
  const { effectiveBackground, backgroundImage, theme } =
    resolveEffectiveBackground(el);

  const paletteSet = new Set<string>([effectiveBackground]);
  const accentSet = new Set<string>();
  const fontSet = new Set<string>();
  const fontSizeSet = new Set<string>();
  const cardStyles: string[] = [];
  const buttonStyles: string[] = [];

  for (const font of cleanFontFamily(rootStyle.fontFamily).slice(0, 2)) {
    fontSet.add(font);
  }
  fontSizeSet.add(rootStyle.fontSize);

  const descendants = Array.from(el.querySelectorAll("*")).slice(0, 60);
  for (const child of descendants) {
    const cs = window.getComputedStyle(child);
    const color = parseRgba(cs.color);
    if (color && color.a > 0.2) {
      const hex = rgbToHex(color.r, color.g, color.b);
      paletteSet.add(hex);
      const max = Math.max(color.r, color.g, color.b);
      const min = Math.min(color.r, color.g, color.b);
      if (max - min > 45) accentSet.add(hex);
    }

    const bg = parseRgba(cs.backgroundColor);
    if (bg && bg.a > 0.1) {
      const hex = rgbToHex(bg.r, bg.g, bg.b);
      paletteSet.add(hex);
      const max = Math.max(bg.r, bg.g, bg.b);
      const min = Math.min(bg.r, bg.g, bg.b);
      if (max - min > 45) accentSet.add(hex);
    }

    for (const font of cleanFontFamily(cs.fontFamily).slice(0, 1)) {
      if (fontSet.size < 4) fontSet.add(font);
    }

    if (fontSizeSet.size < 6 && /^H[1-6]|P|BUTTON|A|SPAN$/.test(child.tagName)) {
      fontSizeSet.add(cs.fontSize);
    }

    if (
      cardStyles.length < 4 &&
      (child.tagName === "ARTICLE" || /card|item|tile|feature|plan/i.test(child.className?.toString?.() ?? ""))
    ) {
      const summary = summarizeCardStyle(child);
      if (summary && !cardStyles.includes(summary)) {
        cardStyles.push(summary);
      }
    }

    if (
      buttonStyles.length < 4 &&
      (child.tagName === "BUTTON" ||
        (child.tagName === "A" && /btn|button|cta/i.test(child.className?.toString?.() ?? "")))
    ) {
      const summary = summarizeCardStyle(child);
      if (summary && !buttonStyles.includes(summary)) {
        buttonStyles.push(summary);
      }
    }
  }

  return {
    effectiveBackground,
    backgroundImage,
    theme,
    textColor: rootStyle.color,
    accentColors: Array.from(accentSet).slice(0, 5),
    palette: Array.from(paletteSet).slice(0, 8),
    fonts: Array.from(fontSet).slice(0, 4),
    fontSizes: Array.from(fontSizeSet).slice(0, 6),
    borderRadius: rootStyle.borderRadius,
    padding: rootStyle.padding,
    display: rootStyle.display,
    gridTemplateColumns:
      rootStyle.gridTemplateColumns && rootStyle.gridTemplateColumns !== "none"
        ? rootStyle.gridTemplateColumns
        : undefined,
    gap: rootStyle.gap && rootStyle.gap !== "normal" ? rootStyle.gap : undefined,
    cardStyles,
    buttonStyles,
  };
}
