# Generate concept sprites with Codex — NATIVE image generation (NO API key)

**Primary art track.** Codex generates each sprite itself — the same way ChatGPT makes
images — and saves the PNG into the repo folder it can see. Do **NOT** use
`scripts/gen-image.mjs`, and do **NOT** use any `OPENAI_API_KEY`. (`gen-image.mjs` is only
an alternate API route; ignore it here.) The manual `assets/_src/CONCEPT-IMAGE-PROMPT.md` is a
hand fallback.

> ⚠️ **OUTPUT PATH — read first.** Save every PNG **directly** to
> **`assets/concepts/<id>.png`** (exact lowercase id, overwrite any existing file). Do **NOT**
> write to `tmp/` or any scratch subfolder — the validate/commit gate only looks in
> `assets/concepts/`, and files left under `tmp/` are invisible to it. (Pilot regression
> 2026-06-15: sprites landed in `tmp/imagegen/...` and were missed.)

> ✅ **Common failures to avoid (from the pilot review).** Every sprite must:
> - be **solidly filled** — fully coloured inside, never a hollow/transparent or black centre
>   (the first apple was a hollow red outline — rejected);
> - carry **no baked text/letters/numbers** anywhere (the first taxi had "TAXI" on the roof —
>   rejected; use shape cues like a checker stripe + roof light instead);
> - have **no cast/drop-shadow and no white matte halo** around the edge — transparent
>   background only.

## Goal
One pixel-art sprite per concept id, saved as **`assets/concepts/<id>.png`** (exact lowercase
id, overwrite any existing file), matching the game's bunny mascot.

## Style — match the mascot
First open **`assets/_src/bunny-style-ref.png`** (and `assets/bunny-spritesheet.png`) and study it.
Every sprite must match it:
- Detailed **soft-shaded pixel art** with real volume (3–4 tones per colour), glossy
  highlights on rounded surfaces, gentle clean anti-aliasing.
- **Deep warm-brown outlines** (not pure black), cozy warm palette, the bunny's red
  (#dd2233) as a recurring accent.
- Polished, cute, premium — NOT flat, NOT a plain vector icon.

## Output rules — every image, no exceptions
- **One object per image**, centred, filling most of the frame, in its most iconic form.
- **Transparent background** (PNG with alpha). No scene, no ground, **no cast/drop shadow**,
  no frame, no border.
- **No text/letters/numbers/labels/watermarks** anywhere.
- **Fully, naturally coloured** — never a flat black hole inside the object. The only dark
  allowed is the thin outline and genuine details (e.g. a pupil).
- Do **not** draw the bunny/rabbit (unless the object itself is that animal).
- Square, ~**1024×1024**.
- A child aged 5–9 must name it instantly, and it must read the same in Danish, English
  and German.

## What to generate (id → subject)
Read the subjects from the manifests in this repo — the entry **`id`** is the filename, the
**`prompt`** is the subject to draw:
- `assets/_src/assets.json` — the **80 current** concepts (the live set; do these first).
- `assets/_src/new-concepts-100.manifest.json` — the **100 new** concepts (T-030). Generate these
  too; they get wired into the catalog in T-030.

## Procedure
1. **Pilot 3 first:** generate `apple`, `dog`, `taxi` → save to `assets/concepts/`. **Stop and
   show the human** before doing the rest, so we confirm the style matches.
2. **Full set:** generate every id in `assets/_src/assets.json` (then, if asked,
   `assets/_src/new-concepts-100.manifest.json`).
3. **Post-process + gate** (local node scripts, no API, no key):
   ```
   node scripts/trim-sprites.mjs        # crop margins so art fills the cell (idempotent)
   node scripts/validate-assets.mjs     # coverage/size/transparency gate — must pass
   ```
4. **Committing is the loop's job now.** Once the files land in `assets/concepts/` and
   `validate-assets.mjs` is green, the **Ralph loop** commits the art for you — art-only,
   explicit paths, no `git add -A` (see CLAUDE.md → Working mode "art auto-commit"). You do
   **not** need to commit. (Manual fallback if ever needed, explicit paths only:
   `git add assets/concepts assets/_src/assets.json assets/_src/bunny-style-ref.png && git commit -m "feat(art): concept sprites (mascot style)"`.)

## Priority redo list (the artifact-laden ones from play-test)
If not doing the whole set, at least redo these (black-fill / too dark / stray remnants /
baked text / weird shadows):
`apple, bread, dog, door, foot, gold, hand, milk, nose, arm, baby, ball, balloon, banana,
bed, bird, book, bus, camel, car, coin, corn, crown, doll, dress, duck, ear, flag, horse`.

## The loop's role
The Ralph loop does **not** generate art — generation is this Codex track. The loop's role is
to (a) keep `validate-assets.mjs` green and (b) **commit art-only changes** once they land and
validate passes (explicit paths under `assets/concepts/`, `assets/_src/assets.json`, `assets/`; gated by
`validate-assets`, not the code review — there is no code to review). See CLAUDE.md → Working
mode "art auto-commit".
