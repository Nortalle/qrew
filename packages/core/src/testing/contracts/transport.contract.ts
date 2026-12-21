import { afterEach, describe, expect, it } from 'vitest';
import type { LinkFailure, LinkId, Transport, TransportListener } from '../../ports/transport.ts';

/** Two transports that can link, and a way to let their events happen. */
export interface TransportPair {
  readonly offerer: Transport;
  readonly answerer: Transport;
  /** Resolves once until resolves: the fake moves its clock, the browser just waits. */
  readonly settle: <T>(until: Promise<T>) => Promise<T>;
  /** Lets delay milliseconds pass: the fake moves its clock, the browser waits. */
  readonly pause: (delay: number) => Promise<void>;
  readonly dispose: () => void;
}

type Event =
  | { readonly kind: 'linkChecking'; readonly link: number }
  | { readonly kind: 'linkOpen'; readonly link: number }
  | { readonly kind: 'message'; readonly link: number; readonly text: string }
  | { readonly kind: 'linkClosed'; readonly link: number }
  | { readonly kind: 'linkFailed'; readonly link: number; readonly reason: LinkFailure };

/** Records a transport's events, and gives a promise for an event to come. */
class Recorder implements TransportListener {
  readonly events: Event[] = [];
  private waiting: (() => void)[] = [];

  linkChecking(link: LinkId): void {
    this.record({ kind: 'linkChecking', link: link.value });
  }

  linkOpen(link: LinkId): void {
    this.record({ kind: 'linkOpen', link: link.value });
  }

  message(link: LinkId, bytes: Uint8Array): void {
    this.record({ kind: 'message', link: link.value, text: String.fromCharCode(...bytes) });
  }

  linkClosed(link: LinkId): void {
    this.record({ kind: 'linkClosed', link: link.value });
  }

  linkFailed(link: LinkId, reason: LinkFailure): void {
    this.record({ kind: 'linkFailed', link: link.value, reason });
  }

  until(count: (events: readonly Event[]) => boolean): Promise<void> {
    return new Promise((resolve) => {
      const check = () => {
        if (!count(this.events)) return false;
        resolve();
        return true;
      };
      if (!check()) this.waiting.push(() => void check());
    });
  }

  private record(event: Event): void {
    this.events.push(event);
    for (const wake of this.waiting) wake();
  }
}

/** Long enough for a browser's answerer to start its ICE checks and get answers. */
const CHECKS_WAIT = 2000;

// ASCII only: the core has no text codec, and these texts need none.
const bytes = (text: string) => Uint8Array.from(text, (character) => character.charCodeAt(0));
const kinds = (kind: Event['kind']) => (events: readonly Event[]) =>
  events.filter((e) => e.kind === kind);

/** The behaviour that the session logic relies on, for every Transport (strategy, contract suites). */
export function transportContract(name: string, makePair: () => TransportPair): void {
  describe(`Transport contract: ${name}`, () => {
    let current: TransportPair | undefined;
    afterEach(() => current?.dispose());

    async function linked() {
      const pair = makePair();
      current = pair;
      const { offerer, answerer, settle } = pair;
      const offererEvents = new Recorder();
      const answererEvents = new Recorder();
      offerer.listen(offererEvents);
      answerer.listen(answererEvents);
      const offer = await settle(offerer.createOffer());
      const answer = await settle(answerer.acceptOffer(offer.description));
      offerer.acceptAnswer(offer.link, answer.description);
      await settle(
        Promise.all([
          offererEvents.until((events) => kinds('linkOpen')(events).length === 1),
          answererEvents.until((events) => kinds('linkOpen')(events).length === 1),
        ]),
      );
      return { pair, offer, answer, offererEvents, answererEvents };
    }

    it('opens a link on both ends from an offer and its answer, after its connectivity checks', async () => {
      const { offer, answer, offererEvents, answererEvents } = await linked();
      expect(offererEvents.events).toEqual([
        { kind: 'linkChecking', link: offer.link.value },
        { kind: 'linkOpen', link: offer.link.value },
      ]);
      expect(answererEvents.events).toEqual([
        { kind: 'linkChecking', link: answer.link.value },
        { kind: 'linkOpen', link: answer.link.value },
      ]);
    });

    it('DR-04: reports no checks on the answerer before the offerer accepts its answer', async () => {
      const pair = makePair();
      current = pair;
      const answererEvents = new Recorder();
      pair.offerer.listen(new Recorder());
      pair.answerer.listen(answererEvents);
      const offer = await pair.settle(pair.offerer.createOffer());
      await pair.settle(pair.answerer.acceptOffer(offer.description));
      await pair.pause(CHECKS_WAIT);
      expect(answererEvents.events).toEqual([]);
    });

    it('delivers the bytes sent, in order, both ways', async () => {
      const { pair, offer, answer, offererEvents, answererEvents } = await linked();
      pair.offerer.send(offer.link, bytes('one'));
      pair.offerer.send(offer.link, bytes('two'));
      pair.answerer.send(answer.link, bytes('back'));
      await pair.settle(
        Promise.all([
          answererEvents.until((events) => kinds('message')(events).length === 2),
          offererEvents.until((events) => kinds('message')(events).length === 1),
        ]),
      );
      expect(kinds('message')(answererEvents.events)).toEqual([
        { kind: 'message', link: answer.link.value, text: 'one' },
        { kind: 'message', link: answer.link.value, text: 'two' },
      ]);
      expect(kinds('message')(offererEvents.events)).toEqual([
        { kind: 'message', link: offer.link.value, text: 'back' },
      ]);
    });

    it('DR-02: tells whether it publishes a real address from a throwaway offer that opens no link', async () => {
      const pair = makePair();
      current = pair;
      const offererEvents = new Recorder();
      const answererEvents = new Recorder();
      pair.offerer.listen(offererEvents);
      pair.answerer.listen(answererEvents);
      expect(typeof (await pair.settle(pair.offerer.publishesRealAddress()))).toBe('boolean');
      await pair.pause(CHECKS_WAIT);
      expect([...offererEvents.events, ...answererEvents.events]).toEqual([]);
    });

    it('R-15: tells failed checks as why a link did not open, where local network access is not denied', async () => {
      const pair = makePair();
      current = pair;
      pair.offerer.listen(new Recorder());
      const offer = await pair.settle(pair.offerer.createOffer());
      expect(await pair.settle(pair.offerer.whyNotOpen(offer.link))).toBe('checksFailed');
    });

    it('closes the link on both ends when one end closes it', async () => {
      const { pair, offer, answer, offererEvents, answererEvents } = await linked();
      pair.answerer.close(answer.link);
      await pair.settle(
        Promise.all([
          offererEvents.until((events) => kinds('linkClosed')(events).length === 1),
          answererEvents.until((events) => kinds('linkClosed')(events).length === 1),
        ]),
      );
      expect(kinds('linkClosed')(offererEvents.events)).toEqual([
        { kind: 'linkClosed', link: offer.link.value },
      ]);
      expect(kinds('linkClosed')(answererEvents.events)).toEqual([
        { kind: 'linkClosed', link: answer.link.value },
      ]);
    });
  });
}
