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
//   - .well-known/           (TWA: Digital Asset Links — assetlinks.json proves the Play app
//                            dk.tbjensen.bunny.wordquest owns this origin; must reach the
//                            publish-dir root or the Android app shows browser UI)
//   - privacy.html           (Play-required privacy policy URL — target audience includes
//                            children, so the listing cannot ship without it)
//   - terms.html             (terms of use, linked from the store listing; ships exactly like
//                            privacy.html)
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
// assetFilter, assetLinkProblems) so tests/deploy.test.mjs can assert what ships without
// running a deploy; importing this module is side-effect-free (main() only runs as the CLI
// entry point).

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
    .concat(["service-worker.js", "_headers", "privacy.html", "terms.html"]);
}

// --- TWA Digital Asset Links validation -------------------------------------------------
// A syntactically fine assetlinks.json with a fake fingerprint is INERT: Android fetches it,
// fails to match the installed app's signing cert, and silently falls back to browser UI —
// exactly the failure the file exists to prevent, with no error anywhere. "It parses" and
// "it has some fingerprints" are therefore not enough; the fingerprints must be REAL. Google
// requires uppercase colon-separated hex, 32 octets (SHA-256).
export const TWA_PACKAGE = "dk.tbjensen.bunny.wordquest";
export const TWA_RELATION = "delegate_permission/common.handle_all_urls";
export const FINGERPRINT_RE = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

// Returns a list of human-readable problems; [] means the file is publishable. Pure (text in,
// strings out) so tests can drive it with synthetic fixtures as well as the real file.
export function assetLinkProblems(text) {
  const problems = [];
  let statements;
  try {
    statements = JSON.parse(text);
  } catch (e) {
    return [`not valid JSON (${e.message})`];
  }
  if (!Array.isArray(statements) || statements.length === 0) {
    return ["must be a non-empty array of Digital Asset Links statements"];
  }
  const st = statements.find((s) => s && s.target && s.target.package_name === TWA_PACKAGE);
  if (!st) return [`no statement for package ${TWA_PACKAGE}`];

  if (!Array.isArray(st.relation) || !st.relation.includes(TWA_RELATION)) {
    problems.push(`the ${TWA_PACKAGE} statement must grant ${TWA_RELATION}`);
  }
  if (st.target.namespace !== "android_app") {
    problems.push(`the ${TWA_PACKAGE} statement must use namespace "android_app"`);
  }
  // Every statement is checked, not just ours: the file ships wholesale, so a stale or
  // placeheld entry for some other package would otherwise reach production unvalidated.
  for (const s of statements) {
    const where = s?.target?.package_name ? `${s.target.package_name}: ` : "";
    const prints = s?.target?.sha256_cert_fingerprints;
    if (!Array.isArray(prints) || prints.length === 0) {
      problems.push(`${where}sha256_cert_fingerprints must list at least one fingerprint`);
      continue;
    }
    for (const fp of prints) {
      if (typeof fp === "string" && /^REPLACE_WITH_/.test(fp)) {
        problems.push(`${where}fingerprint placeholder "${fp}" was never filled in — see docs/twa-release.md`);
      } else if (typeof fp !== "string" || !FINGERPRINT_RE.test(fp)) {
        problems.push(`${where}fingerprint ${JSON.stringify(fp)} is not an uppercase colon-separated 32-octet SHA-256`);
      }
    }
  }
  return problems;
}

// Advisory (never fatal): with only the upload key listed, a locally-installed bubblewrap APK
// verifies but the Play-installed app does not — Play re-signs with its own App Signing key.
export function assetLinkAdvisory(text) {
  let prints;
  try {
    // Across EVERY statement for our package — Google accepts the fingerprints split over
    // several statements, and reading only the first would fire a false advisory.
    prints = JSON.parse(text)
      .filter((s) => s?.target?.package_name === TWA_PACKAGE)
      .flatMap((s) => s.target.sha256_cert_fingerprints || []);
  } catch { return null; }
  // Count DISTINCT fingerprints: a duplicated entry is still just the upload key, and must not
  // silently suppress the warning by making the list look two-deep.
  if (Array.isArray(prints) && new Set(prints).size === 1) {
    return "deploy: note — assetlinks.json lists ONE fingerprint. Until the Play App Signing"
      + " SHA-256 is appended (Play Console -> App integrity), the Play-installed TWA still"
      + " shows browser UI. See docs/twa-release.md.";
  }
  return null;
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

  // Play-listing precondition: the privacy policy URL is a hard blocker for a release whose
  // target audience includes children, so a missing file must abort here rather than deploy
  // green and leave the listing pointing at Cloudflare's SPA fallback (i.e. the game page).
  if (!fs.existsSync(path.join(ROOT, "privacy.html"))) {
    console.error("deploy: privacy.html not found at the repo root — the Play listing requires a reachable privacy policy (docs/twa-release.md)");
    process.exit(1);
  }
  if (!fs.existsSync(path.join(ROOT, "terms.html"))) {
    console.error("deploy: terms.html not found at the repo root — the store listing links the terms of use");
    process.exit(1);
  }

  // TWA precondition: present, well-formed, and carrying REAL fingerprints. Checked before
  // any copying so --dry-run reports it too, and so a placeholder can never be published.
  const wellKnownDir = path.join(ROOT, ".well-known");
  const assetLinksPath = path.join(wellKnownDir, "assetlinks.json");
  if (!fs.existsSync(assetLinksPath)) {
    console.error("deploy: .well-known/assetlinks.json not found at the repo root — it is part of the runnable set (docs/twa-release.md)");
    process.exit(1);
  }
  const assetLinksText = fs.readFileSync(assetLinksPath, "utf8");
  const problems = assetLinkProblems(assetLinksText);
  if (problems.length) {
    console.error("deploy: .well-known/assetlinks.json is not publishable —");
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  const advisory = assetLinkAdvisory(assetLinksText);
  if (advisory) console.warn(advisory);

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
    // TWA Digital Asset Links: Cloudflare's SPA fallback answers /.well-known/assetlinks.json
    // with index.html when the file is missing, so shipping it here is the only thing that
    // makes the real JSON reachable. Guarded like every other copy — the precondition above
    // already aborted on a missing dir, but cpSync would otherwise throw a raw ENOENT stack
    // for anyone calling copyInto directly.
    if (fs.existsSync(wellKnownDir)) {
      fs.cpSync(wellKnownDir, path.join(destDir, ".well-known"), {
        recursive: true,
        filter: assetFilter, // same exclusion rule as assets/ — never ship a stray archive
      });
    }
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
      if (!fs.existsSync(path.join(d, ".well-known", "assetlinks.json"))) {
        console.error(`deploy: .well-known/assetlinks.json missing from ${path.relative(ROOT, d)} — TWA asset links did not ship`); process.exit(1);
      }
      // rootRuntimeFiles copies with an existsSync guard, so a vanished privacy.html would
      // otherwise be skipped in silence and the Play listing's policy URL would 404 (or, on
      // CF Pages, quietly serve the game). Assert it landed.
      if (!fs.existsSync(path.join(d, "privacy.html"))) {
        console.error(`deploy: privacy.html missing from ${path.relative(ROOT, d)} — the Play-required privacy policy did not ship`); process.exit(1);
      }
      if (!fs.existsSync(path.join(d, "terms.html"))) {
        console.error(`deploy: terms.html missing from ${path.relative(ROOT, d)} — the terms of use did not ship`); process.exit(1);
      }
    }
    console.log(`deploy: wrote deploy/${VERSION}/ and deploy/latest/ (${spriteCount} concept sprites). Open deploy/latest/index.html.`);
  }
}

// Run the deploy only when invoked directly (node scripts/deploy.mjs); importing the module
// for its exported helpers (rootRuntimeFiles/assetFilter) is side-effect-free.
const isMain = import.meta.url === pathToFileURL(process.argv[1] || "").href;
if (isMain) main();
