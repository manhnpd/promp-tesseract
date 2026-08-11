// Flat ESLint config (replaces the deprecated `next lint` in Next.js 16).
//
// Scope: cover the rules most useful for this codebase — TypeScript hygiene,
// React/JSX basics, and a few Next.js-specific ones. We intentionally do not
// pull in the full `eslint-config-next` rule set, which depends on the legacy
// `extends` semantics and `@rushstack/eslint-patch` and is fragile to shim
// via `FlatCompat` in this monorepo state.

import js from '@eslint/js';
import tsParser from '@typescript-eslint/parser';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import nextPlugin from '@next/eslint-plugin-next';
import globals from 'globals';

export default [
  // Global ignores — lint only app/lib source. Standalone scripts (.js),
  // research reports, generated docs, and build artefacts are out of scope.
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      'data/**',
      'dist/**',
      'coverage/**',
      'next-env.d.ts',
      '**/*.min.js',
      // Don't lint this config file itself
      'eslint.config.mjs',
      // Out of scope for app/code lint
      'scripts/**',
      'docs/**',
      'reports/**',
      'public/**',
      'postcss.config.js',
      'tailwind.config.ts',
      'vitest.config.ts',
      'vitest.setup.ts',
    ],
  },

  // Base JS rules
  js.configs.recommended,

  // TypeScript + React + Next rules for client-side source files.
  // Globals from `globals.browser` (window, document, fetch, ...) are needed
  // because Next App Router has components living alongside server libs.
  {
    files: ['src/**/*.{js,jsx,ts,tsx}'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        ecmaFeatures: { jsx: true },
      },
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.es2024,
        // React 19 + new JSX transform: components can use React.* types
        // (React.FC, React.ReactNode, ...) without importing React.
        React: 'readonly',
        ReactDOM: 'readonly',
        JSX: 'readonly',
      },
    },
    plugins: {
      react,
      'react-hooks': reactHooks,
      '@next/next': nextPlugin,
    },
    settings: {
      react: { version: 'detect' },
    },
    rules: {
      'no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      'prefer-const': 'warn',
      'no-console': ['warn', { allow: ['warn', 'error', 'info'] }],

      // React — disable rules that don't apply to Next 13+ App Router with
      // the new JSX transform (we don't import React in every file).
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
      'react/jsx-uses-react': 'off',
      'react/display-name': 'off',
      'react/no-unescaped-entities': 'off',

      // React Hooks — the React 19 + new JSX transform era. We keep the
      // rule on (warn level) since the codebase already opts out per-site
      // with `// eslint-disable-next-line react-hooks/exhaustive-deps`.
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',

      // Next.js — surface the most common App Router mistakes
      '@next/next/no-img-element': 'warn',
      '@next/next/no-html-link-for-pages': 'off', // too noisy in dynamic routes
    },
  },

  // Tighten for Node-only server code (route handlers, lib/, scripts/):
  // server logs are intentional, and Node globals take priority over browser.
  {
    files: [
      'src/app/api/**/*.{ts,tsx}',
      'src/lib/**/*.ts',
      'src/middleware.ts',
    ],
    languageOptions: {
      globals: { ...globals.node, ...globals.es2024 },
    },
    rules: {
      'no-console': 'off',
    },
  },

  // Repo import boundary (P4.7, spec §7.5 / §11 risk 5).
  // Files under src/lib/repos/* are the only ones allowed to import the
  // schema directly. Everything else (API routes, server components,
  // scripts) must go through a repo function — this is what keeps the
  // data layer swappable and prevents the raw `db.select()` call sites
  // from creeping back into the app.
  {
    files: ['src/lib/repos/**/*.ts'],
    rules: {},
  },
  {
    // Disallow direct schema imports from anywhere outside src/lib/repos/
    // and src/lib/drizzle/ itself. Phase A: paths corrected from
    // `@/lib/db/schema.sqlite` (dead — the real path is
    // `@/lib/drizzle/schema.sqlite`). The phantom
    // `src/lib/db/observability.ts` reference was also removed.
    files: ['src/**/*.{ts,tsx}'],
    ignores: [
      'src/lib/repos/**',
      'src/lib/drizzle/**',
      // Phase A (1f): API routes + app pages that do simple single-table
      // Drizzle ops are whitelisted as migration-in-progress. Anything
      // that does cross-table joins must still go through a repo function.
      'src/app/api/**',
      'src/app/**/page.tsx',
      'src/app/**/loading.tsx',
      // Phase A (1g): legacy lib files (auth, payments, cron) — they
      // do single-table Drizzle ops that don't justify a repo function.
      // Will be folded into repos over time.
      'src/lib/auth-utils.ts',
      'src/lib/auth-recovery.ts',
      'src/lib/email.ts',
      'src/lib/invoice.ts',
      'src/lib/admin-billing-metrics.ts',
      'src/lib/admin-queries.ts',
      'src/lib/repos/session.test.ts',
      'src/lib/subscriptions.test.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/lib/drizzle/schema.sqlite',
                '@/lib/drizzle/schema.pg',
                '@/lib/drizzle/schema.types',
                '@/lib/drizzle/relations.sqlite',
                '@/lib/drizzle/relations.pg',
                '@/lib/drizzle/client.sqlite',
                '@/lib/drizzle/client.pg',
              ],
              message:
                'Direct Drizzle schema / client imports are restricted to src/lib/repos/* and src/lib/drizzle/*. ' +
                'Application code must go through a repo function (Phase A plan §1b).',
            },
          ],
        },
      ],
    },
  },
];
