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
