# Backlog — deferred, non-blocking items

Items the autonomous loop chose to DEFER rather than block on: non-critical, reversible
later without large blast-radius, and not blocking other tasks. Newest first. Each entry:
task id · the finding · why it was safe to defer · suggested fix. Review these with the
human at the end alongside docs/decisions.md.

(CRITICAL items — correctness, determinism, security, rules fidelity, invalid a11y
markup — are never deferred here; they are fixed or escalated.)

---

- **T-011** · `playwright-core` ships no browsers — on a fresh machine `npm run test:e2e`
  fails with "executable doesn't exist" until a Chromium lives in the ms-playwright cache.
  Safe to defer: local-only single-machine project, verified green here; purely a
  future-setup papercut, zero runtime impact. Suggested fix: one-line prerequisite note in
  `verification.md` or `docs/` (e.g. `npx playwright install chromium` with the full
  `playwright` package, or point `PLAYWRIGHT_BROWSERS_PATH` at an existing cache).
