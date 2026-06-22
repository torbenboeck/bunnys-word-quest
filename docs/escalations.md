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

<!-- RESOLVED 2026-06-22: T-056 — replacing the poor "sand" easy concept. Two false starts are in
git history: (1) "sandcastle" words (8-10 letters) exceed the hard 7-letter cap; (2) the chosen
"lion" already exists at difficulty 4. FINAL human decision (Option B): retire `sand` and add a
NEW difficulty-1 concept `hen` (da-DK "HØNE" / en-US "HEN" / de-DE "HUHN", verified not already in
the catalog). `lion` stays at d4. All invariants kept (7-letter cap, difficulty in {1,4,9}, tier
counts 52/76/52). T-056 in tasks.md rewritten accordingly; new art hen.png comes from the Codex
art track. -->
