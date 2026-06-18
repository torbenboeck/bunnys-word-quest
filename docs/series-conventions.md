# Bunny series — shared conventions

The single source of truth for **all Bunny games** by **Bluestar Games** (Bluestar I/S, CVR 44435179):
`bunnys-math-quest`, `bunnys-word-quest`, `bunnys-history-quest`, and future siblings. Each repo keeps a
copy at `docs/series-conventions.md` and must conform. New siblings start from these rules.

## 1. Identity & brand
- Studio: **Bluestar Games**. Shared brand assets across the series: the **Bluestar logo** (pixel-art,
  bunny + die + lightbulb) and the **bunny mascot**. Visual style: **pixel-art** (crisp, nearest-neighbour).
- **Localized app names** per locale, per game (e.g. da "Bunnys Matematik Eventyr"). Each repo records its
  own in `docs/store-metadata.md`.
- **Bundle-ID namespace:** `dk.tbjensen.bunny.*` — `…bunny.mathquest`, `…bunny.wordquest`,
  `…bunny.historyquest`. **Immutable after first store submission — set correctly up front.**

## 2. Branching & governance
- **`main` is the default branch AND the production branch.** No `master`. (Stale `master` as the GitHub
  default silently breaks Cloudflare Pages, which deploys the default/production branch — retire it.)
- All work via **PRs on `main`**; no direct commits, no force-push (branch protection enforces).
- **Review gate:** Codex adversarial review when credits exist (auto-iterate up to 5 cycles, then escalate);
  when Codex is unavailable, a fresh-context Claude `/review` + **human approval before merge**.
- **One Claude Code / Ralph instance at a time** per machine (concurrent instances corrupt `~/.claude.json`).
- Runtime: **Node 22.x via nvm** (`.nvmrc`); Git Bash for the loop scripts.

## 3. Asset layout (the important one — identical in every repo)
- **`assets/` = the single runtime asset tree**, organized in subfolders by type: `logo/`, `icons/`,
  `sprites/`, `tiles/`, `cards/`, `audio/`, …
- **`assets/_src/` = authoring/source only** (image-generation prompts, concept files, style refs, raw
  masters, authoring `*.json`). **Never shipped.**
- **`deploy.mjs` ships all of `assets/` EXCEPT `assets/_src/`.** The **service-worker precache list** is
  generated from `assets/` **excluding `_src/`** too. (Mirrors history-quest's existing
  "ship the tree minus authoring entries" approach — one tree, one exclusion.)
- Rule of thumb: **if a file isn't loaded by the running game, it belongs in `assets/_src/`** (or
  `docs/`), never loose in a shipped subfolder.

## 4. Build / deploy
- Edit `src/index.src.html` (single source). `npm run build` → built, obfuscated `index.html` +
  `manifest.webmanifest` + `sw.js`. Version from `package.json` → `window.BMQ_VERSION` / cache `bmq-<ver>`.
- **Release order: bump → build → deploy** (deploy guard aborts on version mismatch). Per-version
  artifacts in `deploy/<version>/`, `deploy/latest/` re-pointed (real files, **zero `mode 120000`
  symlinks**).
- **PWA:** installable + offline; SW registered only over http(s) so `file://` double-click still works.

## 5. Hosting (per game)
- **Cloudflare Pages**, git-connected, **production branch = `main`**, build command empty, output = repo
  root (or `deploy/latest`). Free HTTPS.
- Custom subdomain per game under `tbjensen.dk` (e.g. `bunnys-math-quest.tbjensen.dk`) via a **CNAME at
  simply.com → `<project>.pages.dev`** ("My DNS provider", not a DNS transfer).

## 6. Harness & hygiene
- Ralph harness present: `CLAUDE.md`, `tasks.md` (T-ID idempotency rule), `verification.md` (ends with
  `DONE`), `scripts/ralph.*` + `run-supervised.sh`/`watch-progress.sh`, `.claude/`.
- **Three-locale dicts** (`dict-da-dk/de-de/en-us.md`) ↔ `INLINE_DICTS`, kept structurally + semantically
  in sync (dict-sync test).
- `.gitignore` covers `tmp/`, `logs/`, `*-tmp/`, `node_modules/`. No scratch/temp files committed.

## 7. CI/CD standard (every repo identical — best-of-each, adopted 2026-06)

Derived by taking the strongest gate from each sibling: math-quest's **DONE-gate** + Playwright pinning,
history-quest's **lint gate**, and a single pinned Node across CI + local.

**Toolchain**
- **Node 22** everywhere: `.nvmrc` = `22` (or the exact `22.x` already in use) **and** CI `node-version: 22`.
  (math-quest's CI ran on 20 while `.nvmrc` said 22 — that drift is the bug this removes.)
- One Claude Code / Ralph instance at a time (concurrent instances corrupt `~/.claude.json`).

**CI — `.github/workflows/ci.yml`, verify-only, never deploys.** Triggers: `pull_request` + `push` to
`main`. Steps, in order:
1. Checkout; Setup Node 22; install root + test deps (`npm ci || npm install`).
2. **Lint gate** — `npm run lint` (eslint, determinism + hygiene). Every repo has eslint + this step.
3. **Build** — `npm run build` (obfuscated single-file `index.html`; `prebuild` runs the unit suite).
4. **Verify `index.html` emitted.**
5. **Playwright pinned** — `node node_modules/playwright-core/cli.js install --with-deps chromium`
   (same `playwright-core` the tests import, so the browser revision always matches the driver; never
   `npx playwright install`).
6. **Full e2e suite** (each repo's own set of `e2e-*.mjs`).
7. **`verification.md` DONE gate** — fail unless the last non-empty line is exactly `DONE`.

**CD — Cloudflare Pages only.** Git-connected, **production branch `main`**, build command empty, output
dir = repo root (the committed `index.html` + sidecars). Custom subdomain `bunnys-<game>.tbjensen.dk`
(history-quest/"Time Tiles": subdomain is Torben's call — `time-tiles` or `bunnys-history-quest`) via a
**simply.com CNAME** → `<project>.pages.dev`. **simply.com = DNS + email only**; Cloudflare = hosting.
- **No `netlify.toml`, no `.nojekyll`, no GitHub Pages.** Custom headers (if ever needed) via a Cloudflare
  `_headers` file — never `netlify.toml` (Cloudflare ignores it).
- **Default branch = `main`** on GitHub; retire `master` (and never base/merge PRs on it).
- Merge stays **human-gated**; CI is the green-light, not an auto-deployer.
