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

## NEEDS-HUMAN: T-056 — `lion` already exists in the catalog (at difficulty 4). Which way do we replace `sand`?

**Blocking fact (discovered 2026-06-22 while implementing T-056).** The resolution above says
"add a `lion` concept at difficulty 1 (LØVE / LION / LÖWE)". But **`lion` is already a concept** —
it has been in the catalog since T-006 — at **difficulty 4**, with the *exact* same words
(da-DK "LØVE" / en-US "LION" / de-DE "LÖWE"). The catalog currently passes `catalog.test.mjs`
at **180 concepts, tier counts 52/76/52** *with* `sand` at d1 **and** `lion` at d4.

So the task as written is **unsatisfiable**:
- I cannot "add a `lion` concept" — a second `lion` violates the unique-id rule (`catalog.test.mjs`
  fails), and there is no point duplicating a picture-word the game already teaches.
- Removing `sand` drops the easy tier from 52 → 51, so **some brand-new concept must be introduced**
  to keep 52/76/52 — but the human's chosen replacement (`lion`) is the one thing that *isn't*
  available, because the child already meets a lion in the core tier.

This is a **user-facing content decision** (which vocabulary word/picture a child learns) that the
human reserved — and it is the **last queued task**, so the loop cannot reach DONE without it.
Hence the halt rather than a provisional pick. **Pick one:**

- **Option A — Promote the existing `lion` to easy + add one new core word.** Move `lion` from
  difficulty 4 → 1 (it's only 4 letters, a natural easy word) and **remove `sand`** → easy tier
  stays 52. To keep the core tier at 76, **add one new difficulty-4 (4–5 letter, all three
  locales) concept** of your choosing (new `*.png` from the Codex art track). Honors the
  "lion as an easy word" intent; cost = you pick + Codex draws **one new core concept**.

- **Option B — Keep `lion` at d4; replace `sand` with a *different* new easy concept (RECOMMENDED).**
  Leave `lion` where it is and swap `sand` for a brand-new **difficulty-1 (3–4 letters in
  da-DK/en-US/de-DE)** picture-word you choose. This matches the task's original "remove one d1,
  add one d1" shape exactly and needs only **one** new sprite. Defensible 3–4-letter candidates that
  fit all three locales and aren't already in the catalog (please confirm or override): `ball`
  (BOLD/BALL/BALL), `tree` (TRÆ/TREE/BAUM), `car` (BIL/CAR/AUTO), `dog` (HUND/DOG/HUND). **Tell me
  which word** and I'll wire it (catalog.json + inline CATALOG + assets.json `"pending": true`),
  with art from the Codex track.

- **Option C — Remove `sand` with no replacement.** Easy tier becomes 51, total 179. This requires
  editing the pinned counts in `catalog.test.mjs` (52→51, 180→179). The task explicitly says *do
  NOT weaken that test*, so I will not take this without your say-so.

**Why this is your call, not mine:** A and B both introduce a new word a child will learn (and new
art), and B in particular is a pure vocabulary/content pick; the human already exercised this exact
decision once (choosing lion). Reversing a shipped concept later means retiring it + its generated
sprite (non-trivial), so I'm not guessing. **No code/catalog/art changed in this iteration** — the
working tree is untouched apart from this escalation note.

_(The heading above is intentionally an active `## NEEDS-HUMAN` entry — it is the halt signal. When
resolved, convert it to an HTML comment like the entries above so the loop's `## `-heading gate clears.)_
