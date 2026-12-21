import type { Participant } from './participant.ts';
import type { ParticipantId } from './participant-id.ts';

/**
 * Where a forwarded handshake stands (SC-08): relayed when its link did not
 * open, so that a relay carries the pair's messages (SC-09); refused when
 * the pair's versions are incompatible, the pair then relayed too (SC-13).
 */
export type ForwardedHandshakeState = 'offerSent' | 'linking' | 'linked' | 'refused' | 'relayed';

/**
 * What happens to a forwarded handshake, on either device of the pair;
 * linkFailed: its link did not open within LINK_OPEN_TIMEOUT, or its
 * connection data are such that no message can carry them (SC-09);
 * refusalRead: the offerer reads the other one's refusal, and
 * versionsIncompatible: the answerer reads an incompatible offer, or the
 * offerer an incompatible answer (SC-13).
 */
export type HandshakeEvent =
  'answerRead' | 'refusalRead' | 'versionsIncompatible' | 'linkOpen' | 'linkFailed';

const NEXT: Readonly<Record<HandshakeEvent, ForwardedHandshakeState>> = {
  answerRead: 'linking',
  refusalRead: 'refused',
  versionsIncompatible: 'refused',
  linkOpen: 'linked',
  linkFailed: 'relayed',
};

/** The handshake that links a newcomer with a participant through the newcomer's QR handshake participant. */
export class ForwardedHandshake {
  private constructor(
    readonly offerer: ParticipantId,
    readonly answerer: ParticipantId,
    readonly state: ForwardedHandshakeState,
  ) {}

  /** The pair's handshake, its offer sent by the device that DR-02 chooses. */
  static between(a: Participant, b: Participant): ForwardedHandshake {
    const offerer = ForwardedHandshake.chooseOfferer(a, b);
    const answerer = offerer === a.id ? b.id : a.id;
    return new ForwardedHandshake(offerer, answerer, 'offerSent');
  }

  /** The handshake as its answerer sees it once it has answered the offer: the link opens next. */
  static answered(offerer: ParticipantId, answerer: ParticipantId): ForwardedHandshake {
    return new ForwardedHandshake(offerer, answerer, 'linking');
  }

  /**
   * DR-02: the device that publishes a real address offers; if both do, or
   * neither does, the one with the smaller participant identifier.
   */
  static chooseOfferer(a: Participant, b: Participant): ParticipantId {
    if (a.realAddress !== b.realAddress) return a.realAddress ? a.id : b.id;
    return a.id.compare(b.id) < 0 ? a.id : b.id;
  }

  on(event: HandshakeEvent): ForwardedHandshake {
    return new ForwardedHandshake(this.offerer, this.answerer, NEXT[event]);
  }
}
