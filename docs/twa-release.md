# TWA release — Google Play (Bunny's Word Quest)

The web game ships on Android as a Trusted Web Activity: a Bubblewrap wrapper in the
sibling repo `../bunnys-word-quest-android/` (package `dk.tbjensen.bunny.wordquest`,
same pattern as `time-tiles-android`). The wrapper's `README.md` is the build runbook;
this doc covers the game-repo side plus the Play Console first-release checklist.

## Game-repo side: Digital Asset Links

`/.well-known/assetlinks.json` proves to Android that the Play app and this origin
belong together — without it the TWA shows browser UI. It is part of the deploy
runnable set: `scripts/deploy.mjs` copies `.well-known/` into
`deploy/<version>/` + `deploy/latest/` and hard-fails if it is missing; `_headers`
serves it as `application/json`; `tests/deploy.test.mjs` gates shape + headers.

**No placeholders, ever (T-059).** A statement carrying a fake fingerprint parses fine,
ships fine, and is *inert*: Android fetches it, fails to match the app's signing cert, and
silently falls back to browser UI with no error anywhere — the exact failure the file
exists to prevent. So `assetLinkProblems()` in `scripts/deploy.mjs` demands **real**
fingerprints (uppercase colon-separated hex, 32 octets) and rejects any `REPLACE_WITH_*`
token outright. It is enforced twice: `npm test` goes red, and `npm run deploy` aborts
before copying anything. Add a fingerprint only once you actually have it.

**Fingerprint 1 — upload key (committed).**
`A7:71:…:6B:53`, read from the wrapper repo with
`keytool -printcert -jarfile app-release-signed.apk` (no keystore password needed;
`keytool -list -v -keystore android.keystore -alias android` gives the same `SHA256:`
line). This makes a locally-installed `bubblewrap build` APK verify.

**Fingerprint 2 — Play App Signing (still to add).** The cert end users actually see;
Play re-signs every install with it, so **the Play-installed TWA keeps showing browser UI
until this is appended**. It only exists after the app is created and the first AAB is
uploaded: Play Console → *Test and release → App integrity → App signing key
certificate*. `npm run deploy` prints a standing advisory while only one fingerprint is
listed.

Then ship it: bump **patch** in `package.json` → `npm run build` → `npm run deploy` →
commit (explicit paths) → push. Cloudflare Pages publishes `deploy/latest/`.

Verify live: `https://bunnys-word-quest.tbjensen.dk/.well-known/assetlinks.json` must
return the JSON — **not the game page**. (Cloudflare's SPA fallback answers with
`index.html` for missing files, so "it returns *something*" is not a pass; check the
content.) Cross-check with Google's statement-list tester:
`https://developers.google.com/digital-asset-links/tools/generator`.

## Play Console — first release checklist

1. **Create app**: name *Bunnys Sprogeventyr*, default language Danish (da-DK), type
   Game, free. Play App Signing stays **ON** (the default — keep it; the upload
   keystore then only ever signs uploads).
2. **Internal testing first**: upload `app-release-bundle.aab` to *Internal testing*,
   add yourself as tester, install via the opt-in link on a real device. Verify: app
   icon + name, splash (#0f0f1a), and — once asset links are live — no browser UI.
3. **Mandatory forms** (blockers for any release):
   - *App content*: **privacy policy URL is required** (target audience includes
     children). The game is fully client-side (`localStorage` only, no accounts, no
     ads, no analytics) — the policy can say exactly that, but the URL must exist.
   - *Target audience & content*: includes children → Google Play Families policy
     applies (no ads/tracking makes this straightforward).
   - *Data safety*: no data collected, no data shared.
   - *Content rating* questionnaire (educational word game → everyone).
   - *Store listing*: short + full description (da/en/de localized listings), ≥2 phone
     screenshots, 512×512 icon, 1024×500 feature graphic; countries/pricing.
4. **Promote to Production** when the internal build checks out. (New personal
   developer accounts may additionally require a 14-day/12-tester closed test before
   production access — accounts with existing production apps are unaffected.)
5. **Verify target SDK**: *App bundle explorer* → the uploaded versionCode must show
   target SDK **36**. Play requires 36 for updates from **2026-08-31** (the wrapper's
   `patch-sdk36.mjs` guarantees it — Bubblewrap's own template still emits 35).

## Versioning

Web deploys and wrapper releases are independent: content/gameplay updates reach the
TWA instantly via the site, with **no Play release**. Only wrapper changes (SDK bumps,
icon/name/color, notification settings) need a new AAB — bump `appVersionCode` (+1,
always) and `appVersionName` in `twa-manifest.json` each time.
