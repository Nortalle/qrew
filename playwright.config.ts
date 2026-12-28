import { resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';
import { DESKTOP, WRITTEN } from './tests/e2e/selection.ts';
import type { HarnessOptions } from './tests/e2e/steps/fixtures.ts';

const tags = (ids: readonly string[]) => ids.map((id) => `@${id}`).join(' or ');

/** Chromium's fake camera films a QR code, for the shipped build's tests (K2, ADR-0014). */
const CAMERA_FILMING_A_CODE = {
  permissions: ['camera'],
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-video-capture=${resolve('tests/e2e/shipped/fixtures/code.mjpeg')}`,
    ],
  },
};

const HARNESS = 'http://localhost:4174';
const SHIPPED = 'http://localhost:4173/qrew/';
const REAL_LINK = 'http://localhost:4175';
// The deployed site's checks (K2, C4) run against it when the deployment gives
// its address (ADR-0020); that run starts no local server.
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
  // Playwright's default on CI's ubuntu-24.04 runner, set so that the time budget is reproducible (strategy, Levels).
  ...(process.env['CI'] ? { workers: 2 } : {}),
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
      // A QR handshake crosses a dozen screens on two devices, each checked by
      // axe-core: about 12 s in Firefox alone, past 30 s beside other projects.
      timeout: 60_000,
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
      timeout: 60_000,
      grep: new RegExp(DESKTOP.map((id) => `@${id}\\b`).join('|')),
      use: {
        ...devices['Desktop Chrome'],
        baseURL: HARNESS,
        frameSize: 'desktop',
        viewport: { width: 1320, height: 840 },
      },
    },
    // A criterion's own end-to-end tests on the harness, with phone frames, beside its scenario's (K3).
    ...(['chromium', 'firefox', 'webkit'] as const).map((engine) => ({
      name: `criteria-${engine}`,
      testDir: 'tests/e2e/criteria',
      // A scenario's 60 s, unless the test sets its own (K3: 240 s; strategy, End-to-end harness).
      timeout: 60_000,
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
      // The only engine where Playwright records the service worker's requests (strategy, K2).
      name: 'shipped',
      testDir: 'tests/e2e/shipped',
      testMatch: ['k2-own-origin.spec.ts', 'offline.spec.ts', 'reload.spec.ts', 'update.spec.ts'],
      use: { ...devices['Desktop Chrome'], ...CAMERA_FILMING_A_CODE, baseURL: SHIPPED },
    },
    {
      // The rules checked on the shipped screens; their computed styles come from the shared CSS.
      name: 'rules-chromium',
      testDir: 'tests/e2e/rules',
      // The rule tests that need linked devices run on the harness (slice 4's plan).
      testIgnore: 'harness/**',
      use: { ...devices['Desktop Chrome'], ...CAMERA_FILMING_A_CODE, baseURL: SHIPPED },
    },
    {
      // The rules that need linked devices, on the harness's fake network (slice 4's plan).
      name: 'rules-harness-chromium',
      testDir: 'tests/e2e/rules/harness',
      timeout: 60_000,
      use: { ...devices['Desktop Chrome'], baseURL: HARNESS },
    },
    {
      // Chromium only: Firefox and WebKit open no link on the test machines (strategy, Browser adapters).
      name: 'real-link-chromium',
      testDir: 'tests/e2e/shipped',
      testMatch: 'real-link.spec.ts',
      use: { ...devices['Desktop Chrome'], baseURL: REAL_LINK },
    },
    ...(DEPLOYED === undefined
      ? []
      : [
          {
            name: 'deployed',
            testDir: 'tests/e2e/shipped',
            testMatch: ['k2-own-origin.spec.ts', 'deployed-https.spec.ts'],
            use: { ...devices['Desktop Chrome'], ...CAMERA_FILMING_A_CODE, baseURL: DEPLOYED },
          },
        ]),
  ],
});
