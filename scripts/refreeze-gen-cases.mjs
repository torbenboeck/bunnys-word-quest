// Deliberately refreeze the generator-sourced cases in spec/oracle/levels.json from the
// CURRENT engine (the drift-alarm procedure documented in levels.json's $comment): run it
// ONLY when generation legitimately changed — e.g. T-006 replacing the provisional catalog
// with the binding one — never to paper over an unexplained freeze failure. Hand-authored
// cases are never touched (the splice below replaces the trailing generator block only,
// preserving the file's hand-formatted style). Usage: node scripts/refreeze-gen-cases.mjs
import fs from 'node:fs';
import path from 'node:path';
import { extractEngine, ORACLE_DIR } from '../tests/helpers.mjs';

const { detSeed, genLevel, solveLevel } = extractEngine();
const FILE = path.join(ORACLE_DIR, 'levels.json');
const text = fs.readFileSync(FILE, 'utf8');
const doc = JSON.parse(text);

const genCases = doc.cases.filter((c) => c.source === 'generator');
if (genCases.length === 0) throw new Error('no generator-sourced cases to refreeze');
const firstGenIdx = doc.cases.findIndex((c) => c.source === 'generator');
if (doc.cases.slice(firstGenIdx).some((c) => c.source !== 'generator')) {
  throw new Error('generator cases must form the trailing block of cases[] (splice assumption)');
}

// Match the file's hand-authored formatting: inline {grid,start,words,wordPath-cell}
// objects, one cells row / one word path per line, 2-space indent steps from depth 2.
const cell = (p) => `{ "r": ${p.r}, "c": ${p.c} }`;
function fmtCase(c) {
  const L = c.level;
  const words = L.words.length === 1
    ? `[${L.words.map((w) => `{ "concept": "${w.concept}", "word": "${w.word}" }`).join('')}]`
    : `[\n${L.words.map((w) => `          { "concept": "${w.concept}", "word": "${w.word}" }`).join(',\n')}\n        ]`;
  return `    {
      "name": "${c.name}",
      "source": "generator",
      "notes": ${JSON.stringify(c.notes)},
      "level": {
        "schemaVersion": ${L.schemaVersion},
        "d": ${L.d},
        "seed": ${L.seed},
        "locale": "${L.locale}",
        "grid": { "rows": ${L.grid.rows}, "cols": ${L.grid.cols} },
        "start": { "r": ${L.start.r}, "c": ${L.start.c} },
        "cells": [
${L.cells.map((row) => `          "${row}"`).join(',\n')}
        ],
        "words": ${words},
        "maxMoves": ${L.maxMoves}
      },
      "expected": {
        "solvable": ${c.expected.solvable},
        "minMoves": ${c.expected.minMoves},
        "wordPaths": [
${c.expected.wordPaths.map((p) => `          [${p.map(cell).join(', ')}]`).join(',\n')}
        ]
      }
    }`;
}

for (const c of genCases) {
  const { d, locale } = c.level;
  const seed = detSeed(d);
  const level = genLevel(d, seed, locale);
  const res = solveLevel(level);
  if (!res.solvable) throw new Error(`${c.name}: regenerated level must be solvable`);
  c.level = level;
  c.expected = { solvable: res.solvable, minMoves: res.minMoves, wordPaths: res.wordPaths };
  const words = level.words.map((w) => w.word).join(', ');
  c.notes = `Freeze of genLevel(${d}, detSeed(${d}), '${locale}') under the T-014 full-letter-grid `
    + `rules, refrozen for T-030 (catalog 80->180: the larger eligible word pool changed the `
    + `deterministic selection stream; docs/decisions.md). `
    + `${level.grid.rows}x${level.grid.cols}, word chain: ${words}; oracle minMoves ${res.minMoves} `
    + `<= maxMoves ${level.maxMoves}.`;
  console.log(`${c.name}: ${level.grid.rows}x${level.grid.cols} [${words}] minMoves=${res.minMoves} maxMoves=${level.maxMoves}`);
}

// Splice: keep everything before the first generator case verbatim, re-emit the
// generator block, close the array/object exactly as before. EOL-agnostic: locate the
// case's opening brace from its (unique) name key, then cut at that line's start; emit
// with the file's own line endings.
const nameIdx = text.indexOf(`"name": "${genCases[0].name}"`);
if (nameIdx < 0) throw new Error('could not locate the generator block in levels.json');
const braceIdx = text.lastIndexOf('{', nameIdx);
const spliceAt = text.lastIndexOf('\n', braceIdx) + 1;
const eol = text.includes('\r\n') ? '\r\n' : '\n';
const block = (genCases.map(fmtCase).join(',\n') + '\n  ]\n}\n').replace(/\n/g, eol);
fs.writeFileSync(FILE, text.slice(0, spliceAt) + block);
JSON.parse(fs.readFileSync(FILE, 'utf8')); // sanity: still valid JSON
console.log('levels.json refrozen (generator-sourced cases only)');
