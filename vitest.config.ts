import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// Unit and integration tests run in Node; adapter tests run in the three
// engines (ADR-0025). Nothing is retried (strategy, Determinism).
export default defineConfig({
  test: {
    retry: 0,
    coverage: {
      provider: 'v8',
      include: ['packages/core/src/domain/**', 'packages/core/src/protocol/**'],
      exclude: ['**/*.test.ts'],
      thresholds: { branches: 100 },
    },
    projects: [
      {
        test: {
          name: 'unit',
          environment: 'node',
          include: [
            'packages/*/src/**/*.test.ts',
            'apps/*/src/**/*.test.ts',
            'tests/unit/**/*.test.ts',
          ],
          exclude: ['apps/shell/src/adapters/**'],
        },
      },
      {
        test: {
          name: 'integration',
          environment: 'node',
          include: ['tests/integration/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'adapter',
          include: ['apps/shell/src/adapters/**/*.test.ts'],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'chromium' }, { browser: 'firefox' }, { browser: 'webkit' }],
          },
        },
      },
    ],
  },
});
