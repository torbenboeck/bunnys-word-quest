# Escalations

Genuinely blocking calls that are the human's to make. The loop appends a `## NEEDS-HUMAN: …`
entry here and halts ONLY when it cannot responsibly decide AND the choice is costly to reverse
or blocks all remaining work (see CLAUDE.md → "Clarification & escalation policy"). Deferrable
clarifications are NOT recorded here — they become `[PROVISIONAL]` entries in `docs/decisions.md`
and the loop continues.

<!-- RESOLVED 2026-06-11: "Codex review gate is down — out of credits". The human chose
option B — the gate now runs Claude Code headless by default (REVIEW_CMD to override);
see docs/decisions.md (HARNESS entry, 2026-06-11) and docs/codex-review-setup.md.
T-011 state at the halt is preserved in tasks.md (T-011 STATUS note). -->

## [RESOLVED 2026-06-22 — human chose Option 1: replace `sand` with LION (LØVE / LION / LÖWE), difficulty 1, all invariants kept; T-056 rewritten in tasks.md, lion.png via the Codex art track] T-056 wants 8–10 letter sandcastle words, but the game is hard-capped at 7-letter words — raise the ceiling (big engine/spec change) or pick a tier-fitting fix?

**Date:** 2026-06-22. **Blocks:** T-056 (the first and only remaining queued task).

**What T-056 asks.** Retire the `sand` concept (picture already shows a sandcastle; the word
"SAND" reads poorly against it) and replace it with **da-DK SANDSLOT (8 letters) / en-US
SANDCASTLE (10) / de-DE SANDBURG (8)** at difficulty "~d3", keeping catalog-sync + validate-assets
green.

**Why I can't just do it.** The whole game is architected around a **7-letter maximum** word, by
several mutually-reinforcing normative invariants:
- `difficultyParams.maxWordLen` tops out at **7** for every `d` (`src/index.src.html:1210`). A
  word longer than 7 can NEVER pass `eligibleConcepts` (`src/index.src.html:1521`) — it would sit
  in the catalog but never appear in any level or hangman quiz.
- `tests/catalog.test.mjs` pins, as hard assertions: `difficulty ∈ {1,4,9}` only (so "d3" is
  invalid); tier length ranges (easy 3–4, core 4–5, long **5–7**); and exact tier counts
  **52 / 76 / 52 = 180**. An 8–10 letter word breaks all three; moving `sand` out of the easy
  tier breaks the counts.
- spec/02 (tier table, Long = 5–7) and spec/04 (`maxWordLen`, board sizing) are normative and both
  cap at 7. The catalog's current longest word is exactly 7 (GITARRE) — the ceiling is real and
  uniform.
- The task is also internally inconsistent: at d3, `maxWordLen` is **4**, so "longer words → ~d3"
  is self-contradictory — evidence the task was written without the 7-letter ceiling in mind.
- This is not fixable by choosing different words either: **no** sandcastle concept fits one tier
  across all three locales (da SANDSLOT 8 / SLOT 4; en SANDCASTLE 10 / CASTLE 6; de SANDBURG 8 /
  BURG 4 — there is no common 5–7 form).

I am not weakening the test or guessing at engine surgery on the determinism-critical generation
core. Each option below is a product-direction/values call (what content a 5–9-year-old sees; how
long target words may get) that is yours, and the costly/irreversible one touches the engine + two
normative specs + the catalog test.

**Pick one (I recommend Option 1):**

1. **(Recommended) Keep all invariants — replace `sand` with a different clearly-picturable EASY
   concept** (3–4 letters across all three locales, difficulty 1). This still fixes the play-test
   complaint (retire the poor SAND picture-word) with zero engine/spec/test churn. Candidate
   easy concepts that fit all three locales (need your pick — I'll verify length/alphabet/
   single-token/no-collision): e.g. `frog` (FRØ/FROG/FROSCH — FROSCH is 6, ✗ core; skip), `cat`
   (KAT/CAT/KATZE — KATZE 5 ✗), `key` (NØGLE 5 ✗) … many obvious nouns go core/long in de-DE, so
   I'd hand you a vetted shortlist that genuinely fits 3–4 in all three before committing.

2. **Raise the word-length ceiling so SANDSLOT/SANDCASTLE/SANDBURG (and future long compounds)
   are supported.** This is a real engine+spec task: add an "extra-long" tier entry point to
   spec/02 + `catalog.test.mjs` (new `TIER_RANGE`, new count), raise `maxWordLen` (and check
   `gridSize` holds a 10-cell single-word path) in spec/04 + `difficultyParams`, re-run the BFS-
   oracle sweep for solvability/agreement, and possibly refreeze fixtures. Also a content call:
   is a 10-letter SANDCASTLE age-appropriate for ~5-year-olds at the bottom of the curve? If you
   want this, I'd split it into its own task ahead of T-056.

3. **Keep the concept id and word "SAND", fix only the picture** — re-prompt `sand.png` (and the
   `assets/_src/assets.json` entry) to read unambiguously as plain sand (a sandy patch / pail of
   sand), so SAND matches its image. Smallest change; keeps the easy/d1 tier intact; needs the
   Codex art track to regenerate the sprite.

Reply with the option number (and for Option 1, say "pick from a shortlist" and I'll propose
vetted easy concepts). I've halted the loop here per CLAUDE.md; no code or catalog changes were
made.
