# 04 — Difficulty (normative)

One difficulty number `d = 1..∞` (unbounded — the upper bound is the infinity glyph
U+221E, not a digit) drives everything, as in the math game. Difficulty scales on
**two axes the user specified**: **word count** and **board size** — plus supporting knobs.

## Schedule (informative starting point — tune in T-012)

| `d` | Board | Words/level | Word length | Walls | Decoys | Teleporters |
|----:|:-----:|:-----------:|:-----------:|:-----:|:------:|:-----------:|
| 1   | 5×5   | 1           | 3           | 0     | low    | none |
| 2–3 | 6×6   | 1–2         | 3–4         | few   | low    | none |
| 4–6 | 7×7   | 2–3         | 3–5         | some  | medium | none |
| 7–10| 8×8–9×9| 3–4        | 4–6         | more  | medium | (v2) |
| 11+ | →12×12 (cap) | 4–6    | 4–7         | many  | high   | (v2) |

`difficultyParams(d)` returns `{ gridSize, wordCount, maxWordLen, wallCount, decoyDensity,
teleporters }`. The board is always a **full letter grid** (spec/01), so "decoys" measures
**temptation**, not emptiness: `decoyDensity` is the share of fill letters drawn from the
level's own words (the rest are plain alphabet letters, and no fill letter ever duplicates a
needed letter next to the route — spec/03). Growth is gentle and monotonic; `d=1` is trivially
easy (one short word, no walls, zero tempting decoys) so a 5-year-old succeeds immediately.

## Constraints
- **Board size cap 12×12** (mobile readability), same spirit as the math game's target cap.
- Word length must fit the board with room for the other words' paths; the generator
  rejects combinations that don't fit and reduces word count/length before growing the grid.
- `[DECISION-F]` **Tile sizing on mobile.** Tiles shrink to fit the viewport **down to a
  minimum legible size of 32 CSS px**. If a board at minimum tile size exceeds the viewport
  (largest boards on small phones), the **board pans/scrolls** (the bunny stays in view via
  auto-scroll-to-follow) rather than shrinking tiles further. Letters stay readable at all `d`.

## Modes use `d` differently (see `05-modes-and-ui.md`)
- **Campaign:** `d` rises as you clear levels (unlock + memory), deterministic per `d`.
- **Preset:** pick a specific `d` from a 1..36 grid (same deterministic level).
- **Random:** fresh level drawn from a chosen **difficulty band** (Let/Mellem/Svær → `d`-ranges
  `[1,4]`/`[5,10]`/`[11,18]`); `d` is picked uniformly inside the band (T-048, see `05-modes-and-ui.md`).
