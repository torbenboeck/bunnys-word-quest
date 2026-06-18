<#
.SYNOPSIS
  Copy reusable art assets from Bunny's Math Quest into Bunny's Word Quest.

.DESCRIPTION
  The two games share the bunny avatar, the score badge, the PWA icons and the studio
  logo. This copies those (NOT math-specific art like the mystery tile) into this repo's
  assets/ folder so the word game inherits the established look. Concept-object sprites are
  separate — those are generated via assets/_src/CONCEPT-IMAGE-PROMPT.md into assets/concepts/.

  Safe to re-run (overwrites). Binary files; the Codex review hook omits binaries, so this
  won't bloat reviews. If the autonomous loop is running, prefer running this at a pause
  (Ctrl-C at a task boundary) to keep the working tree tidy for the in-flight commit.

.EXAMPLE
  pwsh scripts/copy-shared-assets.ps1
#>
[CmdletBinding()]
param(
  [string]$MathGame = '~\source\repos\bunnys-math-quest'
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$srcAssets = Join-Path $MathGame 'assets'
$dstAssets = Join-Path $repo 'assets'

if (-not (Test-Path $srcAssets)) { throw "Math game assets not found: $srcAssets" }
New-Item -ItemType Directory -Force -Path (Join-Path $dstAssets 'icons') | Out-Null

# Reusable shared assets (relative to assets/). Math-specific art (mystery-tile*) is excluded.
$files = @(
  'bunny-spritesheet.png',     # the avatar — 7-frame sheet, red bandana
  'score-balloon.png',         # score badge balloon
  'portal-pair-sheet.png',     # teleporter sprite (v2 feature, kept ready)
  'bluestar-logo-on-dark.png', # studio logo
  'icons/apple-touch-icon.png',
  'icons/bunny-icon-192.png',
  'icons/bunny-icon-512.png',
  'icons/bunny-icon-maskable-512.png',
  'icons/bunny-icon-master.png'
)

$copied = 0
foreach ($f in $files) {
  $s = Join-Path $srcAssets $f
  $d = Join-Path $dstAssets $f
  if (Test-Path $s) {
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $d) | Out-Null
    Copy-Item $s $d -Force
    Write-Host "  + assets/$f"
    $copied++
  } else {
    Write-Host "  ! missing (skipped): $f" -ForegroundColor Yellow
  }
}
Write-Host ""
Write-Host "Copied $copied shared asset(s) into assets/." -ForegroundColor Green
Write-Host "Concept-object sprites are generated separately into assets/concepts/ via assets/_src/CONCEPT-IMAGE-PROMPT.md."
