// Minimal fake DOM for unit-testing the presentation layer node-side (T-007).
// Implements ONLY what src/index.src.html's UI region uses: querySelector with
// '[data-*]' / '.class' / tag selectors, classList, dataset, insertBefore/remove,
// closest, listeners, and a no-op canvas context. The real browser pass is T-011's
// Playwright e2e over the BUILT artifact — this harness exists so rendering/flow
// regressions fail in `npm test`, not first in e2e.
export class FakeEl {
  constructor(tag) {
    this.tagName = tag; this.children = []; this.parentNode = null;
    this.dataset = {}; this.attrs = {}; this._classes = new Set();
    this.hidden = false; this._text = ''; this._listeners = {};
    this.style = { setProperty: (k, v) => { this.style[k] = v; } };
    this.classList = {
      add: (...cs) => cs.forEach(c => this._classes.add(c)),
      remove: (...cs) => cs.forEach(c => this._classes.delete(c)),
      toggle: (c, on) => { (on === undefined ? !this._classes.has(c) : on) ? this._classes.add(c) : this._classes.delete(c); },
      contains: (c) => this._classes.has(c)
    };
  }
  get className() { return [...this._classes].join(' '); }
  set className(v) { this._classes = new Set(v.split(/\s+/).filter(Boolean)); }
  // Real-DOM fidelity: assigning textContent REPLACES all children (the UI uses
  // `strip.textContent = ''` to clear the strip before re-rendering), and reading
  // it CONCATENATES descendant text (the T-015 mode cards render child spans).
  get textContent() { return this._text + this.children.map((ch) => ch.textContent).join(''); }
  set textContent(v) { this._text = v; for (const ch of this.children.slice()) ch.remove(); }
  get offsetWidth() { return 0; }
  scrollIntoView() {} // pan auto-follow is a no-op outside a real layout
  setAttribute(k, v) {
    this.attrs[k] = v;
    if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (m, c) => c.toUpperCase())] = v;
  }
  getAttribute(k) { return this.attrs[k]; }
  appendChild(el) { el.parentNode = this; this.children.push(el); return el; }
  insertBefore(el, ref) {
    el.parentNode = this;
    const i = this.children.indexOf(ref);
    if (i < 0) this.children.push(el); else this.children.splice(i, 0, el);
    return el;
  }
  remove() {
    if (!this.parentNode) return;
    const i = this.parentNode.children.indexOf(this);
    if (i >= 0) this.parentNode.children.splice(i, 1);
    this.parentNode = null;
  }
  matches(sel) {
    if (sel.startsWith('[')) {
      // Support both presence ([data-foo]) and value ([data-foo="bar"]) attribute
      // selectors (T-048 uses [data-band="easy"] to target a specific band tile).
      const m = sel.match(/^\[([^=\]]+)(?:=(?:"([^"]*)"|([^\]]*)))?\]$/);
      if (!m) return false;
      const name = m[1];
      if (m[2] === undefined && m[3] === undefined) return name in this.attrs;
      const want = m[2] !== undefined ? m[2] : m[3];
      return this.attrs[name] === want;
    }
    if (sel.startsWith('.')) return this._classes.has(sel.slice(1));
    return this.tagName === sel.toUpperCase();
  }
  closest(sel) { let n = this; while (n) { if (n.matches(sel)) return n; n = n.parentNode; } return null; }
  querySelector(sel) {
    for (const ch of this.children) {
      if (ch.matches(sel)) return ch;
      const hit = ch.querySelector(sel);
      if (hit) return hit;
    }
    return null;
  }
  querySelectorAll(sel, out = []) {
    for (const ch of this.children) {
      if (ch.matches(sel)) out.push(ch);
      ch.querySelectorAll(sel, out);
    }
    return out;
  }
  addEventListener(type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); }
  fire(type, ev) { for (const fn of this._listeners[type] || []) fn(ev); }
  getContext() { return { fillRect() {}, set fillStyle(v) {} }; }
}

export function el(tag, attrs = {}) {
  const e = new FakeEl(tag.toUpperCase());
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

// Minimal localStorage double for persistence tests (T-008). The page wraps every
// access in try/catch, so a missing method would also be survivable — but a faithful
// fake lets tests assert what got persisted and seed pre-boot state.
export function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    clear: () => { m.clear(); },
    snapshot: () => Object.fromEntries(m)
  };
}

// Mirror the <body> structure of src/index.src.html and boot the page's full <script>
// under the fake DOM. Returns { window, document, root, playScreen, board, overlay,
// retryBtn, nextBtn, hub, menuBtn, helpBtn, restartBtn, rulesBtn, rules, storage } with window.BWQ live.
// The rules explainer auto-shows on EVERY boot (T-020) — pre-suppressed by default
// (rules-optout seeded) so every existing flow test starts on a bare board; pass
// { firstRun: true } to exercise the real cold-storage boot path.
//
// T-052: a cold boot now lands on the MENU/hub, NOT a resumed level. To keep the dozens of
// in-level flow tests on a board, bootPage by default resumes into campaign play AFTER boot
// by firing the hub's Campaign tile — the real "Fortsæt" gesture (closeHub + playCampaign at
// the remembered position). Pass { enterPlay: false } to assert the raw boot-lands-on-hub
// behaviour (the hub showing, no level present). enterPlay defaults off on a cold-boot
// rules test ({ firstRun: true }), where the point is the rules-over-hub landing itself.
export function bootPage(scriptSource, storage = fakeStorage(),
                         { firstRun = false, intro = false, enterPlay = !firstRun } = {}) {
  if (!firstRun && storage.getItem('bunnys-word-quest-rules-optout') === null) {
    storage.setItem('bunnys-word-quest-rules-optout', '1');
  }
  const root = el('main');
  // T-027: the play screen (header + board + status) is wrapped in [data-play-screen],
  // a sibling of the hub screen — openHub() hides it, closeHub() shows it. The modals
  // (win/hub/quiz/rules/tutorial/devjump) stay as siblings of the wrapper on <main>.
  const playScreen = root.appendChild(el('div', { 'data-play-screen': '' }));
  const header = playScreen.appendChild(el('header'));
  header.appendChild(el('h1', { 'data-app-name': '' }));
  const menuBtn = header.appendChild(el('button', { 'data-menu': '' }));
  const helpBtn = header.appendChild(el('button', { 'data-help': '' }));
  const restartBtn = header.appendChild(el('button', { 'data-restart': '' })); // T-038
  const rulesBtn = header.appendChild(el('button', { 'data-rules': '' }));
  header.appendChild(el('span', { 'data-level': '' }));
  header.appendChild(el('span', { 'data-word-count': '' }));
  header.appendChild(el('div', { 'data-picto': '' }));
  header.appendChild(el('div', { 'data-strip': '' }));
  const viewport = playScreen.appendChild(el('div'));
  viewport.classList.add('board-viewport');
  const board = viewport.appendChild(el('div', { 'data-board': '' }));
  const bunny = board.appendChild(el('div', { 'data-bunny': '' }));
  bunny.appendChild(el('canvas', { 'data-bunny-canvas': '' }));
  playScreen.appendChild(el('p', { 'data-status': '' })).hidden = true;
  const overlay = root.appendChild(el('div', { 'data-overlay': '' }));
  overlay.hidden = true;
  overlay.appendChild(el('div', { 'data-overlay-brand': '' })); // T-015 brand line
  overlay.appendChild(el('div', { 'data-stars': '' }));
  overlay.appendChild(el('p', { 'data-overlay-text': '' }));
  const retryBtn = overlay.appendChild(el('button', { 'data-retry': '' }));
  const nextBtn = overlay.appendChild(el('button', { 'data-next': '' }));
  // Mode hub (T-008): main tiles / preset 1..36 picker / random minimum panel.
  const hub = root.appendChild(el('div', { 'data-hub': '' }));
  hub.hidden = true;
  hub.appendChild(el('h2', { 'data-hub-title': '' }));
  hub.appendChild(el('p', { 'data-lang-label': '' }));
  hub.appendChild(el('div', { 'data-lang-row': '' }));
  const hubMain = hub.appendChild(el('div', { 'data-hub-main': '' }));
  hubMain.appendChild(el('button', { 'data-mode-campaign': '' }));
  hubMain.appendChild(el('button', { 'data-mode-preset': '' }));
  hubMain.appendChild(el('button', { 'data-mode-random': '' }));
  hubMain.appendChild(el('button', { 'data-mode-quiz': '' }));
  const hubPreset = hub.appendChild(el('div', { 'data-hub-preset': '' }));
  hubPreset.hidden = true;
  hubPreset.appendChild(el('div', { 'data-preset-grid': '' }));
  const hubRandom = hub.appendChild(el('div', { 'data-hub-random': '' }));
  hubRandom.hidden = true;
  hubRandom.appendChild(el('p', { 'data-random-label': '' }));
  // T-048: Let/Mellem/Svær difficulty-band tiles (replaced the MIN. BANE stepper).
  const bandRow = hubRandom.appendChild(el('div', { 'data-random-bands': '' }));
  bandRow.appendChild(el('button', { 'data-band': 'easy' }));
  bandRow.appendChild(el('button', { 'data-band': 'medium' }));
  bandRow.appendChild(el('button', { 'data-band': 'hard' }));
  // T-050: the standalone Hangman tile's Let/Mellem/Svær band selector.
  const hubHangman = hub.appendChild(el('div', { 'data-hub-hangman': '' }));
  hubHangman.hidden = true;
  hubHangman.appendChild(el('p', { 'data-hangman-label': '' }));
  const hangmanBandRow = hubHangman.appendChild(el('div', { 'data-hangman-bands': '' }));
  hangmanBandRow.appendChild(el('button', { 'data-hangman-band': 'easy' }));
  hangmanBandRow.appendChild(el('button', { 'data-hangman-band': 'medium' }));
  hangmanBandRow.appendChild(el('button', { 'data-hangman-band': 'hard' }));
  hub.appendChild(el('button', { 'data-hub-back': '' }));
  // T-015 hub footer: studio mark + version tag (the version is stamped by build.mjs
  // into the BUILT artifact only, so under the fake DOM it must render empty).
  const hubFooter = hub.appendChild(el('div'));
  hubFooter.classList.add('hub-footer');
  hubFooter.appendChild(el('img', { 'data-studio-mark': '' }));
  hubFooter.appendChild(el('div', { 'data-version': '' }));
  // Hangman picture quiz (T-009): picture + masked-slot strip + tap-letter set.
  const quiz = root.appendChild(el('div', { 'data-quiz': '' }));
  quiz.hidden = true;
  quiz.appendChild(el('h2', { 'data-quiz-title': '' }));
  quiz.appendChild(el('div', { 'data-quiz-picto': '' }));
  quiz.appendChild(el('div', { 'data-quiz-strip': '' }));
  quiz.appendChild(el('p', { 'data-quiz-word': '' })).hidden = true; // T-019 reveal line
  quiz.appendChild(el('div', { 'data-quiz-letters': '' }));
  quiz.appendChild(el('p', { 'data-quiz-text': '' }));
  quiz.appendChild(el('button', { 'data-quiz-back': '' }));
  quiz.appendChild(el('button', { 'data-quiz-next': '' })).hidden = true;
  // Rules explainer (T-016, opt-out T-020): title + row list built by renderRules +
  // the "show rules at startup" checkbox + close button.
  const rules = root.appendChild(el('div', { 'data-rules-overlay': '' }));
  rules.hidden = true;
  rules.appendChild(el('h2', { 'data-rules-title': '' }));
  rules.appendChild(el('div', { 'data-rules-list': '' }));
  const atStart = rules.appendChild(el('input', { 'data-rules-atstart': '' }));
  atStart.checked = false;
  rules.appendChild(el('span', { 'data-rules-atstart-label': '' }));
  rules.appendChild(el('button', { 'data-rules-close': '' }));
  // T-024: recurring level-start intro banner + the one-time first-encounter tutorial
  // card. Suppressed by default (window.BWQ_SKIP_INTRO below) so existing flow tests
  // stay on a bare board; pass { intro: true } to bootPage to exercise the real path.
  const viewport2 = board.parentNode; // the .board-viewport added above
  viewport2.appendChild(el('div', { 'data-level-intro': '' })).hidden = true;
  viewport2.appendChild(el('div', { 'data-deadend': '' })).hidden = true; // T-045 dead-end banner
  viewport2.appendChild(el('div', { 'data-backtrack': '' })).hidden = true; // T-055 backtrack-allowed reminder
  const tutorial = root.appendChild(el('div', { 'data-tutorial': '' }));
  tutorial.hidden = true;
  tutorial.appendChild(el('h2', { 'data-tutorial-title': '' }));
  tutorial.appendChild(el('div', { 'data-tutorial-art': '' }));
  tutorial.appendChild(el('p', { 'data-tutorial-text': '' }));
  tutorial.appendChild(el('button', { 'data-tutorial-skip': '' })).hidden = true; // T-057 Skip (first panel only)
  tutorial.appendChild(el('button', { 'data-tutorial-ok': '' }));
  // T-026 hidden dev level-jump panel (triple-tap the version tag). Mirrored so the jump
  // flow + the inspect-only (no progress) contract can be unit-tested node-side.
  const devjump = root.appendChild(el('div', { 'data-devjump': '' }));
  devjump.hidden = true;
  devjump.appendChild(el('div')).classList.add('devjump-tag');
  devjump.appendChild(el('button', { 'data-devjump-dec': '' }));
  devjump.appendChild(el('input', { 'data-devjump-input': '' })).value = '1';
  devjump.appendChild(el('button', { 'data-devjump-inc': '' }));
  devjump.appendChild(el('button', { 'data-devjump-go': '' }));
  devjump.appendChild(el('button', { 'data-devjump-close': '' }));

  const document = {
    title: '',
    documentElement: { lang: 'da' },
    querySelector: (sel) => root.matches(sel) ? root : root.querySelector(sel),
    createElement: (tag) => new FakeEl(tag.toUpperCase())
  };
  const window = { _l: {}, addEventListener(type, fn) { this._l[type] = fn; } };
  // T-024: suppress the level-start intro banner + first-encounter tutorials by default so
  // existing flow tests boot onto a bare board; { intro: true } leaves them live.
  if (!intro) window.BWQ_SKIP_INTRO = true;
  // setTimeout runs synchronously: the tests assert end states, not animation timing.
  // localStorage is passed as a parameter so the page script's bare references hit
  // the fake (in the real browser they hit the global).
  new Function('window', 'document', 'setTimeout', 'localStorage', scriptSource)(
    window, document, (fn) => fn(), storage);
  // T-052: boot lands on the hub; resume into campaign play (the "Fortsæt" tile) so flow
  // tests have a board — closeHub + playCampaign(campaignCurrent), the same gesture a child
  // makes. Skipped for { enterPlay: false } (hub-landing assertions) and cold-boot rules tests.
  if (enterPlay) hubMain.querySelector('[data-mode-campaign]').fire('click');
  return { window, document, root, playScreen, board, overlay, retryBtn, nextBtn, hub, menuBtn,
           helpBtn, restartBtn, rulesBtn, rules, tutorial, devjump, storage };
}
