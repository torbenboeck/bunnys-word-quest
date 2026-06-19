// Dead-end escape (T-045, spec/05 "Dead-end help"): escapeRoute computes the way OUT of a
// within-word dead-end (a wrong decoy branch with no forward completion) from the LIVE
// runtime history — backtrack to the deepest forward-solvable cell (the branch point), then
// the first cell of the correct way forward. The CRITICAL property is runtime agreement:
// replaying the escape through applyMove (the same back-step/forward rules the UI uses) must
// be accepted at every step and leave the bunny on a solvable forward route.
import { test } from 'node:test';
import assert from 'node:assert';
import { extractEngine } from './helpers.mjs';

const { genLevel, WordGrid, initialState, applyStep, applyMove, solvableFrom,
        hintCells, escapeRoute, detSeed, DIRS8 } = extractEngine();
const LOCALES = ['da-DK', 'en-US', 'de-DE'];

const keyOf = (s) => s.r + ',' + s.c + '|' + s.wordIndex + '|' + s.matched + '|' +
  s.visited.slice().sort().join(';');

// Find a within-word dead-end reachable by FORWARD steps; return the forward state path
// (deterministic DFS per (d, seed, locale)). Bounded so the search stays cheap.
function findDeadEnd(level) {
  const grid = new WordGrid(level);
  const start = initialState(grid);
  const seen = new Set();
  const stack = [[start]];
  let budget = 60000;
  while (stack.length && budget-- > 0) {
    const hist = stack.pop();
    const st = hist[hist.length - 1];
    if (st.won) continue;
    const k = keyOf(st);
    if (seen.has(k)) continue;
    seen.add(k);
    if (hist.length >= 2 && !solvableFrom(grid, st)) return { grid, statePath: hist };
    for (const d of DIRS8) {
      const res = applyStep(grid, st, d[0], d[1]);
      if (!res || res.state.won) continue;
      stack.push(hist.concat([res.state]));
    }
  }
  return null;
}

// Replay a forward-only state path through applyMove, returning the real runtime history
// (so the escape replay exercises the actual move/backtrack rules, not a hand-built array).
function toRuntimeHistory(grid, statePath) {
  let history = [statePath[0]];
  for (let i = 1; i < statePath.length; i++) {
    const a = statePath[i - 1], b = statePath[i];
    const res = applyMove(grid, history, b.r - a.r, b.c - a.c);
    assert.ok(res && res.event !== 'back', 'the forward path replays as forward moves');
    history = res.history;
  }
  return history;
}

// Walk an escape's cells through applyMove from `history`; assert every step is accepted and
// lands on the intended cell, then return the final runtime state.
function walkEscape(grid, history, escape) {
  let h = history;
  for (const cell of escape.cells) {
    const s = h[h.length - 1];
    const res = applyMove(grid, h, cell.r - s.r, cell.c - s.c);
    assert.ok(res, `escape step onto (${cell.r},${cell.c}) is a legal runtime move`);
    h = res.history;
    const end = h[h.length - 1];
    assert.deepStrictEqual({ r: end.r, c: end.c }, { r: cell.r, c: cell.c },
      'the runtime lands exactly on the escape cell');
  }
  return h[h.length - 1];
}

test('T-045 escapeRoute: returns null when there IS a forward route (not a dead-end)', () => {
  const level = genLevel(4, detSeed(4), 'da-DK');
  const grid = new WordGrid(level);
  const start = initialState(grid);
  // a level start with no moves is always forward-solvable → no escape needed
  assert.strictEqual(escapeRoute(grid, [start]), null, 'no history / solvable start → null');
  // one legal forward step that stays solvable → still null
  let h = [start];
  for (const d of DIRS8) {
    const res = applyStep(grid, start, d[0], d[1]);
    if (res && !res.state.won && solvableFrom(grid, res.state)) {
      h = applyMove(grid, h, d[0], d[1]).history;
      break;
    }
  }
  assert.strictEqual(escapeRoute(grid, h), null, 'a still-solvable cell yields no escape');
});

test('T-045 escapeRoute: a forward dead-end yields a backtrack + first-correct-cell escape that the runtime accepts', () => {
  // First deterministic dead-end across a small sweep (probe-confirmed to exist here).
  let found = null;
  for (const locale of LOCALES) {
    for (let d = 4; d <= 12 && !found; d++) {
      for (let seed = 0; seed < 25 && !found; seed++) {
        const de = findDeadEnd(genLevel(d, seed, locale));
        if (de) found = { ...de, locale, d, seed };
      }
    }
  }
  assert.ok(found, 'a within-word dead-end exists in the sweep');
  const { grid } = found;
  const history = toRuntimeHistory(grid, found.statePath);
  const cur = history[history.length - 1];
  assert.ok(!solvableFrom(grid, cur), 'the live cell is genuinely a dead-end (no forward route)');
  assert.strictEqual(hintCells(grid, cur, 3).length, 0, 'a dead-end has no forward hint cells');

  const escape = escapeRoute(grid, history);
  assert.ok(escape, 'escapeRoute returns an escape object for a dead-end');
  assert.ok(escape.cells.length, 'this dead-end is escapable (not a trap)');
  assert.ok(escape.backCount >= 1, 'the escape makes at least one move back to the branch point');
  assert.ok(escape.cells.length > escape.backCount,
    'the escape includes the first cell of the correct way forward (beyond the back moves)');

  // RUNTIME AGREEMENT: replay the whole escape through applyMove; every step must be accepted
  // (the way out is genuinely walkable, NOT shadowed by forward-match-wins-over-undo) and the
  // bunny must end on a solvable forward route — the dead-end is genuinely escaped.
  const end = walkEscape(grid, history, escape);
  assert.ok(end.won || solvableFrom(grid, end),
    'after walking the escape the bunny is back on a solvable forward route');
  // the branch point (last back move) is forward-solvable; the appended forward cell is the
  // first cell of the correct continuation from there.
  const branch = walkEscape(grid, history, { cells: escape.cells.slice(0, escape.backCount) });
  assert.ok(solvableFrom(grid, branch), 'the branch point is forward-solvable');
  const fwd = hintCells(grid, branch, 1);
  assert.ok(fwd.length === 1, 'a forward hint exists at the branch point');
  assert.deepStrictEqual(escape.cells[escape.backCount], { r: fwd[0].r, c: fwd[0].c },
    'the escape forward cell is exactly the first correct cell forward from the branch point');
});

test('T-045 escapeRoute: across a sweep, every escapable dead-end has a runtime-valid escape (rare traps tolerated)', () => {
  let checked = 0, escapable = 0, traps = 0;
  for (const locale of LOCALES) {
    for (let d = 6; d <= 16; d += 2) {
      for (let seed = 0; seed < 12; seed++) {
        const level = genLevel(d, seed, locale);
        const de = findDeadEnd(level);
        if (!de) continue;
        checked++;
        const history = toRuntimeHistory(de.grid, de.statePath);
        const escape = escapeRoute(de.grid, history);
        assert.ok(escape, `escapeRoute returns an object for the dead-end @ ${locale} d=${d} seed=${seed}`);
        if (!escape.cells.length) { traps++; continue; } // rare pre-existing trap (generation left as-is)
        escapable++;
        assert.ok(escape.backCount >= 1, `escape moves back to a branch point @ ${locale} d=${d} seed=${seed}`);
        // every escape step is runtime-accepted AND recovers a solvable route
        const end = walkEscape(de.grid, history, escape);
        assert.ok(end.won || solvableFrom(de.grid, end),
          `escape recovers a solvable route @ ${locale} d=${d} seed=${seed}`);
      }
    }
  }
  assert.ok(escapable >= 5, `the sweep exercised several escapable dead-ends (got ${escapable})`);
  // Sanity: the vast majority of reachable dead-ends are escapable; traps are the rare
  // pre-existing artifact this task explicitly leaves to generation (Restart is the fallback).
  assert.ok(traps <= checked * 0.1, `traps stay rare (${traps}/${checked})`);
});
