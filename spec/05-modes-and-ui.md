# 05 — Modes & UI (normative)

## Branding & store names (per locale)
`[DECISION]` The game ships under a **localised display/store name per locale**, distinct from
the locale-neutral project id `bunnys-word-quest` (used for repo, build artifacts, and
`localStorage` keys — those stay ASCII and unchanged across locales).

| Locale | Store / display name |
|--------|----------------------|
| da-DK  | **Bunnys Sprogeventyr** |
| en-US  | **Bunny's Word Quest** |
| de-DE  | **Bunnys Wortabenteuer** |

- These live in the i18n **Meta** block (`INLINE_DICTS[locale].meta.appName`) and drive the
  in-game title, the `<title>`, and the per-locale name in the web/PWA manifest.
- The en/de names are sensible defaults; change them in one place (the Meta block) without
  touching code. The da-DK name is fixed by the user.
- `localStorage` keys remain `bunnys-word-quest-*` in every locale (never localised).


## Modes (mode-hub behind MENU, mirroring the math game)
`[DECISION]` (revised, play-test 2026-06-12) The **MENU / mode-hub is its own full screen, NOT an
overlay drawn on top of the board** — exactly like Bunny's Math Quest. Pressing MENU leaves the
play screen and shows the hub; choosing a mode enters the play screen. (Only the **Rules**
explainer is an overlay — that's intended.)
`[DECISION]` (play-test 2026-06-22, T-052 — **supersedes** the earlier "boot goes straight into
play / resumes the persisted mode at its remembered position") A **cold boot lands on the MENU/hub**,
not a resumed level. After the splash, the hub is the landing screen (the rules explainer, when not
opted out, opens **over** the hub; closing it reveals the hub, never a board). The remembered
position stays one tap away on the hub's **Campaign tile** ("Fortsæt" — it resumes
`progress.campaignCurrent`); Preset and Random are re-entered from their own hub tiles (free-access
picker / fresh in-band draw), and the standalone Hangman from its band selector. The boot no longer
auto-presents any level, so a returning player always starts on the menu rather than being dropped
mid-game.
- **Campaign** — `d = 1..∞` (UNBOUNDED — the upper bound is the infinity glyph U+221E,
  not a digit; there is no last campaign level); clear `d` → unlock `d+1`; remembers
  position. Deterministic per `d`.
- **Preset** — a 1..36 grid; free access to a specific difficulty (same deterministic level).
- **Random** — a fresh level drawn from a **chosen difficulty band** set in the hub.
  `[DECISION]` (play-test 2026-06-19, T-048 — **supersedes** the earlier numeric "min. level"
  stepper) The Random hub offers a **Let / Mellem / Svær** (easy / medium / hard) selector
  instead of a numeric minimum (math-quest Endless parity — a tier is more intuitive for a
  child than picking a board number). Each band maps to a contiguous `d`-range scaling the two
  `spec/04` axes (board size + word count, per `difficultyParams`): **easy** `d∈[1,4]` (5×5–7×7
  boards, 1–2 words), **medium** `d∈[5,10]` (7×7–9×9 boards, 3–4 words), **hard** `d∈[11,18]`
  (10×10–12×12 boards — the cap, 4–6 words). Tapping a band tile **starts a fresh in-band level immediately** (one tap =
  play); `d` is drawn uniformly inside the band from the sanctioned `drawSeed` (the only
  nondeterminism — the level stays a pure function of `(d, seed, locale)`). The chosen band
  persists as `progress.randomBand`. Band labels are trilingual (`ui.easy`/`ui.medium`/`ui.hard`,
  dict-sync).

Persistence: `bunnys-word-quest-progress` =
`{ mode, campaignReached, campaignCurrent, presetCurrent, randomBand, hangmanBand, randomRef:{d,seed,locale} }`
(`hangmanBand` (T-050) is the standalone Hangman tile's last-chosen difficulty band — see
"Hangman picture quiz"; it is not a play mode, so it has no `randomRef` and never sets `mode`),
plus a `migrateLocalStorage()` chain if keys evolve. Other keys mirror the math game
(`bunnys-word-quest-{name,lang,last,rules-optout,highscore,version}`), plus
`bunnys-word-quest-help-nonce` (T-025 — the persisted help-press counter). The T-016
`tutorial-seen` key is retired by the migration chain (revised by T-020 — see Rules
explainer below).

## Main play screen
- **HUD:** the **active picture** (current target word as an image), word `i / N`, and a
  per-letter progress strip that fills as the bunny walks the word.
- **Board:** CSS grid where **(almost) every cell is a lettered tile** — plus the single empty
  start cell and any walls (full letter grid, `spec/01`); the bunny is an absolutely positioned
  pixel-art sprite that snaps cell-to-cell (reuse the math game's snap + hop feel; no glide — see
  the math game's iteration-8/9 lesson about sprite straddle).
- **Controls:** retry / next; **swipe-to-move** and tap-adjacent (8-dir) on touch, arrows/WASD
  on desktop (see "Touch input — swipe to move" below).

## Touch input — swipe to move (mobile)
`[DECISION]` (play-test 2026-06-15) On touch devices the player can **drag/swipe Bunny along a
path** instead of tapping each cell one at a time. Hold and move a finger across the board; as the
finger passes over cells, Bunny steps **cell-by-cell along the traced route**, executing each
move with the SAME engine rule as a tap/key (8-dir adjacency; a step only lands on the next needed
letter, or the previous cell to backtrack — `applyMove`). Cells the finger crosses that aren't a
legal next step are **ignored** (no penalty, gentle), so the player effectively *draws the spelling
route* and Bunny follows as far as it's valid.
- **Fast swipes:** sample the drag and walk through the intermediate adjacent cells in order, so a
  quick gesture doesn't skip steps (never teleport — only unit 8-dir steps, preserving the gap-free
  route invariant in `spec/01`).
- **Tap still works:** a single tap on an adjacent cell = one step (unchanged); swipe is additive,
  not a replacement.
- **No auto-pathfinding:** Bunny follows the *traced* cells, it does not auto-route to an arbitrary
  target — the player still chooses the path (consistent with the spell-in-order mechanic).
- Desktop arrows/WASD/diagonals unchanged. Forgiving: an invalid drag direction just shakes / does
  nothing (`[DECISION-A]`).
- **Rules + popups must teach it** (see the Rules explainer and the Level-start intro / first-
  encounter tutorial sections): the touch instruction becomes "swipe Bunny across the letters (or
  tap)", trilingual, on all surfaces that currently say "tap".

## Top bar — icon buttons (like the math game)
`[DECISION]` The top bar uses compact **icon buttons**, not text labels (matching Bunny's Math
Quest's look):
- **Menu** — opens the mode hub (home/hamburger icon).
- **Help** — a **lightbulb** icon ("a bright idea"); deals one hangman round that **gates** the in-level board hint (below).
- **Restart** — a circular-arrow ("begin again") icon; restarts the current level (same `d`/seed) from the start cell, without leaving the play screen or changing progress.
- **Rules** — a book/"?" icon; opens the **rules explainer** overlay.
- Language stays reachable from the menu (per-locale `nativeName`).
Every icon has an accessible per-locale label (`aria-label`/`title`) and a large tap target.

## Rules explainer (like the math game)
`[DECISION]` A **Rules** icon opens an illustrated, dismissible overlay explaining how to play —
the picture→spell-the-word idea, walking the bunny across letters, the empty start cell, walls,
and the star rating — mirroring the math game's rules legend. Trilingual (da/en/de),
child-friendly.
`[DECISION]` (play-test 2026-06-15) The "how to move" line must teach **swipe-to-move**: phrase it
as **"swipe Bunny across the letters (or tap)"** — not tap-only — on touch, trilingual (new/edited
`INLINE_DICTS` keys ⇄ all three `dict-*.md`). See "Touch input — swipe to move".
`[DECISION]` (revised, T-020 — human play-test call 2026-06-12; supersedes the T-016 first-run
gating) The overlay opens automatically on **every app start**, after the splash screen,
controlled by a checkbox inside the overlay labelled **"Vis regler ved opstart" / "Show rules at
startup" / "Regeln beim Start zeigen"** (`ui.rulesAtStart`, trilingual), **ticked by default**.
Unticking it stops the auto-show at startup (persisted as `bunnys-word-quest-rules-optout`);
re-ticking re-enables it. `[DECISION]` (revised, play-test 2026-06-12) The label is phrased as
**"show rules at startup"**, NOT "don't show again" — because the overlay can also be opened
mid-game from the Rules icon, where "don't show again" reads wrong; "show at startup" is what the
toggle actually controls and matches the math game. The Rules icon re-opens it any time
regardless of the setting. The migration
chain retires the old `tutorial-seen` key, so existing players see the overlay again until they
opt out (intended).

## Hangman picture quiz
Show a concept's **picture** and its word with some letters **masked**; the player fills the
missing letters. Uses the same concept catalog.
`[DECISION]` (play-test 2026-06-19, T-050) The standalone **hub tile is named "Hangman"** (not
"Quiz") in all three locales (`ui.quiz` value, dict-sync) — the in-level help is already a
hangman round, so the naming aligns. Tapping the tile opens a **Let / Mellem / Svær**
(easy / medium / hard) difficulty selector (parity with the Random band selector); tapping a band
tile **deals a fresh round immediately** (one tap = play). The round's word is drawn from a
difficulty `d` chosen **uniformly inside the band** (same `RANDOM_BANDS` ranges as Random:
easy `d∈[1,4]`, medium `d∈[5,10]`, hard `d∈[11,18]`) via the sanctioned `drawSeed` — so each
press **randomises** (a different word each time) and **scales** with the chosen band, rather
than being pinned to the player's live campaign difficulty (which made the rounds far too easy).
`genQuiz(d, seed, locale)` stays a pure function of its arguments (the seed is drawn outside the
engine). The chosen band persists as `progress.hangmanBand`; standalone **Next** deals another
round in the same band. The campaign **interstitial** is unaffected (still deterministic per
`(d, locale)` from the campaign's own `d`).
`[DECISION-G]` **Both placements, on-screen letter input.** The quiz is available as a
**standalone hub tile** (named **"Hangman"** since T-050 — see the dated `[DECISION]` below; it
read "Quiz" before) in the mode hub **and** appears as a short **interstitial** after
every few Campaign levels (e.g. every 3rd). Letters are entered by **tapping from an on-screen
letter set** (the missing letters plus some distractors), never from the board. Number of
masked letters scales with difficulty. Forgiving: wrong taps shake gently, no fail.
`[DECISION]` (play-test 2026-06-22, T-053) **The distractor (decoy) count also scales with
difficulty** — not a fixed few. In EVERY quiz context (standalone Hangman, campaign interstitial,
lightbulb help round, random-mode rounds — all share `quizRound`), the on-screen letter set
offers MORE decoy tiles as `d` rises (`quizDistractors(d) = clamp(2 + ⌊d/2⌋, 2,
QUIZ_DISTRACTOR_MAX)`), so higher difficulties feel harder ("sværere og sværere"). The count is
bounded by `QUIZ_DISTRACTOR_MAX` and, at runtime, by the distinct decoy letters the eligible pool
supplies; a required (masked) letter is never omitted. Supersedes the earlier fixed
`QUIZ_DISTRACTORS = 3`.
`[DECISION]` (play-test 2026-06-19, T-051) **Back navigation follows where the round was reached
from:** Back out of the **standalone** quiz (the hub tile) returns to the **mode hub** — not a
play level — since the standalone quiz was opened from the menu. (The campaign **interstitial**'s
Back still continues the campaign; the lightbulb **help** round's Back still returns to the
interrupted board with any earned hint intact — see the Help flow.)

## Help flow — the lightbulb is a hangman GATE to the board hint
`[DECISION-H]` **(revised 2026-06-17 — play-test)** The **Help** button (the **lightbulb**) deals
**one hangman picture-quiz round** (reusing the Hangman quiz above) from the player's current
difficulty. It is the **gate** to the in-level board hint (next section): **solving the round**
grants the hint (the next cell(s) light up on the board); **closing without solving** grants
nothing and returns to the level unchanged. Campaign progress is never altered.
`[DECISION]` (play-test 2026-06-17 — supersedes the earlier "fixed shortest words; nonce varies
only the masking" rule, which made every press show the SAME words) **Each press deals a FRESH
WORD.** `genHelp(d, locale, nonce)` stays pure per `(d, nonce, locale)`, and the UI passes an
**incrementing press counter persisted in localStorage** (`bunnys-word-quest-help-nonce`) as the
nonce — but the nonce now **also drives the word selection** (it shuffles/samples the eligible,
age-appropriate pool), not just the masked letters and tap tiles. So repeated presses on the same
level cycle through **different words**, not one fixed set. Word difficulty stays bounded by the
level's difficulty window; Campaign/Preset LEVEL generation determinism is untouched. **Reveal the
solution:** on completing the round the full word gets a brief success beat (tiles light up, the
word spelled next to its picture, `ui.wordIs`) before the hint is granted. The hangman quiz also
remains available **standalone in the hub's Quiz tile** (unchanged).

## Level-start intro & new-concept tutorials (like the math game)
`[DECISION]` (play-test 2026-06-12) Mirror the math game's gentle onboarding:
- A short **intro popup on level start** that, in one friendly line + a small illustration,
  reminds the child what to do ("Find the picture's word — walk Bunny over the letters in order").
  On touch, the movement wording must mention swiping ("swipe Bunny across the letters, or tap").
  Implemented (T-024) as a calm, non-blocking **top-edge banner** (`ui.levelIntro`; the touch
  variant `ui.levelIntroTouch` mentions swiping), shown on every level start and self-retiring like
  the swipe tip so it never traps the calm board ([DECISION-B]).
- **First-encounter tutorials:** the first time a new concept/mechanic appears, show a quick,
  dismissible introduction for it — e.g. the first **wall**, the first **multi-word** level, the
  first **picture/word** itself, the **start cell**, the **3-star** idea. Each is shown **once**,
  gated by a `bunnys-word-quest-seen-<concept>` flag (so it never nags), trilingual, child-friendly.
  This is exactly how the math game introduces each operator/mechanic as it first appears.
  Implemented (T-024) as one-line modal cards, in priority order **welcome > wall > multiword >
  stars** (a card fires only when its mechanic is present this level): the **welcome** card folds
  the first picture/word + the start cell into the level-1 basics, and **wall / multiword / stars**
  surface as difficulty introduces them. The banner is suppressed on a level where a card is shown
  (no double-teaching), and a card never stacks on the rules explainer — on a cold first boot the
  explainer wins and the cards defer to the next level start.
- `[DECISION]` (play-test 2026-06-22, T-057 — **supersedes** "at most one card per level start")
  When a level introduces **several** new mechanics at once, the applicable not-yet-seen cards are
  shown as **ONE sequenced queue at the start of the level** (one closes → the next opens), mirroring
  the math game's start-of-level tutorial rather than spreading them one-per-level. A **Next** button
  advances through the queue (the **last** panel reads Done = `ui.tutorialOk`); a **Skip** button on
  the **first** panel only (`ui.tutorialSkip`, trilingual; shown only when more than one card is
  queued) dismisses the whole sequence. Each card marks its own `bunnys-word-quest-seen-<concept>`
  flag as it appears, and closing the sequence (Skip or otherwise) marks every still-queued card seen,
  so each card is shown **at most once ever**. The sequence **blocks play** while open, opens **only
  at level start** (never mid-level, never stacked), preserves the T-042 once-ever gating (welcome
  stays campaign-level-1 only) and the T-042 no-popups-on-restart rule (a replay/dev-jump passes
  `showIntro=false`). New strings `ui.tutorialNext` / `ui.tutorialSkip` (dict-synced across all three
  locales).
- `[DECISION]` (play-test 2026-06-15) Add a **first-move "swipe to move" tutorial** on touch: the
  very first time the player can move, show a one-time dismissible hint (with a small swipe
  illustration/animation) — "Swipe Bunny across the letters" — gated by
  `bunnys-word-quest-seen-swipe`, trilingual. Tap still works and is mentioned as the alternative.

## In-level hint — NEVER auto-shown; ONLY ever EARNED via the lightbulb (hangman gate)
`[DECISION]` (play-test 2026-06-19, T-043 — **supersedes** the 2026-06-17 "tutorials auto-show"
rule) **A board tip is NEVER auto-shown** — in **every** mode (Campaign, Preset, Random) and at
**every** difficulty, including the first tutorial levels (`d <= 3`). The board is **always calm at
level start and word start**: no path/marker cells are highlighted automatically. The **only** path
to a tip is **tapping the lightbulb and solving the hangman gate** (the Help flow above), which then
highlights the next steppable cell(s). This reverses the T-035 `d <= 3` teaching auto-hint (the user's
explicit call: an auto-appearing hint made later levels "feel like every other board"; tips must come
solely from the help flow). It also supersedes the older always-on auto-cue that lit the first 1-3
letters at *every* level start.
- Highlighted cells come from the **live game state** via `applyStep`/`hintCells` — always
  genuinely steppable next, never a stale precomputed snapshot.
- Reveal up to the next **~3 cells** of the current word (tunable), consumed by the next successful
  move; never across the next word boundary, never the whole route.
- `[DECISION]` (T-044) Each highlighted hint cell additionally carries an **8-direction arrow**
  pointing to the **following cell** along the route, so the child sees not just *which* cells to
  walk but the *order/direction*. The arrow is drawn from the live route (`hintCells`), so it always
  matches a genuine next step; the last revealed cell points one step further along the same word
  (or, when the word ends within the reveal, keeps the bunny's travel direction into that cell).
- Before a hint is earned — at level start, at word start, and mid-word — the board shows **zero**
  `.marker`/hint cells, in all modes and at all difficulties.
- `[DECISION]` (T-045) **Dead-end help.** Generation leaves dead-ends in place (a wrong decoy
  branch may dead-end — `spec/01` backtracking). When an **earned** hint finds the bunny in a
  dead-end (no forward-solvable route completes the current word from the live cell, i.e.
  `hintCells` is empty), the board shows BOTH: (a) a trilingual **dead-end message** (`ui.deadEnd`,
  "blindgyde"/"dead end"/"Sackgasse"); and (b) **escape arrows** for the way out — backtracking to
  the **branch point** (the deepest cell on the live history from which a forward completion still
  exists) and then the **first cell of the correct way forward** (that cell is included). The escape
  is computed by `escapeRoute` from the live runtime history, so each step matches the runtime
  move/backtrack rules exactly; like any earned hint it is one reveal, consumed by the next move.
- `[DECISION]` (T-055) **Backtrack-allowed reminder.** Whenever an earned hint is on screen — both
  the normal forward reveal AND the dead-end escape above — the board also shows a calm trilingual
  reminder (`ui.backtrackOk`, "you may step back onto cells you've already visited") at the **bottom**
  of the board, so it never collides with the top dead-end message. A play-test (Round-5 #4) found
  players did not realise stepping back onto an earlier cell is a legal move (`spec/01` backtracking);
  surfacing it exactly when a hint is offered makes the escape walkable. It is `pointer-events:none`
  and cleared by `setMarker` when the hint is consumed (same lifecycle as the dead-end banner). It
  mitigates but does not remove the rare (~1.4%, T-045) genuinely-inescapable dead-end, where Restart
  remains the recourse.

## Level jump via version triple-tap (like the math game)
`[DECISION]` (play-test 2026-06-12) **Triple-tapping the version label** opens a hidden level-jump
(go to any campaign `d` / preset level), exactly like Bunny's Math Quest's debug jump. Not
advertised in the UI; reachable only by the triple-tap.

## Visual style
Pixel-art, calm palette, friendly. The bunny is **partly reused** from Bunny's Math Quest;
freeze that sprite/style there first, then this game inherits it. Concept sprites and any new
art come from the asset pipeline (`assets/_src/style.md` locks palette/size; `assets/_src/assets.json` lists
the concepts) and a ChatGPT pixel-art prompt file authored in T-012.

## Display hardening — edge-to-edge, wide and landscape viewports
`[DECISION]` (2026-08-07, T-058 — Play Console / TWA hardening) The game is **mobile-first and
portrait-shaped by design, and stays that way**: there are no landscape-specific layouts. But the
Android TWA wrapper is `orientation: any` and moving to **edge-to-edge** display, and Android 16+
ignores size/orientation constraints on large screens — so the game must **survive** being shown
wide, short, and painting under the system bars / display cutout. The normative requirement is
therefore *hardening*, not re-design: on any viewport, every surface (mode hub, level board,
hangman quiz, help flow, rules explainer, level picker) stays **scrollable, centred, unclipped and
error-free** — no control may be unreachable, and the page itself never overflows.
- **Edge-to-edge is opted into** (`viewport-fit=cover`), and every fixed/absolute chrome element
  pads itself by `env(safe-area-inset-*)`, exposed once as the `--sa-t/-r/-b/-l` custom properties:
  the in-flow `main`, the modal `.overlay`, the `.hub-screen`, the `.splash` logo, all four floating
  hint pills, and the `.play-screen` / `.board-viewport` / `--cell` size budgets (which are computed
  from `100vw`/`100dvh` and so must drop the insets, or the board reaches under the system bars).
- **Modals centre when they fit and scroll when they do not.** A panel taller than the viewport must
  never be centred by distributing negative free space — that strands its top above the scroll
  origin where nothing can reach it. Containers use `align-items:flex-start` + `margin:auto` on the
  panel (the same idiom `[DECISION-F]` uses for `.board`), and every `.panel` carries a
  `max-height`/`overflow:auto` of its own, so the hangman quiz's full letter set and its Back/Next
  buttons remain reachable even on a short landscape phone.
- Guarded by `tests/e2e-landscape.mjs` (verification row 14) at 900x600, 1280x800 and 740x360.

## Accessibility / age fit
Large tap targets, no time pressure (forgiving model, `[DECISION-C]`), clear feedback,
and readable tiles (`[DECISION-F]`). Target age ≈ 5–9.
