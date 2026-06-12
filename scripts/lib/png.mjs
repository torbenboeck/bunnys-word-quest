// png.mjs — minimal zero-dependency PNG codec for the asset pipeline (Node zlib only).
//
// Shared by scripts/trim-sprites.mjs (crop/re-pad concept sprites) and
// scripts/validate-assets.mjs (bbox-coverage gate). Scope is deliberately narrow:
// 8-bit, non-interlaced PNGs (gray / rgb / palette / gray+alpha / rgba in, RGBA out).
// Anything else throws — the pipeline's sprites are gpt-image RGBA8 and a loud failure
// beats a silent mis-read.

import zlib from "node:zlib";

// Alpha values >= this count as "opaque" for bbox purposes (T-017: threshold ~40 —
// ignores faint anti-aliasing halos so the box hugs the visible art).
export const ALPHA_THRESHOLD = 40;

const PNG_SIG = "\x89PNG\r\n\x1a\n";

// ---------------------------------------------------------------- decode

// decodePng(buf) -> { width, height, data } with data = RGBA Uint8Array (4 bytes/px).
export function decodePng(buf) {
  if (buf.length < 8 || buf.toString("latin1", 0, 8) !== PNG_SIG) {
    throw new Error("not a PNG (bad signature)");
  }
  let width = 0, height = 0, bitDepth = 0, colorType = 0, interlace = 0;
  let palette = null, trns = null;
  const idat = [];

  let off = 8;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString("latin1", off + 4, off + 8);
    const dataStart = off + 8;
    if (type === "IHDR") {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colorType = buf[dataStart + 9];
      interlace = buf[dataStart + 12];
    } else if (type === "PLTE") {
      palette = buf.subarray(dataStart, dataStart + len);
    } else if (type === "tRNS") {
      trns = buf.subarray(dataStart, dataStart + len);
    } else if (type === "IDAT") {
      idat.push(buf.subarray(dataStart, dataStart + len));
    } else if (type === "IEND") {
      break;
    }
    off = dataStart + len + 4; // skip CRC
  }

  if (!width || !height) throw new Error("PNG has no IHDR");
  if (bitDepth !== 8) throw new Error(`unsupported PNG bit depth ${bitDepth} (only 8)`);
  if (interlace !== 0) throw new Error("unsupported interlaced PNG");
  const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const ch = CHANNELS[colorType];
  if (!ch) throw new Error(`unsupported PNG color type ${colorType}`);
  if (colorType === 3 && !palette) throw new Error("palette PNG without PLTE");

  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * ch;
  if (raw.length < (stride + 1) * height) throw new Error("PNG pixel data truncated");

  // Undo per-row filters (spec filters 0-4). bpp = bytes per pixel for the filter math.
  const px = new Uint8Array(stride * height);
  const bpp = ch;
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const rowIn = (stride + 1) * y + 1;
    const rowOut = stride * y;
    for (let x = 0; x < stride; x++) {
      const cur = raw[rowIn + x];
      const a = x >= bpp ? px[rowOut + x - bpp] : 0;          // left
      const b = y > 0 ? px[rowOut - stride + x] : 0;          // up
      const c = x >= bpp && y > 0 ? px[rowOut - stride + x - bpp] : 0; // up-left
      let val;
      switch (filter) {
        case 0: val = cur; break;
        case 1: val = cur + a; break;
        case 2: val = cur + b; break;
        case 3: val = cur + ((a + b) >> 1); break;
        case 4: {
          const p = a + b - c;
          const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
          val = cur + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
          break;
        }
        default: throw new Error(`unsupported PNG filter ${filter} on row ${y}`);
      }
      px[rowOut + x] = val & 0xff;
    }
  }

  // Normalise every color type to RGBA.
  const data = new Uint8Array(width * height * 4);
  for (let i = 0, o = 0; i < px.length; i += ch, o += 4) {
    let r, g, b, a = 255;
    if (colorType === 0) { r = g = b = px[i]; }
    else if (colorType === 2) { r = px[i]; g = px[i + 1]; b = px[i + 2]; }
    else if (colorType === 3) {
      const idx = px[i];
      r = palette[idx * 3]; g = palette[idx * 3 + 1]; b = palette[idx * 3 + 2];
      if (trns && idx < trns.length) a = trns[idx];
    }
    else if (colorType === 4) { r = g = b = px[i]; a = px[i + 1]; }
    else { r = px[i]; g = px[i + 1]; b = px[i + 2]; a = px[i + 3]; }
    data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = a;
  }
  return { width, height, data };
}

// ---------------------------------------------------------------- encode

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "latin1");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

// encodePng({width,height,data}) -> Buffer. Always writes RGBA8, non-interlaced, with
// a per-row adaptive filter (minimum-sum-of-absolutes heuristic) + max deflate, so the
// committed sprites stay reasonably small and byte-deterministic for identical input.
export function encodePng({ width, height, data }) {
  if (data.length !== width * height * 4) throw new Error("encodePng: data must be RGBA");
  const stride = width * 4;
  const filtered = Buffer.alloc((stride + 1) * height);
  const rowBuf = Buffer.alloc(stride);

  for (let y = 0; y < height; y++) {
    const row = data.subarray(y * stride, (y + 1) * stride);
    const prev = y > 0 ? data.subarray((y - 1) * stride, y * stride) : null;
    let bestFilter = 0, bestScore = Infinity, bestRow = null;
    for (let f = 0; f <= 4; f++) {
      let score = 0;
      for (let x = 0; x < stride; x++) {
        const a = x >= 4 ? row[x - 4] : 0;
        const b = prev ? prev[x] : 0;
        const c = x >= 4 && prev ? prev[x - 4] : 0;
        let v;
        switch (f) {
          case 0: v = row[x]; break;
          case 1: v = row[x] - a; break;
          case 2: v = row[x] - b; break;
          case 3: v = row[x] - ((a + b) >> 1); break;
          default: {
            const p = a + b - c;
            const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
            v = row[x] - (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
          }
        }
        v &= 0xff;
        rowBuf[x] = v;
        score += v < 128 ? v : 256 - v; // signed magnitude
      }
      if (score < bestScore) { bestScore = score; bestFilter = f; bestRow = Buffer.from(rowBuf); }
    }
    filtered[y * (stride + 1)] = bestFilter;
    bestRow.copy(filtered, y * (stride + 1) + 1);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type RGBA
  // [10..12] compression/filter/interlace = 0
  const idat = zlib.deflateSync(filtered, { level: 9 });
  return Buffer.concat([
    Buffer.from(PNG_SIG, "latin1"),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- analysis

// alphaBBox(img, threshold?) -> { x0, y0, x1, y1, w, h } (inclusive bounds) of pixels
// with alpha >= threshold, or null when the image is entirely below the threshold.
export function alphaBBox(img, threshold = ALPHA_THRESHOLD) {
  const { width, height, data } = img;
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] >= threshold) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// Fraction of the canvas's long edge that the opaque bbox spans (the T-017 coverage
// metric: 1.0 = art touches both edges, 0.26 = the pre-trim "speck in a big canvas").
export function bboxSpan(img, threshold = ALPHA_THRESHOLD) {
  const box = alphaBBox(img, threshold);
  if (!box) return 0;
  return Math.max(box.w, box.h) / Math.max(img.width, img.height);
}

// avgOpaqueLuminance(img, threshold?) -> mean Rec.709 luma (0..255) over pixels with
// alpha >= threshold, or null when nothing is opaque. The T-018 darkness metric:
// near-black art (hat.png ~53) is invisible on the dark board theme without a light
// backdrop behind the picto.
export function avgOpaqueLuminance(img, threshold = ALPHA_THRESHOLD) {
  const { width, height, data } = img;
  let sum = 0, n = 0;
  for (let i = 0; i < width * height * 4; i += 4) {
    if (data[i + 3] >= threshold) {
      sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      n++;
    }
  }
  return n ? sum / n : null;
}
