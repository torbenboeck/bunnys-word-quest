# 03 — Generation & the oracle (normative)

Mirrors the math game's **construct-and-verify** approach: build the level along a known
route, then prove it with an independent solver. Deterministic per `(d, seed, locale)`.
The board is a **full letter grid** (`spec/01-mechanics.md`): every cell carries a letter
except the single empty start cell and any walls, and the solution is one **gap-free**
adjacent walk where words run back-to-back — there are no floor/travel cells.

## `solveLevel(level)` — the BFS oracle
Independent of the generator. Given a level, search the state space and return:

```
{ solvable: bool, minMoves: int, wordPaths: [[cell,…], …], routeCount: int }
```

- **State:** `(cell, wordIndex, lettersMatchedInCurrentWord, visitedCellsForCurrentWord)`.
- **Transitions:** a step is legal **only onto the next needed letter** — the next letter of
  the active word, or, once it completes, the first letter of the next word ([DECISION-A]).
  Floor (the start cell), walls, out-of-bounds and every other letter reject. Word `i`
  completes when its letters are matched along an adjacent path, then `wordIndex++`.
  (+ teleporter jumps if enabled — v2.)
- **Forward-only:** the oracle does **not** model the runtime's backtracking (spec/01) — a
  winning walk containing a back-step always contains a strictly shorter winning walk
  without it, so back-steps can never change `solvable`/`minMoves`/`wordPaths`.
- **Success:** all N words completed in order along a valid continuous route (forgiving model,
  `[DECISION-C]` — there is no fail budget). `minMoves` is the shortest such route and defines
  **par** for the star tiers, not a fail threshold. Because every legal step matches a letter,
  `minMoves` always equals the words' **total letter count** on a solvable board.
- `routeCount` (capped) supports "is the intended route forced enough" checks.

The success condition **must match the runtime `move()` exactly** — the math game's hardest-won
lesson is that the oracle and the live rules must agree (verify against the built HTML, not just
the source). Runtime and oracle share one forward transition (`applyStep`); the runtime's
`applyMove` adds only the backtracking escape on top of it.

## `generateCore(params, seed, locale)` — construct-and-verify
1. Choose the level's words from the concept catalog for this `d`/`locale` (count + lengths per
   `04-difficulty.md`).
2. Lay a **self-avoiding, gap-free chained route**: pick the start cell, then carve every word
   as a contiguous adjacent run of fresh cells, back-to-back — the start is adjacent to
   `w1[0]`, each `w(i+1)[0]` is adjacent to `wi`'s last cell ([DECISION-B]). No travel cells.
3. Fill **every** remaining cell: a few **walls** (challenge, scales with `d`), then a
   **decoy letter** on each cell that is left — drawn from the level's own word letters
   ("tempting") with probability `decoyDensity`, otherwise from the locale alphabet.
   **Fill rule (binding):** a cell adjacent to route position `p` never receives the letter
   the walk needs next from `p` — so no FILLED cell ever duplicates the next needed letter
   in the bunny's neighbourhood along the intended route (route cells themselves may still
   coincide, rarely; backtracking covers that). Decoys cannot shadow the marked route
   ("no trivial shortcut", spec/01) and wrong-branch dead ends stay rare (backtracking
   covers the rest). Fill never touches a route cell.
4. **Verify with `solveLevel`:** confirm solvable and the chain completes within `maxMoves`.
   Per `[DECISION-B]` the next word's start is shown by a visible marker and the generator
   guarantees its adjacency. Reject-and-reroll on failure. Deterministic: same inputs → same
   level.

## Determinism
`genLevel(d, seed, locale)` with `seed = detSeed(d)` for Campaign/Preset — a pure function
of `d` + locale. Random mode seeds from `Math.random` at runtime (drawn OUTSIDE the engine
region, then passed in as `seed`). No wall-clock in generation.

## Invariants (tested)
- Every generated level is solvable as one gap-free chained route; `minMoves` = total word
  length; the route respects walls.
- **Full letter grid:** exactly one floor cell (the start); every other cell is a letter in
  the locale alphabet or one of at most `wallCount` walls. Decoy letters that can never be
  entered are by design (the next-letter gate makes most of the board scenery); the intended
  route itself is always walkable — the carved witness replays through the runtime transition.
- Board ≤ max size; deterministic for Campaign/Preset; soft start at `d=1`.
- The oracle agrees with the runtime `move()` (cross-checked against the built HTML in e2e).

## Executable oracle file
`spec/oracle/levels.json`: a frozen set of `(d, seed, locale)` → expected
`{solvable, minMoves, wordPaths}` that the unit tests load, so spec and tests cannot drift
(the pattern from `docs/spec-driven-development.md`).
