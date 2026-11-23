// scripts/android-build.mjs — builds the signed Play bundle for the TWA wrapper in android/.
//
// Why a wrapper around `bubblewrap build`: the upload keystore lives OUTSIDE the repo, and
// neither its location (a personal path) nor its passwords may be committed or typed into a
// prompt that ends up in a log. Both live ONLY in android/keystore.properties (gitignored;
// template in keystore.properties.example); twa-manifest.json keeps signingKey.path empty.
// This script reads that file and injects the real storeFile/alias as --signingKeyPath /
// --signingKeyAlias (Bubblewrap then never looks at signingKey.path) and the passwords through
// BUBBLEWRAP_KEYSTORE_PASSWORD / BUBBLEWRAP_KEY_PASSWORD (the env vars Bubblewrap's build
// command reads), so the build is fully non-interactive.
//
// The optional update step (`--update`) is non-interactive too: it regenerates the Gradle
// project from twa-manifest.json with `bubblewrap update --skipVersionUpgrade` (you set the
// version yourself) and runs it with stdin CLOSED, so any prompt Bubblewrap would show fails
// fast instead of hanging an unattended run.
//
// Toolchain preflight (both steps): Bubblewrap's first-run questionnaire (install a JDK /
// Android SDK) is interactive, and on Windows its own JDK download is a 32-bit (x86) build
// that Gradle cannot use for this project. So ~/.bubblewrap/config.json must already point at
// an existing 64-bit JDK 17 and an Android SDK, or the script stops before Bubblewrap runs.
// See docs/twa-release.md "Toolchain".
//
// Usage: node scripts/android-build.mjs            → android/app-release-bundle.aab (+ signed APK)
//        node scripts/android-build.mjs --update   → regenerate android/ first, then build

import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Pinned so a rebuild regenerates the same project the committed twa-manifest.json came from.
export const BUBBLEWRAP_CLI = '@bubblewrap/cli@1.27.0';
export const REQUIRED_KEYS = ['storeFile', 'storePassword', 'keyAlias', 'keyPassword'];

// The update step's Bubblewrap arguments. --skipVersionUpgrade: the version in
// twa-manifest.json was bumped by hand, so Bubblewrap must not ask whether to bump it again.
export const UPDATE_ARGS = ['update', '--skipVersionUpgrade'];

// OS_ARCH values (from a JDK's `release` file) that are 64-bit.
const ARCH_64 = new Set(['x86_64', 'amd64', 'aarch64', 'arm64']);

// Minimal Java-.properties reader: `key=value` or `key: value`, `#`/`!` comments, blank lines.
// Values are taken verbatim after the separator (trimmed) — Windows paths keep their backslashes,
// which is why this does not implement .properties escape processing.
export function parseProperties(text) {
  const out = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('!')) continue;
    const m = /^([^=:\s]+)\s*[=:]\s*(.*)$/.exec(line);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}

// Returns a list of human-readable problems; empty means the properties are usable.
// `repo` (optional) enables the "keystore must live outside the repo" check. Paths are compared
// separator- and case-normalised (never path.resolve()d) so a Windows path checks the same on
// any OS.
export function keystorePropertiesProblems(props, repo) {
  const problems = REQUIRED_KEYS.filter((k) => !props[k]).map((k) => `missing ${k}`);
  for (const k of ['storeFile', 'storePassword', 'keyPassword']) {
    if (props[k] && /^REPLACE_WITH_/.test(props[k])) problems.push(`${k} is still the template placeholder`);
  }
  const f = props.storeFile;
  if (f && !/^REPLACE_WITH_/.test(f)) {
    if (!path.win32.isAbsolute(f) && !path.posix.isAbsolute(f)) problems.push('storeFile must be an absolute path');
    else if (repo) {
      // Collapse `.`/`..` segments in the path's own flavour first, so `<repo>\..\<repo>\x`
      // cannot sneak past the prefix compare.
      const norm = (s) => (path.posix.isAbsolute(s) ? path.posix.normalize(s) : path.win32.normalize(s))
        .replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
      if (norm(f).startsWith(norm(repo) + '/')) problems.push('storeFile must live outside the repo');
    }
  }
  return problems;
}

// OS_ARCH from a JDK `release` file (`OS_ARCH="x86_64"`), or null if absent.
export function jdkArchFromRelease(text) {
  const m = /^OS_ARCH="?([^"\r\n]*)"?\s*$/m.exec(text);
  return m ? m[1].trim() : null;
}

// Checks Bubblewrap's config (parsed ~/.bubblewrap/config.json, or null if missing) without
// touching the filesystem itself: `fs` supplies exists(path) and readText(path) (null when the
// file is missing). Returns human-readable problems; empty means Bubblewrap will not prompt
// for a toolchain and Gradle gets a 64-bit JDK.
export function toolchainProblems(config, fs) {
  if (!config) return ['~/.bubblewrap/config.json not found: run any bubblewrap command once interactively to set up the toolchain'];
  const problems = [];
  if (!config.jdkPath) problems.push('config.json has no jdkPath');
  else if (!fs.exists(config.jdkPath)) problems.push('jdkPath does not exist');
  else {
    const release = fs.readText(path.join(config.jdkPath, 'release'));
    const arch = release === null ? null : jdkArchFromRelease(release);
    if (!arch) problems.push('cannot tell the JDK architecture (no OS_ARCH in <jdkPath>/release)');
    else if (!ARCH_64.has(arch.toLowerCase())) problems.push(`jdkPath is a ${arch} (32-bit) JDK; point it at a 64-bit JDK 17`);
  }
  if (!config.androidSdkPath) problems.push('config.json has no androidSdkPath');
  else if (!fs.exists(config.androidSdkPath)) problems.push('androidSdkPath does not exist');
  return problems;
}

function readBubblewrapConfig() {
  const f = path.join(os.homedir(), '.bubblewrap', 'config.json');
  if (!existsSync(f)) return null;
  try {
    return JSON.parse(readFileSync(f, 'utf8'));
  } catch {
    return {}; // unparseable: reported as missing jdkPath / androidSdkPath
  }
}

function main(argv) {
  const unknown = argv.filter((a) => a !== '--update');
  if (unknown.length) {
    console.error(`android-build: unknown argument(s): ${unknown.join(' ')} (usage: android-build.mjs [--update])`);
    process.exit(1);
  }
  const doUpdate = argv.includes('--update');
  const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const androidDir = path.join(repo, 'android');
  const propsFile = path.join(androidDir, 'keystore.properties');
  if (!existsSync(propsFile)) {
    console.error('android-build: android/keystore.properties not found — copy keystore.properties.example and fill it in.');
    process.exit(1);
  }
  const props = parseProperties(readFileSync(propsFile, 'utf8'));
  const problems = keystorePropertiesProblems(props, repo);
  if (problems.length) {
    console.error('android-build: keystore.properties is not usable: ' + problems.join('; '));
    process.exit(1);
  }
  if (!existsSync(props.storeFile)) {
    console.error(`android-build: keystore not found at ${props.storeFile}`);
    process.exit(1);
  }
  const toolchain = toolchainProblems(readBubblewrapConfig(), {
    exists: existsSync,
    readText: (p) => (existsSync(p) ? readFileSync(p, 'utf8') : null),
  });
  if (toolchain.length) {
    console.error('android-build: Bubblewrap toolchain not ready: ' + toolchain.join('; ') + ' (docs/twa-release.md "Toolchain")');
    process.exit(1);
  }
  // npx is a .cmd shim on Windows, so it needs a shell there — and then args with spaces
  // must be quoted for cmd.exe; without a shell they are passed verbatim. Plain "…" does not
  // escape `"` or `%`, so a storeFile/keyAlias containing those would break; the passwords
  // are unaffected because they travel via env vars, never the command line.
  const win = process.platform === 'win32';
  const q = (s) => (win ? `"${s}"` : s);
  const env = {
    ...process.env,
    // Bubblewrap runs a bare `gradlew.bat` from android/. Hardened shells (some agent
    // harnesses) set this var, which stops cmd.exe resolving executables from the cwd.
    // The build fails with "'gradlew.bat' is not recognized" unless it is cleared for this child.
    NoDefaultCurrentDirectoryInExePath: undefined,
  };
  if (doUpdate) {
    // stdin closed: a prompt (e.g. an unexpected questionnaire) gets EOF and fails, never hangs.
    const up = spawnSync('npx', ['-y', BUBBLEWRAP_CLI, ...UPDATE_ARGS], {
      cwd: androidDir, stdio: ['ignore', 'inherit', 'inherit'], shell: win, env,
    });
    if (up.status !== 0) {
      console.error(`android-build: bubblewrap update failed (exit ${up.status ?? 'signal'})`);
      process.exit(up.status || 1);
    }
  }
  const res = spawnSync(
    'npx',
    ['-y', BUBBLEWRAP_CLI, 'build', q(`--signingKeyPath=${props.storeFile}`), q(`--signingKeyAlias=${props.keyAlias}`)],
    {
      cwd: androidDir,
      stdio: 'inherit',
      shell: win,
      env: { ...env, BUBBLEWRAP_KEYSTORE_PASSWORD: props.storePassword, BUBBLEWRAP_KEY_PASSWORD: props.keyPassword },
    },
  );
  process.exit(res.status ?? 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
