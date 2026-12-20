import { defineConfig, devices } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';
import { DESKTOP, WRITTEN } from './tests/e2e/selection.ts';
import type { HarnessOptions } from './tests/e2e/steps/fixtures.ts';

const tags = (ids: readonly string[]) => ids.map((id) => `@${id}`).join(' or ');

const HARNESS = 'http://localhost:4174';
const SHIPPED = 'http://localhost:4173/qrew/';
const REAL_LINK = 'http://localhost:4175';
// The K2 test runs against the deployed site when the deployment gives its
// address (ADR-0020); that run starts no local server.
const DEPLOYED = process.env['QREW_DEPLOYED_URL'];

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
  webServer:
    DEPLOYED !== undefined
      ? []
      : [
          {
            command:
              'npx vite build -c tests/e2e/harness/vite.config.ts && npx vite preview -c tests/e2e/harness/vite.config.ts --port 4174 --strictPort',
            url: HARNESS,
            reuseExistingServer: !process.env['CI'],
          },
          {
            command:
              'npm run build -w @qrew/shell && npm run preview -w @qrew/shell -- --port 4173 --strictPort',
            url: SHIPPED,
            reuseExistingServer: !process.env['CI'],
          },
          {
            command:
              'npx vite build -c tests/e2e/shipped/vite.config.ts && npx vite preview -c tests/e2e/shipped/vite.config.ts --port 4175 --strictPort',
            url: `${REAL_LINK}/real-link.html`,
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
    {
      // The only engine where Playwright records the service worker's requests (strategy, K2).
      name: 'shipped',
      testDir: 'tests/e2e/shipped',
      testMatch: ['k2-own-origin.spec.ts', 'offline.spec.ts'],
      use: { ...devices['Desktop Chrome'], baseURL: SHIPPED },
    },
    {
      // The rules checked on the shipped screens; their computed styles come from the shared CSS.
      name: 'rules-chromium',
      testDir: 'tests/e2e/rules',
      use: { ...devices['Desktop Chrome'], baseURL: SHIPPED },
    },
    {
      // Chromium only: Firefox and WebKit open no link on the test machines (strategy, Browser adapters).
      name: 'real-link-chromium',
      testDir: 'tests/e2e/shipped',
      testMatch: 'real-link.spec.ts',
      use: { ...devices['Desktop Chrome'], baseURL: REAL_LINK },
    },
    // Temporary trial on the CI runner (strategy, Browser adapters), reverted afterwards.
    {
      name: 'real-link-firefox',
      testDir: 'tests/e2e/shipped',
      testMatch: 'real-link.spec.ts',
      use: { ...devices['Desktop Firefox'], baseURL: REAL_LINK },
    },
    {
      name: 'real-link-webkit',
      testDir: 'tests/e2e/shipped',
      testMatch: 'real-link.spec.ts',
      use: { ...devices['Desktop Safari'], baseURL: REAL_LINK },
    },
    ...(DEPLOYED === undefined
      ? []
      : [
          {
            name: 'k2-deployed',
            testDir: 'tests/e2e/shipped',
            testMatch: 'k2-own-origin.spec.ts',
            use: { ...devices['Desktop Chrome'], baseURL: DEPLOYED },
          },
        ]),
  ],
});
