# Cloudflare Pages — continuous deployment (T-040)

Bunny's Word Quest ships as a **committed, pre-built static site**: the autonomous loop bumps
the version, rebuilds, and runs `node scripts/deploy.mjs`, which writes the runnable set into
`deploy/<version>/` and re-points `deploy/latest/` (a plain copy). Cloudflare Pages' GitHub
integration then publishes `deploy/latest/` automatically on every human push to `main`.

> **Why a sub-folder, not the repo root?** Unlike Bunny's Math Quest (whose root *is* the
> site, published via `netlify.toml` `publish = "."`), word-quest's repo root carries the
> unobfuscated source `src/` and the authoring tree `assets/_src/`. Publishing the root would
> leak both. `deploy/latest/` is the clean, ship-only set (`index.html`, the three
> `manifest-<locale>.webmanifest` files, `service-worker.js`, `assets/` minus `_src/`,
> `_headers`, `.well-known/assetlinks.json`, `privacy.html`, `version.txt`).

## One-time human setup (the loop cannot push or touch Cloudflare)

In the Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git**:

1. **Connect the GitHub repo** `torbenboeck/bunnys-word-quest` (authorize Cloudflare's GitHub
   app for the repo if not already).
2. **Production branch:** `main`. *(The local branch was renamed `master` → `main`; finish the
   GitHub side first — see the "Human follow-up" note in `tasks.md`: push `main`, set it as the
   GitHub default branch, delete `origin/master`.)*
3. **Build settings:**
   - **Framework preset:** `None`
   - **Build command:** *(leave empty — the site is pre-built and committed)*
   - **Build output directory:** `deploy/latest`
4. **Save and Deploy.** HTTPS is automatic, so the PWA is installable (service worker +
   per-locale manifests served over TLS).

After the first deploy, every human `git push` to `main` triggers a new Cloudflare Pages
deploy of `deploy/latest/`.

## How `_headers` keeps deploys fresh

`deploy/latest/_headers` (shipped by `scripts/deploy.mjs`, mirroring math-quest's
`netlify.toml`) sets, for the entry document, the service worker, and the manifests:

| Path | Content-Type | Cache-Control |
|------|--------------|---------------|
| `/index.html` | `text/html; charset=utf-8` | `public, max-age=0, must-revalidate` |
| `/service-worker.js` | `text/javascript; charset=utf-8` | `public, max-age=0, must-revalidate` |
| `/manifest-*.webmanifest` | `application/manifest+json; charset=utf-8` | `public, max-age=0, must-revalidate` |
| `/.well-known/assetlinks.json` | `application/json; charset=utf-8` | `public, max-age=0, must-revalidate` |

`must-revalidate` means a returning player's browser always revalidates these four against the
new deploy instead of serving them stale, so an updated `service-worker.js` (the network-first
runtime cache `bwq-runtime-v1`) and refreshed PWA install metadata are picked up on the next
load. Sprites and icons keep Cloudflare's defaults — they are versioned by the deploy folder
and never edited in place.

`tests/deploy.test.mjs` asserts `_headers` is in the runnable set, declares all four rules, and
that all four revalidate (the count is asserted too, so a renamed rule cannot make the check
vacuously green) — a regression fails the build gate. The asset-links rule is revalidated for the
same reason: a fingerprint update (an upload-key reset, or appending the Play App Signing cert)
must propagate immediately rather than sit stale while the TWA shows browser UI.

**Watch out for the SPA fallback.** Cloudflare Pages answers a missing path with `index.html`, so
`/.well-known/assetlinks.json` and `/privacy.html` returning *something* proves nothing — check the
content. That fallback is exactly why both files are hard deploy preconditions (T-059).

## Verifying after a deploy

Open the Cloudflare Pages URL and confirm (DevTools → Network):
- `service-worker.js` and `manifest-da-DK.webmanifest` respond with the Content-Types above and
  `Cache-Control: ...must-revalidate`.
- the service worker registers and the app is installable.

A scripted smoke test of this (a static server over `deploy/latest/` asserting SW registration
+ manifest MIME) is filed as a recommended follow-up in `docs/backlog.md` (`e2e-serve.mjs`).
