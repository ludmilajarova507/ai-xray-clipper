import type { ExtractedImage } from "../shared/types/clipper";

const MAX_IMAGES = 10;
const MAX_SKELETON_LENGTH = 14000;

function toAbsoluteHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith("data:") || trimmed.startsWith("blob:")) {
    return null;
  }
  try {
    const resolved = new URL(trimmed, document.baseURI);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
      return null;
    }
    return resolved.href;
  } catch {
    return null;
  }
}

function extractCssBgUrls(bgImage: string): string[] {
  const urls: string[] = [];
  const regex = /url\(\s*["']?([^"')]+)["']?\s*\)/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(bgImage)) !== null) {
    const abs = toAbsoluteHttpUrl(match[1]);
    if (abs) urls.push(abs);
  }
  return urls;
}

export function extractHtmlSkeletonAndImages(root: Element): {
  htmlSkeleton: string;
  images: ExtractedImage[];
} {
  const images: ExtractedImage[] = [];
  const seenUrls = new Set<string>();

  const pushImage = (url: string, alt: string, source: "img" | "background") => {
    if (images.length >= MAX_IMAGES || seenUrls.has(url)) return;
    seenUrls.add(url);
    images.push({ url, alt: alt.slice(0, 120), source });
  };

  // Real <img> elements
  root.querySelectorAll("img").forEach((img) => {
    const candidate =
      img.currentSrc ||
      img.getAttribute("src") ||
      img.getAttribute("data-src") ||
      "";
    const abs = toAbsoluteHttpUrl(candidate);
    if (abs) {
      pushImage(abs, img.alt || "", "img");
    }
  });

  // Computed background-image URLs
  const allNodes = [root, ...Array.from(root.querySelectorAll("*")).slice(0, 80)];
  for (const node of allNodes) {
    if (images.length >= MAX_IMAGES) break;
    const bg = window.getComputedStyle(node).backgroundImage;
    if (!bg || bg === "none" || !bg.includes("url(")) continue;
    for (const url of extractCssBgUrls(bg)) {
      pushImage(url, node.getAttribute("aria-label") || "", "background");
    }
  }

  // Build cleaned HTML skeleton preserving real absolute <img> URLs
  const clone = root.cloneNode(true) as Element;
  clone.querySelectorAll("script, noscript, template, style").forEach((el) => el.remove());

  clone.querySelectorAll("img").forEach((img) => {
    const rawSrc = img.getAttribute("src") || img.getAttribute("data-src") || "";
    const abs = toAbsoluteHttpUrl(rawSrc);
    if (abs) {
      img.setAttribute("src", abs);
    }
    img.removeAttribute("srcset");
    img.removeAttribute("sizes");
  });

  clone.querySelectorAll("svg").forEach((svg) => {
    if (svg.outerHTML.length > 500) {
      const w = svg.getAttribute("width") || "24";
      const h = svg.getAttribute("height") || "24";
      const placeholder = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      placeholder.setAttribute("data-placeholder", "icon");
      placeholder.setAttribute("width", w);
      placeholder.setAttribute("height", h);
      svg.replaceWith(placeholder);
    }
  });

  const htmlSkeleton = clone.outerHTML
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, MAX_SKELETON_LENGTH);

  return { htmlSkeleton, images };
}
