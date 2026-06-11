import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Paths derive from this file's location so tests run from any checkout.
export const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// Unit tests read the readable source; e2e (T-011) drives the built/obfuscated artifact.
export const SRC_PATH = path.join(REPO, 'src', 'index.src.html');
export const BUILT_PATH = path.join(REPO, 'index.html');
export const URL = pathToFileURL(BUILT_PATH).href;
export const ORACLE_DIR = path.join(REPO, 'spec', 'oracle');

// Raw engine region between the anchors — also used by the purity test.
export function engineSource() {
  const html = fs.readFileSync(SRC_PATH, 'utf8');
  const s = html.indexOf('// @@ENGINE_START@@');
  const e = html.indexOf('// @@ENGINE_END@@');
  if (s < 0 || e < 0) throw new Error('engineSource: engine anchors not found in src/index.src.html');
  return html.slice(s, e);
}

// Evaluate the engine region (node-side, DOM-free by construction) and hand back its API.
export function extractEngine() {
  return new Function(engineSource() +
    '\nreturn { DIRS8, ROUTE_CAP, WordGrid, initialState, applyStep, solveLevel,' +
    ' mulberry32, detSeed, difficultyParams, CATALOG, carveRoute, fillBoard,' +
    ' enterableLetterCells, reachableCleanup, generateCore, genLevel };')();
}

export function loadExampleLevels() {
  const dir = path.join(ORACLE_DIR, 'examples');
  return fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort()
    .map(f => ({ file: f, level: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }));
}
