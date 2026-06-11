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
(`bunnys-word-quest-{name,lang,last,tutorial-seen,highscore,version}`).

## Main play screen
- **HUD:** the **active picture** (current target word as an image), word `i / N`, and a
  per-letter progress strip that fills as the bunny walks the word.
- **Board:** CSS grid of letter/floor/wall/teleporter cells; the bunny is an absolutely
  positioned pixel-art sprite that snaps cell-to-cell (reuse the math game's snap + hop feel;
  no glide — see the math game's iteration-8/9 lesson about sprite straddle).
- **Controls:** retry / next; tap-adjacent movement (8-dir) on mobile, arrows/WASD on desktop.

## Hangman picture quiz
Show a concept's **picture** and its word with some letters **masked**; the player fills the
missing letters. Uses the same concept catalog.
`[DECISION-G]` **Both placements, on-screen letter input.** The quiz is available as a
**standalone "Quiz" tile** in the mode hub **and** appears as a short **interstitial** after
every few Campaign levels (e.g. every 3rd). Letters are entered by **tapping from an on-screen
letter set** (the missing letters plus a few distractors), never from the board. Number of
masked letters scales with difficulty. Forgiving: wrong taps shake gently, no fail.

## Help flow
The **Help** button runs a guided sequence of **5 words**: a gentle, hand-held walkthrough
(picture → highlighted route → spell along it) to teach the mechanic.
`[DECISION-H]` **Drawn from the current difficulty** (5 short words at the player's current `d`),
falling back to a fixed easy set when `d = 1`. This keeps help relevant to what the child is
actually facing.

## Visual style
Pixel-art, calm palette, friendly. The bunny is **partly reused** from Bunny's Math Quest;
freeze that sprite/style there first, then this game inherits it. Concept sprites and any new
art come from the asset pipeline (`art/style.md` locks palette/size; `art/assets.json` lists
the concepts) and a ChatGPT pixel-art prompt file authored in T-012.

## Accessibility / age fit
Large tap targets, no time pressure (forgiving model, `[DECISION-C]`), clear feedback,
and readable tiles (`[DECISION-F]`). Target age ≈ 5–9.
