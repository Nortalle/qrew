import { expect } from '@playwright/test';
import { Given, Then, When } from './fixtures.ts';
import { createSession, join, listedNames } from './handshake.ts';

Given(
  '{word} has created a session under the display name {string}',
  async ({ page, harness }, name: string, displayName: string) => {
    await createSession(page, harness, name, displayName);
  },
);

When(
  '{word} joins the session under the display name {string}',
  async ({ page, harness }, name: string, displayName: string) => {
    await join(page, harness, 'Ana', name, displayName);
  },
);

When(
  '{word} joins the session without choosing a display name',
  async ({ page, harness }, name: string) => {
    await join(page, harness, 'Ana', name, '');
  },
);

Then(
  'every participant sees {word} as {string}',
  async ({ harness }, name: string, displayName: string) => {
    for (const each of harness.names) {
      const shown = each === name ? `${displayName} (you)` : displayName;
      expect(await listedNames(harness.device(each))).toContain(shown);
    }
  },
);

Then(
  'every participant sees {word} as {string} followed by a number that no other participant has',
  async ({ harness }, name: string, prefix: string) => {
    const own = new RegExp(`^${prefix} (\\d+) \\(you\\)$`, 'u');
    const found = (await listedNames(harness.device(name)))
      .map((text) => own.exec(text))
      .find(Boolean);
    const number = found?.[1];
    expect(number, `${name}'s own name is "${prefix}" and a number`).toBeDefined();
    const given = `${prefix} ${String(number)}`;
    for (const each of harness.names) {
      const names = await listedNames(harness.device(each));
      const shown = each === name ? `${given} (you)` : given;
      // Exactly one participant has that name.
      expect(names.filter((text) => text.replace(/ \((you|vous)\)$/u, '') === given)).toEqual([
        shown,
      ]);
    }
  },
);
