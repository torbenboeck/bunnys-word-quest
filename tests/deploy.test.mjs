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
import { rootRuntimeFiles, assetFilter } from '../scripts/deploy.mjs';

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

test('the three revalidated rules carry Cache-Control: must-revalidate', () => {
  const rules = parseHeaders(fs.readFileSync(HEADERS_PATH, 'utf8'));
  const targets = ['/index.html', '/service-worker.js'];
  for (const r of rules) {
    if (targets.includes(r.path) || /^\/manifest.*\.webmanifest$/.test(r.path)) {
      assert.match(r.headers['cache-control'] || '', /\bmust-revalidate\b/,
        `${r.path} must set Cache-Control: must-revalidate so a new deploy is picked up`);
      assert.match(r.headers['cache-control'] || '', /\bmax-age=0\b/, `${r.path} must set max-age=0`);
    }
  }
});
