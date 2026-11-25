// The Android TWA wrapper lives in android/ (recreated 2026-11-18 after the sibling-repo wrapper
// was lost). These checks pin the Play-listing invariants that are expensive to get wrong —
// a wrong packageId or a lower versionCode is rejected by Play, a localised label diverges from
// the store listing, a targetSdk < 36 blocks updates — and that no signing material is tracked.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { REPO } from './helpers.mjs';
import { TWA_PACKAGE } from '../scripts/deploy.mjs';
import {
  parseProperties, keystorePropertiesProblems, UPDATE_ARGS, jdkArchFromRelease, toolchainProblems,
} from '../scripts/android-build.mjs';
import {
  PROFILE_ROOT, HOME_ROOT, PLACEHOLDER, findPersonalPath, redactPersonalPaths,
} from '../scripts/personal-paths.mjs';

const ANDROID = path.join(REPO, 'android');
const twa = JSON.parse(fs.readFileSync(path.join(ANDROID, 'twa-manifest.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ANDROID, 'app', 'build.gradle'), 'utf8');
const APP_NAME = "Bunny's Word Quest";

test('twa-manifest: package matches the Play listing and assetlinks', () => {
  assert.strictEqual(twa.packageId, 'dk.tbjensen.bunny.wordquest');
  assert.strictEqual(twa.packageId, TWA_PACKAGE);
  assert.strictEqual(twa.host, 'bunnys-word-quest.tbjensen.dk');
});

test('twa-manifest: one English name everywhere (name === launcherName)', () => {
  assert.strictEqual(twa.name, APP_NAME);
  assert.strictEqual(twa.launcherName, APP_NAME);
});

test('twa-manifest: version code is a positive integer above the last Play upload (5)', () => {
  assert.ok(Number.isInteger(twa.appVersionCode) && twa.appVersionCode >= 6, `appVersionCode=${twa.appVersionCode}`);
  assert.match(twa.appVersionName, /^\d+\.\d+\.\d+$/);
});

test('twa-manifest: notifications are off (the game sends none)', () => {
  assert.strictEqual(twa.enableNotifications, false);
  const manifest = fs.readFileSync(path.join(ANDROID, 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
  assert.ok(!manifest.includes('POST_NOTIFICATIONS'), 'no notification permission in the wrapper');
});

test('twa-manifest: no keystore location committed (injected from keystore.properties)', () => {
  assert.strictEqual(twa.signingKey.alias, 'upload');
  // The real path is personal (OS username, synced-folder layout) and lives ONLY in the
  // gitignored android/keystore.properties; scripts/android-build.mjs injects it as
  // --signingKeyPath, so Bubblewrap never reads this field.
  assert.strictEqual(twa.signingKey.path, '');
});

// User-profile PATH SHAPES (defined once in scripts/personal-paths.mjs, shared with the review
// log redactor) leak the OS username in a public repo. Fragment trick: the examples below are
// assembled from pieces, so this file's own source never contains a matchable path and needs
// no self-exemption.
const PROFILE = PROFILE_ROOT;
const HOME = HOME_ROOT;
// No exemptions, reviewer logs included: scripts/codex-review.sh redacts every saved log at the
// source with the same patterns (pinned by tests/codex-review.test.mjs), so a log that still
// matches here is a real leak, not noise.
test('no personal path in any tracked file (android/, docs/ and docs/reviews/ included)', () => {
  // Scans the working-tree content of every tracked text file, staged additions included.
  const files = execFileSync('git', ['ls-files'], { cwd: REPO, encoding: 'utf8' }).split('\n').filter(Boolean);
  assert.ok(files.some((f) => f.startsWith('android/')) && files.some((f) => f.startsWith('docs/')),
    'expected tracked files under android/ and docs/');
  const hits = [];
  for (const f of files) {
    const abs = path.join(REPO, f);
    if (!fs.existsSync(abs)) continue; // deleted in the working tree, not yet staged
    const buf = fs.readFileSync(abs);
    if (buf.includes(0)) continue; // binary (png, jar)
    const text = buf.toString('utf8');
    const p = findPersonalPath(text);
    if (p) hits.push(`${f} (${p})`);
  }
  assert.deepStrictEqual(hits, []);
});

test('personal-path patterns catch the known shapes and spare ordinary text', () => {
  const caught = (s) => findPersonalPath(s) !== null;
  for (const s of LEAKS) assert.ok(caught(s), `should catch: ${s}`);
  for (const s of SPARED) assert.ok(!caught(s), `should not catch: ${s}`);
});

const win = (...parts) => parts.join('\\');
// Shapes that leak a username (incl. Codex banner lines as they appear in review logs).
const LEAKS = [
  win('C:', PROFILE, 'someone', 'keys', 'k.jks'), // Windows
  win('c:', PROFILE.toLowerCase(), 'someone'), // case-insensitive
  ['C:', PROFILE, 'someone', 'k.jks'].join('/'), // forward slashes
  ['C:', PROFILE, 'someone', 'k.jks'].join('\\\\'), // JSON-escaped
  `workdir: ${win('C:', PROFILE, 'someone', 'source', 'repo')}`, // Codex banner
  `ERROR codex_core: failed to load skill ${win('C:', PROFILE, 'someone', '.agents', 'SKILL.md')}`,
  `exec "pwsh.exe" -Command 'ls' in ${win('C:', PROFILE, 'someone', 'repo')}`, // exec line
  `cd /c/${PROFILE}/someone/repo`, // Git Bash / MSYS
  `storeFile=/${HOME}/someone/keys/k.jks`, `PATH=/x:/${HOME}/someone/bin`, // Linux
  `at \`/${PROFILE}/someone/keys\``, `at \`/${PROFILE}/Someone/keys\``, // macOS
  `cd /${PROFILE.toLowerCase()}/someone`, // case-insensitive FS, no trailing slash
];
const SPARED = [
  win('D:', 'One' + 'Drive', 'keys'), // product / folder name alone is not a leak
  'outside the repo, e.g. a synced folder', win('C:', 'keys', 'k.jks'),
  win('C:', PROFILE, PLACEHOLDER, 'x'), `/${PROFILE}/<name>/`, // placeholders
  win('C:', PROFILE, 'Public', 'x'), win('C:', PROFILE, 'Default'), // built-in profiles
  `https://example.com/${HOME}/page/`, '~/source/repos/x', '/mnt/data/file',
];

test('redaction removes every leak shape, keeps the prefix, and is idempotent', () => {
  for (const s of LEAKS) {
    const { text, count } = redactPersonalPaths(s);
    assert.ok(count >= 1, `should redact: ${s}`);
    assert.strictEqual(findPersonalPath(text), null, `still leaks after redaction: ${text}`);
    assert.ok(text.includes(PLACEHOLDER) && !/someone/i.test(text), `bad redaction: ${text}`);
    assert.deepStrictEqual(redactPersonalPaths(text), { text, count: 0 }, `not idempotent: ${text}`);
  }
  for (const s of SPARED) assert.deepStrictEqual(redactPersonalPaths(s), { text: s, count: 0 });
  // Names with non-ASCII letters or inner spaces are removed WHOLE; no fragment survives.
  for (const name of ['Søren', 'Ærø Østergård', 'John Smith']) {
    const s = `workdir: ${win('C:', PROFILE, name, 'repo')} and /${HOME}/${name}/x`;
    const { text, count } = redactPersonalPaths(s);
    assert.strictEqual(count, 2, `both paths redacted: ${s}`);
    assert.strictEqual(text, `workdir: ${win('C:', PROFILE, PLACEHOLDER, 'repo')} and /${HOME}/${PLACEHOLDER}/x`);
  }
  // A whole multi-line Codex-style log: every line cleaned, other text untouched.
  const log = LEAKS.join('\nverdict text\n');
  const { text } = redactPersonalPaths(log);
  assert.strictEqual(findPersonalPath(text), null);
  assert.strictEqual(text.split('verdict text').length, log.split('verdict text').length);
});

test('codex-review.sh redacts every log in scratch before publishing it, and fails closed', () => {
  const sh = fs.readFileSync(path.join(REPO, 'scripts', 'codex-review.sh'), 'utf8');
  // Order: draft in the scratch dir -> redact the draft -> move it to the log dir -> verdict.
  // Behaviour (nothing published on a redaction failure) is driven in tests/codex-review.test.mjs.
  const draft = sh.indexOf('} > "$draft"');
  const redact = sh.indexOf('redact "$draft" || fail "personal-path redaction failed');
  const publish = sh.indexOf('mv "$draft" "$out"');
  const verdict = sh.indexOf('echo "Saved review to $out"');
  assert.ok(draft > 0 && redact > draft && publish > redact && verdict > publish,
    'the draft must be redacted before it is published, and published before the verdict');
  assert.match(sh, /^draft="\$tmpdir\/log\.md"$/m, 'the draft lives in the scratch dir');
  assert.match(sh, /^redact\(\) \{ node scripts\/personal-paths\.mjs "\$1"/m);
  assert.match(sh, /^fail\(\) \{[\s\S]*?echo "VERDICT: FAIL[\s\S]*?exit 1\n\}/m);
});

test('generated gradle project targets/compiles SDK 36 and mirrors the manifest version', () => {
  assert.match(gradle, /^\s*targetSdkVersion 36\s*$/m);
  assert.match(gradle, /^\s*compileSdkVersion 36\s*$/m);
  // androidbrowserhelper 2.7.4 declares minSdk 24; lower fails the Gradle manifest merge.
  assert.match(gradle, /^\s*minSdkVersion 24\s*$/m);
  assert.match(gradle, new RegExp(`^\\s*versionCode ${twa.appVersionCode}\\s*$`, 'm'));
  assert.match(gradle, new RegExp(`^\\s*versionName "${twa.appVersionName.replace(/\./g, '\\.')}"\\s*$`, 'm'));
});

test('no localised Android string resources (label is English in every locale)', () => {
  const res = path.join(ANDROID, 'app', 'src', 'main', 'res');
  const localised = fs.readdirSync(res).filter((d) => /^values-/.test(d));
  assert.deepStrictEqual(localised, []);
});

test('no signing material is tracked by git', () => {
  const tracked = execFileSync('git', ['ls-files'], { cwd: REPO, encoding: 'utf8' }).split('\n');
  const bad = tracked.filter((f) => /\.(jks|keystore)$/i.test(f) || /(^|\/)keystore\.properties$/.test(f));
  assert.deepStrictEqual(bad, []);
  assert.ok(tracked.includes('android/keystore.properties.example'), 'template must be committed');
});

test('keystore.properties parser + validation', () => {
  const props = parseProperties(
    '# comment\n! also comment\n\nstoreFile=C:\\keys\\a b.jks\r\nstorePassword = s3cret\nkeyAlias: upload\nkeyPassword=k=ey\n',
  );
  assert.deepStrictEqual(props, { storeFile: 'C:\\keys\\a b.jks', storePassword: 's3cret', keyAlias: 'upload', keyPassword: 'k=ey' });
  assert.deepStrictEqual(keystorePropertiesProblems(props), []);
  // Outside-the-repo check: normalised prefix compare, so it behaves the same on Linux CI.
  const W = 'C:\\Repos\\bwq';
  const withFile = (storeFile, repo) => keystorePropertiesProblems({ ...props, storeFile }, repo);
  assert.deepStrictEqual(withFile('C:\\keys\\k.jks', W), []);
  assert.deepStrictEqual(withFile('c:\\repos\\BWQ\\android\\k.jks', W), ['storeFile must live outside the repo']);
  assert.deepStrictEqual(withFile('C:\\Repos\\bwq-keys\\k.jks', W), []);
  assert.deepStrictEqual(withFile('/srv/repo/k.jks', '/srv/repo'), ['storeFile must live outside the repo']);
  assert.deepStrictEqual(withFile('android/k.jks', W), ['storeFile must be an absolute path']);
  assert.deepStrictEqual(withFile('C:\\Repos\\bwq\\..\\bwq\\android\\k.jks', W), ['storeFile must live outside the repo']);
  assert.deepStrictEqual(withFile('/srv/x/../repo/k.jks', '/srv/repo'), ['storeFile must live outside the repo']);
  assert.deepStrictEqual(withFile('C:\\Repos\\bwq\\..\\keys\\k.jks', W), []);
  const example = parseProperties(fs.readFileSync(path.join(ANDROID, 'keystore.properties.example'), 'utf8'));
  assert.deepStrictEqual(keystorePropertiesProblems(example), [
    'storeFile is still the template placeholder',
    'storePassword is still the template placeholder',
    'keyPassword is still the template placeholder',
  ]);
  assert.deepStrictEqual(keystorePropertiesProblems({}), ['missing storeFile', 'missing storePassword', 'missing keyAlias', 'missing keyPassword']);
});

// Non-interactive update step: --skipVersionUpgrade (the version was bumped by hand), and the
// script runs it with stdin closed so an unexpected prompt fails instead of hanging.
test('android-build: the update step is non-interactive', () => {
  assert.deepStrictEqual(UPDATE_ARGS, ['update', '--skipVersionUpgrade']);
  const src = fs.readFileSync(path.join(REPO, 'scripts', 'android-build.mjs'), 'utf8');
  assert.match(src, /\.\.\.UPDATE_ARGS\]\s*,\s*\{\s*cwd: androidDir, stdio: \['ignore', 'inherit', 'inherit'\]/);
});

// Bubblewrap's own Windows JDK download is 32-bit (OS_ARCH="x86"), which Gradle cannot use
// here; a missing toolchain would start Bubblewrap's interactive installer. Both are refused.
test('android-build: toolchain preflight requires an existing 64-bit JDK and an SDK', () => {
  const JDK = 'D:\\tools\\jdk-17';
  const SDK = 'D:\\tools\\android_sdk';
  const releases = { x64: 'JAVA_VERSION="17.0.21"\nOS_ARCH="x86_64"\n', amd64: 'OS_ARCH=amd64\r\n', x86: 'IMPLEMENTOR="Eclipse Adoptium"\nOS_ARCH="x86"\n', none: 'JAVA_VERSION="17"\n' };
  const fsFor = (release, existing = [JDK, SDK]) => ({
    exists: (p) => existing.includes(p),
    readText: (p) => (p === path.join(JDK, 'release') && release !== undefined ? release : null),
  });
  const cfg = { jdkPath: JDK, androidSdkPath: SDK };
  assert.strictEqual(jdkArchFromRelease(releases.x64), 'x86_64');
  assert.strictEqual(jdkArchFromRelease(releases.amd64), 'amd64');
  assert.strictEqual(jdkArchFromRelease(releases.none), null);
  assert.deepStrictEqual(toolchainProblems(cfg, fsFor(releases.x64)), []);
  assert.deepStrictEqual(toolchainProblems(cfg, fsFor(releases.amd64)), []);
  assert.deepStrictEqual(toolchainProblems(cfg, fsFor(releases.x86)), ['jdkPath is a x86 (32-bit) JDK; point it at a 64-bit JDK 17']);
  assert.deepStrictEqual(toolchainProblems(cfg, fsFor(releases.none)), ['cannot tell the JDK architecture (no OS_ARCH in <jdkPath>/release)']);
  assert.deepStrictEqual(toolchainProblems(cfg, fsFor(undefined)), ['cannot tell the JDK architecture (no OS_ARCH in <jdkPath>/release)']);
  assert.deepStrictEqual(toolchainProblems(cfg, fsFor(releases.x64, [JDK])), ['androidSdkPath does not exist']);
  assert.deepStrictEqual(toolchainProblems(cfg, fsFor(releases.x64, [SDK])), ['jdkPath does not exist']);
  assert.deepStrictEqual(toolchainProblems({}, fsFor(releases.x64)), ['config.json has no jdkPath', 'config.json has no androidSdkPath']);
  assert.match(toolchainProblems(null, fsFor(releases.x64))[0], /config\.json not found/);
});
