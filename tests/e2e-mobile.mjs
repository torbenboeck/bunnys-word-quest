/* e2e-mobile (T-011, verification row 10): the BUILT index.html on phone viewports —
   iPhone-14-class (390x844) and the iPhone-SE minimum (320x568), touch contexts.
   Covers: no horizontal overflow (incl. the longest catalog word in the HUD), tap-an-
   adjacent-cell movement to a real win (diagonals included when the route has them),
   non-adjacent taps ignored, wrong-letter taps rejected with the soft shake, the
   12x12 board panning inside its viewport with bunny auto-follow ([DECISION-F]),
   and >=44px touch targets on the HUD/overlay/quiz buttons. */
import { ensureModernNode } from './lib/e2e-node.mjs';
ensureModernNode(); // re-execs on a Node >= 18 when the PATH node is older
const { chromium } = await import('playwright-core');
const { URL, pendingSpriteBasenames, isExpectedPendingSpriteError } = await import('./helpers.mjs');
const PENDING_SPRITES = pendingSpriteBasenames(); // T-030: art not generated yet → expected 404s

let problems = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { problems++; console.log('  ✗ FAIL: ' + m); } };

const b = await chromium.launch({ headless: true });
const phones = [
  { name: 'iPhone 14 (390x844)', viewport: { width: 390, height: 844 } },
  { name: 'iPhone SE minimum (320x568)', viewport: { width: 320, height: 568 } }
];

// Tap the board cell at the live grid's (r, c) — an authentic touch tap.
async function tapCell(p, r, c) {
  const idx = await p.evaluate(([rr, cc]) => rr * window.BWQ.level().grid.cols + cc, [r, c]);
  await p.locator('[data-board] > .cell').nth(idx).tap();
}

const noOverflow = (p) => p.evaluate(() => ({
  scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth
}));

for (const ph of phones) {
  const ctx = await b.newContext({
    viewport: ph.viewport, deviceScaleFactor: 3, isMobile: true, hasTouch: true
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => {
    if (m.type() === 'error' && !isExpectedPendingSpriteError(m, PENDING_SPRITES)) errs.push('console.error: ' + m.text());
  });
  // T-015: skip the launch splash — it overlays the page and would intercept the
  // suite's taps until its timer fires. The splash itself is covered in e2e-features.
  await p.addInitScript(() => { window.BWQ_SKIP_SPLASH = true; });
  // T-024: suppress the level-start intro + first-encounter tutorial cards — a card would
  // cover the board and swallow the suite's taps (covered in e2e-features instead).
  await p.addInitScript(() => { window.BWQ_SKIP_INTRO = true; });
  // T-020: opt out of the every-boot rules explainer — it would cover the board and
  // swallow the suite's taps. The explainer itself is covered in e2e-features [9].
  await p.addInitScript(() => {
    try { localStorage.setItem('bunnys-word-quest-rules-optout', '1'); } catch (e) {}
  });
  await p.goto(URL);
  console.log(`\n=== ${ph.name} ===`);

  // 1) boot (campaign 1) — page never overflows horizontally
  let m = await noOverflow(p);
  ok(m.scrollW <= m.innerW + 1, `no horizontal overflow on boot (scrollW ${m.scrollW} vs ${m.innerW})`);

  // 2) HUD with the longest active word the campaign/preset window can show
  const longest = await p.evaluate(() => {
    let best = { d: 1, len: 0, word: '' };
    for (let d = 1; d <= 36; d++) {
      const w = window.BWQ.genLevel(d, window.BWQ.detSeed(d), window.BWQ.lang()).words[0].word;
      if ([...w].length > best.len) best = { d, len: [...w].length, word: w };
    }
    return best;
  });
  await p.evaluate((d) => window.BWQ.playPreset(d), longest.d);
  const hud = await p.evaluate(() => {
    const t = document.querySelector('.hud-target').getBoundingClientRect();
    const s = document.querySelector('[data-strip]').getBoundingClientRect();
    return { tRight: t.right, sRight: s.right, sLeft: s.left, innerW: window.innerWidth };
  });
  ok(hud.tRight <= hud.innerW + 1 && hud.sRight <= hud.innerW + 1 && hud.sLeft >= -1,
    `HUD fits with the longest word "${longest.word}" (${longest.len} letters, d=${longest.d})`);
  m = await noOverflow(p);
  ok(m.scrollW <= m.innerW + 1, 'still no horizontal overflow with the long-word HUD');

  // 3) HUD buttons are real touch targets (>=44px, spec/05 "large tap targets")
  const btns = await p.evaluate(() => ['[data-menu]', '[data-help]', '[data-rules]'].map((sel) => {
    const r = document.querySelector(sel).getBoundingClientRect();
    return { sel, w: r.width, h: r.height };
  }));
  for (const t of btns) {
    ok(t.h >= 44, `${t.sel} is a >=44px touch target (${t.w.toFixed(0)}x${t.h.toFixed(0)})`);
  }

  // 4) tap-to-move: play campaign 1 to a WIN purely by tapping adjacent cells
  await p.evaluate(() => window.BWQ.playCampaign(1));
  const route = await p.evaluate(() => window.BWQ.solved().route);
  let diagonals = 0;
  for (let i = 1; i < route.length; i++) {
    if (route[i].r !== route[i - 1].r && route[i].c !== route[i - 1].c) diagonals++;
    await tapCell(p, route[i].r, route[i].c);
  }
  const won = await p.evaluate(() => ({
    won: window.BWQ.state().won,
    overlay: !document.querySelector('[data-overlay]').hidden,
    stars: document.querySelector('[data-stars]').textContent
  }));
  ok(won.won && won.overlay, `tap-to-move playthrough won (${diagonals} diagonal tap(s) on the route)`);
  ok(won.stars === '⭐⭐⭐', `optimal tapped route earns 3 stars (got "${won.stars}")`);

  // 5) overlay buttons are >=44px and tappable: PRØV IGEN resets the board
  const ovBtn = await p.evaluate(() => {
    const r = document.querySelector('[data-retry]').getBoundingClientRect();
    return { w: r.width, h: r.height };
  });
  ok(ovBtn.h >= 44, `overlay retry button is a >=44px touch target (${ovBtn.w.toFixed(0)}x${ovBtn.h.toFixed(0)})`);
  await p.locator('[data-retry]').tap();
  const reset = await p.evaluate(() => ({
    moves: window.BWQ.state().moves, won: window.BWQ.state().won,
    overlay: !document.querySelector('[data-overlay]').hidden
  }));
  ok(reset.moves === 0 && !reset.won && !reset.overlay, 'tapping retry replays the same board from move 0');

  // 6) a tap on a NON-adjacent cell is ignored (adjacency is the rule, no pathfinding)
  const far = await p.evaluate(() => {
    const s = window.BWQ.state();
    const g = window.BWQ.level().grid;
    for (let r = 0; r < g.rows; r++) {
      for (let c = 0; c < g.cols; c++) {
        if (Math.abs(r - s.r) > 1 || Math.abs(c - s.c) > 1) return { r, c, fromR: s.r, fromC: s.c };
      }
    }
    return null;
  });
  await tapCell(p, far.r, far.c);
  const stayed = await p.evaluate(() => ({ r: window.BWQ.state().r, c: window.BWQ.state().c }));
  ok(stayed.r === far.fromR && stayed.c === far.fromC, 'non-adjacent tap ignored (bunny stays put)');

  // 7) an ILLEGAL adjacent tap (wall, or a letter that isn't the next needed one) is
  //    REJECTED with the soft shake ([DECISION-A]). Walk the oracle route until such a
  //    neighbour exists — decoys/walls (d=8: both present) make one practically certain.
  const wrongTap = await p.evaluate(() => {
    window.BWQ.playPreset(8);
    const lv = window.BWQ.level();
    const route = window.BWQ.solved().route;
    const find = () => {
      const s = window.BWQ.state();
      if (!lv.words[s.wordIndex]) return null;
      const needed = [...lv.words[s.wordIndex].word][s.matched];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const r = s.r + dr, c = s.c + dc;
          if (r < 0 || c < 0 || r >= lv.grid.rows || c >= lv.grid.cols) continue;
          const ch = [...lv.cells[r]][c];
          if (ch === '#') return { r, c, fromR: s.r, fromC: s.c, kind: 'wall' };
          if (ch !== '.' && ch !== needed) return { r, c, fromR: s.r, fromC: s.c, kind: 'letter ' + ch };
        }
      }
      return null;
    };
    let t = find();
    for (let i = 1; i < route.length && !t; i++) {
      const s = window.BWQ.state();
      window.BWQ.move(route[i].r - s.r, route[i].c - s.c);
      if (window.BWQ.state().won) break;
      t = find();
    }
    return t;
  });
  if (wrongTap) {
    await tapCell(p, wrongTap.r, wrongTap.c);
    const rej = await p.evaluate(([r, c]) => ({
      pos: { r: window.BWQ.state().r, c: window.BWQ.state().c },
      shaken: document.querySelectorAll('[data-board] > .cell')[r * window.BWQ.level().grid.cols + c]
        .classList.contains('shake')
    }), [wrongTap.r, wrongTap.c]);
    ok(rej.pos.r === wrongTap.fromR && rej.pos.c === wrongTap.fromC && rej.shaken,
      `illegal tap (${wrongTap.kind}) rejected with the soft shake`);
  } else {
    ok(false, 'no illegal adjacent target found along the d=8 route (unexpected)');
  }

  // 8) the biggest board (12x12 from d=16) PANS inside its viewport ([DECISION-F]):
  //    tiles never shrink below 32px, the page never overflows, the bunny stays in view.
  await p.evaluate(() => window.BWQ.playPreset(36));
  const big = await p.evaluate(() => {
    const vp = document.querySelector('.board-viewport');
    const cell = document.querySelector('[data-board] > .cell').getBoundingClientRect();
    return {
      rows: window.BWQ.level().grid.rows,
      cellW: cell.width,
      vpW: vp.clientWidth, boardW: vp.scrollWidth,
      innerW: window.innerWidth
    };
  });
  ok(big.rows === 12, `d=36 is the 12x12 board (got ${big.rows})`);
  ok(big.cellW >= 31.5, `tiles hold the 32px floor (${big.cellW.toFixed(1)}px)`);
  ok(big.vpW <= big.innerW, `board viewport fits the screen (${big.vpW} <= ${big.innerW})`);
  ok(big.boardW > big.vpW, `oversized board pans (${big.boardW} > ${big.vpW})`);
  m = await noOverflow(p);
  ok(m.scrollW <= m.innerW + 1, `page itself never overflows (scrollW ${m.scrollW})`);
  // walk the first 10 oracle steps through the runtime, then the bunny must be in view
  const follow = await p.evaluate(() => {
    const route = window.BWQ.solved().route;
    for (let i = 1; i < Math.min(route.length, 11); i++) {
      const s = window.BWQ.state();
      window.BWQ.move(route[i].r - s.r, route[i].c - s.c);
    }
    const vp = document.querySelector('.board-viewport').getBoundingClientRect();
    const bun = document.querySelector('[data-bunny]').getBoundingClientRect();
    return { vp: { l: vp.left, r: vp.right, t: vp.top, b: vp.bottom },
             bun: { l: bun.left, r: bun.right, t: bun.top, b: bun.bottom } };
  });
  ok(follow.bun.r > follow.vp.l - 1 && follow.bun.l < follow.vp.r + 1 &&
     follow.bun.b > follow.vp.t - 1 && follow.bun.t < follow.vp.b + 1,
    'auto-follow keeps the bunny inside the panning viewport');

  // 8b) SWIPE-TO-MOVE (T-032, spec/05 "Touch input — swipe to move"): a single drag that
  //      traces the oracle route walks Bunny cell-by-cell to a real win. We drive it with
  //      pointer events via Playwright's pointer (our handlers don't care about pointerType;
  //      they read the cell under the finger with elementFromPoint). campaign(1) is a small
  //      board that fits the viewport, so cell screen coords stay stable through the drag.
  await p.evaluate(() => window.BWQ.playCampaign(1));
  const sw = await p.evaluate(() => {
    const g = window.BWQ.level();
    const route = window.BWQ.solved().route;
    const cells = document.querySelectorAll('[data-board] > .cell');
    const centre = (r, c) => {
      const b = cells[r * g.grid.cols + c].getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    };
    return { centres: route.map(rc => centre(rc.r, rc.c)) };
  });
  await p.mouse.move(sw.centres[0].x, sw.centres[0].y);
  await p.mouse.down();
  for (let i = 1; i < sw.centres.length; i++) {
    await p.mouse.move(sw.centres[i].x, sw.centres[i].y, { steps: 3 });
  }
  await p.mouse.up();
  const swWon = await p.evaluate(() => ({
    won: window.BWQ.state().won,
    overlay: !document.querySelector('[data-overlay]').hidden
  }));
  ok(swWon.won && swWon.overlay, 'swipe-to-move: dragging Bunny along the route wins the level');

  // 8c) an INVALID drag is a no-op (forgiving, no penalty): drag onto an adjacent decoy
  //     whose letter is NOT the next needed one — at the start there is no history to
  //     backtrack, so such a step is always rejected and Bunny must not move.
  await p.evaluate(() => window.BWQ.playCampaign(1));
  const badDrag = await p.evaluate(() => {
    const g = window.BWQ.level();
    const s = window.BWQ.state();
    const cells = document.querySelectorAll('[data-board] > .cell');
    const rows = g.cells.map(r => [...r]);
    const need = window.BWQ.solved().wordPaths[0][0];
    const needCh = rows[need.r][need.c];
    const centre = (r, c) => {
      const b = cells[r * g.grid.cols + c].getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    };
    for (const [dr, dc] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) {
      const r = s.r + dr, c = s.c + dc;
      if (r < 0 || c < 0 || r >= g.grid.rows || c >= g.grid.cols) continue;
      const ch = rows[r][c];
      if (ch === '#' || ch === '.') continue;     // prefer a lettered decoy
      if (ch !== needCh) return { from: centre(s.r, s.c), to: centre(r, c), found: true };
    }
    return { found: false };
  });
  ok(badDrag.found, 'found an adjacent decoy cell for the invalid-drag check');
  if (badDrag.found) {
    await p.mouse.move(badDrag.from.x, badDrag.from.y);
    await p.mouse.down();
    await p.mouse.move(badDrag.to.x, badDrag.to.y, { steps: 3 });
    await p.mouse.up();
    const after = await p.evaluate(() => window.BWQ.state().moves);
    ok(after === 0, `invalid drag is ignored — Bunny stays put (moves ${after})`);
  }

  // 9) quiz letter buttons are >=44px touch targets and tappable
  await p.evaluate(() => window.BWQ.playCampaign(1));
  await p.locator('[data-menu]').tap();
  await p.locator('[data-mode-quiz]').tap();
  const quizBtn = await p.evaluate(() => {
    const r = document.querySelector('[data-quiz-letters] button').getBoundingClientRect();
    return { w: r.width, h: r.height, panelFits:
      document.querySelector('.quiz-panel').getBoundingClientRect().width <= window.innerWidth };
  });
  ok(quizBtn.w >= 44 && quizBtn.h >= 44,
    `quiz letter buttons are >=44px touch targets (${quizBtn.w.toFixed(0)}x${quizBtn.h.toFixed(0)})`);
  ok(quizBtn.panelFits, 'quiz panel fits the viewport width');
  await p.locator('[data-quiz-back]').tap();
  const closed = await p.evaluate(() => document.querySelector('[data-quiz]').hidden);
  ok(closed, 'tapping BACK closes the quiz');

  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  await ctx.close();
}

await b.close();
console.log(`\nMOBILE PROBLEMS: ${problems}`);
process.exit(problems > 0 ? 1 : 0);
