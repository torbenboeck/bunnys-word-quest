// T-004: the executable oracle file. spec/oracle/levels.json freezes (d, seed, locale)
// -> expected { solvable, minMoves, wordPaths } with HAND-COMPUTED expectations, and this
// test loads it, so the spec and the engine cannot drift apart: every case's level must
// validate against the schema + L1-L4, solveLevel must return EXACTLY the frozen
// expectation, and (for solvable cases) the oracle's route must replay through applyStep
// — the runtime transition — producing the same per-word letter cells. From T-005 on,
// generator-sourced cases additionally assert genLevel reproduces the level (L8).
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { extractEngine, ORACLE_DIR } from './helpers.mjs';
import { validateAgainstSchema } from './lib/schema-validator.mjs';
import { semanticErrors } from './lib/level-invariants.mjs';

const E = extractEngine();
const { WordGrid, initialState, applyStep, solveLevel } = E;

const schema = JSON.parse(fs.readFileSync(path.join(ORACLE_DIR, 'level.schema.json'), 'utf8'));
const { cases } = JSON.parse(fs.readFileSync(path.join(ORACLE_DIR, 'levels.json'), 'utf8'));

/* ===== the frozen file itself ===== */

test('levels.json has cases with unique names and unique (d, seed, locale) keys', () => {
  assert.ok(Array.isArray(cases) && cases.length > 0, 'levels.json must contain cases');
  const names = new Set(cases.map((c) => c.name));
  assert.strictEqual(names.size, cases.length, 'case names must be unique');
  const keys = new Set(cases.map((c) => `${c.level.d}|${c.level.seed}|${c.level.locale}`));
  assert.strictEqual(keys.size, cases.length, '(d, seed, locale) must be unique per case');
});

test('every case declares a known source and the exact expected shape', () => {
  for (const c of cases) {
    assert.ok(['hand-authored', 'generator'].includes(c.source), `${c.name}: unknown source "${c.source}"`);
    assert.deepStrictEqual(
      Object.keys(c.expected).sort(),
      ['minMoves', 'solvable', 'wordPaths'],
      `${c.name}: expected must pin exactly { solvable, minMoves, wordPaths }`
    );
  }
});

test('coverage pins: all three locales, a multi-word chain, an unsolvable case, an exact-maxMoves case', () => {
  const locales = new Set(cases.map((c) => c.level.locale));
  assert.deepStrictEqual([...locales].sort(), ['da-DK', 'de-DE', 'en-US']);
  assert.ok(cases.some((c) => c.level.words.length >= 2), 'need a chained multi-word case');
  assert.ok(cases.some((c) => c.expected.solvable === false), 'need an unsolvable-contract pin');
  assert.ok(
    cases.some((c) => c.expected.solvable && c.expected.minMoves === c.level.maxMoves),
    'need a case pinning maxMoves as an INCLUSIVE search bound'
  );
});

test('L5 scope: only cases marked oracleBehaviourPin may break the shippable-level invariants', () => {
  for (const c of cases) {
    if (!c.oracleBehaviourPin) {
      assert.strictEqual(c.expected.solvable, true,
        `${c.name}: a shippable case must be solvable (L5) — mark non-shippable pins with oracleBehaviourPin`);
    }
  }
});

/* ===== per case: shape, oracle agreement, runtime replay ===== */

for (const c of cases) {
  test(`${c.name}: level validates against level.schema.json and L1-L4`, () => {
    assert.deepStrictEqual(validateAgainstSchema(schema, c.level), []);
    assert.deepStrictEqual(semanticErrors(c.level), []);
  });

  test(`${c.name}: frozen wordPaths spell the words over adjacent, distinct letter cells`, () => {
    const g = new WordGrid(c.level);
    c.expected.wordPaths.forEach((cells, i) => {
      const want = [...c.level.words[i].word];
      assert.strictEqual(cells.length, want.length, `word ${i} path length`);
      cells.forEach((cell, j) => assert.strictEqual(g.at(cell.r, cell.c), want[j]));
      for (let j = 1; j < cells.length; j++) {
        const dr = Math.abs(cells[j].r - cells[j - 1].r), dc = Math.abs(cells[j].c - cells[j - 1].c);
        assert.ok(dr <= 1 && dc <= 1 && dr + dc > 0, 'word path must be 8-dir contiguous');
      }
      const keys = new Set(cells.map((p) => p.r + ',' + p.c));
      assert.strictEqual(keys.size, cells.length, 'Boggle: distinct cells within a word');
    });
  });

  test(`${c.name}: solveLevel returns EXACTLY the frozen expectation`, () => {
    const res = solveLevel(c.level);
    assert.deepStrictEqual(
      { solvable: res.solvable, minMoves: res.minMoves, wordPaths: res.wordPaths },
      c.expected
    );
    if (c.expected.solvable) {
      assert.ok(res.minMoves <= c.level.maxMoves, 'L5: minMoves <= maxMoves');
    }
  });

  test(`${c.name}: oracle is deterministic (same input, identical output)`, () => {
    assert.deepStrictEqual(solveLevel(c.level), solveLevel(c.level));
  });

  if (c.expected.solvable) {
    test(`${c.name}: oracle route replays through applyStep to a win in minMoves, matching wordPaths`, () => {
      const g = new WordGrid(c.level);
      const res = solveLevel(c.level);
      assert.deepStrictEqual(res.route[0], { r: c.level.start.r, c: c.level.start.c });
      assert.strictEqual(res.route.length, res.minMoves + 1);
      // Replay under the RUNTIME transition, regrouping the matched letter cells per word
      // from the emitted events — this is the oracle/runtime-agreement pin against the
      // frozen file, not against solveLevel's own bookkeeping.
      let s = initialState(g);
      const replayedPaths = [];
      let current = [];
      for (let i = 1; i < res.route.length; i++) {
        const step = applyStep(g, s, res.route[i].r - s.r, res.route[i].c - s.c);
        assert.ok(step, `route step ${i} must be legal under the runtime rules`);
        if (step.event === 'letter') current.push({ r: res.route[i].r, c: res.route[i].c });
        if (step.event === 'word' || step.event === 'win') {
          current.push({ r: res.route[i].r, c: res.route[i].c });
          replayedPaths.push(current);
          current = [];
        }
        if (step.event === 'reset') current = []; // abandoned partial word never counts
        s = step.state;
      }
      assert.strictEqual(s.won, true);
      assert.strictEqual(s.moves, res.minMoves);
      assert.deepStrictEqual(replayedPaths, c.expected.wordPaths);
    });
  }

  if (c.source === 'generator') {
    test(`${c.name}: genLevel(d, seed, locale) reproduces the frozen level exactly (L8)`, () => {
      assert.strictEqual(typeof E.genLevel, 'function',
        'generator-sourced case requires genLevel in the engine region (T-005)');
      assert.deepStrictEqual(E.genLevel(c.level.d, c.level.seed, c.level.locale), c.level);
    });
  }
}
