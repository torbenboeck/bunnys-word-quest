// T-007: presentation-layer guards. The UI is DOM code (e2e drives it in T-011);
// these unit tests pin the INVARIANTS the layer must keep, by scanning/extracting
// the @@UI_START@@..@@UI_END@@ region of the readable source:
//   1. the runtime move() delegates to the shared applyStep (oracle/runtime agreement);
//   2. the UI never reimplements rules or mutates the level/grid;
//   3. the region is deterministic except Random mode's single sanctioned seed draw
//      (drawSeed, T-008) — no other Math.random, never a wall clock;
//   4. the PICTO fallback map keys are real catalog ids (typo guard);
//   5. every t('ui.*') key the source uses exists in all three locales;
//   6. T-012: the real sprites exist 1:1 with the catalog and the HUD/quiz picture is
//      the sprite <img>, with the emoji/pixel-map as the sticky onerror fallback.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { REPO, SRC_PATH, uiSource, extractPicto, extractDicts, extractEngine } from './helpers.mjs';
import { bootPage } from './lib/fake-dom.mjs';

const ui = uiSource();
const { INLINE_DICTS } = extractDicts();
const { CATALOG } = extractEngine();
const pageScript = fs.readFileSync(SRC_PATH, 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];

test('runtime move() delegates to the shared applyMove transition', () => {
  // The wrapper pattern: exactly the engine transition (applyStep + backtracking)
  // decides each step — the UI never reimplements legality.
  assert.match(ui, /applyMove\(game\.grid,\s*game\.history,\s*dr,\s*dc\)/,
    'move() must call applyMove on the live grid/history');
  assert.doesNotMatch(ui, /applyStep\(/,
    'the UI goes through applyMove only — applyStep is the engine-internal forward rule');
});

test('UI layer never reimplements rules or mutates engine state', () => {
  // Writing to these is how a parallel rule implementation would sneak in. The UI may
  // REPLACE game.state with applyStep\'s result; it must never edit its fields or the
  // board. (game.state = / game.level = / game.grid = assignments are fine.)
  for (const banned of [
    /game\.state\.\w+\s*=[^=]/,   // mutating fields of the engine state
    /\.cells\s*\[/,               // poking board rows
    /\.cells\s*=/,                // swapping the board
    /\bmatched\s*\+\+|\bwordIndex\s*\+\+/
  ]) {
    assert.doesNotMatch(ui, banned, `UI region must not match ${banned}`);
  }
});

test('UI region: Random mode\'s seed draw is the ONLY nondeterminism (spec/03)', () => {
  // T-008 relaxed the blanket Math.random ban for exactly one site: drawSeed(), the
  // Random-mode seed drawn OUTSIDE the engine region and passed into the pure
  // genLevel (spec/03 Determinism). Campaign/Preset stay pure functions of (d, locale).
  const draws = ui.match(/Math\.random/g) || [];
  assert.strictEqual(draws.length, 1,
    'exactly one Math.random in the presentation layer — the Random-mode seed draw');
  assert.match(ui, /function drawSeed\(\)\s*\{[^{}]*Math\.random[^{}]*\}/,
    'the single Math.random must live inside drawSeed()');
  assert.doesNotMatch(ui, /new Date\(|Date\.now\(/, 'no wall clock in the presentation layer');
});

test('fallback pictogram coverage is TOTAL and disjoint: PICTO ∪ PIXEL_PICTO === catalog ids', () => {
  // Since T-012 the real picture is the catalog sprite; PICTO/PIXEL_PICTO are the
  // onerror fallback — which must STILL exist for EVERY concept so the picture never
  // falls back to the word itself (that would hand the child the answer — spec/05).
  const { PICTO, PIXEL_PICTO } = extractPicto();
  const ids = CATALOG.map(c => c.id);
  const emojiKeys = Object.keys(PICTO);
  const pixelKeys = Object.keys(PIXEL_PICTO);
  for (const key of emojiKeys) {
    assert.ok(ids.includes(key), `PICTO key "${key}" is not a catalog concept id`);
    assert.ok(typeof PICTO[key] === 'string' && PICTO[key].length > 0, `PICTO["${key}"] must be non-empty`);
  }
  for (const key of pixelKeys) {
    assert.ok(ids.includes(key), `PIXEL_PICTO key "${key}" is not a catalog concept id`);
    assert.ok(!emojiKeys.includes(key), `"${key}" must not be in both PICTO and PIXEL_PICTO`);
  }
  const covered = new Set([...emojiKeys, ...pixelKeys]);
  for (const id of ids) {
    assert.ok(covered.has(id), `concept "${id}" has NO pictogram — the picture may never be the word`);
  }
});

test('PIXEL_PICTO maps are well-formed 16x16 with only palette characters', () => {
  const { PIXEL_PICTO } = extractPicto();
  for (const [id, { palette, rows }] of Object.entries(PIXEL_PICTO)) {
    assert.strictEqual(rows.length, 16, `${id}: must have 16 rows`);
    rows.forEach((row, y) => {
      assert.strictEqual([...row].length, 16, `${id} row ${y}: must be 16 px wide`);
      for (const ch of row) {
        assert.ok(ch === '.' || ch in palette, `${id} row ${y}: unknown pixel "${ch}"`);
      }
    });
  }
});

test('T-012/T-030: every non-pending concept ships its sprite — assets/concepts/<id>.png, exactly 1:1', () => {
  // validate-assets.mjs is the art gate (verification row 11); this pins the same 1:1
  // contract inside `npm test` so a deleted/renamed sprite fails the prebuild too.
  // T-030 wired 100 new concepts ahead of their Codex-generated art: the manifest marks
  // those entries pending:true, so the on-disk sprite is expected to be ABSENT until the
  // art track lands it. The 1:1/no-orphan guarantee still holds for the live (non-pending)
  // set — every present PNG maps to a concept, and every non-pending concept has its PNG.
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO, 'assets', '_src', 'assets.json'), 'utf8'));
  const pendingImages = new Set(manifest.assets.filter(a => a.pending && a.file).map(a => a.file));
  for (const c of CATALOG) {
    assert.strictEqual(c.image, `assets/concepts/${c.id}.png`,
      `${c.id}: catalog image must be the canonical sprite path`);
    if (pendingImages.has(c.image)) continue; // art not generated yet — see T-030/T-031
    assert.ok(fs.existsSync(path.join(REPO, ...c.image.split('/'))),
      `${c.id}: sprite file ${c.image} is missing`);
  }
  // No orphans: every PNG on disk maps to a catalog concept. A *pending* concept MAY have its
  // sprite already (the art track can land it before flipping pending:false) — that's not an
  // orphan, so we don't require the file set to equal the non-pending set, only to be a subset
  // of all concept ids. Once every pending flag clears this reduces to the exact 1:1 coverage.
  const conceptFiles = new Set(CATALOG.map(c => `${c.id}.png`));
  const files = fs.readdirSync(path.join(REPO, 'assets', 'concepts')).filter(f => f.endsWith('.png'));
  for (const f of files) {
    assert.ok(conceptFiles.has(f), `orphan file in concept image dir: ${f} (no catalog concept references it)`);
  }
});

test('T-012: the HUD picture is the catalog sprite <img>; the word appears only as aria-label', () => {
  const { window, root } = bootPage(pageScript);
  const word = window.BWQ.level().words[0];
  const picto = root.querySelector('[data-picto]');
  const img = picto.querySelector('img');
  assert.ok(img, 'the picture renders as an <img>');
  assert.strictEqual(img.getAttribute('src'), `assets/concepts/${word.concept}.png`,
    'the img src is the active concept\'s catalog sprite');
  assert.strictEqual(img.alt, '', 'img stays alt="" — the label lives once, on the role="img" box');
  assert.strictEqual(picto.getAttribute('aria-label'), word.word, 'the word is the aria-label');
  assert.notStrictEqual(picto.textContent, word.word, 'the visible picture is never the word');
});

test('T-012: a sprite that fails to load drops to the pictogram fallback, stickily', () => {
  const { window, root } = bootPage(pageScript);
  const { PICTO } = extractPicto();
  const concept = window.BWQ.level().words[0].concept;
  const picto = root.querySelector('[data-picto]');
  picto.querySelector('img').onerror(); // simulate a missing art/ folder
  const fellBack = picto.textContent === PICTO[concept] ||
    (picto.textContent !== window.BWQ.level().words[0].word && picto.querySelector('canvas'));
  assert.ok(fellBack, 'onerror renders the emoji/pixel-map fallback — never the word');
  // a re-render (every HUD refresh) must keep the fallback, not churn a broken img back in
  window.BWQ.playCampaign(1);
  assert.strictEqual(picto.querySelector('img'), null, 'the failed src is remembered (no retry churn)');
});

test('every t(\'ui.*\') key used by the source exists in all three locales', () => {
  const html = fs.readFileSync(SRC_PATH, 'utf8');
  const used = new Set([...html.matchAll(/t\('(ui\.[\w.]+)'\)/g)].map(m => m[1]));
  assert.ok(used.size > 0, 'expected the UI to use at least one dictionary string');
  for (const key of used) {
    for (const loc of ['da-DK', 'en-US', 'de-DE']) {
      assert.ok(key in INLINE_DICTS[loc].ui, `${loc} is missing "${key}"`);
    }
  }
});
