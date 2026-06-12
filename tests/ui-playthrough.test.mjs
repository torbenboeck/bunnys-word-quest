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
  assert.strictEqual(board.querySelectorAll('.marker').length, 1, 'word 1 start marker pulses ([DECISION-B])');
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
  // Waste moves past the generous par by bouncing start <-> route[1] (a floor step
  // resets the word attempt at no cost, so every bounce is legal), then finish on the
  // oracle route from the start cell as normal.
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
  board.fire('click', { target: far });
  assert.strictEqual(BWQ.state().moves, 0, 'non-adjacent tap is ignored');
  const adj = cells.find(c => {
    const dr = Number(c.dataset.r) - st.r, dc = Number(c.dataset.c) - st.c;
    return (dr !== 0 || dc !== 0) && Math.abs(dr) <= 1 && Math.abs(dc) <= 1 && c.matches('.floor');
  });
  if (adj) {
    board.fire('click', { target: adj });
    assert.strictEqual(BWQ.state().moves, 1, 'adjacent floor tap moves the bunny');
  }
});

test('per-letter strip fills as letters match and empties on a mid-word reset', () => {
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
  // Step back to floor: contiguity reset (spec/01) must empty the strip again.
  const s = BWQ.state();
  const prev = route[route.indexOf(route.find(p => p.r === s.r && p.c === s.c)) - 1];
  BWQ.move(prev.r - s.r, prev.c - s.c);
  assert.strictEqual(BWQ.state().matched, 0, 'floor step reset the word attempt');
  assert.strictEqual(filled(), 0, 'strip emptied on reset');
});
