import { expect, type FrameLocator, type Page } from '@playwright/test';
import type { Harness } from './fixtures.ts';

/** The test app's button that proposes an action, named in English or French (SC-34). */
const ADD_AN_ACTION = /^(Add an action|Ajouter une action)$/u;

/** The test app's area of a session screen, named after the app (sc-17-session-running). */
export function appArea(device: FrameLocator) {
  return device.getByRole('region', { name: /^(Test app|App de test)$/u });
}

/** The actions that a device's test app lists, in their order, each with its proposer. */
export function listedActions(device: FrameLocator): Promise<string[]> {
  return appArea(device).getByRole('listitem').allTextContents();
}

/**
 * The participants press "Add an action" at the same time: the clicks are
 * dispatched in one task of the page, so that every proposal is sent before
 * the shared clock delivers any of them (strategy, End-to-end harness).
 */
export async function proposeAtOnce(page: Page, harness: Harness, names: readonly string[]) {
  for (const name of names) {
    await expect(harness.device(name).getByRole('button', { name: ADD_AN_ACTION })).toBeVisible();
  }
  await page.evaluate(
    ([proposers, label]) => {
      for (const name of proposers) {
        const frame = document.querySelector<HTMLIFrameElement>(`iframe[name="${name}"]`);
        const button = Array.from(frame?.contentDocument?.querySelectorAll('button') ?? []).find(
          (candidate) => new RegExp(label, 'u').test(candidate.textContent),
        );
        if (button === undefined) throw new Error(`${name}'s device shows no "Add an action"`);
        button.click();
      }
    },
    [names, ADD_AN_ACTION.source] as const,
  );
}
