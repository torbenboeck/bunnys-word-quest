// scripts/codex-review.sh must FAIL CLOSED (docs/codex-review-setup.md): only a reviewer that
// exits 0 and ends with exactly one "VERDICT: PASS" passes. Drives the real script with a fake
// reviewer (tests/fixtures/fake-reviewer.mjs) and a temp log dir (REVIEW_LOG_DIR).
// All scratch files live in the gitignored tmp/review/ inside the repo (CLAUDE.md: no
// out-of-repo writes), the same place the script uses; it is removed when the file finishes.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { REPO } from './helpers.mjs';
import { PROFILE_ROOT, PLACEHOLDER } from '../scripts/personal-paths.mjs';

// On Windows, a bare `bash` can resolve to WSL's System32\bash.exe; use Git Bash when present.
const GIT_BASH = 'C:\\Program Files\\Git\\bin\\bash.exe';
const BASH = process.platform === 'win32' && existsSync(GIT_BASH) ? GIT_BASH : 'bash';

const TMP_ROOT = path.join(REPO, 'tmp', 'review');
const scratch = (prefix) => {
  mkdirSync(TMP_ROOT, { recursive: true });
  return mkdtempSync(path.join(TMP_ROOT, `test-${prefix}`));
};
after(() => {
  try { rmdirSync(TMP_ROOT); } catch { /* not empty: another test file is still using it */ }
});
const fwd = (p) => p.replace(/\\/g, '/');

function review({ args = ['--base', 'HEAD'], env = {}, repo = REPO } = {}) {
  const logDir = scratch('log-');
  try {
    const r = spawnSync(BASH, ['scripts/codex-review.sh', ...args], {
      cwd: repo,
      encoding: 'utf8',
      env: {
        ...process.env,
        REVIEW_CMD: 'node tests/fixtures/fake-reviewer.mjs',
        REVIEW_LOG_DIR: fwd(logDir),
        ...env,
      },
    });
    const logs = readdirSync(logDir);
    const log = logs.length ? readFileSync(path.join(logDir, logs[0]), 'utf8') : null;
    const lastLine = r.stdout.trim().split(/\r?\n/).pop();
    return { code: r.status, stdout: r.stdout, stderr: r.stderr, lastLine, log, logs };
  } finally {
    rmSync(logDir, { recursive: true, force: true });
  }
}

const MSG = 'Looks good.\n\nVERDICT: PASS\n';

test('clean PASS: exit 0, log = header + final message', () => {
  const r = review({ env: { FAKE_REVIEW: MSG } });
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.lastLine, 'VERDICT: PASS');
  assert.equal(r.logs.length, 1);
  assert.match(r.log, /^# Adversarial review — \d{8}-\d{6}\n/);
  assert.match(r.log, /- base: `HEAD`/);
  assert.match(r.log, /- reviewer: `node tests\/fixtures\/fake-reviewer\.mjs` \(exit 0\)/);
  assert.ok(r.log.endsWith(MSG), r.log);
});

test('FAIL with a numbered list: exit 1, VERDICT: FAIL', () => {
  const r = review({ env: { FAKE_REVIEW: 'Broken.\n\nVERDICT: FAIL\n1. thing\n2. other\n' } });
  assert.equal(r.code, 1);
  assert.equal(r.lastLine, 'VERDICT: FAIL');
});

const rejected = [
  ['reviewer exits non-zero after printing PASS', { FAKE_REVIEW: MSG, FAKE_EXIT: '7' }, /reviewer exited 7/],
  ['conflicting FAIL then PASS', { FAKE_REVIEW: 'VERDICT: FAIL\n1. x\nVERDICT: PASS\n' }, /exactly one VERDICT line, found 2/],
  ['"VERDICT: PASS with unresolved blockers"', { FAKE_REVIEW: 'VERDICT: PASS with unresolved blockers\n' }, /malformed verdict/],
  ['text after VERDICT: PASS', { FAKE_REVIEW: 'VERDICT: PASS\nbut also one blocker\n' }, /text after VERDICT: PASS/],
  ['no verdict at all', { FAKE_REVIEW: 'I reviewed it.\n' }, /found 0/],
  ['empty reply', { FAKE_REVIEW: '' }, /found 0/],
];
for (const [name, env, reason] of rejected) {
  test(`rejects: ${name}`, () => {
    const r = review({ env });
    assert.equal(r.code, 1, `expected FAIL for ${name}`);
    assert.match(r.lastLine, /^VERDICT: FAIL/);
    assert.match(r.stdout + r.stderr, reason);
  });
}

test('a crashed reviewer surfaces its stderr tail on the terminal, redacted, not in the log', () => {
  const err = `fatal: quota exceeded\nsee C:\\${PROFILE_ROOT}\\someone\\.codex\\log\n`;
  const r = review({ env: { FAKE_REVIEW: '', FAKE_EXIT: '1', FAKE_STDERR: err } });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /reviewer stderr \(last 20 lines/);
  assert.match(r.stderr, /fatal: quota exceeded/);
  assert.ok(!r.stderr.includes('someone'), r.stderr);
  assert.ok(!r.log.includes('quota exceeded'), r.log);
});

test('untracked files with non-ASCII names reach the reviewer verbatim; empty files are not "binary"', () => {
  // git C-quotes non-ASCII names unless -z is used; the script must still read the real file.
  const tag = `${process.pid}-${Date.now()}`;
  const uni = `tests/ændring-øvelse-${tag}.md`;
  const empty = `tests/empty-${tag}.md`;
  const work = scratch('prompt-');
  const promptFile = path.join(work, 'prompt.txt');
  try {
    writeFileSync(path.join(REPO, uni), `unique-content-${tag}\n`);
    writeFileSync(path.join(REPO, empty), '');
    const r = review({ env: { FAKE_REVIEW: MSG, FAKE_PROMPT_FILE: fwd(promptFile) } });
    assert.equal(r.code, 0, r.stderr);
    // Headers are matched at line START: the captured diff may contain this very test file,
    // whose diff lines (prefixed "+") quote these header strings.
    const lines = readFileSync(promptFile, 'utf8').split(/\r?\n/);
    assert.ok(lines.includes(`=== NEW FILE: ${uni} ===`), 'non-ASCII file header missing');
    assert.ok(lines.includes(`+unique-content-${tag}`), 'non-ASCII file content missing');
    assert.ok(lines.includes(`=== NEW FILE (empty): ${empty} ===`), 'empty file mislabelled');
    const binary = lines.filter((l) => l.startsWith('=== NEW BINARY FILE (omitted): tests/'));
    assert.deepEqual(binary, [], 'a text file was reported as binary');
  } finally {
    rmSync(path.join(REPO, uni), { force: true });
    rmSync(path.join(REPO, empty), { force: true });
    rmSync(work, { recursive: true, force: true });
  }
});

test('invalid --base aborts before the reviewer runs and writes no log', () => {
  const marker = path.join(scratch('marker-'), 'ran');
  const r = review({ args: ['--base', 'no-such-ref-xyz'], env: { FAKE_REVIEW: MSG, FAKE_MARKER: fwd(marker) } });
  assert.equal(r.code, 1);
  assert.match(r.stdout, /VERDICT: FAIL .*not a valid commit/);
  assert.equal(existsSync(marker), false, 'reviewer must not run');
  assert.deepEqual(r.logs, []);
  rmSync(path.dirname(marker), { recursive: true, force: true });
});

test('unknown argument and bare --base are errors, not ignored', () => {
  for (const args of [['--bsae', 'main'], ['--base'], ['main']]) {
    const r = review({ args, env: { FAKE_REVIEW: MSG } });
    assert.equal(r.code, 1, `args ${args.join(' ')}`);
    assert.match(r.lastLine, /^VERDICT: FAIL/);
  }
});

test('final-message file wins over stdout: the transcript never reaches the log', () => {
  const r = review({
    env: { FAKE_MODE: 'file', FAKE_REVIEW: MSG, FAKE_NOISE: 'TRANSCRIPT: loaded skill X\nVERDICT: FAIL\n' },
  });
  assert.equal(r.code, 0, r.stderr);
  assert.ok(!r.log.includes('TRANSCRIPT'), r.log);
  assert.ok(r.log.endsWith(MSG));
});

test('user-profile paths in the reviewer reply are redacted in the saved log', () => {
  const leaked = `C:\\${PROFILE_ROOT}\\someone\\repo\\file.mjs`;
  const r = review({ env: { FAKE_REVIEW: `See ${leaked}:3.\n\nVERDICT: PASS\n` } });
  assert.equal(r.code, 0, r.stderr);
  assert.ok(!r.log.includes('someone'), r.log);
  assert.ok(r.log.includes(PLACEHOLDER));
});

// The Ralph loop (scripts/run-supervised.sh) never chooses a reviewer itself: it inherits
// REVIEW_CMD from the caller or falls back to the script default. That default must stay
// read-only `claude -p` with every mutating tool denied (CLAUDE.md "Never commit red").
test('loop reviewer: run-supervised.sh leaves the read-only claude -p default in place', () => {
  const script = readFileSync(path.join(REPO, 'scripts', 'codex-review.sh'), 'utf8');
  assert.match(script, /^DEFAULT_REVIEW_CMD='claude -p --disallowedTools "Write,Edit,NotebookEdit,Bash,Task"'$/m);
  assert.match(script, /^REVIEW_CMD="\$\{REVIEW_CMD:-\$DEFAULT_REVIEW_CMD\}"$/m);
  const loop = readFileSync(path.join(REPO, 'scripts', 'run-supervised.sh'), 'utf8');
  assert.doesNotMatch(loop, /^\s*(export\s+)?REVIEW_CMD=/m, 'run-supervised.sh must not set REVIEW_CMD');
  assert.match(loop, /bash scripts\/codex-review\.sh/);
});

// --- Scratch space stays inside the repo -----------------------------------------------------
test('scratch files go to the gitignored tmp/review/ and are removed on exit', () => {
  const sh = readFileSync(path.join(REPO, 'scripts', 'codex-review.sh'), 'utf8');
  assert.match(sh, /^tmpdir="\$\(mktemp -d "\$REVIEW_TMP_ROOT\/run\.XXXXXX"\)"/m);
  assert.doesNotMatch(sh, /mktemp -d\)|mktemp -d$|TMPDIR|\/tmp\//m, 'no OS temp directory');
  const ignored = spawnSync('git', ['check-ignore', '-q', 'tmp/review/run.x/stdout'], { cwd: REPO });
  assert.equal(ignored.status, 0, 'tmp/review/ must be gitignored');
  const runs = () => (existsSync(TMP_ROOT) ? readdirSync(TMP_ROOT).filter((d) => d.startsWith('run.')) : []);
  const before = runs();
  const r = review({ env: { FAKE_REVIEW: MSG } });
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(runs(), before, 'the run directory must be removed on exit');
});

// --- File-mode reviewers: stdout is a transcript and never reaches the log -------------------
const TRANSCRIPT = 'TRANSCRIPT: loaded skill X\nexec ls\nVERDICT: PASS\n';
for (const [name, mode, exit] of [
  ['empty final-message file, exit 0', 'file', '0'],
  ['empty final-message file, exit 1', 'file', '1'],
  ['missing final-message file, exit 0', 'nofile', '0'],
  ['missing final-message file, exit 1', 'nofile', '1'],
]) {
  test(`file mode (REVIEW_OUTPUT=file), ${name}: FAIL, stdout not saved`, () => {
    const r = review({
      env: { REVIEW_OUTPUT: 'file', FAKE_MODE: mode, FAKE_REVIEW: '', FAKE_NOISE: TRANSCRIPT, FAKE_EXIT: exit },
    });
    assert.equal(r.code, 1);
    assert.match(r.lastLine, /^VERDICT: FAIL/);
    assert.match(r.stdout + r.stderr, /file-mode reviewer wrote no final message/);
    assert.ok(r.log, 'a header-only log is still written');
    assert.ok(!r.log.includes('TRANSCRIPT') && !r.log.includes('exec ls'), r.log);
    assert.match(r.log, /no final message: the reviewer wrote no final-message file/);
  });
}

test('stdout mode is unchanged: without REVIEW_OUTPUT=file, stdout is the final message', () => {
  const r = review({ env: { FAKE_REVIEW: MSG } });
  assert.equal(r.code, 0, r.stderr);
  assert.ok(r.log.endsWith(MSG));
});

// `codex exec` is file mode automatically. A `codex` shim on PATH stands in for the real CLI:
// it checks that the script wired --output-last-message, then runs the fake reviewer on that file.
function withCodexShim(fn) {
  const bin = scratch('bin-');
  const shim = path.join(bin, 'codex');
  writeFileSync(shim, [
    '#!/usr/bin/env bash',
    '[ "$1" = exec ] && [ "$2" = --output-last-message ] && [ -n "$3" ] || { echo "codex shim: bad args: $*" >&2; exit 64; }',
    'export REVIEW_LAST_MESSAGE_FILE="$3"',
    'exec node tests/fixtures/fake-reviewer.mjs',
    '',
  ].join('\n'));
  chmodSync(shim, 0o755);
  const key = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
  try {
    return fn({ REVIEW_CMD: 'codex exec --sandbox read-only -', [key]: `${bin}${path.delimiter}${process.env[key] ?? ''}` });
  } finally {
    rmSync(bin, { recursive: true, force: true });
  }
}

test('codex exec: final message comes from --output-last-message, never stdout', () => {
  withCodexShim((env) => {
    const ok = review({ env: { ...env, FAKE_MODE: 'file', FAKE_REVIEW: MSG, FAKE_NOISE: TRANSCRIPT } });
    assert.equal(ok.code, 0, ok.stderr);
    assert.ok(!ok.log.includes('TRANSCRIPT'), ok.log);
    for (const exit of ['0', '1']) {
      const bad = review({ env: { ...env, FAKE_MODE: 'file', FAKE_REVIEW: '', FAKE_NOISE: TRANSCRIPT, FAKE_EXIT: exit } });
      assert.equal(bad.code, 1, `exit ${exit}`);
      assert.match(bad.stdout + bad.stderr, /file-mode reviewer wrote no final message/);
      assert.ok(!bad.log.includes('TRANSCRIPT'), bad.log);
    }
  });
});

// --- Oversized diffs: deletion-only and over-threshold files are summarised ------------------
// Runs the script in a throwaway git repo (under tmp/review/) so the diff is fully controlled.
test('deletion-only and oversized file diffs are sent as one-line summaries and logged', () => {
  const repo = scratch('repo-');
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid',
    '-c', 'core.autocrlf=false', ...a], { cwd: repo, encoding: 'utf8' });
  const work = scratch('summary-');
  const promptFile = path.join(work, 'prompt.txt');
  try {
    for (const f of ['scripts/codex-review.sh', 'scripts/personal-paths.mjs', 'tests/fixtures/fake-reviewer.mjs']) {
      mkdirSync(path.join(repo, path.dirname(f)), { recursive: true });
      writeFileSync(path.join(repo, f), readFileSync(path.join(REPO, f)));
    }
    writeFileSync(path.join(repo, '.gitignore'), 'tmp/\n');
    const lines = (n, tag) => Array.from({ length: n }, (_, i) => `${tag} line ${i}`).join('\n') + '\n';
    writeFileSync(path.join(repo, 'old-transcript.md'), lines(300, 'OLD-SECRET'));
    writeFileSync(path.join(repo, 'big.txt'), 'start\n');
    writeFileSync(path.join(repo, 'keep.txt'), 'a\n');
    writeFileSync(path.join(repo, 'ændring.txt'), 'x\n');
    git('init', '-q');
    git('add', '-A');
    git('commit', '-q', '-m', 'base');
    rmSync(path.join(repo, 'old-transcript.md'));
    writeFileSync(path.join(repo, 'big.txt'), lines(500, 'BIG-BODY'));
    writeFileSync(path.join(repo, 'keep.txt'), 'b\n');
    writeFileSync(path.join(repo, 'ændring.txt'), 'y\n');

    const r = review({ repo, env: { FAKE_REVIEW: MSG, FAKE_PROMPT_FILE: fwd(promptFile), REVIEW_MAX_FILE_DIFF: '5000' } });
    assert.equal(r.code, 0, r.stderr);
    const prompt = readFileSync(promptFile, 'utf8');
    const promptLines = prompt.split(/\r?\n/);
    assert.ok(promptLines.includes('=== SUMMARISED: old-transcript.md (+0/-300, deletion-only) ==='), prompt.slice(-2000));
    assert.ok(promptLines.some((l) => /^=== SUMMARISED: big\.txt \(\+500\/-1, diff \d+ chars > 5000\) ===$/.test(l)),
      prompt.slice(-2000));
    assert.ok(!prompt.includes('OLD-SECRET') && !prompt.includes('BIG-BODY'), 'summarised hunks must not be sent');
    assert.ok(promptLines.includes('+b') && promptLines.includes('-a'), 'small diffs are sent in full');
    assert.ok(promptLines.includes('+y'), 'non-ASCII path diffs are sent in full');
    assert.match(r.log,
      /^- summarised \(diff not sent\): big\.txt \(\+500\/-1, diff \d+ chars > 5000\); old-transcript\.md \(\+0\/-300, deletion-only\)$/m);

    const none = review({ env: { FAKE_REVIEW: MSG } });
    assert.match(none.log, /^- summarised \(diff not sent\): none$/m);
    const bad = review({ env: { FAKE_REVIEW: MSG, REVIEW_MAX_FILE_DIFF: 'lots' } });
    assert.equal(bad.code, 1);
    assert.match(bad.stdout, /REVIEW_MAX_FILE_DIFF must be a whole number/);
  } finally {
    rmSync(repo, { recursive: true, force: true });
    rmSync(work, { recursive: true, force: true });
  }
});
