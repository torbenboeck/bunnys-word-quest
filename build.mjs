/* Bunny's Word Quest build:
   src/index.src.html (readable source)  ->  index.html (obfuscated deploy artifact).
   - minifies the <style> block
   - terser (mangle + compress) then javascript-obfuscator (moderate) on the <script>
   - reservedNames keep the test/e2e window API intact through obfuscation
   Edit src/index.src.html, never index.html. Run `npm run build` before committing runtime changes. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { minify } from 'terser';
import JavaScriptObfuscator from 'javascript-obfuscator';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(__dirname, 'src', 'index.src.html');
const OUT = path.join(__dirname, 'index.html');
const PKG = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
const VERSION = PKG.version;

// Identifiers that must survive obfuscation so tests + e2e can drive the game.
// window.BWQ is the runtime/e2e API (T-007); its method names are object-literal
// properties, which terser/obfuscator leave intact by default.
const RESERVED = [
  'BWQ_VERSION',
  'BWQ_SKIP_SPLASH', // e2e init seam (T-015): set before boot to skip the launch splash
  'BWQ'
];

const SEO_META = [
  '  <meta name="description" content="Bunny\'s Word Quest — a calm grid puzzle: walk the bunny across letter tiles to spell the word each picture shows. Three languages, mobile-first, no sign-up.">',
  '  <meta name="color-scheme" content="dark">',
  '  <meta property="og:title" content="Bunny\'s Word Quest">',
  '  <meta property="og:description" content="A calm letter-grid spelling game for early readers.">',
  '  <meta property="og:type" content="website">'
].join('\n');

// T-058: pull every CSS math function — calc()/min()/max()/clamp(), nesting included — out of
// the string before the whitespace pass, and put it back after. The pass strips spaces around
// `+` (needed for the adjacent-sibling combinator), but inside calc() the spaces around `+`
// and `-` are REQUIRED grammar: `calc(12px+var(--x))` is invalid and the browser drops the
// whole declaration silently. Subtraction happened to survive (`-` was never in the class),
// which is why the pre-existing calc(100vw - 24px) rules were fine and this only surfaced
// when the safe-area insets introduced `+`.
// Vendor prefixes included: -webkit-calc(a + b) has the same whitespace grammar, and the
// boundary check below treats `-` as an identifier char, so an unprefixed pattern would skip
// the `calc(` inside `-webkit-calc(` and corrupt it — the exact tripwire this change removes.
const MATH_FN = /^(?:-(?:webkit|moz|ms|o)-)?(?:calc|min|max|clamp)\(/i;
const IDENT_CHAR = /[A-Za-z0-9_-]/;

// Assumes comment-stripped CSS with no quoted strings containing an unbalanced paren — true of
// this stylesheet (the only quoted values are font names). A future `content:"calc("` would
// either swallow the sheet into one span or trip the unbalanced-paren throw below; teach this
// walker about quotes at that point rather than working around it.
function protectMath(css) {
  const spans = [];
  let out = '';
  for (let i = 0; i < css.length;) {
    // require a non-identifier boundary so only a real function token matches
    const boundary = i === 0 || !IDENT_CHAR.test(css[i - 1]);
    // window must fit the longest token, "-webkit-clamp(" (14 chars)
    const m = boundary ? MATH_FN.exec(css.slice(i, i + 14)) : null;
    if (!m) { out += css[i++]; continue; }
    // walk to the matching close paren so nested math functions come along in one span
    let depth = 0, j = i + m[0].length - 1;
    for (; j < css.length; j++) {
      if (css[j] === '(') depth++;
      else if (css[j] === ')' && --depth === 0) { j++; break; }
    }
    // An unbalanced paren would otherwise swallow the rest of the stylesheet into one span
    // and emit it unminified but syntactically broken — fail the build instead.
    if (depth !== 0) throw new Error(`build: unbalanced parenthesis in CSS near "${css.slice(i, i + 40)}"`);
    out += `__M${spans.push(css.slice(i, j)) - 1}__`;
    i = j;
  }
  return { out, spans };
}

function minifyCss(css) {
  const { out, spans } = protectMath(css.replace(/\/\*[\s\S]*?\*\//g, ''));
  return out
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}:;,>~+])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim()
    // Placeholders are bare identifiers, so the passes above leave them (and the single
    // spaces between adjacent values) intact. Restore each span, collapsing only the
    // whitespace that is safe to drop inside a math function — never around + or -.
    .replace(/__M(\d+)__/g, (_, n) => spans[Number(n)]
      .replace(/\s+/g, ' ').replace(/,\s/g, ',').replace(/\(\s/g, '('));
}

async function build() {
  const src = fs.readFileSync(SRC, 'utf8');

  const styleM = src.match(/<style>([\s\S]*?)<\/style>/i);
  if (!styleM) throw new Error('build: no <style> block found in source');
  const minCss = minifyCss(styleM[1]);

  const scriptM = src.match(/<script>([\s\S]*?)<\/script>/i);
  if (!scriptM) throw new Error('build: no <script> block found in source');
  const rawJs = scriptM[1];

  const ter = await minify(rawJs, {
    compress: { passes: 2 },
    mangle: true,
    format: { comments: false }
  });
  if (ter.error) throw ter.error;

  const obf = JavaScriptObfuscator.obfuscate(ter.code, {
    compact: true,
    stringArray: true,
    stringArrayThreshold: 0.75,
    stringArrayEncoding: ['base64'],
    identifierNamesGenerator: 'hexadecimal',
    controlFlowFlattening: false,
    deadCodeInjection: false,
    selfDefending: true,
    disableConsoleOutput: true,
    renameGlobals: true,
    reservedNames: RESERVED.map(n => '^' + n + '$')
  }).getObfuscatedCode();

  const versionTag = '\n  <script>window.BWQ_VERSION = "' + VERSION + '";</script>';
  // NB: run the <script> replace BEFORE injecting the version <script> via the title,
  // so the non-greedy match consumes the (single) main script, not the version tag.
  const out = src
    .replace(/<style>[\s\S]*?<\/style>/i, () => '<style>' + minCss + '</style>')
    .replace(/<script>[\s\S]*?<\/script>/i, () => '<script>' + obf + '</script>')
    // Keep the SOURCE's <title> (the da-DK default-locale store name, spec/05 — the
    // boot script re-asserts it from INLINE_DICTS meta.appName); only append SEO meta
    // + the version tag. og:* stays English marketing copy (informative, not the title).
    .replace(/<title>[\s\S]*?<\/title>/i, (m) => m + '\n' + SEO_META + versionTag);

  fs.writeFileSync(OUT, out, 'utf8');
  const kb = (Buffer.byteLength(out, 'utf8') / 1024).toFixed(1);
  console.log(`build: wrote index.html v${VERSION} (${kb} kB) — css ${minCss.length}b, js ${obf.length}b obfuscated`);
}

build().catch(e => { console.error('build failed:', e); process.exit(1); });
