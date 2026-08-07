# Verification — Bunny's Word Quest

Acceptance criteria for v1. `/verify` runs each `Check`, updates `Status` and `Last output`.
**The DONE signal:** when every criterion passes, the last non-empty line of this file is the
literal `DONE`. It is intentionally absent now — the project is not built yet.

## Acceptance criteria

| # | Criterion | Check | Status | Last output |
|---|-----------|-------|--------|-------------|
| 1 | Repo builds: `npm run build` emits `index.html` | `npm run build` | ✅ | build: wrote index.html v0.18.0 (166.7 kB) — css 15920b, js 138813b obfuscated |
| 2 | Engine unit tests pass (solver, generator, grid) | `cd tests && node --test` | ✅ | 19 test files pass, 0 fail (# fail 0) |
| 3 | Every generated level is solvable as one chained route within maxMoves | `cd tests && node engine-playthrough.mjs` | ✅ | engine-playthrough: 360 levels (d=1..24 x 3 locales x 5 seeds) — 0 problem(s) |
| 4 | Generation is deterministic per (d, seed, locale) | `cd tests && node --test` | ✅ | 19 test files pass, 0 fail (# fail 0) |
| 5 | No stranded letters / unreachable word cells | `cd tests && node --test` | ✅ | 19 test files pass, 0 fail (# fail 0) |
| 6 | Trilingual dict-sync holds (INLINE_DICTS ⇄ dict-*.md) | `cd tests && node --test` | ✅ | 19 test files pass, 0 fail (# fail 0) |
| 7 | Concept catalog: every concept has image + da/en/de + difficulty | `cd tests && node --test` | ✅ | 19 test files pass, 0 fail (# fail 0) |
| 8 | e2e: play a campaign level to win in the built HTML | `cd tests && node e2e-play.mjs` | ✅ | PLAY PROBLEMS: 0 |
| 9 | e2e: hangman quiz + help flow work | `cd tests && node e2e-features.mjs` | ✅ | FEATURE PROBLEMS: 0 |
| 10 | Mobile viewports + touch | `cd tests && node e2e-mobile.mjs` | ✅ | MOBILE PROBLEMS: 0 |
| 11 | Art assets validate against the manifest | `node scripts/validate-assets.mjs` | ✅ | validate-assets: 360 entries, 0 failures, 3 warnings. |
| 12 | Per-locale store name in title + manifest (da/en/de) | `cd tests && node --test` | ✅ | 19 test files pass, 0 fail (# fail 0) |
| 13 | Pixel-art look + difficulty feel are good (age-appropriate) | `manual` | ✅ | awaiting human play-test (never auto-flips); v0.18.0, all 180 concept sprites present (0 pending, 3 dark advisories) |
| 14 | Wide/landscape + edge-to-edge: nothing clipped, everything reachable | `cd tests && node e2e-landscape.mjs` | ✅ | LANDSCAPE PROBLEMS: 0 |

Rows 1–12 and 14 are objective and the loop drives them green. Row 13 is human-gated
(yours/mentor's) and never auto-flips to DONE.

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

## Run — 2026-06-16 (refresh)
- Passing: 12
- Failing: 0
- Skipped: 1
- Failures: (none)
- Note: refreshed stale rows to current state — build v0.4.0, unit suite grown
  253 → 285 (all green), engine sweep 360/0, all three e2e suites 0 problems,
  validate-assets 360 entries / 0 failures / 172 warnings (= pending 100-concept
  sprites still on the Codex art track + 1 T-018 hat.png dark advisory; all
  warn-not-fail). Task queue drained (T-001..T-033 all Done); the T-033 art-auto-commit
  routine committed one freshly-deposited Codex sprite this iteration (`knee.png`,
  trim→validate green, art-only explicit-path commit) and reverted an obfuscation-churn-only
  `index.html` (src unchanged); the warning count fell 174 → 172 as `knee.png` landed. Row 13
  is the human play-test gate — left ⏸ (no answer this run; never auto-flips). No DONE
  signal written. Play-test `deploy/latest/index.html` (v0.4.0); mark row 13 ✅ and
  re-run /verify to write DONE.

## Run — 2026-06-17 (T-036 landed)
- Passing: 12
- Failing: 0
- Skipped: 1
- Failures: (none)
- Note: T-036 landed — the lightbulb is now a hangman GATE to the in-level board hint
  (solve → earned hint via `hintCells` from live state, incl. mid-word; close-unsolved →
  calm board). Build v0.5.0, all 15 unit files green, engine sweep 360/0, all 3 e2e suites
  0 problems (e2e-features hardened against a pre-existing pending-sprite flake — 6
  consecutive green), validate-assets 360 entries / 0 failures / 3 dark-sprite advisories.
  Row 13 stays the human play-test gate (⏸, never auto-flips). No DONE signal written.
  Continuous-deploy still DEFERRED to T-034 (deploy area unscripted). Tasks remaining:
  T-037, T-038, T-034.

## Run — 2026-06-18 (T-034 landed, v0.6.0)
- Passing: 12
- Failing: 0
- Skipped: 1
- Failures: (none)
- Note: T-034 landed — Bunny-series conventions alignment. One-tree asset layout
  (`art/` retired → runtime sprites at `assets/concepts/`, authoring at `assets/_src/`),
  new `scripts/deploy.mjs` (ships `assets/` minus `_src/`), local branch `master` → `main`
  (remote/Cloudflare switch is a documented human follow-up — the loop never pushes).
  Gates green: `node --test` 15/15 test files (0 fail), build v0.6.0, validate-assets
  360 entries / 0 failures / 3 dark-sprite advisories (0 pending — all 180 sprites present),
  engine sweep 360/0, all 3 e2e suites 0 problems (browser loads sprites from the new
  `assets/concepts/` path with no page errors). Adversarial review PASS (cycle 2).
  **Task queue fully drained (T-001..T-038 all Done).** Cut the continuous-deploy release
  v0.6.0 via `deploy.mjs` (`deploy/latest/` re-cut clean). Row 13 stays the human play-test
  gate (⏸, never auto-flips) — **no DONE signal written**. Play-test `deploy/latest/index.html`
  (v0.6.0); mark row 13 ✅ and re-run /verify to write DONE.

## Run — 2026-06-18 (T-040 landed, v0.8.0)
- Passing: 12
- Failing: 0
- Skipped: 1
- Failures: (none)
- Note: T-040 landed — Cloudflare Pages continuous deployment. New `_headers` at the repo
  root (CF Pages syntax; mirrors math-quest's `netlify.toml`): Content-Type + `max-age=0,
  must-revalidate` for `/index.html` (text/html), `/service-worker.js` (text/javascript) and a
  wildcard `/manifest-*.webmanifest` (application/manifest+json) covering all three locale
  manifests. `scripts/deploy.mjs` now ships `_headers` into `deploy/<version>/` + `deploy/latest/`
  (the clean CF Pages publish dir — `src/` + `assets/_src/` never leak) with a post-copy presence
  assertion; runnable-set definition exported (`rootRuntimeFiles`/`assetFilter`) and `main()`
  guarded so the new `tests/deploy.test.mjs` imports it side-effect-free. One-time human CF setup
  documented in `docs/cloudflare-pages-setup.md`. Gates green: `node --test` 17/17 test files
  (0 fail), build v0.8.0, validate-assets 360 entries / 0 failures / 3 dark-sprite advisories
  (0 pending), engine sweep 360/0, all 3 e2e suites 0 problems. Adversarial review PASS (cycle 1,
  no actionable findings). **Task queue fully drained (T-001..T-040 all Done).** Cut the
  continuous-deploy release v0.8.0 via `deploy.mjs` (`deploy/latest/` re-cut clean, now carries
  `_headers`). Row 13 stays the human play-test gate (⏸, never auto-flips) — **no DONE signal
  written**. Play-test `deploy/latest/index.html` (v0.8.0); mark row 13 ✅ and re-run /verify to
  write DONE. **Human follow-ups remain:** push `main`, set GitHub default branch + delete
  `origin/master`, and connect Cloudflare Pages (production branch `main`, output `deploy/latest`).

## Run — 2026-06-18 (T-041 landed — CI/CD §7 standardization)
- Passing: 12
- Failing: 0
- Skipped: 1
- Failures: (none)
- Note: T-041 landed — CI/CD + hosting standardized to series-conventions §7. §7 synced into
  `docs/series-conventions.md` (it predated it). New lint gate: `eslint@8.57.1` flat config +
  `scripts/lint.mjs` extract the DOM-free engine slice and enforce the determinism ban (no
  `Date`/`Math.random`/`performance.*`) — verified genuinely firing (injected `Math.random` →
  lint FAIL, source restored). `.nvmrc` = 22; CI rewritten to the §7 step order (Node 22 ·
  `npm ci || npm install` · lint · build · verify index.html · playwright-core CLI chromium ·
  e2e-play/features/mobile · **verification.md DONE gate**). The full local gate re-run on
  **Node 22.13.0**: `npm run lint` OK (0 errors), build (prebuild = 297 unit subtests, 0 fail),
  all 3 e2e suites 0 problems, validate-assets 360 entries / 0 failures / 3 dark-sprite
  advisories. Adversarial review PASS cycle 1. Tooling-only — no game/engine/dict change, no
  version bump/deploy ([PROVISIONAL] in docs/decisions.md: nothing in the diff ships in
  `deploy/latest/`). Row 13 stays the human play-test gate (⏸, never auto-flips) — **no DONE
  signal written**. **Heads-up:** the new CI DONE-gate keeps CI RED until row 13 flips
  `verification.md` to `DONE` — the intended §7 "not yet shippable" signal. **Human follow-ups
  remain:** push `main`, set GitHub default branch + delete `origin/master`, connect Cloudflare
  Pages (production branch `main`).

## Run — 2026-06-19 (refresh — queue drained through T-051, v0.12.0)
- Passing: 12
- Failing: 0
- Skipped: 1
- Failures: (none)
- Note: refreshed the stale objective rows (they cited v0.8.0; the queue has since shipped
  T-042..T-051 — auto-tip removal, dead-end help, directional hint arrows, Random + Hangman
  Let/Mellem/Svær difficulty bands, hangman Back-routing, da-DK FLY). Re-ran every objective
  gate at **v0.12.0**: build OK (index.html 162.4 kB; rebuild churn reverted — source unchanged),
  `node --test` **19/19 test files, 0 fail** (the runner reports at the file level here; all
  subtests green), lint OK (39 files, 0 errors), engine sweep **360/0** problems, all three e2e
  suites **0 problems** (play/features/mobile), validate-assets **360 entries / 0 failures / 3
  dark-sprite advisories** (warn-not-fail; 0 pending). Task queue fully drained (T-001..T-051
  all Done); working tree clean (no pending art-only changes for the standing art-auto-commit
  routine). Row 13 (manual pixel-art look + difficulty feel) stays the **human play-test gate**
  — left ⏸ (no verdict this run; never auto-flips). **No DONE signal written.** Play-test
  `deploy/latest/index.html` (v0.12.0); mark row 13 ✅ and re-run /verify to write DONE.
  **Human follow-ups remain:** push `main`, set GitHub default branch + delete `origin/master`,
  connect Cloudflare Pages (production branch `main`, output `deploy/latest`).

## Run — 2026-06-22 (T-057 landed, v0.13.0)
- Passing: 12
- Failing: 0
- Skipped: 1
- Failures: (none)
- Note: T-057 landed — the four first-encounter instructional popups (welcome / wall /
  multiword / stars) now show as ONE sequenced queue AT LEVEL START (Next advances, Skip on
  the first panel only, last → Done), mirroring math-quest, instead of at most one card per
  level start. Each card marks its own seen-flag as it renders; closing the sequence marks
  every still-queued card seen (Skip / external close can't leave an unshown card to re-nag).
  Welcome stays campaign-level-1-gated (T-042); restarts/dev-jumps never re-fire it
  (`showIntro=false`). New trilingual `ui.tutorialNext`/`ui.tutorialSkip` (dict-synced). Gates
  green: lint OK (39 files), `node --test` 19/19 test files (0 fail), build v0.13.0, engine
  sweep 360/0, all 3 e2e suites 0 problems, validate-assets 360 entries / 0 failures / 3
  dark-sprite advisories (0 pending). Adversarial review PASS cycle 1 (no blocking/actionable
  findings). Cut the continuous-deploy release v0.13.0 via `deploy.mjs` (`deploy/latest/`
  re-cut clean). Row 13 (manual pixel-art look + difficulty feel) stays the **human play-test
  gate** — left ⏸ (never auto-flips). **No DONE signal written.** Play-test
  `deploy/latest/index.html` (v0.13.0); mark row 13 ✅ and re-run /verify to write DONE.
  **Human follow-ups remain:** push `main`, set GitHub default branch + delete `origin/master`,
  connect Cloudflare Pages (production branch `main`, output `deploy/latest`).

## Run — 2026-06-22 (T-053 landed, v0.15.0)
- Passing: 12
- Failing: 0
- Skipped: 1
- Failures: (none)
- Note: T-053 landed — the hangman/quiz distractor count now scales with difficulty in EVERY
  quiz context (standalone Hangman, campaign interstitial, lightbulb help, random-mode rounds —
  all share `quizRound`). The fixed `QUIZ_DISTRACTORS = 3` became
  `quizDistractors(d) = clamp(2 + ⌊d/2⌋, 2, 8)`, so higher d offers more decoy tiles
  ("sværere og sværere"), bounded by the cap and by the eligible pool's distinct decoy letters;
  a masked (required) letter is never dropped. Determinism untouched (pure fn of d). Gates green:
  lint OK (39 files), `node --test` 19/19 test files (0 fail), build v0.15.0, engine sweep 360/0,
  all 3 e2e suites 0 problems, validate-assets 360 entries / 0 failures / 3 dark-sprite advisories
  (0 pending). Adversarial review PASS cycle 1 (no blocking/actionable findings). Cut the
  continuous-deploy release v0.15.0 via `deploy.mjs` (`deploy/latest/` re-cut clean). Row 13
  (manual pixel-art look + difficulty feel) stays the **human play-test gate** — left ⏸ (never
  auto-flips). **No DONE signal written.** Play-test `deploy/latest/index.html` (v0.15.0); mark
  row 13 ✅ and re-run /verify to write DONE. **Human follow-ups remain:** push `main`, set GitHub
  default branch + delete `origin/master`, connect Cloudflare Pages (production branch `main`,
  output `deploy/latest`).

## Run — 2026-06-23 (refresh — queue drained, v0.16.1)
- Passing: 12
- Failing: 0
- Skipped: 1
- Failures: (none)
- Note: refreshed stale objective rows (they cited v0.15.0; the queue has since shipped
  T-052 boot-lands-on-hub, T-054 multi-word tutorial reword, T-055 backtrack hint reminder,
  T-056 sand→hen content+art swap). Re-ran every objective gate at **v0.16.1**: build OK
  (index.html 166.0 kB; prebuild = 19/19 unit test files, 0 fail), engine sweep **360/0**
  problems, all three e2e suites **0 problems** (play/features/mobile), validate-assets
  **360 entries / 0 failures / 3 dark-sprite advisories** (warn-not-fail; 0 pending). Task
  queue fully drained (T-001..T-057 all Done); working tree clean (no pending art-only changes
  for the standing art-auto-commit routine). Row 13 (manual pixel-art look + difficulty feel)
  is the **human play-test gate** — surfaced to the human this run; left ⏸ (no verdict given;
  never auto-flips). **No DONE signal written.** Play-test `deploy/latest/index.html` (v0.16.1);
  pass row 13 and re-run /verify to write DONE. **Human follow-ups remain:** push `main`, set
  GitHub default branch + delete `origin/master`, connect Cloudflare Pages (production branch
  `main`, output `deploy/latest`).

## Run — 2026-08-07 (T-058 landed, v0.17.0)
- Passing: 13
- Failing: 0
- Skipped: 1
- Failures: (none)
- Note: T-058 landed — edge-to-edge + wide/landscape display hardening for the Play Console /
  TWA surface. `viewport-fit=cover`, the four `env(safe-area-inset-*)` values named once as
  `--sa-t/-r/-b/-l` and consumed by every fixed/absolute chrome element (`main`, `.overlay`,
  `.hub-screen`, `.splash`, the four floating pills, plus the `.play-screen` / `.board-viewport`
  / `--cell` size budgets), and **scroll-safe modal centering** (`align-items:flex-start` +
  `margin:auto` + `max-height:100%; overflow:auto` on `.panel`) — which fixes a real defect: on a
  landscape phone the hangman quiz panel was clipped at BOTH edges with no scrollbar, leaving its
  Back button permanently unreachable. A latent build bug was fixed en route (`minifyCss` stripped
  the whitespace that `calc()` requires around `+`, silently voiding the new padding rules; new
  `protectMath()` in build.mjs). **New acceptance row 14** — `tests/e2e-landscape.mjs`, wired into
  `npm run test:e2e` and CI, driving hub / level picker / campaign level / 12x12 worst case /
  hangman quiz / help flow / rules at 900x600, 1280x800 and 740x360; 16 FAILs against the pre-fix
  build make it a genuine guard. Gates green: lint OK (40 files), `node --test` 19/19 test files
  (317 subtests, 0 fail), build v0.17.0, engine sweep 360/0, **all four** e2e suites 0 problems,
  validate-assets 360 entries / 0 failures / 3 dark-sprite advisories (0 pending). Adversarial
  review ran 2 cycles; both confirm T-058 itself is sound ("the problems are not in T-058 …
  genuinely merge-ready on its own"). Every blocking finding belongs to the human's uncommitted
  Google Play/TWA workstream that shares the working tree — T-058 was committed with explicit
  paths only (the split the reviewer asked for) and that workstream is now tracked as **T-059**
  with all six findings as acceptance criteria. Cut the continuous-deploy release v0.17.0 via
  `deploy.mjs`. Row 13 (manual pixel-art look + difficulty feel) stays the **human play-test
  gate** — left ⏸ (never auto-flips). **No DONE signal written.** Play-test
  `deploy/latest/index.html` (v0.17.0); QA screenshots for the landscape surfaces are in
  `debug-assets/landscape/`. **Human follow-ups remain:** T-059 (land the TWA/Play workstream,
  incl. real assetlinks fingerprints), push `main`, set GitHub default branch + delete
  `origin/master`, connect Cloudflare Pages (production branch `main`, output `deploy/latest`).

## Run — 2026-08-07 10:59 (T-059)
- Passing: 13 (rows 1–12, 14)
- Failing: 0
- Skipped: 1 (row 13 — the human play-test gate; never auto-flips)
- Failures: (none)
- Note: **T-059 landed the Google Play / TWA release workstream** — the second, uncommitted
  workstream that had been sharing the working tree since T-058. Committed as four
  explicit-path commits, art and tooling split from code per CLAUDE.md: store graphics
  (`assets/_src/store/`, validate-gated art carve-out), the `CLAUDE_CONFIG_DIR` + settings
  change, the TWA code+docs, and the deploy cut. The **deploy contract changed**: the runnable
  set now includes `.well-known/assetlinks.json` and `privacy.html`, and both are hard deploy
  preconditions. The blocking finding was real and had already shipped — v0.17.0 published an
  `assetlinks.json` full of `REPLACE_WITH_*` placeholders past a `length > 0` assertion that
  could not fail on it; a fake fingerprint is inert exactly like a missing file, with no error
  anywhere. Now one pure validator (`assetLinkProblems`) gates it from **both** the test suite
  and `deploy.mjs`'s preconditions, and the committed file carries a **real** upload-key
  SHA-256 (read password-free from the wrapper repo's signed APK, cross-checked against the
  uploadable AAB) instead of placeholders — so the suite stays GREEN rather than the
  permanently-red state the task text asked for, which would have violated *never commit red*
  and bricked every future build via `prebuild` ([PROVISIONAL] in docs/decisions.md).
  `privacy.html` gained a de-DE section (it was da+en only). Gates green: lint OK (40 files),
  `node --test` 19/19 test files (**320** subtests, 0 fail), build v0.18.0, engine sweep 360/0,
  all four e2e suites 0 problems, validate-assets 360 entries / 0 failures / 3 dark advisories.
  Adversarial review: FAIL on cycle 2 (a stale `tasks.md` claim about the security control),
  **PASS on cycles 3 and 4**. Cut the continuous-deploy release v0.18.0 via `deploy.mjs`.
  Row 13 stays ⏸ — **no DONE signal written**. Play-test `deploy/latest/index.html` (v0.18.0).
  **Human follow-ups remain:** append the **Play App Signing** SHA-256 to
  `.well-known/assetlinks.json` after the first AAB upload and re-deploy (until then the
  Play-installed TWA still shows browser UI — `npm run deploy` prints a standing advisory);
  push `main`, set GitHub default branch + delete `origin/master`, connect Cloudflare Pages
  (production branch `main`, output `deploy/latest`).

## Run — 2026-08-07 (human sign-off — row 13)
- Passing: 13
- Failing: 0
- Skipped: 0
- Note: Torben play-tested `deploy/latest/index.html` (v0.18.0) and approved pixel-art look
  & difficulty feel — row 13 flipped ⏸ → ✅ (the one gate that never auto-flips). All twelve
  objective rows were green in the 2026-08-07 loop runs (T-058 + T-059 landed, e2e-landscape
  suite added as row 14's gate). The `DONE` signal is hereby written.

DONE
