import type { LinkId, Opened, Transport, TransportListener } from '../ports/transport.ts';
import type { FakeClock } from './fake-clock.ts';

interface End {
  readonly device: FakeTransport;
  readonly link: LinkId;
}

interface Link {
  readonly offerer: End;
  answerer?: End;
  open: boolean;
}

const OFFER = 'fake-offer:';
const ANSWER = 'fake-answer:';

/** Links the fake devices of one test in one process; messages arrive when the FakeClock moves. */
export class FakeNetwork {
  private readonly links = new Map<number, Link>();
  private nextOffer = 1;

  constructor(private readonly clock: FakeClock) {}

  addDevice(name: string): FakeTransport {
    return new FakeTransport(name, this);
  }

  /** The offer's description names it, so that whoever reads it can answer it. */
  offer(device: FakeTransport, link: LinkId): string {
    const id = this.nextOffer++;
    this.links.set(id, { offerer: { device, link }, open: false });
    return `${OFFER}${id}`;
  }

  answer(device: FakeTransport, link: LinkId, offer: string): string {
    const id = Number(offer.slice(OFFER.length));
    const found = this.links.get(id);
    if (!offer.startsWith(OFFER) || found === undefined || found.answerer !== undefined) {
      throw new Error(`Not an offer that can be answered: ${offer}`);
    }
    found.answerer = { device, link };
    return `${ANSWER}${id}`;
  }

  complete(answer: string): void {
    const found = this.links.get(Number(answer.slice(ANSWER.length)));
    const { offerer, answerer } = found ?? {};
    if (found === undefined || offerer === undefined || answerer === undefined) {
      throw new Error(`Not an answer: ${answer}`);
    }
    this.clock.setTimer(0, () => {
      found.open = true;
      offerer.device.listener?.linkOpen(offerer.link);
      answerer.device.listener?.linkOpen(answerer.link);
    });
  }

  send(from: FakeTransport, link: LinkId, bytes: Uint8Array): void {
    const copy = bytes.slice();
    const other = this.otherEnd(from, link);
    this.clock.setTimer(0, () => {
      const found = this.find(from, link);
      if (found?.open === true) other?.device.listener?.message(other.link, copy);
    });
  }

  close(from: FakeTransport, link: LinkId): void {
    const found = this.find(from, link);
    if (found === undefined) return;
    this.clock.setTimer(0, () => {
      if (!found.open) return;
      found.open = false;
      for (const end of [found.offerer, found.answerer]) end?.device.listener?.linkClosed(end.link);
    });
  }

  private find(device: FakeTransport, link: LinkId): Link | undefined {
    const isEnd = (end?: End) => end?.device === device && end.link.value === link.value;
    return [...this.links.values()].find(
      ({ offerer, answerer }) => isEnd(offerer) || isEnd(answerer),
    );
  }

  private otherEnd(device: FakeTransport, link: LinkId): End | undefined {
    const found = this.find(device, link);
    return found?.offerer.device === device ? found.answerer : found?.offerer;
  }
}

/** Fake of the Transport port: one device's end of the FakeNetwork. */
export class FakeTransport implements Transport {
  listener: TransportListener | undefined;
  private nextLink = 1;

  constructor(
    readonly name: string,
    private readonly network: FakeNetwork,
  ) {}

  createOffer(): Promise<Opened> {
    const link = { value: this.nextLink++ };
    return Promise.resolve({ link, description: this.network.offer(this, link) });
  }

  acceptOffer(description: string): Promise<Opened> {
    const link = { value: this.nextLink++ };
    // An executor that throws rejects the promise, as a browser does with a bad description.
    return new Promise((resolve) => {
      resolve({ link, description: this.network.answer(this, link, description) });
    });
  }

  acceptAnswer(_link: LinkId, description: string): void {
    this.network.complete(description);
  }

  send(link: LinkId, bytes: Uint8Array): void {
    this.network.send(this, link, bytes);
  }

  close(link: LinkId): void {
    this.network.close(this, link);
  }

  listen(listener: TransportListener): void {
    this.listener = listener;
  }
}
