# Bunny's Word Quest — Plan

A calm pixel-art grid game: the bunny walks an 8-direction path across a letter grid to
spell target words shown as pictures. Sequel to Bunny's Math Quest; **forked** from its
proven architecture (single built HTML, DOM-free engine + BFS oracle, trilingual dict-sync,
local-only review-gated Ralph loop).

## Goal (what "done" means for v1)
A playable, mobile-first, trilingual (da/en/de) word game with procedurally generated,
deterministic levels across three modes (Campaign / Preset / Random), a hangman-style
picture quiz, and a 5-word help flow — built and verified end to end, art placeholders
acceptable until the pixel-art set is frozen.

## Build order (phases)
1. **Harness bootstrap.** Copy the autonomous harness into the repo: `build.mjs`,
   `scripts/ralph.*`, `.claude/hooks/*`, `scripts/codex-review.sh`, `scripts/gen-image.mjs`,
   `scripts/validate-assets.mjs`, test scaffolding. Confirm `smoke-perms` passes.
2. **Engine core (DOM-free, between anchors).** `WordGrid` model; `solveLevel` (BFS oracle
   that verifies the chained route spells every word in order within `maxMoves`);
   `generateCore`/`genLevel` (construct-and-verify, deterministic per `(d, seed, locale)`).
   Unit-test against an oracle file before any UI.
3. **Content catalog + i18n.** Concept catalog (`concept → {image, da, en, de, difficulty}`)
   + dict-sync. Curate an initial set of concepts unambiguous in all three languages.
4. **Presentation layer.** Board render, bunny sprite + movement (8-dir, tap/arrows), active
   picture cue, word-progress feedback, win/lose, level picker. Reuse math-game CSS/feel.
5. **Modes.** Campaign (d=1..∞, unlock + memory), Preset (grid 1..36), Random (d ≥ min).
6. **Quiz + help.** Hangman picture quiz (mask letters, fill in). Help button = guided 5-word flow.
7. **Art pass.** Freeze bunny style (from math game), write the ChatGPT pixel-art prompt file,
   generate concept sprites via the asset pipeline, validate.
8. **Polish + deploy.** Difficulty tuning, mobile pass, `deploy/<version>/`.

## Key decisions (see spec/ for detail)
- `[DECISION]` Fork the math codebase; no shared library until both games are real.
- `[DECISION]` Full letter grid (supersedes the early "mixed board" sketch): every cell carries
  a letter except the single empty start cell and any walls + (later) teleporters.
- `[DECISION]` One continuous gap-free chained route; words are contiguous 8-dir sub-paths,
  back-to-back; a step is legal only onto the next needed letter; stepping back undoes.
- `[DECISION]` Image is shared across locales; the puzzle is generated **per locale** (word length differs).
- `[DECISION]` Difficulty scales on word count + board size; targets stay child-readable.
- **No `[OPEN]` items remain** — the spec is feature-complete; Ralph can run the queue end to end.

## Test strategy
Mirror the math game: build-time/headless solver verification over generated levels
(all solvable, route within budget, no stranded letters, deterministic), dict-sync test,
and Playwright e2e over the built HTML. All green before `DONE`.
