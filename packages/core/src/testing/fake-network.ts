import type {
  LinkFailure,
  LinkId,
  Opened,
  Transport,
  TransportListener,
} from '../ports/transport.ts';
import type { Message } from '../protocol/messages.ts';
import { decodeUtf8 } from '../protocol/utf8.ts';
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

/**
 * A data-channel description that the compact connection data can carry
 * (ADR-0016): its ICE user fragment names the link, so that a description
 * rebuilt from a code still finds it. Its address is in a documentation range.
 */
function fakeDescription(kind: 'offer' | 'answer', id: number): string {
  return [
    'v=0',
    'o=- 1 2 IN IP4 127.0.0.1',
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    `a=ice-ufrag:${kind}${id}`,
    'a=ice-pwd:fakepasswordfakepassword',
    `a=fingerprint:sha-256 ${Array.from({ length: 32 }, () => 'AB').join(':')}`,
    `a=setup:${kind === 'offer' ? 'actpass' : 'active'}`,
    'a=mid:0',
    'a=sctp-port:5000',
    `a=candidate:1 1 udp 2122260223 192.0.2.${id % 250} ${String(9000 + id)} typ host`,
    '',
  ].join('\r\n');
}

/** The messages of these types, every type when there are none, that one device sends another. */
interface Dropped {
  readonly from: string;
  readonly to: string;
  readonly types: ReadonlySet<string>;
}

/** The type of an encoded message, if the bytes are one. */
function typeOf(bytes: Uint8Array): unknown {
  try {
    const parsed: unknown = JSON.parse(decodeUtf8(bytes) ?? '');
    return typeof parsed === 'object' && parsed !== null && 't' in parsed ? parsed.t : undefined;
  } catch {
    return undefined;
  }
}

/** The link that a description names, from its ICE user fragment. */
function named(kind: 'offer' | 'answer', text: string): number | undefined {
  const found = new RegExp(`^a=ice-ufrag:${kind}(\\d+)$`, 'mu').exec(text);
  return found === null ? undefined : Number(found[1]);
}

/** Links the fake devices of one test in one process; messages arrive when the FakeClock moves. */
export class FakeNetwork {
  private readonly links = new Map<number, Link>();
  private readonly held = new Set<string>();
  private readonly cut = new Set<string>();
  private readonly silenced = new Set<string>();
  /** The devices whose next link fails, with why. */
  private readonly failing = new Map<string, LinkFailure>();
  /** Why each failed link did not open, by device and link. */
  private readonly failures = new Map<string, LinkFailure>();
  private dropped: readonly Dropped[] = [];
  private nextOffer = 1;

  constructor(private readonly clock: FakeClock) {}

  /** A device whose transport says whether it publishes a real address (DR-02). */
  addDevice(name: string, publishesRealAddress = false): FakeTransport {
    return new FakeTransport(name, this, publishesRealAddress);
  }

  /**
   * The links of this device that complete from now on stay in their connectivity checks,
   * on both ends, and never open (SC-10 on both devices, SC-11, DR-04, SC-36 to keep the
   * linking screen; SC-09, DR-02; DR-03's proposal with no route; SC-15 planned).
   */
  holdInChecks(device: string): void {
    this.held.add(device);
  }

  /**
   * The next link of this device that completes stays in its checks and never
   * opens, and the device's whyNotOpen gives this reason for it (SC-14, R-15).
   */
  failNext(device: string, reason: LinkFailure): void {
    this.failing.set(device, reason);
  }

  /** Why this device's link did not open: the reason that failNext set, else failed checks. */
  whyNotOpen(device: FakeTransport, link: LinkId): LinkFailure {
    return this.failures.get(`${device.name} ${String(link.value)}`) ?? 'checksFailed';
  }

  /** The links of this device that are open. */
  openLinks(device: string): LinkId[] {
    return [...this.links.values()].flatMap(({ offerer, answerer, open }) =>
      [offerer, answerer].flatMap((end) => (open && end?.device.name === device ? [end.link] : [])),
    );
  }

  /** This device's end of its open link with the other, if they have one. */
  linkBetween(device: string, other: string): LinkId | undefined {
    for (const { offerer, answerer, open } of this.links.values()) {
      if (!open || answerer === undefined) continue;
      if (offerer.device.name === device && answerer.device.name === other) return offerer.link;
      if (answerer.device.name === device && offerer.device.name === other) return answerer.link;
    }
    return undefined;
  }

  /**
   * Nothing passes between this device and the others (R-03): its links
   * never open, and no check reaches their answerer, while their offerer's
   * checks start once it has the answer (DR-04).
   */
  cutOff(device: string): void {
    this.cut.add(device);
  }

  /** The links of this device that complete from now on open again, held or cut off before (SC-11). */
  stopHolding(device: string): void {
    this.held.delete(device);
    this.cut.delete(device);
  }

  /**
   * The device goes silent: its messages, and those to it, are dropped both
   * ways while its links stay open, including those in flight ("goes
   * silent", SC-19, SC-20).
   */
  silence(device: string): void {
    this.silenced.add(device);
  }

  /**
   * From now on, the messages of these types, every type when none is given,
   * that one device sends the other on their link are lost, the link staying
   * open, until either device is restored (SC-19, K4, DR-03).
   */
  drop(from: string, to: string, types: readonly Message['t'][] = []): void {
    this.dropped = [...this.dropped, { from, to, types: new Set(types) }];
  }

  /** The messages between these two devices pass again, both ways, their other drops kept (SC-28). */
  carryAgain(one: string, other: string): void {
    this.dropped = this.dropped.filter(
      ({ from, to }) => !((from === one && to === other) || (from === other && to === one)),
    );
  }

  /** The device's messages pass again ("back from silence", SC-20), those it dropped included. */
  restore(device: string): void {
    this.silenced.delete(device);
    this.dropped = this.dropped.filter(({ from, to }) => from !== device && to !== device);
  }

  /**
   * The device's page reloads: every link of it closes, on both ends, as a
   * browser closes a page's data channels (SC-25, SC-30).
   */
  reload(device: string): void {
    for (const { offerer, answerer, open } of this.links.values()) {
      const end = [offerer, answerer].find((one) => one?.device.name === device);
      if (open && end !== undefined) this.close(end.device, end.link);
    }
  }

  offer(device: FakeTransport, link: LinkId): string {
    const id = this.nextOffer++;
    this.links.set(id, { offerer: { device, link }, open: false });
    return fakeDescription('offer', id);
  }

  answer(device: FakeTransport, link: LinkId, offer: string): string {
    const id = named('offer', offer);
    const found = id === undefined ? undefined : this.links.get(id);
    if (id === undefined || found === undefined || found.answerer !== undefined) {
      throw new Error(`Not an offer that can be answered: ${offer}`);
    }
    found.answerer = { device, link };
    return fakeDescription('answer', id);
  }

  complete(answer: string): void {
    const id = named('answer', answer);
    const found = id === undefined ? undefined : this.links.get(id);
    const { offerer, answerer } = found ?? {};
    if (found === undefined || offerer === undefined || answerer === undefined) {
      throw new Error(`Not an answer: ${answer}`);
    }
    // Checks start on both ends once each knows the other: the answerer's
    // device keeps showing its answer until then (DR-04).
    const ends = [offerer.device.name, answerer.device.name];
    const cutOff = ends.some((name) => this.cut.has(name));
    const failed = [offerer, answerer].filter(({ device }) => this.failing.has(device.name));
    for (const { device, link } of failed) {
      const reason = this.failing.get(device.name) ?? 'checksFailed';
      this.failing.delete(device.name);
      this.failures.set(`${device.name} ${String(link.value)}`, reason);
    }
    const held = failed.length > 0 || ends.some((name) => this.held.has(name));
    this.clock.setTimer(0, () => {
      offerer.device.listener?.linkChecking(offerer.link);
      if (cutOff) return;
      answerer.device.listener?.linkChecking(answerer.link);
      if (held) return;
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
      const silent = [from, other?.device].some((end) => this.silenced.has(end?.name ?? ''));
      const lost = this.dropped.some(
        ({ from: sender, to, types }) =>
          sender === from.name &&
          to === other?.device.name &&
          (types.size === 0 || types.has(String(typeOf(copy)))),
      );
      if (found?.open === true && !silent && !lost)
        other?.device.listener?.message(other.link, copy);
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
    private readonly realAddress: boolean,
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

  publishesRealAddress(): Promise<boolean> {
    return Promise.resolve(this.realAddress);
  }

  whyNotOpen(link: LinkId): Promise<LinkFailure> {
    return Promise.resolve(this.network.whyNotOpen(this, link));
  }

  listen(listener: TransportListener): void {
    this.listener = listener;
  }
}
