# Verification — Bunny's Word Quest

Acceptance criteria for v1. `/verify` runs each `Check`, updates `Status` and `Last output`.
**The DONE signal:** when every criterion passes, the last non-empty line of this file is the
literal `DONE`. It is intentionally absent now — the project is not built yet.

## Acceptance criteria

| # | Criterion | Check | Status | Last output |
|---|-----------|-------|--------|-------------|
| 1 | Repo builds: `npm run build` emits `index.html` | `npm run build` | ✅ | build: wrote index.html v0.3.0 (102.4 kB) — css 11452b, js 85478b obfuscated |
| 2 | Engine unit tests pass (solver, generator, grid) | `cd tests && node --test` | ✅ | # tests 253 / # pass 253 / # fail 0 |
| 3 | Every generated level is solvable as one chained route within maxMoves | `cd tests && node engine-playthrough.mjs` | ✅ | engine-playthrough: 360 levels (d=1..24 x 3 locales x 5 seeds) — 0 problem(s) |
| 4 | Generation is deterministic per (d, seed, locale) | `cd tests && node --test` | ✅ | # tests 253 / # pass 253 / # fail 0 |
| 5 | No stranded letters / unreachable word cells | `cd tests && node --test` | ✅ | # tests 253 / # pass 253 / # fail 0 |
| 6 | Trilingual dict-sync holds (INLINE_DICTS ⇄ dict-*.md) | `cd tests && node --test` | ✅ | # tests 253 / # pass 253 / # fail 0 |
| 7 | Concept catalog: every concept has image + da/en/de + difficulty | `cd tests && node --test` | ✅ | # tests 253 / # pass 253 / # fail 0 |
| 8 | e2e: play a campaign level to win in the built HTML | `cd tests && node e2e-play.mjs` | ✅ | PLAY PROBLEMS: 0 |
| 9 | e2e: hangman quiz + help flow work | `cd tests && node e2e-features.mjs` | ✅ | FEATURE PROBLEMS: 0 |
| 10 | Mobile viewports + touch | `cd tests && node e2e-mobile.mjs` | ✅ | MOBILE PROBLEMS: 0 |
| 11 | Art assets validate against the manifest | `node scripts/validate-assets.mjs` | ✅ | validate-assets: 160 entries, 0 failures, 1 warnings. |
| 12 | Per-locale store name in title + manifest (da/en/de) | `cd tests && node --test` | ✅ | # tests 253 / # pass 253 / # fail 0 |
| 13 | Pixel-art look + difficulty feel are good (age-appropriate) | `manual` | ⏸ | awaiting human play-test of v0.3.0 round-2 fixes (never auto-flips) |

Rows 1–12 are objective and the loop drives them green. Row 13 is human-gated (yours/mentor's)
and never auto-flips to DONE.

## Run summary

_(appended by /verify on each run)_

## Run — 2026-06-12 17:43
- Passing: 12
- Failing: 0
- Skipped: 1
- Failures: (none)
- Note: row 13 is the human gate (verification.md: "never auto-flips to DONE"). All
  queued tasks T-001..T-016 are done; once you've play-tested look & difficulty and
  marked row 13 ✅, re-run /verify to write the DONE signal.

## Run — 2026-06-12 23:58
- Passing: 12
- Failing: 0
- Skipped: 1
- Failures: (none)
- Note: all round-2 play-test tasks landed and deployed — T-018 (dark-sprite backdrop,
  v0.1.1), T-022 (first deploy cut), T-020 (rules every boot + opt-out, v0.2.0),
  T-021 (splash first-paint fix + 2.8s hold, v0.2.1), T-019 (fresh help rounds +
  word reveal, v0.3.0). The 1 validate-assets warning is the intended T-018 dark-art
  advisory for hat.png (warn-not-fail). Play-test `deploy/latest/index.html` (v0.3.0);
  when row 13 is marked ✅, re-run /verify to write the DONE signal.
