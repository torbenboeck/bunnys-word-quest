// T-016: icon top bar + rules explainer (spec/05). Pins:
//   1. the three top-bar buttons are icon buttons with per-locale aria-label/title
//      (re-applied on language switch) and never get their svg wiped by localize();
//   2. the rules overlay: illustrated trilingual rows, first-run gating via
//      bunnys-word-quest-tutorial-seen (set on dismissal), re-openable any time,
//      keyboard guarded while open, and never stacking on another open overlay.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { SRC_PATH, extractDicts } from './helpers.mjs';
import { bootPage, fakeStorage } from './lib/fake-dom.mjs';

const html = fs.readFileSync(SRC_PATH, 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const { INLINE_DICTS } = extractDicts();
const TUTORIAL_KEY = 'bunnys-word-quest-tutorial-seen';

test('top bar: icon buttons carry per-locale aria-label/title, re-localized on switch', () => {
  const { window, menuBtn, helpBtn, rulesBtn } = bootPage(script, fakeStorage());
  const labels = (loc) => ({
    menu: INLINE_DICTS[loc].ui['ui.menu'],
    help: INLINE_DICTS[loc].ui['ui.help'],
    rules: INLINE_DICTS[loc].ui['ui.rules']
  });
  let want = labels('da-DK');
  for (const [btn, key] of [[menuBtn, 'menu'], [helpBtn, 'help'], [rulesBtn, 'rules']]) {
    assert.strictEqual(btn.getAttribute('aria-label'), want[key], `da aria-label: ${key}`);
    assert.strictEqual(btn.getAttribute('title'), want[key], `da title: ${key}`);
  }
  window.BWQ.setLang('de-DE');
  want = labels('de-DE');
  for (const [btn, key] of [[menuBtn, 'menu'], [helpBtn, 'help'], [rulesBtn, 'rules']]) {
    assert.strictEqual(btn.getAttribute('aria-label'), want[key], `de aria-label: ${key}`);
  }
});

test('icon buttons in the SOURCE markup hold an svg that localize() must not wipe', () => {
  // The fake DOM mirrors structure, not inline svg — pin the real markup directly:
  // each icon button wraps an aria-hidden svg, and the UI never assigns textContent
  // to a [data-menu]/[data-help]/[data-rules] node (which would erase the icon).
  for (const name of ['data-menu', 'data-help', 'data-rules']) {
    const btn = html.match(new RegExp('<button[^>]*' + name + '[^>]*>([\\s\\S]*?)</button>'));
    assert.ok(btn, `${name} button exists in the markup`);
    assert.match(btn[1], /<svg [^>]*aria-hidden="true"/, `${name} wraps an aria-hidden svg`);
    assert.match(btn[0], /class="[^"]*icon-btn/, `${name} is an .icon-btn`);
    assert.doesNotMatch(html, new RegExp("\\$\\('\\[" + name + "\\]'\\)\\.textContent"),
      `localize must never assign textContent to [${name}]`);
  }
});

test('first run: the rules explainer opens at boot; dismissing it stores tutorial-seen', () => {
  const storage = fakeStorage();
  const { root, rules } = bootPage(script, storage, { firstRun: true });
  assert.strictEqual(rules.hidden, false, 'rules overlay open on a fresh first boot');
  assert.strictEqual(storage.getItem(TUTORIAL_KEY), null,
    'the gate key is written on DISMISSAL, not on show');
  assert.strictEqual(root.querySelector('[data-rules-title]').textContent, 'Sådan spiller du',
    'da-DK title');
  root.querySelector('[data-rules-close]').fire('click');
  assert.strictEqual(rules.hidden, true, 'dismissed');
  assert.strictEqual(storage.getItem(TUTORIAL_KEY), '1', 'tutorial-seen persisted');
});

test('second run: tutorial-seen suppresses the auto-show; the book icon reopens it', () => {
  const storage = fakeStorage({ [TUTORIAL_KEY]: '1' });
  const { root, rules, rulesBtn } = bootPage(script, storage, { firstRun: true });
  assert.strictEqual(rules.hidden, true, 'no auto-show once seen');
  rulesBtn.fire('click');
  assert.strictEqual(rules.hidden, false, 're-openable any time from the icon');
  assert.strictEqual(root.querySelector('[data-rules-close]').textContent, 'SPIL',
    'the dismiss button reuses the localized PLAY label');
});

test('rules content: 5 illustrated rows, icons decorative, picture never the word', () => {
  const { root, rules, rulesBtn, window } = bootPage(script, fakeStorage());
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
  assert.strictEqual(img.getAttribute('src'), 'art/concepts/hat.png', 'row 1 shows the hat sprite');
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
