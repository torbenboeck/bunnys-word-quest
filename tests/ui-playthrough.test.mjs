// T-007: full presentation-layer playthrough under the fake DOM (tests/lib/fake-dom.mjs).
// Boots the page's REAL script (dicts + engine + UI) and plays campaign levels to a win
// through the runtime move() — so oracle/runtime agreement, [DECISION-A/B/C] behaviour
// and the win overlay are pinned in `npm test`, before T-011's browser e2e exists.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { SRC_PATH } from './helpers.mjs';
import { bootPage } from './lib/fake-dom.mjs';

const html = fs.readFileSync(SRC_PATH, 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function fresh() { return bootPage(script); }

test('boot: appName drives the title, no boot error, board rendered for d=1', () => {
  const { window, document, root, board } = fresh();
  assert.ok(window.BWQ, 'window.BWQ test API exposed');
  assert.strictEqual(document.title, 'Bunnys Sprogeventyr', 'da-DK appName drives the title (spec/05)');
  assert.strictEqual(root.querySelector('[data-status]').hidden, true, 'boot did not error');
  const n = window.BWQ.level().grid.rows;
  assert.strictEqual(board.querySelectorAll('.cell').length, n * n, 'board has n*n cells');
  // T-043: the board boots CALM — a tip is never auto-shown, only earned via the help flow.
  assert.strictEqual(board.querySelectorAll('.marker').length, 0, 'no auto-hint marker at boot (T-043)');
});

// Tap the needed letters until every masked slot is filled (tiles re-render per tap) —
// the same machinery ui-help.test.mjs uses to drive a help round to SOLVED.
function solveQuizRound(root, window) {
  const q = window.BWQ.quiz();
  const letters = [...q.data.word];
  for (let guard = 0; guard < 20 && !q.filled.every(f => f); guard++) {
    const m = q.filled.findIndex(f => !f);
    const needed = letters[q.data.masked[m]];
    const tile = root.querySelector('[data-quiz-letters]').children
      .find((b, i) => b.textContent === needed && !q.used[i]);
    tile.fire('click');
  }
}

test('in-level hint (T-043): NO mode/difficulty ever auto-shows a tip — the board is always calm', () => {
  const { window, board, root, helpBtn } = fresh();
  const BWQ = window.BWQ;
  const markerCount = () => board.querySelectorAll('.marker').length;

  // T-043 acceptance: across tutorial (d<=3) AND later (d>3) campaign levels, ZERO .marker
  // cells at level start — the always-on / d<=3 teaching auto-hint is fully removed.
  for (const d of [1, 2, 3, 4, 6, 9]) {
    BWQ.loadLevel(d);
    assert.strictEqual(markerCount(), 0, `d=${d} shows ZERO auto-hint markers at level start`);
  }

  // ... and the board stays calm while playing through — no marker appears at a word
  // boundary either. Walk the d=1 oracle route to the end of the first word.
  BWQ.loadLevel(1);
  const route = BWQ.solved().route;
  for (let i = 1; i < route.length; i++) {
    const s = BWQ.state();
    BWQ.move(route[i].r - s.r, route[i].c - s.c);
    assert.strictEqual(markerCount(), 0, 'no auto-hint marker appears mid-play (T-043)');
    if (BWQ.state().wordIndex > 0 || BWQ.state().won) break; // first word just completed
  }
  assert.strictEqual(markerCount(), 0, 'board stays calm right after a word completes');

  // Positive control — the EARNED path is the ONLY way a tip ever renders now: solving the
  // lightbulb hangman gate (T-036) reveals 1..3 live next-step cell(s) adjacent to the bunny.
  BWQ.loadLevel(2); // even a tutorial level (d<=3) is calm until the gate is solved (T-043)
  assert.strictEqual(markerCount(), 0, 'd=2 starts calm — no tip before the help flow');
  helpBtn.fire('click');
  assert.strictEqual(markerCount(), 0, 'opening the round (unsolved) grants nothing');
  solveQuizRound(root, window);
  assert.strictEqual(BWQ.hintEarned(), true, 'solving the gate earns the hint');
  const st = BWQ.state();
  const earned = board.querySelectorAll('.marker')
    .map(c => ({ r: Number(c.dataset.r), c: Number(c.dataset.c) }));
  assert.ok(earned.length >= 1 && earned.length <= 3, 'an earned hint marks 1..3 cells');
  assert.ok(earned.some(m => Math.max(Math.abs(m.r - st.r), Math.abs(m.c - st.c)) === 1),
    'an earned hint cell is a genuine next step adjacent to the bunny');
});

test('the oracle route wins through the runtime move() — d=1..3 (agreement, [DECISION-C])', () => {
  const { window, overlay } = fresh();
  const BWQ = window.BWQ;
  for (const d of [1, 2, 3]) {
    BWQ.loadLevel(d);
    const route = BWQ.solved().route;
    for (let i = 1; i < route.length; i++) {
      const s = BWQ.state();
      BWQ.move(route[i].r - s.r, route[i].c - s.c);
    }
    assert.strictEqual(BWQ.state().won, true, `d=${d}: oracle route wins through the UI`);
    assert.strictEqual(overlay.hidden, false, `d=${d}: win overlay shown`);
    assert.strictEqual(overlay.querySelector('[data-stars]').textContent, '⭐⭐⭐',
      `d=${d}: the optimal route earns all 3 stars (tight par, T-013)`);
  }
});

test('3-star tiers ([DECISION-C], T-013): pars ordered, boundaries inclusive, never a fail', () => {
  const { window } = fresh();
  const { parFor, starsFor } = window.BWQ;
  for (const m of [4, 7, 12, 25, 60]) {
    const tight = parFor(m, 'tight');
    const generous = parFor(m, 'generous');
    assert.ok(m <= tight && tight < generous, `minMoves=${m}: minMoves <= tight < generous`);
    assert.strictEqual(starsFor(m, m), 3, `minMoves=${m}: the optimal route earns 3 stars`);
    assert.strictEqual(starsFor(tight, m), 3, `minMoves=${m}: tight par is inclusive`);
    assert.strictEqual(starsFor(tight + 1, m), 2, `minMoves=${m}: just past tight par drops to 2`);
    assert.strictEqual(starsFor(generous, m), 2, `minMoves=${m}: generous par is inclusive`);
    assert.strictEqual(starsFor(generous + 1, m), 1, `minMoves=${m}: past generous par still wins 1 star`);
  }
});

test('a route past the generous par still WINS, with one star (T-013, no-fail [DECISION-C])', () => {
  const { window, overlay } = fresh();
  const BWQ = window.BWQ;
  BWQ.loadLevel(1);
  const route = BWQ.solved().route;
  const min = BWQ.solved().minMoves;
  // Waste moves past the generous par by bouncing start <-> route[1]: the forward
  // step spells the first letter, the step back onto the start cell is a BACKTRACK
  // ([DECISION-C] — floor is not enterable, so the engine undoes the letter instead),
  // then finish on the oracle route from the start cell as normal.
  const bounces = Math.ceil((BWQ.parFor(min, 'generous') - min + 1) / 2);
  for (let i = 0; i < bounces; i++) {
    let s = BWQ.state();
    BWQ.move(route[1].r - s.r, route[1].c - s.c);
    s = BWQ.state();
    BWQ.move(route[0].r - s.r, route[0].c - s.c);
  }
  assert.strictEqual(BWQ.state().moves, bounces * 2, 'every bounce step was accepted');
  for (let i = 1; i < route.length; i++) {
    const s = BWQ.state();
    BWQ.move(route[i].r - s.r, route[i].c - s.c);
  }
  assert.strictEqual(BWQ.state().won, true, 'the wandering route still wins');
  assert.strictEqual(overlay.hidden, false, 'win overlay shown');
  assert.strictEqual(overlay.querySelector('[data-stars]').textContent, '⭐',
    'past the generous par the win shows exactly one star');
});

test('a rejected move leaves the state untouched and never throws ([DECISION-A])', () => {
  const { window } = fresh();
  const BWQ = window.BWQ;
  BWQ.loadLevel(2);
  // Probe all 8 directions from the start: rejected ones must be perfect no-ops.
  for (const [dr, dc] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]) {
    BWQ.loadLevel(2);
    const before = JSON.stringify(BWQ.state());
    BWQ.move(dr, dc);
    const after = JSON.stringify(BWQ.state());
    if (after === before) return; // found a rejected direction, contract held
  }
  // All 8 legal from the start is possible in principle but not for these levels;
  // if it ever happens, extend the probe instead of weakening it.
  assert.fail('expected at least one rejected direction from the start cell');
});

test('retry stays on d and resets; next advances d (via the T-009 interstitial at d=3)', () => {
  const { window, root, overlay, retryBtn, nextBtn } = fresh();
  const BWQ = window.BWQ;
  BWQ.loadLevel(3);
  const route = BWQ.solved().route;
  for (let i = 1; i < route.length; i++) {
    const s = BWQ.state();
    BWQ.move(route[i].r - s.r, route[i].c - s.c);
  }
  retryBtn.fire('click');
  assert.strictEqual(BWQ.level().d, 3, 'retry stays on d');
  assert.strictEqual(BWQ.state().moves, 0, 'retry resets the state');
  assert.strictEqual(overlay.hidden, true, 'overlay hides on retry');
  // Campaign NEXT at d=3 hits the hangman interstitial first (T-009, [DECISION-G]
  // every 3rd level); skipping it continues to d+1 (the quiz never blocks).
  nextBtn.fire('click');
  assert.strictEqual(root.querySelector('[data-quiz]').hidden, false,
    'the quiz interstitial appears after the 3rd campaign level');
  assert.strictEqual(BWQ.level().d, 3, 'd+1 has not loaded while the quiz is open');
  root.querySelector('[data-quiz-back]').fire('click');
  assert.strictEqual(BWQ.level().d, 4, 'next advances to d+1');
});

test('tap input: adjacent cell moves, non-adjacent tap is ignored (spec/01 Movement)', () => {
  const { window, board } = fresh();
  const BWQ = window.BWQ;
  BWQ.loadLevel(4);
  const st = BWQ.state();
  const cells = board.querySelectorAll('.cell');
  const far = cells.find(c => Math.abs(Number(c.dataset.r) - st.r) > 1);
  assert.ok(far, 'expected a non-adjacent cell on a d=4 board');
  // T-032: taps are now resolved on pointerdown+pointerup (one set of pointer handlers
  // serves both tap and swipe). A stationary tap on a cell = one step if adjacent+legal.
  const tap = (el) => { board.fire('pointerdown', { target: el }); board.fire('pointerup', { target: el }); };
  tap(far);
  assert.strictEqual(BWQ.state().moves, 0, 'non-adjacent tap is ignored');
  // The marker cell (the active word's first letter) is adjacent to the start by
  // construction — tapping it must move the bunny.
  const m = BWQ.solved().wordPaths[0][0];
  const marker = cells.find(c => Number(c.dataset.r) === m.r && Number(c.dataset.c) === m.c);
  assert.ok(marker, 'expected the word-start cell on the board');
  tap(marker);
  assert.strictEqual(BWQ.state().moves, 1, 'adjacent next-letter tap moves the bunny');
});

test('per-letter strip fills as letters match and empties one slot on a back-step', () => {
  const { window, root } = fresh();
  const BWQ = window.BWQ;
  // Walk the oracle route only up to the FIRST letter of word 1, then check the strip.
  BWQ.loadLevel(1);
  const route = BWQ.solved().route;
  for (let i = 1; i < route.length; i++) {
    const s = BWQ.state();
    BWQ.move(route[i].r - s.r, route[i].c - s.c);
    if (BWQ.state().matched === 1) break;
  }
  assert.strictEqual(BWQ.state().matched, 1, 'reached the first letter');
  const filled = () => root.querySelectorAll('.slot').filter(s => s.classList.contains('filled')).length;
  assert.strictEqual(filled(), 1, 'one slot filled after one letter');
  // Step back onto the start cell: a BACKTRACK ([DECISION-C]) un-fills the letter
  // and costs one move.
  const s = BWQ.state();
  const prev = route[route.indexOf(route.find(p => p.r === s.r && p.c === s.c)) - 1];
  BWQ.move(prev.r - s.r, prev.c - s.c);
  assert.strictEqual(BWQ.state().matched, 0, 'the back-step undid the letter');
  assert.strictEqual(BWQ.state().moves, 2, 'backtracking costs a move');
  assert.strictEqual(filled(), 0, 'strip emptied on the back-step');
});

test('a back-step across a word boundary re-opens the word in the HUD (multi-word level)', () => {
  const { window, root } = fresh();
  const BWQ = window.BWQ;
  // Find a small d whose level chains >= 2 words, then complete word 1 on the route.
  let d = 2;
  for (; d <= 8; d++) { BWQ.loadLevel(d); if (BWQ.level().words.length >= 2) break; }
  const words = BWQ.level().words;
  assert.ok(words.length >= 2, 'expected a multi-word level by d=8');
  const route = BWQ.solved().route;
  let i = 1;
  for (; i < route.length; i++) {
    const s = BWQ.state();
    BWQ.move(route[i].r - s.r, route[i].c - s.c);
    if (BWQ.state().wordIndex === 1) break;
  }
  assert.strictEqual(BWQ.state().wordIndex, 1, 'word 1 completed');
  const len1 = [...words[0].word].length;
  const badge = () => root.querySelector('[data-word-count]').textContent;
  assert.ok(badge().includes(' 2 '), 'HUD advanced to word 2');
  // Step back onto the previous route cell: the engine re-opens word 1 (unless that
  // cell legally starts word 2 — the oracle route guarantees it does not here only
  // when letters differ, so accept either a back or a fresh letter event).
  const s = BWQ.state();
  BWQ.move(route[i - 1].r - s.r, route[i - 1].c - s.c);
  const st = BWQ.state();
  if (st.wordIndex === 0) {
    assert.strictEqual(st.matched, len1 - 1, 'word 1 re-opened one letter short');
    assert.ok(badge().includes(' 1 '), 'HUD reverted to word 1');
  } else {
    assert.strictEqual(st.matched, 1, 'the previous cell legally started word 2 instead');
  }
});
