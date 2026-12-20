import type { FrameLocator, Page } from '@playwright/test';
import { createBdd, test as base } from 'playwright-bdd';
import type { DeviceSetup, DeviceState } from '../harness/harness-api.ts';

/** The shell's registry sets the test app to 1 to 8 participants (ADR-0029). */
const DEFAULT_SETUP: DeviceSetup = { minParticipants: 1, maxParticipants: 8 };

/** The steps' handle on the harness page: devices by name, their frames and their state. */
export class Harness {
  readonly names: string[] = [];

  constructor(readonly page: Page) {}

  async open(name: string): Promise<FrameLocator> {
    await this.page.evaluate(([device, limits]) => window.qrewHarness.addDevice(device, limits), [
      name,
      DEFAULT_SETUP,
    ] as const);
    this.names.push(name);
    const device = this.device(name);
    await device.locator('[data-screen]').waitFor();
    return device;
  }

  /** Gives the device's registry the test app with these limits (ADR-0029); the device must be on the home screen. */
  async useApp(name: string, setup: DeviceSetup): Promise<void> {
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

  isOpen(name: string): boolean {
    return this.names.includes(name);
  }

  device(name: string): FrameLocator {
    return this.page.frameLocator(`iframe[name="${name}"]`);
  }

  state(name: string): Promise<DeviceState> {
    return this.page.evaluate((device) => window.qrewHarness.state(device), name);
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
