# 00 — Overview (normative)

**Bunny's Word Quest** is a calm, mobile-first pixel-art grid game for early readers. The
player controls a bunny that walks across a grid of letters to **spell target words**, where
each target is shown as a **picture** (a lamp, a kangaroo, a hat…). It is the sequel to
**Bunny's Math Quest** and is forked from its architecture.

## The core loop (one sentence)
A picture appears; the bunny walks an 8-direction path over adjacent letter cells to spell
that word; on completion the next picture appears and the bunny continues **from where it
stands** to the next word — until the level's whole word chain is spelled.

## What carries over from Bunny's Math Quest
- One self-contained, built + obfuscated HTML file; `src/index.src.html` is the only source.
- A **DOM-free engine** between anchors: a BFS **oracle** (`solveLevel`) and a deterministic
  **construct-and-verify generator** (`generateCore`/`genLevel`).
- **Trilingual** (da-DK default, en-US, de-DE) with mandatory dict-sync.
- Mobile-first input, `localStorage` progress with a migration chain, three play modes.

## What is genuinely new
- The "transformation" is **spelling**, not arithmetic: cells carry letters, not operators.
- The solution is **one continuous chained route** through several words, not a single target.
- **Content is language-specific.** A shared *picture* maps to different words per locale
  (hat / hat / Hut), so the generated puzzle differs per locale even though the image is shared.
- A **hangman-style picture quiz**, which also powers the **Help flow** (a short series of
  practice rounds behind the lightbulb icon — `05-modes-and-ui.md` [DECISION-H]).

## Normative vs informative
Prose in `spec/` is binding. `[DECISION]` marks a resolved choice (with rationale).
**This spec is feature-complete for v1: there are no `[OPEN]` items** — every design choice is
resolved, so the Ralph loop can run the `tasks.md` queue end to end without stopping to ask.
If a genuine ambiguity surfaces mid-build, escalate per `CLAUDE.md` rather than guessing.
(Teleporters are explicitly deferred to v2 — fully specified as out-of-scope, not open.)

## Document map
- `01-mechanics.md` — board, movement, the chained route, win/lose, walls, teleporters.
- `02-content-catalog.md` — the concept catalog, i18n, and curation rules.
- `03-generation.md` — the generator + the BFS oracle contract.
- `04-difficulty.md` — the two difficulty axes and their schedule.
- `05-modes-and-ui.md` — Campaign/Preset/Random, the quiz, the help flow, mobile.
- `06-shared-kit.md` — the future shared-core extraction (deliberately deferred).
