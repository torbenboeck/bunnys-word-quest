// T-016: help flow (spec/05 [DECISION-H] revised — supersedes the T-010 walkthrough).
// Two layers:
//   1. genHelp (engine region): a pure function of (d, locale) returning 5 hangman
//      rounds (the quizRound shape genQuiz also emits) — words drawn from the player's
//      current difficulty window (the 5 shortest eligible), falling back to a fixed
//      easy set at d = 1; every round obeys the [DECISION-G] mask/choices rules.
//   2. The help-series UI under the fake DOM: the lightbulb opens the quiz overlay on
//      round 1, NEXT advances through all 5 rounds, finishing or closing uncovers the
//      interrupted level UNCHANGED (no regeneration, no progress change), explicit
//      level loads discard the series, and the open-overlay guard holds.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { SRC_PATH, extractEngine } from './helpers.mjs';
import { bootPage, fakeStorage } from './lib/fake-dom.mjs';

const html = fs.readFileSync(SRC_PATH, 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const { CATALOG, genHelp, HELP_ROUNDS, HELP_FIXED, difficultyParams,
        eligibleConcepts, QUIZ_DISTRACTORS } = extractEngine();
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

// Tap the needed letters until every masked slot is filled (tiles re-render per tap).
function solveQuizRound(root, window) {
  const q = window.BWQ.quiz();
  const letters = [...q.data.word];
  for (let guard = 0; guard < 20 && !q.filled.every(f => f); guard++) {
    const m = q.filled.findIndex(f => !f);
    const needed = letters[q.data.masked[m]];
    const tile = root.querySelector('[data-quiz-letters]').children
      .find((b, i) => b.textContent === needed && !q.used[i]);
    assert.ok(tile, `an unused tile carries the needed letter "${needed}"`);
    tile.fire('click');
  }
  assert.ok(q.filled.every(f => f), 'all masked slots filled');
}

/* ===== genHelp (engine) ===== */

test('genHelp: 5 well-formed, deterministic hangman rounds across d × locales', () => {
  for (const locale of LOCALES) {
    for (const d of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 20, 36]) {
      const rounds = genHelp(d, locale);
      assert.deepStrictEqual(genHelp(d, locale), rounds,
        'genHelp is a pure function of (d, locale)');
      assert.strictEqual(rounds.length, HELP_ROUNDS, `d=${d} ${locale}: exactly 5 rounds`);
      const params = difficultyParams(d);
      params.d = d;
      const pool = eligibleConcepts(params, locale);
      for (const round of rounds) {
        const concept = CATALOG.find(c => c.id === round.concept);
        assert.ok(concept, `concept "${round.concept}" is in the catalog`);
        assert.strictEqual(round.word, concept.words[locale], 'word matches the catalog');
        const letters = [...round.word];
        // [DECISION-G] mask rules, identical to genQuiz: scaled count, >= 1 letter
        // always visible, ascending distinct indices.
        const expectMask = Math.min(letters.length - 1, 1 + Math.floor((d - 1) / 3));
        assert.strictEqual(round.masked.length, expectMask, 'mask count follows the d scaling');
        assert.ok(round.masked.length >= 1 && round.masked.length < letters.length,
          'some letters masked, at least one visible');
        for (let m = 1; m < round.masked.length; m++) {
          assert.ok(round.masked[m] > round.masked[m - 1], 'masked indices ascend, distinct');
        }
        // choices = masked letters (multiset) + distractors that equal NO needed letter
        const tiles = [...round.choices];
        for (const pos of round.masked) {
          const i = tiles.indexOf(letters[pos]);
          assert.ok(i >= 0, `choices carry the masked letter "${letters[pos]}" (multiset)`);
          tiles.splice(i, 1);
        }
        const needed = new Set(round.masked.map(pos => letters[pos]));
        assert.strictEqual(tiles.length,
          round.choices.length - round.masked.length, 'leftovers are the distractors');
        assert.ok(tiles.length <= QUIZ_DISTRACTORS, 'at most QUIZ_DISTRACTORS distractors');
        for (const ch of tiles) {
          assert.ok(!needed.has(ch), `distractor "${ch}" never equals a needed letter`);
        }
      }
      // [DECISION-H] word source: fixed easy set at d=1, else the 5 SHORTEST words
      // the player can meet at this d (the level generator's exact window).
      if (d === 1) {
        assert.deepStrictEqual(rounds.map(r => r.concept), HELP_FIXED,
          'd=1 uses the fixed easy set, in order');
      } else {
        const poolLens = pool.map(c => [...c.words[locale]].length).sort((a, b) => a - b);
        const pickedLens = rounds.map(r => [...r.word].length);
        assert.deepStrictEqual([...pickedLens].sort((a, b) => a - b),
          poolLens.slice(0, HELP_ROUNDS),
          `d=${d} ${locale}: help words are the 5 shortest eligible at this d`);
        assert.strictEqual(new Set(rounds.map(r => r.concept)).size, HELP_ROUNDS,
          'rounds use 5 distinct concepts');
        for (const round of rounds) {
          const concept = CATALOG.find(c => c.id === round.concept);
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

/* ===== help-series UI (fake DOM) ===== */

test('lightbulb: a 5-round hangman series over the UNTOUCHED interrupted level', () => {
  const storage = fakeStorage();
  const { window, root, helpBtn } = bootPage(script, storage);
  const BWQ = window.BWQ;
  const levelBefore = JSON.stringify(BWQ.level());
  // walk one step first — the board must keep this progress through the whole series
  const route0 = BWQ.solved().route;
  BWQ.move(route0[1].r - route0[0].r, route0[1].c - route0[0].c);
  const movesBefore = BWQ.state().moves;
  helpBtn.fire('click');
  const expected = BWQ.genHelp(1, 'da-DK');
  const quizEl = root.querySelector('[data-quiz]');
  assert.strictEqual(quizEl.hidden, false, 'the quiz overlay opens');
  assert.deepStrictEqual(BWQ.quiz().data, expected[0], 'round 1 is genHelp(d, locale)[0]');
  assert.strictEqual(root.querySelector('[data-quiz-title]').textContent, 'Hjælp · 1 AF 5',
    'the title doubles as the series counter');
  for (let round = 0; round < 5; round++) {
    assert.deepStrictEqual(BWQ.quiz().data, expected[round], `round ${round + 1} data`);
    assert.strictEqual(root.querySelector('[data-quiz-title]').textContent,
      `Hjælp · ${round + 1} AF 5`, `round ${round + 1} counter`);
    solveQuizRound(root, window);
    assert.strictEqual(root.querySelector('[data-quiz-next]').hidden, false,
      'solving a round reveals NEXT');
    assert.strictEqual(BWQ.progress().campaignReached, 1,
      'a help round never unlocks campaign levels');
    root.querySelector('[data-quiz-next]').fire('click');
  }
  // after the 5th round the overlay closes and the level underneath was never touched
  assert.strictEqual(quizEl.hidden, true, 'the series ended');
  assert.strictEqual(BWQ.quiz().series, null, 'no series state lingers');
  assert.strictEqual(JSON.stringify(BWQ.level()), levelBefore, 'the interrupted level is back');
  assert.strictEqual(BWQ.state().moves, movesBefore,
    'the board kept its progress — help never reloads the level');
  assert.strictEqual(root.querySelector('[data-level]').textContent, 'BANE 1',
    'the level badge never left normal play');
});

test('BACK mid-series closes the whole series; the board underneath is untouched', () => {
  const { window, root, helpBtn } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  const levelBefore = JSON.stringify(BWQ.level());
  helpBtn.fire('click');
  solveQuizRound(root, window);
  root.querySelector('[data-quiz-next]').fire('click'); // into round 2
  root.querySelector('[data-quiz-back]').fire('click'); // bail out
  assert.strictEqual(root.querySelector('[data-quiz]').hidden, true, 'overlay closed');
  assert.strictEqual(BWQ.quiz().series, null, 'series discarded');
  assert.strictEqual(JSON.stringify(BWQ.level()), levelBefore, 'level untouched');
  assert.strictEqual(BWQ.state().moves, 0, 'board state untouched');
});

test('an explicit level load mid-series discards the help flow', () => {
  const { window, root, menuBtn, nextBtn, overlay } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  root.querySelector('[data-help]').fire('click');
  assert.ok(BWQ.quiz().series, 'help series running');
  // the child opens the menu and jumps into Preset instead of finishing help
  menuBtn.fire('click');
  root.querySelector('[data-mode-preset]').fire('click');
  root.querySelector('[data-preset-grid]').children[9].fire('click'); // d=10
  assert.strictEqual(BWQ.quiz().series, null, 'help was discarded by the explicit load');
  assert.strictEqual(root.querySelector('[data-quiz]').hidden, true, 'overlay closed');
  assert.strictEqual(BWQ.level().d, 10, 'preset level loaded');
  // NEXT behaves preset-normal afterwards — no help continuation survives
  winLevel(BWQ);
  assert.strictEqual(overlay.hidden, false);
  nextBtn.fire('click');
  assert.strictEqual(BWQ.level().d, 11, 'preset NEXT advances normally');
});

test('a standalone quiz after a discarded series carries no series counter', () => {
  const { window, root, helpBtn, menuBtn } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  helpBtn.fire('click');
  root.querySelector('[data-quiz-back]').fire('click'); // close the series
  menuBtn.fire('click');
  withRandom(0.5, () => root.querySelector('[data-mode-quiz]').fire('click'));
  assert.strictEqual(BWQ.quiz().series, null, 'hub quiz is not a series');
  assert.strictEqual(root.querySelector('[data-quiz-title]').textContent, 'Quiz',
    'standalone quiz shows the plain quiz title');
});

test('Help is a no-op while any overlay is open (hub / quiz / win / rules)', () => {
  const { window, root, menuBtn, helpBtn, rulesBtn, overlay } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  // hub open: pointer users can't reach the HUD button underneath, but keyboard
  // focus / programmatic activation could — the guard must hold for those too
  menuBtn.fire('click');
  helpBtn.fire('click');
  assert.strictEqual(BWQ.quiz().series, null, 'no help series behind the open hub');
  assert.strictEqual(root.querySelector('[data-hub]').hidden, false, 'the hub stays open');
  root.querySelector('[data-hub-back]').fire('click');
  // standalone quiz open
  menuBtn.fire('click');
  withRandom(0.5, () => root.querySelector('[data-mode-quiz]').fire('click'));
  helpBtn.fire('click');
  assert.strictEqual(BWQ.quiz().series, null, 'no help series behind the open quiz');
  root.querySelector('[data-quiz-back]').fire('click');
  // rules overlay open
  rulesBtn.fire('click');
  helpBtn.fire('click');
  assert.strictEqual(BWQ.quiz().series, null, 'no help series behind the rules overlay');
  root.querySelector('[data-rules-close]').fire('click');
  // win overlay open
  winLevel(BWQ);
  assert.strictEqual(overlay.hidden, false);
  helpBtn.fire('click');
  assert.strictEqual(BWQ.quiz().series, null, 'no help series behind the win overlay');
  // once everything is closed, Help works again
  root.querySelector('[data-retry]').fire('click');
  helpBtn.fire('click');
  assert.ok(BWQ.quiz().series, 'Help starts normally once the overlays are closed');
});

test('help from a Random-mode board leaves the SAME drawn level on screen', () => {
  const { window, root } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  withRandom(0.5, () => BWQ.playRandom());
  const drawn = JSON.stringify(BWQ.level());
  root.querySelector('[data-help]').fire('click');
  for (let round = 0; round < 5; round++) {
    solveQuizRound(root, window);
    root.querySelector('[data-quiz-next]').fire('click');
  }
  assert.strictEqual(JSON.stringify(BWQ.level()), drawn, 'the drawn board is still there');
  assert.strictEqual(BWQ.progress().mode, 'random', 'mode untouched by the help series');
});
