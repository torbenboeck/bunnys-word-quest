// T-016 (icon top bar + rules explainer) revised by T-020 (auto-show every boot +
// opt-out checkbox). Pins:
//   1. the three top-bar buttons are icon buttons with per-locale aria-label/title
//      (re-applied on language switch) and never get their svg wiped by localize();
//   2. the rules overlay: illustrated trilingual rows, auto-shown on EVERY boot
//      unless the "show rules at startup" checkbox is UNticked (T-028; ticked by
//      default, persisted as bunnys-word-quest-rules-optout on change, never on
//      dismissal), legacy tutorial-seen retired by migrateLocalStorage(),
//      re-openable any time, keyboard guarded while open, and never stacking on
//      another open overlay.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { SRC_PATH, extractDicts } from './helpers.mjs';
import { bootPage, fakeStorage } from './lib/fake-dom.mjs';

const html = fs.readFileSync(SRC_PATH, 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const { INLINE_DICTS } = extractDicts();
const OPTOUT_KEY = 'bunnys-word-quest-rules-optout';
const LEGACY_TUTORIAL_KEY = 'bunnys-word-quest-tutorial-seen';

test('top bar: icon buttons carry per-locale aria-label/title, re-localized on switch', () => {
  const { window, menuBtn, helpBtn, restartBtn, rulesBtn } = bootPage(script, fakeStorage());
  const labels = (loc) => ({
    menu: INLINE_DICTS[loc].ui['ui.menu'],
    help: INLINE_DICTS[loc].ui['ui.help'],
    restart: INLINE_DICTS[loc].ui['ui.restart'], // T-038
    rules: INLINE_DICTS[loc].ui['ui.rules']
  });
  let want = labels('da-DK');
  for (const [btn, key] of [[menuBtn, 'menu'], [helpBtn, 'help'], [restartBtn, 'restart'], [rulesBtn, 'rules']]) {
    assert.strictEqual(btn.getAttribute('aria-label'), want[key], `da aria-label: ${key}`);
    assert.strictEqual(btn.getAttribute('title'), want[key], `da title: ${key}`);
  }
  window.BWQ.setLang('de-DE');
  want = labels('de-DE');
  for (const [btn, key] of [[menuBtn, 'menu'], [helpBtn, 'help'], [restartBtn, 'restart'], [rulesBtn, 'rules']]) {
    assert.strictEqual(btn.getAttribute('aria-label'), want[key], `de aria-label: ${key}`);
  }
});

test('icon buttons in the SOURCE markup hold an svg that localize() must not wipe', () => {
  // The fake DOM mirrors structure, not inline svg — pin the real markup directly:
  // each icon button wraps an aria-hidden svg, and the UI never assigns textContent
  // to a [data-menu]/[data-help]/[data-rules] node (which would erase the icon).
  for (const name of ['data-menu', 'data-help', 'data-restart', 'data-rules']) {
    const btn = html.match(new RegExp('<button[^>]*' + name + '[^>]*>([\\s\\S]*?)</button>'));
    assert.ok(btn, `${name} button exists in the markup`);
    assert.match(btn[1], /<svg [^>]*aria-hidden="true"/, `${name} wraps an aria-hidden svg`);
    assert.match(btn[0], /class="[^"]*icon-btn/, `${name} is an .icon-btn`);
    assert.doesNotMatch(html, new RegExp("\\$\\('\\[" + name + "\\]'\\)\\.textContent"),
      `localize must never assign textContent to [${name}]`);
  }
});

test('every boot: the explainer auto-shows; dismissing writes NOTHING; next boot shows again', () => {
  const storage = fakeStorage();
  const { root, rules } = bootPage(script, storage, { firstRun: true });
  assert.strictEqual(rules.hidden, false, 'rules overlay open on a cold boot');
  assert.strictEqual(root.querySelector('[data-rules-title]').textContent, 'Sådan spiller du',
    'da-DK title');
  root.querySelector('[data-rules-close]').fire('click');
  assert.strictEqual(rules.hidden, true, 'dismissed');
  assert.strictEqual(storage.getItem(OPTOUT_KEY), null,
    'dismissal persists no opt-out (T-020: only the checkbox suppresses)');
  // "reload": boot a second page over the SAME storage — the overlay must show again
  const second = bootPage(script, storage, { firstRun: true });
  assert.strictEqual(second.rules.hidden, false, 'auto-shows again on the next start');
});

test('show-at-startup checkbox: localized label, persists on change, re-ticking re-enables', () => {
  const storage = fakeStorage();
  const { root, rules, window } = bootPage(script, storage, { firstRun: true });
  const box = root.querySelector('[data-rules-atstart]');
  const label = root.querySelector('[data-rules-atstart-label]');
  assert.strictEqual(label.textContent, INLINE_DICTS['da-DK'].ui['ui.rulesAtStart'],
    'da-DK checkbox label');
  // T-028 positive framing: ticked by default (rules show at startup), and ticked ⇔ NOT
  // opted out, so the persisted key stays absent until the child UNticks.
  assert.strictEqual(box.checked, true, 'ticked by default — rules show at startup');
  box.checked = false;
  box.fire('change');
  assert.strictEqual(storage.getItem(OPTOUT_KEY), '1',
    'unticking persists the opt-out IMMEDIATELY (no save-on-dismiss seam)');
  // overlay stays open after toggling — the choice applies from the next start
  assert.strictEqual(rules.hidden, false, 'toggling does not slam the overlay shut');
  box.checked = true;
  box.fire('change');
  assert.strictEqual(storage.getItem(OPTOUT_KEY), null, 're-ticking removes the key');
  // de-DE re-render localizes the label too
  root.querySelector('[data-rules-close]').fire('click');
  // T-052: a cold boot lands on the hub with the explainer over it; the Rules icon that
  // re-opens it lives on the play screen, so leave the hub (as the child would) first.
  window.BWQ.closeHub();
  window.BWQ.setLang('de-DE');
  window.BWQ.openRules();
  assert.strictEqual(label.textContent, INLINE_DICTS['de-DE'].ui['ui.rulesAtStart'],
    'de-DE checkbox label after switching');
});

test('opted out: no auto-show at boot; the book icon still reopens it, tick mirrored', () => {
  const storage = fakeStorage({ [OPTOUT_KEY]: '1' });
  const { window, root, rules, rulesBtn } = bootPage(script, storage, { firstRun: true });
  assert.strictEqual(rules.hidden, true, 'no auto-show once opted out');
  // T-052: boot lands on the hub; the Rules icon is a play-screen control, so leave the hub
  // (the child taps a mode tile) before re-opening the explainer from the icon.
  window.BWQ.closeHub();
  rulesBtn.fire('click');
  assert.strictEqual(rules.hidden, false, 're-openable any time from the icon (c)');
  assert.strictEqual(root.querySelector('[data-rules-atstart]').checked, false,
    'a re-opened overlay shows the persisted opt-out (UNticked = will not show at startup)');
  assert.strictEqual(root.querySelector('[data-rules-close]').textContent, 'SPIL',
    'the dismiss button reuses the localized PLAY label');
});

test('migration: legacy tutorial-seen is retired and no longer suppresses the auto-show', () => {
  const storage = fakeStorage({ [LEGACY_TUTORIAL_KEY]: '1' });
  const { rules } = bootPage(script, storage, { firstRun: true });
  assert.strictEqual(rules.hidden, false,
    'an existing player (old written-on-dismissal gate) sees the overlay again — intended');
  assert.strictEqual(storage.getItem(LEGACY_TUTORIAL_KEY), null,
    'migrateLocalStorage removed the retired key');
});

test('rules content: 5 illustrated rows, icons decorative, picture never the word', () => {
  const { root, rulesBtn, window } = bootPage(script, fakeStorage());
  rulesBtn.fire('click');
  const rows = root.querySelectorAll('.rules-row');
  assert.strictEqual(rows.length, 5,
    'picture→word, walk, start cell, walls, stars — five rows');
  const texts = rows.map(r => r.querySelector('.rules-text').textContent);
  const da = INLINE_DICTS['da-DK'].ui;
  assert.deepStrictEqual(texts, [da['ui.ruleSpell'], da['ui.ruleWalk'], da['ui.ruleStart'],
    da['ui.ruleWall'], da['ui.ruleStars']], 'rows carry the localized sentences in order');
  for (const r of rows) {
    assert.strictEqual(r.querySelector('.rules-icon').getAttribute('aria-hidden'), 'true',
      'icon column is decorative');
  }
  // the worked example: the hat sprite + its da-DK word as letter tiles
  const img = rows[0].querySelector('img');
  assert.strictEqual(img.getAttribute('src'), 'assets/concepts/hat.png', 'row 1 shows the hat sprite');
  const tiles = rows[1].querySelectorAll('.cell');
  assert.deepStrictEqual(tiles.map(c => c.textContent), ['H', 'A', 'T'],
    'row 2 spells the locale word for hat');
  assert.ok(rows[2].querySelector('canvas'), 'row 3 shows the bunny on the start cell');
  assert.ok(rows[3].querySelector('.cell').classList.contains('wall'), 'row 4 shows a wall');
  assert.strictEqual(rows[4].querySelector('.rules-stars').textContent, '⭐⭐⭐', 'row 5 stars');
  // language switch re-renders on the next open
  root.querySelector('[data-rules-close]').fire('click');
  window.BWQ.setLang('de-DE');
  rulesBtn.fire('click');
  assert.strictEqual(root.querySelector('[data-rules-title]').textContent, 'So spielst du',
    'de-DE title after switching');
  assert.deepStrictEqual(root.querySelectorAll('.rules-row')[1].querySelectorAll('.cell')
    .map(c => c.textContent), ['H', 'U', 'T'], 'the example word follows the locale (HUT)');
});

test('the board keyboard is guarded while the rules overlay is open', () => {
  const { window, rules, rulesBtn } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  rulesBtn.fire('click');
  assert.strictEqual(rules.hidden, false);
  const before = BWQ.state().moves;
  const route = BWQ.solved().route;
  const key = { '-1,0': 'ArrowUp', '1,0': 'ArrowDown', '0,-1': 'ArrowLeft', '0,1': 'ArrowRight',
                '-1,-1': 'q', '-1,1': 'e', '1,-1': 'z', '1,1': 'c' }[
    (route[1].r - route[0].r) + ',' + (route[1].c - route[0].c)];
  window._l.keydown({ key, preventDefault: () => {} });
  assert.strictEqual(BWQ.state().moves, before, 'no move while the rules overlay is open');
  rules.querySelector('[data-rules-close]').fire('click');
  window._l.keydown({ key, preventDefault: () => {} });
  assert.strictEqual(BWQ.state().moves, before + 1, 'keys work again once closed');
});

test('rules never stack on an open overlay (hub / quiz / win)', () => {
  const { window, root, rules, rulesBtn, menuBtn, overlay } = bootPage(script, fakeStorage());
  const BWQ = window.BWQ;
  menuBtn.fire('click');
  rulesBtn.fire('click');
  assert.strictEqual(rules.hidden, true, 'no rules behind the open hub');
  root.querySelector('[data-hub-back]').fire('click');
  // win overlay open
  const route = BWQ.solved().route;
  for (let i = 1; i < route.length; i++) {
    const s = BWQ.state();
    BWQ.move(route[i].r - s.r, route[i].c - s.c);
  }
  assert.strictEqual(overlay.hidden, false);
  rulesBtn.fire('click');
  assert.strictEqual(rules.hidden, true, 'no rules behind the win overlay');
});
