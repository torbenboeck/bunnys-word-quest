# Adversarial review — on the codebase, no PR

This template runs **an independent adversarial reviewer directly against the
codebase** (working tree / local diff), not against a GitHub pull request. The
review is the gate in `/ship`: a deterministic `VERDICT: PASS` is required before
any local commit. The default reviewer is **Claude Code headless** (`claude -p`);
OpenAI Codex remains supported as an opt-in override.

## Why review the codebase instead of a PR

- No GitHub in this template (by design — local-only to start).
- The valuable property of PR review is an **independent reviewer in a fresh
  context** that sees only the change and the criteria. You get that from a fresh
  headless reviewer reading the local diff just as well as from a PR — without the
  remote. (A fresh `claude -p` process shares no conversation state with the worker
  session, so the independence property holds even when both are Claude.)

## The contract `/ship` relies on

The reviewer must end its reply with **exactly one** final line:

```
VERDICT: PASS
```

or

```
VERDICT: FAIL
1. <blocking item>
2. <blocking item>
```

Missing or ambiguous verdict ⇒ treated as **FAIL**. The reviewer runs **read-only**
— it reviews, it never edits.

## The contract (fail closed)

The verdict is **PASS only if all of these hold**, and FAIL otherwise:

1. the reviewer exited 0;
2. exactly one line of its final message starts with `VERDICT:`;
3. that line is exactly `VERDICT: PASS` or `VERDICT: FAIL` (no suffix such as "PASS with …");
4. a PASS is the last non-empty line; a FAIL may be followed by its numbered blocking items.

`--base <ref>` must resolve to a commit, and any other argument is an error. Both abort with
FAIL **before** the reviewer runs. A failed git capture, a missing reviewer CLI or a log that
cannot be redacted also ends in FAIL. `tests/codex-review.test.mjs` drives the real script with
a fake reviewer (`tests/fixtures/fake-reviewer.mjs`) and a temp `REVIEW_LOG_DIR` through each case.

## The log: header + final message only

`docs/reviews/<timestamp>.md` holds a short header (timestamp, base, reviewer command and its
exit code) plus the reviewer's **final message**, never its transcript. Codex prints every
loaded skill, instruction file and command it ran, which is private, and the repo is public.
The script exports `REVIEW_LAST_MESSAGE_FILE`. For a `REVIEW_CMD` starting with `codex exec`
it inserts `--output-last-message "$REVIEW_LAST_MESSAGE_FILE"` itself. If that file stays
empty, stdout is taken as the final message (`claude -p` prints only that). User-profile paths
are redacted at the source (`scripts/personal-paths.mjs`), and `docs/reviews/` is **not**
exempt from the personal-path scan in `tests/android.test.mjs`.

`scripts/codex-review.sh`, `scripts/personal-paths.mjs` and `tests/codex-review.test.mjs`
are shared with Bunny's Math Quest. Keep them in step with its `main`.

## Wiring the reviewer

`scripts/codex-review.sh` is a thin wrapper. It builds the prompt + captures the
diff, then pipes both on stdin to the reviewer command, and parses the final
`VERDICT:` line.

**Default (no setup needed): Claude Code headless.** With nothing configured the
script runs:

```bash
claude -p --disallowedTools "Write,Edit,NotebookEdit,Bash,Task"
```

`claude -p` reads the prompt from stdin; `--disallowedTools` keeps the reviewer
read-only (Read/Grep stay available for context). Prerequisite: `claude` on PATH and
authenticated. Quick check (should print a VERDICT line):

```bash
echo "Reply with exactly one line: VERDICT: PASS" | claude -p --disallowedTools "Write,Edit,NotebookEdit,Bash,Task"
```

**Override: any reviewer honoring the VERDICT contract.** Set `REVIEW_CMD`. The
legacy name `CODEX_REVIEW_CMD` is deliberately **ignored** — it lingers in shell
profiles from the Codex era and would silently re-route the gate to a reviewer
that may be dead (out of credits). Example, OpenAI Codex:

```bash
# OpenAI Codex CLI — read the prompt from stdin (the trailing `-`).
# `codex exec` is non-interactive and read-only by default; --sandbox is explicit.
export REVIEW_CMD='codex exec --sandbox read-only -'
# If your codex version rejects --sandbox: export REVIEW_CMD='codex exec -'
```
Prerequisite for Codex: installed and authenticated (`codex login`, or
`OPENAI_API_KEY` set) with credits available.

Then `/ship` step 4 just runs `bash scripts/codex-review.sh`. The review is saved to
`docs/reviews/<timestamp>.md` for auditability.

## What to tell the reviewer to focus on

Point Codex at correctness hot-spots and the project's stated invariants
(`CLAUDE.md`, `spec/`). Ask it to take the **strictest reasonable reading** of any
ambiguous invariant, verify that **tests actually cover** the change, and look for
regressions, security holes, and edge cases. Prefer **positive** invariant
formulations in your spec so the strict reading and the intended reading coincide.

## Escalation rules (in `/ship`)

- One auto-fix + re-review cycle per set of findings; then escalate.
- A new, distinct issue on re-review resets the cycle (cap: 3 distinct issues).
- A **spec/design** question (not a bug) ⇒ pause and ask the user.
- A **user contradiction** across turns ⇒ surface and ask which supersedes.
