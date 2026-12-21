import { expect, test as base } from '@playwright/test';
import { appArea, listedActions, proposeAtOnce } from '../../steps/actions.ts';
import { Harness } from '../../steps/fixtures.ts';
import { createSession, join } from '../../steps/handshake.ts';
import { checkChangedFrames } from '../../steps/screen-checks.ts';

const test = base.extend<{ harness: Harness }>({
  harness: async ({ page }, use) => {
    await page.goto('/?size=phone');
    await use(new Harness(page));
  },
});

test('ADR-0017: a language change during a session keeps the links open, without a page reload', async ({
  page,
  harness,
}) => {
  // Two devices linked through the harness's fake network (slice 4's plan).
  await createSession(page, harness, 'Ana');
  await join(page, harness, 'Ana', 'Ben', 'Ben');
  const links = async () => Promise.all(['Ana', 'Ben'].map((name) => harness.openLinks(name)));
  expect(await links()).toEqual([1, 1]);
  const ben = harness.device('Ben');
  // A page that reloaded would lose this mark: Paraglide reloads by default (ADR-0017).
  await ben.locator('html').evaluate(() => {
    Object.assign(window, { qrewNotReloaded: true });
  });

  // Ben chooses French in the header's language switch, on the session screen.
  const trigger = ben.locator('header').getByRole('button', { name: /Language|Langue/u });
  await trigger.click();
  await ben.getByRole('option', { name: 'French' }).click();
  await expect(ben.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(ben.locator('[data-screen]')).toHaveAttribute(
    'data-screen',
    'sc-17-session-running',
  );
  expect(
    await ben.locator('html').evaluate(() => 'qrewNotReloaded' in window),
    'the page did not reload',
  ).toBe(true);
  expect(await links()).toEqual([1, 1]);
  // The focus stays on the switch, whose new value is announced (I-14).
  await expect(trigger).toBeFocused();
  await checkChangedFrames(page, harness, { focusCheckedOn: 'Ben' });

  // The link still carries the session: an action that each proposes is applied on both, in one order.
  await proposeAtOnce(page, harness, ['Ana', 'Ben']);
  for (const name of ['Ana', 'Ben']) {
    await expect(appArea(harness.device(name)).getByRole('listitem')).toHaveCount(2);
  }
  expect((await listedActions(ben)).toSorted()).toEqual([
    'Action proposée par Ana',
    'Action proposée par Ben',
  ]);
  const order = (await listedActions(harness.device('Ana'))).map((text) =>
    text.replace('Action by', 'Action proposée par'),
  );
  expect(await listedActions(ben)).toEqual(order);
  await checkChangedFrames(page, harness);
});
