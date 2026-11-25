# CLAUDE.md — Bunny's Word Quest (operating contract)

> Sibling/sequel to **Bunny's Math Quest**. Same proven shape: one self-contained,
> built+obfuscated HTML file; deterministic, DOM-free engine verified by a BFS oracle;
> trilingual (da-DK default, en-US, de-DE) with dict-sync; mobile-first; local-only +
> review-gated Ralph loop. Keep this file tight — every Ralph iteration re-reads it.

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
spec disagree, the spec wins. Resolved choices are marked `[DECISION]` with rationale; an
explicit `[OPEN]` marker is a deliberate user call — surface those. (The v1 spec has no `[OPEN]`
items.)

## Clarification & escalation policy (provisional-decision-first)
When the spec is silent, or two passages appear to conflict, **do not halt by default** — apply
this order:
1. **Decide it yourself when you responsibly can.** If you can state a defensible, spec-consistent
   default — including a clear recommendation between options — TAKE IT. Record it in
   `docs/decisions.md` tagged `[PROVISIONAL]` (the choice, the rationale, the rejected
   alternative, how to reverse it) and **continue**. Most "spec is unclear" moments are this.
2. **Escalate** (append `## NEEDS-HUMAN: …` to `docs/escalations.md`, which halts the loop) **only
   when BOTH:** (a) you genuinely cannot choose responsibly — the options diverge in *user-facing
   product direction or values*, the user's call, not a code detail; **AND** (b) the choice is hard
   to reverse / high blast-radius, or it blocks all remaining work.
3. **An upcoming freeze or ordering dependency is NOT, by itself, a reason to halt.** Make the
   provisional call now, proceed, and tag it `[REVISIT]`; reversing a freshly-frozen artifact early
   is cheap. Escalate only if un-freezing later would be genuinely expensive.
When in doubt, prefer a logged provisional decision over a human halt.

## Working mode (autonomous, local-only)
State lives in **files and git**, not in context. Each Ralph iteration starts fresh.
- `plan.md` — phases & build order.
- `tasks.md` — the work queue: pick the first `- [ ]`, complete it, move it to `## Done`
  (idempotency rule; IDs `T-NNN`, never reused).
- `verification.md` — acceptance criteria; when all green, the file's last non-empty line
  is the literal `DONE` (the Ralph exit signal).
- **Continuous deploy (user call, 2026-06-12):** after EVERY task that lands (review PASS +
  local commit), immediately run the `/deploy` mechanics (`docs/ship-deploy-workflow.md`,
  `.claude/commands/deploy.md`) in the same iteration: bump **patch** (bugfix) / **minor**
  (feature) in `package.json`, rebuild (prebuild = tests, never bypass), then run
  `node scripts/deploy.mjs` — it copies the runnable set (`index.html` **plus all of
  `assets/` EXCEPT the authoring tree `assets/_src/`**) into `deploy/<version>/`, writes
  `version.txt`, and re-points `deploy/latest/` as a **plain copy** (never a symlink/junction).
  Commit with **explicit paths only**. The human play-tests `deploy/latest/index.html`
  continuously. This standing instruction supersedes deploy.md's "ship never auto-triggers
  deploy" note.
- **Art auto-commit (user call, 2026-06-15):** sprites come from the Codex art track (see
  `assets/_src/GENERATE-WITH-CODEX.md`), not the loop. But the loop now **owns committing them**: at the
  start of each iteration, if the working tree has pending **art-only** changes (paths under
  `assets/concepts/` or `assets/_src/` — the sprite tree + its authoring manifest, and nothing
  else), run `node
  scripts/trim-sprites.mjs` then `node scripts/validate-assets.mjs`; if validate is green, commit
  those paths with **explicit paths only** (never `git add -A`), message
  `chore(art): commit Codex-generated sprites`. Art-only commits are gated by `validate-assets`
  **instead of** the adversarial code review (there is no code to review) — this is the one
  carve-out from "never commit red / review PASS before commit". If the diff touches **any**
  non-art path, fall back to the normal task + review + commit flow; do not bundle art with code.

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
- **One-tree asset layout (T-034, per `docs/series-conventions.md` §3).** `assets/` is the
  single runtime asset tree — concept sprites in `assets/concepts/`, app icons in
  `assets/icons/`, logos/sheets loose at the root of `assets/`. **`assets/_src/` is
  authoring-only** (gen-image manifest `assets.json`, `style.md`, prompt docs, the bunny
  style-ref, the Codex `_incomming/` inbox) and is **never shipped**. `scripts/deploy.mjs`
  ships **all of `assets/` EXCEPT `assets/_src/`**; the SW never caches `/_src/`. There is no
  top-level `art/` directory — it was retired into this tree.

## Shared code with Bunny's Math Quest
For now this is a **fork** — separate repo, copy bug-fixes by hand when they apply. Do **not**
prematurely extract a shared library; once both games are real, extract only the genuinely
game-agnostic core (build pipeline, dict-sync, movement/grid primitives, sprite renderer,
solver scaffolding) into a kit both inline at build time. See `spec/06-shared-kit.md`.

## Non-negotiable invariants (STOP and ASK if blocked)
- **Loop commits locally; pushing is HUMAN-ONLY.** The autonomous loop commits locally and **never pushes**. A git remote may exist (GitHub backup + CI), but `git push` is a human action, gated by the `scripts/githooks/pre-push` guard (requires `ALLOW_PUSH=1`; activate with `git config core.hooksPath scripts/githooks`). Commit locally; revert to roll back.
- **No force-push, no history rewrite of `main`.** Never `git push --force` / `--force-with-lease` / a `+refspec`, and never rewrite history that `main` contains (the `protect-main` ruleset guards the remote too). This holds for the human-gated push as well.
- **No deploy outside the landing sequence.** `node scripts/deploy.mjs` runs only as the `/ship` → self-verify → review `VERDICT: PASS` → local commit sequence, followed by the continuous-deploy step above; never ad hoc, never before a green review. Deploy builds the runnable set that Cloudflare Pages publishes.
- **One agent at a time.** Never run the loop and a manual agent session on the repo simultaneously — concurrent writers corrupt each other's commits, deploys, and files.
- **Stay in the repo.** No out-of-repo writes; no secrets; no pipe-to-shell, sudo, destructive rm/reset.
- **Never commit red.** Tests + build green AND adversarial-review `VERDICT: PASS` before any
  commit (`bash scripts/codex-review.sh` — Claude Code headless by default; `REVIEW_CMD` overrides).
  **One carve-out:** art-only commits (paths under `assets/concepts/` or `assets/_src/`
  and nothing else) are gated by `validate-assets.mjs` green instead of the code review — see
  Working mode "art auto-commit". Any non-art path in the diff → full review applies.
- **Determinism.** Campaign/preset levels are a pure function of difficulty `d` (+ locale). No wall-clock in generation.
- **Targets readable by a child.** Words come from the curated concept catalog, bounded by board size; no obscure words.
- **Up to 5 fix+re-review cycles** per task; decide trivia yourself (log to `docs/decisions.md`),
  defer non-critical to `docs/backlog.md`, and follow the **Clarification & escalation policy**
  above — prefer a logged provisional decision over halting; escalate only when genuinely a user
  product/values call AND costly to reverse.

## Conventions
- Code, identifiers, comments, filenames, technical docs: **English**. Comment the **why**.
- User-facing strings: localised across all three locales in the same change.
- Plan-first for anything touching >2 files or the engine; small edits don't need it.

## Discovery hints
- Mechanic & rules → `spec/01-mechanics.md`. Content/i18n → `spec/02-content-catalog.md`.
- Generation + oracle → `spec/03-generation.md`. Difficulty → `spec/04-difficulty.md`.
- Modes/UI (incl. hangman quiz + help flow) → `spec/05-modes-and-ui.md`.
- Assets (pixel-art, ChatGPT prompt file) → `assets/_src/style.md` + `assets/_src/assets.json` (added when bunny style is frozen).

## Runtime
<!-- Node 22+. Bootstrap: copy the harness (ralph.*, hooks, codex-review.sh, gen-image.mjs,
     validate-assets.mjs, build.mjs) from claude-fully-autonomous-template-for-games and
     bunnys-math-quest. Build: `npm run build`. Test: `cd tests && node --test`. -->
