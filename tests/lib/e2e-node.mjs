/* e2e Node shim (T-011): playwright-core >= 1.60 requires Node >= 18, but the
   PATH `node` on a dev machine may be older (nvm keeps several versions side by
   side). The unit suite deliberately stays Node-16-clean (zero-dep `node --test`),
   so only the e2e entrypoints call this: when the running Node is too old, find a
   newer LOCAL install (BWQ_NODE env override, then the nvm version dirs) and
   re-exec the same script on it. On CI / a modern PATH node this is a no-op.
   No global state is touched — the active nvm version is never switched. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const MIN_MAJOR = 18;

function newestNodeIn(root) {
  let entries = [];
  try { entries = fs.readdirSync(root); } catch (e) { return null; }
  const versions = entries
    .map((e) => /^v(\d+)\.(\d+)\.(\d+)$/.exec(e))
    .filter(Boolean)
    .map((m) => ({ dir: m[0], key: [+m[1], +m[2], +m[3]] }))
    .filter((v) => v.key[0] >= MIN_MAJOR)
    .sort((a, b) => b.key[0] - a.key[0] || b.key[1] - a.key[1] || b.key[2] - a.key[2]);
  for (const v of versions) {
    const exe = process.platform === 'win32'
      ? path.join(root, v.dir, 'node.exe')
      : path.join(root, v.dir, 'bin', 'node');
    if (fs.existsSync(exe)) return exe;
  }
  return null;
}

export function ensureModernNode() {
  if (Number(process.versions.node.split('.')[0]) >= MIN_MAJOR) return;
  const candidates = [];
  if (process.env.BWQ_NODE) candidates.push(process.env.BWQ_NODE);
  const roots = [
    process.env.NVM_HOME,                                                   // nvm-windows
    process.env.APPDATA && path.join(process.env.APPDATA, 'nvm'),           // nvm-windows default
    process.env.NVM_DIR && path.join(process.env.NVM_DIR, 'versions', 'node') // posix nvm
  ].filter(Boolean);
  for (const root of roots) {
    const exe = newestNodeIn(root);
    if (exe) candidates.push(exe);
  }
  const exe = candidates.find((c) => fs.existsSync(c));
  if (!exe) {
    console.error(
      `e2e needs Node >= ${MIN_MAJOR} (playwright-core requirement); this is ` +
      `${process.versions.node} and no newer local install was found. ` +
      `Install Node ${MIN_MAJOR}+ or point BWQ_NODE at a node executable.`
    );
    process.exit(1);
  }
  const res = spawnSync(exe, process.argv.slice(1), { stdio: 'inherit' });
  process.exit(res.status === null ? 1 : res.status);
}
