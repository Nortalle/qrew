import type { Storage } from '../ports/storage.ts';
import type { Ports } from '../session/ports.ts';
import { FakeCamera } from './fake-camera.ts';
import { FakeClock } from './fake-clock.ts';
import { FakeFeedback } from './fake-feedback.ts';
import { FakeNetwork, type FakeTransport } from './fake-network.ts';
import { FakeVisibility } from './fake-visibility.ts';
import { FakeWakeLock } from './fake-wake-lock.ts';
import { MemoryStorage } from './memory-storage.ts';
import { SeededRandom } from './seeded-random.ts';

/** The start of an offer's URL in tests: a reserved example domain (RFC 2606). */
export const TEST_OFFER_PREFIX = 'https://qrew.example/qrew/#o=';

/** One device's ports on fakes, with the fakes a test drives. */
export interface FakeDevice {
  readonly ports: Ports;
  readonly transport: FakeTransport;
  readonly camera: FakeCamera;
  readonly wakeLock: FakeWakeLock;
  readonly visibility: FakeVisibility;
  readonly feedback: FakeFeedback;
}

/** Devices that share one FakeClock and one FakeNetwork (strategy, Determinism). */
export class FakeWorld {
  readonly clock = new FakeClock();
  readonly network = new FakeNetwork(this.clock);

  /** publishesRealAddress: whether the device's offers carry a local address (DR-02). */
  device(
    name: string,
    seed: number,
    storage: Storage = new MemoryStorage(),
    publishesRealAddress = false,
  ): FakeDevice {
    const transport = this.network.addDevice(name, publishesRealAddress);
    const camera = new FakeCamera(this.clock);
    const wakeLock = new FakeWakeLock();
    const visibility = new FakeVisibility();
    const feedback = new FakeFeedback();
    const ports: Ports = {
      transport,
      camera,
      storage,
      wakeLock,
      visibility,
      feedback,
      clock: this.clock,
      random: new SeededRandom(seed),
    };
    return { ports, transport, camera, wakeLock, visibility, feedback };
  }

  /** Lets the promises run and delivers what is due now, until nothing is left to do. */
  async settle(): Promise<void> {
    for (let turn = 0; turn < 50; turn += 1) {
      await Promise.resolve();
      this.clock.advance(0);
    }
  }

  /** Moves the time, then settles. */
  async pass(delay: number): Promise<void> {
    this.clock.advance(delay);
    await this.settle();
  }
}
