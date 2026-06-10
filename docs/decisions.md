# Decisions log

One-liners for calls the loop made itself (per CLAUDE.md: decide trivia locally, log here).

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
- **T-002** Schema validation in tests is a hand-rolled whitelist-subset validator
  (`tests/lib/schema-validator.mjs`) rather than an `ajv` devDependency — keeps the
  test suite zero-dep (Node 16 `node --test`), and unknown schema keywords THROW so
  the subset can't be outgrown silently. Negative-mutation tests pin the constraints.
