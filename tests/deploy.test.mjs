// T-040: Cloudflare Pages continuous deployment.
// The deploy runnable set must ship a `_headers` file at the publish-dir root, and that file
// must declare the three Content-Type + must-revalidate rules math-quest's netlify.toml does
// (index.html -> text/html, service-worker.js -> text/javascript, the per-locale manifests ->
// application/manifest+json) so a new deploy's SW + install metadata are always revalidated.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from './helpers.mjs';
import {
  rootRuntimeFiles, assetFilter, assetLinkProblems, assetLinkAdvisory, TWA_PACKAGE,
} from '../scripts/deploy.mjs';

const HEADERS_PATH = path.join(REPO, '_headers');

// Minimal Cloudflare Pages `_headers` parser: a path line (starts with `/`) followed by
// indented `Header: value` lines, blank lines / `#` comments ignored. Returns
// [{ path, headers: { name(lowercased): value } }] in file order.
function parseHeaders(txt) {
  const rules = [];
  let cur = null;
  for (const raw of txt.split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    if (!/^\s/.test(raw)) {
      cur = { path: raw.trim(), headers: {} };
      rules.push(cur);
    } else {
      const i = raw.indexOf(':');
      assert.ok(i > 0 && cur, `malformed header line: ${raw}`);
      cur.headers[raw.slice(0, i).trim().toLowerCase()] = raw.slice(i + 1).trim();
    }
  }
  return rules;
}

test('_headers ships in the deploy runnable set', () => {
  assert.ok(rootRuntimeFiles(REPO).includes('_headers'),
    'rootRuntimeFiles must include _headers so deploy.mjs copies it into deploy/<version>/ + deploy/latest/');
  assert.ok(fs.existsSync(HEADERS_PATH), '_headers must exist at the repo root (the deploy source)');
});

test('the authoring tree never leaks into the runnable set', () => {
  // The _src-leak guard the deploy relies on, asserted directly on the filter.
  assert.strictEqual(assetFilter('assets/_src/assets.json'), false, 'assets/_src/ must be excluded');
  assert.strictEqual(assetFilter('assets\\_src\\style.md'), false, 'assets/_src/ (win sep) must be excluded');
  assert.strictEqual(assetFilter('assets/concepts/hat.png'), true, 'runtime sprites must ship');
  assert.strictEqual(assetFilter('assets/bunny-word.zip'), false, 'stray zips must be excluded');
});

test('_headers declares the three Content-Type rules', () => {
  const rules = parseHeaders(fs.readFileSync(HEADERS_PATH, 'utf8'));
  const find = (pred) => rules.find(pred);

  const index = find((r) => r.path === '/index.html');
  assert.ok(index, '_headers must declare a rule for /index.html');
  assert.match(index.headers['content-type'] || '', /^text\/html\b/, '/index.html -> text/html');

  const sw = find((r) => r.path === '/service-worker.js');
  assert.ok(sw, '_headers must declare a rule for /service-worker.js');
  assert.match(sw.headers['content-type'] || '', /^text\/javascript\b/, '/service-worker.js -> text/javascript');

  const manifest = find((r) => /^\/manifest.*\.webmanifest$/.test(r.path));
  assert.ok(manifest, '_headers must declare a rule for the per-locale manifests (/manifest*.webmanifest)');
  assert.match(manifest.headers['content-type'] || '', /^application\/manifest\+json\b/,
    '/manifest*.webmanifest -> application/manifest+json');
});

// Includes /.well-known/assetlinks.json (T-059): revalidation is load-bearing there too — a
// fingerprint update (e.g. an upload-key reset, or appending the Play App Signing cert) must
// propagate immediately rather than sit stale in a cache while the TWA shows browser UI.
test('the four revalidated rules carry Cache-Control: must-revalidate', () => {
  const rules = parseHeaders(fs.readFileSync(HEADERS_PATH, 'utf8'));
  const targets = ['/index.html', '/service-worker.js', '/.well-known/assetlinks.json'];
  let seen = 0;
  for (const r of rules) {
    if (targets.includes(r.path) || /^\/manifest.*\.webmanifest$/.test(r.path)) {
      seen++;
      assert.match(r.headers['cache-control'] || '', /\bmust-revalidate\b/,
        `${r.path} must set Cache-Control: must-revalidate so a new deploy is picked up`);
      assert.match(r.headers['cache-control'] || '', /\bmax-age=0\b/, `${r.path} must set max-age=0`);
    }
  }
  // Guard the loop itself: a renamed/removed rule would otherwise make this test vacuously
  // green. Four paths must be matched — the three T-040 rules plus T-059's asset links.
  assert.strictEqual(seen, 4, 'all four revalidated rules must be present in _headers');
});

// TWA (Google Play): /.well-known/assetlinks.json proves the Android app
// dk.tbjensen.bunny.wordquest owns this origin. If it goes missing, Cloudflare's SPA
// fallback silently serves index.html on that path and the TWA regresses to browser UI —
// so its presence, shape, and Content-Type rule are all gated here.
//
// T-059: "has some fingerprints" is NOT the condition that matters. A statement carrying a
// fake fingerprint parses fine, ships fine, and is inert — Android just falls back to browser
// UI with no error anywhere. The validator therefore demands REAL fingerprints (uppercase
// colon-separated 32-octet SHA-256) and rejects the `REPLACE_WITH_*` placeholders outright;
// deploy.mjs runs the same check as a hard precondition, so a placeholder cannot be published.
const ASSETLINKS_PATH = path.join(REPO, '.well-known', 'assetlinks.json');
const REAL_FP = '73:01:54:E6:CB:3F:88:2B:13:E9:8F:5C:57:DA:7C:53:A3:10:0F:68:7A:C2:2A:72:BD:3D:9C:C2:D4:97:5A:9A';
const statement = (fingerprints) => JSON.stringify([{
  relation: ['delegate_permission/common.handle_all_urls'],
  target: { namespace: 'android_app', package_name: TWA_PACKAGE, sha256_cert_fingerprints: fingerprints },
}]);

test('TWA asset links ship in the runnable set, with real fingerprints', () => {
  assert.ok(fs.existsSync(ASSETLINKS_PATH), '.well-known/assetlinks.json must exist at the repo root (the deploy source)');
  assert.deepStrictEqual(assetLinkProblems(fs.readFileSync(ASSETLINKS_PATH, 'utf8')), [],
    '.well-known/assetlinks.json must be publishable — real fingerprints, not placeholders');

  const rules = parseHeaders(fs.readFileSync(HEADERS_PATH, 'utf8'));
  const rule = rules.find((r) => r.path === '/.well-known/assetlinks.json');
  assert.ok(rule, '_headers must declare a rule for /.well-known/assetlinks.json');
  assert.match(rule.headers['content-type'] || '', /^application\/json\b/,
    '/.well-known/assetlinks.json -> application/json (Digital Asset Links requirement)');
});

test('the asset-links validator rejects everything that would ship inert', () => {
  // The load-bearing case: the committed placeholders used to sail through `length > 0`.
  const placeheld = assetLinkProblems(statement(['REPLACE_WITH_PLAY_APP_SIGNING_SHA256']));
  assert.strictEqual(placeheld.length, 1);
  assert.match(placeheld[0], /placeholder/, 'a REPLACE_WITH_* fingerprint must be named as a placeholder');

  assert.deepStrictEqual(assetLinkProblems(statement([REAL_FP])), [], 'a real fingerprint must pass');
  assert.deepStrictEqual(assetLinkProblems(statement([REAL_FP, REAL_FP])), [], 'two real fingerprints must pass');

  for (const bad of [
    REAL_FP.toLowerCase(),                       // Google requires uppercase hex
    REAL_FP.replace(/:/g, ''),                   // colons are part of the required form
    REAL_FP.split(':').slice(0, 20).join(':'),   // SHA-1-length / truncated
    '',
    42,
  ]) {
    assert.strictEqual(assetLinkProblems(statement([bad])).length, 1,
      `malformed fingerprint ${JSON.stringify(bad)} must be rejected`);
  }

  assert.strictEqual(assetLinkProblems(statement([])).length, 1, 'an empty fingerprint list must be rejected');
  assert.strictEqual(assetLinkProblems('{ not json').length, 1, 'unparseable JSON must be rejected');
  assert.strictEqual(assetLinkProblems('[]').length, 1, 'an empty statement list must be rejected');
  assert.strictEqual(assetLinkProblems(statement([REAL_FP]).replace(TWA_PACKAGE, 'com.other.app')).length, 1,
    'a file with no statement for our package must be rejected');
  assert.strictEqual(
    assetLinkProblems(statement([REAL_FP]).replace('delegate_permission/common.handle_all_urls', 'nope')).length, 1,
    'the handle_all_urls relation is required');
  assert.strictEqual(assetLinkProblems(statement([REAL_FP]).replace('android_app', 'web')).length, 1,
    'the android_app namespace is required');

  // The file ships wholesale, so a stale statement for ANOTHER package must be validated too —
  // not skipped just because ours is fine.
  const ours = JSON.parse(statement([REAL_FP]));
  const stale = JSON.parse(statement(['REPLACE_WITH_SOMETHING_ELSE']));
  stale[0].target.package_name = 'dk.tbjensen.some.other.app';
  const mixed = assetLinkProblems(JSON.stringify([...ours, ...stale]));
  assert.strictEqual(mixed.length, 1, 'a placeholder in a sibling statement must still be reported');
  assert.match(mixed[0], /dk\.tbjensen\.some\.other\.app/, 'the problem must name the offending package');
});

test('one fingerprint earns an advisory, not a failure', () => {
  // Upload key only: a sideloaded bubblewrap APK verifies, the Play-installed app does not
  // (Play re-signs). That is the current, intended state — a note, never a deploy blocker.
  assert.match(assetLinkAdvisory(statement([REAL_FP])) || '', /Play App Signing/);
  // A duplicated entry is still just the upload key — it must not silently suppress the warning.
  assert.match(assetLinkAdvisory(statement([REAL_FP, REAL_FP])) || '', /Play App Signing/,
    'a duplicated fingerprint does not count as the second one');
  const other = (REAL_FP.startsWith('B8') ? 'C9' : 'B8') + REAL_FP.slice(2); // a distinct valid fingerprint
  assert.notStrictEqual(other, REAL_FP);
  assert.strictEqual(assetLinkAdvisory(statement([REAL_FP, other])), null,
    'two distinct fingerprints -> nothing to warn about');
  // Google accepts the fingerprints split over several statements for the same package.
  const split = JSON.stringify([...JSON.parse(statement([REAL_FP])), ...JSON.parse(statement([other]))]);
  assert.strictEqual(assetLinkAdvisory(split), null,
    'fingerprints split across statements still count as two');
});

// Play blocks any release whose target audience includes children on a reachable privacy
// policy URL. It ships from the repo root like the other host-served files; deploy.mjs
// asserts it landed in BOTH output dirs (its copy loop is existsSync-guarded, so a vanished
// file would otherwise be skipped in silence).
test('the Play-required privacy policy ships in the runnable set', () => {
  assert.ok(rootRuntimeFiles(REPO).includes('privacy.html'),
    'rootRuntimeFiles must include privacy.html so deploy.mjs copies it into deploy/<version>/ + deploy/latest/');
  const p = path.join(REPO, 'privacy.html');
  assert.ok(fs.existsSync(p), 'privacy.html must exist at the repo root (the deploy source)');
  const html = fs.readFileSync(p, 'utf8');
  assert.match(html, /<html\b/i, 'privacy.html must be a real HTML document');

  // Conventions: user-facing prose is localised across all three locales in the same change,
  // and the store listing ships da/en/de. Nothing else gates this file — it lives outside
  // INLINE_DICTS, so the dict-sync test cannot see it.
  for (const lang of ['da', 'en', 'de']) {
    assert.match(html, new RegExp(`<section lang="${lang}"`),
      `privacy.html must carry a <section lang="${lang}"> — the policy ships in all three locales`);
  }
});

// The terms of use ship exactly like privacy.html (same rootRuntimeFiles path, same
// deploy.mjs existence asserts). Unlike the policy it is one JS-switched page, so the
// three-locale check targets its DOC table keys and the localized game names instead of
// <section lang> blocks.
test('the terms of use ship in the runnable set, in all three locales', () => {
  assert.ok(rootRuntimeFiles(REPO).includes('terms.html'),
    'rootRuntimeFiles must include terms.html so deploy.mjs copies it into deploy/<version>/ + deploy/latest/');
  const p = path.join(REPO, 'terms.html');
  assert.ok(fs.existsSync(p), 'terms.html must exist at the repo root (the deploy source)');
  const html = fs.readFileSync(p, 'utf8');
  assert.match(html, /<html\b/i, 'terms.html must be a real HTML document');
  for (const [loc, name] of [['da-DK', 'Bunnys Sprogeventyr'], ['en-US', "Bunny's Word Quest"], ['de-DE', 'Bunnys Wortabenteuer']]) {
    assert.ok(html.includes(`"${loc}": {`), `terms.html must carry a ${loc} entry`);
    assert.ok(html.includes(`<strong>${name}</strong>`), `terms.html must name the game as "${name}" (${loc} appName)`);
  }
  assert.doesNotMatch(html, /math-quest/i, 'terms.html must not keep links/keys from the sibling game');
});
