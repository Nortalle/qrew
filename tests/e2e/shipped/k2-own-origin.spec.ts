import { expect, test } from '@playwright/test';
import { createSession, recordRequests } from './shipped.ts';

test('K2: every request of opening Qrew and creating a session goes to its origin', async ({
  page,
  baseURL,
}) => {
  const requests = recordRequests(page);
  await page.goto('./');
  await createSession(page);
  const origin = new URL(baseURL ?? '').origin;
  expect(requests.length).toBeGreaterThan(0);
  expect(requests.map((request) => new URL(request.url()).origin)).toEqual(
    requests.map(() => origin),
  );
});
