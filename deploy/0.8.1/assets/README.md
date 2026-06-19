# `assets/` — the single runtime asset tree

Per the Bunny-series conventions (`docs/series-conventions.md` §3), **`assets/` is the one
runtime asset tree**. Everything the running game loads lives here; nothing else does.

## What ships

`scripts/deploy.mjs` copies **all of `assets/` EXCEPT `assets/_src/`** into
`deploy/<version>/` and `deploy/latest/`. The service worker likewise never caches anything
under `/_src/`. **Rule of thumb: if a file isn't loaded by the running game, it does not
belong in a shipped subfolder — it belongs in `assets/_src/` (or `docs/`).**

| Path | Shipped? | Contents |
|------|----------|----------|
| `assets/concepts/` | ✅ | the concept sprites (one PNG per catalog id, `<id>.png`) |
| `assets/icons/` | ✅ | PWA / app icons |
| `assets/*.png` (root) | ✅ | Bluestar logos, the bunny frame sheet, score balloon, portal sheet |
| `assets/_src/` | ❌ **never** | authoring-only — see below |

## `assets/_src/` — authoring only, never shipped

- `assets.json` — the gen-image manifest (one entry per sprite; `validate-assets.mjs` reads it).
- `style.md` — the shared pixel-art style preamble fed to image generation.
- `AGENT-INSTRUCTIONS.md`, `GENERATE-WITH-CODEX.md`, `CONCEPT-IMAGE-PROMPT.md` — art-track docs.
- `new-concepts-100.json`, `new-concepts-100.manifest.json` — historical T-030 merge inputs.
- `bunny-style-ref.png` — the mascot style reference image for image generation.
- `_incomming/` — the Codex art-track inbox of raw drops (git-ignored).

## Pipeline

Sprites are generated on the Codex art track, dropped into `assets/_src/_incomming/`, then
normalised and gated:

```
node scripts/trim-sprites.mjs        # crop/pad each sprite to fill its canvas (>=85% gate)
node scripts/validate-assets.mjs     # PASS/FAIL gate: coverage, 1:1 catalog mapping, no orphans
```

Concept sprites are referenced by the catalog as `assets/concepts/<id>.png` — kept in lockstep
between `catalog.json` (source of truth) and the inline `CATALOG` in `src/index.src.html`
(`tests/catalog.test.mjs` enforces the sync).
