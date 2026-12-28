import type { FrameLocator, Page } from '@playwright/test';
import { createBdd, test as base } from 'playwright-bdd';
import type { CameraFailure, Frame, LinkFailure } from '@qrew/core';
import type { DeviceSetup, DeviceState } from '../harness/harness-api.ts';

/** The shell's registry sets the test app to 1 to 8 participants (ADR-0029). */
const DEFAULT_SETUP: DeviceSetup = { minParticipants: 1, maxParticipants: 8 };

/** The steps' handle on the harness page: devices by name, their frames and their state. */
export class Harness {
  readonly names: string[] = [];
  /** The devices that a step silenced: nothing passes between them and the others (SC-19). */
  readonly silenced: string[] = [];
  /** The groups of each network split, whose devices hear nothing of each other (SC-27, SC-28). */
  readonly splits: (readonly [readonly string[], readonly string[]])[] = [];
  /** The devices whose participant left the session (SC-19, SC-29). */
  readonly left: string[] = [];
  /** The newcomers that the session refused (SC-12, SC-13). */
  readonly refused: string[] = [];
  /** The devices whose Qrew version is incompatible with the others' (SC-13). */
  readonly incompatible: string[] = [];
  /** Each reloaded device's participant identifier before its reload (SC-25). */
  readonly selfBefore = new Map<string, string | undefined>();
  /** The epoch of the device that a step silenced or made leave, just before (SC-19). */
  epochBefore?: number;
  /** The registry of the devices opened from now on: the same app as the session's (ADR-0029). */
  setup: DeviceSetup = DEFAULT_SETUP;
  /** Every code that a step gave to a camera, to tell a fresh offer (SC-11). */
  readonly codes: string[] = [];
  /** The device whose camera a step aims, for the steps that follow ("it gives…", SC-36). */
  scanner?: string;
  /** The devices whose camera fails to start, and why (SC-14, SC-16). */
  readonly cameraFailures = new Map<string, CameraFailure>();
  /** The device that a step saw explain a failure, for the step that follows ("it proposes…", SC-14, SC-16). */
  explainer?: string;
  /** The element that each screen reader user's device focused before the scenario's event (SC-37). */
  readonly focusBefore = new Map<string, string>();

  constructor(readonly page: Page) {}

  /** Opens the device on the home screen, or at an offer's URL as the phone's camera app does (SC-07). */
  async open(name: string, url?: string): Promise<FrameLocator> {
    await this.page.evaluate(
      ([device, limits, at]) => window.qrewHarness.addDevice(device, limits, at),
      [name, this.setup, url] as const,
    );
    this.names.push(name);
    const device = this.device(name);
    await device.locator('[data-screen]').waitFor();
    return device;
  }

  /** The devices whose frame opened anew since the last screen checks: their next check is that of a new page. */
  readonly reopened = new Set<string>();

  /**
   * Gives the device's registry the test app with these limits (ADR-0029); the
   * device must be on the home screen. Its frame opens anew (`reopened`).
   */
  async useApp(name: string, setup: DeviceSetup): Promise<void> {
    this.reopened.add(name);
    await this.page.evaluate(([device, limits]) => window.qrewHarness.setApp(device, limits), [
      name,
      setup,
    ] as const);
    await this.device(name).locator('[data-screen="sc-32-home"]').waitFor();
  }

  /**
   * Gives the device's frame these preferred languages, before it opens: each
   * frame stands for one device, so the browser language is set per frame.
   */
  async setBrowserLanguages(name: string, languages: readonly string[]): Promise<void> {
    if (this.isOpen(name))
      throw new Error(`${name}'s device is already open: set its languages first`);
    await this.page.addInitScript(
      ([device, preferred]) => {
        if (window.name !== device) return;
        Object.defineProperty(navigator, 'languages', { get: () => preferred });
        Object.defineProperty(navigator, 'language', { get: () => preferred[0] });
      },
      [name, languages] as const,
    );
  }

  /** Reloads the device's page (K5): its links close, its record stays, and its frame opens again. */
  async reload(name: string): Promise<void> {
    await this.page.evaluate((device) => window.qrewHarness.reload(device), name);
    await this.device(name).locator('[data-screen]').waitFor();
  }

  isOpen(name: string): boolean {
    return this.names.includes(name);
  }

  device(name: string): FrameLocator {
    return this.page.frameLocator(`iframe[name="${name}"]`);
  }

  state(name: string): Promise<DeviceState> {
    return this.page.evaluate((device) => window.qrewHarness.state(device), name);
  }

  /** The device's FakeCamera sees these frames now. */
  play(name: string, frames: readonly Frame[]): Promise<void> {
    return this.page.evaluate(([d, f]) => window.qrewHarness.play(d, f), [name, frames] as const);
  }

  slowCameraStart(name: string, delay: number): Promise<void> {
    return this.page.evaluate(([d, t]) => window.qrewHarness.slowCameraStart(d, t), [
      name,
      delay,
    ] as const);
  }

  /** The device's camera fails to start with this reason from now on; undefined: it starts again. */
  async failCamera(name: string, reason: CameraFailure | undefined): Promise<void> {
    await this.page.evaluate(([d, r]) => window.qrewHarness.failCamera(d, r), [
      name,
      reason ?? null,
    ] as const);
    if (reason === undefined) this.cameraFailures.delete(name);
    else this.cameraFailures.set(name, reason);
  }

  /** The device's next link stays in its checks, its transport giving this reason why. */
  failNextLink(name: string, reason: LinkFailure): Promise<void> {
    return this.page.evaluate(([d, r]) => window.qrewHarness.failNextLink(d, r), [
      name,
      reason,
    ] as const);
  }

  cameraRunning(name: string): Promise<boolean> {
    return this.page.evaluate((d) => window.qrewHarness.cameraRunning(d), name);
  }

  /** The tones and vibrations the device gave (DR-05). */
  feedback(name: string): Promise<readonly string[]> {
    return this.page.evaluate((d) => window.qrewHarness.feedback(d), name);
  }

  holdInChecks(name: string): Promise<void> {
    return this.page.evaluate((d) => window.qrewHarness.holdInChecks(d), name);
  }

  cutOff(name: string): Promise<void> {
    return this.page.evaluate((d) => window.qrewHarness.cutOff(d), name);
  }

  /** Nothing passes between the device and the others from now on, its links open (SC-19). */
  async silence(name: string): Promise<void> {
    await this.page.evaluate((d) => window.qrewHarness.silence(d), name);
    this.silenced.push(name);
  }

  /** Nothing passes between the two groups from now on, their links open (SC-27, SC-28). */
  async split(one: readonly string[], other: readonly string[]): Promise<void> {
    await this.page.evaluate(([a, b]) => window.qrewHarness.split(a, b), [one, other] as const);
    this.splits.push([one, other]);
  }

  /**
   * Two devices on either side of a split are on one network again, for a
   * QR handshake between them: their messages pass, on any link (SC-28).
   */
  async meetAcrossSplit(one: string, other: string): Promise<void> {
    const across = this.splits.some(
      ([a, b]) => (a.includes(one) && b.includes(other)) || (a.includes(other) && b.includes(one)),
    );
    if (across)
      await this.page.evaluate(([a, b]) => window.qrewHarness.carryAgain(a, b), [
        one,
        other,
      ] as const);
  }

  /** Every link of the device closes; it is silent to the others until it comes back (SC-22, SC-24). */
  async disconnect(name: string): Promise<void> {
    await this.page.evaluate((d) => window.qrewHarness.disconnect(d), name);
    this.silenced.push(name);
  }

  /** The device came back: the others hear it again (SC-24). */
  cameBack(name: string): void {
    const at = this.silenced.indexOf(name);
    if (at !== -1) this.silenced.splice(at, 1);
  }

  /** The devices of the session that hear each other, the silenced ones, those that left and those refused left out. */
  get heard(): string[] {
    return this.names.filter(
      (name) =>
        !this.silenced.includes(name) && !this.left.includes(name) && !this.refused.includes(name),
    );
  }

  openLinks(name: string): Promise<number> {
    return this.page.evaluate((d) => window.qrewHarness.openLinks(d), name);
  }

  /** Moves the shared FakeClock. */
  pass(delay: number): Promise<void> {
    return this.page.evaluate((t) => window.qrewHarness.pass(t), delay);
  }
}

export interface HarnessOptions {
  /** phone: 360 × 640 frames; desktop: 1280 × 800 (strategy, End-to-end harness). */
  readonly frameSize: 'phone' | 'desktop';
}

export const test = base.extend<HarnessOptions & { harness: Harness }>({
  frameSize: ['phone', { option: true }],
  harness: async ({ page, frameSize }, use) => {
    await page.goto(`/?size=${frameSize}`);
    await use(new Harness(page));
  },
});

export const { Given, When, Then, AfterStep } = createBdd(test);
