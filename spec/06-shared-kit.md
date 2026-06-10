# 06 — Shared kit with Bunny's Math Quest (deliberately deferred)

The user's instinct is right: bug-fixes in one game are often relevant to the other, because
there is genuine shared surface. But the two games' **domain logic diverges hard** (number
transformation vs word-path spelling), and the math game is mature and shipping. Premature
abstraction would couple two products and risk destabilising a working one.

## Decision
`[DECISION]` **Fork first; extract later (rule of three).** Build Bunny's Word Quest as a fork.
Let the genuinely-shared seams reveal themselves once both games are real, then extract only
the game-agnostic core into a kit both games **inline at build time** (so each still ships as
one self-contained HTML file). In the meantime, copy applicable fixes by hand — a small, known
cost.

## Candidate shared core (extract only when proven duplicated)
- Build pipeline (`build.mjs`: minify + obfuscate + inject version + engine-anchor extraction).
- Trilingual dict-sync test + i18n loader (`setLanguage`, `t`).
- `localStorage` migration helper.
- Grid model + **parameterised movement** (4-dir for math, 8-dir for words — same primitive).
- Sprite + score-badge renderer (snap-not-glide; the straddle lesson).
- BFS-solver scaffolding + the construct-and-verify generator skeleton.

## Explicitly NOT shared
- Win/lose rules, operator vs letter semantics, the concept catalog, level/word generators,
  mode definitions, and all content.

## Mechanism (when the time comes)
A monorepo `packages/bunny-kit` consumed by both, or a git submodule; either way the kit is
**inlined by each game's `build.mjs`**, preserving the single-file deploy artifact and the
local-only model. Versions pinned; a kit change is a deliberate, reviewed bump in each game.
