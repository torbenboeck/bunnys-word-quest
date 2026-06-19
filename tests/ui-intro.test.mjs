// T-024: level-start intro banner + first-encounter tutorial cards (spec/05 "Level-start
// intro & new-concept tutorials"). Pins:
//   1. window.BWQ_SKIP_INTRO suppresses BOTH the banner and the cards (so every existing
//      flow test stays on a bare board — bootPage sets it unless { intro: true });
//   2. the welcome card shows once on the first level, is trilingual, marks
//      bunnys-word-quest-seen-welcome, and closing it leaves the board playable;
//   3. one card per level start, in priority order welcome > wall > multiword > stars,
//      each gated by its own seen-<concept> flag (a card only fires when its mechanic is
//      actually present this level);
//   4. the recurring banner shows when no card fires, with the touch wording on a coarse
//      pointer;
//   5. the board keyboard is guarded while a card is open.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { SRC_PATH, extractDicts } from './helpers.mjs';
import { bootPage, fakeStorage } from './lib/fake-dom.mjs';

const html = fs.readFileSync(SRC_PATH, 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const { INLINE_DICTS } = extractDicts();
const ui = (loc) => INLINE_DICTS[loc].ui;
const seen = (storage, concept) => storage.getItem('bunnys-word-quest-seen-' + concept);

// Find the smallest difficulty whose deterministic preset level matches a predicate, using
// the page's own generator so the test follows the difficulty schedule rather than pinning
// magic d values.
function findLevelD(BWQ, pred) {
  for (let d = 1; d <= 36; d++) {
    const lvl = BWQ.genLevel(d, BWQ.detSeed(d), BWQ.lang());
    if (pred(lvl)) return d;
  }
  return null;
}
const hasWall = (lvl) => lvl.cells.some(row => row.includes('#'));

test('BWQ_SKIP_INTRO (the default test/e2e seam) suppresses both the banner and the cards', () => {
  const { root, tutorial } = bootPage(script, fakeStorage()); // intro not requested
  assert.strictEqual(tutorial.hidden, true, 'no tutorial card on a suppressed boot');
  assert.strictEqual(root.querySelector('[data-level-intro]').hidden, true, 'no banner either');
});

test('welcome card: shows once on the first level, localized, marks seen, board stays playable', () => {
  const storage = fakeStorage();
  const { root, tutorial, window } = bootPage(script, storage, { intro: true });
  const da = ui('da-DK');
  assert.strictEqual(tutorial.hidden, false, 'welcome card opens on the first level');
  assert.strictEqual(root.querySelector('[data-tutorial-title]').textContent, da['ui.tutWelcomeTitle']);
  assert.strictEqual(root.querySelector('[data-tutorial-text]').textContent, da['ui.tutWelcome']);
  assert.strictEqual(root.querySelector('[data-tutorial-ok]').textContent, da['ui.tutorialOk']);
  // illustration reuses the live active picture + the bunny-on-floor mini
  const art = root.querySelector('[data-tutorial-art]');
  assert.ok(art.querySelector('.picto'), 'welcome art shows the active picture');
  assert.ok(art.querySelector('canvas'), 'welcome art shows the bunny on the start cell');
  assert.strictEqual(seen(storage, 'welcome'), '1', 'marked seen on show (never nags again)');
  // closing returns to the untouched, playable board
  root.querySelector('[data-tutorial-ok]').fire('click');
  assert.strictEqual(tutorial.hidden, true, 'OK closes the card');
  const before = window.BWQ.state().moves;
  const r = window.BWQ.solved().route;
  window.BWQ.move(r[1].r - r[0].r, r[1].c - r[0].c);
  assert.strictEqual(window.BWQ.state().moves, before + 1, 'the board is playable after closing');
});

test('welcome card is trilingual (boots in the persisted locale)', () => {
  const storage = fakeStorage({ 'bunnys-word-quest-lang': 'de-DE' });
  const { root, tutorial } = bootPage(script, storage, { intro: true });
  assert.strictEqual(tutorial.hidden, false);
  assert.strictEqual(root.querySelector('[data-tutorial-title]').textContent,
    ui('de-DE')['ui.tutWelcomeTitle'], 'German welcome title');
  assert.strictEqual(root.querySelector('[data-tutorial-text]').textContent,
    ui('de-DE')['ui.tutWelcome'], 'German welcome body');
});

test('one card per level start, in priority order welcome > wall > multiword > stars', () => {
  // welcome already seen -> a plain (wall-free, single-word) level shows the STARS card.
  const storage = fakeStorage({ 'bunnys-word-quest-seen-welcome': '1' });
  const { root, window } = bootPage(script, storage, { intro: true });
  const BWQ = window.BWQ;
  const da = ui('da-DK');
  const plainD = findLevelD(BWQ, (l) => !hasWall(l) && l.words.length === 1);
  BWQ.playPreset(plainD);
  assert.strictEqual(root.querySelector('[data-tutorial-title]').textContent, da['ui.tutStarsTitle'],
    'with welcome seen and no new mechanic, the stars card fires');
  assert.strictEqual(seen(storage, 'stars'), '1');
  BWQ.closeTutorial();

  // a level WITH a wall fires the wall card ahead of stars/multiword.
  const wallD = findLevelD(BWQ, hasWall);
  assert.ok(wallD !== null, 'the schedule produces a level with walls');
  storage.removeItem('bunnys-word-quest-seen-stars'); // prove wall outranks the still-unseen stars
  BWQ.playPreset(wallD);
  assert.strictEqual(root.querySelector('[data-tutorial-title]').textContent, da['ui.tutWallTitle'],
    'wall outranks stars when a wall is present');
  assert.strictEqual(seen(storage, 'wall'), '1');
  BWQ.closeTutorial();

  // with wall seen too, a multi-word level fires the multiword card.
  const multiD = findLevelD(BWQ, (l) => l.words.length > 1);
  assert.ok(multiD !== null, 'the schedule produces a multi-word level');
  BWQ.playPreset(multiD);
  assert.strictEqual(root.querySelector('[data-tutorial-title]').textContent, da['ui.tutMultiTitle'],
    'multiword fires once wall is seen');
  assert.strictEqual(seen(storage, 'multiword'), '1');
  // the multiword art shows two pictures (the first two chained words)
  assert.strictEqual(root.querySelector('[data-tutorial-art]').querySelectorAll('.picto').length, 2);
});

test('recurring banner shows when no card fires; touch wording on a coarse pointer', () => {
  // all four concepts already seen -> no card, so the level-start banner appears.
  const storage = fakeStorage({
    'bunnys-word-quest-seen-welcome': '1', 'bunnys-word-quest-seen-stars': '1',
    'bunnys-word-quest-seen-wall': '1', 'bunnys-word-quest-seen-multiword': '1'
  });
  const { root, tutorial, window } = bootPage(script, storage, { intro: true });
  const banner = root.querySelector('[data-level-intro]');
  assert.strictEqual(tutorial.hidden, true, 'no card once everything is seen');
  // NB: the fake-dom runs setTimeout synchronously, so the banner's auto-hide timer fires
  // immediately and flips .hidden back (it stays up for the real 5s in a browser). The
  // logic we pin is the wording it was given when shown.
  assert.strictEqual(banner.textContent, ui('da-DK')['ui.levelIntro'], 'desktop wording by default');
  // a coarse pointer (finger) flips the wording to the swipe variant on the next present
  window.matchMedia = () => ({ matches: true });
  window.BWQ.playPreset(1);
  assert.strictEqual(banner.textContent, ui('da-DK')['ui.levelIntroTouch'],
    'touch devices get the swipe wording (spec/05)');
});

test('the board keyboard is guarded while a tutorial card is open', () => {
  const { root, window } = bootPage(script, fakeStorage(), { intro: true });
  const BWQ = window.BWQ;
  const before = BWQ.state().moves;
  const r = BWQ.solved().route;
  const dirKey = { '-1,0': 'ArrowUp', '1,0': 'ArrowDown', '0,-1': 'ArrowLeft', '0,1': 'ArrowRight',
                   '-1,-1': 'q', '-1,1': 'e', '1,-1': 'z', '1,1': 'c' }[
    (r[1].r - r[0].r) + ',' + (r[1].c - r[0].c)];
  window._l.keydown({ key: dirKey, preventDefault: () => {} });
  assert.strictEqual(BWQ.state().moves, before, 'no move while the card is open');
  root.querySelector('[data-tutorial-ok]').fire('click');
  window._l.keydown({ key: dirKey, preventDefault: () => {} });
  assert.strictEqual(BWQ.state().moves, before + 1, 'keys work again once the card is closed');
});

test('each card marks ONLY its own seen flag (no cross-contamination)', () => {
  const storage = fakeStorage();
  bootPage(script, storage, { intro: true }); // shows + marks welcome only
  assert.strictEqual(seen(storage, 'welcome'), '1');
  for (const c of ['wall', 'multiword', 'stars']) {
    assert.strictEqual(seen(storage, c), null, `${c} not marked by the welcome card`);
  }
});

// T-042: Welcome greets the player on their FIRST board only — it is gated to campaign
// level 1, not merely to an unseen flag. Without the gate it could surface on a later
// level (the play-test saw "Velkommen" on bane 11) whenever it had deferred under the
// cold-boot rules explainer on level 1.
test('Welcome is gated to campaign level 1 (T-042): a later campaign level never shows it', () => {
  const storage = fakeStorage();
  const { root, window } = bootPage(script, storage, { intro: true }); // boot greets at d=1
  const BWQ = window.BWQ;
  const wTitle = ui('da-DK')['ui.tutWelcomeTitle'];
  const tut = root.querySelector('[data-tutorial]');
  const title = () => root.querySelector('[data-tutorial-title]').textContent;
  // Clear the seen flag so the GATE (not the seen-flag) is what must block it on d>1.
  BWQ.closeTutorial();
  storage.removeItem('bunnys-word-quest-seen-welcome');
  for (const d of [2, 3, 4, 5, 6]) {
    BWQ.playCampaign(d);
    const shownWelcome = !tut.hidden && title() === wTitle;
    assert.strictEqual(shownWelcome, false, `welcome must not show on campaign level ${d}`);
    BWQ.closeTutorial();
  }
  // Positive control: re-entering level 1 with the flag cleared DOES greet again — proving
  // the block above is the level gate, not some other suppression.
  BWQ.playCampaign(1);
  assert.strictEqual(!tut.hidden && title() === wTitle, true,
    'campaign level 1 still greets when welcome is unseen');
});

// T-042: a Restart (T-038) replays a level the child already entered, so it must re-run
// NONE of the one-shot level-start cues. Even with every seen flag cleared (the state the
// old code would re-teach from), a restart opens no card and marks nothing seen.
test('restart shows no intro/tutorial (T-042): a replay never re-fires the one-shot cards', () => {
  const storage = fakeStorage();
  const { root, window } = bootPage(script, storage, { intro: true }); // greets at d=1
  const BWQ = window.BWQ;
  BWQ.closeTutorial();
  for (const c of ['welcome', 'wall', 'multiword', 'stars']) {
    storage.removeItem('bunnys-word-quest-seen-' + c);
  }
  const tut = root.querySelector('[data-tutorial]');
  BWQ.restartLevel(); // replays campaign level 1
  assert.strictEqual(tut.hidden, true, 'restart opens no first-encounter tutorial card');
  // The card never showed, so its seen flag was never (re)written by the restart.
  assert.strictEqual(seen(storage, 'welcome'), null, 'restart marks nothing seen');
});
