// T-009: hangman picture quiz (spec/05 [DECISION-G]). Two layers:
//   1. genQuiz (engine region): pure function of (d, seed, locale) over the SAME
//      catalog window as the level generator — masked-letter count scales with d,
//      always >= 1 letter visible, choices = masked letters + distractors that equal
//      no needed letter.
//   2. The quiz UI under the fake DOM: the hub's standalone Quiz tile, the campaign
//      interstitial after every 3rd level, forgiving on-screen letter taps (wrong tap
//      shakes, never fails), picture-never-the-word, and the keyboard guard.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { SRC_PATH, extractEngine } from './helpers.mjs';
import { bootPage, fakeStorage } from './lib/fake-dom.mjs';

const html = fs.readFileSync(SRC_PATH, 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const { CATALOG, genQuiz, difficultyParams, eligibleConcepts,
        quizDistractors, QUIZ_DISTRACTOR_MAX } = extractEngine();
const LOCALES = ['da-DK', 'en-US', 'de-DE'];

// Deterministic stand-in for the one sanctioned Math.random (drawSeed) — same
// convention as tests/ui-modes.test.mjs: each test file runs in its own process and
// tests run serially, so swapping the global around a single click is safe.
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

// Tap the needed letters until every masked slot is filled. Tiles re-render on each
// fill, so re-query the letter row every tap.
function solveQuiz(root, window) {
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

/* ===== genQuiz (engine) ===== */

test('genQuiz: deterministic, well-formed and on-catalog across d × seeds × locales', () => {
  for (const locale of LOCALES) {
    for (let d = 1; d <= 12; d++) {
      const params = difficultyParams(d);
      for (let seed = 0; seed < 30; seed++) {
        const q = genQuiz(d, seed, locale);
        assert.deepStrictEqual(genQuiz(d, seed, locale), q,
          'genQuiz is a pure function of (d, seed, locale)');
        const concept = CATALOG.find(c => c.id === q.concept);
        assert.ok(concept, `concept "${q.concept}" is in the catalog`);
        assert.strictEqual(q.word, concept.words[locale], 'word matches the catalog');
        assert.ok(concept.difficulty <= d, 'concept has unlocked at this difficulty');
        const letters = [...q.word];
        assert.ok(letters.length >= params.minWordLen && letters.length <= params.maxWordLen,
          `word length fits the d=${d} schedule (same window as the level generator)`);
        // masked: distinct ascending in-range indices, scaled count, >= 1 visible
        const expectMask = Math.min(letters.length - 1, 1 + Math.floor((d - 1) / 3));
        assert.strictEqual(q.masked.length, expectMask, 'masked count follows the schedule');
        assert.ok(q.masked.length >= 1, 'at least one letter is masked');
        assert.ok(q.masked.length < letters.length, 'at least one letter stays visible');
        q.masked.forEach((pos, i) => {
          assert.ok(pos >= 0 && pos < letters.length, 'masked index in range');
          if (i > 0) assert.ok(pos > q.masked[i - 1], 'masked indices ascend, no dups');
        });
        // choices: the masked-letter multiset + distractors equal to NO needed letter
        const needed = q.masked.map(pos => letters[pos]);
        const rest = [...q.choices];
        for (const ch of needed) {
          const at = rest.indexOf(ch);
          assert.ok(at >= 0, `choices carry a tile for needed letter "${ch}"`);
          rest.splice(at, 1);
        }
        const neededSet = new Set(needed);
        // T-053: the decoy count = min(quizDistractors(d), distinct decoy letters the
        // eligible pool supplies). Reconstruct the engine's pool to pin the exact count.
        params.d = d;
        const decoy = new Set();
        for (const c of eligibleConcepts(params, locale)) {
          for (const ch of c.words[locale]) if (!neededSet.has(ch)) decoy.add(ch);
        }
        assert.strictEqual(rest.length, Math.min(quizDistractors(d), decoy.size),
          'distractor count = min(quizDistractors(d), available decoy letters)');
        assert.ok(rest.length <= QUIZ_DISTRACTOR_MAX, 'distractors stay within the cap');
        for (const ch of rest) {
          assert.ok(!neededSet.has(ch), `distractor "${ch}" equals no needed letter`);
        }
      }
    }
  }
});

test('genQuiz: masked-letter count scales with difficulty (spec/05)', () => {
  // d=1 masks a single letter of a 3-letter word; deep campaign masks more — compare
  // the schedule itself so the pin survives catalog edits.
  const maskAt = (d) => 1 + Math.floor((d - 1) / 3);
  assert.strictEqual(maskAt(1), 1);
  assert.ok(maskAt(10) > maskAt(1), 'mask count grows with d');
  const q = genQuiz(10, 7, 'da-DK');
  assert.ok(q.masked.length >= 2, 'a d=10 quiz masks more than one letter');
});

test('T-053: distractor count scales with difficulty — monotonic, bounded, masked letters kept', () => {
  // The request function rises monotonically with d and is clamped to [MIN, MAX].
  let prev = -1;
  for (let d = 1; d <= 30; d++) {
    const n = quizDistractors(d);
    assert.ok(n >= prev, `quizDistractors is non-decreasing in d (d=${d})`);
    assert.ok(n >= 2 && n <= QUIZ_DISTRACTOR_MAX, `bounded to [2, ${QUIZ_DISTRACTOR_MAX}] (d=${d})`);
    prev = n;
  }
  assert.strictEqual(quizDistractors(1), 2, 'the gentlest round keeps the small two-decoy set');
  assert.ok(quizDistractors(18) > quizDistractors(1),
    'a hard-band round requests more decoys than the gentlest');
  // The realised rounds reflect it: a high-d round offers MORE letter tiles than a low-d
  // one (choices = needed + min(quizDistractors(d), available decoys); the pool is ample
  // at high d) — across all three locales and the campaign + help generators.
  for (const locale of LOCALES) {
    const easy = genQuiz(1, 5, locale);
    const hard = genQuiz(18, 5, locale);
    assert.ok(hard.choices.length > easy.choices.length,
      `${locale}: a d=18 round offers more letter choices than d=1`);
    const easyDecoys = easy.choices.length - easy.masked.length;
    const hardDecoys = hard.choices.length - hard.masked.length;
    assert.ok(hardDecoys > easyDecoys,
      `${locale}: the decoy set itself grows from d=1 to d=18 (${easyDecoys} -> ${hardDecoys})`);
    assert.ok(hardDecoys <= QUIZ_DISTRACTOR_MAX, `${locale}: decoys stay within the cap`);
  }
});

/* ===== quiz UI (fake DOM) ===== */

test('hub Hangman tile: opens a band selector, then a round; picture never the word, forgiving taps solve it', () => {
  const storage = fakeStorage();
  const { window, root, menuBtn } = bootPage(script, storage);
  const movesBefore = window.BWQ.state().moves;
  menuBtn.fire('click');
  const tile = root.querySelector('[data-mode-quiz]');
  // T-015 mode cards: the label moved into a .card-title child span. T-050: renamed Hangman.
  assert.strictEqual(tile.querySelector('.card-title').textContent, 'Hangman',
    'the hub shows the standalone Hangman tile (T-050)');
  // T-050: the tile opens a Let/Mellem/Svær band selector (not a round straight away).
  tile.fire('click');
  assert.strictEqual(root.querySelector('[data-hub-hangman]').hidden, false,
    'tapping Hangman shows the band selector');
  const bands = root.querySelector('[data-hangman-bands]').children;
  assert.strictEqual(bands.length, 3, 'three difficulty tiles');
  assert.deepStrictEqual(bands.map(b => b.getAttribute('data-hangman-band')), ['easy', 'medium', 'hard']);
  assert.deepStrictEqual(bands.map(b => b.textContent), ['LET', 'MELLEM', 'SVÆR'], 'da-DK band labels');
  // Tapping a band tile deals a fresh in-band round immediately (one tap = play).
  withRandom(0.5, () => bands.find(b => b.getAttribute('data-hangman-band') === 'easy').fire('click'));
  assert.strictEqual(window.BWQ.progress().hangmanBand, 'easy', 'the chosen band persists');
  const quizEl = root.querySelector('[data-quiz]');
  assert.strictEqual(quizEl.hidden, false, 'the quiz overlay opens');
  assert.strictEqual(root.querySelector('[data-hub]').hidden, true, 'the hub closed');
  const q = window.BWQ.quiz();
  assert.ok(q.data, 'quiz state live');
  // the picture is a pictogram, never the word itself (spec/05: picture -> spelling)
  const picto = root.querySelector('[data-quiz-picto]');
  assert.notStrictEqual(picto.textContent, q.data.word, 'picture is not the word');
  assert.strictEqual(picto.getAttribute('aria-label'), q.data.word, 'word is the aria alt');
  // slot strip: one slot per letter; masked ones empty, visible ones prefilled
  const letters = [...q.data.word];
  const slots = root.querySelector('[data-quiz-strip]').children;
  assert.strictEqual(slots.length, letters.length, 'one slot per letter');
  letters.forEach((letter, i) => {
    if (q.data.masked.includes(i)) assert.strictEqual(slots[i].textContent, '', `slot ${i} masked`);
    else assert.strictEqual(slots[i].textContent, letter, `slot ${i} shows its letter`);
  });
  // a WRONG tap (a distractor) shakes the tile and fills nothing — no fail state
  const neededSet = new Set(q.data.masked.map(i => letters[i]));
  const tiles = root.querySelector('[data-quiz-letters]').children;
  assert.strictEqual(tiles.length, q.data.choices.length, 'one tile per choice');
  const wrong = tiles.find(b => !neededSet.has(b.textContent));
  assert.ok(wrong, 'a distractor tile exists');
  wrong.fire('click');
  assert.ok(wrong.classList.contains('shake'), 'wrong tap shakes gently');
  assert.ok(q.filled.every(f => !f), 'wrong tap fills nothing');
  assert.strictEqual(root.querySelector('[data-quiz-next]').hidden, true, 'not solved yet');
  // tapping the needed letters solves it
  solveQuiz(root, window);
  assert.strictEqual(root.querySelector('[data-quiz-text]').textContent, 'Flot klaret',
    'well-done copy in the boot locale');
  assert.strictEqual(root.querySelector('[data-quiz-next]').hidden, false, 'NEXT appears');
  // T-019 reveal beat: every tile lit as one revealed word + the word spelled out big
  const solvedSlots = root.querySelector('[data-quiz-strip]').querySelectorAll('.slot');
  assert.ok(solvedSlots.every(s => s.classList.contains('reveal') && s.textContent.length > 0),
    'on solve every tile is uncovered and carries the reveal style');
  const wordLine = root.querySelector('[data-quiz-word]');
  assert.strictEqual(wordLine.hidden, false, 'the solved word line shows');
  assert.strictEqual(wordLine.textContent, 'Ordet er ' + window.BWQ.quiz().data.word,
    'the complete word is spelled out next to its picture');
  // standalone NEXT draws ANOTHER quiz; BACK returns to the menu HUB (T-051), not the board
  withRandom(0.25, () => root.querySelector('[data-quiz-next]').fire('click'));
  assert.strictEqual(quizEl.hidden, false, 'NEXT keeps quizzing');
  assert.ok(window.BWQ.quiz().filled.every(f => !f), 'a fresh quiz starts unfilled');
  assert.strictEqual(root.querySelector('[data-quiz-word]').hidden, true,
    'the reveal line resets for the fresh quiz');
  root.querySelector('[data-quiz-back]').fire('click');
  assert.strictEqual(quizEl.hidden, true, 'BACK closes the quiz');
  // T-051 (row-13 #13): the standalone quiz was reached FROM the menu, so BACK returns to
  // the hub — not the play level underneath.
  assert.strictEqual(root.querySelector('[data-hub]').hidden, false,
    'BACK from the standalone quiz returns to the menu hub, not the play level');
  assert.strictEqual(window.BWQ.state().moves, movesBefore, 'campaign progress is untouched');
  assert.strictEqual(window.BWQ.level().d, 1, 'still on the same level');
});

test('keyboard guard: movement keys are ignored while the quiz is open', () => {
  const storage = fakeStorage();
  const { window, root, menuBtn } = bootPage(script, storage);
  menuBtn.fire('click');
  root.querySelector('[data-mode-quiz]').fire('click'); // T-050: open the band selector
  withRandom(0.5, () => root.querySelector('[data-hangman-band="easy"]').fire('click'));
  const keydown = window._l.keydown;
  const fireAllDirs = () => {
    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'q', 'e', 'z', 'c']) {
      keydown({ key, preventDefault: () => {} });
    }
  };
  fireAllDirs();
  assert.strictEqual(window.BWQ.state().moves, 0, 'no movement while the quiz is open');
  root.querySelector('[data-quiz-back]').fire('click');
  // T-051: BACK from the standalone quiz returns to the hub — itself a key-guarded screen,
  // so keys stay inert until the player leaves the hub for the play screen.
  assert.strictEqual(root.querySelector('[data-hub]').hidden, false, 'BACK returns to the hub');
  fireAllDirs();
  assert.strictEqual(window.BWQ.state().moves, 0, 'keys stay guarded while the hub is open');
  window.BWQ.closeHub();
  fireAllDirs();
  assert.ok(window.BWQ.state().moves > 0, 'keys move the bunny once back on the play screen');
});

test('T-050: Hangman band selector — each band deals an in-band, deterministic, randomising round', () => {
  const storage = fakeStorage();
  const { window, root, menuBtn } = bootPage(script, storage);
  const BWQ = window.BWQ;
  // Tapping the tile opens the band view; tapping a band deals the round (UI path).
  menuBtn.fire('click');
  root.querySelector('[data-mode-quiz]').fire('click');
  assert.strictEqual(root.querySelector('[data-hub-hangman]').hidden, false, 'band view shows');
  const ranges = { easy: [1, 4], medium: [5, 10], hard: [11, 18] }; // spec/05 bands (shared with Random)
  const seenWords = new Set();
  // Sweep each band over several seeds (drawSeed = Math.floor(r * 2^32)). The tile handler
  // calls closeHub() then playHangman(band) — exercise that exact code path via the API,
  // which is what the band tile fires; the UI wiring itself is covered above + per band here.
  for (const band of ['easy', 'medium', 'hard']) {
    for (const r of [0.01, 0.37, 0.73, 0.99]) {
      withRandom(r, () => BWQ.playHangman(band));
      const seed = Math.floor(r * 4294967296) >>> 0;
      const [lo, hi] = ranges[band];
      const d = lo + (seed % (hi - lo + 1));
      assert.ok(d >= lo && d <= hi, `${band}: drawn d=${d} within [${lo},${hi}]`);
      assert.deepStrictEqual(BWQ.quiz().data, BWQ.genQuiz(d, seed, 'da-DK'),
        `${band}: the round is genQuiz(d-in-band, drawnSeed, locale) — words scale with the band`);
      assert.strictEqual(BWQ.progress().hangmanBand, band, 'the tapped band persists');
      assert.strictEqual(JSON.parse(storage.getItem('bunnys-word-quest-progress')).hangmanBand, band,
        'the band is saved to localStorage');
      seenWords.add(band + ':' + BWQ.quiz().data.word);
    }
  }
  // Across bands × seeds the rounds are NOT one fixed easy word — they randomise + scale.
  assert.ok(seenWords.size > 1, 'rounds randomise / scale, not one repeated fixed word');
});

test('T-050: the Hangman tile band tiles wire to playHangman; each persists its own band', () => {
  const storage = fakeStorage();
  const { window, root, menuBtn } = bootPage(script, storage);
  const BWQ = window.BWQ;
  for (const band of ['hard', 'medium', 'easy']) {
    menuBtn.fire('click');
    root.querySelector('[data-mode-quiz]').fire('click');
    withRandom(0.5, () => root.querySelector('[data-hangman-band="' + band + '"]').fire('click'));
    assert.strictEqual(root.querySelector('[data-quiz]').hidden, false, band + ': a round opened');
    assert.strictEqual(root.querySelector('[data-hub]').hidden, true, band + ': the hub closed');
    assert.strictEqual(BWQ.progress().hangmanBand, band, band + ': tapping it persists that band');
  }
});

test('campaign interstitial: quiz after every 3rd level, deterministic, solve or skip continues', () => {
  const storage = fakeStorage();
  const page = bootPage(script, storage);
  const BWQ = page.window.BWQ;
  const quizEl = page.root.querySelector('[data-quiz]');
  // d=1 and d=2: NEXT goes straight to the next level, no quiz
  for (const d of [1, 2]) {
    assert.strictEqual(BWQ.level().d, d);
    winLevel(BWQ);
    page.nextBtn.fire('click');
    assert.strictEqual(quizEl.hidden, true, `no interstitial after d=${d}`);
  }
  // d=3: NEXT shows the quiz BEFORE level 4
  winLevel(BWQ);
  page.nextBtn.fire('click');
  assert.strictEqual(quizEl.hidden, false, 'interstitial quiz after the 3rd campaign level');
  assert.strictEqual(BWQ.level().d, 3, 'the next level has not loaded yet');
  assert.strictEqual(page.overlay.hidden, true, 'the win overlay gave way to the quiz');
  // deterministic per (d, locale) — like the campaign itself (no Math.random involved)
  assert.deepStrictEqual(BWQ.quiz().data, BWQ.genQuiz(3, BWQ.quizSeed(3), 'da-DK'),
    'interstitial quiz is a pure function of (d, locale)');
  // solving it continues to d=4
  solveQuiz(page.root, page.window);
  page.root.querySelector('[data-quiz-next]').fire('click');
  assert.strictEqual(quizEl.hidden, true, 'quiz closes');
  assert.strictEqual(BWQ.level().d, 4, 'campaign continues at d+1 after the quiz');
  assert.strictEqual(JSON.parse(storage.getItem('bunnys-word-quest-progress')).campaignCurrent, 4,
    'position persisted');
  // d=4, d=5: no quiz; d=6: quiz again — and SKIPPING (BACK) also continues
  for (const d of [4, 5]) {
    winLevel(BWQ);
    page.nextBtn.fire('click');
    assert.strictEqual(quizEl.hidden, true, `no interstitial after d=${d}`);
  }
  winLevel(BWQ);
  page.nextBtn.fire('click');
  assert.strictEqual(quizEl.hidden, false, 'interstitial again after the 6th level');
  page.root.querySelector('[data-quiz-back]').fire('click');
  assert.strictEqual(quizEl.hidden, true);
  assert.strictEqual(BWQ.level().d, 7, 'skipping the quiz continues the campaign too');
});

test('preset and random NEXT never interleave a quiz (the interstitial is campaign-only)', () => {
  const storage = fakeStorage();
  const page = bootPage(script, storage);
  const BWQ = page.window.BWQ;
  const quizEl = page.root.querySelector('[data-quiz]');
  BWQ.playPreset(3); // d=3 would trigger the campaign cadence
  winLevel(BWQ);
  page.nextBtn.fire('click');
  assert.strictEqual(quizEl.hidden, true, 'preset NEXT goes straight to the next level');
  assert.strictEqual(BWQ.level().d, 4);
});

test('loading a level mid-quiz discards it: no stale continuation fires later', () => {
  const storage = fakeStorage();
  const page = bootPage(script, storage);
  const BWQ = page.window.BWQ;
  // reach the d=3 interstitial
  for (const _d of [1, 2, 3]) { winLevel(BWQ); page.nextBtn.fire('click'); }
  const quizEl = page.root.querySelector('[data-quiz]');
  assert.strictEqual(quizEl.hidden, false, 'interstitial open');
  // the child opens the menu and jumps into Preset instead of finishing the quiz
  page.menuBtn.fire('click');
  page.root.querySelector('[data-mode-preset]').fire('click');
  page.root.querySelector('[data-preset-grid]').children[9].fire('click'); // d=10
  assert.strictEqual(quizEl.hidden, true, 'the quiz was discarded by the explicit load');
  assert.strictEqual(BWQ.level().d, 10, 'preset level loaded');
  assert.strictEqual(BWQ.quiz().after, null, 'no pending continuation survives');
});
