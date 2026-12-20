import type { Page, Request } from '@playwright/test';

/** Creates a session with the first registered app, as a creator who leaves the name empty. */
export async function createSession(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Create a session' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.locator('[data-screen="sc-17-session-running"]').waitFor();
}

/** Every request of the page's context, the service worker's included (Chromium). */
export function recordRequests(page: Page): Request[] {
  const requests: Request[] = [];
  page.context().on('request', (request) => requests.push(request));
  return requests;
}
