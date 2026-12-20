import { expect, test } from '@playwright/test';

// Runs against the deployed site only, at the address the deployment gives
// (ADR-0020): a camera needs a secure context, and so does the offline cache.
test.describe('C4: Qrew is served over HTTPS', () => {
  test('C4: the deployed address is HTTPS, and HTTP redirects to it', async ({
    request,
    baseURL,
  }) => {
    if (baseURL === undefined) throw new Error('The deployed address is expected');
    const deployed = new URL(baseURL);
    expect(deployed.protocol).toBe('https:');

    const http = new URL(deployed);
    http.protocol = 'http:';
    const response = await request.get(http.href, { maxRedirects: 0 });
    // A permanent redirect: GitHub Pages sends 301; 308 would meet C4 as well.
    expect([301, 308]).toContain(response.status());
    const location = response.headers()['location'];
    expect(location, 'the redirect names its target').toBeDefined();
    expect(new URL(location ?? '', http).href).toBe(deployed.href);
  });

  test('C4: the deployed page is a secure context, with the camera API and the offline cache', async ({
    page,
  }) => {
    await page.goto('./');
    expect(await page.evaluate(() => window.isSecureContext)).toBe(true);
    // Browsers expose the camera API in a secure context only (C4's reason).
    expect(await page.evaluate(() => typeof navigator.mediaDevices?.getUserMedia)).toBe('function');
    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
    expect(scope).toBe(page.url());
  });
});
