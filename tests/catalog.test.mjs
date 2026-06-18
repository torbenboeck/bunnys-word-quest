// T-006: the binding concept catalog (spec/02). Pins every binding curation rule:
// one image per concept (1:1), a word for ALL three locales (no partial concepts),
// single token in the locale's uppercase alphabet (closed compounds fine, no spaces or
// hyphens — the alphabet regex admits letters only), no ß (stored as SS, [DECISION-D]),
// tier length holds in ALL locales, and the tier counts 52/76/52 (= 180 total after the
// T-030 expansion of the original launch set of 80). Also enforces that catalog.json (the
// checked-in data file, spec/02 "its own data file") stays content-identical with the
// inline CATALOG the engine generates from.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { extractEngine, CATALOG_PATH } from './helpers.mjs';

const { CATALOG, difficultyParams } = extractEngine();
const LOCALES = ['da-DK', 'en-US', 'de-DE'];

// Letters only, uppercase, per-locale alphabet (spec/02 [DECISION-D]): æøå / äöü are
// first-class tiles; ß never appears. Single-token follows: no space, hyphen, digits.
const ALPHABET = {
  'da-DK': /^[A-ZÆØÅ]+$/u,
  'en-US': /^[A-Z]+$/u,
  'de-DE': /^[A-ZÄÖÜ]+$/u
};
// difficulty = the tier's entry point; tier length ranges are binding (spec/02 table).
const TIER_RANGE = { 1: [3, 4], 4: [4, 5], 9: [5, 7] };

test('catalog.json (data file) is content-identical with the inline CATALOG', () => {
  const { concepts } = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
  assert.deepStrictEqual(concepts, CATALOG,
    'catalog.json ⇄ src/index.src.html CATALOG must not drift (spec/02 dict-sync for content)');
});

test('every concept: unique id, image, all three locale words, difficulty (no partial concepts)', () => {
  assert.strictEqual(new Set(CATALOG.map(c => c.id)).size, CATALOG.length, 'ids must be unique');
  for (const c of CATALOG) {
    assert.match(c.id, /^[a-z][a-z0-9-]*$/, `${c.id}: id must match the schema concept pattern`);
    assert.strictEqual(c.image, `assets/concepts/${c.id}.png`,
      `${c.id}: exactly one image per concept, keyed by id (1:1 rule, spec/02)`);
    assert.ok([1, 4, 9].includes(c.difficulty), `${c.id}: difficulty must be a tier entry point (1/4/9)`);
    for (const loc of LOCALES) {
      const w = c.words[loc];
      assert.ok(typeof w === 'string' && w.length > 0,
        `${c.id}: missing ${loc} word — a concept missing any locale word is a failure (spec/02)`);
    }
    assert.deepStrictEqual(Object.keys(c.words).sort(), [...LOCALES].sort(),
      `${c.id}: words for exactly the three locales`);
  }
});

test('every word: single token, uppercase locale alphabet, no ß, diacritics as own tiles', () => {
  for (const c of CATALOG) {
    for (const loc of LOCALES) {
      const w = c.words[loc];
      assert.match(w, ALPHABET[loc],
        `${c.id}/${loc}: "${w}" must be letters-only from the ${loc} alphabet (single token, uppercase)`);
      assert.ok(!/[ßẞ]/.test(w), `${c.id}/${loc}: ß must be normalised to SS ([DECISION-D])`);
    }
  }
});

test('tier lengths hold in ALL three locales (code-point length: diacritics are one tile)', () => {
  for (const c of CATALOG) {
    const [lo, hi] = TIER_RANGE[c.difficulty];
    for (const loc of LOCALES) {
      const len = [...c.words[loc]].length;
      assert.ok(len >= lo && len <= hi,
        `${c.id}/${loc}: "${c.words[loc]}" (${len}) outside tier range ${lo}-${hi} (spec/02: a concept only counts for a tier if it fits in all three)`);
    }
  }
});

test('tier counts: 52 easy / 76 core / 52 long = 180 (spec/02 binding table after T-030 expansion)', () => {
  const byTier = { 1: 0, 4: 0, 9: 0 };
  for (const c of CATALOG) byTier[c.difficulty]++;
  assert.strictEqual(byTier[1], 52, 'easy tier (3-4 letters)');
  assert.strictEqual(byTier[4], 76, 'core tier (4-5 letters)');
  assert.strictEqual(byTier[9], 52, 'long tier (5-7 letters)');
  assert.strictEqual(CATALOG.length, 180, 'T-030 expanded target');
});

test('tags are optional but well-formed when present', () => {
  for (const c of CATALOG) {
    if (c.tags === undefined) continue;
    assert.ok(Array.isArray(c.tags) && c.tags.every(t => /^[a-z][a-z0-9-]*$/.test(t)),
      `${c.id}: tags must be an array of lowercase slugs`);
  }
});

test('catalog pools are non-empty for every (d, locale) the difficulty schedule can ask for', () => {
  for (let d = 1; d <= 40; d++) {
    const p = difficultyParams(d);
    for (const loc of LOCALES) {
      const pool = CATALOG.filter(c => c.difficulty <= d &&
        [...c.words[loc]].length >= p.minWordLen && [...c.words[loc]].length <= p.maxWordLen);
      assert.ok(pool.length >= 1, `empty word pool at d=${d} ${loc}`);
    }
  }
});
