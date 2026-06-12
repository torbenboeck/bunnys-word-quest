/* Headless playthrough sweep (verification row 3): every generated level must be
   solvable as ONE chained route within maxMoves. For each (d, seed, locale) the sweep
   generates the level, asks the BFS oracle for its optimal walk, and REPLAYS that walk
   step by step through the shared applyStep — the replay ending in `won` IS the proof
   of a single continuous chained route under the live movement rules (oracle and
   runtime share the transition by construction, spec/03).
   Standalone script (not node:test) so the sweep can go broad without bloating the
   unit suite; exit code 1 on any problem. Runs on Node >= 16 — no Playwright here. */
import { extractEngine } from './helpers.mjs';

const { genLevel, solveLevel, detSeed, WordGrid, initialState, applyStep } = extractEngine();

const LOCALES = ['da-DK', 'en-US', 'de-DE'];
const MAX_D = 24;            // past every difficultyParams breakpoint (12x12 boards from d=16)
const EXTRA_SEEDS = [1, 0xC0FFEE, 305419896, 4294967295]; // Random-mode-style seeds incl. edges

let levels = 0, problems = 0;
const fails = [];
const fail = (msg) => { problems++; fails.push(msg); };

function replayWins(level, solved) {
  const grid = new WordGrid(level);
  let state = initialState(grid);
  const route = solved.route;
  for (let i = 1; i < route.length; i++) {
    const res = applyStep(grid, state, route[i].r - state.r, route[i].c - state.c);
    if (!res) return false; // oracle step rejected by the runtime rules — drift!
    state = res.state;
  }
  return state.won && state.moves <= level.maxMoves;
}

for (const locale of LOCALES) {
  for (let d = 1; d <= MAX_D; d++) {
    const seeds = [detSeed(d), ...EXTRA_SEEDS]; // the campaign/preset seed + random draws
    for (const seed of seeds) {
      levels++;
      const tag = `d=${d} seed=${seed} ${locale}`;
      let level;
      try {
        level = genLevel(d, seed, locale);
      } catch (e) {
        fail(`${tag}: genLevel threw: ${e.message}`);
        continue;
      }
      const solved = solveLevel(level);
      if (!solved.solvable) { fail(`${tag}: oracle says UNSOLVABLE`); continue; }
      if (solved.minMoves > level.maxMoves) {
        fail(`${tag}: minMoves ${solved.minMoves} exceeds maxMoves ${level.maxMoves}`);
        continue;
      }
      if (!replayWins(level, solved)) {
        fail(`${tag}: oracle route did not replay to a win through applyStep`);
      }
    }
  }
}

console.log(`engine-playthrough: ${levels} levels (d=1..${MAX_D} x ${LOCALES.length} locales x ${1 + EXTRA_SEEDS.length} seeds) — ${problems} problem(s)`);
if (fails.length) console.log('FAILURES:\n' + fails.slice(0, 20).join('\n'));
process.exit(problems > 0 ? 1 : 0);
