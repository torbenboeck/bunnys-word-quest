/* e2e-play (T-011, verification row 8): play levels to a WIN in the BUILT/obfuscated
   index.html, in a real headless Chromium. The walk comes from the in-page BFS oracle
   (window.BWQ.solved().route — oracle and runtime share applyStep by construction),
   so a replay that fails to win is genuine oracle/runtime drift in the built artifact.
   Campaign levels are driven by REAL keyboard input (arrows + QEZC diagonals); the
   breadth sweeps (preset/random) replay through the runtime move() in-page.
   Rebuild before running: `npm run build` (CLAUDE.md: e2e drives the built HTML). */
import { ensureModernNode } from './lib/e2e-node.mjs';
ensureModernNode(); // re-execs on a Node >= 18 when the PATH node is older
const { chromium } = await import('playwright-core');
const { URL, pendingSpriteBasenames, isExpectedPendingSpriteError } = await import('./helpers.mjs');
const PENDING_SPRITES = pendingSpriteBasenames(); // T-030: art not generated yet → expected 404s

let problems = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { problems++; console.log('  ✗ FAIL: ' + m); } };

const b = await chromium.launch({ headless: true });
const p = await b.newPage();
const pageErrors = [];
p.on('pageerror', (e) => pageErrors.push(String(e)));
p.on('console', (m) => {
  if (m.type() === 'error' && !isExpectedPendingSpriteError(m, PENDING_SPRITES)) pageErrors.push('console.error: ' + m.text());
});
// T-015: skip the Bluestar launch splash — its capture-phase keydown handler would
// swallow the suite's real keyboard input. The splash itself is covered in e2e-features.
await p.addInitScript(() => { window.BWQ_SKIP_SPLASH = true; });
// T-024: suppress the level-start intro + first-encounter tutorial cards — a card owns the
// keyboard while open (same as the rules explainer). They're covered in e2e-features.
await p.addInitScript(() => { window.BWQ_SKIP_INTRO = true; });
// T-020: opt out of the every-boot rules explainer — it owns the keyboard while open.
// The explainer itself is covered in e2e-features [9].
await p.addInitScript(() => {
  try { localStorage.setItem('bunnys-word-quest-rules-optout', '1'); } catch { /* storage may be unavailable */ }
});
await p.goto(URL);
// T-052: a cold boot lands on the MENU/hub, which owns the keyboard (the input guard ignores
// keys while the hub is open). The sections below enter levels programmatically via
// window.BWQ.play*() — which do NOT close the hub — so leave the hub for the play screen once,
// up front (as a player would by tapping a mode tile). play*() never re-opens it.
await p.evaluate(() => window.BWQ.closeHub());

// The 8-dir key map mirrors bindInput(): arrows/WASD orthogonal + QEZC diagonals.
const KEY8 = {
  '-1,0': 'ArrowUp', '1,0': 'ArrowDown', '0,-1': 'ArrowLeft', '0,1': 'ArrowRight',
  '-1,-1': 'q', '-1,1': 'e', '1,-1': 'z', '1,1': 'c'
};

// Oracle route -> per-step (dr,dc) list, computed in-page from the live solved level.
const routeSteps = () => p.evaluate(() => {
  const route = window.BWQ.solved().route;
  const steps = [];
  for (let i = 1; i < route.length; i++) {
    steps.push([route[i].r - route[i - 1].r, route[i].c - route[i - 1].c]);
  }
  return steps;
});

const snapshot = () => p.evaluate(() => ({
  won: window.BWQ.state().won,
  moves: window.BWQ.state().moves,
  minMoves: window.BWQ.solved().minMoves,
  maxMoves: window.BWQ.level().maxMoves,
  overlayShown: !document.querySelector('[data-overlay]').hidden,
  stars: document.querySelector('[data-stars]').textContent
}));

/* ---- 1. campaign levels through REAL keyboard input ---- */
console.log('[1] campaign via keyboard (arrows + diagonals)');
for (let d = 1; d <= 8; d++) {
  await p.evaluate((n) => window.BWQ.playCampaign(n), d);
  const steps = await routeSteps();
  for (const [dr, dc] of steps) await p.keyboard.press(KEY8[dr + ',' + dc]);
  const r = await snapshot();
  ok(r.won && r.moves === r.minMoves && r.moves <= r.maxMoves,
    `campaign d=${d} won in ${r.moves}/${r.maxMoves} moves (oracle ${r.minMoves})`);
  ok(r.overlayShown && r.stars === '⭐⭐⭐',
    `campaign d=${d} win overlay shown with 3 stars for the optimal route (got "${r.stars}")`);
}

/* ---- 2. breadth: preset + campaign depth, replayed through the runtime move() ---- */
console.log('[2] preset & deep-campaign breadth via runtime move()');
const replayInPage = () => p.evaluate(() => {
  const route = window.BWQ.solved().route;
  for (let i = 1; i < route.length; i++) {
    const s = window.BWQ.state();
    window.BWQ.move(route[i].r - s.r, route[i].c - s.c);
  }
  const st = window.BWQ.state();
  return { won: st.won, moves: st.moves, minMoves: window.BWQ.solved().minMoves,
           maxMoves: window.BWQ.level().maxMoves };
});
for (const d of [10, 14, 18, 24, 30, 36]) {
  await p.evaluate((n) => window.BWQ.playPreset(n), d);
  const r = await replayInPage();
  ok(r.won && r.moves === r.minMoves && r.moves <= r.maxMoves,
    `preset d=${d} won in ${r.moves}/${r.maxMoves} moves`);
}
for (const d of [12, 20, 28]) {
  await p.evaluate((n) => window.BWQ.playCampaign(n), d);
  const r = await replayInPage();
  ok(r.won && r.moves <= r.maxMoves, `campaign d=${d} won in ${r.moves}/${r.maxMoves} moves`);
}

/* ---- 3. random mode draws are always winnable (construct-and-verify holds live) ---- */
console.log('[3] random-mode draws');
for (let i = 0; i < 5; i++) {
  await p.evaluate(() => window.BWQ.playRandom());
  const ref = await p.evaluate(() => window.BWQ.progress().randomRef);
  const r = await replayInPage();
  ok(r.won && r.moves <= r.maxMoves,
    `random draw d=${ref.d} seed=${ref.seed} won in ${r.moves}/${r.maxMoves} moves`);
}

/* ---- 4. every locale plays to a win in the built artifact ---- */
console.log('[4] per-locale playthrough');
for (const loc of ['en-US', 'de-DE', 'da-DK']) {
  await p.evaluate((l) => window.BWQ.setLang(l), loc);
  await p.evaluate(() => window.BWQ.playCampaign(2));
  const r = await replayInPage();
  ok(r.won, `locale ${loc}: campaign d=2 plays to a win`);
}

ok(pageErrors.length === 0, 'no page errors' + (pageErrors.length ? ': ' + pageErrors.join('; ') : ''));
await b.close();
console.log(`\nPLAY PROBLEMS: ${problems}`);
process.exit(problems > 0 ? 1 : 0);
