// The Codex-side safety hooks (.codex/) are committed like time-tiles': hooks.json runs them with
// repo-relative commands (no personal absolute path), and scripts/smoke-perms.sh proves both
// hook sets (.claude/ and .codex/) block what they must. Running the smoke script here puts it
// in the merge gate instead of relying on someone running it before an unattended loop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { REPO } from './helpers.mjs';
import { findPersonalPath } from '../scripts/personal-paths.mjs';

// On Windows, a bare `bash` can resolve to WSL's System32\bash.exe; use Git Bash when present.
const GIT_BASH = 'C:\\Program Files\\Git\\bin\\bash.exe';
const BASH = process.platform === 'win32' && existsSync(GIT_BASH) ? GIT_BASH : 'bash';

test('.codex/hooks.json runs each hook with a repo-relative command', () => {
  const raw = readFileSync(path.join(REPO, '.codex', 'hooks.json'), 'utf8');
  assert.equal(findPersonalPath(raw), null, 'no user-profile path in hooks.json');
  const commands = JSON.parse(raw).hooks.PreToolUse.flatMap((m) => m.hooks.map((h) => h.command));
  assert.deepEqual(commands, ['bash .codex/hooks/pre_tool_bash.sh', 'bash .codex/hooks/pre_tool_write.sh']);
  for (const c of commands) {
    assert.ok(existsSync(path.join(REPO, c.replace(/^bash /, ''))), `${c}: hook file must exist`);
  }
});

test('.codex/hooks/pre_tool_write.sh has no /sessions/, /mnt/ or no-path allowance', () => {
  const sh = readFileSync(path.join(REPO, '.codex', 'hooks', 'pre_tool_write.sh'), 'utf8');
  assert.doesNotMatch(sh, /\*\/sessions\/\*|\*\/mnt\/\*/, 'no mount-path exceptions to containment');
  assert.match(sh, /^\[ -n "\$fp" \] \|\| block /m, 'a payload without a file_path must be blocked');
});

test('smoke-perms.sh: every .claude/ and .codex/ hook case passes', () => {
  const r = spawnSync(BASH, ['scripts/smoke-perms.sh'], { cwd: REPO, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /--- Codex hooks/);
  assert.doesNotMatch(r.stdout, /^FAIL/m, r.stdout);
  for (const name of ['codex: write /outside/sessions/ path', 'codex: write /mnt/ path',
    'codex: payload without file_path', 'codex: unparseable payload', 'codex: escape, root from cwd']) {
    assert.ok(r.stdout.includes(`PASS  (blocked) ${name}`), `missing smoke case: ${name}`);
  }
});
