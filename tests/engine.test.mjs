// T-003: WordGrid model + step semantics + solveLevel (BFS oracle).
// The oracle and the future runtime move() share ONE pure transition (applyStep), so
// these tests pin the binding rules from spec/01 + spec/oracle/README.md directly:
// 8-dir steps, walls/OOB block, floor always walkable (mid-word floor step abandons the
// attempt — contiguity), letter cells enterable only on the next needed letter, Boggle
// no-reuse within a word, visited reset across words, forgiving win model, maxMoves as
// a solver bound only. Expected minMoves/routeCount/wordPaths for the spec examples are
// HAND-COMPUTED, so the oracle is checked against the spec, not against itself.
import { test } from 'node:test';
import assert from 'node:assert';
import { extractEngine, engineSource, loadExampleLevels } from './helpers.mjs';

const E = extractEngine();
const { DIRS8, WordGrid, initialState, applyStep, solveLevel } = E;

// Minimal spec-shaped level around a cells matrix (schema fields the engine reads).
function mk(cells, words, opts = {}) {
  return {
    schemaVersion: 1,
    d: opts.d ?? 1,
    seed: opts.seed ?? 1,
    locale: opts.locale ?? 'en-US',
    grid: { rows: cells.length, cols: [...cells[0]].length },
    start: opts.start ?? { r: 0, c: 0 },
    cells,
    words: words.map((w, i) => ({ concept: 'concept-' + i, word: w })),
    maxMoves: opts.maxMoves ?? 40
  };
}

// Drive a state through applyStep along absolute cell targets, asserting each step lands.
function walk(grid, state, targets) {
  for (const [r, c] of targets) {
    const res = applyStep(grid, state, r - state.r, c - state.c);
    assert.ok(res, `step to (${r},${c}) was rejected`);
    state = res.state;
  }
  return state;
}

/* ===== engine region purity ===== */

test('engine region is DOM-free and deterministic (no random, no wall-clock, no DOM)', () => {
  const src = engineSource();
  for (const banned of [/Math\.random/, /Date\.now/, /new Date/, /performance\./, /document\./, /window\./, /setTimeout/, /localStorage/]) {
    assert.ok(!banned.test(src), `engine region must not contain ${banned}`);
  }
});

test('engine exports the full T-003 API', () => {
  assert.strictEqual(typeof WordGrid, 'function');
  assert.strictEqual(typeof initialState, 'function');
  assert.strictEqual(typeof applyStep, 'function');
  assert.strictEqual(typeof solveLevel, 'function');
  assert.strictEqual(DIRS8.length, 8);
});

/* ===== WordGrid model ===== */

test('WordGrid classifies floor / wall / letter and exposes dims, start, words', () => {
  const g = new WordGrid(mk(['.A#.', '....', '.B..'], ['ABA']));
  assert.strictEqual(g.rows, 3);
  assert.strictEqual(g.cols, 4);
  assert.ok(g.isFloor(0, 0) && !g.isLetter(0, 0) && !g.isWall(0, 0));
  assert.ok(g.isLetter(0, 1) && g.at(0, 1) === 'A');
  assert.ok(g.isWall(0, 2));
  assert.deepStrictEqual(g.start, { r: 0, c: 0 });
  assert.deepStrictEqual(g.words[0].letters, ['A', 'B', 'A']);
});

test('WordGrid counts diacritic tiles as single cells (BÄR row is 6 cells)', () => {
  const g = new WordGrid(mk(['......', '.BÄR..', '......'], ['BÄR'], { locale: 'de-DE' }));
  assert.strictEqual(g.at(1, 2), 'Ä');
  assert.ok(g.isLetter(1, 2));
  assert.ok(g.isFloor(1, 5));
});

test('WordGrid rejects malformed levels (L1/L2 violations, empty words)', () => {
  assert.throws(() => new WordGrid(mk(['....', '...'], ['CAB'])), /row 1/);
  const wrongRows = mk(['....', '....'], ['CAB']);
  wrongRows.grid.rows = 3;
  assert.throws(() => new WordGrid(wrongRows), /rows/);
  assert.throws(() => new WordGrid(mk(['A...', '....'], ['CAB'])), /start/); // start on a letter
  assert.throws(() => new WordGrid(mk(['....', '....'], ['CAB'], { start: { r: 9, c: 0 } })), /start/);
  assert.throws(() => new WordGrid(mk(['....', '....'], [])), /words/);
});

/* ===== applyStep: the binding move semantics ===== */

const STEP_LEVEL = ['....', '.CAB', '.#..'];

test('floor step is travel; out-of-bounds and walls are rejected', () => {
  const g = new WordGrid(mk(STEP_LEVEL, ['CAB']));
  const s0 = initialState(g);
  const res = applyStep(g, s0, 0, 1); // (0,0) -> (0,1) floor
  assert.strictEqual(res.event, 'travel');
  assert.strictEqual(res.state.moves, 1);
  assert.strictEqual(res.state.matched, 0);
  assert.strictEqual(applyStep(g, s0, -1, 0), null, 'out of bounds');
  assert.strictEqual(applyStep(g, s0, 0, -1), null, 'out of bounds');
  const onFloor = walk(g, s0, [[0, 1]]);
  const intoWall = applyStep(g, { ...onFloor, r: 2, c: 0 }, 0, 1); // (2,0) -> (2,1) '#'
  assert.strictEqual(intoWall, null, 'wall');
});

test('one cell per step, 8 directions only: jumps and in-place moves are rejected', () => {
  const g = new WordGrid(mk(STEP_LEVEL, ['CAB']));
  const s0 = initialState(g);
  assert.strictEqual(applyStep(g, s0, 0, 0), null, 'in-place "move"');
  assert.strictEqual(applyStep(g, s0, 0, 2), null, 'two-cell jump');
  assert.strictEqual(applyStep(g, s0, 2, 0), null, 'two-cell jump');
  assert.strictEqual(applyStep(g, s0, 2, 2), null, 'two-cell diagonal jump');
});

test('a letter cell is enterable only with the next needed letter ([DECISION-A])', () => {
  const g = new WordGrid(mk(STEP_LEVEL, ['CAB']));
  const s0 = initialState(g);
  // (0,0) -> (1,1) 'C' is the needed first letter (diagonal step)
  const ok = applyStep(g, s0, 1, 1);
  assert.strictEqual(ok.event, 'letter');
  assert.strictEqual(ok.state.matched, 1);
  // From (0,1), stepping onto 'A' (1,2) is not the needed 'C' -> rejected
  const s1 = walk(g, s0, [[0, 1]]);
  assert.strictEqual(applyStep(g, s1, 1, 1), null, 'wrong letter must be rejected');
});

test('completing the words in order: letter -> word -> win events; won state is terminal', () => {
  const g = new WordGrid(mk(['.....', '.CAB.', '.....', '.LID.', '.....'], ['CAB', 'LID']));
  let s = initialState(g);
  s = walk(g, s, [[1, 1], [1, 2]]); // C, A
  const wordDone = applyStep(g, s, 0, 1); // B completes word 1 of 2
  assert.strictEqual(wordDone.event, 'word');
  assert.strictEqual(wordDone.state.wordIndex, 1);
  assert.strictEqual(wordDone.state.matched, 0);
  assert.deepStrictEqual(wordDone.state.visited, []);
  assert.strictEqual(wordDone.state.won, false);
  s = walk(g, wordDone.state, [[2, 2], [3, 1], [3, 2]]); // travel, L, I
  const win = applyStep(g, s, 0, 1); // D completes the last word
  assert.strictEqual(win.event, 'win');
  assert.strictEqual(win.state.won, true);
  assert.strictEqual(applyStep(g, win.state, 0, 1), null, 'no steps after the win');
});

test('mid-word floor step abandons the attempt (contiguity, spec/01) and costs nothing', () => {
  const g = new WordGrid(mk(STEP_LEVEL, ['CAB']));
  let s = walk(g, initialState(g), [[1, 1]]); // on C, matched 1
  const off = applyStep(g, s, -1, 0); // (1,1) -> (0,1) floor
  assert.strictEqual(off.event, 'reset');
  assert.strictEqual(off.state.matched, 0);
  assert.deepStrictEqual(off.state.visited, []);
  assert.strictEqual(off.state.won, false);
  // Forgiving: the word can simply be re-walked afterwards
  const done = walk(g, off.state, [[1, 1], [1, 2], [1, 3]]);
  assert.strictEqual(done.won, true);
});

test('Boggle rule: no cell reuse within one word, even when the letter matches', () => {
  // Word ABA, but only ONE 'A' on the board: A(0,1) B(0,2) -> stepping back to A(0,1) is blocked
  const g = new WordGrid(mk(['.AB.', '....'], ['ABA']));
  const s = walk(g, initialState(g), [[0, 1], [0, 2]]); // A, B
  assert.strictEqual(applyStep(g, s, 0, -1), null, 'revisiting the same A must be rejected');
  // With a second 'A' the word completes: A(0,1) B(0,2) A(0,3)
  const g2 = new WordGrid(mk(['.ABA', '....'], ['ABA']));
  const done = walk(g2, initialState(g2), [[0, 1], [0, 2], [0, 3]]);
  assert.strictEqual(done.won, true);
});

test('across words the visited set resets: one letter cell may serve two words', () => {
  // Spec basis: the oracle state is NORMATIVELY (cell, wordIndex, lettersMatchedInCurrentWord,
  // visitedCellsForCurrentWord) — spec/03 — and "letter-matching is against that word only"
  // (spec/01), so there is no cross-word cell memory. spec/01's "across different words, word
  // paths use distinct letter cells in v1 (independent placements)" is the T-005 generator's
  // placement guarantee, not a movement rule.
  // CAB then BAG: word 2 re-enters the SAME B(1,3) and A(1,2) cells used by word 1.
  const g = new WordGrid(mk(['.G...', '.CAB.', '.....'], ['CAB', 'BAG']));
  let s = walk(g, initialState(g), [[1, 1], [1, 2], [1, 3]]); // CAB done
  assert.strictEqual(s.wordIndex, 1);
  s = walk(g, s, [[2, 3]]); // step off (travel; nothing matched yet for BAG)
  const reB = applyStep(g, s, -1, 0); // back onto the same B
  assert.strictEqual(reB.event, 'letter');
  const done = walk(g, reB.state, [[1, 2], [0, 1]]); // A (reused), G
  assert.strictEqual(done.won, true);
});

/* ===== solveLevel: the spec examples, hand-computed ===== */

// file -> { minMoves, routeCount, wordPaths } worked out by hand on the printed grids.
const EXPECTED = {
  'level-d1-da-DK.json': {
    minMoves: 3, routeCount: 1,
    wordPaths: [[{ r: 1, c: 1 }, { r: 1, c: 2 }, { r: 1, c: 3 }]]
  },
  'level-d2-en-US.json': {
    minMoves: 4, routeCount: 2, // 2 travel openers: via (1,0) or (1,1), then C-A-T forced
    wordPaths: [[{ r: 2, c: 1 }, { r: 2, c: 2 }, { r: 2, c: 3 }]]
  },
  'level-d3-de-DE.json': {
    minMoves: 8, routeCount: 1, // HUT (3) + forced travel (1,3)->(2,2)->(3,1) + BÄR (3)
    wordPaths: [
      [{ r: 1, c: 1 }, { r: 1, c: 2 }, { r: 1, c: 3 }],
      [{ r: 4, c: 1 }, { r: 4, c: 2 }, { r: 4, c: 3 }]
    ]
  }
};

for (const { file, level } of loadExampleLevels()) {
  const exp = EXPECTED[file];
  test(`oracle solves spec example ${file} exactly as hand-computed`, () => {
    assert.ok(exp, `no hand-computed expectation for ${file} — add one`);
    const res = solveLevel(level);
    assert.strictEqual(res.solvable, true);
    assert.strictEqual(res.minMoves, exp.minMoves);
    assert.strictEqual(res.routeCount, exp.routeCount);
    assert.deepStrictEqual(res.wordPaths, exp.wordPaths);
    assert.ok(res.minMoves <= level.maxMoves, 'L5: minMoves <= maxMoves');
  });

  test(`oracle wordPaths for ${file} spell the words over adjacent, distinct letter cells`, () => {
    const g = new WordGrid(level);
    const res = solveLevel(level);
    res.wordPaths.forEach((cells, i) => {
      const want = [...level.words[i].word];
      assert.strictEqual(cells.length, want.length);
      cells.forEach((cell, j) => assert.strictEqual(g.at(cell.r, cell.c), want[j]));
      for (let j = 1; j < cells.length; j++) {
        const dr = Math.abs(cells[j].r - cells[j - 1].r), dc = Math.abs(cells[j].c - cells[j - 1].c);
        assert.ok(dr <= 1 && dc <= 1 && dr + dc > 0, 'word path must be 8-dir contiguous');
      }
      const keys = new Set(cells.map(p => p.r + ',' + p.c));
      assert.strictEqual(keys.size, cells.length, 'Boggle: distinct cells within a word');
    });
  });

  test(`oracle route for ${file} replays through applyStep to a win in minMoves (agreement)`, () => {
    const g = new WordGrid(level);
    const res = solveLevel(level);
    assert.deepStrictEqual(res.route[0], { r: level.start.r, c: level.start.c });
    assert.strictEqual(res.route.length, res.minMoves + 1);
    let s = initialState(g);
    for (let i = 1; i < res.route.length; i++) {
      const step = applyStep(g, s, res.route[i].r - s.r, res.route[i].c - s.c);
      assert.ok(step, `route step ${i} must be legal under the runtime rules`);
      s = step.state;
    }
    assert.strictEqual(s.won, true);
    assert.strictEqual(s.moves, res.minMoves);
  });

  test(`oracle is deterministic for ${file} (same input, identical output)`, () => {
    assert.deepStrictEqual(solveLevel(level), solveLevel(level));
  });
}

/* ===== solveLevel: targeted rule pins ===== */

test('oracle spells in WORD order, not board order (reversed TAC board, word CAT)', () => {
  const lvl = mk(['......', '.TAC..', '......'], ['CAT']);
  const res = solveLevel(lvl);
  assert.strictEqual(res.solvable, true);
  assert.strictEqual(res.minMoves, 5); // travel (0,1),(0,2) then C(1,3), A(1,2), T(1,1)
  assert.strictEqual(res.routeCount, 1);
  assert.deepStrictEqual(res.wordPaths, [[{ r: 1, c: 3 }, { r: 1, c: 2 }, { r: 1, c: 1 }]]);
});

test('oracle allows cross-word cell reuse (CAB then BAG over the same B and A)', () => {
  const res = solveLevel(mk(['.G...', '.CAB.', '.....'], ['CAB', 'BAG']));
  assert.strictEqual(res.solvable, true);
  // CAB (3 moves) + step off (1) + B,A,G (3) — reuse is the only way: one B on the board
  assert.strictEqual(res.minMoves, 7);
  assert.deepStrictEqual(res.wordPaths[1][0], { r: 1, c: 3 }, 'word 2 starts on the reused B');
});

test('oracle needs distinct cells within a word: single-A board cannot spell ABA', () => {
  const res = solveLevel(mk(['.AB.', '....'], ['ABA']));
  assert.deepStrictEqual(
    { solvable: res.solvable, minMoves: res.minMoves, routeCount: res.routeCount },
    { solvable: false, minMoves: -1, routeCount: 0 }
  );
  assert.strictEqual(solveLevel(mk(['.ABA', '....'], ['ABA'])).solvable, true);
});

test('oracle respects walls: a walled-off word is unsolvable', () => {
  const res = solveLevel(mk([
    '.....',
    '.####',
    '.#CAT',
    '.####',
    '.....'
  ], ['CAT']));
  assert.strictEqual(res.solvable, false);
  assert.strictEqual(res.routeCount, 0);
});

test('oracle reports unsolvable when a needed letter is missing entirely', () => {
  assert.strictEqual(solveLevel(mk(['.....', '.CA..', '.....'], ['CAT'])).solvable, false);
});

test('maxMoves bounds the SEARCH only: exactly-at-bound solves, below-bound does not', () => {
  const [{ level }] = loadExampleLevels(); // d1 da-DK, hand-computed minMoves 3
  assert.strictEqual(solveLevel({ ...level, maxMoves: 3 }).solvable, true);
  assert.strictEqual(solveLevel({ ...level, maxMoves: 2 }).solvable, false);
});

test('routeCount saturates at the cap on a wide-open board', () => {
  // 7x7 empty except one far letter: a huge number of shortest walks to come within
  // range — the count must clamp at ROUTE_CAP rather than explode.
  const lvl = mk([
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
    '...SUN.'
  ], ['SUN'], { start: { r: 0, c: 3 } });
  const res = solveLevel(lvl);
  assert.strictEqual(res.solvable, true);
  assert.strictEqual(res.routeCount, E.ROUTE_CAP);
});
