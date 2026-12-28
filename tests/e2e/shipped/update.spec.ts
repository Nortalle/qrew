import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server, type ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { expect, type Page, test } from '@playwright/test';

/** The shipped build, as the preview server serves it under /qrew/ (ADR-0020). */
const BUILD = 'apps/shell/dist';
/** The mark that the next version's start page carries, which this build's does not. */
const NEXT_VERSION = '<meta name="qrew-test-version" content="next">';
const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.wasm': 'application/wasm',
};

/** Serves a folder under /qrew/, reading each file when asked, so that a file changed on disk is the site's next version. */
function serve(root: string): Promise<Server> {
  const server = createServer((request, response) => {
    void answer(root, request.url ?? '/', response);
  });
  return new Promise((resolve) => server.listen(0, 'localhost', () => resolve(server)));
}

/** The file that the path names under /qrew/, or 404. */
async function answer(root: string, url: string, response: ServerResponse): Promise<void> {
  const path = new URL(url, 'http://localhost').pathname.replace(/^\/qrew\//u, '');
  const file = join(root, normalize(path === '' ? 'index.html' : path));
  try {
    const body = await readFile(file);
    response.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end();
  }
}

/** The address of a server that listens on a TCP port. */
function portOf(server: Server): number {
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('expected a TCP port');
  return address.port;
}

/** Whether the page shows the next version's start page. */
const showsNext = (page: Page) =>
  page.evaluate(() => document.querySelector('meta[name="qrew-test-version"]') !== null);

/** Resolves once the page's service worker controls it, its precache installed. */
async function controlled(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);
}

/** Whether the page's service worker registration holds a new version that waits. */
const waits = (page: Page) =>
  page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration?.update();
    return Boolean(registration?.waiting);
  });

test.describe('DR-09: a new version waits for the next start of Qrew', () => {
  let root: string;
  let server: Server;
  let site: string;

  test.beforeEach(async () => {
    // A copy of the build on its own origin, so that its next version changes no other test's site.
    root = await mkdtemp(join(tmpdir(), 'qrew-update-'));
    await cp(BUILD, root, { recursive: true });
    server = await serve(root);
    site = `http://localhost:${portOf(server)}/qrew/`;
  });

  test.afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  });

  test('ADR-0019: a new version installs in the background, then activates at the next start, never in an open page', async ({
    page,
    context,
  }) => {
    await page.goto(site);
    await controlled(page);
    expect(await showsNext(page)).toBe(false);

    // The site serves the next version: a start page under another precache revision.
    const index = join(root, 'index.html');
    await writeFile(
      index,
      (await readFile(index, 'utf8')).replace('</head>', `${NEXT_VERSION}</head>`),
    );
    const worker = join(root, 'sw.js');
    const script = await readFile(worker, 'utf8');
    const next = script.replace(/(\{url:"index\.html",revision:)"[^"]*"/u, '$1"next"');
    expect(next).not.toBe(script);
    await writeFile(worker, next);

    // It installs and waits; the open page keeps this version, a reload included.
    await expect.poll(() => waits(page)).toBe(true);
    await page.reload();
    expect(await showsNext(page)).toBe(false);
    await expect(page.locator('[data-screen="sc-32-home"]')).toBeVisible();

    // The next start, once no page of Qrew is open, shows the next version.
    await page.close();
    const started = await context.newPage();
    await started.goto(site);
    await expect.poll(() => showsNext(started)).toBe(true);
    await expect(started.locator('[data-screen="sc-32-home"]')).toBeVisible();
  });
});
