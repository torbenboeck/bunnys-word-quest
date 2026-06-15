// T-026: hidden level jump (spec/05 "Level jump via version triple-tap"). Driven through
// the REAL page script under the fake DOM. Pins the inspect-only contract: a jump can
// reach any d past the campaignReached lock, loads that level, but NEVER records campaign
// progress (no campaignReached/campaignCurrent/mode write) — winning or stepping NEXT
// through dev-jumped levels leaves the player's persisted progress untouched. The actual
// triple-tap gesture (3 clicks within 600ms) is real-timer-dependent and covered by e2e.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { SRC_PATH } from './helpers.mjs';
import { bootPage, fakeStorage } from './lib/fake-dom.mjs';

const html = fs.readFileSync(SRC_PATH, 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const PROGRESS_KEY = 'bunnys-word-quest-progress';
const readProgress = (storage) => JSON.parse(storage.getItem(PROGRESS_KEY));

function winLevel(BWQ) {
  const route = BWQ.solved().route;
  for (let i = 1; i < route.length; i++) {
    const s = BWQ.state();
    BWQ.move(route[i].r - s.r, route[i].c - s.c);
  }
  assert.strictEqual(BWQ.state().won, true, 'oracle route wins through the runtime');
}

test('openDevPanel reveals the panel and seeds the input with the live d', () => {
  const page = bootPage(script);
  const BWQ = page.window.BWQ;
  assert.strictEqual(page.devjump.hidden, true, 'panel starts hidden');
  BWQ.openDevPanel();
  assert.strictEqual(page.devjump.hidden, false, 'openDevPanel shows it');
  assert.strictEqual(page.root.querySelector('[data-devjump-input]').value, '1',
    'input is seeded with the current campaign d (=1 on a fresh boot)');
});

test('devJump loads any d past the lock WITHOUT recording progress', () => {
  const storage = fakeStorage();
  const page = bootPage(script, storage);
  const BWQ = page.window.BWQ;
  // Fresh campaign: only d=1 is unlocked.
  assert.strictEqual(readProgress(storage).campaignReached, 1);
  BWQ.openDevPanel();
  BWQ.devJump(8); // jump far past the lock
  assert.strictEqual(BWQ.level().d, 8, 'the inspected level is d=8');
  assert.strictEqual(BWQ.devJumped(), true, 'the live level is flagged as an inspection');
  assert.strictEqual(page.devjump.hidden, true, 'the panel closes on jump');
  assert.strictEqual(page.hub.hidden, true, 'the hub closes so the board is visible');
  const p = readProgress(storage);
  assert.strictEqual(p.campaignReached, 1, 'the jump never unlocks progress');
  assert.strictEqual(p.campaignCurrent, 1, 'and never moves the campaign position');
  assert.strictEqual(p.mode, 'campaign', 'mode is untouched');
});

test('winning a dev-jumped level records NOTHING (onWin is gated)', () => {
  const storage = fakeStorage();
  const page = bootPage(script, storage);
  const BWQ = page.window.BWQ;
  BWQ.devJump(5);
  winLevel(BWQ);
  const p = readProgress(storage);
  assert.strictEqual(p.campaignReached, 1, 'a dev-jumped win does not unlock d+1');
  assert.strictEqual(p.campaignCurrent, 1, 'and does not advance the campaign');
});

test('NEXT on a dev-jumped win steps to d+1, still inspect-only', () => {
  const storage = fakeStorage();
  const page = bootPage(script, storage);
  const BWQ = page.window.BWQ;
  BWQ.devJump(3);
  winLevel(BWQ);
  page.nextBtn.fire('click');
  assert.strictEqual(BWQ.level().d, 4, 'NEXT advances the inspected level');
  assert.strictEqual(BWQ.devJumped(), true, 'and stays an inspection');
  assert.strictEqual(readProgress(storage).campaignReached, 1, 'still no progress recorded');
});

test('Retry replays the same dev-jumped level and stays an inspection', () => {
  const storage = fakeStorage();
  const page = bootPage(script, storage);
  const BWQ = page.window.BWQ;
  BWQ.devJump(6);
  page.retryBtn.fire('click'); // startLevel(game.d, game.seed) — must preserve devJump
  assert.strictEqual(BWQ.level().d, 6, 'same level');
  assert.strictEqual(BWQ.devJumped(), true, 'retry does not clear the inspection flag');
  assert.strictEqual(readProgress(storage).campaignReached, 1, 'no progress on retry');
});

test('a real mode entry clears the inspection flag and resumes normal progress', () => {
  const storage = fakeStorage();
  const page = bootPage(script, storage);
  const BWQ = page.window.BWQ;
  BWQ.devJump(9);
  assert.strictEqual(BWQ.devJumped(), true);
  BWQ.playCampaign(1); // continue the real campaign
  assert.strictEqual(BWQ.devJumped(), false, 'play* exits the inspection');
  winLevel(BWQ);
  assert.strictEqual(readProgress(storage).campaignReached, 2,
    'a genuine campaign win now unlocks d+1 again');
});

test('switching language on a dev-jumped level stays an inspection', () => {
  const storage = fakeStorage();
  const page = bootPage(script, storage);
  const BWQ = page.window.BWQ;
  BWQ.devJump(7);
  BWQ.setLang('en-US'); // regenerates the SAME (d, seed) as the new locale via startLevel
  assert.strictEqual(BWQ.lang(), 'en-US', 'language switched');
  assert.strictEqual(BWQ.level().d, 7, 'still inspecting d=7 (now in en-US)');
  assert.strictEqual(BWQ.devJumped(), true, 'setLang preserves the inspection flag');
  assert.strictEqual(readProgress(storage).campaignReached, 1, 'no progress recorded');
});

test('the dev panel owns the keyboard while open (no board moves leak through)', () => {
  const page = bootPage(script);
  const BWQ = page.window.BWQ;
  BWQ.devJump(2);
  const before = BWQ.state();
  BWQ.openDevPanel();
  // The page registers its movement handler on window.keydown; fire it directly.
  const handler = page.window._l.keydown;
  assert.strictEqual(typeof handler, 'function', 'a keydown handler is bound');
  handler({ key: 'ArrowRight', preventDefault() {} });
  const after = BWQ.state();
  assert.strictEqual(after.r, before.r, 'row unchanged while the panel is open');
  assert.strictEqual(after.c, before.c, 'col unchanged while the panel is open');
});

test('dec/inc/close buttons clamp the level to >= 1 and Close hides the panel', () => {
  const page = bootPage(script);
  const BWQ = page.window.BWQ;
  BWQ.openDevPanel();
  const inp = page.root.querySelector('[data-devjump-input]');
  const dec = page.root.querySelector('[data-devjump-dec]');
  const inc = page.root.querySelector('[data-devjump-inc]');
  inp.value = '1';
  dec.fire('click'); dec.fire('click');
  assert.strictEqual(inp.value, '1', 'the stepper never goes below level 1');
  inc.fire('click'); inc.fire('click');
  assert.strictEqual(inp.value, '3', 'the stepper raises the level');
  page.root.querySelector('[data-devjump-close]').fire('click');
  assert.strictEqual(page.devjump.hidden, true, 'Close hides the panel without jumping');
  assert.strictEqual(BWQ.devJumped(), false, 'and never started an inspection');
});

test('Go reads the input and jumps to that level', () => {
  const page = bootPage(script);
  const BWQ = page.window.BWQ;
  BWQ.openDevPanel();
  const inp = page.root.querySelector('[data-devjump-input]');
  inp.value = '12';
  page.root.querySelector('[data-devjump-go]').fire('click');
  assert.strictEqual(BWQ.level().d, 12, 'Go jumps to the typed level');
  assert.strictEqual(BWQ.devJumped(), true, 'as an inspection');
});
