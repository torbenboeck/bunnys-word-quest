# Art generation task — instructions for Codex

You are producing **all art assets** for Bunny's Word Quest. This is an **art-only** task:
do not touch the engine, spec, tests, build, or `.claude/` hooks. Local git only — never
add a remote or push.

## Definition of done
1. `node scripts/validate-assets.mjs` reports **0 failures** (it currently fails: 80
   concept sprites missing). This is the binding gate.
2. Every catalog concept in `catalog.json` has a matching `art/concepts/<id>.png`.
3. The shared avatar/UI assets exist under `assets/` (bunny, score badge, icons, logo).
4. One local commit when green: `git add -A && git commit -m "feat(art): generate concept sprites + shared assets (T-012)"`.

## Style (binding)
The look is defined in **`art/style.md`** — read it first. Match the game's mascot: a soft
white bunny with clean dark-brown outlines, rounded shapes, warm storybook palette, the
bunny's red (~#dd2233) as the accent. Pixel-art, transparent background, no text in images,
one centered object per sprite, identical style across the whole set.

## Step 1 — the 80 concept sprites (the gate)
The manifest **`art/assets.json`** lists all 80 sprites (one per catalog id), each with its
output path, size (1024×1024), transparency, and a content prompt. The shared style in
`art/style.md` is applied to every prompt automatically.

Preferred (automated): set an OpenAI **platform** API key and run the generator —
```
OPENAI_API_KEY=sk-...  node scripts/gen-image.mjs --manifest art/assets.json
```
It is idempotent (skips sprites that already exist; delete one to regenerate). Use
`--dry-run` first to preview the plan without spending. If you have a different image
backend, register it as a provider in `scripts/gen-image.mjs` (see `docs/asset-pipeline.md`)
or generate each `art/concepts/<id>.png` directly, following `art/style.md` + the per-entry
`prompt` in `art/assets.json` (1024×1024, transparent PNG, filename exactly `<id>.png`).

Body-part concepts (nose, ear, arm, hand, foot): draw the single named part on its own.

## Step 2 — shared avatar/UI assets
These are **reused from Bunny's Math Quest**, not redrawn. If that repo is reachable, run:
```
pwsh scripts/copy-shared-assets.ps1
```
It copies the bunny spritesheet, score balloon, PWA icons, studio logo (and the v2
teleporter sheet) into `assets/`. If the math-quest repo is NOT reachable from your
sandbox, generate a bunny + score-badge that match `art/style.md` instead (white bunny,
red polka-dot bandana, 7-frame idle/hop sheet) and the PWA icons from the same bunny.

## Step 3 — validate, then commit
```
node scripts/validate-assets.mjs    # must say 0 failures
node --test                         # sanity: don't break existing tests (you changed only art)
```
Then make the single commit above. Do not weaken any test or the validator to pass.

## Guardrails
- Art only: no edits to `src/`, `spec/`, `tests/`, `build.mjs`, `.claude/`.
- Every image: transparent background, no text/letters/numbers, child-appropriate, on-style.
- If a concept is genuinely hard to draw unambiguously, keep it simple and iconic — do not
  substitute a different object (the catalog word must match the picture).
