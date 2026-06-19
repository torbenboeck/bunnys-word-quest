# Tasks — Bunny's Word Quest

Work queue for the Ralph loop. Pick the first `- [ ]`, complete it fully, then move the
`- [x]` line to `## Done` (idempotency rule: each `T-NNN` appears exactly once across
`## Tasks` + `## Done`; never reuse IDs).

> **Feature-complete spec:** every design choice is resolved (`[DECISION]` in `spec/`); there
> are no `[OPEN]` items. Ralph can run the queue end to end without stopping to ask. If a real
> ambiguity surfaces mid-build, escalate per CLAUDE.md rather than guessing.

## Tasks

_Round-4 play-test fixes (v0.8.0, verification.md row-13 feedback), in priority order; T-046 (critical solvability), T-043 (no auto-tips), and T-047 (Random-mode picture-row overflow) have landed._ The Round-3 play-test fixes
(T-019..T-033), the conventions alignment (T-034), and the CI/CD §7 standardization (T-041) have
all landed. The one remaining gate is **verification.md row 13** (human play-test of look &
difficulty) — it never auto-flips. T-033 is a **standing routine**, not a one-shot: each future
iteration still runs the art-auto-commit check at its start (commit pending art-only changes, now
under `assets/concepts/` + `assets/_src/`, validate-gated) even though the queue is empty.

**Human follow-up (T-034 branch governance — the loop cannot push).** The loop renamed the
LOCAL branch `master` → `main` and updated every in-repo reference (CI trigger, docs). To
finish making `main` the default + production branch: `git push -u origin main`, set the
GitHub **default branch** to `main`, delete `origin/master`, set **Cloudflare Pages
production branch = `main`**, and re-apply branch protection. These are HUMAN actions
(non-negotiable invariant: the loop commits locally and never pushes).

## Done

- [x] T-050 **Menu "Quiz" → "Hangman", with difficulty + randomised, harder (row-13 #12).**
      The standalone hub tile is renamed Quiz → Hangman and now opens a Let/Mellem/Svær band
      selector that deals a fresh, harder, randomised round.
      *(Done: **(1) Rename** — changed only the `ui.quiz` VALUE to "Hangman" (kept the key for
      minimal blast radius) in lockstep across INLINE_DICTS ⇄ all three dict-*.md (dict-sync); the
      in-level help is already a hangman round, so the naming aligns. The quiz-overlay title
      (`t('ui.quiz')`) reads "Hangman" too. [PROVISIONAL]: "Hangman" is the same recognised loanword
      in da/en/de (rejected da "Galgeleg"/de "Galgenmännchen" — cleaner + matches the acceptance
      "shows Hangman in da/en/de"; reverse = edit the per-locale value). **(2) Band selector** — the
      tile now opens a `[data-hub-hangman]` sub-view with three `[data-hangman-band="…"]` tiles
      (Let/Mellem/Svær), parity with T-048's Random selector and reusing the SAME `RANDOM_BANDS`
      ranges (easy `d∈[1,4]`, medium `[5,10]`, hard `[11,18]`) + `RANDOM_BAND_KEYS`/`_LABELS`.
      **(3) Randomised + harder** — new `playHangman(band)` mirrors `playRandom`:
      `seed=drawSeed(); d=lo+(seed%(hi−lo+1)); startQuiz(d,seed,null)`. Before, the tile pinned the
      round to the player's LIVE campaign `d` (≈1–3 early on → "far too easy, fixed/easy set"); now
      each press randomises (fresh seed→fresh word) and scales with the band. `drawSeed` is the ONE
      sanctioned nondeterminism (outside the engine region); `genQuiz` stays a pure function of
      `(d,seed,locale)` — determinism untouched. Standalone NEXT → `playHangman(progress.hangmanBand)`.
      Persists `progress.hangmanBand` (default 'easy'; `loadProgress` fail-softs foreign/missing →
      'easy'; not a play mode, so no `progress.mode`/`randomRef`). Tests: `[data-hub-hangman]` +
      band tiles mirrored in `tests/lib/fake-dom.mjs`; ui-quiz standalone test routes tile → band
      selector → band tap, two new T-050 tests pin the in-band `d` draw + `genQuiz` determinism +
      randomisation across bands×seeds + per-band persistence (incl. localStorage) + band-tile→
      `playHangman` wiring; ui-modes persisted-shape key set gains `hangmanBand`, card title pins
      "Hangman", hostile-progress asserts bogus `hangmanBand`→'easy'; ui-help routes its two
      standalone opens through the band selector + quiz-title pins "Hangman"; e2e-features [2]
      asserts the tile reads "Hangman", opens a three-band selector, deals a round, and a hard-band
      tap persists + deals; e2e-mobile [9] taps a band tile (≥44px target) before the round. Gates
      green: lint OK (39 files), 19/19 unit files, engine sweep 360/0, all 3 e2e suites 0 problems,
      validate-assets 360/0 failures/3 dark advisories, build v0.12.0. Adversarial review PASS cycle
      1 (no blocking findings; folded its one doc nit — refreshed the stale `[DECISION-G]` "Quiz"
      prose in spec/05). spec/05 "Hangman picture quiz" + the progress-shape line gained normative
      `[DECISION]` notes. [DECISION]/[PROVISIONAL] entries in docs/decisions.md. Committed with
      explicit paths only. Continuous-deploy: minor bump v0.11.0 → v0.12.0 (feature), cut via
      `deploy.mjs` this iteration (UI change ships in index.html).)*

- [x] T-048 **"Tilfældig" difficulty selector Let/Mellem/Svær (row-13 #9).** Replaced the numeric
      MIN. BANE stepper with a Let/Mellem/Svær difficulty-band selector (math-quest Endless parity).
      *(Done: the Random hub now shows three band tiles — **Let/Mellem/Svær** (en EASY/MEDIUM/HARD,
      de LEICHT/MITTEL/SCHWER) — instead of the `MIN. BANE` `+`/`−` stepper. Each band is a
      contiguous `d`-range scaling the two spec/04 axes (board size + word count): **easy** `d∈[1,4]`
      (5×5–7×7, 1–2 words), **medium** `d∈[5,10]` (7×7–9×9, 3–4 words), **hard** `d∈[11,18]`
      (10×10–12×12 cap, 4–6 words), covering d=1..18 monotonically. Tapping a tile **starts a fresh
      in-band level immediately** (one tap = play, matching math-quest's `startEndless(diff)`); `d` is
      drawn uniformly inside the band — `d = lo + (seed % (hi−lo+1))` reusing the single sanctioned
      `drawSeed` (the ONLY nondeterminism; the level stays a pure function of `(d, seed, locale)` —
      determinism untouched, no new wall-clock/random). The chosen band persists as
      `progress.randomBand` ('easy'|'medium'|'hard', default 'easy'); `loadProgress` fail-softs any
      old/foreign value (incl. the retired numeric `randomMin`) to 'easy'. New trilingual
      `ui.difficulty`/`ui.easy`/`ui.medium`/`ui.hard` strings across INLINE_DICTS ⇄ all three
      dict-*.md (dict-sync; `ui.minLevel` removed). spec/05 "Modes" + spec/04 gained normative
      `[DECISION]` notes. Engine/oracle/generation untouched (band selection is UI-only). Tests:
      `tests/lib/fake-dom.mjs` `matches()` extended to `[attr="value"]` selectors (band tiles are
      `[data-band="..."]`); `ui-modes` stepper test rewritten to the band selector (three tiles,
      gentlest-first, da-DK labels; a Medium tap draws d∈[5,10] + persists; reboot/retry replay, NEXT
      redraws in-band) + a new per-band range sweep; hostile-progress asserts bogus band → 'easy';
      persisted-shape key set swaps `randomMin`→`randomBand`; `e2e-features.mjs` [17] drives the built
      hub (stepper gone, three labelled tiles, each band's presses deal fresh seeds inside its range);
      `e2e-mobile.mjs` T-047 section forces the biggest boards via `playRandom('hard')`. Gates green:
      lint OK (39 files), 19/19 unit files, build v0.11.0, engine sweep 360/0, all 3 e2e suites 0
      problems, validate-assets 360/0 failures/3 dark advisories. Adversarial review PASS cycle 1 (no
      blocking findings; folded its one substantive note — corrected the band board/word-count
      parentheticals in spec/decisions/source comment to match `difficultyParams` exactly).
      [DECISION]/[PROVISIONAL] entries in docs/decisions.md. Committed with explicit paths only.
      Continuous-deploy: minor bump v0.10.0 → v0.11.0 (feature), cut via `deploy.mjs` this iteration
      (UI change ships in index.html).)*

- [x] T-045 **Dead-end help: flag it + arrow the way out (row-13 #3/#3A — user decision).**
      When an earned hint finds the bunny in a dead-end, the board now flags it + arrows the way out.
      *(Done: **runtime probe FIRST** (CLAUDE.md) drove the design. A within-word dead-end (the player
      walked a wrong decoy branch with no forward completion — `hintCells` empty) is detected in
      `setMarker`, which then renders an **escape route** (reusing T-044's marker+arrow drawing) plus a
      trilingual **dead-end banner** `[data-deadend]` (`ui.deadEnd` "Blindgyde"/"Dead end"/"Sackgasse",
      added across INLINE_DICTS ⇄ all three dict-*.md, dict-sync). **Key correctness finding:** the
      escape MUST be computed over the ACTUAL runtime move graph, not naive history backtracking —
      because "a forward match always wins over the undo" (spec/01), tapping the came-from cell
      re-spells forward when it also carries the next letter, making a hand-rolled backtrack
      un-walkable (verified: a pure-backtrack escape failed the `applyMove` replay on en-US d=16 seed=4
      + others). New DOM-free engine fn `escapeRoute(grid, history)` BFS's the `applyMove` graph for the
      shortest sequence to a forward-solvable cell (the branch point — usually a single legal undo),
      then appends the first correct forward cell (`hintCells` from there): "back to the branch point,
      then the first cell of the correct way forward" (task contract; the forward cell is included).
      Determinism untouched (pure, no random/clock; `ESCAPE_MAX_DEPTH=40` bound; runs only in a
      dead-end). **Traps left as-is:** a runtime sweep found ~1.4% of reachable dead-ends (8/564) are
      genuinely inescapable (every undo shadowed by a forward match) — a pre-existing generation
      artifact the task explicitly says to leave alone; for a trap `escapeRoute` returns `{cells:[]}`,
      the banner still shows, and Restart (T-038) is the recourse ([PROVISIONAL] in docs/decisions.md —
      a follow-up could reject such levels in generation, T-046-style). Tests: new
      `tests/escape.test.mjs` (engine — null when not a dead-end; a dead-end yields a runtime-walkable
      backtrack+forward escape replayed through `applyMove`; sweep asserts every escapable dead-end
      recovers, rare traps tolerated); `tests/ui-help.test.mjs` (T-045 — drive into a dead-end, solve
      the gate, assert banner + escape arrows == the engine's escape cells, walk it via live `move()`
      and confirm recovery); `e2e-features.mjs` [16] mirrors it against the built artifact. spec/05
      "In-level hint" gained a normative `[DECISION]`. Gates green: lint OK (39 files), 19/19 unit
      files, engine sweep 360/0, all 3 e2e suites 0 problems, validate-assets 360/0 failures/3 dark
      advisories, build v0.10.0. Adversarial review PASS cycle 1 (no blocking findings). Committed with
      explicit paths only. Continuous-deploy: minor bump v0.9.0 → v0.10.0 (feature), cut via
      `deploy.mjs` this iteration.)*

- [x] T-044 **Directional arrows on hinted cells (row-13 #2).** When a tip is shown (after the
      help flow), each highlighted cell now also carries an 8-dir arrow pointing along the route.
      *(Done: the earned hint (T-036/T-043 lightbulb gate) already lit up to `HINT_REVEAL_LATER`
      (=3) live-route cells via `hintCells`; T-044 overlays a directional arrow on each so the child
      sees the ORDER/direction to walk, not just WHICH cells. `setMarker()` now asks `hintCells` for
      ONE extra look-ahead cell (`HINT_REVEAL_LATER + 1`) so the LAST highlighted cell still has a
      following cell to point at, but still highlights only the first 3 (gentle-nudge contract
      unchanged). New `addHintArrow(el, cell, next, prev)`: arrow dir = `Math.sign` of (next − cell);
      when the word ends within the reveal (no following cell) it falls back to the bunny's travel
      direction INTO the cell (from `prev` = the previous hint cell, or the bunny for the first), so
      EVERY highlighted cell always carries a meaningful arrow. Eight glyphs ↖↑↗←→↙↓↘ keyed by the
      unit (dr,dc); the cell records `data-dir` for tests. Rendered as a `.hint-arrow` corner badge
      (`position:absolute` bottom-right, `pointer-events:none`) over a now `position:relative` `.cell`
      — never occludes the cell's own letter (itself a cue) nor blocks the tap target. Pure
      presentation — engine/oracle/`hintCells`/determinism/dict untouched, no new strings (locale-
      neutral glyphs); the arrows are drawn from the LIVE route so they always match a genuine next
      step. spec/05 "In-level hint" gained a normative `[DECISION]`. Tests: ui-help (T-044) — solve
      the gate on a calm d=4 level, assert every `.marker` carries a `.hint-arrow` whose glyph matches
      its `data-dir`, then reconstruct the chain by following the arrows and assert it forms ONE route
      (single head, head adjacent to the bunny, visits every marker exactly once); e2e-features [14]
      adds the same checks against the built HTML. Genuine guards — `.hint-arrow` does not exist in the
      pre-T-044 build. Gates green: lint OK (38 files), 18/18 unit files, engine sweep 360/0, all 3
      e2e suites 0 problems, validate-assets 360/0 failures/3 dark advisories, build v0.9.0.
      Adversarial review PASS cycle 1 (no blocking findings; one negligible cosmetic note — a 1px
      bottom badge overflow — left as-is). [DECISION]/[PROVISIONAL] entries in docs/decisions.md.
      Committed with explicit paths only. Continuous-deploy: minor bump v0.8.6 → v0.9.0 (feature),
      cut via `deploy.mjs` this iteration (UI change ships in index.html).)*

- [x] T-047 **"Tilfældig": concept image overflows its scroll window (row-13 #8).** In Random
      mode the target picture row couldn't fit inside its scroll window.
      *(Done: **runtime-probed root cause first** (CLAUDE.md) — `.board-viewport` carried a brittle
      magic reservation `max-height:calc(100dvh - 230px)` with the play screen in normal document
      flow. In Random mode the player routinely lands on the biggest boards (`d` up to
      `randomMin(36)+RANDOM_SPREAD-1 = 40`, a 12×12 board), where header + board exceeded the
      reservation and the **page itself** grew taller than the screen (probe: iPhone-SE 320×568
      overflowed ~7px); the unpinned header could then scroll, taking the concept-picture row
      (`.hud-target`) with it. **Fix (pure CSS/layout):** `.play-screen` becomes a flex column
      `display:flex; flex-direction:column; max-height:calc(100dvh - 36px)` (36px = main's 12px top
      + 24px bottom padding), `> header { flex:0 0 auto }` pins the picture row (never compressed),
      and `.board-viewport { flex:1 1 auto; min-height:0 }` takes the remaining column space and
      scrolls the board **internally** instead of the page growing. `max-height` (not `height`)
      keeps small boards top-aligned (column shrinks to content); the board's `margin:auto` still
      centres small boards and scrolls oversized ones from their true edge ([DECISION-F], unchanged).
      Engine/oracle/determinism/dict/strings untouched; mode-agnostic but most visible in Random.
      **Test:** e2e-mobile gains a T-047 section over BOTH phone viewports AND a desktop viewport
      (the task's acceptance surface) — enter Random at `randomMin=36` (biggest boards) and assert
      `[data-picto]` sits fully within the viewport and the page never overflows vertically. Genuine
      guard: it FAILs against the pre-fix build (iPhone-SE vertical overflow), passes after. Gates
      green: lint OK, 18/18 unit files, engine sweep 360/0, all 3 e2e suites 0 problems,
      validate-assets 360/0 failures/3 dark advisories, build v0.8.6. Adversarial review PASS cycle 1
      (no blocking findings; one non-blocking note — the test mutates the live `progress()` object,
      consistent with the harness's existing patterns). [DECISION]/[PROVISIONAL] entries in
      docs/decisions.md. Committed with explicit paths only. Continuous-deploy: patch bump
      v0.8.5 → v0.8.6, cut via `deploy.mjs` this iteration (layout change ships in index.html).)*

- [x] T-049 **da-DK "JET" → "FLY" (row-13 #10).** The `jet` concept's da-DK label was "JET";
      "FLY" is the natural, idiomatic Danish word for the aircraft picture.
      *(Done: changed ONLY the da-DK label `JET` → `FLY` in lockstep across the two
      catalog-sync artifacts — `catalog.json` (source of truth) and the inline `CATALOG` in
      `src/index.src.html` (`tests/catalog.test.mjs` `deepStrictEqual` holds) — plus the
      rebuilt obfuscated `index.html`. en-US/de-DE stay `JET`; the locale-neutral id `jet` and
      `assets/concepts/jet.png` are untouched (single-locale catalog edit is legitimate — catalog
      words are language-specific per spec/02; the "localise across all three" rule governs UI
      strings in INLINE_DICTS, not catalog words). Determinism untouched: FLY is 3 letters like
      JET, all in the da-DK alphabet `^[A-ZÆØÅ]+$`, so difficulty band membership (d=1, tier 3–4)
      and the construct-and-verify + BFS oracle are unaffected; no frozen oracle/gen fixture
      references `jet` (the da-DK frozen case is d=1 ARM). No "FLY" collision with another da-DK
      word; dicts carry no catalog words (dict-sync needed no change). Gates green: 18/18 unit
      files, lint OK, build v0.8.5, engine sweep 360/0, all 3 e2e suites 0 problems, validate-assets
      360/0 failures/3 dark advisories. Adversarial review PASS cycle 1 (no actionable findings; it
      decoded the obfuscated `index.html` to confirm da-DK now uses a distinct string index from the
      shared en/de JET — FLY landed in the artifact). Committed with explicit paths only.
      Continuous-deploy: patch bump v0.8.4 → v0.8.5, cut via `deploy.mjs` this iteration (content
      change ships in index.html).)*

- [x] T-051 **"Tilbage" from hangman returns to the last play level, not the menu (row-13 #13).**
      Pressing Back out of the standalone hangman/quiz dropped the player onto the last main-game
      level instead of the hub.
      *(Done: the single `[data-quiz-back]` button is shared by three round types, so a blanket
      `openHub` would wrongly yank a lightbulb-help user out to the menu and break the interstitial's
      forgiving "skip continues the campaign" flow. New `quizBack()` wrapper branches on the round's
      ORIGIN — captured BEFORE `closeQuiz` clears the flags: a **standalone** quiz (hub Quiz tile;
      `!quiz.help && !quiz.after`) closes then `openHub()`; a **help** round (`quiz.help`) and a
      campaign **interstitial** (`quiz.after`) keep plain `closeQuiz` (return to the interrupted board
      with any earned hint / run the campaign continuation). Pure UI — engine/oracle/determinism/dict
      untouched, no new strings (reuses `ui.back`). spec/05 "Hangman picture quiz" gained a normative
      `[DECISION]` note on the reached-from Back rule (spec is normative). Tests: ui-quiz standalone
      BACK now asserts the hub is shown (was "untouched board"); ui-quiz keyboard-guard asserts keys
      stay inert on the returned hub until `closeHub()`; ui-help help-round BACK gains a hub-stays-
      hidden guard against mis-routing; e2e-features [2] + e2e-mobile [9] assert BACK→hub. **Test-env
      adjustment (not a behaviour hack):** the e2e suites enter later modes via programmatic
      `playCampaign()` etc., which (unlike the tile click handlers) do NOT `closeHub()`; since
      standalone BACK now leaves the hub open, e2e-features [2] + ui-help's overlay-guard sweep add an
      explicit `closeHub()` so subsequent programmatic play* entries run against a visible board (a
      real player always re-enters play through a hub tile, which closes the hub). Gates green: 18/18
      unit files, lint OK, build v0.8.4, engine sweep 360/0, all 3 e2e suites 0 problems, validate
      360/0 failures/3 dark advisories. Adversarial review PASS cycle 1 (no blocking findings; folded
      its one non-blocking note — the help-round hub-hidden guard). [DECISION]/[PROVISIONAL] entries
      in docs/decisions.md. Committed with explicit paths only. Continuous-deploy: patch bump
      v0.8.3 → v0.8.4, cut via `deploy.mjs` this iteration (UI change ships in index.html).)*

- [x] T-043 **Tips must NEVER auto-appear — only via the help flow (row-13 #1,#11).** Tips leaked
      automatically (random mode: none on the first level, then a hint on the next — "felt like every
      other board"); the only intended path is the lightbulb hangman gate.
      *(Done: removed ALL automatic in-level hint rendering — `setMarker()` now early-returns unless
      `game.hintEarned` is set, deleting the T-035 `d<=3` teaching auto-hint branch (the unused
      `HINT_AUTO_MAX_D`/`HINT_TUTORIAL_MAX_D` constants went with it; `HINT_REVEAL_LATER`=3 stays for
      the earned path). The ONLY way a marker renders now is the T-036 lightbulb gate: solving a
      hangman round sets `hintEarned`, `setMarker` reveals up to 3 live next-step cells via
      `hintCells`, and the next successful `move()` consumes it. This fixes the random-mode leak at
      the source — every random/campaign/preset draw is a fresh level, so the board is always calm
      until the gate is solved, in every mode and at every difficulty. Pure presentation —
      engine/oracle/determinism/dict untouched, no new strings. **[PROVISIONAL]** the task text said
      "after the player completes the 5 hangman rounds"; the live model is the single gating round
      ([DECISION-H], revised 2026-06-17) — kept as-is (the round count is a separate frozen decision,
      not part of T-043's "Do:"; the hint already appears "after the help flow" with one round).
      spec/05 "In-level hint" rewritten to "NEVER auto-shown; ONLY ever EARNED via the lightbulb" so
      spec (normative) and code agree. Tests: ui-playthrough (boot calm; ZERO markers across
      d∈{1,2,3,4,6,9} at start AND mid-play; positive control — the d=2 gate still earns a 1..3-cell
      adjacent hint); ui-help (the old "tutorials auto-show" test INVERTED — d=1/d=3 calm, the gate
      still earns on a tutorial level); e2e-features [14] (tutorials calm, 5 random draws calm, the
      earned gate still lights 1..3 adjacent cells). All FAILED against pre-fix code (boot-marker, the
      inverted tutorial assertions). Gates green: 18/18 unit files, lint OK, build v0.8.3, engine
      sweep 360/0, all 3 e2e suites 0 problems, validate-assets 360/0 failures/3 dark advisories.
      Adversarial review PASS cycle 1 (no actionable findings; it decoded the obfuscated `index.html`
      to confirm `setMarker` has no residual `matched>0`/`d>3` branch — build matches source).
      [DECISION]/[PROVISIONAL] entries in docs/decisions.md. Committed with explicit paths only.
      Continuous-deploy: patch bump v0.8.2 → v0.8.3, cut via `deploy.mjs` this iteration (UI change
      ships in index.html).)*

- [x] T-042 **One-shot tutorial/intro popups are re-firing (row-13 #4,#5,#6).** The first-encounter
      popups (Velkommen/Mure/Flere ord/Stjerner) reappeared when they should show once ever.
      *(Done: **root cause** — on a cold boot the rules explainer (T-020) opens over level 1, so
      `maybeShowLevelTutorial`'s modal-stacking guard DEFERS the Welcome card; deferred means it
      never marks itself seen, so it surfaces on the next *present* with no modal open — a later
      level (the play-test saw "Velkommen" on bane 11) or a Restart (the "start forfra" cascade on
      bane 12). **Fix:** (1) **gate Welcome to `progress.mode==='campaign' && game.d===1`** in
      `maybeShowLevelTutorial`, so it can only ever appear on the very first board regardless of
      whether it managed to show there (call-order safe: `startLevel` sets `game.d`/the play* entry
      sets `progress.mode` before `presentLevel`→`maybeShowLevelTutorial`); (2) **`presentLevel`/
      `startLevel` gain a `showIntro` flag** wrapping all three level-start cues
      (first-encounter card + recurring banner + swipe tip); **`restartLevel` (T-038) and `devJump`
      (T-026) pass `false`** — a replay/inspection of an already-entered level never re-runs the
      cascade. A fresh mode entry (campaign/preset/random) and Retry keep the default `true`. No new
      strings (gating only); engine/determinism/dict untouched (pure UI). Tests: ui-intro gains a
      Welcome-gate test (loops d=2..6 with `seen-welcome` CLEARED so the *gate*, not the flag, must
      block; positive control re-enters d=1) + a restart-shows-nothing test (clears all four seen
      flags, asserts restart opens no card and marks nothing seen — both FAIL under pre-fix code);
      e2e-features [15] plays campaign 1..12 asserting each card fires ≤1× and Welcome never after
      level 1, then restarts asserting tut/banner/swipe all hidden (the banner is the load-bearing
      regression catcher — the old path called `showLevelIntro()` on every present). Gates green:
      18/18 unit files, build v0.8.2, engine sweep 360/0, all 3 e2e suites 0 problems, lint OK,
      validate 360/0 failures/3 dark advisories. Adversarial review PASS cycle 1 (no actionable
      findings; it decoded the obfuscated `index.html` to confirm the build matches source).
      [DECISION] entries in docs/decisions.md (Welcome level-1 gate + its accepted tradeoff that a
      default-config first-timer who keeps "show rules at startup" ticked sees the rules explainer
      as the greeting instead of the Welcome card; the `showIntro` flag). Committed with explicit
      paths only. Continuous-deploy: patch bump v0.8.1 → v0.8.2, cut via `deploy.mjs` this
      iteration (UI change ships in index.html).)*

- [x] T-046 **(CRITICAL) Multi-word level solvability + hint on words ≥2 (row-13 #7).** Every
      word in a chain must be solvable from wherever the previous word ends; the in-level hint must
      return a route for any word index.
      *(Done: **runtime probe FIRST** (CLAUDE.md) confirmed the failure class before any change — on
      a FULL letter grid the bunny does not lift between words, so an earlier word can be spelled
      along an UNINTENDED valid path (a cross-word letter coincidence the fill rule's per-route ban
      can't cover) and banked at a cell from which a later word's first letter is unreachable: a
      forward STRAND at a word boundary. `solveLevel` still passes (the intended route exists), which
      is exactly why construct-and-verify let it through and why the lightbulb hint — computed forward
      from the live cell — was empty there (both reported symptoms are this one class). Probe: **~31%
      of multi-word levels at d=8..14 were strandable**. **Fix:** new DOM-free engine function
      `chainEntriesSolvable(level)` — from the start cell it propagates the set of cells where each
      word can END (= the next word's entry cell, since `applyStep` returns the last-letter cell on
      completion) and requires EVERY reachable entry to be able to complete its word; `generateCore`
      now ANDs it into the accept condition (reject-and-reroll). Reuses `applyStep`, so it agrees with
      the runtime move()/oracle exactly; determinism untouched (pure, no Math.random/wall-clock).
      **Post-fix: 0/8400 strandable; d=12 keeps its full 5-word count in all 1200 cases (no difficulty
      collapse); the gate adds ~1.9s/8400 levels.** The two frozen generator fixtures (gen-d4-en,
      gen-d9-de) were already robust → no refreeze; engine sweep 360/0 unchanged. **hintCells was NOT
      index-broken** — its emptiness at word index ≥1 was a downstream symptom of the strand, fixed
      upstream; no hintCells/setMarker change (documented in docs/decisions.md; within-word dead-ends
      stay scoped to T-045). New `tests/chain-solvability.test.mjs` (4 subtests): a hand-built
      STRANDABLE level proves the detector catches what `solveLevel` cannot (solvable=true yet
      chainEntriesSolvable=false, with the empty-hint symptom reproduced); a generator sweep over
      d∈{8,10,11,12,13,14,16}×3 locales×41 seeds asserts the guarantee; a replay test asserts
      `hintCells` returns a non-empty legal route at every word-index ≥1 boundary entry. Gates green:
      18/18 unit files, lint OK, build v0.8.1, engine sweep 360/0, all 3 e2e suites 0 problems,
      validate-assets 360/0 failures/3 dark advisories. Adversarial review PASS cycle 1 (no actionable
      findings; two non-blocking notes — the Done-move performed at this commit step, and a loose
      sweep bound the decision-doc probe already covers). [DECISION] entries in docs/decisions.md.
      Committed with explicit paths only. Continuous-deploy: patch bump v0.8.0 → v0.8.1, cut via
      `deploy.mjs` this iteration (engine change ships in index.html).)*

- [x] T-041 **Standardize CI/CD + hosting to series-conventions §7 ("CI/CD standard").**
      Tooling/CI/hosting hygiene only — no game/engine/dict change; verified against the §7
      reference implementation (bunnys-history-quest).
      *(Done: **(0) §7 synced** into `docs/series-conventions.md` — the in-repo copy predated it
      (ended at §6); appended the full §7 text verbatim from `../bunny-series-conventions.md`.
      **(1) Node 22** — new `.nvmrc` = `22`; CI `node-version: '20'` → `'22'`; the FULL local gate
      re-run on Node 22.13.0 via nvm: lint OK, build + 297 unit subtests, all 3 e2e suites 0
      problems, validate-assets 360/0 failures/3 dark advisories. **(2) Lint gate (the big delta —
      word-quest had none):** added devDeps `eslint@8.57.1`, `@eslint/js@8.57.1`,
      `eslint-plugin-promise@6.6.0`, `globals@13.24.0`; ported history-quest's `eslint.config.mjs`
      + `scripts/lint.mjs`, adapted to this repo's `@@ENGINE_START@@`/`@@ENGINE_END@@` anchors via
      the existing `tests/helpers.mjs` `engineSource()` extractor → `eslint-tmp/engine.generated.mjs`,
      determinism ban (no `Date`/`Math.random`/`performance.*`) scoped to that slice; browser globals
      for `tests/**`; `"lint": "node scripts/lint.mjs"`; gitignored `eslint-tmp/`. **Fixed all real
      violations** surfaced (13): empty `catch (e) {}` → optional-binding `catch { /* ... */ }` in the
      three e2e files; unused destructures/loop-binding/forEach-index in 5 test files +
      `tests/lib/schema-validator.mjs`; a real promise-executor footgun in `scripts/gen-image.mjs`
      (`new Promise((r) => setTimeout(r, 800))` → block body so the executor returns nothing +
      `param-names`). **Determinism ban verified genuinely firing** — injected `Math.random()` into
      the engine region → lint FAILed with the determinism message, then restored the source
      byte-for-byte. **[PROVISIONAL] deviation:** `eslint-tmp/**` is NOT in the eslint `ignores`
      array (the task's literal delta said it should be) — ESLint flat config cannot un-ignore a file
      under a `dir/**`-ignored directory (the `!`-negation was verified non-working: the slice stayed
      "File ignored", silently disabling the ban). The §7 reference (history-quest) omits it for the
      same reason; the dir is gitignored instead. Logged in docs/decisions.md. **(3) CI step parity:**
      rewrote `.github/workflows/ci.yml` to the §7 order — checkout → setup Node 22 → `npm ci || npm
      install` → `npm run lint` → `npm run build` → verify `index.html` emitted → Chromium via `node
      node_modules/playwright-core/cli.js install --with-deps chromium` (replaced the `npx playwright
      install` form) → e2e-play/features/mobile → **verification.md DONE gate**; kept
      `workflow_dispatch` + `pull_request`/`push:main` triggers; `timeout-minutes: 15`. **(4) Hosting
      cruft:** confirmed root has NO `netlify.toml`, NO `.nojekyll` (already clean); `scripts/deploy.mjs`
      ships only index.html + assets minus `_src/` + manifests + sw + `_headers` (no cruft). **(5) Branch
      hygiene:** local `master`→`main` already done (T-034); the GitHub default-branch flip +
      `origin/master` deletion + Cloudflare production-branch set remain the documented HUMAN follow-up
      (loop never pushes) — re-flagged, server-side untouched. **Heads-up (intended):** the DONE-gate
      keeps CI RED until row-13 flips `verification.md` to `DONE` — the §7 "not yet shippable" signal,
      not a misconfig. Adversarial review PASS cycle 1 (no blocking findings; obs #1 prebuild-runs-only-
      test matches the §7 reference exactly, obs #3 lint-regression-guard filed to docs/backlog.md).
      **[PROVISIONAL] No version bump / deploy** — nothing in this change ships in `deploy/latest/`
      (CI yaml, eslint config/script, `.nvmrc`, docs, devDeps, lint-only test/script fixes), so a
      deploy would re-cut a byte-identical bundle bar a version stamp; `index.html` (rebuilt for the
      gate, src unchanged) reverted to drop obfuscator name-mangling churn. Committed with explicit
      paths only.)*

- [x] T-040 **Cloudflare Pages continuous deployment (Bunny-series parity).** word-quest had CI
      but no CD; now `deploy/latest/` is a clean CF Pages publish dir with the headers it needs.
      *(Done: (1) new `_headers` at the repo root — CF Pages syntax (path line + indented
      `Header: value`), mirroring math-quest's `netlify.toml`: `/index.html` → `text/html`,
      `/service-worker.js` → `text/javascript`, and a single wildcard `/manifest-*.webmanifest` →
      `application/manifest+json` rule covering all three T-039 locale manifests, each with
      `Cache-Control: public, max-age=0, must-revalidate` so a returning player's browser always
      revalidates the entry doc + SW (network-first `bwq-runtime-v1`) + install metadata against a
      new deploy. (2) `scripts/deploy.mjs` now ships `_headers` into both `deploy/<version>/` +
      `deploy/latest/`: extracted the runnable-set definition into exported `rootRuntimeFiles(root)`
      (manifests + `service-worker.js` + `_headers`) + `assetFilter`, guarded `main()` behind an
      `isMain` check so importing the module is side-effect-free, and added a post-copy assertion
      that fails the deploy if `_headers` is missing from either dir. The `_src`-leak guard +
      version guard + byte-equal sanity all preserved. (3) `docs/cloudflare-pages-setup.md`
      documents the one-time human CF setup (connect repo, production branch `main`, preset none,
      build command none, output dir `deploy/latest`; HTTPS automatic → PWA-installable).
      Publishing `deploy/latest/` (not the repo root) keeps `src/` + `assets/_src/` from leaking.
      New `tests/deploy.test.mjs` (4 subtests): `_headers` in the runnable set, `assetFilter`
      excludes `_src/`+zips both separators, all three Content-Type rules present, `must-revalidate`
      + `max-age=0` on each — imports deploy.mjs directly (real assert, not a text-scan).
      17/17 unit files + build v0.7.0 + engine sweep 360/0 + all 3 e2e suites (0 problems) +
      validate-assets (360 entries, 0 failures, 3 dark advisories) green; adversarial review PASS
      cycle 1 (no actionable findings). [PROVISIONAL] entries in docs/decisions.md (CF `_headers`
      vs TOML, wildcard manifest rule, root-source + export-for-test). Recommended `e2e-serve.mjs`
      PWA-install smoke test filed in docs/backlog.md (non-blocking). Committed with explicit paths
      only. Continuous-deploy: cut a release via `deploy.mjs` this iteration. **Push + GitHub
      default-branch + CF production-branch setup stay HUMAN-only.**)*

- [x] T-039 **Per-locale PWA manifest names (spec/05 Branding drift).** en-US/de-DE PWA installs
      showed the da-DK store name; now each locale drives its own manifest.
      *(Done: added three `manifest-<locale>.webmanifest` files (da-DK/en-US/de-DE), each enriched to
      Bunny-series parity — `lang`, `"dir":"ltr"`, `"categories":["games","education"]`, a localised
      `description`, and `"purpose":"any"` on the two non-maskable icons (maskable keeps `"maskable"`).
      The `<link rel="manifest" data-manifest href="manifest-da-DK.webmanifest">` defaults to da-DK and
      `localize()` swaps the href to `manifest-<LANG>.webmanifest` on every language switch (alongside the
      title), so an installed en/de app shows the right name. **Single source of truth:** added BOTH
      `meta.shortName` and `meta.description` to all three dicts (INLINE_DICTS ⇄ dict-*.md, dict-sync;
      implementer's call logged in docs/decisions.md) so `name`/`short_name`/`description` all derive from
      the Meta block — rejected per-locale manifest literals (drift risk) and omitting description (loses
      parity). Retired the generic `manifest.webmanifest` (was a dangling `<link>` ref — no file existed);
      `scripts/deploy.mjs` now globs `manifest-*.webmanifest` instead of the single name. **No SW change**
      (runtime cache-on-fetch; grep-confirmed it never referenced the manifest → no 404). Tests: new
      `tests/manifest.test.mjs` (name/short_name/description/lang === dict meta per locale, all-other-fields
      structural identity = no-drift guard like dict-sync, icon-purpose parity, generic file retired,
      src default + swap); `i18n.test.mjs` meta block pinned to the 5-key set + shortName/description
      assertions; `e2e-features.mjs` [5] asserts the manifest `<link>` href swaps to the locale file across
      de/en/da. 16/16 unit files + build v0.6.0 + engine sweep 360/0 + all 3 e2e suites (0 problems) +
      validate-assets (360 entries, 0 failures, 3 dark advisories) green; adversarial review PASS cycle 1
      (two non-blocking notes — SW manifest ref [confirmed none] + cosmetic `id:"/"` vs `scope:"./"` mix
      inherited from the original manifest; no action). Committed with explicit paths only. Continuous-deploy:
      cut a release via `deploy.mjs` this iteration.)*

- [x] T-034 **Align to Bunny-series conventions.** Per `../bunny-series-conventions.md` — added a
      copy as `docs/series-conventions.md`. (1) `main` branch + (2) one-tree asset layout + (3)
      `.gitignore`/docs. One commit, all gates green, review PASS cycle 2.
      *(Done: **(2) One-tree asset layout** is the bulk. The 180 runtime concept sprites moved
      `art/concepts/` → **`assets/concepts/`** (git-mv, history preserved); all authoring files
      (`assets.json` gen-image manifest, `style.md`, the art-track docs, the T-030 merge inputs,
      `bunny-style-ref.png`, the Codex `_incomming/` inbox) moved into **`assets/_src/`**; the
      top-level **`art/` directory is retired**. ~540 path strings rewritten in lockstep
      (`catalog.json` source-of-truth + the inline `CATALOG` in `src/index.src.html` — dict/
      catalog-sync holds — + the manifest's `file` fields), plus every path-coupled script
      (`validate-assets.mjs` `CONCEPT_DIR_RE` scope regex + default-manifest path; `trim-sprites.mjs`
      default dir; `gen-image.mjs` style/manifest paths; `merge-new-concepts-100.mjs`; the python/ps1
      authoring one-offs) and every test (`catalog`/`ui`/`helpers`/`png-lib`/`ui-rules` units +
      `e2e-features` — the synthetic dark-sprite fixture moved under the new scope regex too).
      New **`scripts/deploy.mjs`** (the tooling continuous-deploy was deferred to T-034 for):
      copies the runnable set `index.html` + `manifest.webmanifest` + `service-worker.js` +
      **all of `assets/` EXCEPT `assets/_src/`** (and `*.zip`) + `version.txt` into
      `deploy/<version>/` + a fresh plain-copy `deploy/latest/` (rm-then-copy → no stale cruft;
      version guard against a stale build; `_src`-leak assertion). The runtime-cache SW gained an
      explicit `/_src/` never-cache guard (word-quest uses runtime-cache, not a precache manifest —
      logged [PROVISIONAL], full precache SW filed in backlog). **(1) Branch:** renamed the LOCAL
      branch `master` → `main` + updated the CI `push` trigger and docs; the GitHub default /
      `origin/master` deletion / Cloudflare production-branch switch are HUMAN follow-ups
      (invariant: the loop never pushes) — documented in `## Tasks` above. **(3)** `.gitignore`
      gained `*-tmp/` and relocated the `_incomming/` ignore under `assets/_src/`; `assets/README.md`
      (new) + CLAUDE.md document `assets/` as ship-only minus `_src/`. Gates: 15/15 unit files +
      build v0.5.0 + validate (360 entries, 0 failures, 3 dark advisories) + engine sweep 360/0 +
      all 3 e2e suites (0 problems, no page errors → sprites load from the new path) green.
      Adversarial review: cycle 1 FAIL (one CRITICAL: `deploy.mjs` omitted the root
      `manifest.webmanifest` that `index.html` links → fixed, plus folded the two non-blocking nits:
      `author-new-words.py` write paths, stale `art/` comments in src); cycle 2 **PASS**. Resolved
      the standing T-034 deploy-hygiene backlog item; [PROVISIONAL] entries (sprite dir vs taxonomy,
      runtime-cache SW vs precache, local-rename-only branch) in `docs/decisions.md`. Committed with
      explicit paths only. Continuous-deploy: cut v0.6.0 via `deploy.mjs` this iteration — the
      deferral chain T-023..T-038 lifts now that the tooling + clean layout exist.)*

- [x] T-038 **In-level "begin again" restart button.** Add a Restart icon button to the top bar
      that restarts the current level (`startLevel(game.d, game.seed)`) from the start cell without
      leaving the play screen or changing progress; trilingual `aria-label`/`title` (dict-sync).
      Per revised `spec/05` "Top bar".
      *(Done: new circular-arrow `[data-restart]` icon button in the top bar between Help and Rules
      (spec/05 order Menu·Help·Restart·Rules). `restartLevel()` = `startLevel(game.d, game.seed)`
      with a null guard — identical reload semantics to Retry, so it replays the same deterministic
      level from the start cell, stays on the play screen, opens no overlay, and (like Retry) keeps
      `game.devJump` set so restarting a dev-jumped level remains an inspection (T-026 contract; no
      campaign unlock). Pure UI — determinism/engine/oracle untouched. New trilingual `ui.restart`
      ("Begynd forfra" / "Start over" / "Neu starten") through `localize()`'s icon-button loop,
      added across `INLINE_DICTS` ⇄ all three `dict-*.md` (dict-sync). Exposed `window.BWQ.restartLevel`;
      fake-dom mirror grew `[data-restart]`. **Two mobile touch-correctness fixes (the task's
      "prior collided attempt" hint — both verified via e2e):** (a) a 12px **TAP_SLOP dead-zone**
      so a stationary tap is not mis-traced into a drag/back-step when the board reflows under a
      still finger (gate on finger travel vs the press point, not on which cell sits under the
      unchanged point; the release-tap still resolves as a single step); (b) a **winning-tap
      trailing-`click` guard** — a touch tap's synthetic compatibility `click` would land on the
      Retry/Next button the win overlay just revealed and silently restart/advance, so a one-shot
      capture-phase swallow is armed on a board-gesture win and disarmed by the next genuine
      `pointerdown` (the ghost click is the only click with no preceding pointerdown; timer-free,
      no race with a deliberate Retry tap). This bug reproduces against pristine `HEAD` in this
      Playwright/Chromium env (it crashes the existing tap-to-win e2e-mobile section). Tests: ui-modes
      (restart resets to start on the play screen + dev-jump-stays-inspection), ui-rules + e2e-features
      [5] (per-locale aria-label incl. restart), fake-dom wiring, e2e-mobile [5b] restart button
      (≥44px, mid-play reset, progress untouched) + [5c] ghost-click guard + [5d] TAP_SLOP dead-zone
      — [5c]/[5d] verified to FAIL when their fix is neutered (genuine guards). 15/15 unit files +
      build v0.5.0 + 360-sweep + all 3 e2e suites (0 problems) + validate (360 entries, 0 failures,
      3 dark-sprite advisories) green; adversarial review PASS cycle 1 (one non-blocking note: this
      tasks.md move, folded here). [PROVISIONAL] entries in docs/decisions.md (TAP_SLOP value,
      click-guard design, label wording). Committed with explicit paths only. **Continuous-deploy
      DEFERRED to T-034** — same standing call as T-035/T-036/T-037: the deploy area is
      unscripted/inconsistent (no `deploy.mjs`) until T-034 lands the tooling + asset-layout fix;
      `deploy/latest` still renders for play-testing via a rebuild.)*

- [x] T-037 **Hangman deals FRESH words each press (not the same set).** `genHelp(d, locale,
      nonce)` uses the nonce to select the WORD, so consecutive lightbulb presses deal a DIFFERENT
      picture word, bounded by the difficulty window. Supersedes the old "word selection stays
      nonce-independent" rule. Per revised `spec/05` "Help flow" [DECISION] (2026-06-17).
      *(Done: `genHelp` now orders the eligible pool gentlest-first — shortest words; the fixed easy
      set `HELP_FIXED` at d=1 — and ROTATES it by the nonce: press n starts at offset `n % len`,
      wrapping, taking `HELP_ROUNDS` words. The UI consumes `picks[0]`, and rotation-by-1 of a
      distinct-element list is GUARANTEED to differ from its neighbour, so freshness is
      deterministic (never a flaky "maybe it repeats" sample). **Nonce-0 back-compat preserved
      byte-for-byte:** at `n=0` `start=0` so `picks = ordered[0..4]` = the old shortest-first set,
      and `Math.imul(0,k)===0` leaves the per-round rng untouched, so the T-016/T-019 mask streams
      and every nonce-0 unit/e2e pin stay valid; nonce 0 is also the omitted-arg default.
      Determinism untouched (pure per `(d, nonce, locale)`; no wall-clock/random); Campaign/Preset
      LEVEL generation unaffected — this is help-quiz selection only. The persisted
      `bunnys-word-quest-help-nonce` counter (T-025) now also advances the WORD across reloads, not
      just the masks. Tests: ui-help `genHelp nonce` test rewritten (T-037) — asserts the concept
      SEQUENCE and `picks[0]` change across nonces 0→4, words stay inside the eligibility/difficulty
      window, `[DECISION-G]` mask scaling still holds for any nonce; e2e-features [4] asserts the
      second lightbulb press shows a DIFFERENT concept (picture word). Stale "nonce-independent"
      comments reconciled across the engine + UI layers. 15/15 unit files + build v0.5.0 + 360-sweep
      + all 3 e2e suites + validate (360 entries, 0 failures, 3 dark-sprite advisories) green;
      adversarial review PASS cycle 1 (two strictly-true/unreachable nits, no action). [PROVISIONAL]
      rotation-vs-shuffle entry in docs/decisions.md (spec says "shuffles/samples"; rotation
      satisfies the intent with a guaranteed-differ, non-flaky cycle — reversible by swapping the
      rotation for a per-nonce shuffle). Committed code with explicit paths only (07ed332).
      **Continuous-deploy DEFERRED to T-034** — same standing call as T-035/T-036: the deploy area
      is unscripted/inconsistent (no `deploy.mjs`) until T-034 lands the tooling + asset-layout fix;
      `deploy/latest` still renders for play-testing via a rebuild.)*

- [x] T-036 **Lightbulb is a hangman GATE to the board hint.** Tapping the lightbulb deals ONE
      hangman round; **solving** it highlights the next ~3 genuinely-steppable cells of the current
      word (via `hintCells` from live state); **closing without solving** grants no hint. Per
      revised `spec/05` "Help flow" + "In-level hint".
      *(Done: the superseded T-016 5-round help SERIES is retired in favour of a single GATING
      round — `quiz.series/.si` state replaced by a `quiz.help` boolean; `startHelp` now opens ONE
      round `genHelp(d, locale, nextHelpNonce())[0]` (genHelp engine unchanged — still the 5-round
      pool; the UI uses `[0]`, and T-037 will make the WORD vary per press). New `game.hintEarned`
      gate flag: `tapQuizLetter` sets it the moment a help round is SOLVED (markers paint on the
      board behind the overlay via `setMarker`, revealed when it closes); a round closed UNSOLVED
      never reaches that path so it grants nothing; `move()` consumes the flag on the next
      successful step (calm board returns) and `presentLevel`/`startLevel`/`devJump`/`closeQuiz`
      reset it. `setMarker` now shows an EARNED hint from the LIVE state regardless of `matched`
      (so a MID-word press is not a silent no-op — spec "from live state"), overriding the calm
      board on `d > 3`; the AUTO tutorial hint keeps its word-start-only `matched>0` guard and the
      `d <= HINT_AUTO_MAX_D` cutoff. New trilingual `ui.showHint` ("Vis tip" / "Show hint" /
      "Tipp zeigen") labels the solved help round's return button (INLINE_DICTS ⇄ all three
      dict-*.md, dict-sync). Determinism/engine untouched (genHelp + nonce persistence unchanged).
      Tests: ui-help rewritten to the single-round gate — solve-grants/close-unsolved-grants-nothing
      on a calm d=4 board (1..3 adjacent steppable cells), mid-word earning, tutorials ignore the
      gate, the reveal beat, nonce-advance + reload persistence, all overlay no-op guards,
      explicit-load discards the round; e2e-features [4] (one round + reveal + "Vis tip" + untouched
      level + nonce 1) and [14] (d=4 calm→gate: close-unsolved stays calm, solve earns an adjacent
      hint). Incidental pre-existing-flake fix in e2e-features [2]: the standalone-quiz backdrop
      check now branches on the sprite's ACTUAL load state (`naturalWidth>0`) rather than the
      manifest `pending` flag — the Codex art track has deposited several pending-flagged sprites'
      files (rope/moss), which made the old flag-keyed branch time out ~1-in-N (verified 6
      consecutive green runs after). 15/15 unit files + build v0.5.0 + 360-sweep + all 3 e2e suites
      + validate (360 entries, 0 failures, 3 dark-sprite advisories) green; adversarial review PASS
      (the first review noted the mid-word gap, which this addressed; final review on the committed
      code PASS, no actionable findings). [PROVISIONAL] entries in docs/decisions.md. Committed code
      with explicit paths only. **Continuous-deploy DEFERRED to T-034** — same standing call as
      T-035: the deploy area is unscripted/inconsistent (no `deploy.mjs`) until T-034 lands the
      tooling + asset-layout fix; `deploy/latest` still renders for play-testing via a rebuild.)*

- [x] T-035 **Calm board at start on LATER levels; keep the auto-hint on tutorials.** On later
      levels (`d > 3`) the board shows NO highlighted path/marker cells at level start or word
      start (the always-on auto-reveal is removed). The first 3 tutorial levels (`d <= 3`) keep
      the gentle auto-hint at word start (teaching). Per revised `spec/05` "In-level hint".
      *(Done: `setMarker()` now early-returns the calm board on `game.d == null || game.d >
      HINT_AUTO_MAX_D` (=3) — so any later level, and any mode without a difficulty (preset/random
      with no `d`), shows zero `.marker` cells at level start AND after a word completes; the cue
      is no longer painted on those levels at all. The first 3 tutorial levels keep the existing
      tiering: `d <= HINT_TUTORIAL_MAX_D` (=2) reveals a single first-letter nudge, `d == 3`
      previews up to `HINT_REVEAL_LATER` (=3) upcoming cells of the current word, still cleared
      the moment the word is begun (`matched > 0`). New single-spot constant `HINT_AUTO_MAX_D`;
      no engine/determinism change (pure presentation — hint cells still come from the live state
      via `hintCells`/`applyStep`, oracle/runtime agreement untouched). Tests: ui-playthrough
      retitled (T-023/T-035) — d=1 single nudge, d=3 tutorial still auto-previews 1..3 adjacent
      legal cells, d=4 ZERO markers at start AND after the first word completes (walked via the
      oracle route); new e2e-features [14] proves the same in the built page (d=4 calm at start +
      post-word, d=1/d=3 tutorials still auto-hint). 15/15 unit files (285 subtests) + build
      v0.5.0 + 360-sweep + all 3 e2e suites green; adversarial review PASS cycle 1. Committed code
      with explicit paths only (index.html src/index.src.html + the two test files). **Art
      settled this iteration:** the Codex new-concept sprites had all landed but were committed
      raw/untrimmed (validate-assets RED, 18 sub-85% sprites); the art-auto-commit routine ran
      `trim-sprites.mjs` (35 sprites normalised to ~92%, idempotent/byte-stable verified) and
      committed art-only (765505a) → validate now 360 entries / 0 failures / 0 pending / 3
      dark-sprite warn-not-fail advisories. **Continuous-deploy DEFERRED to T-034:** the art
      deferral lifted, but the deploy area is unscripted/inconsistent (no `deploy.mjs`;
      both `deploy/0.5.0/` and `deploy/latest/` carry nested cruft alongside flat copies; stray
      `bunny-word.zip`; a naive copy would ship the authoring tree) — T-034 owns `deploy.mjs` + the
      asset-layout fix, the right place to cut a clean release. Reverted the attempted 0.6.0 bump
      back to v0.5.0; both deploy dirs still render (the flat copies resolve), so play-testing is
      unaffected. [PROVISIONAL][REVISIT] in docs/decisions.md; deploy-hygiene item filed under
      T-034 in docs/backlog.md.)*

- [x] T-033 **Loop auto-commits Codex art (standing routine).** At the start of each iteration,
      if the working tree has **only** art changes (paths under `art/concepts/`, `art/assets.json`,
      `assets/` — nothing else), run `node scripts/trim-sprites.mjs` then
      `node scripts/validate-assets.mjs`; if validate is green, commit those paths with **explicit
      paths only** (never `git add -A`), message `chore(art): commit Codex-generated sprites`. This
      is the one carve-out from the review gate (no code to review → `validate-assets` is the gate);
      if the diff touches any non-art path, do NOT use this path — fall back to the normal
      task+review+commit flow and never bundle art with code. Spec: CLAUDE.md Working mode "art
      auto-commit" + invariant carve-out (added 2026-06-15); decision in `docs/decisions.md`
      (T-033). Note `validate-assets` cannot catch hollow fills / baked text / drop shadows — those
      stay on the human+Claude visual review (`art/GENERATE-WITH-CODEX.md` "Common failures").
      *(Done: the standing routine is now codified AND exercised. **Code/docs (full review gate):**
      landed the CLAUDE.md art-auto-commit rule (Working mode paragraph + the invariant carve-out),
      the new `art/GENERATE-WITH-CODEX.md` primary-track doc, `art/CONCEPT-IMAGE-PROMPT.md` retargeted
      as a manual fallback (header reconciled to "Codex's own native generation" — it had wrongly said
      "Codex running gen-image.mjs"), `scripts/gen-image.mjs` style-reference support (feeds the bunny
      mascot to the images/edits endpoint as a STYLE_REF; new `--only`/`--force`/`--no-ref` flags +
      `IMAGE_QUALITY`; dependency-free FormData/Blob), and the `scripts/watch-progress.sh` fork-artifact
      header fix (War→Bunny's Word Quest). Build green (v0.4.0, prebuild suite passed); index.html
      obfuscation churn reverted (src unchanged). Adversarial review PASS cycle 1 — three explicitly
      non-blocking notes (quality always sent is valid for the documented gpt-image-1 target; no unit
      tests for network-bound dev-only tooling = no coverage regression; the new-concepts-100 forward
      ref is intentional), nothing actionable. Committed with explicit paths only. **Art (validate-gated
      carve-out):** the live Codex art track deposited sprites throughout the iteration; committed each
      via the routine (trim→validate green, 0 failures→explicit-path `chore(art): commit Codex-generated
      sprites`) after a human+Claude visual check: teddy+tower+`assets/bunny-style-ref.png` (9582ff7,
      bunny-style-ref deferred here by T-031 as an assets/ carve-out path), tent (3647701), flag
      (64cb49e) — all clean, correct-subject, transparent-bg, style-matched, no baked text/shadow.
      [PROVISIONAL]/decision entries in docs/decisions.md (routine, style-ref asset placement, doc
      reconciliation). Continuous-deploy DEFERRED (same standing call as T-023..T-031 — the 100
      new-concept sprites are still pending on the Codex track, validate shows 200 pending warnings;
      deploy/latest stays v0.4.0 until the art set settles and the pending flags clear).)*

- [x] T-031 **Art (re)generation via the Codex track — NOT loop-generated, NO API key.** Codex
      generates each sprite, saved to `art/concepts/<id>.png`; the loop does not generate art but
      keeps `validate-assets.mjs` green and commits the art once it lands (art-only, validate-gated).
      *(Done — loop-side deliverable for the batch that landed this iteration: the Codex track had
      regenerated the 80 original-catalog sprites (fixing artifact-laden art). Ran
      `scripts/trim-sprites.mjs` (16 cropped, rest already in-band) then `validate-assets.mjs`
      (360 entries, **0 failures**, 200 pending warnings). **Visual review (human+Claude — the
      carve-out gate can't catch wrong-subject/baked-photo art) of all regenerated sprites:**
      55 clean and child-readable (incl. a now-bright `hat.png` that resolves T-018 at the source,
      and 5 concurrent mid-iteration deposits corn/doll/kiwi/pear/soup), **2 rejected** — `bread.png`
      regenerated as a dark Taj-Mahal photo and `mango.png` as a dark revolution painting; both
      `git checkout HEAD --` reverted to their committed correct-subject sprites and **backlogged**
      for re-generation (docs/backlog.md T-031). Committed the 55 good sprites art-only, explicit
      paths (commit 5592340, `chore(art): commit Codex-generated sprites`). The bright `hat.png`
      legitimately removed the only dark shipped sprite, turning the T-018 warn-not-fail test
      (`tests/png-lib.test.mjs`, pinned to `hat.png`) red; reconciled by giving that integration
      test its **own synthetic dark fixture** (art-independent, strictly stronger than the
      author-sanctioned drop) — adversarial review PASS cycle 1 (commit d9af91e), one nit folded
      (.gitignore `.tmp-*/`). 285/285 unit + validate green. The 100 new-concept sprites remain
      pending on the ongoing Codex track (200 validate warnings) — handled by the standing T-033
      routine; `assets/bunny-style-ref.png` left untracked for T-033 (assets/ carve-out path).
      Continuous-deploy DEFERRED (same standing call as T-023..T-030 — art set not yet settled,
      pending flags uncleared; deploy/latest stays v0.4.0). [PROVISIONAL] entries in
      docs/decisions.md. Unrelated working-tree changes (CLAUDE.md art-rule, art-track
      scripts/docs) belong to T-033 and were left untouched.)*
- [x] T-030 **Catalog expansion: +100 concepts (80 → 180).** The 100 new concepts are already
      authored and machine-verified (single-token da/en/de, tier-by-length, no ß, no id/word
      collisions) — see `docs/new-words-100.md`. **Integrate them:** merge
      `art/new-concepts-100.json` into `catalog.json` `concepts[]` AND the inline `CATALOG` in
      `src/index.src.html`; merge `art/new-concepts-100.manifest.json` into `art/assets.json`.
      Sprites come from the Codex art track — gate the missing-art expectation without blocking
      the wiring.
      *(Done: merged the 100 concepts into `catalog.json` (source of truth) and the inline
      `CATALOG` in lockstep via `scripts/merge-new-concepts-100.mjs` (CRLF/style-preserving,
      dup-guarded) — `tests/catalog.test.mjs` deep-equality sync stays green; tier-count
      assertions updated to 52/76/52 = 180. Manifest entries merged into `art/assets.json` with
      `pending:true`. **Art wired ahead of the Codex track:** generalised `validate-assets.mjs`
      `pending` from 3D to 2D concept sprites — a missing pending sprite WARNs by default but
      FAILs under `--strict` (release gate); pendingness threaded into the catalog coverage
      check. Fallback emoji added to `PICTO` for all 100 new ids (spec/05: the picture must never
      become the word). Guard/test updates (spec-consistent, not weakened): refroze the three
      generator-sourced oracle cases (the larger eligible pool legitimately changed the
      deterministic per-(d,seed) selection — gen-d4-en→CORN+GNOME, gen-d9-de→…+PRINZ; correctness
      reconfirmed by the 360-sweep + oracle-agreement); engine-purity guard excludes the CATALOG
      data literal so new id `window` (`art/concepts/window.png`) stops false-positiving the
      `/window./` DOM check; `ui.test` 1:1 sprite check tolerates pending (no-orphan + every
      non-pending present, robust to art landing incrementally); e2e suites ignore expected
      pending-sprite 404s and the quiz backdrop assertion branches on the drawn concept's
      pendingness. 285/285 unit + build v0.4.0 + 360-sweep + 3 e2e + validate (0 failures, 201
      warnings = 200 pending + 1 T-018 hat.png dark) green — verified against the COMMITTED art
      baseline (concurrent Codex art-track PNG deposits parked via `git stash`, restored after
      commit; pre-existing non-T-030 working-tree edits parked too). Adversarial review PASS cycle
      1; folded observation #3 (ui.test orphan relaxation). spec/02 reconciled (size table +
      image-1:1 rule); [PROVISIONAL]/[REVISIT] in docs/decisions.md (pending-art gate, e2e 404
      tolerance, refreeze). Committed b0e922a with explicit paths only. Continuous-deploy DEFERRED
      (same standing call as T-023..T-029 — art track still depositing raw/untrimmed sprites;
      deploy/latest stays v0.4.0 until art lands and the pending flags clear).)*
- [x] T-029 **da-DK word fix: taxi → "TAXA"** in `catalog.json` AND the inline `CATALOG` AND
      `dict`/`INLINE_DICTS` as needed; keep catalog-sync + dict-sync tests green.
      *(Done: changed the da-DK answer for the `taxi` concept `TAXI` → `TAXA` (idiomatic,
      child-readable Danish for a cab) in lockstep across the two artifacts `tests/catalog.test.mjs`
      sync-checks — `catalog.json:528` (source of truth) and the inline `CATALOG` at
      `src/index.src.html:1087` — plus the regenerated obfuscated `index.html`. en-US/de-DE stay
      `TAXI`. Dict-sync needed NO change: `INLINE_DICTS`/`dict-*.md` carry `ui.*` UI strings, not
      catalog words (grep-confirmed no TAXI/TAXA in any dict). Determinism untouched: TAXA is 4
      letters like TAXI, all in the da-DK alphabet, so difficulty-band membership (d=4, minWordLen
      3/maxWordLen 5) and the construct-and-verify + BFS oracle are unaffected; the repeated A is
      handled like BALL/DOLL/BANANA. No frozen oracle/gen fixture references taxi (the da-DK frozen
      case is d=1 ARM). Also folded the reviewer's one non-blocking note: fixed the now-stale taxi
      tuple in the one-off `scripts/author-catalog.py` T-006 helper (runtime never uses it, no test
      covers it) for consistency. 285/285 unit + build v0.4.0 + 360-sweep + 3 e2e + validate (0
      failures, 1 expected hat.png warning) green — verified against the COMMITTED art baseline
      (concurrent live Codex art-track sprite deposits incl. camel/pizza.png + T-030 prep files +
      an unrelated watch-progress.sh template-string fix all parked via git stash, restored after
      commit). Adversarial review PASS — first cycle FAIL was solely working-tree noise outside the
      commit scope (T-030 staging data, art binaries, author-new-words.py's sandbox path); re-ran
      after scoping the diff to the taxi paths and it passed clean. Committed e19831f with explicit
      paths only (catalog.json src/index.src.html index.html scripts/author-catalog.py).
      Continuous-deploy DEFERRED (same standing call as T-023..T-028 — the art track is still
      depositing raw/untrimmed sprites; deploy/latest stays v0.4.0 until the art lands).)*
- [x] T-028 **Rename the rules toggle to "Vis regler ved opstart" / "Show rules at startup" /
      "Regeln beim Start zeigen"** (`ui.rulesAtStart`, ticked by default), replacing the
      "don't show again" wording; keep `bunnys-word-quest-rules-optout` semantics. All three
      locales (dict-sync). Per `spec/05` "Rules explainer".
      *(Done: spec/05 lines 88–96 already prescribed this ahead of the code — the implementation
      was lagging the spec; this task brings it in line. Reframed the checkbox from the negative
      "don't show again" (unticked by default) to the positive "show rules at startup" (TICKED by
      default), per the three exact locale labels. Implementation split cleanly: the PRESENTATION
      hooks were renamed (`data-rules-optout(-label)` → `data-rules-atstart(-label)`, CSS
      `.rules-optout` → `.rules-atstart`, handler var `optOutBox` → `atStartBox`) so a checked box
      no longer reads as "opt out"; the PERSISTED layer the task says to keep is untouched
      (`bunnys-word-quest-rules-optout`, `RULES_OPTOUT_KEY`, `rulesOptedOut()`, `setRulesOptOut()`).
      The checkbox is now the inverse of the key: `renderRules` sets `.checked = !rulesOptedOut()`
      and the change handler calls `setRulesOptOut(!atStartBox.checked)` — ticked ⇔ key absent ⇔
      NOT opted out. Boot gate `if (!rulesOptedOut()) openRules()` and `migrateLocalStorage()` are
      unchanged (key + semantics preserved → no migration step needed; existing opted-out players
      still see an unticked box). Dict-sync: `ui.rulesOptOut` → `ui.rulesAtStart` across
      INLINE_DICTS (all 3 locales) ⇄ all three `dict-*.md`. Tests updated to the inverted
      semantics: ui-rules (ticked-by-default, untick-persists-optout, re-tick-clears, opted-out
      shows unticked, de-DE label), e2e-features [9] (full cold-boot→untick→reload→reopen→re-tick
      sequence), fake-dom mirror. Determinism/engine untouched (pure presentation + dict). Build
      v0.4.0 + 285/285 unit + 360-sweep + 3 e2e + validate (0 failures, 1 expected T-018 hat.png
      warning) green; adversarial review PASS cycle 1 (folded in its one note — a stale
      "don't show again" boot comment I'd missed). [PROVISIONAL] note in docs/decisions.md
      (presentation-hook rename vs kept opt-out persisted layer; reversible by renaming back).
      Committed 5d0d169 with explicit paths only — concurrent Codex art-track sprite deposits +
      unrelated working-tree prep (CLAUDE.md, gen-image.mjs, T-030/T-031 prep files) parked via
      git stash so the diff/review/commit stayed clean, restored after commit. Continuous-deploy
      DEFERRED (same call as T-023..T-027 — the art track is still depositing raw/untrimmed
      sprites; deploy/latest stays v0.4.0 until art lands).)*
- [x] T-027 **Menu/mode-hub as its own full screen, NOT a board overlay** (like the math game);
      pressing MENU leaves the play screen for the hub. Rules stays an overlay. Per `spec/05` "Modes".
      *(Done: mirrored the math game's two-screen shape. The play content — header + board +
      status — is wrapped in a new `[data-play-screen]` element; `openHub()` hides it
      (`display:none`) and shows the hub, `closeHub()` reverses, via a small `showPlayScreen()`
      helper. The hub element changed from a translucent `.overlay` (rgba dim, board showing
      through) to an opaque full-viewport `.hub-screen` (page background, `position:fixed; inset:0;
      z-index:5`) so MENU reads as a real screen change. z-index 5 sits BELOW the modal `.overlay`
      (10), so Rules / quiz / win / dev-jump still layer above the hub (verified: the version-tag
      triple-tap dev panel opens over the hub, e2e [12] still green). Boot still resumes play
      directly — the T-008 "hub sits behind MENU; boot goes straight into play" decision is
      preserved (the task is about the hub being a SCREEN when opened, not changing the boot
      destination; many e2e tests rely on a level at boot); rejected boot-into-hub as a separate
      product call out of scope ([PROVISIONAL] in docs/decisions.md). Determinism / dict-sync
      untouched (pure presentation; no new strings, no generation change). fake-dom mirror grew the
      `[data-play-screen]` wrapper (header/board/status reparented). Tests: ui-modes (MENU hides the
      play screen / a mode + BACK restore it / source markup is `.hub-screen` not `.overlay`) +
      e2e-features [13] (real browser: fixed opaque full-viewport hub, play screen hidden while
      open). 287/287 unit + build (v0.4.0) + 360-sweep + 3 e2e + validate green (verified against
      the committed art baseline — concurrent Codex art-track deposits incl. late lion.png parked
      via git stash, restored after commit); adversarial review PASS cycle 1. Committed 1afd2a4 with
      explicit paths only. Continuous-deploy DEFERRED (same call as T-023/T-024/T-025/T-026 — the
      art track is still depositing raw/untrimmed sprites; deploy/latest stays v0.4.0 until art
      lands).)*
- [x] T-026 **Version triple-tap → hidden level jump** (go to any campaign `d` / preset level),
      like the math game's debug jump; not advertised in the UI. Per `spec/05` "Level jump".
      *(Done: mirrored Bunny's Math Quest's debug jump. Triple-tapping the hub version tag
      (`[data-version]`, 3 clicks within 600ms) opens a hidden English-only DEV panel
      (`[data-devjump]`: a level-number input + ‹/›/Jump/Close) — never advertised. A jump is
      INSPECT-ONLY: a new `game.devJump` flag gates `onWin` (a jumped win never unlocks
      `campaignReached`) and the jump never calls a `play*` loader or `saveProgress`, so it reads
      any `d` PAST the campaignReached lock without mutating the player's persisted campaign — the
      math game's "bypass the lock, record nothing" contract. The three `play*` loaders clear the
      flag (a real mode entry exits inspection); `startLevel`/`setLang` leave it set, so Retry and
      language-switch on a jumped level stay inspections; NEXT on a jumped win steps `d+1` still
      inspect-only (a level stepper). Single numeric jump covers "campaign d / preset" — both
      render the same `genLevel(d, detSeed(d), locale)`; `d` unbounded with floor 1 ([PROVISIONAL]
      in docs/decisions.md). Determinism untouched (jump uses `detSeed`/`genLevel`, no new
      Math.random/wall-clock); dict-sync untouched (dev panel is hardcoded English, no
      INLINE_DICTS keys); keyboard guard extended so the panel owns input while open. New hooks
      `window.BWQ.openDevPanel/closeDevPanel/devJump/devJumped`. Tests: `tests/ui-devjump.test.mjs`
      (11 — jump-past-lock-without-recording, win/NEXT/Retry/setLang stay inspect-only, real mode
      entry clears the flag, keyboard guard, dec/inc clamp, Close, Go) + e2e-features [12] (real
      triple-tap timing incl. the two-tap negative case, built-artifact version stamp, jump+win
      records nothing); fake-dom mirrors the panel. 283/283 unit + build (v0.4.0) + 360-sweep + 3
      e2e + validate green; adversarial review PASS cycle 1 (two non-blocking notes: devJump
      inlines startLevel's teardown — documented/harmless; setLang inspection path now has its own
      test, folded in post-PASS as a pure additive). Code committed with explicit paths only —
      concurrent Codex art-track sprite deposits parked via `git stash`, verified/reviewed against
      the committed art baseline, restored after commit. Continuous-deploy DEFERRED (same call as
      T-023/T-024/T-025 — the art track is still regenerating raw/untrimmed sprites; deploy/latest
      stays v0.4.0 until art lands).)*
- [x] T-025 **Lightbulb Help still repeats the same 5 rounds (T-019 fix not working in play-test).**
      Verify the per-press nonce actually increments and changes the masked letters/tap-tiles on
      repeated presses within the same level; add a regression test that two consecutive presses
      differ. Per `spec/05` `[DECISION-H]` (T-019 revision).
      *(Done: runtime probe FIRST — the T-019 nonce already works (`genHelp(d,locale,0/1/2)` deal
      different masked positions AND tap-tiles; deployed build v0.4.0 > T-019's v0.3.0), so the
      "nonce not incrementing" diagnosis was wrong. Real cause of the play-test repeat: the press
      counter was IN-MEMORY and reset to 0 every session, so a child who reopened the game and
      pressed Help replayed the identical nonce-0 series each time. Fix: persist the counter in
      localStorage (`bunnys-word-quest-help-nonce`) via `loadHelpNonce`/`nextHelpNonce`; the first
      press after any reload now continues the stream. Fresh/empty storage still starts at 0, so the
      nonce-0 streams are byte-identical and every existing pin/back-compat test stays green; word
      selection stays nonce-independent ([DECISION-H] gentleness). No new Math.random/wall-clock —
      determinism untouched. New `window.BWQ.helpNonce()` test hook. Tests: DOM-signature regression
      (consecutive same-level presses change on-screen masks/tap-tiles, same words) + reload
      persistence (reopened game resumes at nonce 1, never replays nonce 0). spec/05 [DECISION] +
      key list reconciled; [PROVISIONAL][REVISIT] in docs/decisions.md. 273/273 unit + build +
      360-sweep + 3 e2e + validate green (verified against the committed art baseline — concurrent
      Codex art-track deposits parked via git stash, restored after commit); review PASS cycle 1.
      Continuous-deploy DEFERRED (commit c279f12, same call as T-023/T-024 — art track still
      writing raw sprites; deploy/latest stays v0.4.0). Committed 796711f.)*
- [x] T-024 **Level-start intro popup + first-encounter concept/mechanic tutorials** (like the math
      game): a one-line "what to do" popup on level start, and a one-time, dismissible intro the
      first time each new concept/mechanic appears, gated by `bunnys-word-quest-seen-<concept>`
      flags, trilingual. Per `spec/05` "Level-start intro & new-concept tutorials".
      *(Done: TWO surfaces. (1) Recurring level-start banner — a calm TOP-edge pill
      (`ui.levelIntro`; touch variant `ui.levelIntroTouch` mentions swiping on a coarse
      pointer), shown on every level start, `pointer-events:none` + self-retiring like the
      T-032 swipe pill, and deferred behind any open overlay so it never paints under a modal
      or traps the [DECISION-B] calm board. (2) First-encounter tutorial modal cards gated by
      `bunnys-word-quest-seen-<concept>`, shown at most ONE per level start in priority order
      welcome > wall > multiword > stars (a card fires only when its mechanic is present this
      level): the welcome card folds the first picture/word + start cell into the level-1
      basics; wall/multiword/stars surface on their own as difficulty introduces them — the
      spec's list is "e.g.", so folding two into welcome is on-spec ([PROVISIONAL] in
      docs/decisions.md). Boot now opens the rules explainer BEFORE presenting the level and
      `maybeShowLevelTutorial` refuses to stack on an open overlay, so a cold first boot shows
      the full explainer and the welcome card defers to the next level (no modal stack). 11 new
      `ui.*` keys in INLINE_DICTS ⇄ all three dict-*.md (dict-sync). New seam
      `window.BWQ_SKIP_INTRO` (mirrors BWQ_SKIP_SWIPE_TIP) suppresses both surfaces; bootPage
      sets it unless `{intro:true}`; e2e-play/mobile/features skip by default, e2e-features
      [11]/[11b] opt in. Tests: new tests/ui-intro.test.mjs (skip seam, trilingual welcome,
      full priority ladder via the page's own generator, per-concept flag isolation, recurring
      banner + touch wording, keyboard guard) + e2e [11]/[11b] real-browser path incl.
      play-to-win after dismissal. 271/271 unit + build + 360-sweep + 3 e2e + validate green;
      review PASS cycle 2 (cosmetic nits: bunny-canvas sizing folded in; role=dialog left to
      match the existing rules/quiz overlays). Committed code with explicit paths only — the
      live Codex art track was depositing raw sprites concurrently, parked via git stash so the
      T-024 diff and review stayed clean; art stays for T-031/T-033. spec/05 reconciled.)*
- [x] T-032 **Mobile swipe-to-move** (human play-test request 2026-06-15). On touch, drag/swipe
      Bunny along a traced path instead of only tapping cell-by-cell; tap-adjacent + desktop
      arrows/WASD unchanged. Rules + popups + a one-time `bunnys-word-quest-seen-swipe` tutorial,
      trilingual; e2e-mobile + unit coverage of the drag→steps helper. Per `spec/05` "Touch input —
      swipe to move".
      *(Done: shipped in commit `0730b39` — `tracePath()` refills fast swipes to gap-free unit
      8-dir steps, pointer-events drag steps via the existing `applyMove`, rules/level-start
      wording + `seen-swipe` first-move tip across all three dict-*.md, e2e-mobile drag-to-win
      + invalid-drag no-op, deployed v0.4.0. The original commit landed in a constrained
      environment that could not run the e2e/review gates and skipped this bookkeeping move;
      reconciled to Done by T-024 after re-verifying the full suite green — 271/271 unit + build
      + 360-sweep + 3 e2e (incl. e2e-mobile drag) + validate all pass on this commit's base.)*
- [x] T-023 **In-level hint points at the WRONG cells (bug) + tutorial first-cell-only.** The hint
      must highlight the correct next cell(s) from the oracle route (`wordPaths`/route), so the
      highlighted cell is always a valid next step. On the **first tutorial levels** it reveals
      **only the first letter cell of the current word**, not the whole path. (Distinct from the
      lightbulb Help→hangman flow — keep separate.) Per `spec/05` "In-level hint".
      *(Done: root cause was `setMarker` showing the oracle's frozen `wordPaths[wordIndex][0]`,
      which stops being adjacent once the player completes a word on a different valid walk and
      ends elsewhere. Fix = new pure engine helpers `solvableFrom(grid,state)` +
      `hintCells(grid,state,maxCells)` that walk the SAME `applyStep` the runtime/oracle use, so
      every highlighted cell is a genuine, winnable next step (oracle/runtime agreement by
      construction) taken from a valid forward completion of the LIVE state — never a stale
      non-adjacent cell. `setMarker` now calls `hintCells`, kept as a word-START cue (clears once
      `matched>0`, preserving the calm [DECISION-B] board): tutorial levels (`d ≤ 2`) reveal a
      single first-letter nudge, later levels preview up to 3 upcoming cells of the current word
      (single-spot constants `HINT_TUTORIAL_MAX_D`/`HINT_REVEAL_LATER`; [PROVISIONAL] in
      docs/decisions.md). Engine helpers exported to tests + `window.BWQ.hintCells`. Tests:
      hand-crafted divergent-walk regression (proves the old wordPaths cell is non-adjacent while
      the new hint is adjacent+winning), random-deviation sweep d=1..12 × 3 locales, hint-follow-
      wins-in-minMoves, won→[]/maxCells, never-crosses-word-boundary; UI fake-dom tutorial vs
      later tiering + clears-once-begun. 264/264 unit + build + 360-sweep + 3 e2e + validate
      green. Adversarial review validated the code (correct, well-tested, no regression);
      committed with explicit code/test/doc paths only — art is committed separately by the art
      track per T-033. Deploy deferred while the art track is mid-sprite-regeneration.)*

- [x] T-019 **Help-hangman: vary the rounds per press + reveal the solution.** Two play-test
      findings on the lightbulb help flow: (a) the rounds are identical on every press within
      a level — T-016 wired `genHelp` to `detSeed(d)^HELP_SALT`, a pure function of `d`. Each
      press must yield a FRESH set of rounds: give `genHelp` an explicit `nonce` parameter
      (engine stays pure/testable — determinism is per `(d, nonce, locale)`); the UI passes an
      incrementing per-session counter (or a session-random base). Campaign/preset LEVEL
      generation determinism (CLAUDE.md invariant) is untouched — this is help-quiz selection,
      not level generation. Reconcile the `spec/05` help-flow wording in the same change.
      (b) when a hangman round completes, the full solved word is never shown — reveal the
      complete word (all tiles uncovered, e.g. brief success beat) together with its picture
      before NEXT advances; same at series end. New user-facing strings go through
      `INLINE_DICTS` ⇄ all three `dict-*.md` (dict-sync). Update/extend the ui-help and quiz
      tests accordingly.
      *(Done: `genHelp(d, locale, nonce)` — nonce folded into each round's rng as
      `Math.imul(n, 0x85EBCA6B)`, so nonce 0 (also the omitted-arg default) reproduces
      the T-016 streams byte-identically and frozen expectations stay valid; word
      selection deliberately nonce-INDEPENDENT ([PROVISIONAL] in docs/decisions.md —
      [DECISION-H] gentleness rule stands, masks/tiles vary per press). UI: in-memory
      per-session `helpNonce` counter, bumped only past the open-overlay guard
      (blocked presses never burn one). Reveal beat: on solve every slot (given +
      filled) gets the lit `.reveal` style with a pop, plus a big "Ordet er HAT" line
      (`[data-quiz-word]`, new trilingual `ui.wordIs`), reduced-motion-safe, applies
      to standalone/interstitial/help rounds and the final round alike. spec/05
      [DECISION-H] revised. Tests: genHelp nonce purity/freshness/same-words sweep,
      UI fresh-series + reveal + nonce-0-backcompat pins (ui-help, ui-quiz, fake-dom
      word line), e2e [2]/[4] reveal + second-press-freshness in the built page.
      253/253 unit + build + 3 e2e + 360-sweep green; review PASS cycle 1. Deployed
      as v0.3.0.)*

- [x] T-021 **Splash: longer display + fix the board-flash-before-splash bug.** Two human
      play-test findings (2026-06-12): (a) BUG — on startup the game board is briefly visible
      BEFORE the splash screen appears (wrong initial layering/ordering: the splash must be
      part of the initial render — visible from the first paint, e.g. present in the static
      HTML/CSS rather than shown by late JS — with the board hidden underneath until the
      splash dismisses; eliminate the flash of game UI entirely, including with cold
      localStorage). (b) The splash should stay up noticeably longer than today — pick a calm,
      child-friendly duration (~2.5–3s, log the choice in `docs/decisions.md`), and keep any
      existing tap-to-skip behavior if present. Note the T-020 sequencing: splash → rules
      overlay (unless opted out) → game. Update/extend e2e boot tests to pin the ordering
      (no board paint before splash dismissal).
      *(Done: root cause of (a) was NOT late-JS mounting — the splash already sat first
      in <body>, visible by default — but the splashFade keyframes fading IN from
      opacity:0 (~230ms of board showing through). Fix: keyframes start AND hold at
      opacity 1, fade-out only in the last ~16%; markup comment now pins the
      stay-first/visible-by-default contract. (b) hold 1.3s → 2.8s (reduced-motion
      static hold 600 → 1200ms), tap/key skip kept, timer matches the animation length
      — rationale + rejected main-visibility-gating alternative in docs/decisions.md.
      New e2e-features [8a] (cold storage, real timers): splash opaque (opacity 1) and
      full-viewport at domcontentloaded, z-above the rules overlay, auto-dismiss
      measured ≥2.4s (reviewer-endorsed floor pinning the spec range), rules overlay
      visible once the splash clears — the T-020 splash → rules → game order. All
      suites + build green; review PASS cycle 1, two residual notes (reduced-motion
      hold untested — parity with before; stuck-splash-on-parse-error pre-existing and
      argued in the decision log). Deployed as v0.2.1.)*
- [x] T-020 **Rules explainer shows on EVERY startup (after splash) with an opt-out checkbox.**
      Human decision (2026-06-12), revises the T-016 first-run gating: the rules overlay must
      open automatically after the splash screen on every app start — not just the first run —
      UNLESS the player has ticked a "don't show again" checkbox inside the overlay. (a) Add
      the checkbox to the rules overlay (trilingual label via `INLINE_DICTS` ⇄ all three
      `dict-*.md`); unticked by default; its state persists. (b) Replace the
      `bunnys-word-quest-tutorial-seen` written-on-dismissal gate with an explicit opt-out key
      (e.g. `bunnys-word-quest-rules-optout`); extend `migrateLocalStorage()` to retire the
      old key — existing players see the overlay again until they tick the box (intended:
      the behavior changed). (c) The book icon still re-opens the overlay manually regardless
      of opt-out. (d) Reconcile `spec/05` wording in the same change; update ui-rules tests
      (auto-show on boot, suppression when opted out, manual reopen, migration).
      *(Done: `.rules-optout` checkbox row above SPIL (44px tap floor, accent tick);
      label = new `ui.rulesOptOut` in INLINE_DICTS ⇄ all three dict-*.md. Tick persists
      on the CHANGE event as `bunnys-word-quest-rules-optout` (no save-on-dismiss seam;
      untick REMOVES the key; ticking doesn't auto-close — choices logged in
      docs/decisions.md); closeRules writes nothing; boot gates `openRules()` on
      `!rulesOptedOut()` so the visible order stays splash → rules → game.
      migrateLocalStorage() unconditionally retires tutorial-seen (idempotent, no
      version gating). spec/05 key list + Rules-explainer section revised in place with
      the supersession trail. ui-rules gating tests rewritten (every-boot re-show via a
      second bootPage over the same storage, persistence, suppression, mirror tick,
      migration); fake-dom checkbox + rules-optout default seed; e2e ×3 seed the new
      key; e2e-features [9] covers real reload re-show / tick / suppress / reopen /
      untick and new [9b] the migration. 251/251 unit + build + 3 e2e + 360-sweep +
      validate green; review PASS cycle 1, two non-blocking notes. Deployed as v0.2.0
      per the continuous-deploy policy.)*
- [x] T-022 **First deploy — cut the current build as a versioned `deploy/` folder (user
      call, 2026-06-12).** Follow `.claude/commands/deploy.md`: this is the FIRST cut, so
      ship the current `package.json` version verbatim (no bump) — or, if a task landed in
      the same session without a deploy, bump patch first per the CLAUDE.md continuous-deploy
      policy. Preflight clean working tree; build green (prebuild runs the suite — never
      bypass); copy the runnable set — `index.html` PLUS the external runtime assets it
      references (`art/concepts/`, `assets/`; per the T-012 decision assets are relative
      paths, not inlined — verify the copied folder actually renders sprites when opened) —
      into `deploy/<version>/`; write `version.txt`; re-point `deploy/latest/` as a PLAIN
      COPY (never a junction/symlink); verify per deploy.md step 6; commit explicit paths
      only: `chore(release): v<version> — first playable cut`. From here on the CLAUDE.md
      continuous-deploy policy applies: EVERY landed task ends with a patch/minor deploy, so
      the human always has a fresh `deploy/latest/` to play-test.
      *(Done: v0.1.1 — patch-bumped (T-018 landed this session without a deploy, the
      task's own "or" branch); npm version patch → rebuild green (prebuild suite,
      v0.1.1 stamped in the artifact); deploy/0.1.1/ = index.html + art/concepts/
      (80 sprites) + assets/ + version.txt; deploy/latest/ = plain copy (cp -r, zero
      120000-mode entries in the index). Verified per deploy.md step 6 (entry exists,
      version.txt × 2 match, entries byte-equal) PLUS a headless render check on
      deploy/latest/index.html: concept sprite naturalWidth > 0, bunny sheet frame
      buffer live, no page errors. Committed with explicit paths as
      chore(release): v0.1.1 — first playable cut. Review PASS cycle 1.)*
- [x] T-018 **Dark sprites are invisible on the dark board theme.** `hat.png` has average
      opaque luminance 56/255 — on the near-black cell background it reads as a black blob
      (human play-test screenshot). Code-side fix, no art regen: render a soft light backdrop
      (pale rounded square or circle, subtle, theme-consistent) behind the concept picto
      everywhere it appears (HUD target strip, hangman quiz, rules explainer), so dark art
      always has contrast. Add a `validate-assets.mjs` WARNING (not failure) for sprites with
      avg opaque luminance <60 so future dark art is flagged. If the backdrop still isn't
      enough for `hat.png` specifically, log it in `docs/backlog.md` as a manual-art-regen
      candidate for the human — do NOT regenerate it in-loop.
      *(Done: `.picto img` gains a pale warm radial backdrop (`#f4efdf → #d8d2bd`, 9px
      radius) painted on the img box so the sprite's transparent pixels show it — one
      selector covers HUD target, hangman quiz and rules explainer (all render via
      renderPicto); the emoji/pixel-map fallback path keeps the dark cell. New
      `avgOpaqueLuminance` (Rec.709 over alpha≥40) in scripts/lib/png.mjs;
      validate-assets WARNs <60 — hat.png (53.2, the only flagged sprite) — and still
      exits 0 (warn-not-fail pinned by tests/png-lib.test.mjs alongside the metric's
      unit tests). e2e-features asserts the backdrop's computed backgroundImage on all
      three surfaces. Visual check (screenshots): hat clearly visible on the backdrop —
      NO manual-art-regen backlog entry needed. 249/249 unit + build + 3 e2e suites +
      validate green; review PASS cycle 2 (cycle 1: cwd-independent spawn in the new
      test via helpers.REPO).)*
- [x] T-017 **Concept pictures are far too small — trim sprite margins so the art fills the
      cell.** Measured: every sprite's opaque bbox spans only 19–36% of its 1024×1024 canvas
      (median 26%), so the rendered picto is a speck inside the HUD/quiz cell. Fix in the
      asset pipeline, NOT by regenerating art (art is done, human track): (a) add
      `scripts/trim-sprites.mjs` — deterministic + idempotent: alpha-threshold ~40 → bbox →
      crop, re-pad to a square canvas with a uniform margin of ~4% of the edge, preserve
      aspect (pad, never stretch), overwrite `art/concepts/<id>.png`; (b) run it over all 80
      sprites and commit the trimmed files; (c) extend `scripts/validate-assets.mjs` to FAIL
      when a sprite's bbox spans <85% of the canvas edge (regression guard); (d) verify the
      HUD/quiz/rules-overlay CSS lets the `<img>` fill its cell (`object-fit: contain`,
      width/height 100%). Visual sanity: bunny spritesheet is untouched (it's a frame sheet —
      exclude it from trimming).
      *(Done: new zero-dep `scripts/lib/png.mjs` (RGBA8 PNG decode/encode + alpha-bbox,
      Node zlib only) shared by `trim-sprites.mjs` and `validate-assets.mjs`.
      trim-sprites crops to the alpha≥40 bbox and nearest-neighbour-UPSCALES (aspect
      preserved, short side padded) so the art spans 92% of the ORIGINAL 1024×1024
      canvas — keeps the manifest "size" contract, [PROVISIONAL] in docs/decisions.md;
      idempotent via an 86–95% skip band whose floor sits above the gate, re-runs are
      byte-stable no-ops (--check mode included). All 80 sprites trimmed
      19–36% → 92.0% and committed; bunny sheet excluded by dir scope + /spritesheet/i
      guard. validate-assets now FAILs any art/concepts PNG with bbox span <85%
      (decode-once cache, path-scoped so frame sheets are never measured). `.picto img`
      92% → 100% (the margin now lives in the asset; quiz + rules rows share the rule).
      Visual check: hat/giraffe render full-cell, aspect intact. 245/245 unit + build +
      3 e2e suites + validate green; review PASS cycle 1, three hardening notes
      (png.mjs round-trip test, 0/2+tRNS opacity throw, clamp scale ≥1) deferred to
      docs/backlog.md.)*
- [x] T-016 **Top-bar icons, Rules explainer, and Help-as-hangman** (per revised `spec/05`):
      (a) replace the text MENU/Hjælp buttons with **icon buttons** like the math game — Help is a
      **lightbulb** icon, plus a **Rules** icon; all with per-locale aria-labels; (b) add a
      **Rules explainer overlay** (illustrated, trilingual, first-run gated by
      `bunnys-word-quest-tutorial-seen`, re-openable) mirroring the math game's rules legend;
      (c) **rework the Help flow** so it launches a short series of **hangman rounds** (reuse the
      T-009 quiz), NOT the mini-level walkthrough shipped in T-010. Returns to the interrupted
      level unchanged; no campaign-progress change.
      *(Done: top bar = three .icon-btn buttons (home/lightbulb/book svgs copied from the
      math game's hudIcon set) with per-locale aria-label/title applied in localize() —
      attributes only, never textContent (unit-pinned: would wipe the svg). Rules
      explainer overlay: five legend-style rows (hat sprite -> picture-word idea, the
      locale's 3-letter hat word as mini tiles, bunny-on-start-cell, wall, ⭐⭐⭐) each
      beside a child-short sentence; 7 new ui.* keys in INLINE_DICTS ⇄ all three
      dict-*.md; first-run gated by bunnys-word-quest-tutorial-seen written on
      DISMISSAL, re-openable from the book icon, keyboard-guarded while open. Help
      rework: genHelp now returns 5 deterministic hangman rounds (detSeed(d)^HELP_SALT
      scheme kept; 5 shortest eligible words, HELP_FIXED at d=1) via quizRound — the
      mask/distractor core factored out of genQuiz with its rng stream unchanged; the
      quiz overlay gains series state (title = "Hjælp · i AF 5"), NEXT advances, BACK or
      finishing uncovers the interrupted level literally untouched (no regeneration),
      campaign progress unreachable. T-010 walkthrough (mini-level genHelp, .guide CSS,
      help badges/branches) removed — superseded by the revised spec/05, recoverable in
      git. ui-help tests rewritten, new ui-rules suite, fake-dom grew the rules overlay
      + first-run seam, e2e suites pre-seed tutorial-seen like the splash skip, new
      e2e-features [9] first-boot section, [data-rules] in the 44px tap-target check.
      All suites + build + 360-level sweep green; review PASS cycle 1, three
      non-blocking observations noted in the review file.)*
- [x] T-015 **Polish parity with Bunny's Math Quest.** Bring the look/shell up to the math game's
      standard: (a) a proper mode-hub MENU screen styled like the math game (not the current bare
      hub); (b) use the Bluestar studio **logo** (`assets/bluestar-logo-on-dark*.png`) on a cold-load
      splash + a discreet menu footer, as the math game does; (c) general UI/CSS polish of the play
      screen (board tiles, HUD, picture frame, bunny) so it reads as a finished, cohesive game.
      Reuse the math game's CSS patterns where sensible. Pure presentation — no engine/rules change.
      *(Done: cold-load Bluestar splash (in-memory once-per-load flag, tap/key/1.3s-timer
      dismiss, prefers-reduced-motion variant, `BWQ_SKIP_SPLASH` e2e seam reserved in
      build.mjs — splash mechanics [PROVISIONAL] in docs/decisions.md); hub mode tiles
      became math-game-style cards (aria-hidden icon + title + localized one-line
      description — 4 new `ui.*Desc` keys in INLINE_DICTS ⇄ all three dict-*.md); hub
      footer = studio mark + build-stamped version tag (dev shows nothing); win-overlay
      brand line; CSS polish pass (page vignette, card/tile gradients, hover/press
      feedback, explicit transitions). Engine region untouched. fake-dom grew the new
      elements + real-DOM child-concat textContent; new T-015 shell unit test, e2e [8]
      splash/cards/logo/version section, splash skipped in all suites. Review cycle 1
      FAIL on the stale HANDOFF.md sweeping into the change set → gitignored +
      banner-marked historical; PASS cycle 2, three test-strength nits deferred to
      docs/backlog.md.)*
- [x] T-014 **Full letter grid (core mechanic fix).** The board must be FILLED with letters on
      every cell except the bunny's single empty start cell (+ any walls); the solution is one
      gap-free adjacent walk with words back-to-back (no floor/travel cells), per the revised
      `spec/01-mechanics.md`. Supersedes the sparse-board parts of T-003/T-005/T-007.
      *(Done: applyStep drops floor-travel (a step is legal ONLY onto the next needed
      letter; travel/reset retired); new pure `applyMove` adds [DECISION-C]
      backtracking — step onto the cell you came from to undo the last spelling step
      (one move, un-completes words across boundaries, forward match wins) — required
      because dead-end decoy branches would otherwise hard-fail and monotonic forward
      progress (minMoves = Σ word lengths, now an invariant) would make the T-013
      stars vacuous; oracle stays forward-only with the cancellation proof pinned in
      tests. carveRoute carves start-adjacent back-to-back runs; fillBoard letters
      EVERY off-route cell (own-word letters at decoyDensity, else locale alphabet)
      under the binding no-duplicate-next-letter-beside-the-route rule ("no trivial
      shortcut"); reachableCleanup retired, L7 = full-grid invariant. UI: move() via
      applyMove + history, lit cells repaint from state.visited. Hand oracle cases
      re-authored (new unsolvable pin: start not adjacent to w1[0]), gen-* refrozen,
      spec examples now forced full grids; spec/01/03/04 + README + schema reconciled;
      [PROVISIONAL] backtracking + fill rule and the "screenshot note" logged in
      docs/decisions.md. All suites + build + 360-level sweep + 3 e2e suites green;
      review PASS cycle 1, its five doc-wording notes folded in.)*
- [x] T-013 Star rating: replace the 2-star scheme (shipped in T-007) with the **3-star** scheme
      per `spec/01-mechanics.md` [DECISION-C].
      *(Done: `PAR_TIERS` in the UI region is the single tunable spot — tight (⭐⭐⭐)
      keeps T-007's slack `max(2, ceil(0.2·minMoves))`, generous (⭐⭐) =
      `max(5, ceil(0.6·minMoves))`, strictly ordered for every minMoves; `parFor(min,
      tier)` + `starsFor(moves, min)` drive `showOverlay` via `'⭐'.repeat(...)`; both
      exported on `window.BWQ`. No persisted best-star existed to migrate — the
      normative spec/05 progress shape has no star field ([PROVISIONAL] in
      docs/decisions.md: omission is deliberate, adding one would be a spec change).
      Tests: optimal-route pins flipped ⭐⭐→⭐⭐⭐ (ui-playthrough, e2e-play,
      e2e-mobile); new tier-boundary unit test (ordering + inclusive boundaries +
      never-a-fail at sampled minMoves) and a wandering-route fake-DOM test proving a
      past-generous-par win still WINS with exactly ⭐. Reviewer-endorsed one-line doc
      touch-ups: spec/01 "tuned in T-012" → T-013, oracle README "neat route star" →
      3-star tiers. All suites + build + 360-level sweep green; review PASS cycle 1.)*
- [x] T-012 Art: freeze bunny style; one sprite per catalog concept (1:1), validate +
      wire into the UI in place of the emoji/pixel-map placeholders; spritesheet bunny.
      *(Done: the 80 out-of-loop Codex sprites + shared assets were already present and
      `validate-assets.mjs` reports 160 entries / 0 failures — per the task note, NOT
      regenerated; this task was validation + wiring + tests. `renderPicto` now renders
      the catalog sprite `<img src="art/concepts/<id>.png">` (paths straight from
      `CATALOG.image`, churn-guarded per HUD refresh, word only as container
      aria-label), with the T-007 emoji/pixel maps demoted to a sticky onerror fallback
      (`ART_FAILED`) so the picture never becomes the word even without `a