/** What a scenario sets for a device's app registry: the test app's limits. */
export interface DeviceSetup {
  readonly minParticipants: number;
  readonly maxParticipants: number;
}

/** A device's session state, as plain data for the steps (strategy, End-to-end harness). */
export interface DeviceState {
  /** Identifiers in hexadecimal; nothing while the device is in no session. */
  readonly self?: string;
  readonly leader?: string;
  readonly participants: readonly { readonly id: string; readonly displayName: string }[];
}

/** The parent page's object, which the steps call through page.evaluate. */
export interface HarnessApi {
  addDevice(name: string, setup: DeviceSetup): void;
  /** Gives a device's registry another test app, then reloads its frame; resolves once the frame is back. */
  setApp(name: string, setup: DeviceSetup): Promise<void>;
  state(name: string): DeviceState;
}

declare global {
  interface Window {
    qrewHarness: HarnessApi;
  }
}
