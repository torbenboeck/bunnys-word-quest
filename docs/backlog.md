# Backlog — deferred, non-blocking items

Items the autonomous loop chose to DEFER rather than block on: non-critical, reversible
later without large blast-radius, and not blocking other tasks. Newest first. Each entry:
task id · the finding · why it was safe to defer · suggested fix. Review these with the
human at the end alongside docs/decisions.md.

- **T-034** · Deploy area is inconsistent and unscripted — fold the cleanup into T-034's
  `deploy.mjs` work. Found while attempting the T-035 continuous-deploy cut (2026-06-17):
  (a) **both** `deploy/0.5.0/` **and** `deploy/latest/` carry **doubly-nested cruft** —
  `art/concepts/concepts/*.png` and `assets/assets/*` — *alongside* the correct flat copies
  (`art/concepts/*.png` ×180, `assets/*.png`). The flat copies resolve the `index.html` refs, so
  **both directories still render**; the nesting is harmless dead-weight bloat, not a render-breaker
  (`0.5.0` has the full 180 nested, `latest` a partial 43). (b) `deploy/latest/` additionally
  carries a stray `bunny-word.zip` with no provenance; (c) there is no deploy script, so a hand
  `cp -r art …` pulls the whole authoring tree (`art/_incomming/` raw sheets, `*.md`, `*.json`,
  `style.md`) into the release instead of just `art/concepts/`. Why deferred: both deploy dirs
  render (the human's `deploy/latest/` play-test target works), and T-034 already owns adding
  `deploy.mjs` + the one-tree asset-layout fix (`assets/_src/`) + SW-precache shipping — the correct
  place to define the canonical runnable set once. Suggested fix (in T-034): `deploy.mjs` copies
  exactly `index.html` + `manifest.webmanifest` + `service-worker.js` + `art/concepts/` +
  `assets/` (minus `assets/_src/`) + `version.txt`, flat; re-points `deploy/latest/` as a plain
  copy; and the script (or a one-off) strips the nested cruft from **both** `deploy/0.5.0/` and
  `deploy/latest/` and removes the stray zip.

(CRITICAL items — correctness, determinism, security, rules fidelity, invalid a11y
markup — are never deferred here; they are fixed or escalated.)

---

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
  actively writing raw, untrimmed sprites into `art/concepts/` throughout this iteration
  (new sprites kept appearing as modified; sizes 3-4× the trimmed originals → pre
  `trim-sprites.mjs`), so the working tree was never the clean, validated state a deploy
  copy needs — copying it would ship raw art that fails the T-017 bbox gate, and stash-
  juggling a deploy around a live writer risks corrupting `deploy/latest/` (which the human
  play-tests). T-024 landed (commit 8b4a2f0) + T-032 reconciled; `deploy/latest` stays at
  v0.4.0 (already has T-032). Safe to defer: T-024 is a gentle-onboarding feature, not a
  fix; no runtime regression. Suggested fix: once the art track settles (T-031), cut one
  deploy bundling T-024 + the stabilized art (minor bump 0.4.0 → 0.5.0; prebuild = tests,
  copy `index.html` + `art/concepts/` + `assets/`, plain-copy `deploy/latest/`).
- **T-025** · Continuous-deploy cut DEFERRED (same call as T-023/T-024). The Codex art track is
  STILL writing raw, untrimmed sprites into `art/concepts/` live — `foot.png` and `hand.png`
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
  Suggested fix: re-prompt the Codex track for these two ids per `art/GENERATE-WITH-CODEX.md`
  (subject + bunny-style match, transparent bg, no baked photo), trim, validate, visual-review, then
  the T-033 art-only routine commits them.
- **T-033** · Re-generate `guitar.png` via the Codex art track. The 2026-06-15 Codex deposit
  regenerated it as a dark crowd-scene oil painting (people, flags, a domed building — not a
  guitar): the exact wrong-subject "Common failures" mode `validate-assets` can't detect but the
  T-033 art-auto-commit visual review caught. The loop reverted it (`git checkout HEAD --
  art/concepts/guitar.png`) to its committed correct-subject sprite (a clear yellow acoustic
  guitar, transparent bg) and did NOT commit the regeneration. Same pattern as the bread/mango
  rejections above. Why deferred: art is a human/Codex track, not loop-generated (CLAUDE.md "art
  auto-commit"); the game stays playable on the reverted sprite. Suggested fix: re-prompt the Codex
  track for `guitar` per `art/GENERATE-WITH-CODEX.md` (correct subject + bunny-style match,
  transparent bg, no baked photo/shadow), trim, validate, visual-review, then the T-033 art-only
  routine commits it.
- **T-033** · Re-generate `penguin.png` via the Codex art track. The 2026-06-15 Codex deposit
  regenerated it as a dark wartime naval scene (a cargo ship, an airplane overhead, soldiers
  manning a deck gun — not a penguin): the exact wrong-subject, dark, baked-photo "Common
  failures" mode `validate-assets` can't detect but the T-033 art-auto-commit visual review
  caught. The loop reverted it (`git checkout HEAD -- art/concepts/penguin.png`) to its committed
  correct-subject sprite (a cute child-readable cartoon penguin, transparent bg) and did NOT
  commit the regeneration. Same pattern as the bread/mango/guitar rejections above. Why deferred:
  art is a human/Codex track, not loop-generated (CLAUDE.md "art auto-commit"); the game stays
  playable on the reverted sprite. Suggested fix: re-prompt the Codex track for `penguin` per
  `art/GENERATE-WITH-CODEX.md` (correct subject + bunny-style match, transparent bg, no baked
  photo/shadow), trim, validate, visual-review, then the T-033 art-only routine commits it.
