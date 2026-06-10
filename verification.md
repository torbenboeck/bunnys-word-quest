# Verification — Bunny's Word Quest

Acceptance criteria for v1. `/verify` runs each `Check`, updates `Status` and `Last output`.
**The DONE signal:** when every criterion passes, the last non-empty line of this file is the
literal `DONE`. It is intentionally absent now — the project is not built yet.

## Acceptance criteria

| # | Criterion | Check | Status | Last output |
|---|-----------|-------|--------|-------------|
| 1 | Repo builds: `npm run build` emits `index.html` | `npm run build` |   |   |
| 2 | Engine unit tests pass (solver, generator, grid) | `cd tests && node --test` |   |   |
| 3 | Every generated level is solvable as one chained route within maxMoves | `cd tests && node engine-playthrough.mjs` |   |   |
| 4 | Generation is deterministic per (d, seed, locale) | `cd tests && node --test` |   |   |
| 5 | No stranded letters / unreachable word cells | `cd tests && node --test` |   |   |
| 6 | Trilingual dict-sync holds (INLINE_DICTS ⇄ dict-*.md) | `cd tests && node --test` |   |   |
| 7 | Concept catalog: every concept has image + da/en/de + difficulty | `cd tests && node --test` |   |   |
| 8 | e2e: play a campaign level to win in the built HTML | `cd tests && node e2e-play.mjs` |   |   |
| 9 | e2e: hangman quiz + help flow work | `cd tests && node e2e-features.mjs` |   |   |
| 10 | Mobile viewports + touch | `cd tests && node e2e-mobile.mjs` |   |   |
| 11 | Art assets validate against the manifest | `node scripts/validate-assets.mjs` |   |   |
| 12 | Per-locale store name in title + manifest (da/en/de) | `cd tests && node --test` |   |   |
| 13 | Pixel-art look + difficulty feel are good (age-appropriate) | `manual` |   |   |

Rows 1–12 are objective and the loop drives them green. Row 13 is human-gated (yours/mentor's)
and never auto-flips to DONE.

## Run summary

_(appended by /verify on each run)_

NOT DONE — v1 not yet built.
