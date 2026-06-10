# CLAUDE.md — Bunny's Word Quest (operating contract)

> Sibling/sequel to **Bunny's Math Quest**. Same proven shape: one self-contained,
> built+obfuscated HTML file; deterministic, DOM-free engine verified by a BFS oracle;
> trilingual (da-DK default, en-US, de-DE) with dict-sync; mobile-first; local-only +
> Codex-gated Ralph loop. Keep this file tight — every Ralph iteration re-reads it.

PROJECT: A calm pixel-art grid game. The player **is a bunny** that walks an 8-direction
path across a letter grid to **spell target words shown as pictures** (a lamp, a kangaroo,
a hat…). Each level chains several words into one continuous route; difficulty scales on
two axes — **word count** and **board size**.

Project id (repo / build artifacts / `localStorage`): `bunnys-word-quest` (locale-neutral,
ASCII, never localised). **Localised store/display names** live in `INLINE_DICTS[locale]
.meta.appName` — da-DK **Bunnys Sprogeventyr**, en-US **Bunny's Word Quest**, de-DE
**Bunnys Wortabenteuer** (see `spec/05-modes-and-ui.md`).

## Source of truth
The specification in `spec/` (start at `spec/00-overview.md`) is **normative**. If code and
spec disagree, the spec wins. **If the spec is unclear, silent, or marked `[OPEN]`: STOP and
ASK — do not guess.** Resolved choices are marked `[DECISION]` with rationale.

## Working mode (autonomous, local-only)
State lives in **files and git**, not in context. Each Ralph iteration starts fresh.
- `plan.md` — phases & build order.
- `tasks.md` — the work queue: pick the first `- [ ]`, complete it, move it to `## Done`
  (idempotency rule; IDs `T-NNN`, never reused).
- `verification.md` — acceptance criteria; when all green, the file's last non-empty line
  is the literal `DONE` (the Ralph exit signal).

## Architecture (inherited from Bunny's Math Quest — reuse, don't reinvent)
- **One readable source** `src/index.src.html` (inline CSS + JS + dicts). Edit this, never
  the built `index.html`. `npm run build` (terser + javascript-obfuscator) emits the
  obfuscated, committed `index.html`. `prebuild` runs the test suite.
- **DOM-free engine** between `// @@ENGINE_START@@` / `// @@ENGINE_END@@` anchors:
  `solveLevel` (BFS oracle) + `generateCore`/`genLevel` (construct-and-verify, deterministic
  per seed). Unit tests extract this region; e2e drives the built HTML (rebuild before e2e).
- **Trilingual dict-sync is mandatory.** `INLINE_DICTS` ⇄ `dict-da-dk.md` / `dict-en-us.md` /
  `dict-de-de.md` stay structurally identical; a dict-sync unit test enforces it. **Word
  content is language-specific** (unlike numbers) — see `spec/02-content-catalog.md`.
- **localStorage** keys `bunnys-word-quest-*`; ship a `migrateLocalStorage()` chain if keys
  evolve. Mobile-first: tap an adjacent cell to move (8-dir), arrows/WASD on desktop.

## Shared code with Bunny's Math Quest
For now this is a **fork** — separate repo, copy bug-fixes by hand when they apply. Do **not**
prematurely extract a shared library; once both games are real, extract only the genuinely
game-agnostic core (build pipeline, dict-sync, movement/grid primitives, sprite renderer,
solver scaffolding) into a kit both inline at build time. See `spec/06-shared-kit.md`.

## Non-negotiable invariants (STOP and ASK if blocked)
- **Local only.** No git remote, no `git push` (hook blocks it). Commit locally; revert to roll back.
- **Stay in the repo.** No out-of-repo writes; no secrets; no pipe-to-shell, sudo, destructive rm/reset.
- **Never commit red.** Tests + build green AND Codex `VERDICT: PASS` before any commit.
- **Determinism.** Campaign/preset levels are a pure function of difficulty `d` (+ locale). No wall-clock in generation.
- **Targets readable by a child.** Words come from the curated concept catalog, bounded by board size; no obscure words.
- **Up to 5 fix+re-review cycles** per task; decide trivia yourself (log to `docs/decisions.md`),
  defer non-critical to `docs/backlog.md`, escalate only when genuinely stuck AND consequential.

## Conventions
- Code, identifiers, comments, filenames, technical docs: **English**. Comment the **why**.
- User-facing strings: localised across all three locales in the same change.
- Plan-first for anything touching >2 files or the engine; small edits don't need it.

## Discovery hints
- Mechanic & rules → `spec/01-mechanics.md`. Content/i18n → `spec/02-content-catalog.md`.
- Generation + oracle → `spec/03-generation.md`. Difficulty → `spec/04-difficulty.md`.
- Modes/UI (incl. hangman quiz + help flow) → `spec/05-modes-and-ui.md`.
- Assets (pixel-art, ChatGPT prompt file) → `art/style.md` + `art/assets.json` (added when bunny style is frozen).

## Runtime
<!-- Node 22+. Bootstrap: copy the harness (ralph.*, hooks, codex-review.sh, gen-image.mjs,
     validate-assets.mjs, build.mjs) from claude-fully-autonomous-template-for-games and
     bunnys-math-quest. Build: `npm run build`. Test: `cd tests && node --test`. -->
