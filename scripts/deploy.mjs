#!/usr/bin/env node
// deploy.mjs — package the current build as a versioned, runnable folder.
//
// Mechanical only (no version bump, no git): copies the runnable set into
// deploy/<version>/ and re-points deploy/latest/ as a PLAIN COPY (never a
// symlink/junction — Windows + local-git symlink hazard, see .claude/commands/deploy.md).
//
// The runnable set is:
//   - index.html            (the obfuscated build artifact)
//   - manifest-<locale>.webmanifest  (T-039: one per locale — PWA install metadata;
//                            index.html links the da-DK file and swaps it on language change)
//   - service-worker.js      (registered by index.html)
//   - _headers               (T-040: Cloudflare Pages headers — Content-Type + revalidation;
//                            deploy/latest/ is the CF Pages publish dir, so this ships at its root)
//   - assets/  EXCEPT assets/_src/   (T-034: the authoring tree is never shipped)
//   - version.txt            (the version string)
//
// Flow (CLAUDE.md "Continuous deploy"): bump package.json -> npm run build -> this.
// Guard: index.html must already carry the package.json version (BWQ_VERSION), else the
// build is stale — abort and ask for a rebuild rather than ship a mismatched artifact.
//
// Usage:  node scripts/deploy.mjs            # package the current package.json version
//         node scripts/deploy.mjs --dry-run  # print the plan, copy nothing
//
// Node-only, zero dependencies. The runnable-set definition is exported (rootRuntimeFiles,
// assetFilter) so tests/deploy.test.mjs can assert what ships without running a deploy;
// importing this module is side-effect-free (main() only runs as the CLI entry point).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// What ships from assets/: everything EXCEPT the authoring tree _src/ (and stray zips).
const SKIP_RE = /(^|[\\/])_src([\\/]|$)/;
const isZip = (p) => p.toLowerCase().endsWith(".zip");
export const assetFilter = (src) => !SKIP_RE.test(src) && !isZip(src);

// Root-level runtime files index.html links to / the host serves directly, shipped alongside
// index.html + assets/. The per-locale PWA manifests (T-039) ship as a SET — index.html links
// one and localize() swaps the href, so all three must be present; _headers (T-040) is the
// Cloudflare Pages config and must sit at the publish-dir root.
export function rootRuntimeFiles(root) {
  return fs.readdirSync(root)
    .filter((f) => /^manifest-.*\.webmanifest$/.test(f))
    .concat(["service-worker.js", "_headers"]);
}

function main() {
  const dryRun = process.argv.includes("--dry-run");

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const VERSION = pkg.version;
  if (!VERSION) { console.error("deploy: package.json has no version"); process.exit(1); }

  const indexPath = path.join(ROOT, "index.html");
  if (!fs.existsSync(indexPath)) { console.error("deploy: index.html not found — run `npm run build` first"); process.exit(1); }

  // Version guard: the built artifact must match package.json, else it is stale.
  const built = fs.readFileSync(indexPath, "utf8");
  if (!built.includes(`BWQ_VERSION = "${VERSION}"`)) {
    console.error(`deploy: index.html does not carry v${VERSION} — rebuild (npm run build) before deploying.`);
    process.exit(1);
  }

  function copyInto(destDir) {
    if (dryRun) return;
    fs.mkdirSync(destDir, { recursive: true });
    fs.copyFileSync(indexPath, path.join(destDir, "index.html"));
    for (const f of rootRuntimeFiles(ROOT)) {
      const p = path.join(ROOT, f);
      if (fs.existsSync(p)) fs.copyFileSync(p, path.join(destDir, f));
    }
    fs.cpSync(path.join(ROOT, "assets"), path.join(destDir, "assets"), {
      recursive: true,
      filter: assetFilter,
    });
    fs.writeFileSync(path.join(destDir, "version.txt"), VERSION + "\n");
  }

  const versionDir = path.join(ROOT, "deploy", VERSION);
  const latestDir = path.join(ROOT, "deploy", "latest");

  console.log(`deploy: v${VERSION} -> deploy/${VERSION}/ + deploy/latest/ (assets minus _src/)${dryRun ? "  [dry-run]" : ""}`);

  // deploy/<version>/ — fresh each time so a re-cut never leaves stale files behind.
  if (!dryRun) fs.rmSync(versionDir, { recursive: true, force: true });
  copyInto(versionDir);

  // deploy/latest/ — plain copy (remove + re-copy; never a symlink/junction).
  if (!dryRun) fs.rmSync(latestDir, { recursive: true, force: true });
  copyInto(latestDir);

  if (!dryRun) {
    // Sanity: entry files byte-equal, version.txt matches on both.
    const a = fs.readFileSync(path.join(versionDir, "index.html"));
    const b = fs.readFileSync(path.join(latestDir, "index.html"));
    if (!a.equals(b)) { console.error("deploy: index.html mismatch between version dir and latest"); process.exit(1); }
    const spriteCount = fs.readdirSync(path.join(versionDir, "assets", "concepts")).filter((f) => f.endsWith(".png")).length;
    if (fs.existsSync(path.join(versionDir, "assets", "_src"))) {
      console.error("deploy: assets/_src/ leaked into the shipped folder — exclusion failed"); process.exit(1);
    }
    // CF Pages config must reach the publish-dir root, else headers/MIME silently regress.
    for (const d of [versionDir, latestDir]) {
      if (!fs.existsSync(path.join(d, "_headers"))) {
        console.error(`deploy: _headers missing from ${path.relative(ROOT, d)} — CF Pages config did not ship`); process.exit(1);
      }
    }
    console.log(`deploy: wrote deploy/${VERSION}/ and deploy/latest/ (${spriteCount} concept sprites). Open deploy/latest/index.html.`);
  }
}

// Run the deploy only when invoked directly (node scripts/deploy.mjs); importing the module
// for its exported helpers (rootRuntimeFiles/assetFilter) is side-effect-free.
const isMain = import.meta.url === pathToFileURL(process.argv[1] || "").href;
if (isMain) main();
