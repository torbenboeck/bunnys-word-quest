#!/usr/bin/env node
// validate-assets.mjs — executable PASS/FAIL gate for the asset pipeline.
//
// Checks generated assets against the manifest so the art track has a hard gate, not a
// "looks fine" eyeball. Designed to be a verification.md Check: it prints a summary and
// exits non-zero on any failure.
//
// What it verifies per manifest entry:
//   - the output file exists (missing => FAIL, unless the entry is "pending": true —
//     honored for 2D concept sprites too, e.g. the 100 T-030 ids awaiting Codex art;
//     under --strict, pending-missing is a FAIL again so a release never ships gaps)
//   - 2D PNGs: dimensions match the declared "size" (when given)
//   - 2D sprites/ui/icons (or background:"transparent"): the PNG actually has alpha
//   - 3D: the file uses an allowed model extension
//
// What it verifies for the concept catalog (spec/02 "every concept has an image, 1:1"):
//   - every concept's image file exists and passes the 2D sprite checks above
//   - no two concepts share an image file (1:1 by id)
//   - no orphan files under the concept image directory ("exactly one image per catalog id")
//
// Concept-sprite coverage gate (T-017): any PNG under assets/concepts/ must have an opaque
// bounding box spanning >= 85% of the canvas edge, else FAIL — the regression guard for
// scripts/trim-sprites.mjs (untrimmed gpt-image output floats at ~19-36%). Scoped by
// path so the bunny frame sheet (assets/) is never measured.
//
// Concept-sprite darkness check (T-018): WARN (never FAIL) when a concept sprite's
// average opaque luminance is < 60/255 — dark art reads as a black blob on the dark
// board theme. The UI renders a light backdrop behind every picto, so dark art ships;
// the warning just flags future art that leans on that backdrop.
//
// Node-only, zero dependencies (PNG decoding lives in scripts/lib/png.mjs).
//
// Usage:
//   node scripts/validate-assets.mjs [--manifest assets/_src/assets.json] [--catalog catalog.json] [--strict]
//   With no explicit --manifest/--catalog, both defaults are checked when present
//   (at least one must exist — fail-closed).
//   --strict  => "pending" 3D entries are treated as failures too (release gate).

import { readFile, readdir, access } from "node:fs/promises";
import { extname, dirname } from "node:path";
import { decodePng, bboxSpan, avgOpaqueLuminance } from "./lib/png.mjs";

const args = process.argv.slice(2);
let manifestPath = "";
let catalogPath = "";
let explicit = false;
let strict = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--manifest") { manifestPath = args[++i]; explicit = true; }
  else if (args[i] === "--catalog") { catalogPath = args[++i]; explicit = true; }
  else if (args[i] === "--strict") strict = true;
}

const TRANSPARENT_TYPES = new Set(["sprite", "sheet", "ui", "icon"]);
const MODEL_3D_EXTS = new Set([".glb", ".gltf", ".obj", ".fbx", ".usdz"]);
// T-017 coverage gate: concept sprites must fill their canvas (post trim-sprites.mjs).
const MIN_BBOX_SPAN = 0.85;
// T-018 darkness advisory: avg opaque luminance below this earns a WARNING (the UI's
// light picto backdrop keeps such art visible, but new art this dark deserves a look).
const MIN_AVG_LUMINANCE = 60;
const CONCEPT_DIR_RE = /(^|[\\/])assets[\\/]concepts[\\/]/;

const exists = (p) => access(p).then(() => true, () => false);
const fails = [];
const warns = [];
// Concept files are checked twice (manifest entry + catalog concept) — decode once.
const spanCache = new Map(); // file path -> bbox span fraction, or Error message string

// Parse a PNG header without any dependency. Returns { width, height, hasAlpha }.
function readPng(buf) {
  const sig = "\x89PNG\r\n\x1a\n";
  if (buf.length < 26 || buf.toString("latin1", 0, 8) !== sig) return null;
  if (buf.toString("latin1", 12, 16) !== "IHDR") return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const colorType = buf[25];
  // color type 4 (gray+alpha) and 6 (RGBA) carry alpha; type 3 (palette) needs a tRNS chunk.
  const hasAlpha = colorType === 4 || colorType === 6 ||
    (colorType === 3 && buf.includes(Buffer.from("tRNS", "latin1")));
  return { width, height, hasAlpha };
}

async function checkEntry(entry) {
  const id = entry.id || entry.file;
  if (!entry.file) { fails.push(`entry "${id}" has no file`); return; }
  const kind = entry.kind || "2d";
  const type = entry.type || (kind === "3d" ? "model" : "sprite");
  const present = await exists(entry.file);

  if (!present) {
    // "pending": not-yet-generated art the loop has wired ahead of the Codex art track
    // (T-030's 100 new concept sprites). WARN so the catalog can land without the art;
    // --strict (release gate) turns it back into a FAIL so a shipped build never has gaps.
    if (entry.pending && !strict) warns.push(`pending asset not yet present: ${entry.file}`);
    else fails.push(`missing asset: ${entry.file}`);
    return;
  }

  const ext = extname(entry.file).toLowerCase();

  if (kind === "3d") {
    if (!MODEL_3D_EXTS.has(ext)) fails.push(`3D asset has unsupported extension: ${entry.file}`);
    return;
  }

  // 2D
  if (ext !== ".png") { warns.push(`non-PNG 2D asset not deep-checked: ${entry.file}`); return; }
  const buf = await readFile(entry.file);
  const png = readPng(buf);
  if (!png) { fails.push(`not a valid PNG: ${entry.file}`); return; }

  if (entry.size) {
    const m = /^(\d+)x(\d+)$/.exec(entry.size);
    if (m && (png.width !== +m[1] || png.height !== +m[2])) {
      fails.push(`size mismatch: ${entry.file} is ${png.width}x${png.height}, manifest says ${entry.size}`);
    }
  }

  const wantTransparent = entry.background ? entry.background === "transparent" : TRANSPARENT_TYPES.has(type);
  if (wantTransparent && !png.hasAlpha) {
    fails.push(`expected transparency but PNG has no alpha: ${entry.file}`);
  }

  // T-017: concept sprites must FILL the canvas (opaque bbox >= 85% of the edge), else
  // the rendered picto is a speck — run scripts/trim-sprites.mjs. Path-scoped so frame
  // sheets and shared UI art are never measured.
  if (CONCEPT_DIR_RE.test(entry.file) && !spanCache.has(entry.file)) {
    // Concept files appear twice (manifest + catalog) — decode and report once.
    let span, lum;
    try {
      const img = decodePng(buf);
      span = bboxSpan(img);
      lum = avgOpaqueLuminance(img);
    } catch (e) {
      spanCache.set(entry.file, 0);
      fails.push(`concept sprite ${entry.file}: undecodable PNG (${e.message})`);
      return;
    }
    spanCache.set(entry.file, span);
    if (span < MIN_BBOX_SPAN) {
      fails.push(
        `concept sprite art too small for its canvas: ${entry.file} opaque bbox spans ` +
        `${(span * 100).toFixed(1)}% of the edge (need >= ${MIN_BBOX_SPAN * 100}% — run scripts/trim-sprites.mjs)`
      );
    }
    // T-018: advisory only — the in-game light backdrop keeps dark art visible.
    if (lum !== null && lum < MIN_AVG_LUMINANCE) {
      warns.push(
        `dark concept sprite: ${entry.file} avg opaque luminance ${lum.toFixed(1)}/255 ` +
        `(< ${MIN_AVG_LUMINANCE} — relies on the picto backdrop for contrast on the dark theme)`
      );
    }
  }
}

// Catalog coverage: every concept has exactly one existing, valid sprite (1:1, no orphans).
// `pendingFiles` (from the manifest) marks concept images whose art has not been generated
// yet — a missing one of those warns instead of failing (see checkEntry's pending branch).
async function checkCatalog(path, pendingFiles = new Set()) {
  const parsed = JSON.parse(await readFile(path, "utf8"));
  const concepts = parsed.concepts;
  if (!Array.isArray(concepts)) { console.error(`validate-assets: ${path} has no 'concepts' array`); process.exit(1); }

  const seen = new Map(); // image file -> concept id
  const dirs = new Set();
  for (const c of concepts) {
    if (!c.image) { fails.push(`concept "${c.id}" has no image`); continue; }
    if (seen.has(c.image)) fails.push(`image shared by concepts "${seen.get(c.image)}" and "${c.id}": ${c.image} (must be 1:1)`);
    seen.set(c.image, c.id);
    dirs.add(dirname(c.image));
    await checkEntry({ id: `concept:${c.id}`, file: c.image, kind: "2d", type: "sprite", pending: pendingFiles.has(c.image) });
  }
  // "exactly one image per catalog id": a file in the concept dir that no concept references
  // is a drift signal (renamed/dropped concept) — fail, don't warn.
  for (const dir of dirs) {
    const files = await readdir(dir).catch(() => []);
    for (const f of files) {
      const p = `${dir}/${f}`;
      if (!seen.has(p)) fails.push(`orphan file in concept image dir: ${p} (no catalog concept references it)`);
    }
  }
  return concepts.length;
}

async function main() {
  // Default (no explicit flags): validate whichever of the two standard inputs exist.
  if (!explicit) {
    if (await exists("assets/_src/assets.json")) manifestPath = "assets/_src/assets.json";
    if (await exists("catalog.json")) catalogPath = "catalog.json";
  }
  if (!manifestPath && !catalogPath) {
    console.error("validate-assets: nothing to validate (no assets/_src/assets.json, no catalog.json)");
    process.exit(1);
  }

  let count = 0;
  // Files the manifest flags as pending (not-yet-generated art) — shared with the catalog
  // coverage check so a pending concept's missing sprite warns instead of failing.
  const pendingFiles = new Set();
  if (manifestPath) {
    if (!(await exists(manifestPath))) {
      console.error(`validate-assets: manifest not found: ${manifestPath}`);
      process.exit(1);
    }
    const parsed = JSON.parse(await readFile(manifestPath, "utf8"));
    const items = Array.isArray(parsed) ? parsed : parsed.assets;
    if (!Array.isArray(items)) { console.error("validate-assets: manifest must be an array or have an 'assets' array"); process.exit(1); }
    for (const entry of items) {
      if (entry.pending && entry.file && !strict) pendingFiles.add(entry.file);
      await checkEntry(entry);
    }
    count += items.length;
  }
  if (catalogPath) {
    if (!(await exists(catalogPath))) {
      console.error(`validate-assets: catalog not found: ${catalogPath}`);
      process.exit(1);
    }
    count += await checkCatalog(catalogPath, pendingFiles);
  }

  for (const w of warns) console.warn("WARN  " + w);
  for (const f of fails) console.error("FAIL  " + f);

  console.log(`validate-assets: ${count} entries, ${fails.length} failures, ${warns.length} warnings.`);
  process.exit(fails.length ? 1 : 0);
}

main();
