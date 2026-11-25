# Backlog — deferred, non-blocking items

Items the autonomous loop chose to DEFER rather than block on: non-critical, reversible
later without large blast-radius, and not blocking other tasks. Newest first. Each entry:
task id · the finding · why it was safe to defer · suggested fix. Review these with the
human at the end alongside docs/decisions.md.

- **T-034 — RESOLVED (2026-06-18).** Deploy area is now scripted and consistent.
  `scripts/deploy.mjs` defines the canonical runnable set exactly once — `index.html` +
  `manifest.webmanifest` + `service-worker.js` + `assets/` (minus `assets/_src/`, and minus any
  `*.zip`) + `version.txt`, flat — and re-points `deploy/latest/` as a fresh plain copy
  (`rmSync` then re-copy, so stale nested cruft and stray zips can never accumulate in
  `latest/` or a re-cut `<version>/`). The old hand-`cp` failure modes (doubly-nested
  `assets/concepts/concepts/`, `assets/assets/`, the whole authoring tree, the stray
  `deploy/latest/bunny-word.zip`) are eliminated for every future cut. *Historical note:* the
  pre-T-034 `deploy/0.5.0/` artifact still carries its old-layout cruft — left untouched as a
  frozen historical release; the live `deploy/latest/` is re-cut clean at v0.6.0.

(CRITICAL items — correctness, determinism, security, rules fidelity, invalid a11y
markup — are never deferred here; they are fixed or escalated.)

---

## Bash hook — unmodelled shell spellings (residual class, open)
- **Finding (Codex reviews 20261125-114130 to 20261125-181657):** each round found a new spelling
  that the Bash hook's normaliser (`.claude/hooks/payload.mjs`, `.codex/` copy) did not model,
  and so did not block. The hook is a tripwire, not a sandbox (docs/decisions.md, Torben's
  decision of 2026-11-25); deliberate bypasses are contained by the pre-push hook, the
  `protect-main` ruleset and running the loop in a container/VM.
- **Stop rule:** a new bypass is a BLOCKER only if (a) it regresses a case in
  `scripts/smoke-perms.sh`, or (b) it is a spelling an agent would plausibly type by accident.
  Otherwise log it here (the command, the review that found it, the date) and move on.
- **Logged bypasses:** none open. The findings of 20261125-181657 (`time -p`, a download piped
  into a group) were fixed with the decision.
- **Suggested fix, if one becomes a blocker:** block the construct rather than model it (the rule
  since 20261125-140928), add the smoke case to both hook sets.

- **T-017** · Three reviewer notes on the trim pipeline (cycle-1 PASS, backlog-grade):
  (a) `scripts/lib/png.mjs` has no unit round-trip test — verification today is
  validate-assets (same codec, partially circular), the e2e `naturalWidth > 0` browser
  decode, and visual checks; (b) `decodePng` treats color types 0/2 with a `tRNS` chunk
  as fully opaque — a hypothetical such sprite would lose its transparency on re-encode
  instead of failing loudly; (c) the >95%-span trim path nearest-neighbour DOWNscales
  (drops source pixels) — safe for the actual 19–36% corpus but by data, not by
  construction. Safe to defer: the live corpus is uniformly RGBA8 upscale-only and is
  already committed trimmed + gate-checked; all three are hardening for future art.
  Suggested fix: tiny encode→decode pixel-equal unit test; `throw` on 0/2+tRNS; clamp
  the scale factor to ≥1 (pad-only when span >95%).
  (a) the "never re-shows" assertion can't distinguish "never re-shows" from "still
  dismissed" — it only guards a future regression that re-invokes `showSplash`;
  (b) the ~1.3s window between `domcontentloaded` and the first `evaluate` could in
  principle flake on a heavily loaded machine; (c) the splash PNG's decode isn't
  asserted (only the menu logo's is). Safe to defer: all three are test-strength
  nits in a green suite — the in-memory-flag design makes a re-show structurally
  impossible, the race budget is generous on a local file:// load, and a corrupt
  splash PNG would surface in any manual launch. Suggested fix: a test-only timer
  seam (e.g. `BWQ_SPLASH_HOLD_MS`) plus a `waitForFunction` on the splash img.

- **T-011** · `playwright-core` ships no browsers — on a fresh machine `npm run test:e2e`
  fails with "executable doesn't exist" until a Chromium lives in the ms-playwright cache.
  Safe to defer: local-only single-machine project, verified green here; purely a
  future-setup papercut, zero runtime impact. Suggested fix: one-line prerequisite note in
  `verification.md` or `docs/` (e.g. `npx playwright install chromium` with the full
  `playwright` package, or point `PLAYWRIGHT_BROWSERS_PATH` at an existing cache).

- **T-024** · Continuous-deploy cut DEFERRED (same call as T-023). The Codex art track was
  actively writing raw, untrimmed sprites into `assets/concepts/` throughout this iteration
  (new sprites kept appearing as modified; sizes 3-4× the trimmed originals → pre
  `trim-sprites.mjs`), so the working tree was never the clean, validated state a deploy
  copy needs — copying it would ship raw art that fails the T-017 bbox gate, and stash-
  juggling a deploy around a live writer risks corrupting `deploy/latest/` (which the human
  play-tests). T-024 landed (commit 8b4a2f0) + T-032 reconciled; `deploy/latest` stays at
  v0.4.0 (already has T-032). Safe to defer: T-024 is a gentle-onboarding feature, not a
  fix; no runtime regression. Suggested fix: once the art track settles (T-031), cut one
  deploy bundling T-024 + the stabilized art (minor bump 0.4.0 → 0.5.0; prebuild = tests,
  copy `index.html` + `assets/concepts/` + `assets/`, plain-copy `deploy/latest/`).
- **T-025** · Continuous-deploy cut DEFERRED (same call as T-023/T-024). The Codex art track is
  STILL writing raw, untrimmed sprites into `assets/concepts/` live — `foot.png` and `hand.png`
  appeared as 499 kB raw deposits mid-iteration — so the tree is again not the clean validated
  state a deploy copy needs, and stash-juggling a deploy around the live writer risks corrupting
  the `deploy/latest/` the human play-tests. T-025 landed (commit 796711f) verified against the
  committed art baseline; `deploy/latest` stays at v0.4.0. Safe to defer: T-025 is a help-flow
  freshness fix with full test coverage, no runtime regression to the playable game. Suggested
  fix: fold T-025 into the same post-art-settle deploy as T-024 (the next cut bundles T-024 +
  T-025 + the stabilized art; patch the version note accordingly).
- **T-031** · Re-generate `bread.png` and `mango.png` via the Codex art track. Both regenerated
  into wrong-subject, dark, noisy images (bread → a Taj-Mahal photo; mango → a dark revolution
  painting) — the "Common failures" mode `validate-assets` can't detect but visual review caught.
  The loop reverted both to their committed correct-subject (but artifact-laden) sprites and
  committed the other 55 regenerations (commit 5592340). Why deferred: art is a human/Codex track,
  not loop-generated (CLAUDE.md "art auto-commit"); the game stays playable on the reverted sprites.
  Suggested fix: re-prompt the Codex track for these two ids per `assets/_src/GENERATE-WITH-CODEX.md`
  (subject + bunny-style match, transparent bg, no baked photo), trim, validate, visual-review, then
  the T-033 art-only routine commits them.
- **T-033** · Re-generate `guitar.png` via the Codex art track. The 2026-06-15 Codex deposit
  regenerated it as a dark crowd-scene oil painting (people, flags, a domed building — not a
  guitar): the exact wrong-subject "Common failures" mode `validate-assets` can't detect but the
  T-033 art-auto-commit visual review caught. The loop reverted it (`git checkout HEAD --
  assets/concepts/guitar.png`) to its committed correct-subject sprite (a clear yellow acoustic
  guitar, transparent bg) and did NOT commit the regeneration. Same pattern as the bread/mango
  rejections above. Why deferred: art is a human/Codex track, not loop-generated (CLAUDE.md "art
  auto-commit"); the game stays playable on the reverted sprite. Suggested fix: re-prompt the Codex
  track for `guitar` per `assets/_src/GENERATE-WITH-CODEX.md` (correct subject + bunny-style match,
  transparent bg, no baked photo/shadow), trim, validate, visual-review, then the T-033 art-only
  routine commits it.
- **T-033** · Re-generate `penguin.png` via the Codex art track. The 2026-06-15 Codex deposit
  regenerated it as a dark wartime naval scene (a cargo ship, an airplane overhead, soldiers
  manning a deck gun — not a penguin): the exact wrong-subject, dark, baked-photo "Common
  failures" mode `validate-assets` can't detect but the T-033 art-auto-commit visual review
  caught. The loop reverted it (`git checkout HEAD -- assets/concepts/penguin.png`) to its committed
  correct-subject sprite (a cute child-readable cartoon penguin, transparent bg) and did NOT
  commit the regeneration. Same pattern as the bread/mango/guitar rejections above. Why deferred:
  art is a human/Codex track, not loop-generated (CLAUDE.md "art auto-commit"); the game stays
  playable on the reverted sprite. Suggested fix: re-prompt the Codex track for `penguin` per
  `assets/_src/GENERATE-WITH-CODEX.md` (correct subject + bunny-style match, transparent bg, no baked
  photo/shadow), trim, validate, visual-review, then the T-033 art-only routine commits it.

## T-034 — precache-manifest service worker (deferred)
- **Finding:** the series conventions (`docs/series-conventions.md` §4) describe a service worker
  whose **precache list** is generated at build time from `assets/` excluding `_src/` (the
  history-quest pattern), giving true install-time offline. Word-quest ships a simpler runtime
  cache-on-fetch SW instead (first online load warms the cache).
- **Why deferred:** not critical — the game is fully playable and the runtime SW already caches
  everything fetched (and never `/_src/`, now guarded explicitly). Converting to a build-time
  precache manifest is a self-contained enhancement with its own offline-behaviour test surface;
  bundling it into T-034 would have widened the blast radius without a functional gain for v1.
- **Suggested fix:** have `build.mjs` (or `deploy.mjs`) emit the `assets/` file list (minus
  `_src/`) into `service-worker.js` as a precache array, add an `install` handler that
  `caches.addAll`s it, and bump the cache version per build. Add an e2e offline-load assertion.

## T-040 — `e2e-serve.mjs` PWA-install smoke test (deferred, recommended follow-up)
- **Finding:** word-quest verifies the built page over `file://` (e2e-play/features/mobile) but
  has no suite that boots a real static server over `deploy/latest/` and asserts the **service
  worker registers** and the **manifest loads with the right MIME** — the real PWA-install smoke
  test math-quest carries (`e2e-serve.mjs`). The `_headers` Content-Type/revalidation rules
  (T-040) are unit-asserted (`tests/deploy.test.mjs` parses the file), but their *served* effect
  is not exercised end-to-end.
- **Why deferred:** the task explicitly flags this as a recommended follow-up, "don't block".
  T-040's acceptance (ship `_headers`, assert it in the runnable set + its three rules) is met
  without it; the game and the CD wiring are complete and correct. Service workers also don't
  register over `file://`, so this needs a new server harness, not a tweak to the existing e2e.
- **Suggested fix:** add `tests/e2e-serve.mjs` (mirror math-quest): a zero-dep Node static
  server over `deploy/latest/` honouring `_headers` Content-Types, drive it with Playwright,
  assert `navigator.serviceWorker` registers and `manifest-da-DK.webmanifest` responds
  `application/manifest+json`. Wire into `test:e2e` and a verification.md row.

## T-041 — regression guard for the engine-slice lint (deferred)
- **Finding (review non-blocking #3):** nothing automatically catches a future change that
  silently re-disables the determinism ban on the extracted engine slice — e.g. re-adding
  `eslint-tmp/**` to `eslint.config.mjs`'s `ignores` (ESLint then reports the slice "File
  ignored" and the ban never runs, while `npm run lint` still prints `lint: OK`).
- **Why deferred:** non-critical, reversible, blocks nothing. The trap is documented in
  `docs/decisions.md` (T-041 `[PROVISIONAL]`), and the ban was verified firing this iteration
  (injected `Math.random` → lint FAIL, then source restored byte-for-byte). A text-scan unit
  test of the config would be brittle; a real guard means invoking ESLint from a unit test.
- **Suggested fix:** add `tests/lint-determinism.test.mjs` that writes a temp engine slice
  containing `Math.random()` and asserts `npm run lint` (or `FlatESLint` on the slice) exits
  non-zero with the determinism message — proving the slice is actually being linted.

## T-059 — archived deploy folders carry the old placeholder `assetlinks.json` (deferred)
- **Finding (review cycle 3, non-blocking #4):** `deploy/0.16.1/` and `deploy/0.17.0/` were cut
  while `.well-known/assetlinks.json` still held the `REPLACE_WITH_*` placeholders, so those
  committed archives contain a file that the T-059 validator would now reject.
- **Why deferred:** harmless and not reachable — Cloudflare Pages publishes `deploy/latest/`
  only, and an archived version folder is a record of what was cut at that version. Editing it
  after the fact would make the archive *stop* matching its own release, which is worse than the
  inert file. Blocks nothing; reversible.
- **Suggested fix:** if archived folders are ever re-published, re-cut them from the current
  source rather than editing in place; or prune `deploy/<old-version>/` folders on a retention
  policy so the question does not arise.

## T-059 — the art carve-out's substitute gate is vacuous for store graphics (deferred)
- **Finding (review cycle 3, non-blocking #5):** CLAUDE.md's art-auto-commit carve-out replaces
  the adversarial review with `validate-assets.mjs` green. That gate only inspects manifest
  entries and `assets/concepts/` — so for the ~40 store PNGs under `assets/_src/store/` it
  checks nothing at all. The letter of the carve-out is met; the substance is not.
- **Why deferred:** these files never ship (`assets/_src/` is excluded from the runnable set) and
  are only ever uploaded by hand to Play Console, where the Console itself enforces the
  dimension/format rules. No runtime or player-facing risk; reversible.
- **Suggested fix:** teach `validate-assets.mjs` about `assets/_src/store/` — assert the Play
  dimension contract (phone 1080×1920, feature graphic 1024×500, ≥2 screenshots per locale) —
  or narrow the carve-out in CLAUDE.md to paths the gate actually inspects.

## Android wrapper — auto-redact personal paths in review logs — RESOLVED (2026-11-18)
- **Finding (feat/android-twa-wrapper review):** `scripts/codex-review.sh` wrote reviewer output
  verbatim to `docs/reviews/<ts>.md`. Codex-run reviews ALWAYS carry the real profile path in
  their banner (`workdir:`, skill-load errors, exec lines), and reviews quote paths in the body.
  So with `docs/reviews/` exempt from the personal-path scan, every committed Codex log leaked.
- **Resolution (user call, shipped in the same change as the exemption):** `codex-review.sh` now
  runs `node scripts/personal-paths.mjs "$out"` on every saved log, before the verdict, and fails
  closed. `scripts/personal-paths.mjs` is the single definition of the path shapes, shared with
  the scan in `tests/android.test.mjs`. Tests pin the redaction contract (every shape, prefix
  kept, idempotent, Codex banner lines) and the script wiring.
- **Residual:** path shapes only. A bare username outside a path is not redacted.
