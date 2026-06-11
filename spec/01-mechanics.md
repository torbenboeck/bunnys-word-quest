# 01 — Mechanics (normative)

## The board
A grid of cells. Each cell is exactly one of:

- **Letter cell** — carries a single letter. Either part of a target word, or a **decoy**.
- **Floor cell** — passable, no letter. Used for the **start** and for **travel** between words.
- **Wall cell** — impassable (challenge; same role as walls in the math game).
- **Teleporter** — a paired floor cell; stepping on one moves the bunny to its partner. *(v2 — see `[DECISION-T]`; never present in v1.)*

`[DECISION]` **Mixed board** (letters + floor + walls). Floor cells make "travel vs spelling"
unambiguous: spelling happens on letter cells, travel happens on floor cells. The bunny
**starts on a floor cell** (no letter) and must first walk to the first letter of word 1.

## Movement
- 8 directions (orthogonal + diagonal). One cell per step. Walls and out-of-bounds block.
- Input: tap an adjacent cell (mobile) or arrows/WASD/diagonal keys (desktop).

## The chained route (the heart of the design)
A level defines an **ordered list of target words** `[w1, w2, … wN]`. The intended solution
is a **single continuous walk**:

```
start(floor) →travel→ w1[0] w1[1] … w1[k1] →travel→ w2[0] … w2[k2] →travel→ … → wN[kN]
```

- Each `wi` is spelled by walking a **contiguous sequence of adjacent letter cells** whose
  letters are `wi` in order.
- After finishing `wi`, the bunny **continues from its current cell** across floor cells to
  reach `w(i+1)[0]`. This travel segment is what makes the level feel like one journey.
- `[DECISION]` **No cell reuse within a single word** (Boggle rule). **Across words the runtime
  imposes no reuse restriction** — a letter cell may be re-entered to spell a later word. The
  oracle/runtime tracks visited cells **for the current word only** (cf. the state tuple in
  `spec/03-generation.md`); a tile showing the next needed letter is always enterable. The
  "**distinct letter cells across words**" property is a **generator placement guarantee** (each
  word is laid on fresh cells, so intended routes never *need* reuse) — **not** a movement rule.
  Crossing/shared *placements* remain a future extension. *(Resolved Option A, 2026-06 — see
  `docs/decisions.md`.)*

## Which word am I spelling?
The **active picture** (HUD) names the current target word. Letter-matching is against that
word only.

`[DECISION-A]` **Wrong-letter behaviour: block the move with soft feedback.** When the bunny is
on the active word and the player taps a letter cell that is **not** the next needed letter (or
a wall), the move is **rejected** with a gentle cue (a soft shake/flash on the target cell, no
sound penalty, no score loss), reusing the math game's "illegal move" flash. Forgiving by
design — the child simply tries another direction. Floor cells are always walkable (travel).

`[DECISION-B]` **Word-start: a visible start marker.** When a word completes, the next word's
**first-letter cell is highlighted** (a gentle pulse) and the active picture updates. The bunny
travels over floor cells to it; stepping onto the highlighted cell begins the next word. This
removes all ambiguity (no guessing which adjacent cell starts the word). The generator still
guarantees the start cell is reachable over floor cells from the previous word's end.

## Win (forgiving — no hard fail)
`[DECISION-C]` **Forgiving model, no losing.** There is **no move budget that fails the level**.
The child cannot lose; they can always backtrack and retry letters. Completing all N words in
order **wins** the level (reuse the math game's win-pulse + score badge feel).
- A soft **"neat route" star bonus** rewards finishing within **par** = `minMoves` (from the
  oracle) + a small slack. Missing par costs nothing — it just doesn't award the extra star.
- Oracle success condition (see `03-generation.md`) is therefore **"the chained route completes"**;
  `minMoves` defines par for the star, not a fail threshold.

## Teleporters — v2 (out of v1 scope)
`[DECISION-T]` **Not in v1.** Teleporters (paired floor cells that jump the bunny across the
board) are a documented **v2 feature**. The engine's state model is kept teleporter-ready
(a step may map to a non-adjacent cell), but v1 generation never emits them and v1 levels
contain none. No open question — v1 is fully specified without them.
