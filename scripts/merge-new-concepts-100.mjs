// One-off T-030 merge helper: integrate the 100 machine-verified new concepts
// (assets/_src/new-concepts-100.json + .manifest.json) into the three live artifacts —
// catalog.json (source of truth), the inline CATALOG in src/index.src.html, and
// assets/_src/assets.json (manifest, marked pending:true until Codex generates the sprites).
// Each write preserves the target file's existing EOL/formatting for a minimal diff.
// Idempotent guard: refuses to run if any new id is already present.
import fs from 'node:fs';

const nw = JSON.parse(fs.readFileSync('assets/_src/new-concepts-100.json', 'utf8')).concepts;
const man = JSON.parse(fs.readFileSync('assets/_src/new-concepts-100.manifest.json', 'utf8')).assets;

// ---------- 1) catalog.json (CRLF, JSON.stringify(…,2) format) ----------
const catObj = JSON.parse(fs.readFileSync('catalog.json', 'utf8'));
catObj.$comment =
  'SOURCE OF TRUTH for the binding concept catalog (spec/02-content-catalog.md). T-030 expansion: 180 concepts, tiered 52 easy (3-4 letters, difficulty 1) / 76 core (4-5, difficulty 4) / 52 long (5-7, difficulty 9); lengths hold in ALL three locales. Must stay content-identical with the inline CATALOG in src/index.src.html — tests/catalog.test.mjs enforces the sync and every curation rule (single token per locale, uppercase locale alphabet, no SS-for-ß tile, one image per concept). Sprites for the 100 T-030 ids come from the Codex art track (assets/_src/GENERATE-WITH-CODEX.md); their assets/_src/assets.json entries are pending:true so validate-assets.mjs warns (not fails) until the PNGs land.';
const beforeIds = new Set(catObj.concepts.map(c => c.id));
for (const c of nw) {
  if (beforeIds.has(c.id)) throw new Error('duplicate id ' + c.id);
  catObj.concepts.push({ id: c.id, image: c.image, words: c.words, difficulty: c.difficulty, tags: c.tags });
}
fs.writeFileSync('catalog.json', JSON.stringify(catObj, null, 2).replace(/\n/g, '\r\n') + '\r\n');
console.log('catalog.json concepts now', catObj.concepts.length);

// ---------- 2) assets/_src/assets.json (LF, compact one-line entries; append pending) ----------
let assets = fs.readFileSync('assets/_src/assets.json', 'utf8');
assets = assets.replace(
  'gen-image manifest for the 80 concept sprites.',
  'gen-image manifest for the 180 concept sprites (80 launch + 100 T-030; the latter carry pending:true until the Codex art track generates them).'
);
const esc = s => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
const newLines = man.map(a =>
  '    { "id": "' + a.id + '", "file": "' + a.file + '", "type": "' + a.type +
  '", "size": "' + a.size + '", "background": "' + a.background +
  '", "pending": true, "prompt": "' + esc(a.prompt) + '" }'
);
const marker = '\n  ]\n}';
const idx = assets.lastIndexOf(marker);
if (idx < 0) throw new Error('assets close marker not found');
const head = assets.slice(0, idx); // ends right after the last existing entry "… }"
const tail = assets.endsWith('\n') ? '\n' : '';
fs.writeFileSync('assets/_src/assets.json', head + ',\n' + newLines.join(',\n') + marker + tail);
const reparsed = JSON.parse(fs.readFileSync('assets/_src/assets.json', 'utf8'));
console.log('assets/_src/assets.json assets now', reparsed.assets.length,
  '| last entry pending:', reparsed.assets[reparsed.assets.length - 1].pending);

// ---------- 3) inline CATALOG in src/index.src.html ----------
let src = fs.readFileSync('src/index.src.html', 'utf8');
const eol = src.includes('\r\n') ? '\r\n' : '\n';
const q = s => "'" + s + "'";
const lineFor = c => {
  const idTok = (q(c.id) + ',').padEnd(11);
  const imgTok = (q(c.image) + ',').padEnd(28);
  const da = (q(c.words['da-DK']) + ',').padEnd(10);
  const en = (q(c.words['en-US']) + ',').padEnd(10);
  const de = q(c.words['de-DE']);
  const tags = '[' + c.tags.map(q).join(', ') + ']';
  return '  { id: ' + idTok + 'image: ' + imgTok + 'difficulty: ' + c.difficulty +
    ', tags: ' + tags + ', words: { ' + "'da-DK': " + da + "'en-US': " + en + "'de-DE': " + de + ' } } },';
};
const block = nw.map(lineFor).join(eol);
const hammerIdx = src.indexOf("{ id: 'hammer',");
if (hammerIdx < 0) throw new Error('hammer CATALOG line not found');
const closeIdx = src.indexOf(eol + '];', hammerIdx);
if (closeIdx < 0) throw new Error('CATALOG close (];) not found after hammer');
src = src.slice(0, closeIdx) + eol + block + src.slice(closeIdx);
fs.writeFileSync('src/index.src.html', src);
console.log('inline CATALOG updated; eol =', JSON.stringify(eol));
