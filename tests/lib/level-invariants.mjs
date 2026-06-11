// Cross-field invariants L1-L4 (spec/oracle/README.md) — the structural part that
// JSON Schema cannot express. Shared by the schema test (T-002 examples) and the
// frozen-oracle test (T-004 levels.json) so the two cannot drift. L5-L8 (solvability,
// catalog match, no stranded letters, regen determinism) belong to the engine tests.
export function semanticErrors(level) {
  const errs = [];
  const { rows, cols } = level.grid;
  // L1 — declared dims match the cells matrix
  if (level.cells.length !== rows) errs.push(`cells has ${level.cells.length} rows, grid.rows is ${rows}`);
  level.cells.forEach((row, r) => {
    if ([...row].length !== cols) errs.push(`row ${r} has ${[...row].length} cells, grid.cols is ${cols}`);
  });
  const at = ({ r, c }) => [...(level.cells[r] ?? "")][c];
  const inBounds = ({ r, c }) => r >= 0 && r < rows && c >= 0 && c < cols;
  // L2 — start is an in-bounds floor cell
  if (!inBounds(level.start)) errs.push("start out of bounds");
  else if (at(level.start) !== ".") errs.push(`start cell is "${at(level.start)}", must be floor "."`);
  // L3 — teleporters: in-bounds floor endpoints; and none at all in v1
  for (const t of level.teleporters ?? []) {
    for (const end of [t.a, t.b]) {
      if (!inBounds(end)) errs.push("teleporter endpoint out of bounds");
      else if (at(end) !== ".") errs.push("teleporter endpoint is not a floor cell");
    }
  }
  // L4 — enough letter cells for the whole chain (distinct cells per/across words, spec/01)
  const letterCells = [...level.cells.join("")].filter((ch) => ch !== "." && ch !== "#").length;
  const needed = level.words.reduce((n, w) => n + [...w.word].length, 0);
  if (letterCells < needed) errs.push(`${letterCells} letter cells < ${needed} word letters`);
  return errs;
}
