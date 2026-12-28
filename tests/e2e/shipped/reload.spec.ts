import { expect, type Page, test } from '@playwright/test';

/** The saved session of the shipped build's IndexedDbStorage, `''` when there is none (database `qrew`, store and key `record`). */
function savedSession(page: Page): Promise<string> {
  return page.evaluate(
    () =>
      new Promise<string>((resolve, reject) => {
        const opening = indexedDB.open('qrew');
        opening.addEventListener('error', () => reject(opening.error));
        opening.addEventListener('success', () => {
          const read = opening.result.transaction('record').objectStore('record').get('record');
          read.addEventListener('error', () => reject(read.error));
          read.addEventListener('success', () => {
            const record: unknown = read.result;
            const session =
              typeof record === 'object' && record !== null && 'session' in record
                ? record.session
                : undefined;
            resolve(typeof session === 'string' ? session : '');
            opening.result.close();
          });
        });
      }),
  );
}

/** How many times the saved session names Ana: once as a member, once more for each action of hers. */
const anaIn = (session: string) => session.split('"Ana"').length - 1;

test.describe('K5: the shipped build comes back to a saved session after a page reload', () => {
  test('SC-25, DR-10, SC-30: a session saved in IndexedDB comes back after a reload with its display name and app state, the registry giving the app its limits; after Leave, a reload shows the home screen', async ({
    page,
  }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'Create a session' }).click();
    await page.getByRole('textbox', { name: /^Display name \(optional\)/u }).fill('Ana');
    await page.getByRole('button', { name: 'Continue' }).click();
    const screen = page.locator('[data-screen]');
    await expect(screen).toHaveAttribute('data-screen', 'sc-17-session-running');
    const created = anaIn(await savedSession(page));
    expect(created).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Add an action' }).click();
    const actions = page.getByRole('log').getByRole('listitem');
    await expect(actions).toHaveText(['Action by Ana']);
    // The record is saved after each entry, asynchronously: the reload waits until it holds the action.
    await expect.poll(async () => anaIn(await savedSession(page))).toBeGreaterThan(created);

    // main.tsx resumes the saved record before the first render (resumeAfterReload, IndexedDbStorage).
    await page.reload();
    await expect(screen).toHaveAttribute('data-screen', 'sc-17-session-running');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Test app');
    await expect(actions).toHaveText(['Action by Ana']);
    await page.getByRole('button', { name: /^Participants/u }).click();
    await expect(page.getByText('Ana (you)')).toBeVisible();

    // Leaving forgets the saved session (SC-30): a reload shows the home screen.
    await page.getByRole('button', { name: 'Session' }).click();
    await page.getByRole('menuitem', { name: 'Leave' }).click();
    await expect(screen).toHaveAttribute('data-screen', 'sc-32-home');
    await expect.poll(() => savedSession(page)).toBe('');
    await page.reload();
    await expect(screen).toHaveAttribute('data-screen', 'sc-32-home');
  });
});
