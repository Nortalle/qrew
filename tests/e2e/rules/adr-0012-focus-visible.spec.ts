import { expect, type Page, test } from '@playwright/test';

interface Outline {
  readonly style: string;
  readonly width: string;
}

/** The outline of the control that React Aria marks as focused by keyboard. */
function focusOutline(page: Page): Promise<Outline | null> {
  return page.evaluate(() => {
    const control = document.querySelector('[data-focus-visible]');
    if (control === null) return null;
    const { outlineStyle, outlineWidth } = getComputedStyle(control);
    return { style: outlineStyle, width: outlineWidth };
  });
}

async function press(page: Page, key: string): Promise<Outline | null> {
  await page.keyboard.press(key);
  return focusOutline(page);
}

test('ADR-0012: every control focused by keyboard shows the 3 px focus indicator', async ({
  page,
}) => {
  await page.goto('./');
  await page.locator('[data-screen="sc-32-home"]').waitFor();
  // The radio card, then "Create a session".
  const reached = [await press(page, 'Tab'), await press(page, 'Tab')];
  await page.keyboard.press('Enter');

  await page.locator('[data-screen="sc-04-display-name"]').waitFor();
  // The text field; back to the header's language switch (its box shows the
  // indicator) and "Cancel"; forward to the switch, the text field and "Continue".
  reached.push(
    await press(page, 'Tab'),
    await press(page, 'Shift+Tab'),
    await press(page, 'Shift+Tab'),
    await press(page, 'Tab'),
    await press(page, 'Tab'),
    await press(page, 'Tab'),
  );
  await page.keyboard.press('Enter');

  await page.locator('[data-screen="sc-17-session-running"]').waitFor();
  // The "Participants" disclosure.
  reached.push(await press(page, 'Tab'));

  expect(reached).toEqual(Array.from({ length: 9 }, () => ({ style: 'solid', width: '3px' })));
});
