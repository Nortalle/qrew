import { defineConfig, devices } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';
import { DESKTOP, WRITTEN } from './tests/e2e/selection.ts';
import type { HarnessOptions } from './tests/e2e/steps/fixtures.ts';

const tags = (ids: readonly string[]) => ids.map((id) => `@${id}`).join(' or ');

const HARNESS = 'http://localhost:4174';

const scenarios = defineBddConfig({
  features: 'features/platform/*.feature',
  steps: 'tests/e2e/steps/*.ts',
  outputDir: 'tests/e2e/.features-gen',
  tags: tags(WRITTEN),
});

export default defineConfig<HarnessOptions>({
  // Nothing is retried (strategy, Determinism).
  retries: 0,
  forbidOnly: Boolean(process.env['CI']),
  reporter: [['list'], ['html', { open: 'never' }]],
  webServer: [
    {
      command:
        'npx vite build -c tests/e2e/harness/vite.config.ts && npx vite preview -c tests/e2e/harness/vite.config.ts --port 4174 --strictPort',
      url: HARNESS,
      reuseExistingServer: !process.env['CI'],
    },
  ],
  projects: [
    ...(['chromium', 'firefox', 'webkit'] as const).map((engine) => ({
      name: `harness-${engine}`,
      testDir: scenarios,
      use: {
        ...devices[
          { chromium: 'Desktop Chrome', firefox: 'Desktop Firefox', webkit: 'Desktop Safari' }[
            engine
          ]
        ],
        baseURL: HARNESS,
      },
    })),
    {
      name: 'desktop',
      testDir: scenarios,
      grep: new RegExp(DESKTOP.map((id) => `@${id}\\b`).join('|')),
      use: {
        ...devices['Desktop Chrome'],
        baseURL: HARNESS,
        frameSize: 'desktop',
        viewport: { width: 1320, height: 840 },
      },
    },
  ],
});
