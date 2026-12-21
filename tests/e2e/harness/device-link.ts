import type { Ports } from '@qrew/core';
import type { DeviceSetup, DeviceState } from './harness-api.ts';

/** What the parent gives a device's frame, and what the frame gives back. */
export interface DeviceLink {
  setup(name: string): DeviceSetup;
  ports(name: string): Ports;
  register(name: string, inspect: () => DeviceState): void;
}

declare global {
  interface Window {
    qrewDevices: DeviceLink;
    /** The element this device's frame last focused: the page's focus is in one frame only (strategy, End-to-end harness). */
    qrewLastFocused?: Element;
  }
}
