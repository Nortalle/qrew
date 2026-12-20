import { expect } from '@playwright/test';
import { Given, Then, When } from './fixtures.ts';
import { checkChangedFrames } from './screen-checks.ts';

/** A browser's preferred languages, as navigator.languages gives them. */
const BROWSER_LANGUAGES: Readonly<Record<string, readonly string[]>> = {
  English: ['en-US', 'en'],
  French: ['fr-FR', 'fr'],
  German: ['de-DE', 'de'],
};

/** What the home screen shows in each language Qrew has (the catalogs). */
const SHOWN = {
  English: {
    lang: 'en',
    options: { English: 'English', French: 'French' },
    heading: 'Start a session or join one',
    app: 'Test app',
    label: 'Language:',
    value: 'English',
  },
  French: {
    lang: 'fr',
    options: { English: 'anglais', French: 'français' },
    heading: 'Démarrer une session ou en rejoindre une',
    app: 'App de test',
    label: 'Langue\u202f:',
    value: 'français',
  },
} as const;

function shown(language: string): (typeof SHOWN)[keyof typeof SHOWN] {
  if (language !== 'English' && language !== 'French') throw new Error(`No catalog: ${language}`);
  return SHOWN[language];
}

Given(
  "{word}'s browser language is {word}",
  async ({ harness }, name: string, language: string) => {
    const preferred = BROWSER_LANGUAGES[language];
    if (preferred === undefined) throw new Error(`Unknown browser language: ${language}`);
    await harness.setBrowserLanguages(name, preferred);
  },
);

When('{word} opens Qrew', async ({ harness }, name: string) => {
  await harness.open(name);
});

When('{word} chooses {word}', async ({ page, harness }, name: string, language: string) => {
  // Choosing a language is done in Qrew: it opens first if the scenario has not opened it.
  if (!harness.isOpen(name)) {
    await harness.open(name);
    await checkChangedFrames(page, harness);
  }
  const device = harness.device(name);
  const before =
    (await device.locator('html').getAttribute('lang')) === 'fr' ? SHOWN.French : SHOWN.English;
  const after = shown(language);
  // A page that reloaded would lose this mark (SC-33: no reload).
  await device.locator('html').evaluate(() => {
    Object.assign(window, { qrewNotReloaded: true });
  });
  // The header's language switch, named in either language: its name changes with the choice.
  const trigger = device.locator('header').getByRole('button', { name: /Language|Langue/u });
  await expect(trigger).toHaveAccessibleName(new RegExp(before.label, 'u'));
  await trigger.click();
  await device
    .getByRole('option', { name: before.options[language === 'French' ? 'French' : 'English'] })
    .click();
  await expect(device.locator('html')).toHaveAttribute('lang', after.lang);
  // Announced without moving the focus from the switch (I-14, mockup sc-32-home).
  await expect(device.getByRole('status').filter({ hasText: /\S/u })).toHaveText(
    `${after.label} ${after.value}`,
  );
  await expect(trigger).toBeFocused();
  await checkChangedFrames(page, harness, { focusCheckedOn: name });
  expect(
    await device.locator('html').evaluate(() => 'qrewNotReloaded' in window),
    'the page did not reload',
  ).toBe(true);
});

Then('the shell and the apps are shown in {word}', async ({ harness }, language: string) => {
  const expected = shown(language);
  for (const name of harness.names) {
    const device = harness.device(name);
    await expect(device.locator('html')).toHaveAttribute('lang', expected.lang);
    await expect(device.getByRole('heading', { level: 1 })).toHaveText(expected.heading);
    await expect(device.getByRole('radio', { name: new RegExp(expected.app) })).toBeVisible();
    // The header's switch shows its label and the language (mockups, Header).
    await expect(device.locator('header')).toContainText(`${expected.label}${expected.value}`);
  }
});
