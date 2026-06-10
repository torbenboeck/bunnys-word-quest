// T-002: the level data shape. Examples in spec/oracle/examples/ must validate against
// spec/oracle/level.schema.json (per-locale alphabets included) and satisfy the
// cross-field invariants L1-L4 from spec/oracle/README.md; known-bad mutations must
// be rejected, so the schema (not just the examples) is what's actually pinned.
import { test } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateAgainstSchema } from "./lib/schema-validator.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const oracleDir = path.join(here, "..", "spec", "oracle");
const schema = JSON.parse(fs.readFileSync(path.join(oracleDir, "level.schema.json"), "utf8"));

const examplesDir = path.join(oracleDir, "examples");
const exampleFiles = fs.readdirSync(examplesDir).filter((f) => f.endsWith(".json")).sort();
const examples = exampleFiles.map((f) => ({
  file: f,
  level: JSON.parse(fs.readFileSync(path.join(examplesDir, f), "utf8"))
}));

const clone = (x) => JSON.parse(JSON.stringify(x)); // Node 16: no structuredClone
const baseline = () => clone(examples.find((e) => e.level.locale === "da-DK").level);

// Cross-field invariants L1-L4 (spec/oracle/README.md) — structural part only;
// L5-L8 (solvability, catalog match, no stranded letters, regen determinism) belong
// to the engine tests from T-003 on.
function semanticErrors(level) {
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

test("examples cover all three locales", () => {
  const locales = new Set(examples.map((e) => e.level.locale));
  assert.deepStrictEqual([...locales].sort(), ["da-DK", "de-DE", "en-US"]);
});

for (const { file, level } of examples) {
  test(`example ${file} validates against level.schema.json`, () => {
    assert.deepStrictEqual(validateAgainstSchema(schema, level), []);
  });
  test(`example ${file} satisfies cross-field invariants L1-L4`, () => {
    assert.deepStrictEqual(semanticErrors(level), []);
  });
  test(`example ${file} is a v1 level: no teleporters`, () => {
    assert.strictEqual((level.teleporters ?? []).length, 0);
  });
}

test("v1 schema rejects any non-empty teleporters ([DECISION-T]: v1 levels contain none)", () => {
  const lvl = baseline();
  lvl.teleporters = [{ a: { r: 0, c: 4 }, b: { r: 4, c: 4 } }];
  assert.ok(validateAgainstSchema(schema, lvl).length > 0);
});

test("an explicit empty teleporters array is valid v1", () => {
  const lvl = baseline();
  lvl.teleporters = [];
  assert.deepStrictEqual(validateAgainstSchema(schema, lvl), []);
});

test("the v2 teleporter pair shape stays pinned at #/$defs/teleporterPair", () => {
  const pairSchema = { ...schema.$defs.teleporterPair, $defs: schema.$defs };
  assert.deepStrictEqual(validateAgainstSchema(pairSchema, { a: { r: 0, c: 4 }, b: { r: 4, c: 4 } }), []);
  assert.ok(validateAgainstSchema(pairSchema, { a: { r: 0, c: 4 } }).length > 0, "missing partner must fail");
  assert.ok(validateAgainstSchema(pairSchema, { a: { r: 0, c: 12 }, b: { r: 4, c: 4 } }).length > 0, "beyond 12x12 cap must fail");
});

// Each mutation must produce at least one schema error — pins the constraint,
// not just the happy path.
const REJECTED = [
  ["missing seed", (l) => { delete l.seed; }],
  ["missing words", (l) => { delete l.words; }],
  ["unknown top-level property", (l) => { l.par = 10; }],
  ["wrong schemaVersion", (l) => { l.schemaVersion = 2; }],
  ["unsupported locale", (l) => { l.locale = "fr-FR"; }],
  ["non-integer seed", (l) => { l.seed = 1.5; }],
  ["seed above uint32", (l) => { l.seed = 4294967296; }],
  ["lowercase letter tile", (l) => { l.cells[1] = ".sOL."; }],
  ["digit in cells", (l) => { l.cells[0] = "..1.."; }],
  ["German Ä on a da-DK board (locale alphabet conditional)", (l) => { l.cells[3] = "..Ä.."; }],
  ["ß tile (must be normalised to SS)", (l) => { l.cells[3] = "..ß.."; }],
  ["empty word list", (l) => { l.words = []; }],
  ["seven words (above schedule cap)", (l) => {
    l.words = Array.from({ length: 7 }, () => ({ concept: "sun", word: "SOL" }));
  }],
  ["two-letter word", (l) => { l.words[0].word = "SO"; }],
  ["eight-letter word", (l) => { l.words[0].word = "SOLSORTE"; }],
  ["lowercase word", (l) => { l.words[0].word = "sol"; }],
  ["uppercase concept id", (l) => { l.words[0].concept = "Sun"; }],
  ["word missing concept", (l) => { delete l.words[0].concept; }],
  ["negative start row", (l) => { l.start.r = -1; }],
  ["start beyond the 12x12 cap", (l) => { l.start.r = 12; }],
  ["start missing column", (l) => { delete l.start.c; }],
  ["grid above the 12x12 cap", (l) => { l.grid.rows = 13; }],
  ["grid below the sanity floor", (l) => { l.grid.rows = 2; }],
  ["zero maxMoves", (l) => { l.maxMoves = 0; }],
  ["teleporter missing its partner", (l) => { l.teleporters = [{ a: { r: 0, c: 4 } }]; }]
];

for (const [name, mutate] of REJECTED) {
  test(`schema rejects: ${name}`, () => {
    const lvl = baseline();
    mutate(lvl);
    const errors = validateAgainstSchema(schema, lvl);
    assert.ok(errors.length > 0, `expected schema errors, got none for "${name}"`);
  });
}

// And the structural invariants beyond the schema's reach:
const SEMANTIC_REJECTED = [
  ["row count != grid.rows", (l) => { l.cells.push("....."); }],
  ["row length != grid.cols", (l) => { l.cells[0] = "...."; }],
  ["start on a letter cell", (l) => { l.start = { r: 1, c: 1 }; }],
  ["start out of this grid's bounds", (l) => { l.start = { r: 0, c: 5 }; }],
  ["teleporter endpoint on a wall-free letter cell", (l) => {
    l.teleporters = [{ a: { r: 1, c: 1 }, b: { r: 0, c: 4 } }];
  }],
  ["fewer letter cells than word letters", (l) => {
    l.words.push({ concept: "moon", word: "MÅNE" });
  }]
];

for (const [name, mutate] of SEMANTIC_REJECTED) {
  test(`invariant check rejects: ${name}`, () => {
    const lvl = baseline();
    mutate(lvl);
    assert.ok(semanticErrors(lvl).length > 0, `expected invariant errors, got none for "${name}"`);
  });
}
