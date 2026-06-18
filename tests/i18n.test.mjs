// T-006: trilingual dict-sync (spec/02 "i18n / dict-sync", spec/05 "Branding").
// INLINE_DICTS in src/index.src.html and the three dict-*.md files must stay
// structurally identical: same locales, same meta block (locale, nativeName, appName),
// same UI keys with the same values — and UI key parity must hold ACROSS locales so a
// string can never ship in fewer than all three languages (CLAUDE.md invariant).
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { SRC_PATH, DICT_FILES, extractDicts } from './helpers.mjs';

const { DEFAULT_LANG, INLINE_DICTS } = extractDicts();
const LOCALES = ['da-DK', 'en-US', 'de-DE'];

// spec/05 Branding table — the binding per-locale store/display names. The da-DK name
// is fixed by the user; en/de are the spec's defaults (changing them is a one-place
// edit in the Meta block + dict file, never a code change).
const APP_NAMES = {
  'da-DK': 'Bunnys Sprogeventyr',
  'en-US': "Bunny's Word Quest",
  'de-DE': 'Bunnys Wortabenteuer'
};

// T-039: per-locale PWA short_name drives manifest short_name (home-screen label).
const SHORT_NAMES = {
  'da-DK': 'Sprogeventyr',
  'en-US': 'Word Quest',
  'de-DE': 'Wortabenteuer'
};

// Parse a dict-*.md: "## Meta" and "## UI Strings" sections of | key | value | rows.
// A value may legitimately be empty; the header row and |---| separators are skipped.
function parseDict(txt) {
  const meta = {}, ui = {};
  let sec = '';
  for (const line of txt.split(/\r?\n/)) {
    if (line.startsWith('## ')) { sec = line.slice(3).trim(); continue; }
    const m = line.match(/^\|\s*(.+?)\s*\|\s*(.*?)\s*\|$/);
    if (!m) continue;
    const k = m[1].trim(), v = m[2].trim();
    if (k === 'key' || k.startsWith('---')) continue;
    if (sec === 'Meta') meta[k] = v;
    else if (sec === 'UI Strings') ui[k] = v;
  }
  return { meta, ui };
}

test('INLINE_DICTS covers exactly the three locales; DEFAULT_LANG is da-DK (spec/00)', () => {
  assert.deepStrictEqual(Object.keys(INLINE_DICTS).sort(), [...LOCALES].sort());
  assert.strictEqual(DEFAULT_LANG, 'da-DK');
});

test('meta block: locale, nativeName, appName, shortName and description per locale (spec/05 table; T-039)', () => {
  for (const loc of LOCALES) {
    const meta = INLINE_DICTS[loc].meta;
    assert.deepStrictEqual(
      Object.keys(meta).sort(),
      ['appName', 'description', 'locale', 'nativeName', 'shortName'], loc);
    assert.strictEqual(meta.locale, loc);
    assert.ok(meta.nativeName.length > 0, `${loc}: nativeName must be non-empty`);
    assert.strictEqual(meta.appName, APP_NAMES[loc], `${loc}: appName is the binding store name`);
    assert.strictEqual(meta.shortName, SHORT_NAMES[loc], `${loc}: shortName is the binding manifest short_name`);
    assert.ok(meta.description.length > 0, `${loc}: description must be non-empty (drives the manifest description)`);
  }
});

test('dict-sync: every dict-*.md matches INLINE_DICTS exactly (meta + ui, both directions)', () => {
  for (const loc of LOCALES) {
    const md = parseDict(fs.readFileSync(DICT_FILES[loc], 'utf8'));
    const d = INLINE_DICTS[loc];
    assert.deepStrictEqual(md.meta, d.meta, `${loc}: Meta tables must be identical`);
    assert.deepStrictEqual(md.ui, d.ui, `${loc}: UI Strings tables must be identical`);
  }
});

test('UI key parity across locales (no string ships in fewer than three languages)', () => {
  const keys = JSON.stringify(Object.keys(INLINE_DICTS['da-DK'].ui).sort());
  for (const loc of ['en-US', 'de-DE']) {
    assert.strictEqual(JSON.stringify(Object.keys(INLINE_DICTS[loc].ui).sort()), keys, loc);
  }
});

test('the static <title> and <h1> carry the default-locale appName (spec/05: appName drives the title)', () => {
  const html = fs.readFileSync(SRC_PATH, 'utf8');
  const want = INLINE_DICTS[DEFAULT_LANG].meta.appName;
  assert.match(html, new RegExp('<title>' + want + '</title>'));
  assert.ok(html.includes('>' + want + '</h1>'), '<h1> must show the default-locale appName');
});
