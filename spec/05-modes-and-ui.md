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
- **Campaign** — `d = 1..∞` (UNBOUNDED — the upper bound is the infinity glyph U+221E,
  not a digit; there is no last campaign level); clear `d` → unlock `d+1`; remembers
  position. Deterministic per `d`.
- **Preset** — a 1..36 grid; free access to a specific difficulty (same deterministic level).
- **Random** — a fresh level at a random `d ≥ a chosen minimum` (minimum set in the hub).

Persistence: `bunnys-word-quest-progress` =
`{ mode, campaignReached, campaignCurrent, presetCurrent, randomMin, randomRef:{d,seed,locale} }`,
plus a `migrateLocalStorage()` chain if keys evolve. Other keys mirror the math game
(`bunnys-word-quest-{name,lang,last,rules-optout,highscore,version}`). The T-016
`tutorial-seen` key is retired by the migration chain (revised by T-020 — see Rules
explainer below).

## Main play screen
- **HUD:** the **active picture** (current target word as an image), word `i / N`, and a
  per-letter progress strip that fills as the bunny walks the word.
- **Board:** CSS grid where **(almost) every cell is a lettered tile** — plus the single empty
  start cell and any walls (full letter grid, `spec/01`); the bunny is an absolutely positioned
  pixel-art sprite that snaps cell-to-cell (reuse the math game's snap + hop feel; no glide — see
  the math game's iteration-8/9 lesson about sprite straddle).
- **Controls:** retry / next; tap-adjacent movement (8-dir) on mobile, arrows/WASD on desktop.

## Top bar — icon buttons (like the math game)
`[DECISION]` The top bar uses compact **icon buttons**, not text labels (matching Bunny's Math
Quest's look):
- **Menu** — opens the mode hub (home/hamburger icon).
- **Help** — a **lightbulb** icon ("a bright idea"); launches the hangman help rounds (below).
- **Rules** — a book/"?" icon; opens the **rules explainer** overlay.
- Language stays reachable from the menu (per-locale `nativeName`).
Every icon has an accessible per-locale label (`aria-label`/`title`) and a large tap target.

## Rules explainer (like the math game)
`[DECISION]` A **Rules** icon opens an illustrated, dismissible overlay explaining how to play —
the picture→spell-the-word idea, walking the bunny across letters, the empty start cell, walls,
and the star rating — mirroring the math game's rules legend. Trilingual (da/en/de),
child-friendly.
`[DECISION]` (revised, T-020 — human play-test call 2026-06-12; supersedes the T-016 first-run
gating) The overlay opens automatically on **every app start**, after the splash screen,
**unless** the player has ticked a "don't show again" checkbox inside the overlay
(`ui.rulesOptOut`, trilingual). The tick persists immediately as
`bunnys-word-quest-rules-optout`; unticking re-enables the auto-show; dismissing the overlay
writes nothing. The Rules icon re-opens it any time regardless of the opt-out. The migration
chain retires the old `tutorial-seen` key, so existing players see the overlay again until they
opt out (intended).

## Hangman picture quiz
Show a concept's **picture** and its word with some letters **masked**; the player fills the
missing letters. Uses the same concept catalog.
`[DECISION-G]` **Both placements, on-screen letter input.** The quiz is available as a
**standalone "Quiz" tile** in the mode hub **and** appears as a short **interstitial** after
every few Campaign levels (e.g. every 3rd). Letters are entered by **tapping from an on-screen
letter set** (the missing letters plus a few distractors), never from the board. Number of
masked letters scales with difficulty. Forgiving: wrong taps shake gently, no fail.

## Help flow — a series of hangman rounds
`[DECISION-H]` **(revised)** The **Help** button (the **lightbulb** icon) launches a short
**series of hangman picture-quiz rounds** (reusing the Hangman quiz above) — **not** a sequence
of mini-levels. A handful of rounds (≈5) drawn from the player's current difficulty (fixed easy
set at `d = 1`); each round shows a picture with masked letters to fill in — a gentle
practice/learning break. Finishing or closing returns to the interrupted level unchanged and
never alters campaign progress. *(This supersedes the "guided 5 mini-level walkthrough" built in
T-010 — see T-016.)*
`[DECISION]` (revised, T-019 — human play-test call 2026-06-12) **Every press deals fresh
rounds:** `genHelp(d, locale, nonce)` is pure per `(d, nonce, locale)`; the UI passes an
incrementing per-session press counter as the nonce, so repeated lightbulb presses on the same
level vary the masked letters and tap-tile sets. The **word selection stays nonce-independent**
(the gentleness rule above — shortest eligible words, fixed set at `d = 1`); Campaign/Preset
LEVEL generation determinism is untouched. **Reveal the solution:** when a round is completed,
the full word gets a brief success beat — every tile lights up as one revealed word and the
complete word is spelled out next to its picture (`ui.wordIs`, trilingual) — before NEXT
advances; the same beat plays on the final round before the series closes.

## Visual style
Pixel-art, calm palette, friendly. The bunny is **partly reused** from Bunny's Math Quest;
freeze that sprite/style there first, then this game inherits it. Concept sprites and any new
art come from the asset pipeline (`art/style.md` locks palette/size; `art/assets.json` lists
the concepts) and a ChatGPT pixel-art prompt file authored in T-012.

## Accessibility / age fit
Large tap targets, no time pressure (forgiving model, `[DECISION-C]`), clear feedback,
and readable tiles (`[DECISION-F]`). Target age ≈ 5–9.
