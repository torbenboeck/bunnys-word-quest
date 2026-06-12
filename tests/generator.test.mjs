// T-005 (revised by T-014): generateCore/genLevel — construct-and-verify level
// generation, deterministic per (d, seed, locale) (spec/03). These tests pin the
// binding generation invariants under the full-letter-grid rules: every generated
// level validates against the schema + L1-L4, is a FULL letter grid (exactly one
// floor cell — the start, L7), is solvable as ONE gap-free chained route within
// maxMoves with minMoves = total word length (L5), uses catalog words within the
// difficulty bounds (L6, against the binding T-006 catalog — tests/catalog.test.mjs
// owns its rules), never duplicates a next-needed letter in the bunny's neighbourhood
// along the intended route (the fill rule — "no trivial shortcut", spec/01/03), and
// regenerates identically (L8). The construction witness (generateCore's carved
// route) is replayed through applyStep — the runtime transition — to pin the
// "distinct cells per/across words" placement guarantee.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { extractEngine, ORACLE_DIR } from './helpers.mjs';
import { validateAgainstSchema } from './lib/schema-validator.mjs';
import { semanticErrors } from './lib/level-invariants.mjs';

const E = extractEngine();
const {
  WordGrid, initialState, applyStep, solveLevel,
  mulberry32, detSeed, difficultyParams, CATALOG, ALPHABETS,
  generateCore, genLevel
} = E;

const schema = JSON.parse(fs.readFileSync(path.join(ORACLE_DIR, 'level.schema.json'), 'utf8'));
const LOCALES = ['da-DK', 'en-US', 'de-DE'];

/* ===== API + determinism primitives ===== */

test('engine exports the full generation API', () => {
  for (const fn of [mulberry32, detSeed, difficultyParams, generateCore, genLevel]) {
    assert.strictEqual(typeof fn, 'function');
  }
  assert.ok(Array.isArray(CATALOG) && CATALOG.length > 0);
  for (const locale of LOCALES) {
    assert.ok(Array.isArray(ALPHABETS[locale]) && ALPHABETS[locale].length >= 26,
      `decoy fill needs the ${locale} alphabet`);
  }
});

test('mulberry32 is deterministic and uniform-ish in [0,1)', () => {
  const a = mulberry32(42), b = mulberry32(42), c = mulberry32(43);
  const seqA = Array.from({ length: 50 }, () => a());
  const seqB = Array.from({ length: 50 }, () => b());
  assert.deepStrictEqual(seqA, seqB, 'same seed, same stream');
  assert.notDeepStrictEqual(seqA, Array.from({ length: 50 }, () => c()), 'different seed, different stream');
  for (const v of seqA) assert.ok(v >= 0 && v < 1);
});

test('detSeed is a pure uint32 function of d, distinct across the campaign range', () => {
  const seeds = Array.from({ length: 64 }, (_, i) => detSeed(i + 1));
  for (const s of seeds) assert.ok(Number.isInteger(s) && s >= 0 && s <= 0xFFFFFFFF);
  assert.strictEqual(new Set(seeds).size, seeds.length, 'no collisions for d=1..64');
  assert.strictEqual(detSeed(7), detSeed(7));
});

/* ===== difficultyParams: the spec/04 schedule ===== */

test('difficultyParams(1) is trivially easy: 5x5, one 3-letter word, no walls, no tempting decoys', () => {
  assert.deepStrictEqual(difficultyParams(1), {
    gridSize: 5, wordCount: 1, minWordLen: 3, maxWordLen: 3,
    wallCount: 0, decoyDensity: 0, teleporters: false
  });
});

test('difficultyParams growth is gentle, monotonic, and capped (spec/04)', () => {
  let prev = difficultyParams(1);
  for (let d = 2; d <= 40; d++) {
    const p = difficultyParams(d);
    for (const k of ['gridSize', 'wordCount', 'maxWordLen', 'wallCount', 'decoyDensity', 'minWordLen']) {
      assert.ok(p[k] >= prev[k], `${k} must not shrink as d grows (d=${d})`);
    }
    assert.ok(p.gridSize <= 12, 'board cap 12x12 is binding');
    assert.ok(p.wordCount <= 6, 'schema caps words at 6');
    assert.ok(p.maxWordLen <= 7 && p.minWordLen >= 3, 'word length 3-7 (catalog tiers)');
    assert.strictEqual(p.teleporters, false, 'v1 never enables teleporters [DECISION-T]');
    prev = p;
  }
});

test('difficultyParams matches the spec/04 table at its anchor rows', () => {
  assert.strictEqual(difficultyParams(3).gridSize, 6);
  assert.strictEqual(difficultyParams(5).gridSize, 7);
  assert.strictEqual(difficultyParams(8).gridSize, 8);
  assert.strictEqual(difficultyParams(10).gridSize, 9);
  assert.strictEqual(difficultyParams(40).gridSize, 12);
  assert.strictEqual(difficultyParams(3).maxWordLen, 4);
  assert.strictEqual(difficultyParams(9).maxWordLen, 6);
  assert.strictEqual(difficultyParams(12).maxWordLen, 7);
});

/* ===== catalog rules live in tests/catalog.test.mjs (T-006 binding catalog) ===== */

/* ===== the generation sweep: L1-L8 on real generator output ===== */

const SWEEP_D = [1, 2, 3, 5, 7, 9, 11, 16];

for (const d of SWEEP_D) {
  for (const locale of LOCALES) {
    const seed = detSeed(d);
    test(`genLevel(d=${d}, detSeed, ${locale}) satisfies schema + L1-L8`, () => {
      const params = difficultyParams(d);
      const level = genLevel(d, seed, locale);

      // schema + structural invariants
      assert.deepStrictEqual(validateAgainstSchema(schema, level), []);
      assert.deepStrictEqual(semanticErrors(level), []);
      assert.strictEqual(level.d, d);
      assert.strictEqual(level.seed, seed);
      assert.strictEqual(level.locale, locale);
      assert.strictEqual(level.grid.rows, params.gridSize);
      assert.strictEqual(level.grid.cols, params.gridSize);

      // words: from the catalog, distinct concepts, within the d-schedule bounds (L6)
      assert.ok(level.words.length >= 1 && level.words.length <= params.wordCount);
      assert.strictEqual(new Set(level.words.map(w => w.concept)).size, level.words.length);
      for (const w of level.words) {
        const entry = CATALOG.find(c => c.id === w.concept);
        assert.ok(entry, `concept ${w.concept} must exist in the catalog`);
        assert.strictEqual(w.word, entry.words[locale], 'word must equal the catalog word for (concept, locale)');
        assert.ok(entry.difficulty <= d, 'a concept appears only at d >= its difficulty (spec/02)');
        const len = [...w.word].length;
        assert.ok(len >= params.minWordLen && len <= params.maxWordLen, 'word length within the d-schedule');
      }

      // L7 (full letter grid, spec/01): exactly ONE floor cell — the start; every
      // other cell is a letter (in the locale alphabet) or one of <= wallCount walls.
      const alphabet = new Set(ALPHABETS[locale]);
      let floors = 0, walls = 0;
      level.cells.forEach((row, r) => [...row].forEach((ch, c) => {
        if (ch === '.') {
          floors++;
          assert.deepStrictEqual({ r, c }, { r: level.start.r, c: level.start.c },
            'the only floor cell is the start');
        } else if (ch === '#') {
          walls++;
        } else {
          assert.ok(alphabet.has(ch), `letter "${ch}" must be in the ${locale} alphabet`);
        }
      }));
      assert.strictEqual(floors, 1, 'full letter grid: exactly one empty cell');
      assert.ok(walls <= params.wallCount, 'walls stay within the d-schedule');

      // L5: solvable as one GAP-FREE chained route within the bound
      const res = solveLevel(level);
      assert.strictEqual(res.solvable, true, 'L5: every generated level is solvable');
      assert.ok(res.minMoves <= level.maxMoves, 'L5: minMoves <= maxMoves');
      const total = level.words.reduce((n, w) => n + [...w.word].length, 0);
      assert.strictEqual(res.minMoves, total,
        'gap-free chain: minMoves = total word length (no travel cells)');

      // L8: regeneration reproduces the level exactly
      assert.deepStrictEqual(genLevel(d, seed, locale), level);
    });
  }
}

test('d=1 emits the gentlest board: one word, no walls, still a full letter grid', () => {
  for (const locale of LOCALES) {
    const level = genLevel(1, detSeed(1), locale);
    assert.strictEqual(level.words.length, 1);
    const flat = [...level.cells.join('')];
    assert.ok(!flat.includes('#'), 'no walls at d=1');
    assert.strictEqual(flat.filter(ch => ch === '.').length, 1,
      'full grid even at d=1: only the start cell is empty');
  }
});

test('different seeds at the same (d, locale) produce different levels', () => {
  const a = genLevel(5, 1001, 'en-US');
  const b = genLevel(5, 2002, 'en-US');
  assert.notDeepStrictEqual(a, b);
});

/* ===== the construction witness: placement guarantee + runtime agreement ===== */

test('generateCore witness route is self-avoiding, gap-free, and replays through applyStep to a win', () => {
  for (const [d, seed, locale] of [[1, 11, 'da-DK'], [5, 22, 'en-US'], [9, 33, 'de-DE'], [12, 44, 'de-DE']]) {
    const params = difficultyParams(d);
    params.d = d;
    const { level, route } = generateCore(params, seed, locale);

    // Self-avoidance = the spec/01 placement guarantee: every word on fresh cells,
    // distinct per AND across words.
    const keys = new Set(route.map(p => p.r + ',' + p.c));
    assert.strictEqual(keys.size, route.length, 'carved route must be self-avoiding');
    assert.deepStrictEqual(route[0], level.start);
    const total = level.words.reduce((n, w) => n + [...w.word].length, 0);
    assert.strictEqual(route.length, total + 1,
      'gap-free carve: start + one cell per letter, nothing else');

    // The carved walk must be a legal runtime walk that wins — oracle, generator and
    // runtime agree on the SAME applyStep transition. Every step matches a letter.
    const grid = new WordGrid(level);
    let s = initialState(grid);
    for (let i = 1; i < route.length; i++) {
      const step = applyStep(grid, s, route[i].r - s.r, route[i].c - s.c);
      assert.ok(step, `witness step ${i} must be legal under the runtime rules`);
      assert.ok(['letter', 'word', 'win'].includes(step.event), 'every gap-free step spells');
      s = step.state;
    }
    assert.strictEqual(s.won, true, 'the carved route must spell every word in order');
  }
});

test('fill rule: the next needed letter is unique in the neighbourhood along the intended route', () => {
  // "Decoys must not create a trivial shortcut" (spec/01): for every route position p,
  // no OFF-ROUTE cell adjacent to p carries the letter the walk needs next from p —
  // around the start this means exactly one first-letter to step onto.
  for (const [d, seed, locale] of [[1, 11, 'da-DK'], [3, 7, 'en-US'], [7, 55, 'de-DE'], [10, 88, 'en-US']]) {
    const params = difficultyParams(d);
    params.d = d;
    const { level, route } = generateCore(params, seed, locale);
    const cells = level.cells.map(row => [...row]);
    const onRoute = new Set(route.map(p => p.r + ',' + p.c));
    for (let i = 0; i + 1 < route.length; i++) {
      const p = route[i];
      const next = cells[route[i + 1].r][route[i + 1].c];
      for (const [dr, dc] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]) {
        const r = p.r + dr, c = p.c + dc;
        if (r < 0 || r >= level.grid.rows || c < 0 || c >= level.grid.cols) continue;
        if (onRoute.has(r + ',' + c)) continue; // route cells may coincide — fill never does
        assert.notStrictEqual(cells[r][c], next,
          `d=${d} ${locale}: fill placed next-needed "${next}" beside route step ${i}`);
      }
    }
  }
});

test('genLevel output is JSON-stable (serialise -> parse -> regenerate equals)', () => {
  const level = genLevel(3, detSeed(3), 'da-DK');
  const roundTripped = JSON.parse(JSON.stringify(level));
  assert.deepStrictEqual(roundTripped, genLevel(3, detSeed(3), 'da-DK'));
});
