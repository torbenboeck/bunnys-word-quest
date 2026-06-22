// T-008: mode hub (Campaign / Preset / Random), persistence + migration chain, and
// the language menu — played through the REAL page script under the fake DOM with a
// fake localStorage. Pins the spec/05 contracts: the bunnys-word-quest-progress shape,
// campaign unlock + position memory, the 1..36 preset picker, Random's d >= chosen
// minimum with a replayable randomRef, and the per-locale regeneration on lang switch.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { SRC_PATH } from './helpers.mjs';
import { bootPage, fakeStorage } from './lib/fake-dom.mjs';

const html = fs.readFileSync(SRC_PATH, 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

const PROGRESS_KEY = 'bunnys-word-quest-progress';
const LANG_KEY = 'bunnys-word-quest-lang';
const VERSION_KEY = 'bunnys-word-quest-version';

const readProgress = (storage) => JSON.parse(storage.getItem(PROGRESS_KEY));

function winLevel(BWQ) {
  const route = BWQ.solved().route;
  for (let i = 1; i < route.length; i++) {
    const s = BWQ.state();
    BWQ.move(route[i].r - s.r, route[i].c - s.c);
  }
  assert.strictEqual(BWQ.state().won, true, 'oracle route wins through the runtime');
}

// Deterministic stand-in for the one sanctioned Math.random (the Random-mode seed
// draw): node --test runs each file in its own process and these tests run serially,
// so swapping the global around a single click is safe.
function withRandom(value, fn) {
  const orig = Math.random;
  Math.random = () => value;
  try { return fn(); } finally { Math.random = orig; }
}

test('first boot: campaign d=1, spec/05 progress shape persisted, version stamped', () => {
  const storage = fakeStorage();
  const { window } = bootPage(script, storage);
  assert.strictEqual(window.BWQ.level().d, 1, 'boots into campaign d=1');
  const p = readProgress(storage);
  assert.deepStrictEqual(Object.keys(p).sort(),
    ['campaignCurrent', 'campaignReached', 'mode', 'presetCurrent', 'randomBand', 'hangmanBand', 'randomRef'].sort(),
    'persisted progress carries exactly the spec/05 fields');
  assert.strictEqual(p.mode, 'campaign');
  assert.strictEqual(p.campaignReached, 1);
  assert.ok(storage.getItem(VERSION_KEY) !== null, 'migrateLocalStorage stamps the version key');
});

test('T-027: the hub is its OWN full screen — MENU leaves the play screen, a mode returns to it', () => {
  const storage = fakeStorage();
  const { root, menuBtn, hub, playScreen } = bootPage(script, storage);
  // T-052: a cold boot lands on the hub; bootPage's default enterPlay resumes into campaign
  // play (the "Fortsæt" tile), so here the play screen is visible and the hub hidden.
  assert.strictEqual(playScreen.hidden, false, 'after resuming into play the play screen is visible');
  assert.strictEqual(hub.hidden, true, 'the hub is hidden once a mode is entered');
  // the hub markup is a dedicated screen, NOT a translucent .overlay over the board
  // (asserted on the real source — the fake DOM keys hub flow off [data-hub], not the class).
  assert.match(html, /class="hub-screen" data-hub/, 'the hub element is a .hub-screen');
  assert.doesNotMatch(html, /class="overlay" data-hub/, 'the hub is NOT a board .overlay');
  // MENU leaves the play screen for the hub.
  menuBtn.fire('click');
  assert.strictEqual(hub.hidden, false, 'MENU shows the hub');
  assert.strictEqual(playScreen.hidden, true, 'MENU hides (leaves) the play screen');
  // choosing a mode enters the play screen again.
  root.querySelector('[data-mode-campaign]').fire('click');
  assert.strictEqual(hub.hidden, true, 'picking a mode closes the hub');
  assert.strictEqual(playScreen.hidden, false, 'picking a mode returns to the play screen');
});

test('T-027: BACK from the hub main view restores the play screen', () => {
  const storage = fakeStorage();
  const { root, menuBtn, hub, playScreen } = bootPage(script, storage);
  menuBtn.fire('click');
  assert.strictEqual(playScreen.hidden, true, 'on the hub, the play screen is hidden');
  root.querySelector('[data-hub-back]').fire('click'); // main view -> close
  assert.strictEqual(hub.hidden, true, 'BACK from the tiles closes the hub');
  assert.strictEqual(playScreen.hidden, false, 'BACK restores the play screen');
});

test('campaign: win unlocks d+1, NEXT advances + persists, reboot resumes the position', () => {
  const storage = fakeStorage();
  const page = bootPage(script, storage);
  winLevel(page.window.BWQ);
  assert.strictEqual(readProgress(storage).campaignReached, 2, 'clearing d unlocks d+1 (spec/05)');
  page.nextBtn.fire('click');
  assert.strictEqual(page.window.BWQ.level().d, 2, 'NEXT advances to d+1');
  assert.strictEqual(readProgress(storage).campaignCurrent, 2, 'position is remembered');
  // A fresh boot on the same storage resumes campaign d=2 — the same deterministic level.
  const page2 = bootPage(script, storage);
  const BWQ2 = page2.window.BWQ;
  assert.strictEqual(BWQ2.level().d, 2, 'reboot resumes the campaign position');
  assert.deepStrictEqual(BWQ2.level(), BWQ2.genLevel(2, BWQ2.detSeed(2), 'da-DK'),
    'campaign level is the pure function of (d, locale)');
});

test('preset: MENU opens the hub, the 1..36 grid gives free access, reboot lands on the hub (T-052)', () => {
  const storage = fakeStorage();
  const { window, root, menuBtn, hub } = bootPage(script, storage);
  menuBtn.fire('click');
  assert.strictEqual(hub.hidden, false, 'MENU opens the mode hub');
  root.querySelector('[data-mode-preset]').fire('click');
  assert.strictEqual(root.querySelector('[data-hub-preset]').hidden, false, 'preset view shows');
  const tiles = root.querySelector('[data-preset-grid]').children;
  assert.strictEqual(tiles.length, 36, 'the preset picker is a 1..36 grid (spec/05)');
  assert.strictEqual(tiles[0].textContent, '1');
  assert.strictEqual(tiles[35].textContent, '36');
  tiles[4].fire('click'); // free access straight to d=5
  assert.strictEqual(hub.hidden, true, 'picking a level closes the hub');
  const BWQ = window.BWQ;
  assert.strictEqual(BWQ.level().d, 5);
  assert.deepStrictEqual(BWQ.level(), BWQ.genLevel(5, BWQ.detSeed(5), 'da-DK'),
    'preset d is the SAME deterministic level as campaign d (spec/05)');
  const p = readProgress(storage);
  assert.strictEqual(p.mode, 'preset');
  assert.strictEqual(p.presetCurrent, 5);
  // T-052: a fresh boot lands on the HUB, not the resumed preset level; the preset position
  // is still remembered, and re-tapping it in the picker returns to it (free access).
  const page2 = bootPage(script, storage, { enterPlay: false });
  assert.strictEqual(page2.hub.hidden, false, 'reboot lands on the hub (T-052), not a play board');
  assert.strictEqual(page2.playScreen.hidden, true, 'no play board behind the hub on a fresh boot');
  assert.strictEqual(readProgress(storage).presetCurrent, 5, 'the preset position is remembered across the reboot');
  page2.menuBtn.fire('click');
  page2.root.querySelector('[data-mode-preset]').fire('click');
  page2.root.querySelector('[data-preset-grid]').children[4].fire('click');
  assert.strictEqual(page2.window.BWQ.level().d, 5, 'the picker re-enters preset d=5 after the reboot');
});

test('random (T-048): a band tile starts a fresh in-band level; retry replays it, NEXT redraws in-band, reboot lands on the hub (T-052)', () => {
  const storage = fakeStorage();
  const { window, root, menuBtn, retryBtn, nextBtn } = bootPage(script, storage);
  menuBtn.fire('click');
  root.querySelector('[data-mode-random]').fire('click');
  // Three band tiles, gentlest-first, labelled from the dict (da-DK Let/Mellem/Svær).
  const tiles = root.querySelector('[data-random-bands]').children;
  assert.strictEqual(tiles.length, 3, 'three difficulty tiles');
  assert.deepStrictEqual(tiles.map(b => b.getAttribute('data-band')), ['easy', 'medium', 'hard']);
  assert.deepStrictEqual(tiles.map(b => b.textContent), ['LET', 'MELLEM', 'SVÆR'], 'da-DK band labels');
  // Tapping the Medium tile starts a fresh in-band level immediately (one tap = play).
  withRandom(0.5, () => tiles.find(b => b.getAttribute('data-band') === 'medium').fire('click'));
  const p = readProgress(storage);
  assert.strictEqual(p.randomBand, 'medium', 'the chosen band persists');
  const ref = p.randomRef;
  assert.ok(ref, 'randomRef persisted');
  assert.ok(ref.d >= 5 && ref.d <= 10, 'medium band draws d in [5,10] (spec/04 board+word scaling)');
  const BWQ = window.BWQ;
  assert.strictEqual(BWQ.level().d, ref.d);
  assert.deepStrictEqual(BWQ.level(), BWQ.genLevel(ref.d, ref.seed, 'da-DK'),
    'the drawn level is genLevel(d, seed, locale) — seed drawn outside the engine');
  // Retry stays on the SAME drawn board (randomRef is the in-level resume point)...
  const drawn = BWQ.level();
  retryBtn.fire('click');
  assert.deepStrictEqual(BWQ.level(), drawn, 'retry replays the drawn level');
  assert.strictEqual(BWQ.state().moves, 0, 'retry resets the run');
  // ...and NEXT draws a fresh level, still inside the remembered band.
  withRandom(0.25, () => nextBtn.fire('click'));
  const ref2 = readProgress(storage).randomRef;
  assert.notStrictEqual(ref2.seed, ref.seed, 'NEXT draws a fresh seed');
  assert.ok(ref2.d >= 5 && ref2.d <= 10, 'the fresh draw stays in the medium band');
  // T-052: a fresh boot lands on the HUB (no auto-resume of the drawn level); the chosen
  // band is remembered, and the Random hub tile deals a fresh in-band level on demand.
  const page2 = bootPage(script, storage, { enterPlay: false });
  assert.strictEqual(page2.hub.hidden, false, 'reboot lands on the hub (T-052), not the drawn board');
  assert.strictEqual(readProgress(storage).randomBand, 'medium', 'the chosen band is remembered across the reboot');
});

test('random (T-048): each band yields a level in its own d-range', () => {
  const storage = fakeStorage();
  const { window, root, menuBtn } = bootPage(script, storage);
  const ranges = { easy: [1, 4], medium: [5, 10], hard: [11, 18] };
  for (const band of ['easy', 'medium', 'hard']) {
    menuBtn.fire('click');
    root.querySelector('[data-mode-random]').fire('click');
    // Sweep several seeds across the unit interval so the band's whole range is exercised.
    for (const r of [0.01, 0.37, 0.73, 0.99]) {
      withRandom(r, () => root.querySelector('[data-band="' + band + '"]').fire('click'));
      const d = window.BWQ.level().d;
      assert.ok(d >= ranges[band][0] && d <= ranges[band][1],
        `${band}: d=${d} within [${ranges[band][0]},${ranges[band][1]}]`);
    }
  }
});

test('language menu: switch regenerates the level per locale and persists across reboots', () => {
  const storage = fakeStorage();
  const { window, document, root, menuBtn } = bootPage(script, storage);
  menuBtn.fire('click');
  const langBtns = root.querySelector('[data-lang-row]').children;
  assert.strictEqual(langBtns.length, 3, 'one language button per locale');
  const de = langBtns.find(b => b.textContent === 'Deutsch');
  assert.ok(de, 'German button shows its nativeName');
  de.fire('click');
  assert.strictEqual(document.title, 'Bunnys Wortabenteuer', 'appName follows the locale (spec/05)');
  assert.strictEqual(storage.getItem(LANG_KEY), 'de-DE', 'language persists');
  const BWQ = window.BWQ;
  assert.strictEqual(BWQ.level().locale, 'de-DE');
  assert.deepStrictEqual(BWQ.level(), BWQ.genLevel(1, BWQ.detSeed(1), 'de-DE'),
    'same (d, seed) regenerates as the new locale\'s puzzle (spec/00)');
  const page2 = bootPage(script, storage);
  assert.strictEqual(page2.document.title, 'Bunnys Wortabenteuer', 'reboot keeps the language');
  assert.strictEqual(page2.window.BWQ.level().locale, 'de-DE');
});

test('corrupt storage falls back to defaults — boot never throws', () => {
  const storage = fakeStorage({
    [PROGRESS_KEY]: '{definitely not json',
    [LANG_KEY]: 'xx-XX'
  });
  const { window, root } = bootPage(script, storage);
  assert.strictEqual(root.querySelector('[data-status]').hidden, true, 'no boot error surfaced');
  assert.strictEqual(window.BWQ.level().d, 1, 'campaign d=1 default');
  assert.strictEqual(window.BWQ.level().locale, 'da-DK', 'default locale');
});

test('hostile progress values are clamped: campaignCurrent never exceeds campaignReached', () => {
  const storage = fakeStorage({
    [PROGRESS_KEY]: JSON.stringify({
      mode: 'campaign', campaignReached: 3, campaignCurrent: 99,
      presetCurrent: 999, randomBand: 'bogus', hangmanBand: 'bogus',
      randomRef: { d: 'NaN', seed: 'x', locale: 'xx' }
    })
  });
  const { window } = bootPage(script, storage);
  const p = window.BWQ.progress();
  assert.strictEqual(p.campaignCurrent, 3, 'current clamps to reached');
  assert.strictEqual(window.BWQ.level().d, 3, 'boots at the clamped position');
  assert.strictEqual(p.presetCurrent, 36, 'preset clamps into 1..36');
  assert.strictEqual(p.randomBand, 'easy', 'a foreign/old randomBand falls back to easy (T-048)');
  assert.strictEqual(p.hangmanBand, 'easy', 'a foreign/old hangmanBand falls back to easy (T-050)');
  assert.strictEqual(p.randomRef, null, 'an invalid randomRef is dropped');
});

test('hub navigation + input guards: back returns, keys ignored while open', () => {
  const storage = fakeStorage();
  const { window, root, menuBtn, hub } = bootPage(script, storage);
  menuBtn.fire('click');
  root.querySelector('[data-mode-random]').fire('click');
  assert.strictEqual(root.querySelector('[data-hub-random]').hidden, false, 'random view shows the band selector');
  // back: random view -> main view -> hub closed
  const back = root.querySelector('[data-hub-back]');
  back.fire('click');
  assert.strictEqual(root.querySelector('[data-hub-main]').hidden, false, 'back returns to the tiles');
  // keyboard is ignored while the hub is open (its buttons own the keys)
  const keydown = window._l.keydown;
  const fireAllDirs = () => {
    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'q', 'e', 'z', 'c']) {
      keydown({ key, preventDefault: () => {} });
    }
  };
  fireAllDirs();
  assert.strictEqual(window.BWQ.state().moves, 0, 'no movement while the hub is open');
  back.fire('click');
  assert.strictEqual(hub.hidden, true, 'back from the tiles closes the hub');
  // with the hub closed the same keys do move (the oracle route's first step is legal)
  fireAllDirs();
  assert.ok(window.BWQ.state().moves > 0, 'keys move the bunny once the hub is closed');
});

test('campaign is UNBOUNDED (spec/05 d = 1..∞): progress above the preset range resumes fine', () => {
  // Regression pin for a review misread: spec/05's upper bound is the infinity glyph
  // (U+221E), not a digit — there is no last campaign level, so campaignReached/Current
  // must persist and resume past any picker-range value (the 36 cap is Preset-only).
  const storage = fakeStorage({
    'bunnys-word-quest-progress': JSON.stringify({
      mode: 'campaign', campaignReached: 9, campaignCurrent: 9,
      presetCurrent: 1, randomBand: 'easy', randomRef: null
    })
  });
  const { window } = bootPage(script, storage);
  assert.strictEqual(window.BWQ.level().d, 9, 'campaign resumes above d=8 (no campaign cap)');
  assert.strictEqual(readProgress(storage).campaignCurrent, 9, 'position persists uncapped');
});

test('campaign tile continues at the remembered position', () => {
  const storage = fakeStorage();
  const page = bootPage(script, storage);
  winLevel(page.window.BWQ);
  page.nextBtn.fire('click'); // campaign position -> 2
  // jump elsewhere via preset, then the campaign tile must come back to d=2
  page.window.BWQ.playPreset(7);
  assert.strictEqual(page.window.BWQ.level().d, 7);
  page.menuBtn.fire('click');
  page.root.querySelector('[data-mode-campaign]').fire('click');
  assert.strictEqual(page.window.BWQ.level().d, 2, 'campaign continues where it left off');
  assert.strictEqual(readProgress(storage).mode, 'campaign');
});

test('T-038: the top-bar Restart button replays the current level from the start, mid-play, without leaving it', () => {
  const storage = fakeStorage();
  const { window, restartBtn, hub, playScreen, overlay } = bootPage(script, storage);
  const BWQ = window.BWQ;
  const before = BWQ.level();
  const start = before.start;
  // make some real moves along the oracle route — but stop short of a win
  const route = BWQ.solved().route;
  for (let i = 1; i < Math.min(route.length - 1, 3); i++) {
    const s = BWQ.state();
    BWQ.move(route[i].r - s.r, route[i].c - s.c);
  }
  assert.ok(BWQ.state().moves > 0, 'made moves before restarting');
  assert.strictEqual(BWQ.state().won, false, 'not won yet');
  const reachedBefore = readProgress(storage).campaignReached;

  restartBtn.fire('click');

  const s = BWQ.state();
  assert.strictEqual(s.moves, 0, 'restart resets the move counter');
  assert.strictEqual(s.won, false, 'restart is not a win');
  assert.strictEqual(s.r, start.r, 'bunny is back on the start row');
  assert.strictEqual(s.c, start.c, 'bunny is back on the start col');
  assert.strictEqual(s.wordIndex, 0, 'back to the first word');
  // stays on the play screen — never opens the hub or a win overlay
  assert.strictEqual(playScreen.hidden, false, 'restart stays on the play screen');
  assert.strictEqual(hub.hidden, true, 'restart does not open the hub');
  assert.strictEqual(overlay.hidden, true, 'restart shows no win overlay');
  // it is the SAME deterministic level (pure function of d/seed/locale), progress untouched
  assert.deepStrictEqual(BWQ.level(), BWQ.genLevel(before.d, BWQ.detSeed(before.d), 'da-DK'),
    'restart replays the same deterministic level');
  assert.strictEqual(readProgress(storage).campaignReached, reachedBefore,
    'restart never changes campaign progress');
});

test('T-038: restarting a dev-jumped level stays an inspection (no progress unlock), like Retry', () => {
  const storage = fakeStorage();
  const { window, restartBtn } = bootPage(script, storage);
  const BWQ = window.BWQ;
  BWQ.devJump(7); // inspect a level past the campaignReached lock (T-026 contract)
  assert.strictEqual(BWQ.devJumped(), true, 'on a dev-jumped (inspection) level');
  const s0 = BWQ.state();
  BWQ.move(BWQ.solved().route[1].r - s0.r, BWQ.solved().route[1].c - s0.c);
  restartBtn.fire('click');
  assert.strictEqual(BWQ.level().d, 7, 'restart replays the jumped level');
  assert.strictEqual(BWQ.state().moves, 0, 'restart resets the run');
  assert.strictEqual(BWQ.devJumped(), true, 'restart keeps the inspection flag (no real entry)');
  assert.strictEqual(readProgress(storage).campaignReached, 1,
    'an inspected level never unlocks campaign progress, even after restart');
});

// T-052 (spec/05, supersedes "boot goes straight into play"): a cold boot lands on the
// MENU/hub, NOT a resumed level. The play screen is hidden, no level is present, and the
// remembered position is reachable from the hub's Campaign ("Fortsæt") tile.
test('T-052: a cold boot lands on the hub (no auto-resumed level); Fortsæt resumes the position', () => {
  // A returning player who left off at campaign d=4.
  const storage = fakeStorage({
    [PROGRESS_KEY]: JSON.stringify({
      mode: 'campaign', campaignReached: 4, campaignCurrent: 4,
      presetCurrent: 1, randomBand: 'easy', hangmanBand: 'easy', randomRef: null
    })
  });
  // enterPlay:false exercises the RAW boot — no harness "tap Fortsæt" afterwards.
  const { window, root, hub, playScreen } = bootPage(script, storage, { enterPlay: false });
  assert.strictEqual(hub.hidden, false, 'cold boot ends on the hub');
  assert.strictEqual(playScreen.hidden, true, 'no play board behind the hub');
  assert.strictEqual(window.BWQ.level(), null, 'no level is presented at boot');
  assert.strictEqual(root.querySelector('[data-hub-main]').hidden, false, 'the hub shows its mode tiles');
  // The Campaign tile is the "Fortsæt" resume — it returns to the remembered position.
  assert.strictEqual(root.querySelector('[data-mode-campaign]').querySelector('.card-title').textContent,
    'KAMPAGNE · BANE 4', 'the Campaign tile shows the remembered position');
  root.querySelector('[data-mode-campaign]').fire('click');
  assert.strictEqual(hub.hidden, true, 'Fortsæt leaves the hub for the play screen');
  assert.strictEqual(playScreen.hidden, false, 'Fortsæt shows the play board');
  assert.strictEqual(window.BWQ.level().d, 4, 'Fortsæt resumes the persisted campaign position');
});

// T-052: the rules explainer (when not opted out) opens OVER the hub on a cold boot, so
// closing it reveals the hub — never a play board.
test('T-052: the rules explainer opens over the hub on a cold boot; closing it reveals the hub', () => {
  const storage = fakeStorage(); // not opted out -> rules auto-show
  const { window, hub, playScreen, rules } = bootPage(script, storage, { firstRun: true, enterPlay: false });
  assert.strictEqual(rules.hidden, false, 'the explainer auto-shows on a cold boot');
  assert.strictEqual(hub.hidden, false, 'the hub is the screen behind the explainer (not a board)');
  assert.strictEqual(playScreen.hidden, true, 'no play board behind the explainer');
  window.BWQ.closeRules();
  assert.strictEqual(hub.hidden, false, 'closing the explainer reveals the hub');
  assert.strictEqual(playScreen.hidden, true, 'closing the explainer never drops the child onto a board');
  assert.strictEqual(window.BWQ.level(), null, 'still no level presented after the explainer closes');
});

test('T-015 polish shell: localized mode cards, overlay brand line, dev-empty version tag', () => {
  const storage = fakeStorage();
  const { window, root, menuBtn } = bootPage(script, storage);
  menuBtn.fire('click');
  // every mode tile is a card: decorative icon + localized title + localized description
  const cards = [
    ['[data-mode-campaign]', 'KAMPAGNE · BANE 1', 'Fortsæt dit eventyr'],
    ['[data-mode-preset]', 'VÆLG BANE', 'Vælg din egen bane'],
    ['[data-mode-random]', 'TILFÆLDIG', 'En overraskelse hver gang'],
    ['[data-mode-quiz]', 'Hangman', 'Gæt ordet på billedet'] // T-050: renamed Quiz → Hangman
  ];
  for (const [sel, title, desc] of cards) {
    const btn = root.querySelector(sel);
    assert.strictEqual(btn.querySelector('.card-title').textContent, title, sel + ' title');
    assert.strictEqual(btn.querySelector('.card-desc').textContent, desc, sel + ' description');
    assert.strictEqual(btn.querySelector('.card-icon').getAttribute('aria-hidden'), 'true',
      sel + ' icon is decorative');
  }
  // descriptions re-localize on a language switch (same change, all three locales)
  window.BWQ.setLang('de-DE');
  menuBtn.fire('click');
  assert.strictEqual(
    root.querySelector('[data-mode-quiz]').querySelector('.card-desc').textContent,
    'Errate das Bilderwort', 'mode card description follows the locale');
  // the version tag is stamped by build.mjs into the BUILT artifact only — empty here
  assert.strictEqual(root.querySelector('[data-version]').textContent, '', 'no version in dev');
  // the win overlay carries the per-locale brand line above the stars
  assert.strictEqual(root.querySelector('[data-overlay-brand]').textContent,
    'Bunnys Wortabenteuer', 'overlay brand line is the per-locale appName');
});
