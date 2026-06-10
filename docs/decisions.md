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
