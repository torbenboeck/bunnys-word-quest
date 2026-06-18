// ESLint flat config (T-041) — wired into the merge gate via `npm run lint`
// (scripts/lint.mjs). Adapted from the §7 reference implementation, bunnys-history-quest,
// to this repo's anchors and asset layout. Pinned to ESLint 8.x for series parity with the
// reference (history-quest pins the same major); run through `node scripts/lint.mjs`, which
// prepares the extracted engine region (see below) and invokes the flat-config engine
// (FlatESLint) directly.
//
// What this enforces, in the priority order of the global linting rule:
//   1. The project's HARD rule, mechanically: NO nondeterminism (wall-clock /
//      Math.random) inside the DOM-free engine region. Determinism is the headline
//      invariant (CLAUDE.md) — a board must be a pure function of (d, seed, locale), so the
//      engine may never read the clock or roll an unseeded die. The engine lives inside
//      src/index.src.html between the @@ENGINE_START@@/@@ENGINE_END@@ anchors, so
//      scripts/lint.mjs extracts it to eslint-tmp/engine.generated.mjs and this config bans
//      the tokens there. The UI region (which legitimately animates/reads the clock) is NOT
//      subject to this block.
//   2. Real footguns the language misses: unused bindings (no-unused-vars) and
//      promise hygiene (eslint-plugin-promise) across the hand-written Node modules
//      (build, scripts, tests). NB: catching a bare unawaited async *call* needs
//      type information (typescript-eslint/no-floating-promises); that is out of
//      scope here — the closest non-type-aware coverage is promise/catch-or-return.
//   3. Minimal, high-signal: the eslint:recommended baseline, no style bikeshedding.

import js from '@eslint/js';
import globals from 'globals';
import promise from 'eslint-plugin-promise';

// Determinism ban for the engine region. NewExpression/CallExpression cover
// `new Date(...)` / `Date(...)`; the MemberExpression selectors cover Math.random,
// Date.now/Date.parse/Date.UTC and performance.now. Strictest reasonable reading:
// the engine takes (d, seed, locale) as arguments and must never touch the clock or a
// PRNG seeded from it, so ALL Date construction/static access is banned, not just the
// obviously time-reading forms. The engine's own PRNG is the seeded mulberry32/detSeed.
const ENGINE_DETERMINISM = [
  {
    selector: "NewExpression[callee.name='Date']",
    message: 'Engine determinism: do not construct Date in the engine region — a board must be a pure function of (d, seed, locale).'
  },
  {
    selector: "CallExpression[callee.name='Date']",
    message: 'Engine determinism: do not call Date() in the engine region — a board must be a pure function of (d, seed, locale).'
  },
  {
    selector: "MemberExpression[object.name='Date']",
    message: 'Engine determinism: no Date.* (wall-clock) access in the engine region.'
  },
  {
    selector: "MemberExpression[object.name='Math'][property.name='random']",
    message: 'Engine determinism: no Math.random in the engine region — use the seeded RNG (mulberry32/detSeed).'
  },
  {
    selector: "MemberExpression[object.name='performance']",
    message: 'Engine determinism: no performance.* (wall-clock) access in the engine region.'
  }
];

const PROMISE_RULES = {
  // Closest non-type-aware coverage for floating promises: a .then() chain must be
  // returned or .catch()-ed (try/finally counts). True unawaited-call detection is
  // type-aware only.
  'promise/catch-or-return': ['error', { allowFinally: true }],
  'promise/no-return-wrap': 'error',
  'promise/param-names': 'error',
  'promise/valid-params': 'error',
  'promise/no-new-statics': 'error'
};

export default [
  {
    // Never lint generated/vendored/asset output. index.html is the obfuscated build
    // artifact; deploy/ is its versioned copy; assets/ (incl. the authoring tree
    // assets/_src/) is art + authoring data, not project code; eslint-tmp/ is the
    // lint-only engine slice this run regenerates.
    ignores: [
      'node_modules/**',
      'index.html',
      'deploy/**',
      'assets/**'
      // NB: eslint-tmp/ is deliberately NOT ignored here. It holds the generated engine
      // slice (eslint-tmp/engine.generated.mjs), which is the ONE file the determinism ban
      // below must lint. ESLint flat config cannot un-ignore a file under a `dir/**`-ignored
      // directory (a `!` re-include does not work), so ignoring eslint-tmp/** would silently
      // disable the headline determinism check. The dir is gitignored instead, so its
      // scratch never gets committed; lint.mjs only ever writes the one slice there.
    ]
  },

  // eslint:recommended baseline (no-undef, no-unused-vars, no-dupe-keys,
  // no-unreachable, no-async-promise-executor, …) for every linted file.
  js.configs.recommended,

  // Hand-written Node modules: build pipeline, scripts, tests, this config.
  {
    files: ['**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node }
    },
    plugins: { promise },
    rules: {
      ...PROMISE_RULES,
      // Unused bindings are a real footgun; allow an explicit `_`-prefix opt-out.
      'no-unused-vars': ['error', {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_'
      }],
      'no-promise-executor-return': 'error'
    }
  },

  // E2E/unit tests also contain browser code inside page.evaluate() callbacks
  // (window/document/navigator/localStorage/…). Lint them with browser globals so
  // those are not false no-undef hits; the file itself still runs under Node.
  {
    files: ['tests/**/*.mjs'],
    languageOptions: {
      globals: { ...globals.browser }
    }
  },

  // The extracted engine region (prepared by scripts/lint.mjs). This is the one
  // place the determinism ban applies. no-unused-vars / no-undef are disabled here:
  // the engine's public API is consumed OUTSIDE this slice (the UI region and the
  // test harness's extractEngine()), so its top-level declarations read as unused
  // and its only "free" references resolve in the full document — neither is a real
  // defect in this isolated view. Dead code inside the engine is instead surfaced by
  // the extensive engine unit tests. The determinism ban is this slice's whole job.
  {
    files: ['eslint-tmp/engine.generated.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.es2021 }
    },
    rules: {
      'no-unused-vars': 'off',
      'no-undef': 'off',
      'no-restricted-syntax': ['error', ...ENGINE_DETERMINISM]
    }
  }
];
