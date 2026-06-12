// T-010: help flow (spec/05 [DECISION-H]). Two layers:
//   1. genHelp (engine region): a pure function of (d, locale) returning 5 gentle
//      single-word teaching levels — words drawn from the player's current difficulty
//      window (the 5 shortest eligible), falling back to a fixed easy set at d = 1;
//      boards carry no walls and no decoys, and every level is oracle-verified.
//   2. The walkthrough UI under the fake DOM: the Help button, the highlighted oracle
//      route, step-by-step play through the normal move(), no campaign unlock from
//      help wins, retry-replays-the-step, return to the interrupted level, and the
//      discard-on-explicit-load rule.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { SRC_PATH, extractEngine } from './helpers.mjs';
import { bootPage, fakeStorage } from './lib/fake-dom.mjs';

const html = fs.readFileSync(SRC_PATH, 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const { CATALOG, genHelp, HELP_WORDS, HELP_GRID, HELP_FIXED, difficultyParams,
        eligibleConcepts, solveLevel } = extractEngine();
const LOCALES = ['da-DK', 'en-US', 'de-DE'];

// Deterministic stand-in for the one sanctioned Math.random (drawSeed) — same
// convention as tests/ui-quiz.test.mjs.
function withRandom(value, fn) {
  const orig = Math.random;
  Math.random = () => value;
  try { return fn(); } finally { Math.random = orig; }
}

function winLevel(BWQ) {
  const route = BWQ.solved().route;
  for (let i = 1; i < route.length; i++) {
    const s = BWQ.state();
    BWQ.move(route[i].r - s.r, route[i].c - s.c);
  }
  assert.strictEqual(BWQ.state().won, true, 'oracle route wins through the runtime');
}

function cellAt(board, r, c) {
  return board.children.find(el => el.dataset.r === String(r) && el.dataset.c === String(c));
}

/* ===== genHelp (engine) ===== */

test('genHelp: 5 gentle, solvable, deterministic single-word boards across d × locales', () => {
  for (const locale of LOCALES) {
    for (const d of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 20, 36]) {
      const steps = genHelp(d, locale);
      assert.deepStrictEqual(genHelp(d, locale), steps,
        'genHelp is a pure function of (d, locale)');
      assert.strictEqual(steps.length, HELP_WORDS, `d=${d} ${locale}: exactly 5 words`);
      const params = difficultyParams(d);
      params.d = d;
      for (const level of steps) {
        assert.strictEqual(level.words.length, 1, 'each step teaches ONE word');
        assert.strictEqual(level.grid.rows, HELP_GRID);
        assert.strictEqual(level.grid.cols, HELP_GRID);
        const concept = CATALOG.find(c => c.id === level.words[0].concept);
        assert.ok(concept, `concept "${level.words[0].concept}" is in the catalog`);
        assert.strictEqual(level.words[0].word, concept.words[locale], 'word matches the catalog');
        // gentle by design: no walls, no TEMPTING decoys — the full-grid fill
        // (spec/01: every cell but the start carries a letter) never duplicates a
        // needed letter next to the route, so the highlighted route stays the one
        // walkable line.
        const board = level.cells.join('');
        assert.ok(!board.includes('#'), 'help boards have no walls');
        assert.strictEqual([...board].filter(ch => ch === '.').length, 1,
          'full letter grid: only the start cell is empty');
        const res = solveLevel(level);
        assert.strictEqual(res.solvable, true, 'every help board is oracle-solvable');
        assert.ok(res.minMoves <= level.maxMoves, 'within the move bound');
        assert.strictEqual(res.minMoves, [...level.words[0].word].length,
          'gap-free: minMoves = word length');
      }
      // [DECISION-H] word source: fixed easy set at d=1, else the 5 SHORTEST words
      // the player can meet at this d (the level generator's exact window).
      if (d === 1) {
        assert.deepStrictEqual(steps.map(s => s.words[0].concept), HELP_FIXED,
          'd=1 uses the fixed easy set');
      } else {
        const pool = eligibleConcepts(params, locale);
        const poolLens = pool.map(c => [...c.words[locale]].length).sort((a, b) => a - b);
        const pickedLens = steps.map(s => [...s.words[0].word].length);
        assert.deepStrictEqual([...pickedLens].sort((a, b) => a - b), poolLens.slice(0, HELP_WORDS),
          `d=${d} ${locale}: help words are the 5 shortest eligible at this d`);
        for (const level of steps) {
          const concept = CATALOG.find(c => c.id === level.words[0].concept);
          assert.ok(concept.difficulty <= d, 'concept has unlocked at this difficulty');
        }
      }
    }
  }
});

test('genHelp: the d=1 fixed easy set is short in EVERY locale', () => {
  for (const id of HELP_FIXED) {
    const concept = CATALOG.find(c => c.id === id);
    assert.ok(concept, `fixed-set id "${id}" is in the catalog`);
    assert.strictEqual(concept.difficulty, 1, `"${id}" is an easy-tier concept`);
    for (const locale of LOCALES) {
      assert.ok([...concept.words[locale]].length <= 4,
        `"${id}" stays short (<= 4 letters) in ${locale}`);
    }
  }
});

/* ===== walkthrough UI (fake DOM) ===== */

test('Help button: 5-step guided walkthrough, highlighted route, returns to the interrupted level', () => {
  const storage = fakeStorage();
  const { window, root, board, overlay, nextBtn, helpBtn } = bootPage(script, storage);
  const BWQ = window.BWQ;
  const levelBefore = JSON.stringify(BWQ.level());
  assert.strictEqual(helpBtn.textContent, 'Hjælp', 'the HUD shows the Help button');
  // walk one step first — help must restore the level afterwards, not this progress
  const route0 = BWQ.solved().route;
  BWQ.move(route0[1].r - route0[0].r, route0[1].c - route0[0].c);
  helpBtn.fire('click');
  const expected = BWQ.genHelp(1, 'da-DK');
  assert.deepStrictEqual(BWQ.level(), expected[0], 'step 1 is genHelp(d, locale)[0]');
  assert.strictEqual(root.querySelector('[data-level]').textContent, 'Hjælp',
    'the level badge shows the help label');
  assert.strictEqual(root.querySelector('[data-word-count]').textContent, 'ORD 1 AF 5',
    'the word badge counts the walkthrough steps');
  // the oracle route is highlighted — every route cell carries the guide class
  for (const { r, c } of BWQ.solved().route) {
    assert.ok(cellAt(board, r, c).classList.contains('guide'),
      `route cell ${r},${c} is highlighted`);
  }
  // play all 5 steps through the normal runtime; wins never unlock campaign progress
  for (let step = 0; step < 5; step++) {
    assert.deepStrictEqual(BWQ.level(), expected[step], `step ${step + 1} board`);
    winLevel(BWQ);
    assert.strictEqual(overlay.hidden, false, 'the win overlay appears after a step');
    assert.strictEqual(BWQ.progress().campaignReached, 1,
      'a help win never unlocks campaign levels');
    nextBtn.fire('click');
  }
  // after the 5th step the interrupted level is back, regenerated from (d, seed)
  assert.strictEqual(BWQ.help().steps, null, 'the walkthrough ended');
  assert.strictEqual(JSON.stringify(BWQ.level()), levelBefore, 'the interrupted level returns');
  assert.strictEqual(BWQ.state().moves, 0, 'the restored level starts fresh');
  assert.strictEqual(root.querySelector('[data-level]').textContent, 'BANE 1',
    'the level badge is back to normal');
  assert.strictEqual(root.querySelector('[data-quiz]').hidden, true,
    'no quiz interleaved with the walkthrough');
  for (const cell of board.children) {
    assert.ok(!cell.classList.contains('guide'), 'no guide highlight outside help');
  }
});

test('retry replays the SAME help step', () => {
  const { window, retryBtn, root } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  root.querySelector('[data-help]').fire('click');
  const step1 = JSON.stringify(BWQ.level());
  winLevel(BWQ);
  retryBtn.fire('click');
  assert.strictEqual(JSON.stringify(BWQ.level()), step1, 'retry reloads the same step');
  assert.strictEqual(BWQ.state().moves, 0, 'the step starts fresh');
  assert.strictEqual(root.querySelector('[data-word-count]').textContent, 'ORD 1 AF 5',
    'still on walkthrough step 1');
});

test('an explicit level load mid-walkthrough discards the help flow', () => {
  const { window, root, board, menuBtn, nextBtn, overlay } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  root.querySelector('[data-help]').fire('click');
  assert.ok(BWQ.help().steps, 'walkthrough running');
  // the child opens the menu and jumps into Preset instead of finishing help
  menuBtn.fire('click');
  root.querySelector('[data-mode-preset]').fire('click');
  root.querySelector('[data-preset-grid]').children[9].fire('click'); // d=10
  assert.strictEqual(BWQ.help().steps, null, 'help was discarded by the explicit load');
  assert.strictEqual(BWQ.level().d, 10, 'preset level loaded');
  for (const cell of board.children) {
    assert.ok(!cell.classList.contains('guide'), 'no stale guide highlight');
  }
  // NEXT behaves preset-normal afterwards — no help continuation survives
  winLevel(BWQ);
  assert.strictEqual(overlay.hidden, false);
  nextBtn.fire('click');
  assert.strictEqual(BWQ.level().d, 11, 'preset NEXT advances normally');
});

test('Help is a no-op while any overlay is open (hub / quiz / win overlay)', () => {
  const { window, root, menuBtn, helpBtn, overlay } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  // hub open: pointer users can't reach the HUD button underneath, but keyboard
  // focus / programmatic activation could — the guard must hold for those too
  menuBtn.fire('click');
  helpBtn.fire('click');
  assert.strictEqual(BWQ.help().steps, null, 'no walkthrough behind the open hub');
  assert.strictEqual(root.querySelector('[data-hub]').hidden, false, 'the hub stays open');
  root.querySelector('[data-hub-back]').fire('click');
  // quiz open
  menuBtn.fire('click');
  withRandom(0.5, () => root.querySelector('[data-mode-quiz]').fire('click'));
  helpBtn.fire('click');
  assert.strictEqual(BWQ.help().steps, null, 'no walkthrough behind the open quiz');
  root.querySelector('[data-quiz-back]').fire('click');
  // win overlay open
  winLevel(BWQ);
  assert.strictEqual(overlay.hidden, false);
  helpBtn.fire('click');
  assert.strictEqual(BWQ.help().steps, null, 'no walkthrough behind the win overlay');
  // once everything is closed, Help works again
  root.querySelector('[data-retry]').fire('click');
  helpBtn.fire('click');
  assert.ok(BWQ.help().steps, 'Help starts normally once the overlays are closed');
});

test('help from a Random-mode board returns to the SAME drawn level', () => {
  const { window, root, nextBtn } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  withRandom(0.5, () => BWQ.playRandom());
  const drawn = JSON.stringify(BWQ.level());
  root.querySelector('[data-help]').fire('click');
  for (let step = 0; step < 5; step++) {
    winLevel(BWQ);
    nextBtn.fire('click');
  }
  assert.strictEqual(JSON.stringify(BWQ.level()), drawn, 'the drawn board replays after help');
  assert.strictEqual(BWQ.progress().mode, 'random', 'mode untouched by the walkthrough');
});
