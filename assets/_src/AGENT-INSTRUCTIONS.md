# Art generation task — instructions for Codex

You are producing **all art assets** for Bunny's Word Quest. This is an **art-only** task:
do not touch the engine, spec, tests, build, or `.claude/` hooks. Local git only — never
add a remote or push.

## Definition of done
1. `node scripts/validate-assets.mjs` reports **0 failures** (it currently fails: 80
   concept sprites missing). This is the binding gate.
2. Every catalog concept in `catalog.json` has a matching `assets/concepts/<id>.png`.
3. The shared avatar/UI assets exist under `assets/` (bunny, score badge, icons, logo).
4. One local commit when green: `git add -A && git commit -m "feat(art): generate concept sprites + shared assets (T-012)"`.

## Style (binding)
The look is defined in **`assets/_src/style.md`** — read it first. Match the game's mascot: a soft
white bunny with clean dark-brown outlines, rounded shapes, warm storybook palette, the
bunny's red (~#dd2233) as the accent. Pixel-art, transparent background, no text in images,
one centered object per sprite, identical style across the whole set.

## Step 1 — the 80 concept sprites (the gate)
The manifest **`assets/_src/assets.json`** lists all 80 sprites (one per catalog id), each with its
output path, size (1024×1024), transparency, and a content prompt. The shared style in
`assets/_src/style.md` is applied to every prompt automatically.

**Preferred — generate the images YOURSELF with your own image generation** (the same way the
mascot art was made), reading the look from `assets/_src/style.md` and each subject from the per-entry
`prompt` in `assets/_src/assets.json`. Save each as `assets/concepts/<id>.png` (1024×1024, transparent PNG,
filename exactly `<id>.png`). **Do NOT use `scripts/gen-image.mjs` and do NOT require an
`OPENAI_API_KEY`** — that path uses a weaker model (`gpt-image-1`) and produced flat, ugly
sprites. The whole point is your higher-quality native pixel art.

(`scripts/gen-image.mjs` remains only as a no-key-needed fallback for environments without
native image generation; avoid it if you can render the art yourself.)

Body-part concepts (nose, ear, arm, hand, foot): draw the single named part on its own.

## Step 2 — shared avatar/UI assets
These are **reused from Bunny's Math Quest**, not redrawn. If that repo is reachable, run:
```
pwsh scripts/copy-shared-assets.ps1
```
It copies the bunny spritesheet, score balloon, PWA icons, studio logo (and the v2
teleporter sheet) into `assets/`. If the math-quest repo is NOT reachable from your
sandbox, generate a bunny + score-badge that match `assets/_src/style.md` instead (white bunny,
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
