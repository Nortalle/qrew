import type { CameraFailure, Frame, LinkFailure } from '@qrew/core';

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
  /** The epoch of the leader that the device follows. */
  readonly epoch?: number;
  readonly participants: readonly { readonly id: string; readonly displayName: string }[];
  /** The connection data that the device shows as a QR code, which a step gives to the reading device's camera. */
  readonly code?: string;
}

/** The parent page's object, which the steps call through page.evaluate. */
export interface HarnessApi {
  /** Adds the device's frame, on the home screen or at an offer's URL (the phone's camera app, SC-07). */
  addDevice(name: string, setup: DeviceSetup, url?: string): void;
  /**
   * Gives a device's registry another test app, then opens its frame again at
   * the same URL; resolves once the frame registers, and rejects, naming the
   * device, if it does not within a bound.
   */
  setApp(name: string, setup: DeviceSetup): Promise<void>;
  /**
   * Reloads the device's page (K5): its links close, its old page stops,
   * and its frame opens again at the same URL on new fakes with the same
   * record; resolves once the frame registers, as setApp does.
   */
  reload(name: string): Promise<void>;
  state(name: string): DeviceState;
  /** The device's FakeCamera sees these frames now. */
  play(name: string, frames: readonly Frame[]): void;
  /** The device's camera takes this long to start, on the FakeClock. */
  slowCameraStart(name: string, delay: number): void;
  cameraRunning(name: string): boolean;
  /** The device's camera fails to start with this reason from now on; null: it starts again (SC-14, SC-16). */
  failCamera(name: string, reason: CameraFailure | null): void;
  /** The device's next link stays in its checks, its transport giving this reason why (SC-14, R-15). */
  failNextLink(name: string, reason: LinkFailure): void;
  /** The tones and vibrations the device gave (DR-05). */
  feedback(name: string): readonly string[];
  /** The device's links stay in their checks and never open (SC-10). */
  holdInChecks(name: string): void;
  /** Nothing passes between the device and the others: no check reaches it as an answerer (R-03, DR-04). */
  cutOff(name: string): void;
  /** Nothing passes between the device and the others, its links open (SC-19). */
  silence(name: string): void;
  /** Nothing passes between a device of one group and a device of the other, their links open (SC-27, SC-28). */
  split(one: readonly string[], other: readonly string[]): void;
  /** The messages between these two devices pass again, both ways, on any link (SC-28). */
  carryAgain(one: string, other: string): void;
  /** Every open link of the device closes: nothing passes between it and the others (SC-22). */
  disconnect(name: string): void;
  openLinks(name: string): number;
  /** Moves the shared FakeClock ("15 seconds pass"). */
  pass(delay: number): void;
}

declare global {
  interface Window {
    qrewHarness: HarnessApi;
  }
}
