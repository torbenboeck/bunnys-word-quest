# spec/oracle — the level data shape (normative)

This folder is the executable part of the spec (see `docs/spec-driven-development.md`):
the **level interchange shape** plus, from T-004 on, the frozen oracle cases
(`levels.json`) that the unit tests load so spec and tests cannot drift.

## One shape, three uses

`level.schema.json` defines the **single** level shape used everywhere:

1. **Generator output** — `genLevel(d, seed, locale)` (T-005) returns exactly this
   object (in memory; the runtime never loads level JSON). Campaign/Preset pass
   `seed = detSeed(d)`; Random mode passes a runtime-drawn seed.
2. **Oracle input** — `solveLevel(level)` (T-003) consumes it and returns
   `{ solvable, minMoves, wordPaths, routeCount }` (`spec/03-generation.md`).
3. **Frozen oracle cases** — `levels.json` (T-004) maps `(d, seed, locale)` to a level
   plus its expected solve result; serialized levels must validate against the schema.
   Because the frozen expectation pins the **whole** solver contract (`spec/03` types it
   `{ solvable, minMoves, wordPaths }`), the file may contain explicitly marked
   **oracle-behaviour pins** that are NOT shippable levels — e.g. an unsolvable board
   freezing the failure contract (`solvable: false, minMoves: -1, wordPaths: []`),
   exactly what the generator's verify step rejects-and-rerolls on.

Determinism (`spec/03`): a Campaign/Preset level is a **pure function of `(d, seed,
locale)`** with `seed = detSeed(d)`; the JSON form is a freeze of that function's
output, never an independent source of levels.

## Cell encoding

`cells` is row-major, one string per row, one character per cell:

| Char | Cell | Semantics (spec/01, full letter grid) |
|------|------|---------------------------------------|
| `.` | Floor (empty) | **Never enterable** — there is no travel. The bunny's start cell is the one floor cell of every shippable level; hand-authored solver pins in `levels.json` may additionally use floor as inert filler to keep hand-verification tractable. |
| `#` | Wall | Impassable, always. |
| `A`–`Z`, `Æ Ø Å` (da), `Ä Ö Ü` (de) | Letter tile | Part of a target word, or a decoy. Diacritics are first-class tiles ([DECISION-D]); **ß never appears** — ß-words are stored with `SS`. |

The per-locale alphabet is enforced by the schema's `locale` conditionals:
da-DK `A–Z Æ Ø Å`, en-US `A–Z`, de-DE `A–Z Ä Ö Ü`.

## Route semantics the shape relies on (spec/01, binding)

- The solution is **one continuous, gap-free walk**:
  `start(empty) → w1[0] … w1[k1] → w2[0] … → wN[kN]`, 8-direction steps, one cell per
  step; walls and out-of-bounds always block; words run **back-to-back** (`w(i+1)[0]`
  adjacent to `wi`'s last cell), so on a solvable board `minMoves` always equals the
  words' total letter count.
- A step is **legal only onto the next needed letter** — the next letter of the active
  word, or, once it completes, the next word's (visibly marked, [DECISION-B]) first
  letter ([DECISION-A]: everything else is rejected with soft feedback). Floor is never
  enterable — there is **no travel**.
- The runtime additionally allows **backtracking** (spec/01 [DECISION]): stepping onto
  the cell the bunny came from undoes the last spelling step at the cost of one move.
  The oracle stays forward-only — a back-step can never shorten a winning route, so
  `{solvable, minMoves, wordPaths, routeCount}` are unaffected.
- Within a single word, no letter cell is reused (Boggle rule). **Across words there is no
  runtime reuse restriction** — a cell may be re-entered for a later word; the oracle state
  tracks the current word only. "Distinct letter cells across words" is a **generator placement
  guarantee**, not a movement rule (Option A — `docs/decisions.md`).

## `maxMoves` is a solver bound, not a fail threshold

The runtime is forgiving — **the child cannot lose, there is no move budget**
([DECISION-C]). `maxMoves` exists so the BFS oracle's search and `routeCount` stay
finite and so generation can sanity-cap route length (`minMoves ≤ maxMoves` for every
shipped level). The 3-star par tiers are each `minMoves + slack` from the oracle,
unrelated to `maxMoves`.

## Cross-field invariants (normative, beyond JSON Schema)

JSON Schema cannot express these; the loader tests (`tests/level-schema.test.mjs`,
`tests/oracle-levels.test.mjs`) check L1–L4 structurally via the shared
`tests/lib/level-invariants.mjs`, and the engine tests (T-003/T-005) own L5–L8.
L1–L4 hold for **every** serialized level; L5–L8 are invariants of **shippable**
levels (generator output and any `levels.json` case not marked as an
oracle-behaviour pin — see "One shape, three uses" above):

- **L1** `cells.length === grid.rows` and every row string has length `grid.cols`.
- **L2** `start` is in bounds and a floor cell (`.`).
- **L3** Every teleporter endpoint is in bounds and a floor cell. (That **v1 levels
  have no teleporters** — field absent or empty, [DECISION-T] — is schema-enforced:
  `schemaVersion: 1` caps `teleporters` at `maxItems: 0`; the pair shape is pinned at
  `#/$defs/teleporterPair` for v2, which bumps `schemaVersion` and lifts the cap.)
- **L4** The board has at least `Σ word lengths` letter cells (the generator places
  distinct cells per word and across words — a placement guarantee, not a runtime rule; spec/01).
- **L5** `solveLevel(level).solvable === true` and `minMoves ≤ maxMoves` — the chained
  route exists. (`≤`, not `=`: `maxMoves` is a search bound with headroom, see above.
  Shippable levels only — an oracle-behaviour pin in `levels.json` may freeze the
  unsolvable contract instead.)
- **L6** Every `(concept, word)` pair of a **generator-emitted** level matches the
  binding concept catalog for `locale` (T-006), and `word` is child-readable (catalog
  curation rules, spec/02). Scope note (T-006): only generator output ever ships to
  the child, so catalog membership binds generator-emitted levels (including the
  `source: "generator"` freezes in `levels.json`). Hand-authored oracle cases pin
  *solver semantics* and may use plausible non-catalog words (e.g. `sun`, `cat`,
  `bear` — concepts the binding tier table excludes because their word lengths do not
  fit one tier in all three locales); their words still respect the locale alphabet
  and the 3–7 length bounds.
- **L7** **Full letter grid** (generator-emitted levels, spec/01/03): exactly one floor
  cell — the start; every other cell is a letter in the locale alphabet or one of at
  most `wallCount` walls, and the fill never duplicates a next-needed letter in the
  bunny's neighbourhood along the intended route. (Replaces the retired stranded-letter
  cleanup: under the next-letter gate most decoys are never enterable **by design** —
  the intended route itself stays walkable, witnessed by the carved-route replay test.)
- **L8** Regenerating with the same `(d, seed, locale)` reproduces the level exactly.

## Examples (informative, but validated)

`examples/*.json` — one tiny hand-checked level per locale, loaded by
`tests/level-schema.test.mjs` (they must validate against the schema and satisfy
L1–L4). They use plausible catalog content (`sun/SOL`, `cat/CAT`, `hat/HUT` +
`bear/BÄR`); the binding catalog itself arrives in T-006.

A v2 teleporter entry, for shape reference only (`#/$defs/teleporterPair`; never
present in v1 levels — the v1 schema rejects any non-empty `teleporters`):

```json
"teleporters": [ { "a": { "r": 0, "c": 4 }, "b": { "r": 5, "c": 0 } } ]
```
