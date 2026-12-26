import type { Clock, TimerId } from '../ports/clock.ts';
import type { SavedRecord, Storage } from '../ports/storage.ts';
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

/**
 * One page load's view of the shared FakeClock: once the page is gone, its
 * timers no longer fire and it sets none, as a browser drops a page's
 * timers when it reloads (K5, SC-25).
 */
class PageClock implements Clock {
  private readonly timers = new Set<number>();
  private gone = false;

  constructor(private readonly clock: FakeClock) {}

  now(): number {
    return this.clock.now();
  }

  setTimer(delay: number, callback: () => void): TimerId {
    if (this.gone) return { value: 0 };
    const timer = this.clock.setTimer(delay, () => {
      this.timers.delete(timer.value);
      callback();
    });
    this.timers.add(timer.value);
    return timer;
  }

  cancelTimer(timer: TimerId): void {
    this.timers.delete(timer.value);
    this.clock.cancelTimer(timer);
  }

  close(): void {
    this.gone = true;
    for (const value of this.timers) this.clock.cancelTimer({ value });
    this.timers.clear();
  }
}

/** One page load's use of the device's storage: once the page is gone, it saves nothing (K5, SC-25). */
class PageStorage implements Storage {
  private gone = false;

  constructor(readonly storage: Storage) {}

  load(): Promise<SavedRecord | undefined> {
    return this.storage.load();
  }

  save(record: SavedRecord): Promise<void> {
    return this.gone ? Promise.resolve() : this.storage.save(record);
  }

  requestPersistence(): Promise<boolean> {
    return this.storage.requestPersistence();
  }

  close(): void {
    this.gone = true;
  }
}

/** What a page load holds, so that a reload ends it and opens the same device again. */
interface Page {
  readonly clock: PageClock;
  readonly storage: PageStorage;
  readonly name: string;
  readonly publishesRealAddress: boolean;
}

/** Devices that share one FakeClock and one FakeNetwork (strategy, Determinism). */
export class FakeWorld {
  readonly clock = new FakeClock();
  readonly network = new FakeNetwork(this.clock);
  /** Each device's page load, by its ports. */
  private readonly pages = new WeakMap<Ports, Page>();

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
    const page = {
      clock: new PageClock(this.clock),
      storage: new PageStorage(storage),
      name,
      publishesRealAddress,
    };
    const ports: Ports = {
      transport,
      camera,
      storage: page.storage,
      wakeLock,
      visibility,
      feedback,
      clock: page.clock,
      random: new SeededRandom(seed),
    };
    this.pages.set(ports, page);
    return { ports, transport, camera, wakeLock, visibility, feedback };
  }

  /**
   * The device's page reloads (K5, SC-25): its links close, its page's
   * timers and saves stop, and the new page gets new fakes on the same
   * storage, with a Random port of this seed, a page load drawing afresh.
   */
  reload(device: FakeDevice, seed: number): FakeDevice {
    const page = this.pages.get(device.ports);
    if (page === undefined) throw new Error('Not a device of a FakeWorld');
    page.clock.close();
    page.storage.close();
    this.network.reload(page.name);
    return this.device(page.name, seed, page.storage.storage, page.publishesRealAddress);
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
