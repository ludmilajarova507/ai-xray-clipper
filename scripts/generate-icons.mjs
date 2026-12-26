import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const iconsDir = path.join(rootDir, "public", "icons");

const SIZES = [16, 32, 48, 128];

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter none
    rgba.copy(raw, rowStart + 1, y * stride, y * stride + stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", compressed),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

function roundedRectSignedDist(px, py, size, radius) {
  const cx = size / 2;
  const cy = size / 2;
  const hw = size / 2 - radius;
  const hh = size / 2 - radius;
  const dx = Math.max(Math.abs(px - cx) - hw, 0);
  const dy = Math.max(Math.abs(py - cy) - hh, 0);
  return Math.hypot(dx, dy) - radius;
}

function blendPixel(buf, idx, r, g, b, a) {
  const alpha = Math.max(0, Math.min(1, a));
  const inv = 1 - alpha;
  buf[idx] = Math.round(r * alpha + buf[idx] * inv);
  buf[idx + 1] = Math.round(g * alpha + buf[idx + 1] * inv);
  buf[idx + 2] = Math.round(b * alpha + buf[idx + 2] * inv);
  buf[idx + 3] = Math.round(Math.max(buf[idx + 3], alpha * 255));
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const radius = size * 0.22;

  const pad = size * 0.2;
  const arm = size * 0.22;
  const stroke = Math.max(1.2, size * 0.085);

  const lineThick = Math.max(1.1, size * 0.075);
  const lineLeft = size * 0.3;
  const lineRight = size * 0.7;
  const y1 = size * 0.38;
  const y2 = size * 0.5;
  const y3 = size * 0.62;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const px = x + 0.5;
      const py = y + 0.5;

      const dist = roundedRectSignedDist(px, py, size, radius);
      if (dist > 0.75) continue;

      const edgeAlpha = Math.max(0, Math.min(1, 0.75 - dist));
      // Subtle slate gradient (#0F172A -> #1E293B)
      const t = py / size;
      const bgR = Math.round(15 + t * 12);
      const bgG = Math.round(23 + t * 16);
      const bgB = Math.round(42 + t * 18);
      rgba[idx] = bgR;
      rgba[idx + 1] = bgG;
      rgba[idx + 2] = bgB;
      rgba[idx + 3] = Math.round(edgeAlpha * 255);

      // Subtle inner border
      if (dist > -Math.max(1, size * 0.03) && dist <= 0) {
        blendPixel(rgba, idx, 51, 65, 85, 0.7 * edgeAlpha);
      }

      // Corner viewfinder brackets (#14B8A6)
      const inLeft = px >= pad && px <= pad + stroke;
      const inRight = px >= size - pad - stroke && px <= size - pad;
      const inTop = py >= pad && py <= pad + stroke;
      const inBottom = py >= size - pad - stroke && py <= size - pad;

      const inTopArm = py >= pad && py <= pad + arm;
      const inBottomArm = py >= size - pad - arm && py <= size - pad;
      const inLeftArm = px >= pad && px <= pad + arm;
      const inRightArm = px >= size - pad - arm && px <= size - pad;

      const isBracket =
        (inLeft && (inTopArm || inBottomArm)) ||
        (inRight && (inTopArm || inBottomArm)) ||
        (inTop && (inLeftArm || inRightArm)) ||
        (inBottom && (inLeftArm || inRightArm));

      if (isBracket) {
        blendPixel(rgba, idx, 20, 184, 166, 0.98 * edgeAlpha);
      }

      // X-ray horizontal scan lines (#FFFFFF + #14B8A6 accent middle bar)
      const inScanBar = (cy, rightEnd) =>
        px >= lineLeft &&
        px <= rightEnd &&
        Math.abs(py - cy) <= lineThick / 2;

      if (inScanBar(y1, lineRight - size * 0.06)) {
        blendPixel(rgba, idx, 241, 245, 249, 0.9 * edgeAlpha);
      }
      if (inScanBar(y2, lineRight)) {
        blendPixel(rgba, idx, 45, 212, 191, 1 * edgeAlpha);
      }
      if (inScanBar(y3, lineRight - size * 0.14)) {
        blendPixel(rgba, idx, 241, 245, 249, 0.85 * edgeAlpha);
      }
    }
  }

  return encodePng(size, size, rgba);
}

fs.mkdirSync(iconsDir, { recursive: true });
for (const size of SIZES) {
  const png = renderIcon(size);
  const outPath = path.join(iconsDir, `icon-${size}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`Generated ${path.relative(rootDir, outPath)} (${png.length} bytes)`);
}
