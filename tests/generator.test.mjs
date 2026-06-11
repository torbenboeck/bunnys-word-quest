// T-005: generateCore/genLevel — construct-and-verify level generation, deterministic
// per (d, seed, locale) (spec/03). These tests pin the binding generation invariants:
// every generated level validates against the schema + L1-L4, is solvable as ONE
// chained route within maxMoves (L5), uses catalog words within the difficulty bounds
// (L6, against the provisional T-005 catalog until T-006 lands the binding one), has
// no stranded letter cells (L7), and regenerates identically (L8). The construction
// witness (generateCore's carved route) is replayed through applyStep — the runtime
// transition — to pin the "distinct cells per/across words" placement guarantee.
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
  mulberry32, detSeed, difficultyParams, CATALOG,
  enterableLetterCells, reachableCleanup, generateCore, genLevel
} = E;

const schema = JSON.parse(fs.readFileSync(path.join(ORACLE_DIR, 'level.schema.json'), 'utf8'));
const LOCALES = ['da-DK', 'en-US', 'de-DE'];
const ALPHABET = {
  'da-DK': /^[A-ZÆØÅ]+$/u,
  'en-US': /^[A-Z]+$/u,
  'de-DE': /^[A-ZÄÖÜ]+$/u
};

/* ===== API + determinism primitives ===== */

test('engine exports the full T-005 generation API', () => {
  for (const fn of [mulberry32, detSeed, difficultyParams, enterableLetterCells, reachableCleanup, generateCore, genLevel]) {
    assert.strictEqual(typeof fn, 'function');
  }
  assert.ok(Array.isArray(CATALOG) && CATALOG.length > 0);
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

test('difficultyParams(1) is trivially easy: 5x5, one 3-letter word, no walls, no decoys', () => {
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

/* ===== provisional catalog sanity (binding rules arrive with T-006) ===== */

test('provisional catalog: unique ids, all three locales, per-locale alphabet, tier-consistent lengths', () => {
  assert.strictEqual(new Set(CATALOG.map(c => c.id)).size, CATALOG.length, 'ids unique');
  for (const c of CATALOG) {
    assert.match(c.id, /^[a-z][a-z0-9-]*$/, `${c.id}: id must match the schema concept pattern`);
    assert.ok([1, 4, 9].includes(c.difficulty), `${c.id}: tier entry difficulty must be 1/4/9`);
    const tierRange = { 1: [3, 4], 4: [4, 5], 9: [5, 7] }[c.difficulty];
    for (const loc of LOCALES) {
      const w = c.words[loc];
      assert.ok(typeof w === 'string' && w.length > 0, `${c.id}: missing ${loc} word (no partial concepts, spec/02)`);
      assert.match(w, ALPHABET[loc], `${c.id}/${loc}: "${w}" must use the ${loc} alphabet, uppercase, no ß`);
      const len = [...w].length;
      assert.ok(len >= tierRange[0] && len <= tierRange[1],
        `${c.id}/${loc}: "${w}" (${len}) must fit its tier ${tierRange} in ALL locales (spec/02)`);
    }
  }
});

test('catalog pools are non-empty for every (d, locale) the schedule can ask for', () => {
  for (let d = 1; d <= 20; d++) {
    const p = difficultyParams(d);
    for (const loc of LOCALES) {
      const pool = CATALOG.filter(c => c.difficulty <= d &&
        [...c.words[loc]].length >= p.minWordLen && [...c.words[loc]].length <= p.maxWordLen);
      assert.ok(pool.length >= 1, `empty word pool at d=${d} ${loc}`);
    }
  }
});

/* ===== reachableCleanup: stranded letters are demoted to floor (L7) ===== */

test('reachableCleanup removes a walled-off letter and a never-needed decoy, keeps the word', () => {
  const level = {
    schemaVersion: 1, d: 1, seed: 1, locale: 'en-US',
    grid: { rows: 5, cols: 5 },
    start: { r: 0, c: 0 },
    cells: [
      '..Q..',   // Q is adjacent to floor but never the next needed letter -> stranded
      '.SUN.',
      '.....',
      '.####',
      '.#Z##'    // Z is walled off entirely -> stranded
    ],
    words: [{ concept: 'sun', word: 'SUN' }],
    maxMoves: 20
  };
  reachableCleanup(level);
  assert.deepStrictEqual(level.cells, ['.....', '.SUN.', '.....', '.####', '.#.##']);
});

test('reachableCleanup keeps a genuinely tempting decoy (an off-route S for SUN)', () => {
  const level = {
    schemaVersion: 1, d: 1, seed: 1, locale: 'en-US',
    grid: { rows: 4, cols: 5 },
    start: { r: 0, c: 0 },
    cells: ['.....', '.SUN.', '..S..', '.....'],
    words: [{ concept: 'sun', word: 'SUN' }],
    maxMoves: 20
  };
  reachableCleanup(level);
  assert.strictEqual([...level.cells[2]][2], 'S', 'an enterable decoy must survive cleanup');
});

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

      // L5: solvable as one chained route within the bound
      const res = solveLevel(level);
      assert.strictEqual(res.solvable, true, 'L5: every generated level is solvable');
      assert.ok(res.minMoves <= level.maxMoves, 'L5: minMoves <= maxMoves');

      // L7: no stranded letters — every letter cell on the emitted board is enterable
      const entered = enterableLetterCells(level);
      level.cells.forEach((row, r) => [...row].forEach((ch, c) => {
        if (ch !== '.' && ch !== '#') {
          assert.ok(entered.has(r + ',' + c), `L7: letter cell (${r},${c}) "${ch}" is stranded`);
        }
      }));

      // L8: regeneration reproduces the level exactly
      assert.deepStrictEqual(genLevel(d, seed, locale), level);
    });
  }
}

test('d=1 emits the gentlest board: exactly one word, no walls, no decoy letters', () => {
  for (const locale of LOCALES) {
    const level = genLevel(1, detSeed(1), locale);
    assert.strictEqual(level.words.length, 1);
    const flat = [...level.cells.join('')];
    assert.ok(!flat.includes('#'), 'no walls at d=1');
    const letters = flat.filter(ch => ch !== '.' && ch !== '#').length;
    assert.strictEqual(letters, [...level.words[0].word].length, 'no decoys at d=1: board letters = word letters');
  }
});

test('different seeds at the same (d, locale) produce different levels', () => {
  const a = genLevel(5, 1001, 'en-US');
  const b = genLevel(5, 2002, 'en-US');
  assert.notDeepStrictEqual(a, b);
});

/* ===== the construction witness: placement guarantee + runtime agreement ===== */

test('generateCore witness route is self-avoiding and replays through applyStep to a win', () => {
  for (const [d, seed, locale] of [[1, 11, 'da-DK'], [5, 22, 'en-US'], [9, 33, 'de-DE'], [12, 44, 'de-DE']]) {
    const params = difficultyParams(d);
    params.d = d;
    const { level, route } = generateCore(params, seed, locale);

    // Self-avoidance = the spec/01 placement guarantee: every word on fresh cells,
    // distinct per AND across words, travel never re-crosses the route.
    const keys = new Set(route.map(p => p.r + ',' + p.c));
    assert.strictEqual(keys.size, route.length, 'carved route must be self-avoiding');
    assert.deepStrictEqual(route[0], level.start);

    // The carved walk must be a legal runtime walk that wins — oracle, generator and
    // runtime agree on the SAME applyStep transition.
    const grid = new WordGrid(level);
    let s = initialState(grid);
    for (let i = 1; i < route.length; i++) {
      const step = applyStep(grid, s, route[i].r - s.r, route[i].c - s.c);
      assert.ok(step, `witness step ${i} must be legal under the runtime rules`);
      assert.notStrictEqual(step.event, 'reset', 'witness travel only happens between words, never mid-word');
      s = step.state;
    }
    assert.strictEqual(s.won, true, 'the carved route must spell every word in order');
  }
});

test('genLevel output is JSON-stable (serialise -> parse -> regenerate equals)', () => {
  const level = genLevel(3, detSeed(3), 'da-DK');
  const roundTripped = JSON.parse(JSON.stringify(level));
  assert.deepStrictEqual(roundTripped, genLevel(3, detSeed(3), 'da-DK'));
});
