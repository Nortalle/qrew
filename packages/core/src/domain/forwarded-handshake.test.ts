import { describe, expect, it } from 'vitest';
import { DisplayName } from './display-name.ts';
import { ForwardedHandshake } from './forwarded-handshake.ts';
import { Participant } from './participant.ts';
import { ParticipantId } from './participant-id.ts';

function fail(what: string): never {
  throw new Error(`expected ${what}`);
}

/** A member with this identifier's bytes, that publishes a real address or only `.local` names. */
const member = (byte: number, realAddress: boolean) =>
  new Participant(
    new ParticipantId(new Uint8Array(16).fill(byte)),
    DisplayName.of(`Member ${byte}`) ?? fail('a valid name'),
    'connected',
    0,
    realAddress,
  );
const offererOf = (a: Participant, b: Participant) =>
  ForwardedHandshake.chooseOfferer(a, b).bytes[0];

describe('ForwardedHandshake.chooseOfferer', () => {
  it('DR-02: the device that publishes a real address offers', () => {
    expect(offererOf(member(1, false), member(2, true))).toBe(2);
    expect(offererOf(member(2, true), member(1, false))).toBe(2);
  });

  it('DR-02: if both publish one, the smaller participant identifier offers', () => {
    expect(offererOf(member(1, true), member(2, true))).toBe(1);
    expect(offererOf(member(2, true), member(1, true))).toBe(1);
  });

  it('DR-02: if neither publishes one, the smaller participant identifier offers', () => {
    expect(offererOf(member(1, false), member(2, false))).toBe(1);
    expect(offererOf(member(2, false), member(1, false))).toBe(1);
  });
});

describe('ForwardedHandshake', () => {
  it('starts with its offer sent, links once the answer is read and the link opens', () => {
    const handshake = ForwardedHandshake.between(member(2, false), member(1, false));
    expect([handshake.offerer.bytes[0], handshake.answerer.bytes[0]]).toEqual([1, 2]);
    expect(handshake.state).toBe('offerSent');
    const linking = handshake.on('answerRead');
    expect(linking.state).toBe('linking');
    expect(linking.on('linkOpen').state).toBe('linked');
  });

  it('SC-09: ends relayed when its link fails, with its offer sent or while linking', () => {
    const handshake = ForwardedHandshake.between(member(1, false), member(2, false));
    expect(handshake.on('linkFailed').state).toBe('relayed');
    expect(handshake.on('answerRead').on('linkFailed').state).toBe('relayed');
  });

  it('SC-13: ends refused when the offerer reads a refusal, or the answerer an incompatible offer', () => {
    const handshake = ForwardedHandshake.between(member(1, false), member(2, false));
    expect(handshake.on('refusalRead').state).toBe('refused');
    const answered = ForwardedHandshake.answered(handshake.offerer, handshake.answerer);
    expect(answered.on('versionsIncompatible').state).toBe('refused');
  });

  it('waits for its link once the answerer has answered the offer', () => {
    const [offerer, answerer] = [member(1, true).id, member(2, false).id];
    const handshake = ForwardedHandshake.answered(offerer, answerer);
    expect([handshake.offerer, handshake.answerer, handshake.state]).toEqual([
      offerer,
      answerer,
      'linking',
    ]);
  });
});
