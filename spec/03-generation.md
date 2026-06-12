# 03 — Generation & the oracle (normative)

> **Revised mechanic (2026-06):** the board is now a **full letter grid** — every cell carries a
> letter except the single empty start cell and any walls, and the solution is one **gap-free**
> adjacent walk where words run back-to-back (no floor/travel cells). See `spec/01-mechanics.md`.
> Where this file still describes floor/travel cells below, `spec/01` wins; T-014 reconciles the
> wording and the implementation.

Mirrors the math game's **construct-and-verify** approach: build the level along a known
route, then prove it with an independent solver. Deterministic per `(d, seed, locale)`.

## `solveLevel(level)` — the BFS oracle
Independent of the generator. Given a level, search the state space and return:

```
{ solvable: bool, minMoves: int, wordPaths: [[cell,…], …], routeCount: int }
```

- **State:** `(cell, wordIndex, lettersMatchedInCurrentWord, visitedCellsForCurrentWord)`.
- **Transitions:** step to an adjacent non-wall cell (+ teleporter jumps if enabled). A step
  onto the next needed letter advances the current word; floor steps are travel; word `i`
  completes when its letters are matched along an adjacent path, then `wordIndex++`.
- **Success:** all N words completed in order along a valid continuous route (forgiving model,
  `[DECISION-C]` — there is no fail budget). `minMoves` is the shortest such route and defines
  **par** for the star bonus, not a fail threshold.
- `routeCount` (capped) supports "is the intended route forced enough" checks.

The success condition **must match the runtime `move()` exactly** — the math game's hardest-won
lesson is that the oracle and the live rules must agree (verify against the built HTML, not just
the source).

## `generateCore(params, seed, locale)` — construct-and-verify
1. Choose the level's words from the concept catalog for this `d`/`locale` (count + lengths per
   `04-difficulty.md`).
2. Lay a **self-avoiding chained route**: pick a start floor cell, then for each word carve a
   contiguous adjacent run of cells and stamp the word's letters; between words, route travel
   steps over floor cells to the next word's start.
3. Fill remaining cells: **decoy letters** (tempting but off-route), **walls** (challenge), and
   floor. Decoy density and wall count scale with `d`.
4. **`reachableCleanup`:** remove any letter cell that can't participate in a valid route
   (no stranded letters), exactly like the math game removes stranded operators.
5. **Verify with `solveLevel`:** confirm solvable and the chain completes. Per `[DECISION-B]`
   the next word's start is shown by a visible marker, so word starts are never ambiguous; the
   generator only needs to guarantee the start cell is reachable over floor cells. Reject-and-reroll
   on failure. Deterministic: same inputs → same level.

## Determinism
`genLevel(d, seed, locale)` with `seed = detSeed(d)` for Campaign/Preset — a pure function
of `d` + locale. Random mode seeds from `Math.random` at runtime (drawn OUTSIDE the engine
region, then passed in as `seed`). No wall-clock in generation.

## Invariants (tested)
- Every generated level is solvable as one chained route; the route respects walls.
- No stranded letter cells; every target word is findable; targets come from the catalog.
- Board ≤ max size; deterministic for Campaign/Preset; soft start at `d=1`.
- The oracle agrees with the runtime `move()` (cross-checked against the built HTML in e2e).

## Executable oracle file
`spec/oracle/levels.json`: a frozen set of `(d, seed, locale)` → expected
`{solvable, minMoves, wordPaths}` that the unit tests load, so spec and tests cannot drift
(the pattern from `docs/spec-driven-development.md`).
