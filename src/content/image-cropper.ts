const MAX_CROP_WIDTH = 1280;
const JPEG_QUALITY = 0.82;

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Не удалось декодировать скриншот вкладки."));
    img.src = dataUrl;
  });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export async function cropVisibleTabToElement(
  fullDataUrl: string,
  rect: DOMRect,
): Promise<string> {
  const img = await loadImage(fullDataUrl);
  const scaleX = img.naturalWidth / Math.max(1, window.innerWidth);
  const scaleY = img.naturalHeight / Math.max(1, window.innerHeight);

  const sx = Math.max(0, Math.floor(rect.left * scaleX));
  const sy = Math.max(0, Math.floor(rect.top * scaleY));
  const sw = Math.max(
    1,
    Math.min(img.naturalWidth - sx, Math.ceil(rect.width * scaleX)),
  );
  const sh = Math.max(
    1,
    Math.min(img.naturalHeight - sy, Math.ceil(rect.height * scaleY)),
  );

  const outScale = sw > MAX_CROP_WIDTH ? MAX_CROP_WIDTH / sw : 1;
  const dw = Math.max(1, Math.round(sw * outScale));
  const dh = Math.max(1, Math.round(sh * outScale));

  const canvas = document.createElement("canvas");
  canvas.width = dw;
  canvas.height = dh;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D контекст недоступен.");
  }

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
  return canvas.toDataURL("image/jpeg", JPEG_QUALITY);
}

/**
 * Compresses a JPEG frame down to <= 1850 chars so it satisfies
 * sitecraft-cms validation (previewImage max length = 2000).
 */
export async function createCompactPreviewThumbnail(
  dataUrl: string,
  maxChars = 1850,
): Promise<string | undefined> {
  const img = await loadImage(dataUrl);
  const attempts: Array<[number, number]> = [
    [96, 0.45],
    [80, 0.35],
    [64, 0.3],
    [48, 0.25],
    [36, 0.2],
  ];

  for (const [targetW, quality] of attempts) {
    const ratio = img.naturalHeight / Math.max(1, img.naturalWidth);
    const w = Math.max(16, Math.min(targetW, img.naturalWidth));
    const h = Math.max(12, Math.round(w * ratio));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    ctx.drawImage(img, 0, 0, w, h);
    const thumb = canvas.toDataURL("image/jpeg", quality);
    if (thumb.length <= maxChars) {
      return thumb;
    }
  }

  return undefined;
}

export async function captureBlockFrames(
  el: Element,
  captureMotion: boolean,
  requestTabScreenshot: () => Promise<string>,
): Promise<string[]> {
  const totalFrames = captureMotion ? 3 : 1;
  const frames: string[] = [];

  for (let i = 0; i < totalFrames; i++) {
    if (i > 0) {
      await delay(350);
    }
    const rect = el.getBoundingClientRect();
    const rawScreenshot = await requestTabScreenshot();
    const cropped = await cropVisibleTabToElement(rawScreenshot, rect);
    frames.push(cropped);
  }

  return frames;
}
