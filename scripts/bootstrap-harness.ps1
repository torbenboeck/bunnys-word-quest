<#
.SYNOPSIS
  One-time harness bootstrap for Bunny's Word Quest (this is task T-001, automated).

.DESCRIPTION
  Copies the autonomous harness from the fully-autonomous game template (safety hooks,
  settings, ralph/codex/smoke/gen-image/validate scripts, slash commands, AGENTS.md, docs)
  and the build pipeline from Bunny's Math Quest, then creates a minimal green package.json +
  smoke test so `npm test` passes on the very first Ralph iteration.

  It does NOT touch your spec/contract files (CLAUDE.md, plan.md, tasks.md, verification.md,
  spec/, art/) — those are the project's own.

  After running this (super-autonomous, supervised — bash/WSL/Git Bash):
    1) export CODEX_REVIEW_CMD='codex exec --sandbox read-only -'   # adjust to your Codex CLI
    2) bash scripts/smoke-perms.sh          # confirm the safety hooks fail-closed
    3) bash scripts/run-supervised.sh       # worker + Codex gate + supervisor triage

.EXAMPLE
  pwsh scripts/bootstrap-harness.ps1
#>
[CmdletBinding()]
param(
  [string]$GameTemplate = '..\claude-fully-autonomous-template',
  [string]$MathGame     = '~\source\repos\bunnys-math-quest'
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo
Write-Host "Bootstrapping harness into: $repo" -ForegroundColor Cyan

function Copy-One($src, $dstDir) {
  if (Test-Path $src) {
    if (-not (Test-Path $dstDir)) { New-Item -ItemType Directory -Force -Path $dstDir | Out-Null }
    Copy-Item $src -Destination $dstDir -Force
    Write-Host "  + $(Split-Path -Leaf $src)"
  } else {
    Write-Host "  ! missing (skipped): $src" -ForegroundColor Yellow
  }
}

if (-not (Test-Path $GameTemplate)) { throw "Game template not found: $GameTemplate" }

# 1) Safety net + Claude config (.claude: hooks, settings, slash commands)
if (Test-Path "$GameTemplate\.claude") {
  Copy-Item "$GameTemplate\.claude" -Destination $repo -Recurse -Force
  Write-Host "  + .claude/ (hooks, settings, commands)"
} else { Write-Host "  ! missing .claude/ in template" -ForegroundColor Yellow }

# 2) Harness scripts.
# NOTE: run-supervised.sh is intentionally NOT copied — this repo ships its own, tailored
# version (the template's has card-game-specific prompts). Same for run-autonomous.sh.
$scriptsDst = Join-Path $repo 'scripts'
foreach ($f in @('ralph.sh','ralph.ps1','codex-review.sh','smoke-perms.sh','smoke-perms.ps1',
                 'gen-image.mjs','gen-image.sh','gen-image.ps1','validate-assets.mjs',
                 'watch-progress.sh')) {
  Copy-One (Join-Path "$GameTemplate\scripts" $f) $scriptsDst
}
if (Test-Path (Join-Path $scriptsDst 'run-supervised.sh')) {
  Write-Host "  = run-supervised.sh kept (repo's tailored version)"
} else {
  Write-Host "  ! run-supervised.sh missing — expected the repo's tailored copy" -ForegroundColor Yellow
}

# 3) Codex reviewer guidance
Copy-One (Join-Path $GameTemplate 'AGENTS.md') $repo

# 4) Harness docs (reference; won't conflict with spec/)
$docsDst = Join-Path $repo 'docs'
if (Test-Path "$GameTemplate\docs") {
  Get-ChildItem "$GameTemplate\docs" -Filter *.md | ForEach-Object { Copy-One $_.FullName $docsDst }
}

# 5) Build pipeline from the math game (adapt to the new src in T-003)
Copy-One (Join-Path $MathGame 'build.mjs') $repo

# 6) Minimal package.json (only if absent) — keeps `npm test` green from iteration 1
$pkg = Join-Path $repo 'package.json'
if (-not (Test-Path $pkg)) {
  @'
{
  "name": "bunnys-word-quest",
  "version": "0.1.0",
  "description": "Bunny's Word Quest — a calm pixel-art grid word game. Single self-contained HTML file, built + obfuscated.",
  "private": true,
  "scripts": {
    "build": "node build.mjs",
    "test": "cd tests && node --test",
    "test:e2e": "cd tests && node e2e-play.mjs",
    "prebuild": "npm test"
  },
  "devDependencies": {
    "javascript-obfuscator": "^4.1.1",
    "terser": "^5.31.0"
  }
}
'@ | Set-Content -Path $pkg -Encoding UTF8
  Write-Host "  + package.json"
} else { Write-Host "  = package.json exists (kept)" }

# 7) Green smoke test (only if tests/ is empty) so the first iteration verifies clean
$testsDir = Join-Path $repo 'tests'
if (-not (Test-Path $testsDir)) { New-Item -ItemType Directory -Force -Path $testsDir | Out-Null }
$smoke = Join-Path $testsDir 'smoke.test.mjs'
if (-not (Test-Path $smoke)) {
  @'
import { test } from "node:test";
import assert from "node:assert";

// Placeholder so `npm test` is green before the engine lands (T-003 replaces real coverage).
test("harness smoke", () => { assert.ok(true); });
'@ | Set-Content -Path $smoke -Encoding UTF8
  Write-Host "  + tests/smoke.test.mjs"
} else { Write-Host "  = tests/ already populated (kept)" }

Write-Host ""
Write-Host "Done. Next (super-autonomous, supervised run — bash/WSL/Git Bash):" -ForegroundColor Green
Write-Host "  1) export CODEX_REVIEW_CMD='codex exec --sandbox read-only -'   # your Codex CLI"
Write-Host "  2) bash scripts/smoke-perms.sh            # confirm hooks fail-closed (run-supervised does this too)"
Write-Host "  3) bash scripts/run-supervised.sh         # worker + Codex gate + supervisor triage"
Write-Host "     bash scripts/watch-progress.sh         # (second terminal) live dashboard"
Write-Host ""
Write-Host "  Tip: git init + first commit before running, so the loop has a rollback point."
