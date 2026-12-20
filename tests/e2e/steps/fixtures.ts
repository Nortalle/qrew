import type { FrameLocator, Page } from '@playwright/test';
import { createBdd, test as base } from 'playwright-bdd';
import type { DeviceSetup, DeviceState } from '../harness/harness-api.ts';

/** The shell's registry sets the test app to 1 to 8 participants (ADR-0029). */
const DEFAULT_SETUP: DeviceSetup = { minParticipants: 1, maxParticipants: 8 };

/** The steps' handle on the harness page: devices by name, their frames and their state. */
export class Harness {
  readonly names: string[] = [];

  constructor(readonly page: Page) {}

  async open(name: string, setup: DeviceSetup = DEFAULT_SETUP): Promise<FrameLocator> {
    await this.page.evaluate(([device, limits]) => window.qrewHarness.addDevice(device, limits), [
      name,
      setup,
    ] as const);
    this.names.push(name);
    const device = this.device(name);
    await device.locator('[data-screen]').waitFor();
    return device;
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
