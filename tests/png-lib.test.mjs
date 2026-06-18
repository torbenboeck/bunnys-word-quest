// T-018: the avg-opaque-luminance metric behind the validate-assets darkness WARNING.
// Dark art (hat.png ~53/255) is invisible on the dark board theme without the UI's
// light picto backdrop; the validator flags such sprites but must NEVER fail on them
// (warn-not-fail is the contract — the backdrop makes dark art shippable).
import { test } from 'node:test';
import assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { REPO } from './helpers.mjs';
import { avgOpaqueLuminance, ALPHA_THRESHOLD, encodePng } from '../scripts/lib/png.mjs';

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

test('validate-assets WARNS (never FAILs, still exits 0) on a dark concept sprite', async () => {
  // The T-018 contract: a sprite too dark for the board theme earns a WARNING but never a
  // FAIL (the UI's light picto backdrop keeps it visible). This test used to pin hat.png at
  // ~53/255, but the Codex art track later regenerated hat brighter — so the integration
  // test now SYNTHESISES its own dark sprite under a throwaway catalog instead of depending
  // on whichever shipped sprite happens to be dark. The avg-luminance unit tests above cover
  // the metric; this covers the validator's warn-not-fail behaviour end to end.
  const tmp = join(REPO, '.tmp-png-lib-test');
  const conceptDir = join(tmp, 'assets', 'concepts');
  try {
    await mkdir(conceptDir, { recursive: true });
    // 64x64, every pixel opaque dark grey: avg luminance 20 (<< the 60 WARN threshold) and
    // a full-canvas opaque bbox (span 100% >> the 85% coverage gate) so the ONLY thing the
    // validator can flag is the darkness — not the T-017 "too small" failure.
    const n = 64;
    const data = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) {
      data[i * 4] = 20; data[i * 4 + 1] = 20; data[i * 4 + 2] = 20; data[i * 4 + 3] = 255;
    }
    await writeFile(join(conceptDir, 'darkfixture.png'), encodePng({ width: n, height: n, data }));
    // Relative, forward-slash path so validate-assets' orphan check reconstructs it exactly
    // (dirname + "/" + basename === image), and the path matches its assets/concepts/ scope regex.
    const image = '.tmp-png-lib-test/assets/concepts/darkfixture.png';
    await writeFile(join(tmp, 'catalog.json'),
      JSON.stringify({ concepts: [{ id: 'darkfixture', image }] }));

    const res = spawnSync(process.execPath,
      ['scripts/validate-assets.mjs', '--catalog', '.tmp-png-lib-test/catalog.json'],
      { cwd: REPO, encoding: 'utf8', timeout: 120000 });
    const out = res.stdout + res.stderr;
    assert.strictEqual(res.status, 0, `validator must pass despite dark-art warnings:\n${out}`);
    assert.match(out, /WARN\s+dark concept sprite: .*darkfixture\.png/,
      'a dark sprite must be flagged as a WARNING');
    assert.doesNotMatch(out, /FAIL\s+dark concept sprite/, 'darkness is never a FAIL');
    assert.doesNotMatch(out, /FAIL\s+concept sprite art too small/,
      'the full-canvas fixture must not trip the T-017 coverage gate');
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});
