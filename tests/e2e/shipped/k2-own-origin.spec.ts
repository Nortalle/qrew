import { expect, test } from '@playwright/test';
import { createSession, recordPeerConnections, recordRequests } from './shipped.ts';

test('K2, D-14, ADR-0014: every request goes to its origin and no link has an ICE server, while the camera scans', async ({
  page,
  baseURL,
}) => {
  const requests = recordRequests(page);
  await recordPeerConnections(page);
  await page.goto('./');
  await createSession(page);
  // A QR handshake: the camera starts, the offer is shown, then the camera view scans (code.mjpeg).
  await page.getByRole('button', { name: 'Session' }).click();
  await page.getByRole('menuitem', { name: 'Invite someone' }).click();
  await page.locator('[data-screen="sc-06-offer-shown"]').waitFor();
  await page.getByRole('button', { name: 'Read their answer' }).click();
  // The scanner's Web Worker and zxing-wasm read the filmed answer, at version 2 (fixtures/README.md).
  // The camera view may read it at once and leave sc-07-scanning before a check sees it: the test
  // waits for the outcome that stays, the linking screen, never for the short-lived camera view.
  await page.locator('[data-screen="sc-07-linking"]').waitFor();

  const origin = new URL(baseURL ?? '').origin;
  expect(requests.length).toBeGreaterThan(0);
  expect(requests.map((request) => new URL(request.url()).origin)).toEqual(
    requests.map(() => origin),
  );
  const iceServers = await page.evaluate(() => window.qrewIceServers);
  expect(iceServers.length).toBeGreaterThan(0);
  expect(iceServers).toEqual(iceServers.map(() => []));
});
