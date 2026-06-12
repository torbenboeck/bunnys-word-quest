// T-018: the avg-opaque-luminance metric behind the validate-assets darkness WARNING.
// Dark art (hat.png ~53/255) is invisible on the dark board theme without the UI's
// light picto backdrop; the validator flags such sprites but must NEVER fail on them
// (warn-not-fail is the contract — the backdrop makes dark art shippable).
import { test } from 'node:test';
import assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import { REPO } from './helpers.mjs';
import { avgOpaqueLuminance, ALPHA_THRESHOLD } from '../scripts/lib/png.mjs';

// Synthetic RGBA image helper: pixels = [[r,g,b,a], ...], laid out 1 row.
const img = (pixels) => ({
  width: pixels.length,
  height: 1,
  data: Uint8Array.from(pixels.flat())
});

test('avgOpaqueLuminance averages Rec.709 luma over opaque pixels only', () => {
  // opaque black (0) + opaque white (255) -> 127.5; the transparent and the
  // below-threshold white pixels must not drag the average up.
  const lum = avgOpaqueLuminance(img([
    [0, 0, 0, 255],
    [255, 255, 255, 255],
    [255, 255, 255, 0],
    [255, 255, 255, ALPHA_THRESHOLD - 1]
  ]));
  // the three Rec.709 weights don't sum to exactly 1 in float64 — allow an epsilon
  assert.ok(Math.abs(lum - 127.5) < 1e-9, `got ${lum}`);
});

test('avgOpaqueLuminance uses Rec.709 channel weights', () => {
  // pure red: 0.2126 * 255 — a flat (r+g+b)/3 would say 85 and miss dark-but-saturated art
  const lum = avgOpaqueLuminance(img([[255, 0, 0, 255]]));
  assert.ok(Math.abs(lum - 0.2126 * 255) < 1e-9, `got ${lum}`);
});

test('avgOpaqueLuminance is null for fully transparent images', () => {
  assert.strictEqual(avgOpaqueLuminance(img([[255, 255, 255, 0]])), null);
});

test('validate-assets WARNS on dark concept sprites but still exits 0 (T-018 contract)', () => {
  const res = spawnSync(process.execPath, ['scripts/validate-assets.mjs'], {
    cwd: REPO, encoding: 'utf8', timeout: 120000
  });
  const out = res.stdout + res.stderr;
  assert.strictEqual(res.status, 0, `validator must pass despite dark-art warnings:\n${out}`);
  // hat.png is the motivating case (avg ~53/255). If the human regenerates a lighter
  // hat someday, drop this line — the warn-not-fail assertions above are the contract.
  assert.match(out, /WARN\s+dark concept sprite: art\/concepts\/hat\.png/,
    'the known-dark sprite is flagged as a WARNING');
  assert.doesNotMatch(out, /FAIL\s+dark concept sprite/, 'darkness is never a FAIL');
});
