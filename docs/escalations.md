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

<!-- RESOLVED 2026-06-22: T-056 — "sandcastle words (8-10 letters) exceed the game's hard
7-letter cap (the easy/d1 tier caps at 4), and no short sandcastle form fits all three locales."
The human chose Option 1: replace the `sand` concept with LION (da-DK LOVE-with-slash-O "LØVE" /
en-US "LION" / de-DE "LÖWE", 4 letters, difficulty 1), keeping ALL invariants (7-letter cap,
difficulty in {1,4,9}, tier counts 52/76/52). T-056 in tasks.md was rewritten accordingly; new
art lion.png comes from the Codex art track. No ceiling change. The full original escalation text
is preserved in git history. -->
