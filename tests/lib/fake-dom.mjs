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
  // `strip.textContent = ''` to clear the strip before re-rendering).
  get textContent() { return this._text; }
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
    if (sel.startsWith('[data-')) return ('data-' + sel.slice(6, -1)) in this.attrs;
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

// Mirror the <body> structure of src/index.src.html and boot the page's full <script>
// under the fake DOM. Returns { window, document, root, board, overlay, retryBtn,
// nextBtn } with window.BWQ live.
export function bootPage(scriptSource) {
  const root = el('main');
  const header = root.appendChild(el('header'));
  header.appendChild(el('h1', { 'data-app-name': '' }));
  header.appendChild(el('span', { 'data-level': '' }));
  header.appendChild(el('span', { 'data-word-count': '' }));
  header.appendChild(el('div', { 'data-picto': '' }));
  header.appendChild(el('div', { 'data-strip': '' }));
  const viewport = root.appendChild(el('div'));
  viewport.classList.add('board-viewport');
  const board = viewport.appendChild(el('div', { 'data-board': '' }));
  const bunny = board.appendChild(el('div', { 'data-bunny': '' }));
  bunny.appendChild(el('canvas', { 'data-bunny-canvas': '' }));
  root.appendChild(el('p', { 'data-status': '' })).hidden = true;
  const overlay = root.appendChild(el('div', { 'data-overlay': '' }));
  overlay.hidden = true;
  overlay.appendChild(el('div', { 'data-stars': '' }));
  overlay.appendChild(el('p', { 'data-overlay-text': '' }));
  const retryBtn = overlay.appendChild(el('button', { 'data-retry': '' }));
  const nextBtn = overlay.appendChild(el('button', { 'data-next': '' }));

  const document = {
    title: '',
    querySelector: (sel) => root.matches(sel) ? root : root.querySelector(sel),
    createElement: (tag) => new FakeEl(tag.toUpperCase())
  };
  const window = { _l: {}, addEventListener(type, fn) { this._l[type] = fn; } };
  // setTimeout runs synchronously: the tests assert end states, not animation timing.
  new Function('window', 'document', 'setTimeout', scriptSource)(window, document, (fn) => fn());
  return { window, document, root, board, overlay, retryBtn, nextBtn };
}
