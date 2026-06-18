#!/usr/bin/env node
// trim-sprites.mjs — T-017: make concept sprites fill their canvas.
//
// The gpt-image concept sprites arrive with the subject floating in a huge transparent
// 1024x1024 canvas (measured opaque bbox: 19-36% of the edge), so the rendered picto is
// a speck inside the HUD/quiz cell. This script normalises each sprite IN PLACE:
//
//   1. find the opaque bounding box (alpha >= ALPHA_THRESHOLD, ~40 — ignores faint halos)
//   2. crop to it
//   3. scale UP (nearest-neighbour, aspect preserved — pad the short side, never stretch)
//      so the long side spans the canvas minus a uniform ~4% margin per side
//   4. re-centre on the SAME square canvas size (1024x1024) and overwrite the file
//
// Keeping the canvas at its original edge (rather than emitting variable-size crops)
// preserves the manifest "size": "1024x1024" contract and gen-image's output shape —
// see docs/decisions.md [PROVISIONAL] T-017. Nearest-neighbour is safe here: every
// run today UPSCALES (>=2.5x), so no source row/column is dropped, and the browser
// still smooth-downscales to the ~64px picto cell (T-012 decision).
//
// Deterministic: output is a pure function of the input bytes (no wall-clock, no rng).
// Idempotent: a sprite whose bbox already spans SKIP_MIN..SKIP_MAX of a square canvas
// is left untouched, so the second run is a byte-stable no-op (a fresh trim lands at
// ~92%, inside the band). The band's floor sits above validate-assets' 85% FAIL line,
// so "skipped" can never mean "fails the gate".
//
// The bunny spritesheet is a FRAME SHEET (frames positioned on a fixed grid) — cropping
// it would break the measured per-frame crop table. It lives outside --dir and is also
// guarded by name.
//
// Usage:
//   node scripts/trim-sprites.mjs            # trim everything under assets/concepts
//   node scripts/trim-sprites.mjs --check    # report only; exit 1 if anything would change
//   node scripts/trim-sprites.mjs --dir <d>  # alternate sprite directory

import { readFile, writeFile, readdir } from "node:fs/promises";
import { join, basename } from "node:path";
import { decodePng, encodePng, alphaBBox, ALPHA_THRESHOLD } from "./lib/png.mjs";

const MARGIN_FRAC = 0.04; // uniform margin per side, as a fraction of the canvas edge
const SKIP_MIN = 0.86;    // already-trimmed band: skip (idempotency); floor > the 85% gate
const SKIP_MAX = 0.95;    // above this the art is tighter than the ~4% margin asks — re-pad

const args = process.argv.slice(2);
let dir = "assets/concepts";
let checkOnly = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--dir") dir = args[++i];
  else if (args[i] === "--check") checkOnly = true;
  else { console.error(`trim-sprites: unknown arg ${args[i]}`); process.exit(2); }
}

function trim(img) {
  const box = alphaBBox(img, ALPHA_THRESHOLD);
  if (!box) return { error: "fully transparent (no pixel above alpha threshold)" };
  const edge = Math.max(img.width, img.height);
  const span = Math.max(box.w, box.h) / edge;
  if (img.width === img.height && span >= SKIP_MIN && span <= SKIP_MAX) {
    return { skipped: true, span };
  }

  const margin = Math.round(edge * MARGIN_FRAC);
  const inner = edge - 2 * margin;
  // Long side maps exactly to `inner`; the short side scales by the same factor.
  const scale = inner / Math.max(box.w, box.h);
  const tw = box.w >= box.h ? inner : Math.max(1, Math.round(box.w * scale));
  const th = box.h > box.w ? inner : Math.max(1, Math.round(box.h * scale));
  const ox = (edge - tw) >> 1;
  const oy = (edge - th) >> 1;

  const out = new Uint8Array(edge * edge * 4);
  for (let y = 0; y < th; y++) {
    const sy = box.y0 + Math.min(box.h - 1, Math.floor(((y + 0.5) * box.h) / th));
    for (let x = 0; x < tw; x++) {
      const sx = box.x0 + Math.min(box.w - 1, Math.floor(((x + 0.5) * box.w) / tw));
      const si = (sy * img.width + sx) * 4;
      const di = ((oy + y) * edge + (ox + x)) * 4;
      out[di] = img.data[si];
      out[di + 1] = img.data[si + 1];
      out[di + 2] = img.data[si + 2];
      out[di + 3] = img.data[si + 3];
    }
  }
  return { image: { width: edge, height: edge, data: out }, span, newSpan: inner / edge };
}

async function main() {
  const files = (await readdir(dir)).filter((f) => f.toLowerCase().endsWith(".png")).sort();
  if (!files.length) { console.error(`trim-sprites: no PNGs under ${dir}`); process.exit(1); }

  let trimmed = 0, skipped = 0, errors = 0;
  for (const f of files) {
    if (/spritesheet/i.test(f)) { console.log(`GUARD ${f}: frame sheet, never trimmed`); skipped++; continue; }
    const path = join(dir, f);
    let result;
    try {
      result = trim(decodePng(await readFile(path)));
    } catch (e) {
      result = { error: e.message };
    }
    if (result.error) { console.error(`FAIL  ${f}: ${result.error}`); errors++; continue; }
    if (result.skipped) { skipped++; continue; }
    trimmed++;
    console.log(
      `${checkOnly ? "WOULD" : "TRIM "} ${basename(f)}: bbox ${(result.span * 100).toFixed(1)}% -> ${(result.newSpan * 100).toFixed(1)}% of edge`
    );
    if (!checkOnly) await writeFile(path, encodePng(result.image));
  }

  console.log(`trim-sprites: ${trimmed} ${checkOnly ? "would change" : "trimmed"}, ${skipped} already good, ${errors} errors.`);
  process.exit(errors ? 1 : checkOnly && trimmed ? 1 : 0);
}

main();
