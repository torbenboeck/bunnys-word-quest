# 01 — Mechanics (normative)

## The board
The board is a **full grid of letters**. Each cell is exactly one of:

- **Letter cell** — carries a single letter. This is **almost every cell**: either a cell on a
  target word's path, or a **decoy** letter filling the rest of the grid.
- **Start cell** — the ONE empty cell where the bunny begins (no letter). It is the only
  non-letter, non-wall cell on the board.
- **Wall / blocked cell** — impassable; optional, used sparingly to make the route more
  interesting (same role as walls in the math game).
- **Special cell** (e.g. teleporter) — *(v2 — see `[DECISION-T]`; never present in v1.)*

`[DECISION]` **Full letter grid** (this supersedes the earlier "mixed board" design). **Every
cell carries a letter except the bunny's single start cell and any wall/special cells** — there
are NO empty floor/travel cells. The bunny begins on the empty start cell and travels by walking
*across letters*. The whole board reads like a dense word-search; the challenge is finding the
route through it. (A sparse board showing only a handful of letters is a misread of the intent —
see the screenshot note in `docs/decisions.md`.)

## Movement
- 8 directions (orthogonal + diagonal). One cell per step. Walls and out-of-bounds block.
- Input: tap an adjacent cell (mobile) or arrows/WASD/diagonal keys (desktop).

`[DECISION]` **Backtracking** *(T-014 provisional — see `docs/decisions.md`)*: stepping onto
the cell the bunny **came from** undoes the last spelling step — the letter un-fills, and a
back-step across a word boundary re-opens the completed word. A back-step costs one move like
any other (wandering costs stars, never the level — `[DECISION-C]`). This makes "they can
always backtrack and retry letters" literally true on a full letter grid: a wrong decoy branch
can dead-end (no adjacent cell carries the next needed letter), and the back-step is the
escape. A forward match always wins over the undo: if the previous cell happens to carry the
next needed letter, stepping onto it spells. The oracle searches forward steps only — a
back-step can never shorten a winning route (cancel each step/back pair and a strictly shorter
forward-only walk remains).

## The chained route (the heart of the design)
A level defines an **ordered list of target words** `[w1, w2, … wN]`. The intended solution is a
**single continuous, gap-free walk** over adjacent cells:

```
start(empty) → w1[0] w1[1] … w1[k1] → w2[0] … w2[k2] → … → wN[kN]
```

- The start cell is **adjacent to** `w1[0]`. Each `wi` is spelled by walking a **contiguous
  sequence of adjacent letter cells** whose letters are `wi` in order.
- Consecutive words are **back-to-back**: `w(i+1)[0]` is adjacent to `wi`'s last cell. There is
  **no floor/travel gap** — the instant a word completes, the next word's first letter is the
  adjacent highlighted cell (see `[DECISION-B]`).
- **Decoys fill every remaining cell**, so the entire board is letters. Decoys are chosen so the
  intended route stays solvable and the start's neighbourhood offers no trivial shortcut.
- `[DECISION]` **No cell reuse within a single word** (Boggle rule). **Across words the runtime
  imposes no reuse restriction** — a letter cell may be re-entered for a later word; the
  oracle/runtime tracks visited cells **for the current word only**. "Distinct letter cells across
  words" is a generator placement guarantee for the *intended* path, not a movement rule.
  *(Option A, 2026-06 — see `docs/decisions.md`.)*

## Which word am I spelling?
The **active picture** (HUD) names the current target word. Letter-matching is against that
word only.

`[DECISION-A]` **Wrong-letter behaviour: block the move with soft feedback.** From the current
cell the bunny may step onto an adjacent cell **only if it carries the next needed letter** — the
next letter of the active word, or (once the active word is complete) the **first letter of the
next word**, which is the highlighted start cell. Any other letter cell, a wall, or out-of-bounds
is **rejected** with a gentle cue (a soft shake/flash on the target cell, no sound penalty, no
score loss), reusing the math game's "illegal move" flash. Forgiving by design — the child simply
tries another direction. Because the whole board is letters, this next-letter gate is what guides
the route.

`[DECISION-B]` **Word-start: a visible start marker.** When a word completes, the next word's
**first-letter cell is highlighted** (a gentle pulse) and the active picture updates. That cell is
**adjacent** to where the bunny just finished; stepping onto it begins the next word. On a board
where every cell is a letter this removes all ambiguity about which neighbour starts the next word.
The generator guarantees that adjacency.

## Win (forgiving — no hard fail)
`[DECISION-C]` **Forgiving model, no losing.** There is **no move budget that fails the level**.
The child cannot lose; they can always backtrack and retry letters. Completing all N words in
order **wins** the level (reuse the math game's win-pulse + score badge feel).
- A **3-star rating** scores the route (never a fail — the child always at least completes):
  **⭐** on completing the level; **⭐⭐** for finishing within a **generous par**; **⭐⭐⭐** for
  finishing within a **tight par** (near the oracle's `minMoves`). Both par tiers derive from the
  oracle's `minMoves` and live in **one tunable spot** (tuning landed with T-013).
  Missing a tier costs nothing — it just awards fewer stars.
- Oracle success condition (see `03-generation.md`) is therefore **"the chained route completes"**;
  `minMoves` defines the par tiers for the stars, not a fail threshold.

## Teleporters — v2 (out of v1 scope)
`[DECISION-T]` **Not in v1.** Teleporters (paired floor cells that jump the bunny across the
board) are a documented **v2 feature**. The engine's state model is kept teleporter-ready
(a step may map to a non-adjacent cell), but v1 generation never emits them and v1 levels
contain none. No open question — v1 is fully specified without them.
