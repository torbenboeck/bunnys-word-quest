# Backlog — deferred, non-blocking items

Items the autonomous loop chose to DEFER rather than block on: non-critical, reversible
later without large blast-radius, and not blocking other tasks. Newest first. Each entry:
task id · the finding · why it was safe to defer · suggested fix. Review these with the
human at the end alongside docs/decisions.md.

(CRITICAL items — correctness, determinism, security, rules fidelity, invalid a11y
markup — are never deferred here; they are fixed or escalated.)

---

- **T-015** · Three reviewer notes on the splash e2e (cycle-2 PASS, backlog-grade):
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
