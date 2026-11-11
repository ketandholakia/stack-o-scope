import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'tests/**/*.test.ts',
      'tests/**/*.test.tsx',
      'packages/**/*.test.ts',
      'adapters/**/*.test.ts',
    ],
    environment: 'node',
    // Heavy happy-dom collector fixtures and fake-indexeddb suites exceed the 5s
    // default when workers run under load; give every test a generous budget.
    testTimeout: 20000,
  },
});
