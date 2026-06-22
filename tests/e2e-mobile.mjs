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
    try { localStorage.setItem('bunnys-word-quest-rules-optout', '1'); } catch { /* storage may be unavailable */ }
  });
  await p.goto(URL);
  // T-052: a cold boot lands on the MENU/hub, which covers the board and owns taps. This suite
  // drives the board by tapping, so resume into campaign play up front — the real "Fortsæt"
  // gesture (closeHub + playCampaign at the remembered position); play*() never re-opens the hub.
  await p.evaluate(() => { window.BWQ.closeHub(); window.BWQ.playCampaign(window.BWQ.progress().campaignCurrent); });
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

  // 5b) RESTART (T-038): the top-bar Restart button replays the CURRENT level from the
  //     start cell mid-play — without leaving the play screen or touching progress.
  await p.evaluate(() => window.BWQ.playCampaign(1));
  const rsRoute = await p.evaluate(() => window.BWQ.solved().route);
  await tapCell(p, rsRoute[1].r, rsRoute[1].c); // one real tap step forward
  const beforeRestart = await p.evaluate(() => ({
    moves: window.BWQ.state().moves, won: window.BWQ.state().won
  }));
  ok(beforeRestart.moves > 0 && !beforeRestart.won, `made a move before restart (moves ${beforeRestart.moves})`);
  const rsBtn = await p.evaluate(() => {
    const r = document.querySelector('[data-restart]').getBoundingClientRect();
    return { w: r.width, h: r.height };
  });
  ok(rsBtn.h >= 44 && rsBtn.w >= 44,
    `restart is a >=44px touch target (${rsBtn.w.toFixed(0)}x${rsBtn.h.toFixed(0)})`);
  await p.locator('[data-restart]').tap();
  const afterRestart = await p.evaluate(() => {
    const s = window.BWQ.state(), lv = window.BWQ.level();
    return {
      moves: s.moves, won: s.won, atStart: s.r === lv.start.r && s.c === lv.start.c,
      overlay: !document.querySelector('[data-overlay]').hidden,
      playHidden: document.querySelector('[data-play-screen]').hidden, d: lv.d
    };
  });
  ok(afterRestart.moves === 0 && !afterRestart.won && afterRestart.atStart &&
     !afterRestart.overlay && !afterRestart.playHidden && afterRestart.d === 1,
    'restart resets to the start cell, still on the play screen (no overlay)');

  // 5c) T-038 (b): a winning TAP must not let its trailing compatibility `click` restart
  //     the level. On touch, a tap dispatches a synthetic `click` ~after pointerup; once
  //     the tap WINS, the overlay reveals Retry/Next under the finger, so that ghost click
  //     would silently restart/advance. We reproduce the exact platform sequence — a real
  //     pointerdown+pointerup tap that wins, then the trailing bare `click` on the now-shown
  //     Retry button — and assert the guard swallows that one click so the win stands.
  await p.evaluate(() => window.BWQ.playCampaign(1));
  const ghost = await p.evaluate(() => {
    const g = window.BWQ.level(), route = window.BWQ.solved().route;
    const cells = document.querySelectorAll('[data-board] > .cell');
    const board = document.querySelector('[data-board]');
    const centre = (r, c) => {
      const b = cells[r * g.grid.cols + c].getBoundingClientRect();
      return [b.left + b.width / 2, b.top + b.height / 2];
    };
    const ptr = (type, x, y) => board.dispatchEvent(
      new PointerEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true }));
    // walk all but the final step via the runtime; win on the last step with a real tap
    for (let i = 1; i < route.length - 1; i++) {
      const s = window.BWQ.state();
      window.BWQ.move(route[i].r - s.r, route[i].c - s.c);
    }
    const last = route[route.length - 1];
    const [x, y] = centre(last.r, last.c);
    ptr('pointerdown', x, y);
    ptr('pointerup', x, y);                 // the winning tap — arms the click guard
    const wonAfterTap = window.BWQ.state().won;
    // the browser's trailing compatibility click, modelled as a bare click (no pointerdown)
    // on the freshly-revealed Retry button
    document.querySelector('[data-retry]').dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }));
    const s = window.BWQ.state();
    return { wonAfterTap, won: s.won, moves: s.moves,
             overlay: !document.querySelector('[data-overlay]').hidden };
  });
  ok(ghost.wonAfterTap, 'the final tap won the level');
  ok(ghost.won && ghost.overlay && ghost.moves > 0,
    'the trailing ghost click is swallowed — the win stands (no silent restart)');

  // 5d) T-038 (a): TAP_SLOP dead-zone. A stationary tap (finger inside the slop radius)
  //     must NOT begin a drag, even if a sub-slop jitter reports crossing into an adjacent
  //     legal cell — otherwise a still finger over a reflowing board mis-steps. We press
  //     just inside the start cell near the first legal cell's border, jitter < TAP_SLOP
  //     across the border (which WOULD trace a step without the dead-zone), then release
  //     OFF the board (so the legitimate release-tap is a no-op): net zero moves.
  await p.evaluate(() => window.BWQ.playCampaign(1));
  const slop = await p.evaluate(() => {
    const g = window.BWQ.level(), s = window.BWQ.state();
    const route = window.BWQ.solved().route;
    const cells = document.querySelectorAll('[data-board] > .cell');
    const board = document.querySelector('[data-board]');
    const rectOf = (r, c) => cells[r * g.grid.cols + c].getBoundingClientRect();
    const Sr = rectOf(s.r, s.c), Fr = rectOf(route[1].r, route[1].c);
    const Sc = [Sr.left + Sr.width / 2, Sr.top + Sr.height / 2];
    const Fc = [Fr.left + Fr.width / 2, Fr.top + Fr.height / 2];
    // a point 3px inside `rect`, on the line toward (tx,ty)
    const inside = (rect, tx, ty) => {
      let x = Math.max(rect.left + 1, Math.min(rect.right - 1, tx));
      let y = Math.max(rect.top + 1, Math.min(rect.bottom - 1, ty));
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      const len = Math.hypot(cx - x, cy - y) || 1;
      return [x + (cx - x) / len * 3, y + (cy - y) / len * 3];
    };
    const P = inside(Sr, Fc[0], Fc[1]); // press, just inside the start cell
    const M = inside(Fr, Sc[0], Sc[1]); // jitter target, just inside the first letter cell
    const delta = Math.hypot(M[0] - P[0], M[1] - P[1]);
    const cellUnder = (x, y) => {
      const el = document.elementFromPoint(x, y);
      const c = el && el.closest ? el.closest('.cell') : null;
      return c ? c.dataset.r + ',' + c.dataset.c : null;
    };
    const movedToF = cellUnder(M[0], M[1]) === route[1].r + ',' + route[1].c;
    const ptr = (type, x, y) => board.dispatchEvent(
      new PointerEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true }));
    const before = window.BWQ.state().moves;
    ptr('pointerdown', P[0], P[1]);
    ptr('pointermove', M[0], M[1]);  // sub-slop jitter across the cell border
    ptr('pointerup', P[0], P[1]);    // release back on the start cell → a no-op tap (dr=dc=0),
                                     // so any move can only have come from a phantom trace
    return { delta, movedToF, before, after: window.BWQ.state().moves };
  });
  ok(slop.delta < 12, `tap-vs-jitter precondition: jitter ${slop.delta.toFixed(1)}px is within TAP_SLOP`);
  ok(slop.movedToF, 'the jitter point really sits over the adjacent legal cell (would step without the dead-zone)');
  ok(slop.after === slop.before,
    `the sub-slop jitter does not start a drag — stationary tap makes no phantom step (moves ${slop.before}->${slop.after})`);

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
  await p.locator('[data-mode-quiz]').tap(); // T-050: opens the band selector
  // T-050: the band tiles are large touch targets too; tap one to deal the round.
  const bandBtn = await p.evaluate(() => {
    const r = document.querySelector('[data-hangman-bands] button').getBoundingClientRect();
    return { w: r.width, h: r.height };
  });
  ok(bandBtn.w >= 44 && bandBtn.h >= 44,
    `hangman band tiles are >=44px touch targets (${bandBtn.w.toFixed(0)}x${bandBtn.h.toFixed(0)})`);
  await p.locator('[data-hangman-band="easy"]').tap();
  const quizBtn = await p.evaluate(() => {
    const r = document.querySelector('[data-quiz-letters] button').getBoundingClientRect();
    return { w: r.width, h: r.height, panelFits:
      document.querySelector('.quiz-panel').getBoundingClientRect().width <= window.innerWidth };
  });
  ok(quizBtn.w >= 44 && quizBtn.h >= 44,
    `quiz letter buttons are >=44px touch targets (${quizBtn.w.toFixed(0)}x${quizBtn.h.toFixed(0)})`);
  ok(quizBtn.panelFits, 'quiz panel fits the viewport width');
  await p.locator('[data-quiz-back]').tap();
  // T-051 (row-13 #13): BACK out of the standalone quiz returns to the mode hub, not the
  // play level underneath.
  const back = await p.evaluate(() => ({
    quizClosed: document.querySelector('[data-quiz]').hidden,
    hubShown: !document.querySelector('[data-hub]').hidden
  }));
  ok(back.quizClosed && back.hubShown, 'tapping BACK closes the quiz and returns to the hub');

  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  await ctx.close();
}

// T-047 (row-13 #8): in Random mode the player routinely lands on the biggest boards
// (d up to 40), and the concept-picture row must stay fully visible. The play screen is a
// flex COLUMN bounded to the dynamic viewport height: the header (with .hud-target's picto)
// is pinned and only the board scrolls, so the page never grows taller than the screen and
// shoves the picture out of view. Pre-fix the board-viewport's magic max-height reservation
// let big boards overflow the page vertically (the bug the play-test screenshot caught).
// Covered across BOTH phone viewports AND a desktop viewport (the task's acceptance surface).
console.log('\n=== T-047 Random-mode concept picture stays within its container ===');
for (const vp of [
  { name: 'iPhone 14 (390x844)', viewport: { width: 390, height: 844 }, mobile: true },
  { name: 'iPhone SE (320x568)', viewport: { width: 320, height: 568 }, mobile: true },
  { name: 'desktop (1280x800)', viewport: { width: 1280, height: 800 }, mobile: false }
]) {
  const ctx = await b.newContext({
    viewport: vp.viewport, deviceScaleFactor: vp.mobile ? 3 : 1, isMobile: vp.mobile, hasTouch: vp.mobile
  });
  const p = await ctx.newPage();
  await p.addInitScript(() => { window.BWQ_SKIP_SPLASH = true; window.BWQ_SKIP_INTRO = true; });
  await p.addInitScript(() => {
    try { localStorage.setItem('bunnys-word-quest-rules-optout', '1'); } catch { /* storage may be unavailable */ }
  });
  await p.goto(URL);
  // T-052: leave the boot hub for the play screen (the picture row lives in the play screen,
  // hidden while the hub is up) before measuring layout.
  await p.evaluate(() => window.BWQ.closeHub());
  // pick the hardest Random band (T-048) so the draw lands on the biggest boards (d up to
  // 18 → the 12×12 cap), the surface where the T-047 picture-row overflow showed.
  await p.evaluate(() => window.BWQ.playRandom('hard'));
  const r = await p.evaluate(() => {
    const pic = document.querySelector('[data-picto]').getBoundingClientRect();
    const vpEl = document.querySelector('.board-viewport');
    return {
      d: window.BWQ.level().d, rows: window.BWQ.level().grid.rows,
      top: pic.top, bottom: pic.bottom, left: pic.left, right: pic.right,
      innerW: window.innerWidth, innerH: window.innerHeight,
      scrollH: document.documentElement.scrollHeight,
      pansInternally: vpEl.scrollHeight > vpEl.clientHeight + 1
    };
  });
  ok(r.top >= -1 && r.bottom <= r.innerH + 1 && r.left >= -1 && r.right <= r.innerW + 1,
    `${vp.name}: random d=${r.d} (${r.rows}x${r.rows}) — concept picture fully within the viewport`);
  ok(r.scrollH <= r.innerH + 1,
    `${vp.name}: page never overflows vertically — header pinned, board scrolls internally${r.pansInternally ? ' (board pans)' : ''}`);
  await ctx.close();
}

await b.close();
console.log(`\nMOBILE PROBLEMS: ${problems}`);
process.exit(problems > 0 ? 1 : 0);
