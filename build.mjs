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

function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}:;,>~+])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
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
