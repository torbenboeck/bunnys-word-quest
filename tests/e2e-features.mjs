/* e2e-features (T-011, verification row 9): hangman picture quiz (standalone + campaign
   interstitial), the Help series and the rules explainer (T-016), plus the surrounding
   shell — boot/branding, language switch, mode persistence across a reload, and
   corrupt-storage fail-soft. Drives the BUILT/obfuscated index.html (rebuild first:
   `npm run build`). */
import { ensureModernNode } from './lib/e2e-node.mjs';
ensureModernNode(); // re-execs on a Node >= 18 when the PATH node is older
const { chromium } = await import('playwright-core');
const { URL, pendingSpriteBasenames, isExpectedPendingSpriteError, extractEngine } = await import('./helpers.mjs');
const PENDING_SPRITES = pendingSpriteBasenames(); // T-030: art not generated yet → expected 404s

// T-045: engine (node-side) to pre-compute a campaign level with a forward-reachable,
// escapable dead-end + the deltas to drive the bunny into it. The page replays the same
// moves and we assert the dead-end banner + escape arrows render in the BUILT artifact.
const { genLevel, WordGrid, initialState, applyStep, solvableFrom, escapeRoute, detSeed, DIRS8 } = extractEngine();
function findEscapableDeadEndCampaign() {
  const keyOf = (s) => s.r + ',' + s.c + '|' + s.wordIndex + '|' + s.matched + '|' + s.visited.slice().sort().join(';');
  for (let d = 2; d <= 24; d++) {
    const grid = new WordGrid(genLevel(d, detSeed(d), 'da-DK')); // e2e boots da-DK
    const start = initialState(grid);
    const seen = new Set();
    const stack = [[start]];
    let budget = 40000;
    while (stack.length && budget-- > 0) {
      const hist = stack.pop();
      const st = hist[hist.length - 1];
      if (st.won) continue;
      const k = keyOf(st);
      if (seen.has(k)) continue;
      seen.add(k);
      if (hist.length >= 2 && !solvableFrom(grid, st)) {
        const esc = escapeRoute(grid, hist);
        if (esc && esc.cells.length) {
          return { d, moves: hist.slice(1).map((s, i) => [s.r - hist[i].r, s.c - hist[i].c]),
            cells: esc.cells, backCount: esc.backCount };
        }
        continue;
      }
      for (const dir of DIRS8) {
        const res = applyStep(grid, st, dir[0], dir[1]);
        if (!res || res.state.won) continue;
        stack.push(hist.concat([res.state]));
      }
    }
  }
  return null;
}

let problems = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { problems++; console.log('  ✗ FAIL: ' + m); } };

const b = await chromium.launch({ headless: true });

async function fresh(initScript, { splash = false, firstRun = false, intro = false,
                                   enterPlay = !splash && !firstRun } = {}) {
  const ctx = await b.newContext();
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => {
    if (m.type() === 'error' && !isExpectedPendingSpriteError(m, PENDING_SPRITES)) errs.push('console.error: ' + m.text());
  });
  // T-015: the Bluestar launch splash overlays everything on a cold load — skip it
  // by default so feature tests start on the board; section [8] opts in to cover it.
  if (!splash) await p.addInitScript(() => { window.BWQ_SKIP_SPLASH = true; });
  // T-024: the level-start intro + first-encounter tutorial cards own the keyboard / cover
  // the board — skip by default so feature tests start clean; section [11] opts in.
  if (!intro) await p.addInitScript(() => { window.BWQ_SKIP_INTRO = true; });
  // T-020: the rules explainer auto-shows on EVERY boot (it owns the keyboard while
  // open) — pre-opt-out so feature tests start on the board; section [9] opts in to
  // cover the real cold-boot path.
  if (!firstRun) {
    await p.addInitScript(() => {
      try { localStorage.setItem('bunnys-word-quest-rules-optout', '1'); } catch { /* storage may be unavailable */ }
    });
  }
  if (initScript) await p.addInitScript(initScript);
  // splash run: return at domcontentloaded (ms after the boot script parses), so the
  // first evaluate can never lose the race against the splash's 2.8s dismissal timer
  await p.goto(URL, splash ? { waitUntil: 'domcontentloaded' } : undefined);
  // T-052: a cold boot now lands on the MENU/hub, NOT a resumed level. Most feature sections
  // want a playable board, so by default resume into campaign play right after boot — the real
  // "Fortsæt" gesture (closeHub + playCampaign at the remembered position). The splash / firstRun
  // opt-ins keep the raw cold-boot landing; section [1] asserts the landing with { enterPlay: false }.
  if (enterPlay) {
    await p.evaluate(() => { window.BWQ.closeHub(); window.BWQ.playCampaign(window.BWQ.progress().campaignCurrent); });
  }
  return { ctx, p, errs };
}

// Replay the in-page oracle route through the runtime move() until the level is won.
const winLevel = (p) => p.evaluate(() => {
  const route = window.BWQ.solved().route;
  for (let i = 1; i < route.length; i++) {
    const s = window.BWQ.state();
    window.BWQ.move(route[i].r - s.r, route[i].c - s.c);
  }
  return { won: window.BWQ.state().won };
});

// Solve the open quiz by clicking the needed letter buttons (re-queried per tap —
// renderQuiz rebuilds them). Returns the post-solve overlay state.
const solveQuiz = (p) => p.evaluate(() => {
  const q = window.BWQ.quiz();
  const letters = [...q.data.word];
  for (const pos of q.data.masked) {
    const needed = letters[pos];
    const btn = [...document.querySelectorAll('[data-quiz-letters] button')]
      .find((el) => !el.disabled && el.textContent === needed);
    if (!btn) return { stuck: needed };
    btn.click();
  }
  const wordEl = document.querySelector('[data-quiz-word]');
  return {
    solvedText: document.querySelector('[data-quiz-text]').textContent,
    nextShown: !document.querySelector('[data-quiz-next]').hidden,
    nextLabel: document.querySelector('[data-quiz-next]').textContent,
    // T-019 reveal beat: the complete word line + every tile lit/uncovered
    wordLine: wordEl.hidden ? null : wordEl.textContent,
    allRevealed: [...document.querySelectorAll('[data-quiz-strip] .slot')]
      .every((s) => s.classList.contains('reveal') && s.textContent.length > 0)
  };
});

/* ---- 1. first boot (T-052): lands on the MENU/hub, NOT a play board; Fortsæt resumes ---- */
{
  console.log('[1] first boot lands on the hub (T-052)');
  // enterPlay:false exercises the RAW cold boot — no harness "tap Fortsæt" afterwards.
  const { ctx, p, errs } = await fresh(null, { enterPlay: false });
  const st = await p.evaluate(() => ({
    title: document.title,
    h1: document.querySelector('[data-app-name]').textContent,
    lang: document.documentElement.lang,
    hubShown: !document.querySelector('[data-hub]').hidden,
    playHidden: document.querySelector('[data-play-screen]').hidden,
    tilesShown: !document.querySelector('[data-hub-main]').hidden,
    level: window.BWQ.level(),
    campaignTile: document.querySelector('[data-mode-campaign] .card-title').textContent
  }));
  ok(st.title === 'Bunnys Sprogeventyr' && st.h1 === 'Bunnys Sprogeventyr',
    `da-DK store name in title + header (got "${st.title}")`);
  ok(st.lang === 'da', 'html lang follows the locale');
  ok(st.hubShown && st.playHidden && st.tilesShown,
    'cold boot ends on the hub (mode tiles up), not a play board (T-052)');
  ok(st.level === null, 'no level is presented at boot');
  ok(st.campaignTile === 'KAMPAGNE · BANE 1', `the Campaign "Fortsæt" tile shows the remembered position (got "${st.campaignTile}")`);
  // Fortsæt: tapping the Campaign tile resumes the persisted position (campaign level 1 here).
  await p.click('[data-mode-campaign]');
  const resumed = await p.evaluate(() => ({
    hubHidden: document.querySelector('[data-hub]').hidden,
    badge: document.querySelector('[data-level]').textContent,
    mode: window.BWQ.progress().mode,
    words: window.BWQ.level().words.length
  }));
  ok(resumed.hubHidden && resumed.mode === 'campaign' && resumed.badge === 'BANE 1',
    `Fortsæt resumes campaign level 1 (badge "${resumed.badge}")`);
  ok(resumed.words >= 1, 'a level is on screen after Fortsæt');
  ok(errs.length === 0, 'no page errors');
  await ctx.close();
}

/* ---- 1b. T-012 art wiring: the REAL sprites decode in the built page (the fake-dom
        unit tests can only pin the markup — only a browser proves the files load) ---- */
{
  console.log('[1b] T-012 art wiring (concept sprite + bunny spritesheet)');
  const { ctx, p, errs } = await fresh();
  const art = await p.evaluate(() => {
    const img = document.querySelector('[data-picto] img');
    const word = window.BWQ.level().words[0];
    return {
      src: img && img.getAttribute('src'), concept: word.concept, word: word.word,
      aria: document.querySelector('[data-picto]').getAttribute('aria-label')
    };
  });
  ok(art.src === `assets/concepts/${art.concept}.png`,
    `HUD picture is the catalog sprite (got "${art.src}")`);
  ok(art.aria === art.word, 'the word rides only as the aria-label');
  const pictoDecoded = await p
    .waitForFunction(() => {
      const img = document.querySelector('[data-picto] img');
      return img && img.naturalWidth > 0;
    }, null, { timeout: 5000 }).then(() => true).catch(() => false);
  ok(pictoDecoded, 'concept sprite decoded (naturalWidth > 0 — the file really loads)');
  // T-018: a light backdrop must sit behind the sprite (dark art on the dark theme)
  const backdrop = await p.evaluate(() =>
    getComputedStyle(document.querySelector('[data-picto] img')).backgroundImage);
  ok(backdrop !== 'none', `HUD picto img carries the T-018 light backdrop (got "${backdrop.slice(0, 60)}")`);
  // bunny: a 128px frame buffer means the spritesheet drew; 16px is the pixel-map fallback
  const sheetLive = await p
    .waitForFunction(() => document.querySelector('[data-bunny-canvas]').width === 128,
      null, { timeout: 5000 }).then(() => true).catch(() => false);
  ok(sheetLive, 'bunny renders from assets/bunny-spritesheet.png (sheet frame buffer live)');
  ok(errs.length === 0, `no page errors${errs.length ? ' — ' + errs.join(' | ') : ''}`);
  await ctx.close();
}

/* ---- 2 + 3 + 4: quiz, help and language in one session ---- */
{
  const { ctx, p, errs } = await fresh();

  console.log('[2] hangman quiz — standalone (hub tile)');
  await p.evaluate(() => window.BWQ.openHub());
  // T-050: the menu tile reads "Hangman" (renamed Quiz → Hangman) and opens a Let/Mellem/
  // Svær band selector with three tiles; tapping a band deals a fresh, randomised, in-band round.
  const tile = await p.evaluate(() =>
    document.querySelector('[data-mode-quiz] .card-title').textContent);
  ok(tile === 'Hangman', `the menu tile reads "Hangman" (got "${tile}")`);
  await p.click('[data-mode-quiz]');
  const bandSel = await p.evaluate(() => ({
    shown: !document.querySelector('[data-hub-hangman]').hidden,
    tiles: [...document.querySelectorAll('[data-hangman-bands] button')]
      .map((b) => b.getAttribute('data-hangman-band'))
  }));
  ok(bandSel.shown && bandSel.tiles.join(',') === 'easy,medium,hard',
    `Hangman tile opens a three-band selector (${bandSel.tiles.join('/')})`);
  await p.click('[data-hangman-band="easy"]');
  let q = await p.evaluate(() => {
    const data = window.BWQ.quiz().data;
    return {
      shown: !document.querySelector('[data-quiz]').hidden,
      word: data.word, masked: data.masked.length, choices: data.choices.length,
      ariaWord: document.querySelector('[data-quiz-picto]').getAttribute('aria-label'),
      pictoText: document.querySelector('[data-quiz-picto]').textContent,
      givenShown: [...document.querySelectorAll('[data-quiz-strip] .slot.given')]
        .every((s) => s.textContent.length > 0)
    };
  });
  ok(q.shown && q.masked >= 1, `quiz overlay open with ${q.masked} masked letter(s) of "${q.word}"`);
  ok(q.ariaWord === q.word && q.pictoText !== q.word,
    'picture carries the word as aria-label, never as visible text');
  ok(q.givenShown, 'given (unmasked) slots show their letters');
  // T-030: the standalone quiz draws a RANDOM concept (drawSeed). Some concepts' sprites
  // are still pending on the Codex art track — and (the play-test reality) a pending-flagged
  // concept may ALREADY have its file on disk if the art track deposited it before the
  // manifest pending flag was cleared. So branch on whether the sprite ACTUALLY decoded
  // rather than on the manifest flag: when the art is present assert the T-018 backdrop,
  // otherwise the T-012 onerror pictogram fallback is correct and the backdrop is N/A.
  // (Keying off the live load state, not the flag, makes this robust to that mismatch.)
  const quizConcept = await p.evaluate(() => window.BWQ.quiz().data.concept);
  const loaded = await p.waitForFunction(() => {
    const img = document.querySelector('[data-quiz-picto] img');
    return !!img && img.complete && img.naturalWidth > 0;
  }, null, { timeout: 4000 }).then(() => true).catch(() => false);
  if (loaded) {
    const backed = await p.evaluate(() =>
      getComputedStyle(document.querySelector('[data-quiz-picto] img')).backgroundImage !== 'none');
    ok(backed, `quiz picto img carries the T-018 light backdrop (${quizConcept})`);
  } else {
    const fellBack = await p.waitForFunction(
      () => !document.querySelector('[data-quiz-picto] img'), null, { timeout: 4000 }
    ).then(() => true).catch(() => false);
    ok(fellBack, `pending-sprite quiz picto (${quizConcept}) fell back to the pictogram — backdrop N/A`);
  }

  // a distractor tap shakes and never fills a slot (forgiving, [DECISION-G])
  const wrong = await p.evaluate(() => {
    const data = window.BWQ.quiz().data;
    const letters = [...data.word];
    const neededNow = data.masked.map((pos) => letters[pos]);
    const btns = [...document.querySelectorAll('[data-quiz-letters] button')];
    const bad = btns.find((el) => !el.disabled && !neededNow.includes(el.textContent));
    if (!bad) return { skipped: true };
    bad.click();
    return { shaken: bad.classList.contains('shake'), stillEnabled: !bad.disabled,
             filled: document.querySelectorAll('[data-quiz-strip] .slot.filled').length };
  });
  ok(wrong.skipped || (wrong.shaken && wrong.stillEnabled && wrong.filled === 0),
    'wrong letter tap shakes gently and fills nothing' + (wrong.skipped ? ' (no distractor — skipped)' : ''));

  const solved = await solveQuiz(p);
  ok(solved.solvedText === 'Flot klaret' && solved.nextShown,
    'solving all masked letters shows the praise + NEXT');
  // T-019 reveal beat
  ok(solved.allRevealed, 'on solve every tile is uncovered with the reveal style');
  const solvedWord = await p.evaluate(() => window.BWQ.quiz().data.word);
  ok(solved.wordLine === 'Ordet er ' + solvedWord,
    `the complete word is spelled out before NEXT (got "${solved.wordLine}")`);
  await p.click('[data-quiz-next]');
  const chained = await p.evaluate(() => ({
    shown: !document.querySelector('[data-quiz]').hidden,
    filled: document.querySelectorAll('[data-quiz-strip] .slot.filled').length
  }));
  ok(chained.shown && chained.filled === 0, 'standalone NEXT chains a fresh quiz');
  const before = await p.evaluate(() => ({ moves: window.BWQ.state().moves, d: window.BWQ.progress().campaignCurrent }));
  await p.click('[data-quiz-back]');
  // T-051 (row-13 #13): BACK out of the STANDALONE quiz returns to the mode HUB, not the
  // play level underneath (the standalone quiz was reached FROM the menu). Progress is still
  // untouched (no campaign advance), but the hub — not a play level — is now on screen.
  const after = await p.evaluate(() => ({
    quizShown: !document.querySelector('[data-quiz]').hidden,
    hubShown: !document.querySelector('[data-hub]').hidden,
    playShown: !document.querySelector('[data-play-screen]').hidden,
    moves: window.BWQ.state().moves, d: window.BWQ.progress().campaignCurrent
  }));
  ok(!after.quizShown && after.hubShown && !after.playShown
     && after.moves === before.moves && after.d === before.d,
    'BACK from the standalone quiz returns to the hub (not the play level); progress untouched');
  // T-050: a harder band persists its choice and deals a round (word difficulty scales with
  // the band; the unit suite pins the exact in-band d draw + determinism + randomisation).
  await p.click('[data-mode-quiz]');
  await p.click('[data-hangman-band="hard"]');
  const hard = await p.evaluate(() => ({
    band: window.BWQ.progress().hangmanBand,
    shown: !document.querySelector('[data-quiz]').hidden
  }));
  ok(hard.band === 'hard' && hard.shown, 'a hard-band tap persists the band and deals a round');
  await p.evaluate(() => window.BWQ.closeQuiz());
  // Leave the hub for the play screen (as a player would by picking a mode) so the
  // programmatic play* entries in the steps below run against a visible board.
  await p.evaluate(() => window.BWQ.closeHub());

  console.log('[3] hangman quiz — campaign interstitial (every 3rd level)');
  await p.evaluate(() => window.BWQ.playCampaign(3));
  await winLevel(p);
  await p.click('[data-next]'); // d=3 cleared -> interstitial quiz before level 4
  const inter = await p.evaluate(() => {
    const live = window.BWQ.quiz().data;
    const expect = window.BWQ.genQuiz(3, window.BWQ.quizSeed(3), window.BWQ.lang());
    return { shown: !document.querySelector('[data-quiz]').hidden,
             word: live && live.word, expected: expect.word };
  });
  ok(inter.shown, 'interstitial quiz opens after clearing level 3');
  ok(inter.word === inter.expected,
    `interstitial quiz is deterministic per (d, locale) (got "${inter.word}")`);
  await p.click('[data-quiz-back]'); // skipping continues the campaign too (forgiving)
  const cont = await p.evaluate(() => ({
    d: window.BWQ.progress().campaignCurrent,
    reached: window.BWQ.progress().campaignReached,
    badge: document.querySelector('[data-level]').textContent
  }));
  ok(cont.d === 4 && cont.reached >= 4 && cont.badge === 'BANE 4',
    `skipping the interstitial still advances to level 4 (badge "${cont.badge}")`);

  console.log('[4] help round (lightbulb -> ONE hangman round, T-036)');
  await p.evaluate(() => window.BWQ.playCampaign(2));
  const reachedBefore = await p.evaluate(() => window.BWQ.progress().campaignReached);
  const boardBefore = await p.evaluate(() => ({
    cells: JSON.stringify(window.BWQ.level().cells), moves: window.BWQ.state().moves
  }));
  await p.click('[data-help]');
  const h0 = await p.evaluate(() => {
    const q = window.BWQ.quiz();
    const expect = window.BWQ.genHelp(2, window.BWQ.lang(), 0); // session's first press
    return {
      shown: !document.querySelector('[data-quiz]').hidden,
      help: q.help,
      title: document.querySelector('[data-quiz-title]').textContent,
      matches: JSON.stringify(q.data) === JSON.stringify(expect[0]),
      word: q.data.word, concept: q.data.concept // T-037: capture the dealt picture word
    };
  });
  ok(h0.shown && h0.help === true, 'the lightbulb opens ONE help round (the hint gate)');
  ok(h0.title === 'Hjælp', `the title is the plain help label (got "${h0.title}")`);
  ok(h0.matches, 'the round is genHelp(d, locale, 0)[0] — deterministic, no runtime seed');
  const helpSolved = await solveQuiz(p);
  ok(helpSolved.nextShown, 'solving the round reveals the return button');
  ok(helpSolved.allRevealed && helpSolved.wordLine !== null,
    'the help round gets the reveal beat (tiles lit + word spelled out)');
  ok(helpSolved.nextLabel === 'Vis tip', `the solved help round offers "show hint" (got "${helpSolved.nextLabel}")`);
  await p.click('[data-quiz-next]'); // "show hint" -> back to the board
  const h1 = await p.evaluate(() => ({
    quizShown: !document.querySelector('[data-quiz]').hidden,
    help: window.BWQ.quiz().help,
    d: window.BWQ.progress().campaignCurrent,
    reached: window.BWQ.progress().campaignReached,
    badge: document.querySelector('[data-level]').textContent,
    cells: JSON.stringify(window.BWQ.level().cells),
    moves: window.BWQ.state().moves
  }));
  ok(!h1.quizShown && h1.help === false && h1.d === 2 && h1.badge === 'BANE 2',
    'closing the round uncovers the interrupted level 2');
  ok(h1.cells === boardBefore.cells && h1.moves === boardBefore.moves,
    'the level underneath is UNCHANGED (no regeneration, progress kept)');
  ok(h1.reached === reachedBefore, 'help rounds never unlock campaign progress');
  // T-036/T-025: a SECOND press deals the next nonce (1) — fresh round.
  // T-037: that fresh round must be a DIFFERENT picture word, not just fresh masks.
  await p.click('[data-help]');
  const h2 = await p.evaluate(() => {
    const data = window.BWQ.quiz().data;
    const lang = window.BWQ.lang();
    return {
      isNonce1: JSON.stringify(data) === JSON.stringify(window.BWQ.genHelp(2, lang, 1)[0]),
      word: data.word, concept: data.concept
    };
  });
  ok(h2.isNonce1, 'pressing help again advances to the next nonce (1) — a fresh round');
  ok(h2.concept !== h0.concept,
    `T-037: the second press shows a DIFFERENT picture word (press1="${h0.word}", press2="${h2.word}")`);
  await p.click('[data-quiz-back]'); // leave the second round

  console.log('[5] language switch');
  await p.evaluate(() => window.BWQ.setLang('de-DE'));
  const de = await p.evaluate(() => ({
    title: document.title, lang: document.documentElement.lang,
    menu: document.querySelector('[data-menu]').getAttribute('aria-label'),
    rules: document.querySelector('[data-rules]').getAttribute('aria-label'),
    restart: document.querySelector('[data-restart]').getAttribute('aria-label'), // T-038
    manifest: document.querySelector('[data-manifest]').getAttribute('href'), // T-039
    stored: localStorage.getItem('bunnys-word-quest-lang')
  }));
  ok(de.title === 'Bunnys Wortabenteuer' && de.lang === 'de' && de.menu === 'MENÜ',
    `de-DE relabels title/menu aria-label (got "${de.title}", "${de.menu}")`);
  ok(de.rules === 'Regeln', `the rules icon is localized too (got "${de.rules}")`);
  ok(de.restart === 'Neu starten', `the restart icon is localized too (got "${de.restart}")`);
  ok(de.manifest && de.manifest.endsWith('manifest-de-DE.webmanifest'),
    `the PWA manifest <link> swaps to the locale file (got "${de.manifest}")`); // T-039
  ok(de.stored === 'de-DE', 'language persisted');
  await p.evaluate(() => window.BWQ.setLang('en-US'));
  const en = await p.evaluate(() => ({
    title: document.title,
    manifest: document.querySelector('[data-manifest]').getAttribute('href')
  }));
  ok(en.title === "Bunny's Word Quest", `en-US store name (got "${en.title}")`);
  ok(en.manifest && en.manifest.endsWith('manifest-en-US.webmanifest'),
    `en-US manifest link (got "${en.manifest}")`); // T-039
  await p.evaluate(() => window.BWQ.setLang('da-DK'));
  const da = await p.evaluate(() => document.querySelector('[data-manifest]').getAttribute('href'));
  ok(da && da.endsWith('manifest-da-DK.webmanifest'), `da-DK manifest link (got "${da}")`); // T-039
  ok(errs.length === 0, 'no page errors across quiz/help/language' + (errs.length ? ': ' + errs.join('; ') : ''));
  await ctx.close();
}

/* ---- 6. persistence across a reload ---- */
{
  console.log('[6] reload lands on the hub; position remembered, Fortsæt resumes (T-052)');
  const { ctx, p, errs } = await fresh();
  // Clear campaign level 1 (unlocks d=2), advance to it, then visit a preset level — the
  // campaign position (2) stays remembered even while preset is the active mode.
  await winLevel(p);
  await p.evaluate(() => { window.BWQ.playCampaign(2); window.BWQ.playPreset(5); });
  await p.reload(); // a reload re-runs boot -> T-052 lands on the hub, not a resumed level
  const afterReload = await p.evaluate(() => ({
    hubShown: !document.querySelector('[data-hub]').hidden,
    playHidden: document.querySelector('[data-play-screen]').hidden,
    level: window.BWQ.level(),
    mode: window.BWQ.progress().mode,
    presetCurrent: window.BWQ.progress().presetCurrent,
    campaignCurrent: window.BWQ.progress().campaignCurrent
  }));
  ok(afterReload.hubShown && afterReload.playHidden && afterReload.level === null,
    'reload lands on the hub, not a resumed board (T-052)');
  ok(afterReload.presetCurrent === 5 && afterReload.campaignCurrent === 2,
    'the persisted positions survive the reload (preset 5, campaign 2)');
  // Fortsæt (the real Campaign tile) resumes the remembered campaign position.
  await p.click('[data-mode-campaign]');
  const resumed = await p.evaluate(() => ({
    hubHidden: document.querySelector('[data-hub]').hidden,
    badge: document.querySelector('[data-level]').textContent,
    mode: window.BWQ.progress().mode
  }));
  ok(resumed.hubHidden && resumed.mode === 'campaign' && resumed.badge === 'BANE 2',
    `Fortsæt resumes the remembered campaign position (badge "${resumed.badge}")`);
  ok(errs.length === 0, 'no page errors');
  await ctx.close();
}

/* ---- 7. corrupt storage fails soft ---- */
{
  console.log('[7] corrupt-storage fail-soft');
  const { ctx, p, errs } = await fresh(() => {
    localStorage.setItem('bunnys-word-quest-progress', '{not json');
    localStorage.setItem('bunnys-word-quest-lang', 'xx-XX');
  });
  const st = await p.evaluate(() => ({
    mode: window.BWQ.progress().mode, lang: window.BWQ.lang(),
    badge: document.querySelector('[data-level]').textContent,
    statusHidden: document.querySelector('[data-status]').hidden
  }));
  ok(st.mode === 'campaign' && st.badge === 'BANE 1', 'hostile progress value -> default campaign 1');
  ok(st.lang === 'da-DK', 'unknown stored locale -> default da-DK');
  ok(st.statusHidden, 'no boot-failure glyph');
  ok(errs.length === 0, 'no page errors');
  await ctx.close();
}

/* ---- 8a. T-021 boot ordering: opaque splash from first paint, ~2.8s hold, then
        the rules overlay (T-020 sequencing) — cold storage, real timers ---- */
{
  console.log('[8a] T-021 splash first-paint + hold + sequencing');
  const { ctx, p, errs } = await fresh(null, { splash: true, firstRun: true });
  const t0 = Date.now(); // domcontentloaded — boot (and the splash timer) just ran
  const paint = await p.evaluate(() => {
    const el = document.querySelector('[data-splash]');
    const cs = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    return {
      visible: window.BWQ.splashVisible(),
      opacity: parseFloat(cs.opacity),
      covers: box.width >= window.innerWidth && box.height >= window.innerHeight,
      zSplash: parseInt(cs.zIndex, 10) || 0,
      zOverlay: parseInt(getComputedStyle(document.querySelector('[data-rules-overlay]')).zIndex, 10) || 0,
      bg: cs.backgroundColor
    };
  });
  ok(paint.visible, 'cold boot: splash is up at domcontentloaded');
  ok(paint.opacity >= 0.99,
    `splash is OPAQUE from the first paint — no fade-in window, no board flash (opacity ${paint.opacity})`);
  ok(paint.covers && !/rgba\(.*,\s*0\)/.test(paint.bg),
    'splash covers the full viewport with an opaque background (board hidden underneath)');
  ok(paint.zSplash > paint.zOverlay, 'splash stacks above the rules overlay (splash → rules → game)');
  // T-021(b): untouched, the splash holds a calm ~2.8s (was 1.3s) before auto-dismiss
  await p.waitForFunction(() => !window.BWQ.splashVisible(), null, { timeout: 8000 });
  const held = Date.now() - t0;
  ok(held >= 2400 && held <= 4000,
    `splash auto-dismisses after the ~2.8s hold (measured ${held}ms past domcontentloaded; ` +
    'the >=2400 floor pins the spec\'s 2.5-3s range — the timer arms ms before DCL)');
  ok(await p.evaluate(() => !document.querySelector('[data-rules-overlay]').hidden),
    'the rules overlay is what the player sees once the splash clears (T-020 sequencing)');
  ok(errs.length === 0, 'no page errors');
  await ctx.close();
}

/* ---- 8. T-015 polish shell: launch splash, hub mode cards, studio mark + version ---- */
{
  console.log('[8] T-015 splash + menu polish');
  const { ctx, p, errs } = await fresh(null, { splash: true });
  // visibility + click-dismissal probed in ONE evaluate: the splash auto-dismisses
  // on a timer (2.8s, T-021), so a separate Playwright click could lose the race and flake
  const cold = await p.evaluate(() => {
    const visible = window.BWQ.splashVisible();
    const img = !!document.querySelector('[data-splash] img');
    document.querySelector('[data-splash]').click();
    return { visible, img, afterClick: window.BWQ.splashVisible() };
  });
  ok(cold.visible && cold.img, 'cold load shows the Bluestar splash');
  ok(!cold.afterClick, 'a click dismisses the splash');
  // the splash is cold-load-only: in-app navigation never re-shows it
  await p.evaluate(() => window.BWQ.playCampaign(2));
  ok(!(await p.evaluate(() => window.BWQ.splashVisible())), 'in-app navigation never re-shows it');
  // hub: mode cards carry localized title + description; footer has the studio mark
  await p.evaluate(() => window.BWQ.openHub());
  const hub = await p.evaluate(() => {
    const card = document.querySelector('[data-mode-campaign]');
    return {
      title: card.querySelector('.card-title').textContent,
      desc: card.querySelector('.card-desc').textContent,
      version: document.querySelector('[data-version]').textContent
    };
  });
  ok(hub.title.startsWith('KAMPAGNE'), `campaign mode card titled (got "${hub.title}")`);
  ok(hub.desc === 'Fortsæt dit eventyr', `mode card carries the da-DK description (got "${hub.desc}")`);
  // waitForFunction, not a one-shot probe: domcontentloaded returns before images decode
  const markDecoded = await p
    .waitForFunction(() => {
      const mark = document.querySelector('[data-studio-mark]');
      return mark && mark.naturalWidth > 0;
    }, null, { timeout: 5000 }).then(() => true).catch(() => false);
  ok(markDecoded, 'hub footer studio mark decodes (the logo file really loads)');
  ok(/^v\d+\.\d+\.\d+$/.test(hub.version), `built artifact stamps the version tag (got "${hub.version}")`);
  ok(errs.length === 0, 'no page errors');
  await ctx.close();
}

/* ---- 9. T-020/T-028 rules explainer: every-boot auto-show, show-at-startup toggle, reopen ---- */
{
  console.log('[9] T-020/T-028 rules explainer (every boot + show-at-startup toggle + migration)');
  const { ctx, p, errs } = await fresh(null, { firstRun: true });
  const first = await p.evaluate(() => ({
    shown: !document.querySelector('[data-rules-overlay]').hidden,
    rows: document.querySelectorAll('.rules-row').length,
    title: document.querySelector('[data-rules-title]').textContent,
    label: document.querySelector('[data-rules-atstart-label]').textContent,
    ticked: document.querySelector('[data-rules-atstart]').checked
  }));
  ok(first.shown && first.rows === 5,
    `cold boot opens the illustrated rules explainer (${first.rows} rows)`);
  ok(await p.evaluate(() => {
    const img = document.querySelector('[data-rules-list] .picto img');
    return !!img && getComputedStyle(img).backgroundImage !== 'none';
  }), 'rules-explainer hat picto img carries the T-018 light backdrop');
  ok(first.title === 'Sådan spiller du', `da-DK how-to title (got "${first.title}")`);
  ok(first.label === 'Vis regler ved opstart' && first.ticked,
    `da-DK show-at-startup label, ticked by default (got "${first.label}")`);
  await p.click('[data-rules-close]');
  const closed = await p.evaluate(() => ({
    shown: !document.querySelector('[data-rules-overlay]').hidden,
    optout: localStorage.getItem('bunnys-word-quest-rules-optout')
  }));
  ok(!closed.shown && closed.optout === null,
    'dismissing writes NOTHING (only unticking the checkbox suppresses)');
  await p.reload();
  ok(await p.evaluate(() => !document.querySelector('[data-rules-overlay]').hidden),
    'a reload auto-shows the explainer AGAIN (every-boot behavior)');
  // untick "show at startup": persists the opt-out immediately, suppresses the next boot
  await p.click('[data-rules-atstart]');
  const unticked = await p.evaluate(() => ({
    optout: localStorage.getItem('bunnys-word-quest-rules-optout'),
    shown: !document.querySelector('[data-rules-overlay]').hidden
  }));
  ok(unticked.optout === '1' && unticked.shown,
    'unticking persists rules-optout immediately and leaves the overlay open');
  await p.click('[data-rules-close]');
  await p.reload();
  ok(!(await p.evaluate(() => !document.querySelector('[data-rules-overlay]').hidden)),
    'opted out: no auto-show on the next start');
  // T-052: an opted-out reload lands on the hub; the Rules book icon is a play-screen control,
  // so enter play first (tap Fortsæt) — exactly as a child would before reopening the rules.
  await p.click('[data-mode-campaign]');
  await p.click('[data-rules]');
  const reopened = await p.evaluate(() => ({
    shown: !document.querySelector('[data-rules-overlay]').hidden,
    ticked: document.querySelector('[data-rules-atstart]').checked,
    aria: document.querySelector('[data-rules]').getAttribute('aria-label')
  }));
  ok(reopened.shown && !reopened.ticked,
    'the book icon reopens the explainer regardless; checkbox mirrors the opt-out (UNticked)');
  ok(reopened.aria === 'Regler', `the book icon carries a localized aria-label (got "${reopened.aria}")`);
  // re-ticking re-enables the auto-show
  await p.click('[data-rules-atstart]');
  ok(await p.evaluate(() => localStorage.getItem('bunnys-word-quest-rules-optout')) === null,
    're-ticking removes the opt-out key');
  ok(errs.length === 0, 'no page errors');
  await ctx.close();
}

/* ---- 9b. T-020 migration: the legacy tutorial-seen gate is retired ---- */
{
  console.log('[9b] T-020 migration (legacy tutorial-seen retired)');
  const { ctx, p, errs } = await fresh(() => {
    try { localStorage.setItem('bunnys-word-quest-tutorial-seen', '1'); } catch { /* storage may be unavailable */ }
  }, { firstRun: true });
  const m = await p.evaluate(() => ({
    shown: !document.querySelector('[data-rules-overlay]').hidden,
    legacy: localStorage.getItem('bunnys-word-quest-tutorial-seen')
  }));
  ok(m.shown, 'an existing player (old dismissal gate) sees the overlay again — intended');
  ok(m.legacy === null, 'migrateLocalStorage removed the retired key');
  ok(errs.length === 0, 'no page errors');
  await ctx.close();
}

{
  console.log('[11] T-024/T-057 sequenced first-encounter tutorial (welcome -> stars at boot)');
  // intro live + rules opted out (default) so the sequence isn't behind the explainer
  const { ctx, p, errs } = await fresh(null, { intro: true });
  // boot lands on campaign level 1 (a plain board): the queue is welcome -> stars, shown
  // as ONE sequence at the start (T-057), Skip on the first panel.
  const m = await p.evaluate(() => ({
    open: !document.querySelector('[data-tutorial]').hidden,
    title: document.querySelector('[data-tutorial-title]').textContent,
    ok: document.querySelector('[data-tutorial-ok]').textContent,
    skipHidden: document.querySelector('[data-tutorial-skip]').hidden,
    art: document.querySelectorAll('[data-tutorial-art] *').length,
    count: window.BWQ.tutorialCount(),
    seen: localStorage.getItem('bunnys-word-quest-seen-welcome')
  }));
  ok(m.open, 'the tutorial sequence opens on the first level');
  ok(m.count >= 2, 'multiple applicable cards are queued at once (welcome + stars)');
  ok(m.title.length > 0 && m.ok.length > 0, 'first panel carries a localized title + Next button');
  ok(!m.skipHidden, 'Skip is offered on the first panel');
  ok(m.art > 0, 'card shows an illustration');
  ok(m.seen === '1', 'welcome marked seen as it shows (never nags again)');
  // Next advances within the queue (does not close); the second panel marks its own flag.
  await p.click('[data-tutorial-ok]');
  const mid = await p.evaluate(() => ({
    open: !document.querySelector('[data-tutorial]').hidden,
    skipHidden: document.querySelector('[data-tutorial-skip]').hidden,
    starsSeen: localStorage.getItem('bunnys-word-quest-seen-stars')
  }));
  ok(mid.open, 'Next advances within the queue (does not close)');
  ok(mid.skipHidden, 'Skip is gone after the first panel');
  ok(mid.starsSeen === '1', 'the second panel marks its own seen flag as it shows');
  // Done (last panel) closes the sequence.
  await p.click('[data-tutorial-ok]');
  ok(await p.evaluate(() => document.querySelector('[data-tutorial]').hidden), 'Done closes the sequence');
  const won = await winLevel(p);
  ok(won.won, 'the board plays to a win after the sequence');
  ok(errs.length === 0, 'no page errors');
  await ctx.close();
}

{
  console.log('[11b] T-024 recurring level-start banner (when every concept is seen)');
  const { ctx, p, errs } = await fresh(() => {
    for (const c of ['welcome', 'wall', 'multiword', 'stars']) {
      try { localStorage.setItem('bunnys-word-quest-seen-' + c, '1'); } catch { /* storage may be unavailable */ }
    }
  }, { intro: true });
  const m = await p.evaluate(() => ({
    card: !document.querySelector('[data-tutorial]').hidden,
    bannerHidden: document.querySelector('[data-level-intro]').hidden,
    bannerText: document.querySelector('[data-level-intro]').textContent
  }));
  ok(!m.card, 'no card once every concept is seen');
  ok(!m.bannerHidden, 'the recurring level-start banner shows instead');
  ok(m.bannerText.length > 0, 'banner carries the localized reminder');
  ok(errs.length === 0, 'no page errors');
  await ctx.close();
}

{
  console.log('[13] T-027 the mode hub is its OWN full screen (not a board overlay)');
  const { ctx, p, errs } = await fresh();
  // boot resumes play directly: play screen visible, hub hidden.
  ok(await p.evaluate(() => !document.querySelector('[data-play-screen]').hidden
      && document.querySelector('[data-hub]').hidden),
    'boot shows the play screen, the hub is hidden');
  // pressing MENU leaves the play screen for the hub.
  await p.click('[data-menu]');
  const hub = await p.evaluate(() => {
    const h = document.querySelector('[data-hub]');
    const cs = getComputedStyle(h);
    const r = h.getBoundingClientRect();
    return {
      hubShown: !h.hidden,
      playHidden: document.querySelector('[data-play-screen]').hidden,
      position: cs.position,
      // an opaque full-viewport screen — covers the whole viewport, not a centered dim panel.
      coversViewport: r.left <= 0 && r.top <= 0
        && r.right >= window.innerWidth && r.bottom >= window.innerHeight,
      opaque: cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent'
    };
  });
  ok(hub.hubShown && hub.playHidden, 'MENU shows the hub and hides (leaves) the play screen');
  ok(hub.position === 'fixed' && hub.coversViewport, 'the hub is a fixed full-viewport screen');
  ok(hub.opaque, 'the hub screen is opaque (the board never shows through)');
  // choosing a mode returns to the play screen.
  await p.click('[data-mode-campaign]');
  ok(await p.evaluate(() => document.querySelector('[data-hub]').hidden
      && !document.querySelector('[data-play-screen]').hidden),
    'picking a mode returns to the play screen');
  ok(errs.length === 0, 'no page errors');
  await ctx.close();
}

{
  console.log('[12] T-026 hidden level jump (triple-tap the version tag)');
  const { ctx, p, errs } = await fresh();
  // The version tag only renders once the hub is open and is empty unless BWQ_VERSION is
  // stamped (it is, in the built artifact). Open the hub, then triple-tap the version tag.
  await p.evaluate(() => window.BWQ.openHub());
  const ver = await p.evaluate(() => document.querySelector('[data-version]').textContent);
  ok(/^v\d/.test(ver), 'the built artifact stamps a version on the tag (' + ver + ')');
  ok(await p.evaluate(() => document.querySelector('[data-devjump]').hidden),
    'the dev panel is hidden until the gesture');
  // Three real clicks land in the same tick — well within the 600ms triple-tap window.
  await p.evaluate(() => {
    const el = document.querySelector('[data-version]');
    el.click(); el.click(); el.click();
  });
  ok(await p.evaluate(() => !document.querySelector('[data-devjump]').hidden),
    'three rapid taps open the dev panel');
  // Two taps alone (after the window elapses) must NOT open it.
  await p.evaluate(() => window.BWQ.closeDevPanel());
  await p.evaluate(() => document.querySelector('[data-version]').click());
  await p.waitForTimeout(700); // let the tap counter reset
  await p.evaluate(() => document.querySelector('[data-version]').click());
  ok(await p.evaluate(() => document.querySelector('[data-devjump]').hidden),
    'two taps spread past the window do not open it');
  // Jump to a high level via the panel and confirm it inspects without recording progress.
  await p.evaluate(() => window.BWQ.openDevPanel());
  await p.fill('[data-devjump-input]', '14');
  await p.click('[data-devjump-go]');
  const jumped = await p.evaluate(() => ({
    d: window.BWQ.level().d,
    inspecting: window.BWQ.devJumped(),
    reached: window.BWQ.progress().campaignReached,
    panelHidden: document.querySelector('[data-devjump]').hidden,
    hubHidden: document.querySelector('[data-hub]').hidden
  }));
  ok(jumped.d === 14, 'the panel jumps to the typed level');
  ok(jumped.inspecting === true, 'the level is flagged as an inspection');
  ok(jumped.reached === 1, 'the jump bypassed the lock WITHOUT unlocking progress');
  ok(jumped.panelHidden && jumped.hubHidden, 'jumping leaves the menu for the board');
  // Winning the inspected level still records nothing.
  const won = await winLevel(p);
  ok(won.won, 'the inspected level plays to a win');
  ok(await p.evaluate(() => window.BWQ.progress().campaignReached) === 1,
    'a dev-jumped win never unlocks the campaign');
  ok(errs.length === 0, 'no page errors');
  await ctx.close();
}

/* ---- 14. T-043 in-level hint: NO mode/difficulty auto-shows a tip; only the help flow does ---- */
{
  console.log('[14] T-043 board always calm (campaign + random, all difficulties); tip only via the help flow');
  const { ctx, p, errs } = await fresh();
  const markers = () => p.evaluate(() => document.querySelectorAll('.cell.marker').length);

  // A d>3 level: ZERO .cell.marker at level start (the always-on auto-reveal is gone).
  await p.evaluate(() => window.BWQ.loadLevel(4));
  ok((await markers()) === 0, 'd=4 level shows ZERO .cell.marker at level start');

  // ... and still ZERO right after a word completes (no auto-hint cues the next word).
  const after = await p.evaluate(() => {
    const route = window.BWQ.solved().route;
    for (let i = 1; i < route.length; i++) {
      const s = window.BWQ.state();
      window.BWQ.move(route[i].r - s.r, route[i].c - s.c);
      if (window.BWQ.state().wordIndex > 0 || window.BWQ.state().won) break;
    }
    return {
      progressed: window.BWQ.state().wordIndex > 0 || window.BWQ.state().won,
      markers: document.querySelectorAll('.cell.marker').length
    };
  });
  ok(after.progressed, 'completed the first word on the d=4 level');
  ok(after.markers === 0, 'd=4 board stays calm right after a word completes (no auto-hint)');

  // T-043: tutorial levels (d<=3) are now CALM too — the teaching auto-hint is removed.
  await p.evaluate(() => window.BWQ.loadLevel(1));
  ok((await markers()) === 0, 'd=1 tutorial shows ZERO auto-hint cells (T-043)');
  await p.evaluate(() => window.BWQ.loadLevel(3));
  ok((await markers()) === 0, 'd=3 tutorial shows ZERO auto-hint cells (T-043)');

  // T-043: Random mode is calm at start too (the play-test bug was a leak there) — drive a
  // few random draws without touching the lightbulb and assert no tip ever renders.
  for (let i = 0; i < 5; i++) {
    await p.evaluate(() => window.BWQ.playRandom());
    ok((await markers()) === 0, `random draw #${i + 1} starts calm — no auto-hint (T-043)`);
  }

  // T-036/T-043 acceptance: the in-level hint is EARNED via the lightbulb
  // hangman gate — solving one round lights the next steppable cell(s); closing a round
  // unsolved leaves the board calm.
  await p.evaluate(() => window.BWQ.loadLevel(4));
  ok((await markers()) === 0, 'd=4 starts calm — no marker before the gate');
  // close WITHOUT solving -> still calm
  await p.click('[data-help]');
  await p.click('[data-quiz-back]');
  const afterClose = await p.evaluate(() => ({
    earned: window.BWQ.hintEarned(),
    markers: document.querySelectorAll('.cell.marker').length
  }));
  ok(!afterClose.earned && afterClose.markers === 0,
    'closing the round unsolved grants no hint (board stays calm)');
  // solve the round -> the gate opens, the next steppable cell(s) light up
  await p.evaluate(() => window.BWQ.loadLevel(4)); // fresh calm level
  await p.click('[data-help]');
  await solveQuiz(p);
  const gate = await p.evaluate(() => {
    const cells = [...document.querySelectorAll('.cell.marker')];
    const s = window.BWQ.state();
    const first = cells[0];
    const dr = first ? Number(first.dataset.r) - s.r : 99;
    const dc = first ? Number(first.dataset.c) - s.c : 99;
    return {
      earned: window.BWQ.hintEarned(),
      count: cells.length,
      adjacent: !!first && (dr !== 0 || dc !== 0) && Math.abs(dr) <= 1 && Math.abs(dc) <= 1
    };
  });
  ok(gate.earned, 'solving the lightbulb round earns the hint on the d=4 level');
  ok(gate.count >= 1 && gate.count <= 3, `the earned hint marks 1..3 cells (got ${gate.count})`);
  ok(gate.adjacent, 'the first earned hint cell is a genuine next step (8-dir neighbour)');

  // T-044: the earned hint cells also carry directional ARROWS pointing along the route.
  const arrows = await p.evaluate(() => {
    const GLYPHS = ['↖', '↑', '↗', '←', '→', '↙', '↓', '↘'];
    const out = [...document.querySelectorAll('.cell.marker')].map((el) => {
      const a = el.querySelector('.hint-arrow');
      return a ? { dir: a.dataset.dir, glyph: a.textContent } : null;
    });
    return { out, GLYPHS };
  });
  ok(arrows.out.length >= 1 && arrows.out.every((a) => a && /^-?[01],-?[01]$/.test(a.dir) && a.dir !== '0,0'),
    'every hinted cell carries a directional arrow (T-044)');
  ok(arrows.out.every((a) => arrows.GLYPHS.includes(a.glyph)),
    'each arrow renders one of the 8 direction glyphs');
  // the arrows chain from the bunny along adjacent cells — i.e. they trace the oracle order
  const chain = await p.evaluate(() => {
    const key = (r, c) => r + ',' + c;
    const cells = [...document.querySelectorAll('.cell.marker')].map((el) => ({
      r: Number(el.dataset.r), c: Number(el.dataset.c),
      dir: el.querySelector('.hint-arrow').dataset.dir.split(',').map(Number)
    }));
    const byKey = new Map(cells.map((c) => [key(c.r, c.c), c]));
    const pointed = new Set(cells.map((c) => key(c.r + c.dir[0], c.c + c.dir[1])));
    const heads = cells.filter((c) => !pointed.has(key(c.r, c.c)));
    const s = window.BWQ.state();
    let cur = heads[0]; const visited = [];
    for (let guard = 0; cur && guard <= cells.length; guard++) {
      visited.push(key(cur.r, cur.c));
      cur = byKey.get(key(cur.r + cur.dir[0], cur.c + cur.dir[1]));
    }
    const headAdj = !!heads[0] && (heads[0].r !== s.r || heads[0].c !== s.c) &&
      Math.abs(heads[0].r - s.r) <= 1 && Math.abs(heads[0].c - s.c) <= 1;
    return { heads: heads.length, headAdj, visited: visited.length, count: cells.length };
  });
  ok(chain.heads === 1 && chain.headAdj, 'the arrows form one chain starting next to the bunny');
  ok(chain.visited === chain.count, 'following the arrows visits every hint cell in route order');

  ok(errs.length === 0, `no page errors${errs.length ? ' — ' + errs.join(' | ') : ''}`);
  await ctx.close();
}

{
  console.log('[15] T-042 one-shot tutorials never re-fire; Welcome is campaign-level-1 only; restart shows nothing');
  // intro live + rules opted out (default), so boot lands on campaign level 1 with the
  // Welcome card already up (no explainer to defer it behind).
  const { ctx, p, errs } = await fresh(null, { intro: true });
  const boot = await p.evaluate(() => ({
    open: !document.querySelector('[data-tutorial]').hidden,
    title: document.querySelector('[data-tutorial-title]').textContent
  }));
  ok(boot.open, 'Welcome fires on campaign level 1 (boot)');
  const welcomeTitle = boot.title;
  await p.evaluate(() => window.BWQ.closeTutorial());

  // Re-enter level 1 (proving Welcome never repeats even there) then climb 2..12,
  // recording which first-encounter card fires at each level. Close any card before the
  // next entry so a still-open card can't bleed across levels.
  const fired = await p.evaluate(() => {
    const out = [];
    const tut = document.querySelector('[data-tutorial]');
    const titleEl = document.querySelector('[data-tutorial-title]');
    for (let d = 1; d <= 12; d++) {
      window.BWQ.playCampaign(d);
      out.push({ d, title: tut.hidden ? null : titleEl.textContent });
      window.BWQ.closeTutorial();
    }
    return out;
  });

  // Welcome (the level-1 greeting) never appears again on any later level entry.
  const welcomeAfter = fired.filter(f => f.title === welcomeTitle).map(f => f.d);
  ok(welcomeAfter.length === 0, `Welcome never re-appears after level 1 (saw on ${JSON.stringify(welcomeAfter)})`);

  // Every distinct first-encounter card fires at most once across the whole walk (boot
  // Welcome + levels 1..12). Tally by title and assert no card exceeds 1.
  const counts = {};
  counts[welcomeTitle] = 1; // the boot Welcome
  for (const f of fired) if (f.title) counts[f.title] = (counts[f.title] || 0) + 1;
  ok(Object.values(counts).every(n => n === 1),
    `each tutorial fires at most once over levels 1..12 (saw ${JSON.stringify(counts)})`);

  // Restart (T-038) of the current level (now 12) must show NO intro/tutorial/swipe — the
  // play-test cascade. Set a clean baseline (everything hidden) then restart and assert
  // nothing re-appears. The banner is the load-bearing check: the old path called
  // showLevelIntro() on every present, so a restart would flip it visible.
  const afterRestart = await p.evaluate(() => {
    const tut = document.querySelector('[data-tutorial]');
    const banner = document.querySelector('[data-level-intro]');
    const swipe = document.querySelector('[data-swipe-tip]');
    window.BWQ.closeTutorial();
    banner.hidden = true; swipe.hidden = true; // clean baseline
    window.BWQ.restartLevel();
    return { tut: tut.hidden, banner: banner.hidden, swipe: swipe.hidden };
  });
  ok(afterRestart.tut, 'restart shows no first-encounter tutorial card');
  ok(afterRestart.banner, 'restart shows no level-start banner (no intro cascade)');
  ok(afterRestart.swipe, 'restart shows no swipe tip');

  ok(errs.length === 0, `no page errors${errs.length ? ' — ' + errs.join(' | ') : ''}`);
  await ctx.close();
}

/* ---- 16. T-045 dead-end help: message + escape arrows when an earned hint finds a dead-end ---- */
{
  console.log('[16] T-045 dead-end help: solving the gate in a dead-end shows the message + escape arrows');
  const found = findEscapableDeadEndCampaign();
  ok(!!found, 'a campaign level with a forward-reachable escapable dead-end exists');
  const { ctx, p, errs } = await fresh(null);
  // drive into the dead-end, then earn the hint via the lightbulb gate
  const before = await p.evaluate(({ d, moves }) => {
    window.BWQ.loadLevel(d);
    for (const [dr, dc] of moves) window.BWQ.move(dr, dc);
    return {
      markers: document.querySelectorAll('.cell.marker').length,
      banner: !document.querySelector('[data-deadend]').hidden
    };
  }, found);
  ok(before.markers === 0 && !before.banner, 'calm board, no dead-end banner before the gate');

  await p.click('[data-help]');
  // solve the help round (re-query tiles per tap)
  await p.evaluate(() => {
    const q = window.BWQ.quiz();
    const letters = [...q.data.word];
    for (const pos of q.data.masked) {
      const needed = letters[pos];
      const btn = [...document.querySelectorAll('[data-quiz-letters] button')]
        .find((el) => !el.disabled && el.textContent === needed);
      if (btn) btn.click();
    }
  });
  const res = await p.evaluate((expected) => {
    const key = (r, c) => r + ',' + c;
    const markers = [...document.querySelectorAll('.cell.marker')];
    const markerKeys = markers.map((el) => key(Number(el.dataset.r), Number(el.dataset.c))).sort();
    const expectedKeys = expected.cells.map((c) => key(c.r, c.c)).sort();
    const banner = document.querySelector('[data-deadend]');
    const backtrack = document.querySelector('[data-backtrack]');
    const fwd = expected.cells[expected.backCount];
    return {
      earned: window.BWQ.hintEarned(),
      bannerShown: !banner.hidden,
      bannerText: banner.textContent,
      backtrackShown: !backtrack.hidden,
      backtrackText: backtrack.textContent,
      markerKeys, expectedKeys,
      allHaveArrows: markers.every((el) => !!el.querySelector('.hint-arrow')),
      fwdIncluded: markerKeys.includes(key(fwd.r, fwd.c))
    };
  }, found);
  ok(res.earned, 'the gate is solved → the hint is earned');
  ok(res.bannerShown, 'the dead-end banner is shown');
  ok(/Blindgyde/.test(res.bannerText), `the da-DK dead-end message renders (got "${res.bannerText}")`);
  ok(res.backtrackShown, 'T-055: the backtrack-allowed reminder is shown');
  ok(/tilbage/.test(res.backtrackText), `the da-DK backtrack reminder renders (got "${res.backtrackText}")`);
  ok(JSON.stringify(res.markerKeys) === JSON.stringify(res.expectedKeys),
    'the highlighted cells are exactly the escape route (backtrack + first correct cell)');
  ok(res.allHaveArrows, 'every escape cell carries a directional arrow');
  ok(res.fwdIncluded, 'the first cell of the correct way forward is highlighted');

  // walking the escape recovers a solvable route and clears the banner
  const after = await p.evaluate((expected) => {
    document.querySelector('[data-quiz-next]').click(); // "Vis tip" → back to the board
    for (const c of expected.cells) {
      const s = window.BWQ.state();
      window.BWQ.move(c.r - s.r, c.c - s.c);
    }
    return {
      banner: !document.querySelector('[data-deadend]').hidden,
      backtrack: !document.querySelector('[data-backtrack]').hidden,
      won: window.BWQ.state().won
    };
  }, found);
  ok(!after.banner, 'the banner clears once the escape is walked');
  ok(!after.backtrack, 'T-055: the backtrack reminder clears with the banner');

  ok(errs.length === 0, `no page errors${errs.length ? ' — ' + errs.join(' | ') : ''}`);
  await ctx.close();
}

/* ---- 17. T-048 Random difficulty bands (Let/Mellem/Svær) ---- */
{
  console.log('[17] T-048 Random difficulty selector: three bands, each a fresh in-band level');
  const { ctx, p, errs } = await fresh();
  await p.click('[data-menu]');
  await p.click('[data-mode-random]');
  // The numeric MIN. BANE stepper is gone; three labelled band tiles take its place.
  const tiles = await p.evaluate(() => {
    const bands = [...document.querySelectorAll('[data-random-bands] [data-band]')];
    return {
      noStepper: !document.querySelector('[data-min-inc]') && !document.querySelector('[data-random-play]'),
      keys: bands.map(b => b.getAttribute('data-band')),
      labels: bands.map(b => b.textContent.trim())
    };
  });
  ok(tiles.noStepper, 'the old MIN. BANE stepper + Play button are gone');
  ok(JSON.stringify(tiles.keys) === JSON.stringify(['easy', 'medium', 'hard']), 'three bands gentlest-first');
  ok(JSON.stringify(tiles.labels) === JSON.stringify(['LET', 'MELLEM', 'SVÆR']),
    `da-DK band labels Let/Mellem/Svær (got ${JSON.stringify(tiles.labels)})`);
  // close the hub (random view → main → play screen) so the loop below navigates uniformly.
  await p.click('[data-hub-back]');
  await p.click('[data-hub-back]');

  const ranges = { easy: [1, 4], medium: [5, 10], hard: [11, 18] };
  for (const band of ['easy', 'medium', 'hard']) {
    // each press deals a FRESH in-band level — sample a few presses and confirm every
    // drawn d sits inside the band's range and the seed actually varies.
    const seeds = new Set();
    let allInBand = true, lastD = null;
    for (let i = 0; i < 4; i++) {
      await p.click('[data-menu]');
      await p.click('[data-mode-random]');
      await p.click(`[data-band="${band}"]`);
      const drawn = await p.evaluate(() => ({
        d: window.BWQ.level().d, ref: window.BWQ.progress().randomRef,
        mode: window.BWQ.progress().mode, persistedBand: window.BWQ.progress().randomBand
      }));
      if (drawn.d < ranges[band][0] || drawn.d > ranges[band][1]) allInBand = false;
      if (drawn.mode !== 'random' || drawn.persistedBand !== band) allInBand = false;
      seeds.add(drawn.ref.seed);
      lastD = drawn.d;
    }
    ok(allInBand, `${band}: every draw lands in d∈[${ranges[band][0]},${ranges[band][1]}] and persists the band`);
    ok(seeds.size > 1, `${band}: presses deal fresh seeds (got ${seeds.size} distinct of 4; last d=${lastD})`);
  }
  ok(errs.length === 0, `no page errors${errs.length ? ' — ' + errs.join(' | ') : ''}`);
  await ctx.close();
}

await b.close();
console.log(`\nFEATURE PROBLEMS: ${problems}`);
process.exit(problems > 0 ? 1 : 0);
