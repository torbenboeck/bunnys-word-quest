// T-003 (revised by T-014): WordGrid model + step semantics + solveLevel (BFS oracle).
// The oracle and the runtime move() share ONE pure forward transition (applyStep); the
// runtime additionally backtracks via applyMove. These tests pin the binding rules from
// spec/01 (full-letter-grid revision) + spec/oracle/README.md directly: 8-dir steps,
// walls/OOB/floor block (NO travel — a step is legal only onto the next needed letter),
// Boggle no-reuse within a word, visited reset across words, backtracking as the
// [DECISION-C] escape (one move, never shortens a route), forgiving win model, maxMoves
// as a solver bound only. Expected minMoves/routeCount/wordPaths for the spec examples
// are HAND-COMPUTED, so the oracle is checked against the spec, not against itself.
import { test } from 'node:test';
import assert from 'node:assert';
import { extractEngine, engineSource, loadExampleLevels } from './helpers.mjs';

const E = extractEngine();
const { DIRS8, WordGrid, initialState, applyStep, applyMove, solveLevel } = E;

// Minimal spec-shaped level around a cells matrix (schema fields the engine reads).
// Engine-level semantic pins may use floor ('.') as INERT filler beyond the start —
// floor is never enterable; only generator-emitted boards must be full letter grids.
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

// Same, through the runtime applyMove (history-aware); returns the final history.
function walkMove(grid, history, targets) {
  for (const [r, c] of targets) {
    const s = history[history.length - 1];
    const res = applyMove(grid, history, r - s.r, c - s.c);
    assert.ok(res, `move to (${r},${c}) was rejected`);
    history = res.history;
  }
  return history;
}

/* ===== engine region purity ===== */

test('engine region is DOM-free and deterministic (no random, no wall-clock, no DOM)', () => {
  // Scan engine CODE, not the embedded CATALOG data literal: a concept image path like
  // 'assets/concepts/window.png' is pure data (deep-equality-checked by catalog.test.mjs) and
  // would otherwise false-positive the /window\./ DOM-access guard (T-030 added id "window").
  const src = engineSource().replace(/const CATALOG = \[[\s\S]*?\n\];/, '');
  for (const banned of [/Math\.random/, /Date\.now/, /new Date/, /performance\./, /document\./, /window\./, /setTimeout/, /localStorage/]) {
    assert.ok(!banned.test(src), `engine region must not contain ${banned}`);
  }
});

test('engine exports the full movement + oracle API', () => {
  assert.strictEqual(typeof WordGrid, 'function');
  assert.strictEqual(typeof initialState, 'function');
  assert.strictEqual(typeof applyStep, 'function');
  assert.strictEqual(typeof applyMove, 'function');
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

/* ===== applyStep: the binding move semantics (spec/01 full letter grid) ===== */

const STEP_LEVEL = ['....', '.CAB', '.#..'];

test('NO floor travel: floor, out-of-bounds and walls are all rejected ([DECISION-A])', () => {
  const g = new WordGrid(mk(STEP_LEVEL, ['CAB']));
  const s0 = initialState(g);
  assert.strictEqual(applyStep(g, s0, 0, 1), null, 'floor step (the old travel) must be rejected');
  assert.strictEqual(applyStep(g, s0, 1, 0), null, 'floor step must be rejected');
  assert.strictEqual(applyStep(g, s0, -1, 0), null, 'out of bounds');
  assert.strictEqual(applyStep(g, s0, 0, -1), null, 'out of bounds');
  const onC = walk(g, s0, [[1, 1]]); // C, the next needed letter, IS enterable
  assert.strictEqual(onC.matched, 1);
  assert.strictEqual(applyStep(g, onC, 1, 0), null, 'wall below C');
  assert.strictEqual(applyStep(g, onC, 0, -1), null, 'mid-word floor step rejected too');
});

test('one cell per step, 8 directions only: jumps and in-place moves are rejected', () => {
  const g = new WordGrid(mk(STEP_LEVEL, ['CAB']));
  const s0 = initialState(g);
  assert.strictEqual(applyStep(g, s0, 0, 0), null, 'in-place "move"');
  assert.strictEqual(applyStep(g, s0, 0, 2), null, 'two-cell jump');
  assert.strictEqual(applyStep(g, s0, 2, 0), null, 'two-cell jump');
  assert.strictEqual(applyStep(g, s0, 2, 2), null, 'two-cell diagonal jump');
});

test('a step is legal ONLY onto the next needed letter ([DECISION-A] next-letter gate)', () => {
  const g = new WordGrid(mk(['.CX', '.AB'], ['CAB']));
  const s0 = initialState(g);
  assert.strictEqual(applyStep(g, s0, 1, 1), null, 'A is not the needed first letter');
  const onC = applyStep(g, s0, 0, 1);
  assert.strictEqual(onC.event, 'letter');
  assert.strictEqual(onC.state.matched, 1);
  assert.strictEqual(applyStep(g, onC.state, 0, 1), null, 'decoy X is not the needed A');
  const done = walk(g, onC.state, [[1, 1], [1, 2]]); // A, B
  assert.strictEqual(done.won, true);
});

test('back-to-back chain: letter -> word -> win events; won state is terminal', () => {
  // CAB then LID with L adjacent to B — no travel gap (spec/01 chained route).
  const g = new WordGrid(mk(['......', '.CAB..', '....L.', '...DI.'], ['CAB', 'LID']));
  let s = initialState(g);
  s = walk(g, s, [[1, 1], [1, 2]]); // C, A
  const wordDone = applyStep(g, s, 0, 1); // B completes word 1 of 2
  assert.strictEqual(wordDone.event, 'word');
  assert.strictEqual(wordDone.state.wordIndex, 1);
  assert.strictEqual(wordDone.state.matched, 0);
  assert.deepStrictEqual(wordDone.state.visited, []);
  assert.strictEqual(wordDone.state.won, false);
  s = walk(g, wordDone.state, [[2, 4], [3, 4]]); // L (adjacent to B), I
  const win = applyStep(g, s, 0, -1); // D completes the last word
  assert.strictEqual(win.event, 'win');
  assert.strictEqual(win.state.won, true);
  assert.strictEqual(applyStep(g, win.state, 0, 1), null, 'no steps after the win');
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

test('across words the visited set resets: one letter cell may serve two words (Option A)', () => {
  // Spec basis: the oracle state is NORMATIVELY (cell, wordIndex, lettersMatchedInCurrentWord,
  // visitedCellsForCurrentWord) — spec/03 — so there is no cross-word cell memory.
  // NET then PEN: P is fresh (adjacent to NET's T), then word 2 re-enters the SAME
  // E(1,2) and N(1,1) cells word 1 used.
  const g = new WordGrid(mk(['...P', '.NET'], ['NET', 'PEN']));
  let s = walk(g, initialState(g), [[1, 1], [1, 2], [1, 3]]); // NET done
  assert.strictEqual(s.wordIndex, 1);
  const onP = applyStep(g, s, -1, 0);
  assert.strictEqual(onP.event, 'letter');
  const reE = applyStep(g, onP.state, 1, -1); // back onto the reused E
  assert.strictEqual(reE.event, 'letter');
  const done = walk(g, reE.state, [[1, 1]]); // reused N completes PEN
  assert.strictEqual(done.won, true);
});

/* ===== applyMove: backtracking ([DECISION-C] "always backtrack and retry letters") ===== */

test('applyMove forwards exactly like applyStep and grows the history', () => {
  const g = new WordGrid(mk(STEP_LEVEL, ['CAB']));
  const h0 = [initialState(g)];
  const res = applyMove(g, h0, 1, 1); // onto C
  assert.strictEqual(res.event, 'letter');
  assert.strictEqual(res.history.length, 2);
  assert.deepStrictEqual(res.history[1], applyStep(g, h0[0], 1, 1).state);
});

test('a back-step restores the prior state exactly, at the cost of ONE move', () => {
  const g = new WordGrid(mk(STEP_LEVEL, ['CAB']));
  let h = walkMove(g, [initialState(g)], [[1, 1], [1, 2]]); // C, A (moves 2)
  const before = h[h.length - 2]; // the C-state
  const res = applyMove(g, h, 0, -1); // step back onto C: not the needed B -> backtrack
  assert.strictEqual(res.event, 'back');
  assert.strictEqual(res.history.length, 2);
  const undone = res.history[1];
  assert.deepStrictEqual(
    { r: undone.r, c: undone.c, wordIndex: undone.wordIndex, matched: undone.matched, visited: undone.visited, won: undone.won },
    { r: before.r, c: before.c, wordIndex: before.wordIndex, matched: before.matched, visited: before.visited, won: before.won }
  );
  assert.strictEqual(undone.moves, 3, 'backtracking costs a move (stars, never the level)');
  // and the walk continues normally afterwards
  const done = walkMove(g, res.history, [[1, 2], [1, 3]]);
  assert.strictEqual(done[done.length - 1].won, true);
  assert.strictEqual(done[done.length - 1].moves, 5);
});

test('a back-step across a word boundary re-opens the completed word', () => {
  const g = new WordGrid(mk(['...P', '.NET'], ['NET', 'PEN']));
  let h = walkMove(g, [initialState(g)], [[1, 1], [1, 2], [1, 3]]); // NET done, on T
  assert.strictEqual(h[h.length - 1].wordIndex, 1);
  const res = applyMove(g, h, 0, -1); // back onto E: E is not the needed P -> backtrack
  assert.strictEqual(res.event, 'back');
  const s = res.history[res.history.length - 1];
  assert.strictEqual(s.wordIndex, 0, 'word 1 is open again');
  assert.strictEqual(s.matched, 2, 'N and E matched again');
  assert.strictEqual(s.moves, 4);
  const redo = applyMove(g, res.history, 0, 1); // re-complete on T
  assert.strictEqual(redo.event, 'word');
});

test('a legal forward step onto the previous cell takes precedence over backtracking', () => {
  // NE then NET: after NE completes on E(1,2), the previous cell N(1,1) carries the
  // NEXT word's first letter -> the step starts word 2, it does not undo word 1.
  const g = new WordGrid(mk(['....', '.NET'], ['NE', 'NET']));
  const h = walkMove(g, [initialState(g)], [[1, 1], [1, 2]]); // NE done
  const res = applyMove(g, h, 0, -1); // onto the previous cell N
  assert.strictEqual(res.event, 'letter', 'forward match wins over the back-step');
  assert.strictEqual(res.history[res.history.length - 1].wordIndex, 1);
});

test('backtracking is rejected at the start (nothing to undo) and after the win', () => {
  const g = new WordGrid(mk(STEP_LEVEL, ['CAB']));
  assert.strictEqual(applyMove(g, [initialState(g)], 0, 1), null, 'no history to pop');
  const h = walkMove(g, [initialState(g)], [[1, 1], [1, 2], [1, 3]]); // win
  assert.strictEqual(h[h.length - 1].won, true);
  assert.strictEqual(applyMove(g, h, 0, -1), null, 'the win is terminal');
});

test('dead-end escape: a wrong decoy branch strands the bunny; backtracking frees it', () => {
  // Word CAT. From C both A's are adjacent; the decoy A(0,2) has no adjacent T —
  // without backtracking the bunny would be stuck with ZERO legal moves (a hard
  // fail [DECISION-C] forbids).
  const lvl = mk(['.CA', '.A.', '..T'], ['CAT']);
  const g = new WordGrid(lvl);
  let h = walkMove(g, [initialState(g)], [[0, 1], [0, 2]]); // C, then the WRONG A
  for (const d of DIRS8) {
    assert.strictEqual(applyStep(g, h[h.length - 1], d[0], d[1]), null, 'dead end: no forward move');
  }
  const back = applyMove(g, h, 0, -1); // the escape
  assert.strictEqual(back.event, 'back');
  const done = walkMove(g, back.history, [[1, 1], [2, 2]]); // the intended A, then T
  assert.strictEqual(done[done.length - 1].won, true);
  assert.strictEqual(done[done.length - 1].moves, 5, '2 wasted moves: the excursion + the back-step');
  assert.strictEqual(solveLevel(lvl).minMoves, 3, 'the oracle (forward-only) is unaffected');
});

/* ===== solveLevel: the spec examples, hand-computed ===== */

// file -> { minMoves, routeCount, wordPaths } worked out by hand on the printed grids.
// Full letter grids; every next needed letter is unique in its neighbourhood along the
// route, so each walk is forced (routeCount 1) and minMoves = total word length.
const EXPECTED = {
  'level-d1-da-DK.json': {
    minMoves: 3, routeCount: 1,
    wordPaths: [[{ r: 1, c: 1 }, { r: 1, c: 2 }, { r: 1, c: 3 }]]
  },
  'level-d2-en-US.json': {
    minMoves: 3, routeCount: 1,
    wordPaths: [[{ r: 2, c: 1 }, { r: 2, c: 2 }, { r: 2, c: 3 }]]
  },
  'level-d3-de-DE.json': {
    minMoves: 6, routeCount: 1, // HUT (3) then BÄR back-to-back: B(2,3) Ä(3,2) R(4,1)
    wordPaths: [
      [{ r: 1, c: 1 }, { r: 1, c: 2 }, { r: 1, c: 3 }],
      [{ r: 2, c: 3 }, { r: 3, c: 2 }, { r: 4, c: 1 }]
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
    const total = level.words.reduce((n, w) => n + [...w.word].length, 0);
    assert.strictEqual(res.minMoves, total, 'gap-free walk: minMoves = total word length');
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

test('oracle spells in WORD order, not board order (board reads TAC, word is CAT)', () => {
  const lvl = mk(['TAC.', '....'], ['CAT'], { start: { r: 1, c: 3 } });
  const res = solveLevel(lvl);
  assert.strictEqual(res.solvable, true);
  assert.strictEqual(res.minMoves, 3); // C(0,2), A(0,1), T(0,0) — right to left
  assert.strictEqual(res.routeCount, 1);
  assert.deepStrictEqual(res.wordPaths, [[{ r: 0, c: 2 }, { r: 0, c: 1 }, { r: 0, c: 0 }]]);
});

test('oracle allows cross-word cell reuse (NET then PEN over the same E and N)', () => {
  const res = solveLevel(mk(['...P', '.NET'], ['NET', 'PEN']));
  assert.strictEqual(res.solvable, true);
  assert.strictEqual(res.minMoves, 6); // gap-free: 3 + 3, reuse is the only way
  assert.deepStrictEqual(res.wordPaths[1], [{ r: 0, c: 3 }, { r: 1, c: 2 }, { r: 1, c: 1 }]);
});

test('oracle needs distinct cells within a word: single-A board cannot spell ABA', () => {
  const res = solveLevel(mk(['.AB.', '....'], ['ABA']));
  assert.deepStrictEqual(
    { solvable: res.solvable, minMoves: res.minMoves, routeCount: res.routeCount },
    { solvable: false, minMoves: -1, routeCount: 0 }
  );
  assert.strictEqual(solveLevel(mk(['.ABA', '....'], ['ABA'])).solvable, true);
});

test('no travel: a word the start cell does not touch is unsolvable', () => {
  // CAT exists intact, but no C is adjacent to the start — under the old mixed-board
  // rules the bunny would simply walk over; the full-letter-grid rules reject it.
  const res = solveLevel(mk(['....', 'CAT.'], ['CAT'], { start: { r: 0, c: 3 } }));
  assert.strictEqual(res.solvable, false);
  assert.strictEqual(res.routeCount, 0);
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

test('routeCount saturates at the cap on a board full of interchangeable letters', () => {
  // Every cell is A and the word is AAA: a huge number of shortest winning walks —
  // the count must clamp at ROUTE_CAP rather than explode.
  const lvl = mk([
    '.AAA',
    'AAAA',
    'AAAA',
    'AAAA'
  ], ['AAA']);
  const res = solveLevel(lvl);
  assert.strictEqual(res.solvable, true);
  assert.strictEqual(res.minMoves, 3);
  assert.strictEqual(res.routeCount, E.ROUTE_CAP);
});

// T-032: tracePath — the swipe sampler that refills cells skipped between two finger
// samples into a unit 8-dir line (spec/05 "Touch input — swipe to move": never a
// teleport; only unit steps; gap-free, preserving spec/01's route invariant). Pure +
// DOM-free, so it is exercised directly here.
const { tracePath } = E;
const cheby = ([r0, c0], [r1, c1]) => Math.max(Math.abs(r1 - r0), Math.abs(c1 - c0));

test('tracePath: same cell yields no steps', () => {
  assert.deepStrictEqual(tracePath(2, 2, 2, 2), []);
});

test('tracePath: an adjacent cell is a single step (excludes start, includes end)', () => {
  assert.deepStrictEqual(tracePath(1, 1, 1, 2), [[1, 2]]);      // E
  assert.deepStrictEqual(tracePath(1, 1, 0, 0), [[0, 0]]);      // NW diagonal
  assert.deepStrictEqual(tracePath(3, 5, 4, 6), [[4, 6]]);      // SE diagonal
});

test('tracePath: a fast straight swipe is refilled with unit steps, ending on the target', () => {
  const p = tracePath(0, 0, 0, 4);
  assert.deepStrictEqual(p, [[0, 1], [0, 2], [0, 3], [0, 4]]);
});

test('tracePath: every consecutive pair (and start->first) is 8-adjacent — never a teleport', () => {
  const cases = [[0, 0, 5, 9], [9, 9, 0, 0], [2, 7, 6, 1], [4, 4, 4, 0], [0, 3, 7, 3]];
  for (const [r0, c0, r1, c1] of cases) {
    const p = tracePath(r0, c0, r1, c1);
    assert.strictEqual(cheby([r0, c0], p[0]), 1, `start->first not unit for ${[r0, c0, r1, c1]}`);
    for (let i = 1; i < p.length; i++) {
      assert.strictEqual(cheby(p[i - 1], p[i]), 1, `non-unit step at ${i} for ${[r0, c0, r1, c1]}`);
    }
    assert.deepStrictEqual(p[p.length - 1], [r1, c1], `must end on the target ${[r1, c1]}`);
    assert.strictEqual(p.length, cheby([r0, c0], [r1, c1]));
  }
});

/* ----- T-023: in-level hint must point at the RIGHT cell (state-aware) ----- */
const { hintCells, solvableFrom, genLevel, mulberry32 } = E;

// The exact play-test bug: after the player finishes a word on a DIFFERENT valid walk
// than the oracle's, the precomputed wordPaths cell for the next word is no longer
// adjacent to the bunny. hintCells, computed from the live state, must still return an
// adjacent, genuinely steppable cell.
test('hint stays adjacent after a divergent walk (the T-023 wordPaths bug)', () => {
  // Two single-letter words; two divergent shortest walks: A@(0,0)->B@(0,1) and
  // A@(2,2)->B@(2,1). Whichever walk the oracle records, the player can take the other.
  const level = mk(
    [['A', 'B', '.'],
     ['.', '.', '.'],
     ['.', 'B', 'A']],
    ['A', 'B'],
    { start: { r: 1, c: 1 }, maxMoves: 10 }
  );
  const grid = new WordGrid(level);
  const solved = solveLevel(level);
  assert.strictEqual(solved.solvable, true);
  assert.strictEqual(solved.routeCount, 2, 'exactly two divergent shortest walks');

  const oracleA = solved.wordPaths[0][0];
  const otherA = (oracleA.r === 0 && oracleA.c === 0) ? { r: 2, c: 2 } : { r: 0, c: 0 };

  // Finish word 1 on the OTHER A (a fully legal forward step).
  let st = initialState(grid);
  let res = applyStep(grid, st, otherA.r - st.r, otherA.c - st.c);
  assert.ok(res && res.event === 'word', 'word 1 completed on the non-oracle A');
  st = res.state;
  assert.strictEqual(st.wordIndex, 1);
  assert.strictEqual(st.matched, 0);

  // OLD behaviour: the static oracle cell for the now-active word is NOT adjacent.
  const stale = solved.wordPaths[1][0];
  assert.ok(Math.max(Math.abs(stale.r - st.r), Math.abs(stale.c - st.c)) > 1,
    'the precomputed wordPaths cell is non-adjacent here — exactly the bug');

  // NEW behaviour: the hint is adjacent and a genuine winning step.
  const hint = hintCells(grid, st, 1);
  assert.strictEqual(hint.length, 1, 'one first-cell nudge');
  const h = hint[0];
  assert.strictEqual(Math.max(Math.abs(h.r - st.r), Math.abs(h.c - st.c)), 1, 'hint is adjacent');
  const probe = applyStep(grid, st, h.r - st.r, h.c - st.c);
  assert.ok(probe && probe.event === 'win', 'stepping onto the hint cell legally wins');
});

// Every cell the hint returns is a real forward step that keeps the level winnable, and a
// non-won state on a solvable level always has at least one forward hint. Swept over the
// generator across difficulties and locales, replaying the oracle route.
test('hint cells are always genuine, winning next steps (generated sweep)', () => {
  for (const locale of ['da-DK', 'en-US', 'de-DE']) {
    for (let d = 1; d <= 8; d++) {
      const level = genLevel(d, 7, locale);
      const grid = new WordGrid(level);
      const solved = solveLevel(level);
      assert.ok(solved.solvable, `d=${d} ${locale}: generated level solvable`);
      let st = initialState(grid);
      const route = solved.route;
      for (let i = 0; i < route.length - 1; i++) {
        const cells = hintCells(grid, st, 3);
        assert.ok(cells.length >= 1, `d=${d} ${locale} step ${i}: a forward hint exists`);
        // The returned cells form a contiguous, legal forward chain from the bunny.
        let cur = st;
        for (const c of cells) {
          const dr = c.r - cur.r, dc = c.c - cur.c;
          assert.strictEqual(Math.max(Math.abs(dr), Math.abs(dc)), 1, 'hint chain is unit-adjacent');
          const r = applyStep(grid, cur, dr, dc);
          assert.ok(r, 'each hint cell is a legal forward step');
          assert.ok(r.state.won || solvableFrom(grid, r.state), 'stepping the hint keeps it winnable');
          cur = r.state;
        }
        // Advance the bunny one step along the oracle route.
        const nxt = route[i + 1];
        const r = applyStep(grid, st, nxt.r - st.r, nxt.c - st.c);
        assert.ok(r, `d=${d} ${locale}: oracle route replays`);
        st = r.state;
      }
      assert.strictEqual(st.won, true, `d=${d} ${locale}: route reaches the win`);
    }
  }
});

// hintCells never reveals past the current word's boundary (gentle, not the whole route).
test('hint never crosses into the next word', () => {
  // First multi-word generated level in a small sweep.
  let grid = null, st = null;
  for (let d = 2; d <= 8 && !grid; d++) {
    const level = genLevel(d, 7, 'en-US');
    if (level.words.length >= 2) { grid = new WordGrid(level); st = initialState(grid); }
  }
  assert.ok(grid, 'found a multi-word level');
  const cells = hintCells(grid, st, 99); // ask for far more than one word holds
  assert.ok(cells.length <= grid.words[0].letters.length,
    'hint stops at the end of the current word');
});

// The adversarial case for the bug: drive the bunny along RANDOM legal forward moves
// (deterministic rng, no Math.random), reaching arbitrary DEVIATED states — not just the
// oracle route — and assert from each that hint[0] is a genuine 8-adjacent next step and
// the returned cells are a gap-free chain. This is exactly the surface where the old
// static-wordPaths marker pointed at a non-adjacent cell.
test('hint is a steppable, gap-free chain from arbitrary deviated states (random-walk sweep)', () => {
  const adj = (a, b) => Math.max(Math.abs(a.r - b.r), Math.abs(a.c - b.c)) === 1;
  for (const locale of ['da-DK', 'en-US', 'de-DE']) {
    for (let d = 1; d <= 12; d++) {
      const level = genLevel(d, d * 101 + 7, locale);
      const grid = new WordGrid(level);
      const rng = mulberry32(d * 1000 + 13);
      let st = initialState(grid);
      for (let guard = 0; guard < grid.maxMoves + 5 && !st.won; guard++) {
        const cells = hintCells(grid, st, 3);
        if (cells.length) {
          assert.ok(adj(st, cells[0]), `d=${d} ${locale}: hint[0] is 8-adjacent to the bunny`);
          const probe = applyStep(grid, st, cells[0].r - st.r, cells[0].c - st.c);
          assert.ok(probe, `d=${d} ${locale}: hint[0] is a legal next step`);
          for (let i = 1; i < cells.length; i++) {
            assert.ok(adj(cells[i - 1], cells[i]), `d=${d} ${locale}: hint chain is gap-free`);
          }
        }
        // Take a RANDOM legal forward move toward a possibly-deviated state.
        const legal = DIRS8.filter(dir => applyStep(grid, st, dir[0], dir[1]));
        if (!legal.length) break; // stranded for this word — runtime would backtrack
        const pick = legal[Math.floor(rng() * legal.length)];
        st = applyStep(grid, st, pick[0], pick[1]).state;
      }
    }
  }
});

// Following the single-cell hint greedily always reaches the win, and does so optimally
// (= minMoves) — the hint is not just legal but a genuinely good next step.
test('greedily following the hint wins in exactly minMoves (generated sweep)', () => {
  for (const locale of ['da-DK', 'en-US', 'de-DE']) {
    for (let d = 1; d <= 12; d++) {
      const level = genLevel(d, d * 17 + 3, locale);
      const grid = new WordGrid(level);
      let st = initialState(grid), steps = 0;
      while (!st.won) {
        const cells = hintCells(grid, st, 1);
        assert.strictEqual(cells.length, 1, `d=${d} ${locale}: a forward hint always exists`);
        const r = applyStep(grid, st, cells[0].r - st.r, cells[0].c - st.c);
        assert.ok(r, `d=${d} ${locale}: the hinted step is accepted`);
        st = r.state;
        assert.ok(++steps <= grid.maxMoves, `d=${d} ${locale}: hint-follow stays within maxMoves`);
      }
      assert.strictEqual(steps, solveLevel(level).minMoves,
        `d=${d} ${locale}: following the hint is optimal`);
    }
  }
});

test('hint returns [] when the level is already won, and honours maxCells', () => {
  const level = genLevel(8, 42, 'en-US'); // multi-word, first word >= 2 letters
  const grid = new WordGrid(level);
  let st = initialState(grid);
  assert.strictEqual(hintCells(grid, st, 1).length, 1, 'maxCells=1 yields a single nudge');
  const many = hintCells(grid, st, 3);
  assert.ok(many.length >= 1 && many.length <= 3, 'maxCells=3 yields up to three cells');
  assert.strictEqual(hintCells(grid, st, 0).length, 0, 'maxCells=0 yields nothing');
  while (!st.won) st = applyStep(grid, st, ...(() => {
    const c = hintCells(grid, st, 1)[0]; return [c.r - st.r, c.c - st.c];
  })()).state;
  assert.deepStrictEqual(hintCells(grid, st, 3), [], 'no hint after the win');
});
