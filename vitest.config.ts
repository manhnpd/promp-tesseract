/// <reference types="vitest" />
import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    // SQLite-backed suites share the local test database and must not migrate it concurrently.
    fileParallelism: false,
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'drizzle/**/*.test.ts'],
    exclude: ['node_modules', '.next', 'dist', 'src/app/**/page.tsx', 'src/components/**/*Page.tsx'],
    setupFiles: ['./vitest.setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/lib/**/*.ts', 'src/lib/**/*.tsx'],
      exclude: ['**/*.test.*', '**/*.d.ts'],
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
});