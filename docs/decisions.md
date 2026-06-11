# Decisions log

One-liners for calls the loop made itself (per CLAUDE.md: decide trivia locally, log here).
Provisional calls the loop makes under spec silence/contradiction are tagged `[PROVISIONAL]`
/ `[REVISIT]` so the human can scan them later (grep `[REVISIT]`).

- **T-003 [RESOLVED by human]** Cross-word letter-cell reuse → **Option A: reuse allowed at
  runtime.** The oracle/runtime tracks visited cells for the current word only (matches the
  `spec/03` state tuple and the forgiving UX — a correct-letter tile never refuses the bunny);
  "distinct letter cells across words" is a generator *placement* guarantee, not a movement
  rule. Spec amended (`spec/01-mechanics.md`, `spec/oracle/README.md`); the existing T-003
  implementation already matches, so re-run the Codex gate and continue. (This is the kind of
  call that should have been made [PROVISIONAL] and deferred rather than halting — policy
  updated accordingly in CLAUDE.md + run-supervised.sh.)

- **T-004 [PROVISIONAL]** `levels.json` may contain explicitly marked **non-shippable
  oracle-behaviour pins** (e.g. an unsolvable walled board freezing the failure contract
  `solvable:false / minMoves:-1 / wordPaths:[]`, and the Option-A cross-word-reuse case).
  Rationale: spec/03 types the frozen expectation as `{solvable, minMoves, wordPaths}` —
  `solvable` would be vacuous if every case had to be solvable — and the generator's
  verify step needs the rejection contract pinned. Codex cycle 1 read README L5
  ("solvable === true") as binding for ALL serialized levels; resolved by scoping L5–L8
  to shippable levels in `spec/oracle/README.md` and adding a machine-readable
  `oracleBehaviourPin: true` flag that the loader test enforces (every unflagged case
  MUST satisfy L5). Rejected alternative: dropping negative cases entirely — would leave
  the solver's failure contract untested and drift-prone. Reverse by deleting the flag +
  README paragraph. Note: Codex's sub-claim that headroom (`maxMoves > minMoves`)
  violates L5 was a misreading — L5 says `minMoves ≤ maxMoves` ([DECISION-C]).
- **T-004** Codex cycle 1 also caught committed-artifact churn: `npm run build` (run as
  the green gate) rewrites `index.html` nondeterministically (obfuscator) even when
  `src/index.src.html` is unchanged. Reverted via `git checkout -- index.html`; rule of
  thumb logged: only commit a rebuilt `index.html` when the source actually changed.
- **T-001** `pre_tool_write.sh` blocked ALL in-repo absolute-path writes on Windows: the
  harness JSON-escapes backslashes in `file_path` (`D:\\...`), and `tr '\\' '/'` turned
  them into `//`, breaking the prefix match against the project root. Fixed by squeezing
  runs of `/` (plus normalising the root the same way), and added a `..`-traversal block
  since the squeeze makes prefix containment the only barrier. This *strengthens* the
  fail-closed hook (it was blocking legitimate writes, and UNC/traversal forms were
  unchecked); regression cases added to `scripts/smoke-perms.sh`. Template upstream has
  the same bug — fix there is out of scope (local-only repo).
- **T-001** Codex review cycle 1 caught that the squeeze could disguise a UNC path
  (`//d/...` → `/d/...`) as in-repo. Fixed: a leading double separator (after `\`→`/`
  mapping, before squeezing) is blocked outright as UNC/network; smoke cases added.
- **T-001** `.gitignore` taken from Bunny's Math Quest (closest match: Node test/build
  pipeline, logs/, Claude transient state) rather than the leaner template version.
- **T-002** `maxMoves` (listed in the task's field enumeration) is defined as the BFS
  oracle's search bound + generation sanity cap (`minMoves ≤ maxMoves`), NOT a fail
  threshold — the only reading consistent with the forgiving model `[DECISION-C]`
  (spec/01: "no move budget that fails the level"). Documented in `spec/oracle/README.md`.
- **T-002** Schema sanity bounds not literally in the spec: grid floor 3 (geometric
  minimum for a 3-letter word + floor start; cap 12 is the binding one), `words`
  maxItems 6 (mirrors the spec/04 schedule top, moves with T-012 tuning), word length
  3–7 (binding catalog tier table, spec/02), seed = uint32. Examples use plausible
  catalog content (sun/cat/hat/bear); the binding catalog lands in T-006.
- **T-002** Codex cycle 2 caught that `schemaVersion: 1` admitted non-empty
  `teleporters`, contradicting `[DECISION-T]` (v1 levels contain none). Fixed:
  `maxItems: 0` on the v1 schema; the pair shape stays pinned at
  `#/$defs/teleporterPair` (teleporter-ready engine), v2 bumps `schemaVersion`
  and lifts the cap. Tests now assert rejection instead of blessing the shape.
- **T-003** A floor step taken mid-word RESETS the current word attempt (matched/visited
  cleared, no other cost). Derived, not guessed: spec/01 requires each word be "a
  contiguous sequence of adjacent letter cells", `[DECISION-A]` makes floor always
  walkable, and `[DECISION-C]` forbids any penalty — reset is the only reading that
  satisfies all three. Pinned by `applyStep` tests.
- **T-003** Oracle and runtime share ONE pure transition: `solveLevel` is a layered BFS
  over the same `applyStep` the runtime `move()` (T-007) will call — agreement by
  construction, plus a replay test that drives the oracle's optimal route back through
  `applyStep`. `solveLevel` additionally returns `route` (full cell walk) beyond the
  spec's four fields (additive; powers that replay test) and `minMoves: -1` when
  unsolvable (spec types minMoves as int).
- **T-003** Codex cycle 1 (a) caught that `applyStep` accepted non-unit `(dr, dc)` —
  fixed with a guard in the shared transition itself (one cell per step, 8 dirs,
  spec/01) + tests. (b) flagged cross-word letter-cell reuse as spec-violating; after
  cycle 2 stood firm this was recognised as a genuine conflict between two binding
  spec passages (spec/01:31 "distinct letter cells across words" vs spec/03's oracle
  state tuple with current-word memory only) and ESCALATED — see
  `docs/escalations.md` (NEEDS-HUMAN, T-003). Not decided locally because the rule
  bakes into T-004's frozen oracle cases, T-005 and T-007.
- **T-003** Pre-T-006 there are no dictionaries, so the boot stub's only user-visible
  output beyond the app name is a language-neutral glyph (✓/✗ engine self-check in the
  built artifact); localised copy arrives with INLINE_DICTS in T-006.
- **T-003** `build.mjs` rebranded from the math game (BWQ_VERSION, word-quest SEO/meta,
  RESERVED trimmed to `BWQ_VERSION` until the runtime window API exists in T-007).
- **T-003** Codex cycle 3 (post-resolution) caught that the `LOOP_PROMPT` in
  `scripts/run-supervised.sh` still opened with the old "escalate rather than guess"
  instruction, contradicting the provisional-decision-first policy added to CLAUDE.md.
  Fixed: the prompt now points at that policy (log `[PROVISIONAL]` and continue). Cycle 4
  PASS.
- **T-002** Schema validation in tests is a hand-rolled whitelist-subset validator
  (`tests/lib/schema-validator.mjs`) rather than an `ajv` devDependency — keeps the
  test suite zero-dep (Node 16 `node --test`), and unknown schema keywords THROW so
  the subset can't be outgrown silently. Negative-mutation tests pin the constraints.
