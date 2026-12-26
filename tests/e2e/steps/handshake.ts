import { expect, type FrameLocator, type Page } from '@playwright/test';
import type { Harness } from './fixtures.ts';
import { checkChangedFrames } from './screen-checks.ts';

/** The controls a QR handshake's steps press, named in English or French (SC-34). */
export const CONTROLS = {
  create: /^(Create a session|Créer une session)$/u,
  session: /^Session$/u,
  invite: /^(Invite someone|Inviter quelqu’un)$/u,
  leave: /^(Leave|Quitter)$/u,
  join: /^(Join a session|Rejoindre une session)$/u,
  name: /^(Display name \(optional\)|Nom affiché \(facultatif\))/u,
  continue: /^(Continue|Continuer)$/u,
  readAnswer: /^(Read their answer|Lire sa réponse)$/u,
  swap: /^(Swap roles|Échanger les rôles)$/u,
  cancel: /^(Cancel|Annuler)$/u,
} as const;

export const SESSION_SCREENS = /^sc-(17-session-running|02-waiting)$/u;

export function screenOf(device: FrameLocator) {
  return device.locator('[data-screen]');
}

/** Waits until the device shows this mockup state, then checks the frames that changed. */
export async function reach(
  page: Page,
  harness: Harness,
  name: string,
  screen: string | RegExp,
): Promise<void> {
  await expect(screenOf(harness.device(name))).toHaveAttribute('data-screen', screen);
  await checkChangedFrames(page, harness);
}

/** The connection data that the device shows as a QR code. */
export async function codeOf(harness: Harness, name: string): Promise<string> {
  await expect.poll(async () => (await harness.state(name)).code).toBeDefined();
  const { code } = await harness.state(name);
  if (code === undefined) throw new Error(`${name}'s device shows no code`);
  return code;
}

/** The reader's camera sees the code that the shower's device shows: no code, the code in view, the code read. */
export async function readCode(harness: Harness, reader: string, shower: string): Promise<void> {
  const text = await codeOf(harness, shower);
  harness.codes.push(text);
  await harness.play(reader, [
    { kind: 'noCode' },
    { kind: 'codeInViewNotRead' },
    { kind: 'codeRead', text },
  ]);
}

/** Creates a session with the registry's test app, under this display name. */
export async function createSession(
  page: Page,
  harness: Harness,
  name: string,
  displayName = name,
): Promise<void> {
  const device = harness.isOpen(name) ? harness.device(name) : await harness.open(name);
  await checkChangedFrames(page, harness);
  await device.getByRole('button', { name: CONTROLS.create }).click();
  await reach(page, harness, name, 'sc-04-display-name');
  await device.getByRole('textbox', { name: CONTROLS.name }).fill(displayName);
  await device.getByRole('button', { name: CONTROLS.continue }).click();
  await reach(page, harness, name, SESSION_SCREENS);
}

/** The participant starts a QR handshake from the Session menu (SC-06). */
export async function invite(page: Page, harness: Harness, name: string): Promise<void> {
  const device = harness.device(name);
  await device.getByRole('button', { name: CONTROLS.session }).click();
  await device.getByRole('menuitem', { name: CONTROLS.invite }).click();
}

/** The participant shows the offer once its camera runs. */
export async function showOffer(page: Page, harness: Harness, name: string): Promise<void> {
  await invite(page, harness, name);
  await reach(page, harness, name, 'sc-06-offer-shown');
}

/** The newcomer opens the offer's URL, as the phone's camera app does (SC-07). */
export async function openOffer(
  page: Page,
  harness: Harness,
  newcomer: string,
  participant: string,
): Promise<void> {
  const url = await codeOf(harness, participant);
  harness.codes.push(url);
  await harness.open(newcomer, url);
  await reach(page, harness, newcomer, 'sc-04-display-name');
}

/** The newcomer reads the offer with Qrew's in-page scanner, from the home screen (SC-07, I-15). */
export async function scanOffer(
  page: Page,
  harness: Harness,
  newcomer: string,
  participant: string,
): Promise<void> {
  const device = harness.isOpen(newcomer) ? harness.device(newcomer) : await harness.open(newcomer);
  await checkChangedFrames(page, harness);
  await device.getByRole('button', { name: CONTROLS.join }).click();
  await reach(page, harness, newcomer, 'sc-07-scanning');
  await readCode(harness, newcomer, participant);
  await reach(page, harness, newcomer, 'sc-04-display-name');
}

/** The newcomer chooses a display name, or none, and shows its answer. */
export async function showAnswer(
  page: Page,
  harness: Harness,
  newcomer: string,
  displayName: string,
): Promise<void> {
  const device = harness.device(newcomer);
  await device.getByRole('textbox', { name: CONTROLS.name }).fill(displayName);
  await device.getByRole('button', { name: CONTROLS.continue }).click();
  await reach(page, harness, newcomer, 'sc-07-answer-shown');
}

/** The participant opens its camera view to read the answer. */
export async function aimAtAnswer(
  page: Page,
  harness: Harness,
  participant: string,
): Promise<void> {
  await harness.device(participant).getByRole('button', { name: CONTROLS.readAnswer }).click();
  await reach(page, harness, participant, 'sc-07-scanning');
}

/** The participant's camera reads the newcomer's answer. */
export async function readAnswer(
  page: Page,
  harness: Harness,
  participant: string,
  newcomer: string,
): Promise<void> {
  await aimAtAnswer(page, harness, participant);
  await readCode(harness, participant, newcomer);
}

/** The newcomer joins the participant's session through one QR handshake, with the phone's camera app. */
export async function join(
  page: Page,
  harness: Harness,
  participant: string,
  newcomer: string,
  displayName: string,
): Promise<void> {
  await showOffer(page, harness, participant);
  await openOffer(page, harness, newcomer, participant);
  await showAnswer(page, harness, newcomer, displayName);
  await readAnswer(page, harness, participant, newcomer);
  await reach(page, harness, newcomer, SESSION_SCREENS);
  await reach(page, harness, participant, SESSION_SCREENS);
}

/** The display names that the device lists, with "(you)" for its own (sc-17-session-running). */
export async function listedNames(device: FrameLocator): Promise<string[]> {
  const summary = device.getByRole('button', { name: /^Participants \(\d+\)/u });
  if ((await summary.getAttribute('aria-expanded')) !== 'true') await summary.click();
  const items = await device.getByRole('listitem').allTextContents();
  return items.map((item) => item.replace(/(connected|joignable)$/u, ''));
}
