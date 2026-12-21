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

declare global {
  interface Window {
    /** The ICE servers of each RTCPeerConnection the page created, as each reports them (K2). */
    qrewIceServers: RTCIceServer[][];
  }
}

/** Records the ICE servers of every RTCPeerConnection that the page creates, before it loads. */
export async function recordPeerConnections(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const Native = window.RTCPeerConnection;
    window.qrewIceServers = [];
    window.RTCPeerConnection = class extends Native {
      constructor(configuration?: RTCConfiguration) {
        super(configuration);
        window.qrewIceServers.push(this.getConfiguration().iceServers ?? []);
      }
    };
  });
}
