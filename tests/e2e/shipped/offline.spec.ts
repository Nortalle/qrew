import { expect, test } from '@playwright/test';
import { createSession } from './shipped.ts';

test.describe('SC-31: Qrew works without Internet access after one online visit', () => {
  test('K6, ADR-0019, ADR-0029: once cached, Qrew reloads offline and creates a session with the first registered app', async ({
    page,
    context,
  }) => {
    await page.goto('./');
    // The service worker has installed the precache once it controls a load.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
      .toBe(true);

    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('[data-screen="sc-32-home"]')).toBeVisible();
    await expect(page.getByRole('radio').first()).toBeChecked();
    await createSession(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Test app');
  });
});
