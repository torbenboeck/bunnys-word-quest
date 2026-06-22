import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Paths derive from this file's location so tests run from any checkout.
export const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// Unit tests read the readable source; e2e (T-011) drives the built/obfuscated artifact.
export const SRC_PATH = path.join(REPO, 'src', 'index.src.html');
export const BUILT_PATH = path.join(REPO, 'index.html');
export const URL = pathToFileURL(BUILT_PATH).href;
export const ORACLE_DIR = path.join(REPO, 'spec', 'oracle');
export const CATALOG_PATH = path.join(REPO, 'catalog.json');
export const DICT_FILES = {
  'da-DK': path.join(REPO, 'dict-da-dk.md'),
  'en-US': path.join(REPO, 'dict-en-us.md'),
  'de-DE': path.join(REPO, 'dict-de-de.md')
};

// Raw engine region between the anchors — also used by the purity test.
export function engineSource() {
  const html = fs.readFileSync(SRC_PATH, 'utf8');
  const s = html.indexOf('// @@ENGINE_START@@');
  const e = html.indexOf('// @@ENGINE_END@@');
  if (s < 0 || e < 0) throw new Error('engineSource: engine anchors not found in src/index.src.html');
  return html.slice(s, e);
}

// Evaluate the engine region (node-side, DOM-free by construction) and hand back its API.
export function extractEngine() {
  return new Function(engineSource() +
    '\nreturn { DIRS8, ROUTE_CAP, tracePath, WordGrid, initialState, applyStep, applyMove, solveLevel,' +
    ' solvableFrom, hintCells, escapeRoute,' +
    ' mulberry32, detSeed, difficultyParams, CATALOG, ALPHABETS, carveRoute, fillBoard,' +
    ' generateCore, genLevel,' +
    ' chainEntriesSolvable,' +
    ' eligibleConcepts, genQuiz, quizRound, quizDistractors, QUIZ_DISTRACTOR_MAX,' +
    ' genHelp, HELP_ROUNDS, HELP_FIXED };')();
}

// The embedded-dictionary region (T-006) — outside the engine anchors, UI-side data.
export function dictsSource() {
  const html = fs.readFileSync(SRC_PATH, 'utf8');
  const s = html.indexOf('// @@DICTS_START@@');
  const e = html.indexOf('// @@DICTS_END@@');
  if (s < 0 || e < 0) throw new Error('dictsSource: dict anchors not found in src/index.src.html');
  return html.slice(s, e);
}

export function extractDicts() {
  return new Function(dictsSource() + '\nreturn { DEFAULT_LANG, INLINE_DICTS };')();
}

// The presentation-layer region (T-007) — DOM code, NOT evaluable node-side; tests
// scan it as text (shared-transition + determinism guards in tests/ui.test.mjs).
export function uiSource() {
  const html = fs.readFileSync(SRC_PATH, 'utf8');
  const s = html.indexOf('// @@UI_START@@');
  const e = html.indexOf('// @@UI_END@@');
  if (s < 0 || e < 0) throw new Error('uiSource: UI anchors not found in src/index.src.html');
  return html.slice(s, e);
}

// The provisional pictogram maps inside the UI region (pure data — evaluable):
// PICTO (emoji) + PIXEL_PICTO (hand-drawn 16x16 maps for emoji-less concepts).
export function extractPicto() {
  const ui = uiSource();
  const s = ui.indexOf('// @@PICTO_START@@');
  const e = ui.indexOf('// @@PICTO_END@@');
  if (s < 0 || e < 0) throw new Error('extractPicto: PICTO anchors not found in the UI region');
  return new Function(ui.slice(s, e) + '\nreturn { PICTO, PIXEL_PICTO };')();
}

// Concept sprites the manifest flags pending:true (T-030: wired into the catalog ahead of
// their Codex-generated art). Their PNGs are intentionally absent until the art track lands
// them, so a browser load of assets/concepts/<id>.png 404s — handled by the <img> onerror
// fallback (T-012). Returns the set of pending basenames ("gnome.png", …).
export function pendingSpriteBasenames() {
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO, 'assets', '_src', 'assets.json'), 'utf8'));
  return new Set(manifest.assets.filter(a => a.pending && a.file).map(a => a.file.split('/').pop()));
}

// e2e console-error filter: a missing pending concept sprite is expected (the onerror
// fallback covers it visually), not a page error. True => ignore this console message.
// Anything else — JS exceptions, other 404s, real errors — is still a failure.
export function isExpectedPendingSpriteError(msg, pending) {
  if (typeof msg.type === 'function' && msg.type() !== 'error') return false;
  const text = typeof msg.text === 'function' ? msg.text() : '';
  if (!/Failed to load resource/i.test(text)) return false;
  const url = (typeof msg.location === 'function' && msg.location() && msg.location().url) || '';
  return pending.has(url.split('/').pop());
}

export function loadExampleLevels() {
  const dir = path.join(ORACLE_DIR, 'examples');
  return fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort()
    .map(f => ({ file: f, level: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }));
}
