// T-039: per-locale PWA manifest sync (spec/05 "Branding & store names").
// There is one manifest-<locale>.webmanifest per locale; each file's name/short_name/
// description must equal INLINE_DICTS[locale].meta.{appName,shortName,description}, and the
// rest of every manifest must be byte-for-byte identical (structurally guarded like dict-sync,
// so a locale or file can never drift). The old generic manifest.webmanifest is retired.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { REPO, SRC_PATH, extractDicts } from './helpers.mjs';

const { INLINE_DICTS } = extractDicts();
const LOCALES = ['da-DK', 'en-US', 'de-DE'];

const manifestPath = (loc) => path.join(REPO, `manifest-${loc}.webmanifest`);
const readManifest = (loc) => JSON.parse(fs.readFileSync(manifestPath(loc), 'utf8'));

test('one manifest-<locale>.webmanifest exists per locale; the generic file is retired', () => {
  for (const loc of LOCALES) {
    assert.ok(fs.existsSync(manifestPath(loc)), `missing manifest-${loc}.webmanifest`);
  }
  assert.ok(!fs.existsSync(path.join(REPO, 'manifest.webmanifest')),
    'the old generic manifest.webmanifest must be retired (T-039)');
});

test('manifest name/short_name/description === INLINE_DICTS[locale].meta per locale', () => {
  for (const loc of LOCALES) {
    const m = readManifest(loc);
    const meta = INLINE_DICTS[loc].meta;
    assert.strictEqual(m.name, meta.appName, `${loc}: manifest name must equal meta.appName`);
    assert.strictEqual(m.short_name, meta.shortName, `${loc}: manifest short_name must equal meta.shortName`);
    assert.strictEqual(m.description, meta.description, `${loc}: manifest description must equal meta.description`);
    assert.strictEqual(m.lang, loc, `${loc}: manifest lang must equal the locale`);
  }
});

test('Bunny-series manifest enrichment: dir, categories, icon purposes (math-quest parity)', () => {
  for (const loc of LOCALES) {
    const m = readManifest(loc);
    assert.strictEqual(m.dir, 'ltr', `${loc}: dir`);
    assert.deepStrictEqual(m.categories, ['games', 'education'], `${loc}: categories`);
    // Two non-maskable icons carry purpose:"any"; the maskable one carries "maskable".
    const byPurpose = m.icons.map((i) => i.purpose).sort();
    assert.deepStrictEqual(byPurpose, ['any', 'any', 'maskable'], `${loc}: icon purposes`);
    const maskable = m.icons.find((i) => i.purpose === 'maskable');
    assert.ok(/maskable/.test(maskable.src), `${loc}: the maskable icon must be the maskable asset`);
  }
});

test('manifests are identical except the per-locale fields (name/short_name/description/lang)', () => {
  const PER_LOCALE = new Set(['name', 'short_name', 'description', 'lang']);
  const strip = (m) => {
    const out = {};
    for (const k of Object.keys(m).sort()) if (!PER_LOCALE.has(k)) out[k] = m[k];
    return out;
  };
  const base = strip(readManifest('da-DK'));
  for (const loc of ['en-US', 'de-DE']) {
    assert.deepStrictEqual(strip(readManifest(loc)), base,
      `${loc}: everything but the per-locale fields must match da-DK (no drift)`);
  }
});

test('src links the da-DK manifest by default and exposes [data-manifest] for the locale swap', () => {
  const html = fs.readFileSync(SRC_PATH, 'utf8');
  assert.match(html, /<link rel="manifest" data-manifest href="manifest-da-DK\.webmanifest">/,
    'the manifest <link> must default to manifest-da-DK.webmanifest and carry data-manifest');
  assert.match(html, /\[data-manifest\][\s\S]*?manifest-' \+ LANG \+ '\.webmanifest/,
    'localize() must swap the manifest href to the current locale file');
});
