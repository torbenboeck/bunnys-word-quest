// Help flow (spec/05 [DECISION-H], revised by T-036): the lightbulb is a hangman GATE to
// the in-level board hint. Two layers:
//   1. genHelp (engine region): a pure function of (d, nonce, locale) returning the
//      hangman-round pool (the quizRound shape genQuiz also emits) — words drawn from the
//      player's current difficulty window (the eligible pool, ordered gentlest-first),
//      falling back to a fixed easy set at d = 1. T-037: the nonce ROTATES the word
//      selection (and the masks/tiles) per press, so consecutive presses deal a DIFFERENT
//      word; nonce 0 starts on the shortest words == the T-016 streams. Every round obeys
//      [DECISION-G]. The UI deals ONE round per press: genHelp(...)[0].
//   2. The help-round UI under the fake DOM (T-036): the lightbulb opens ONE hangman round
//      with an incrementing, persisted nonce (blocked presses never burn one). SOLVING the
//      round grants the earned in-level hint (game.hintEarned → markers on the board, even
//      on a calm d>3 level); CLOSING it unsolved grants nothing. Closing always uncovers
//      the interrupted level UNCHANGED (no regeneration, no progress change), explicit
//      level loads discard the round, and the open-overlay guard holds.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { SRC_PATH, extractEngine } from './helpers.mjs';
import { bootPage, fakeStorage } from './lib/fake-dom.mjs';

const html = fs.readFileSync(SRC_PATH, 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const { CATALOG, genHelp, HELP_ROUNDS, HELP_FIXED, difficultyParams,
        eligibleConcepts, quizDistractors, QUIZ_DISTRACTOR_MAX,
        genLevel, WordGrid, initialState, applyStep, solvableFrom, escapeRoute, detSeed, DIRS8 } = extractEngine();
const LOCALES = ['da-DK', 'en-US', 'de-DE'];

// T-045: find a CAMPAIGN level (seed = detSeed(d), da-DK = the fake-DOM default LANG) with a
// forward-reachable, ESCAPABLE dead-end, returning { d, moves } — the forward move deltas that
// drive the bunny into it. Deterministic DFS over applyStep (the same forward rule move() uses).
function findEscapableDeadEndCampaign() {
  const keyOf = (s) => s.r + ',' + s.c + '|' + s.wordIndex + '|' + s.matched + '|' + s.visited.slice().sort().join(';');
  for (let d = 2; d <= 24; d++) {
    const level = genLevel(d, detSeed(d), 'da-DK');
    const grid = new WordGrid(level);
    const start = initialState(grid);
    const seen = new Set();
    const stack = [[start]];
    let budget = 40000;
    while (stack.length && budget-- > 0) {
      const hist = stack.pop();
      const st = hist[hist.length - 1];
      if (st.won) continue;
      const k = keyOf(st);
      if (seen.has(k)) continue;
      seen.add(k);
      if (hist.length >= 2 && !solvableFrom(grid, st)) {
        const esc = escapeRoute(grid, hist);
        if (esc && esc.cells.length) {
          const moves = hist.slice(1).map((s, i) => [s.r - hist[i].r, s.c - hist[i].c]);
          return { d, moves };
        }
        continue; // a rare trap — keep searching
      }
      for (const dir of DIRS8) {
        const res = applyStep(grid, st, dir[0], dir[1]);
        if (!res || res.state.won) continue;
        stack.push(hist.concat([res.state]));
      }
    }
  }
  return null;
}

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
        // T-053: distractors scale with d, bounded by quizDistractors(d) and the cap, and
        // by the distinct decoy letters the eligible pool supplies (so help rounds get the
        // same "sværere og sværere" growth as the standalone/random quizzes).
        assert.ok(tiles.length <= quizDistractors(d), 'at most quizDistractors(d) distractors');
        assert.ok(tiles.length <= QUIZ_DISTRACTOR_MAX, 'distractors stay within the cap');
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

test('genHelp nonce (T-037): each press deals a FRESH word; nonce-0 back-compat; bounded by d', () => {
  for (const locale of LOCALES) {
    for (const d of [1, 4, 9, 20]) {
      const n0 = genHelp(d, locale, 0);
      // omitted nonce === nonce 0 (the gentlest words first + the T-016 mask streams —
      // every nonce-0 back-compat pin stays valid)
      assert.deepStrictEqual(genHelp(d, locale), n0, 'omitted nonce defaults to 0');
      // pure per (d, nonce, locale)
      assert.deepStrictEqual(genHelp(d, locale, 1), genHelp(d, locale, 1),
        'deterministic for a fixed nonce');
      // T-037: consecutive presses deal DIFFERENT words — assert both the full concept-id
      // SEQUENCE and the dealt word (picks[0], what the UI shows) change. Rotation of a
      // distinct-element list guarantees this deterministically (it can never flake).
      for (let n = 0; n < 4; n++) {
        const seqA = genHelp(d, locale, n).map(r => r.concept);
        const seqB = genHelp(d, locale, n + 1).map(r => r.concept);
        assert.notDeepStrictEqual(seqB, seqA,
          `d=${d} ${locale}: nonce ${n + 1} word sequence differs from nonce ${n}`);
        assert.notStrictEqual(seqB[0], seqA[0],
          `d=${d} ${locale}: the dealt word (picks[0]) changes between presses ${n}->${n + 1}`);
      }
      // words stay bounded by the level's difficulty window (age-appropriate), and every
      // nonce-dealt round still obeys the [DECISION-G] mask scaling
      const params = difficultyParams(d);
      params.d = d;
      const eligibleIds = new Set(eligibleConcepts(params, locale).map(c => c.id));
      for (const round of genHelp(d, locale, 3)) {
        const concept = CATALOG.find(c => c.id === round.concept);
        assert.ok(concept.difficulty <= d, 'help word has unlocked at this difficulty');
        // d=1 draws from the fixed easy set, which may sit outside the d=1 length window
        if (d !== 1) {
          assert.ok(eligibleIds.has(round.concept),
            'help word is drawn from the eligible difficulty window');
        }
        const letters = [...round.word];
        assert.strictEqual(round.masked.length,
          Math.min(letters.length - 1, 1 + Math.floor((d - 1) / 3)),
          'mask count follows the d scaling for any nonce');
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

/* ===== help-round UI: the lightbulb is a hangman GATE to the board hint (T-036, fake DOM) ===== */

// On-screen signature of the CURRENT freshly-opened help round: which slots are masked
// (no .given class) + the tap-tile letters in DOM order — exactly what the child sees.
function roundDomSignature(root) {
  const slots = root.querySelector('[data-quiz-strip]').querySelectorAll('.slot');
  const masked = slots.map((s, i) => i).filter(i => !slots[i].classList.contains('given'));
  const tiles = root.querySelector('[data-quiz-letters]').children.map(b => b.textContent);
  return masked.join(',') + '|' + tiles.join('');
}

test('lightbulb: ONE hangman round over the UNTOUCHED interrupted level (T-036)', () => {
  const { window, root, helpBtn } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  const levelBefore = JSON.stringify(BWQ.level());
  // walk one step first — the board must keep this progress while the round is open
  const route0 = BWQ.solved().route;
  BWQ.move(route0[1].r - route0[0].r, route0[1].c - route0[0].c);
  const movesBefore = BWQ.state().moves;
  helpBtn.fire('click');
  const quizEl = root.querySelector('[data-quiz]');
  assert.strictEqual(quizEl.hidden, false, 'the quiz overlay opens');
  assert.strictEqual(BWQ.quiz().help, true, 'it is flagged a help round (gates the hint)');
  // the round is genHelp(d, locale, 0)[0] — the session's first press uses nonce 0
  assert.deepStrictEqual(BWQ.quiz().data, BWQ.genHelp(1, 'da-DK', 0)[0],
    'the round is genHelp(d, locale, 0)[0] — deterministic, no runtime seed');
  // the title is the plain help label, NOT a "1 of 5" series counter any more
  assert.strictEqual(root.querySelector('[data-quiz-title]').textContent, 'Hjælp',
    'the help round title is the plain label, not a series counter');
  // closing returns to the same level with its progress kept (help never reloads it)
  root.querySelector('[data-quiz-back]').fire('click');
  assert.strictEqual(quizEl.hidden, true, 'closing the round uncovers the level');
  // T-051: a HELP round's Back returns to the interrupted board, NOT the hub (only the
  // standalone hub quiz routes Back to the menu) — guard against mis-routing the help case.
  assert.strictEqual(root.querySelector('[data-hub]').hidden, true, 'help-round Back stays on the board, not the hub');
  assert.strictEqual(BWQ.quiz().data, null, 'no round state lingers');
  assert.strictEqual(JSON.stringify(BWQ.level()), levelBefore, 'the interrupted level is back');
  assert.strictEqual(BWQ.state().moves, movesBefore,
    'the board kept its progress — help never reloads the level');
  assert.strictEqual(root.querySelector('[data-level]').textContent, 'BANE 1',
    'play never left normal play');
});

test('T-036: the lightbulb is a GATE — solving grants the board hint, closing unsolved grants nothing', () => {
  const { window, root, board, helpBtn } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  const markers = () => board.querySelectorAll('.marker');
  const adjacent = (cell, s) => {
    const dr = Number(cell.dataset.r) - s.r, dc = Number(cell.dataset.c) - s.c;
    return (dr !== 0 || dc !== 0) && Math.abs(dr) <= 1 && Math.abs(dc) <= 1;
  };

  // ---- closing WITHOUT solving grants nothing: the calm d>3 board stays calm ----
  BWQ.loadLevel(4);                                       // a later level (T-035: calm at start)
  assert.strictEqual(markers().length, 0, 'd=4 starts calm — no markers before the gate');
  assert.strictEqual(BWQ.hintEarned(), false, 'no hint earned at level start');
  helpBtn.fire('click');
  assert.strictEqual(root.querySelector('[data-quiz]').hidden, false, 'the round opens');
  assert.strictEqual(markers().length, 0, 'opening (unsolved) grants nothing yet');
  root.querySelector('[data-quiz-back]').fire('click');  // close WITHOUT solving
  assert.strictEqual(BWQ.hintEarned(), false, 'closing unsolved earns no hint');
  assert.strictEqual(markers().length, 0, 'the board is still calm after an unsolved round');

  // ---- solving the round GRANTS the next steppable cell(s) ----
  BWQ.loadLevel(4);                                       // fresh later level — re-calm
  assert.strictEqual(markers().length, 0, 'calm again on the fresh d=4 level');
  helpBtn.fire('click');
  assert.strictEqual(markers().length, 0, 'still calm while the round is unsolved');
  solveQuizRound(root, window);                          // solve -> the gate opens
  assert.strictEqual(BWQ.hintEarned(), true, 'solving the round earns the hint');
  assert.strictEqual(root.querySelector('[data-quiz-next]').textContent, 'Vis tip',
    'a solved help round offers "show hint" (da-DK ui.showHint)');
  const mk = markers();
  assert.ok(mk.length >= 1 && mk.length <= 3, `the hint marks 1..3 cells (got ${mk.length})`);
  assert.ok(adjacent(mk[0], BWQ.state()),
    'the first hint cell is a genuine next step (an 8-dir neighbour of the bunny)');
  // T-055: a forward earned hint also shows the trilingual backtrack-allowed reminder.
  const backtrack = root.querySelector('[data-backtrack]');
  assert.strictEqual(backtrack.hidden, false,
    'T-055: the forward hint shows the backtrack-allowed reminder');
  assert.ok(/tilbage/.test(backtrack.textContent),
    `da-DK backtrack reminder (got "${backtrack.textContent}")`);
  // "show hint" returns to the board; the markers stay, the level is untouched
  root.querySelector('[data-quiz-next]').fire('click');
  assert.strictEqual(root.querySelector('[data-quiz]').hidden, true, 'back to the board');
  assert.strictEqual(BWQ.state().moves, 0, 'the round never touched the level');
  assert.ok(markers().length >= 1, 'the earned hint is on the board after closing');
  // following the hint is a LEGAL step (genuinely steppable, as advertised)...
  const first = markers()[0], s = BWQ.state();
  BWQ.move(Number(first.dataset.r) - s.r, Number(first.dataset.c) - s.c);
  assert.ok(BWQ.state().matched > 0 || BWQ.state().wordIndex > 0 || BWQ.state().won,
    'stepping onto the hint cell advances the word — the marker was steppable');
  // ...and that move CONSUMES the grant — the calm board returns until it is re-earned
  assert.strictEqual(BWQ.hintEarned(), false, 'the move consumes the earned hint');
  assert.strictEqual(markers().length, 0, 'the board is calm again after the step');
  assert.strictEqual(root.querySelector('[data-backtrack]').hidden, true,
    'T-055: consuming the hint clears the backtrack reminder');
});

test('T-036: an earned hint works MID-word too (from the live state, not only word start)', () => {
  const { window, root, board, helpBtn } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  const markers = () => board.querySelectorAll('.marker');
  BWQ.loadLevel(4); // calm later level
  // take one real step into the first word (matched > 0) — the board is calm (T-043: no auto-hint)
  const route = BWQ.solved().route;
  BWQ.move(route[1].r - route[0].r, route[1].c - route[0].c);
  assert.ok(BWQ.state().matched > 0, 'the word is begun (mid-word)');
  assert.strictEqual(markers().length, 0, 'no marker mid-word before the gate (calm)');
  // now earn a hint mid-word — it must reveal the next steppable cell(s) from HERE
  helpBtn.fire('click');
  solveQuizRound(root, window);
  assert.strictEqual(BWQ.hintEarned(), true, 'the mid-word round earns a hint');
  const mk = markers();
  assert.ok(mk.length >= 1, 'the earned hint reveals the next cell(s) even mid-word');
  const dr = Number(mk[0].dataset.r) - BWQ.state().r, dc = Number(mk[0].dataset.c) - BWQ.state().c;
  assert.ok((dr !== 0 || dc !== 0) && Math.abs(dr) <= 1 && Math.abs(dc) <= 1,
    'the mid-word hint cell is a genuine next step from the current position');
});

test('T-044: each earned-hint cell carries a directional arrow matching the oracle route', () => {
  const { window, root, board, helpBtn } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  const GLYPHS = { '-1,-1': '↖', '-1,0': '↑', '-1,1': '↗', '0,-1': '←',
                   '0,1': '→', '1,-1': '↙', '1,0': '↓', '1,1': '↘' };

  // Earn a hint on a calm d>3 level, then inspect the markers' arrow overlays.
  BWQ.loadLevel(4);
  helpBtn.fire('click');
  solveQuizRound(root, window);
  assert.strictEqual(BWQ.hintEarned(), true, 'the gate is solved → the hint is earned');

  const cells = board.querySelectorAll('.marker').map((el) => ({
    r: Number(el.dataset.r), c: Number(el.dataset.c), arrow: el.querySelector('.hint-arrow')
  }));
  assert.ok(cells.length >= 1, 'at least one hint cell is highlighted');

  // (a) EVERY highlighted cell carries exactly one valid directional arrow.
  for (const cell of cells) {
    assert.ok(cell.arrow, 'each highlighted hint cell carries a .hint-arrow indicator (T-044)');
    const dir = cell.arrow.dataset.dir;
    assert.ok(GLYPHS[dir], `the arrow records a unit 8-dir step (got "${dir}")`);
    assert.strictEqual(cell.arrow.textContent, GLYPHS[dir],
      'the rendered glyph matches the recorded direction');
  }

  // (b) The arrows form ONE connected chain that starts adjacent to the bunny and steps
  // cell-to-cell, i.e. they trace the oracle route order. Reconstruct it by following each
  // arrow: the head is the only marker no other marker's arrow points to.
  const key = (r, c) => r + ',' + c;
  const byKey = new Map(cells.map((c) => [key(c.r, c.c), c]));
  const pointedTo = new Set();
  for (const c of cells) {
    const [dr, dc] = c.arrow.dataset.dir.split(',').map(Number);
    pointedTo.add(key(c.r + dr, c.c + dc));
  }
  const heads = cells.filter((c) => !pointedTo.has(key(c.r, c.c)));
  assert.strictEqual(heads.length, 1, 'the arrows form a single chain (one route head)');
  const s = BWQ.state();
  const adj = (a, b) => (a.r !== b.r || a.c !== b.c) &&
    Math.abs(a.r - b.r) <= 1 && Math.abs(a.c - b.c) <= 1;
  assert.ok(adj(heads[0], s), 'the chain head is a genuine next step from the bunny');

  // Walk the chain via the arrows: it must visit every marker exactly once, in order.
  const visited = [];
  let cur = heads[0];
  for (let guard = 0; cur && guard <= cells.length; guard++) {
    visited.push(key(cur.r, cur.c));
    const [dr, dc] = cur.arrow.dataset.dir.split(',').map(Number);
    cur = byKey.get(key(cur.r + dr, cur.c + dc)); // next marker, or undefined at the tail
  }
  assert.strictEqual(visited.length, cells.length,
    'following the arrows visits every hint cell exactly once (one ordered route)');
  assert.strictEqual(new Set(visited).size, cells.length, 'no marker repeats in the chain');
});

test('T-045: an earned hint in a dead-end shows the dead-end message + escape arrows (incl. the first correct cell)', () => {
  const found = findEscapableDeadEndCampaign();
  assert.ok(found, 'a campaign level with a forward-reachable, escapable dead-end exists');
  const { window, root, board, helpBtn } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;

  BWQ.loadLevel(found.d);
  for (const [dr, dc] of found.moves) BWQ.move(dr, dc);

  // Independently compute the EXPECTED escape from the engine + the live runtime history.
  const grid = new WordGrid(genLevel(found.d, detSeed(found.d), 'da-DK'));
  const expected = escapeRoute(grid, BWQ.history());
  assert.ok(expected && expected.cells.length >= 2,
    'the engine sees a dead-end with a backtrack + forward-cell escape');

  // Before solving the gate: calm board, no dead-end banner (T-043 — never auto-shown).
  assert.strictEqual(board.querySelectorAll('.marker').length, 0, 'calm before the gate');
  assert.strictEqual(root.querySelector('[data-deadend]').hidden, true, 'no dead-end banner yet');

  helpBtn.fire('click');
  solveQuizRound(root, window);
  assert.strictEqual(BWQ.hintEarned(), true, 'the gate is solved → the hint is earned');

  // (a) the trilingual dead-end banner is shown (da-DK default here).
  const banner = root.querySelector('[data-deadend]');
  assert.strictEqual(banner.hidden, false, 'the dead-end banner is shown');
  assert.ok(/Blindgyde/.test(banner.textContent), `da-DK dead-end message (got "${banner.textContent}")`);
  // T-055: the dead-end help also surfaces the trilingual backtrack-allowed reminder.
  const backtrack = root.querySelector('[data-backtrack]');
  assert.strictEqual(backtrack.hidden, false, 'T-055: the dead-end help shows the backtrack reminder');
  assert.ok(/tilbage/.test(backtrack.textContent), `da-DK backtrack reminder (got "${backtrack.textContent}")`);

  // (b) the escape arrows render: exactly the engine's escape cells, each with a directional arrow.
  const markerKeys = board.querySelectorAll('.marker').map((el) => el.dataset.r + ',' + el.dataset.c);
  const expectedKeys = expected.cells.map((c) => c.r + ',' + c.c);
  assert.deepStrictEqual(markerKeys.slice().sort(), expectedKeys.slice().sort(),
    'the highlighted cells are exactly the escape route (backtrack + first correct cell)');
  for (const el of board.querySelectorAll('.marker')) {
    assert.ok(el.querySelector('.hint-arrow'), 'each escape cell carries a directional arrow');
  }
  // the FIRST cell of the correct way forward is included.
  const fwd = expected.cells[expected.backCount];
  assert.ok(fwd && markerKeys.includes(fwd.r + ',' + fwd.c),
    'the first correct cell forward is highlighted');

  // (c) RUNTIME AGREEMENT: close the round ("show hint" returns to the board, escape intact),
  // then walk the escape through the live move() — every step is accepted and the bunny ends
  // on a solvable forward route (the dead-end is genuinely escaped), with the banner cleared.
  root.querySelector('[data-quiz-next]').fire('click'); // "Vis tip" → back to the board
  assert.strictEqual(root.querySelector('[data-quiz]').hidden, true, 'back on the board');
  for (const c of expected.cells) {
    const s = BWQ.state();
    BWQ.move(c.r - s.r, c.c - s.c);
    assert.deepStrictEqual({ r: BWQ.state().r, c: BWQ.state().c }, { r: c.r, c: c.c },
      'the live move() lands on each escape cell (the way out is walkable)');
  }
  assert.strictEqual(root.querySelector('[data-deadend]').hidden, true,
    'the banner clears once the escape is walked');
  assert.strictEqual(root.querySelector('[data-backtrack]').hidden, true,
    'T-055: the backtrack reminder clears with the banner once the escape is walked');
  const end = BWQ.state();
  assert.ok(end.won || solvableFrom(grid, end),
    'after the escape the bunny is back on a solvable forward route');
});

test('T-043: tutorials (d<=3) are calm too — the hint is gated everywhere, never auto-shown', () => {
  const { window, board, root, helpBtn } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  const markers = () => board.querySelectorAll('.marker').length;
  // T-043 reverses the T-035/T-036 tutorial auto-hint: NO difficulty auto-shows a tip.
  // d=1: calm at start WITHOUT a lightbulb press (the teaching nudge is removed).
  BWQ.loadLevel(1);
  assert.strictEqual(BWQ.hintEarned(), false, 'no gate solved');
  assert.strictEqual(markers(), 0, 'd=1 tutorial is calm — no auto-hint without the gate');
  // d=3: also calm at start.
  BWQ.loadLevel(3);
  assert.strictEqual(markers(), 0, 'd=3 tutorial is calm — no auto-hint without the gate');
  // ...but the lightbulb gate still works on a tutorial level: solving it earns the hint.
  helpBtn.fire('click');
  solveQuizRound(root, window);
  assert.strictEqual(BWQ.hintEarned(), true, 'solving the gate earns the hint on a tutorial level');
  assert.ok(markers() >= 1, 'the earned hint renders on d=3');
});

test('T-036: solving a help round shows the reveal beat (tiles lit + word spelled out)', () => {
  const { window, root, helpBtn } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  helpBtn.fire('click');
  assert.deepStrictEqual(BWQ.quiz().data, BWQ.genHelp(1, 'da-DK', 0)[0], 'press 1 = nonce 0');
  solveQuizRound(root, window);
  const slots = root.querySelector('[data-quiz-strip]').querySelectorAll('.slot');
  assert.ok(slots.length > 0 && slots.every(s => s.classList.contains('reveal')),
    'on solve EVERY tile (given + filled) carries the reveal style');
  assert.ok(slots.every(s => s.textContent.length > 0), 'all tiles uncovered');
  const wordLine = root.querySelector('[data-quiz-word]');
  assert.strictEqual(wordLine.hidden, false, 'the word line shows on solve');
  assert.strictEqual(wordLine.textContent, 'Ordet er ' + BWQ.quiz().data.word,
    'the complete word is spelled out (da-DK ui.wordIs)');
});

test('T-036/T-025: each press deals the next nonce; the press counter persists across reloads', () => {
  const storage = fakeStorage();
  // session 1: two presses on the SAME level — nonce 0 then nonce 1 (back-compat + advance)
  {
    const { window, root, helpBtn } = bootPage(script, storage);
    const BWQ = window.BWQ;
    BWQ.loadLevel(9); // a deeper word window so the masking genuinely varies per press
    assert.strictEqual(BWQ.helpNonce(), 0, 'a cold session starts at nonce 0');
    helpBtn.fire('click');
    assert.deepStrictEqual(BWQ.quiz().data, BWQ.genHelp(9, 'da-DK', 0)[0], 'press 1 = nonce 0');
    const sig0 = roundDomSignature(root);
    root.querySelector('[data-quiz-back]').fire('click');
    helpBtn.fire('click');
    assert.deepStrictEqual(BWQ.quiz().data, BWQ.genHelp(9, 'da-DK', 1)[0], 'press 2 = nonce 1');
    // the on-screen masks/tap-tiles genuinely change between the two presses
    assert.notStrictEqual(roundDomSignature(root), sig0,
      'consecutive presses show different masks/tap-tiles (the play-test fix)');
    root.querySelector('[data-quiz-back]').fire('click');
  }
  assert.strictEqual(storage.getItem('bunnys-word-quest-help-nonce'), '2',
    'the advanced counter is persisted for the next session');
  // session 2: reboot over the SAME storage — a reopened game must NOT replay nonce 0
  {
    const { window, helpBtn } = bootPage(script, storage);
    const BWQ = window.BWQ;
    assert.strictEqual(BWQ.helpNonce(), 2, 'the reloaded session resumes the counter');
    BWQ.loadLevel(9);
    helpBtn.fire('click');
    assert.deepStrictEqual(BWQ.quiz().data, BWQ.genHelp(9, 'da-DK', 2)[0],
      'after reload the first press is nonce 2 — never replays nonce 0');
  }
});

test('an explicit level load mid-help discards the help round', () => {
  const { window, root, menuBtn, nextBtn, overlay } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  root.querySelector('[data-help]').fire('click');
  assert.ok(BWQ.quiz().help, 'help round running');
  // the child opens the menu and jumps into Preset instead of finishing help
  menuBtn.fire('click');
  root.querySelector('[data-mode-preset]').fire('click');
  root.querySelector('[data-preset-grid]').children[9].fire('click'); // d=10
  assert.strictEqual(BWQ.quiz().help, false, 'help was discarded by the explicit load');
  assert.strictEqual(BWQ.quiz().data, null, 'no round state lingers');
  assert.strictEqual(root.querySelector('[data-quiz]').hidden, true, 'overlay closed');
  assert.strictEqual(BWQ.level().d, 10, 'preset level loaded');
  // NEXT behaves preset-normal afterwards — no help continuation survives
  winLevel(BWQ);
  assert.strictEqual(overlay.hidden, false);
  nextBtn.fire('click');
  assert.strictEqual(BWQ.level().d, 11, 'preset NEXT advances normally');
});

test('a standalone quiz after a closed help round carries no help flag', () => {
  const { window, root, helpBtn, menuBtn } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  helpBtn.fire('click');
  root.querySelector('[data-quiz-back]').fire('click'); // close the help round
  menuBtn.fire('click');
  // T-050: the Hangman tile opens a band selector; a band tile then deals the round.
  root.querySelector('[data-mode-quiz]').fire('click');
  withRandom(0.5, () => root.querySelector('[data-hangman-band="easy"]').fire('click'));
  assert.strictEqual(BWQ.quiz().help, false, 'a hub quiz is not a help round');
  assert.strictEqual(root.querySelector('[data-quiz-title]').textContent, 'Hangman',
    'standalone quiz shows the plain Hangman title');
});

test('Help is a no-op while any overlay is open (hub / quiz / win / rules)', () => {
  const { window, root, menuBtn, helpBtn, rulesBtn, overlay } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  // hub open: pointer users can't reach the HUD button underneath, but keyboard
  // focus / programmatic activation could — the guard must hold for those too
  menuBtn.fire('click');
  helpBtn.fire('click');
  assert.strictEqual(BWQ.quiz().data, null, 'no help round behind the open hub');
  assert.strictEqual(root.querySelector('[data-hub]').hidden, false, 'the hub stays open');
  root.querySelector('[data-hub-back]').fire('click');
  // standalone quiz open (T-050: via the Hangman band selector)
  menuBtn.fire('click');
  root.querySelector('[data-mode-quiz]').fire('click');
  withRandom(0.5, () => root.querySelector('[data-hangman-band="easy"]').fire('click'));
  helpBtn.fire('click');
  assert.strictEqual(BWQ.quiz().help, false, 'no help round behind the open quiz');
  root.querySelector('[data-quiz-back]').fire('click');
  // T-051: standalone-quiz BACK returns to the hub — leave it for the play screen so the
  // rest of this guard sweep exercises the other overlays from a live board.
  root.querySelector('[data-hub-back]').fire('click');
  // rules overlay open
  rulesBtn.fire('click');
  helpBtn.fire('click');
  assert.strictEqual(BWQ.quiz().data, null, 'no help round behind the rules overlay');
  root.querySelector('[data-rules-close]').fire('click');
  // win overlay open
  winLevel(BWQ);
  assert.strictEqual(overlay.hidden, false);
  helpBtn.fire('click');
  assert.strictEqual(BWQ.quiz().data, null, 'no help round behind the win overlay');
  // once everything is closed, Help works again — and since every earlier press was
  // blocked by the guard, this FIRST real round still uses nonce 0 (blocked presses
  // never burn a nonce)
  root.querySelector('[data-retry]').fire('click');
  helpBtn.fire('click');
  assert.ok(BWQ.quiz().help, 'Help starts normally once the overlays are closed');
  assert.deepStrictEqual(BWQ.quiz().data, BWQ.genHelp(1, 'da-DK', 0)[0],
    'blocked presses never burn a nonce');
});

test('help from a Random-mode board leaves the SAME drawn level on screen', () => {
  const { window, root } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  withRandom(0.5, () => BWQ.playRandom());
  const drawn = JSON.stringify(BWQ.level());
  root.querySelector('[data-help]').fire('click');
  solveQuizRound(root, window);
  root.querySelector('[data-quiz-next]').fire('click'); // "show hint" -> back to the board
  assert.strictEqual(JSON.stringify(BWQ.level()), drawn, 'the drawn board is still there');
  assert.strictEqual(BWQ.progress().mode, 'random', 'mode untouched by the help round');
});
