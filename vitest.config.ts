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
          include: [
            'apps/shell/src/adapters/**/*.test.ts',
            'apps/shell/src/i18n/**/*.test.tsx',
            'packages/ui-kit/src/**/*.test.tsx',
          ],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [
              { browser: 'chromium' },
              {
                browser: 'firefox',
                // Firefox asks the person before it grants persistent storage (DR-10), and a
                // headless browser has nobody to answer: its test preferences answer yes.
                provider: playwright({
                  launchOptions: {
                    firefoxUserPrefs: {
                      'dom.storageManager.prompt.testing': true,
                      'dom.storageManager.prompt.testing.allow': true,
                    },
                  },
                }),
              },
              { browser: 'webkit' },
            ],
          },
        },
      },
    ],
  },
});
