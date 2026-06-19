// T-046 (CRITICAL): multi-word chains must stay solvable from EVERY banked word-boundary
// position, and the in-level hint must return a route for any word index. On a full letter
// grid the bunny does NOT lift between words, so completing word i along an UNINTENDED valid
// path (a cross-word letter coincidence) can bank it at a cell from which the next word's
// first letter is unreachable — a forward STRAND. solveLevel still passes (the intended
// route exists), which is exactly why the play-test bug (campaign bane 12, "ord 2 GLAS
// unsolvable", empty lightbulb hint) slipped through. generateCore now also requires
// chainEntriesSolvable; these tests pin both the detector and the guarantee.
import { test } from 'node:test';
import assert from 'node:assert';
import { extractEngine } from './helpers.mjs';

const E = extractEngine();
const {
  WordGrid, initialState, applyStep, solveLevel, hintCells,
  chainEntriesSolvable, genLevel, detSeed
} = E;

const LOCALES = ['da-DK', 'en-US', 'de-DE'];

/* ===== the detector is meaningful: it catches what solveLevel cannot ===== */

// A hand-built 3x4 level that solveLevel calls solvable but is STRANDABLE. The intended
// route is .(1,0)->A(1,1)->B(1,2) [W1] ->C(1,3)->D(0,3) [W2]. But from A(1,1) the bunny can
// also step to the decoy B at (0,1), completing W1 there — and (0,1) has no adjacent C, so
// W2 is unreachable. A child on that valid-but-wrong path is stuck; the hint is empty.
const STRANDABLE = {
  schemaVersion: 1, d: 4, seed: 1, locale: 'en-US',
  grid: { rows: 3, cols: 4 },
  start: { r: 1, c: 0 },
  cells: [
    'ZBZD',
    '.ABC',
    'ZZZZ'
  ],
  words: [{ concept: 'w1', word: 'AB' }, { concept: 'w2', word: 'CD' }],
  maxMoves: 8
};

test('detector: a strandable level is solvable by the oracle yet chainEntriesSolvable=false', () => {
  const res = solveLevel(STRANDABLE);
  assert.strictEqual(res.solvable, true, 'the intended route exists, so the oracle says solvable');
  assert.strictEqual(res.minMoves, 4, 'minMoves = total letters of the intended chain');
  assert.strictEqual(chainEntriesSolvable(STRANDABLE), false,
    'a reachable W1 completion ((0,1)) strands W2 — the gate must reject this level');

  // The empty hint at the strand entry is the exact play-test symptom: walk into the bad
  // path and the live forward hint has nothing to give.
  const grid = new WordGrid(STRANDABLE);
  let s = initialState(grid);
  s = applyStep(grid, s, 0, 1).state;   // .(1,0) -> A(1,1)
  const bad = applyStep(grid, s, -1, 0); // A(1,1) -> B(0,1) completes W1 at (0,1)
  assert.ok(bad && bad.event === 'word', 'the wrong-but-valid path banks W1 off-route');
  assert.strictEqual(bad.state.wordIndex, 1, 'now spelling W2');
  assert.deepStrictEqual(hintCells(grid, bad.state, 3), [],
    'hintCells is empty at the strand — no forward route (the reported broken hint)');
});

test('detector: a single-word level is trivially robust', () => {
  const lvl = genLevel(1, detSeed(1), 'en-US');
  assert.strictEqual(lvl.words.length, 1);
  assert.strictEqual(chainEntriesSolvable(lvl), true);
});

/* ===== the generator guarantee: every word solvable from its chain-entry cell ===== */

// The campaign salt is per-install, so the exact failing board can't be reproduced — we
// search the failure CLASS across many seeds at and around the reported difficulty (d=12).
const SWEEP_D = [8, 10, 11, 12, 13, 14, 16];
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1); // Random-mode-style seeds

test('every generated multi-word level is solvable from every reachable word-boundary entry', () => {
  let checked = 0, multiWord = 0;
  for (const d of SWEEP_D) {
    for (const locale of LOCALES) {
      for (const seed of [detSeed(d), ...SEEDS]) {
        const level = genLevel(d, seed, locale);
        assert.strictEqual(chainEntriesSolvable(level), true,
          `d=${d} ${locale} seed=${seed}: a banked word boundary strands the chain`);
        checked++;
        if (level.words.length >= 2) multiWord++;
      }
    }
  }
  assert.ok(multiWord > 200, `sweep must exercise many real multi-word chains (got ${multiWord})`);
  assert.ok(checked >= SWEEP_D.length * LOCALES.length * (SEEDS.length + 1));
});

/* ===== the in-level hint works for EVERY word index, not just word 0 ===== */

// Replay the oracle's winning walk; at each word-boundary entry (the state right after a
// word completes: wordIndex>=1, matched 0) the live hint must return a non-empty, legal
// route. This is the "hint returns a path for word index >= 1" acceptance — and with the
// generator guarantee above it now holds for every reachable entry, not just the carved one.
test('hintCells returns a legal non-empty route at the start of words with index >= 1', () => {
  let entriesChecked = 0;
  for (const d of [7, 9, 11, 12, 14]) {
    for (const locale of LOCALES) {
      for (const seed of [detSeed(d), 1, 2, 3, 4, 5]) {
        const level = genLevel(d, seed, locale);
        if (level.words.length < 2) continue;
        const grid = new WordGrid(level);
        const route = solveLevel(level).route;
        let s = initialState(grid);
        for (let i = 1; i < route.length; i++) {
          const step = applyStep(grid, s, route[i].r - s.r, route[i].c - s.c);
          assert.ok(step, `oracle route step ${i} must be legal (d=${d} ${locale} seed=${seed})`);
          s = step.state;
          // A word just completed and the chain continues -> s is the next word's entry.
          if (step.event === 'word') {
            assert.ok(s.wordIndex >= 1 && s.matched === 0);
            const hint = hintCells(grid, s, 3);
            assert.ok(hint.length >= 1,
              `empty hint at word ${s.wordIndex} entry (d=${d} ${locale} seed=${seed})`);
            // every hinted cell must be a genuine legal next step from the live state
            const first = applyStep(grid, s, hint[0].r - s.r, hint[0].c - s.c);
            assert.ok(first, 'the first hinted cell must be a legal applyStep from the entry');
            entriesChecked++;
          }
        }
      }
    }
  }
  assert.ok(entriesChecked > 50, `must have checked many word>=1 entries (got ${entriesChecked})`);
});
