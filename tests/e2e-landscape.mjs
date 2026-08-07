/* e2e-landscape (T-058): the BUILT index.html on WIDE / LANDSCAPE viewports, plus the
   edge-to-edge (viewport-fit=cover + safe-area-inset) wiring.
     Why: the Android TWA wrapper is `orientation: any` and is moving to edge-to-edge
     display, and Android 16+ ignores size/orientation constraints on large screens — so the
     game WILL be shown wide, short, and painting under the system bars / display cutout.
     Scope is HARDEN ONLY (no real landscape layouts): every surface must stay scrollable,
     centred, unclipped and error-free.
   Surfaces driven: menu/hub, a campaign level (plus the 12x12 worst case), the hangman quiz
   (hard band = the most letter tiles), the in-level help flow, and the level picker.
   Screenshots for manual QA land in debug-assets/landscape/ (gitignored). */
import fs from 'node:fs';
import path from 'node:path';
import { ensureModernNode } from './lib/e2e-node.mjs';
ensureModernNode(); // re-execs on a Node >= 18 when the PATH node is older
const { chromium } = await import('playwright-core');
const { URL, REPO, pendingSpriteBasenames, isExpectedPendingSpriteError } = await import('./helpers.mjs');
const PENDING_SPRITES = pendingSpriteBasenames(); // T-030: art not generated yet → expected 404s

let problems = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { problems++; console.log('  ✗ FAIL: ' + m); } };

const SHOTS = path.join(REPO, 'debug-assets', 'landscape');
fs.mkdirSync(SHOTS, { recursive: true });

// The two viewports the T-058 acceptance names, plus one genuinely hostile landscape phone.
// The acceptance pair alone cannot fail — every panel already fitted 600px of height before
// the fix; 740x360 is the size that actually reproduced the clipped, unscrollable quiz panel
// (measured 434px of panel against 360px of screen), so it is what makes this suite a guard.
const VIEWPORTS = [
  { name: '900x600 (acceptance)', width: 900, height: 600 },
  { name: '1280x800 (acceptance)', width: 1280, height: 800 },
  { name: '740x360 (landscape phone — the clipping repro)', width: 740, height: 360 }
];

const b = await chromium.launch({ headless: true });

/* ---------- in-page measurement helpers (serialised into every evaluate) ---------- */

// Visible = rendered with a real box. Transient, pointer-events:none floating pills are
// excluded by their own `hidden` attribute in these runs (BWQ_SKIP_INTRO).
const PAGE_HELPERS = `
  const vis = (el) => el.getClientRects().length > 0 &&
    getComputedStyle(el).visibility !== 'hidden';
  const rect = (el) => { const r = el.getBoundingClientRect();
    return { t: r.top, b: r.bottom, l: r.left, r: r.right, w: r.width, h: r.height }; };
  const overlaps = (a, z) => a.l < z.r - 0.5 && z.l < a.r - 0.5 && a.t < z.b - 0.5 && z.t < a.b - 0.5;
`;

// Every visible control on screen must be BROUGHT INTO VIEW and then sit fully inside the
// viewport. This is the load-bearing "not clipped / not unreachable" assertion: an element
// stranded outside a non-scrollable container (the pre-fix quiz panel, whose top sat at -37px
// with `.overlay` centring it and no overflow:auto) cannot be scrolled to, so it still
// measures outside the viewport afterwards and the check fails.
const reachability = (rootSel) => `
  ${PAGE_HELPERS}
  const root = document.querySelector(${JSON.stringify(rootSel)});
  const out = [];
  if (!root) return { missingRoot: true, out };
  for (const el of root.querySelectorAll('button, input, [data-picto], [data-quiz-picto], [data-strip], [data-quiz-strip]')) {
    if (!vis(el)) continue;
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const r = rect(el);
    out.push({
      id: (el.tagName + '.' + (el.className || '') + (el.textContent || '').trim().slice(0, 12)).slice(0, 48),
      inside: r.t >= -1 && r.l >= -1 && r.b <= window.innerHeight + 1 && r.r <= window.innerWidth + 1,
      r
    });
  }
  return { missingRoot: false, out };
`;

// Structural siblings inside a container must never sit on top of each other. Curated to the
// laid-out rows (the floating hint pills are deliberately drawn OVER the board and are not
// part of this set).
const siblingOverlap = (containerSel) => `
  ${PAGE_HELPERS}
  const c = document.querySelector(${JSON.stringify(containerSel)});
  if (!c) return { missing: true, pairs: [] };
  const kids = [...c.children].filter(vis).map((el) => ({ id: el.tagName + '.' + (el.className || '(none)'), r: rect(el) }));
  const pairs = [];
  for (let i = 0; i < kids.length; i++) {
    for (let j = i + 1; j < kids.length; j++) {
      if (overlaps(kids[i].r, kids[j].r)) pairs.push(kids[i].id + ' ∩ ' + kids[j].id);
    }
  }
  return { missing: false, pairs };
`;

const pageMetrics = () => ({
  innerW: window.innerWidth, innerH: window.innerHeight,
  scrollW: document.documentElement.scrollWidth,
  scrollH: document.documentElement.scrollHeight
});

/* ---------- the sweep ---------- */

for (const vp of VIEWPORTS) {
  const ctx = await b.newContext({ viewport: { width: vp.width, height: vp.height } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => {
    if (m.type() === 'error' && !isExpectedPendingSpriteError(m, PENDING_SPRITES)) errs.push('console.error: ' + m.text());
  });
  await p.addInitScript(() => { window.BWQ_SKIP_SPLASH = true; window.BWQ_SKIP_INTRO = true; });
  await p.addInitScript(() => {
    try { localStorage.setItem('bunnys-word-quest-rules-optout', '1'); } catch { /* storage may be unavailable */ }
  });
  await p.goto(URL);

  console.log(`\n=== ${vp.name} ===`);
  const tag = `${vp.width}x${vp.height}`;

  // One surface = enter it, then run the same four structural checks + a QA screenshot.
  const surface = async (label, enter, opts) => {
    await enter();
    const m = await p.evaluate(pageMetrics);
    ok(m.scrollW <= m.innerW + 1 && m.scrollH <= m.innerH + 1,
      `${label}: page never overflows (scroll ${Math.round(m.scrollW)}x${Math.round(m.scrollH)} within ${m.innerW}x${m.innerH})`);

    const reach = await p.evaluate(new Function(reachability(opts.root)));
    ok(!reach.missingRoot, `${label}: root ${opts.root} is present`);
    const stranded = reach.out.filter((e) => !e.inside);
    ok(reach.out.length > 0 && stranded.length === 0,
      `${label}: all ${reach.out.length} visible control(s) reachable + unclipped` +
      (stranded.length ? ` — stranded: ${stranded.map((s) => `${s.id} @top ${Math.round(s.r.t)},bottom ${Math.round(s.r.b)}`).join(' | ')}` : ''));

    const ov = await p.evaluate(new Function(siblingOverlap(opts.overlapIn)));
    ok(!ov.missing && ov.pairs.length === 0,
      `${label}: no overlapping UI inside ${opts.overlapIn}` + (ov.pairs.length ? ` — ${ov.pairs.join(', ')}` : ''));

    // Centred: the surface's main box sits centred on the wide screen (harden-only — we do
    // not re-lay-out for landscape, but nothing may drift to an edge).
    const centred = await p.evaluate(new Function(`
      ${PAGE_HELPERS}
      const el = document.querySelector(${JSON.stringify(opts.centre)});
      if (!el || !vis(el)) return null;
      const r = rect(el);
      return { off: Math.abs((r.l + r.r) / 2 - window.innerWidth / 2), w: r.w };
    `));
    ok(centred && centred.off <= 2,
      `${label}: ${opts.centre} stays horizontally centred (off by ${centred ? centred.off.toFixed(1) : 'n/a'}px)`);

    await p.screenshot({ path: path.join(SHOTS, `${tag}-${label.replace(/[^a-z0-9]+/gi, '-')}.png`) });
  };

  // 1) menu / hub — the T-052 boot landing screen
  await surface('hub', async () => { await p.evaluate(() => window.BWQ.openHub()); },
    { root: '[data-hub]', overlapIn: '.hub-panel', centre: '.hub-panel' });

  // 2) level picker — the 1..36 preset grid inside the hub (the tallest hub content)
  await surface('level-picker', async () => {
    await p.evaluate(() => window.BWQ.openHub());
    await p.locator('[data-mode-preset]').click();
  }, { root: '[data-hub]', overlapIn: '.hub-panel', centre: '.hub-panel' });

  // 3) a campaign level
  await surface('campaign-level', async () => {
    await p.evaluate(() => { window.BWQ.closeHub(); window.BWQ.playCampaign(1); });
  }, { root: '[data-play-screen]', overlapIn: '.play-screen', centre: '.board-viewport' });

  // 4) the biggest board (12x12, d=36) — worst case for the flex-column height budget
  await surface('big-board', async () => {
    await p.evaluate(() => window.BWQ.playPreset(36));
  }, { root: '[data-play-screen]', overlapIn: '.play-screen', centre: '.board-viewport' });

  // 5) the hangman quiz at the HARD band — quizDistractors(d) makes this the tallest panel
  //    in the game, and the one that clipped unreachably before T-058.
  await surface('hangman-quiz', async () => {
    await p.evaluate(() => window.BWQ.playHangman('hard'));
  }, { root: '[data-quiz]', overlapIn: '.quiz-panel', centre: '.quiz-panel' });

  // 6) the in-level help flow (the lightbulb hangman gate over a live board)
  await surface('help-flow', async () => {
    await p.evaluate(() => {
      window.BWQ.closeQuiz(); window.BWQ.closeHub(); window.BWQ.playCampaign(4); window.BWQ.startHelp();
    });
  }, { root: '[data-quiz]', overlapIn: '.quiz-panel', centre: '.quiz-panel' });

  // 7) the rules explainer (the other tall overlay)
  await surface('rules', async () => {
    await p.evaluate(() => { window.BWQ.closeQuiz(); window.BWQ.openRules(); });
  }, { root: '[data-rules-overlay]', overlapIn: '.rules-panel', centre: '.rules-panel' });

  ok(errs.length === 0, `no page errors across all surfaces` + (errs.length ? ': ' + errs.join('; ') : ''));
  await ctx.close();
}

/* ---------- edge-to-edge wiring (viewport-fit=cover + safe-area insets) ---------- */

// Headless Chromium always reports env(safe-area-inset-*) as 0, so the INSETS themselves
// cannot be simulated. What can be tested — and is what actually regresses — is whether the
// chrome is PLUMBED to them: :root names each inset as a --sa-* custom property, so
// overriding those drives exactly the code path a real cutout / system bar would.
console.log('\n=== edge-to-edge: viewport-fit=cover + safe-area plumbing ===');
{
  const ctx = await b.newContext({ viewport: { width: 900, height: 600 } });
  const p = await ctx.newPage();
  await p.addInitScript(() => { window.BWQ_SKIP_SPLASH = true; window.BWQ_SKIP_INTRO = true; });
  await p.addInitScript(() => {
    try { localStorage.setItem('bunnys-word-quest-rules-optout', '1'); } catch { /* storage may be unavailable */ }
  });
  await p.goto(URL);

  const meta = await p.evaluate(() => (document.querySelector('meta[name="viewport"]') || {}).content || '');
  ok(/viewport-fit\s*=\s*cover/.test(meta), `viewport meta opts into edge-to-edge ("${meta}")`);

  // Measure the safe-area-sensitive chrome with zero insets, then with a 40px inset on every
  // edge. Each element must move/shrink by the inset — a hard-coded offset would not budge.
  const INSET = 40;
  const probe = () => {
    const g = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return { t: r.top, b: r.bottom, l: r.left, r: r.right,
               padT: parseFloat(cs.paddingTop), padB: parseFloat(cs.paddingBottom),
               padL: parseFloat(cs.paddingLeft), padR: parseFloat(cs.paddingRight) };
    };
    return {
      main: g('main'), overlay: g('.overlay:not([hidden])'), hub: g('.hub-screen'),
      levelIntro: g('.level-intro'), deadend: g('.deadend-msg'),
      swipeTip: g('.swipe-tip'), backtrack: g('.backtrack-hint'),
      splash: g('.splash')
    };
  };
  // Un-hide the transient pills + the splash so their fixed offsets are measurable.
  const showChrome = () => {
    for (const sel of ['.level-intro', '.deadend-msg', '.swipe-tip', '.backtrack-hint', '.splash']) {
      const el = document.querySelector(sel);
      if (el) { el.hidden = false; el.textContent = el.textContent || 'x'; }
    }
    document.querySelector('.hub-screen').hidden = false;
  };
  // closeHub first: openRules refuses to stack on the hub, and T-052 makes the hub the boot
  // landing screen — without this the rules overlay silently stays hidden and the modal
  // .overlay padding below would have nothing to measure.
  await p.evaluate(() => { window.BWQ.closeHub(); window.BWQ.playCampaign(1); window.BWQ.openRules(); });
  ok(await p.evaluate(() => !document.querySelector('[data-rules-overlay]').hidden),
    'a modal .overlay is open to measure');
  await p.evaluate(showChrome);
  const before = await p.evaluate(probe);
  await p.evaluate((n) => {
    const s = document.documentElement.style;
    for (const k of ['--sa-t', '--sa-r', '--sa-b', '--sa-l']) s.setProperty(k, n + 'px');
  }, INSET);
  const after = await p.evaluate(probe);

  const near = (a, z, what) => ok(Math.abs(a - z) <= 1, `${what} (expected ≈${z.toFixed(0)}, got ${a.toFixed(0)})`);

  near(after.main.padT, before.main.padT + INSET, 'main pads past the top inset');
  near(after.main.padB, before.main.padB + INSET, 'main pads past the bottom inset');
  near(after.main.padL, before.main.padL + INSET, 'main pads past the left inset');
  near(after.main.padR, before.main.padR + INSET, 'main pads past the right inset');

  near(after.overlay.padT, before.overlay.padT + INSET, 'modal .overlay pads past the top inset');
  near(after.overlay.padB, before.overlay.padB + INSET, 'modal .overlay pads past the bottom inset');
  near(after.hub.padT, before.hub.padT + INSET, '.hub-screen pads past the top inset');
  near(after.hub.padL, before.hub.padL + INSET, '.hub-screen pads past the left inset');
  near(after.splash.padT, before.splash.padT + INSET, '.splash pads its logo past the top inset');

  // The four floating pills are fixed to an edge — they must move INWARD by the inset.
  near(after.levelIntro.t, before.levelIntro.t + INSET, '.level-intro clears the status bar');
  near(after.deadend.t, before.deadend.t + INSET, '.deadend-msg clears the status bar');
  near(after.swipeTip.b, before.swipeTip.b - INSET, '.swipe-tip clears the navigation bar');
  near(after.backtrack.b, before.backtrack.b - INSET, '.backtrack-hint clears the navigation bar');

  // The board's height budget must shrink by the vertical insets, so the play column never
  // counts space the system bars occupy.
  const play = await p.evaluate(() => {
    const el = document.querySelector('.play-screen');
    return parseFloat(getComputedStyle(el).maxHeight);
  });
  ok(Math.abs(play - (600 - 36 - 2 * INSET)) <= 1,
    `.play-screen height budget drops the vertical insets (expected ≈${600 - 36 - 2 * INSET}, got ${play.toFixed(0)})`);

  await ctx.close();
}

await b.close();
console.log(`\nLANDSCAPE PROBLEMS: ${problems}`);
process.exit(problems > 0 ? 1 : 0);
