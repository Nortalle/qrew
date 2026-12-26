import { describe, expect, it } from 'vitest';
import { ParticipantId } from '../domain/participant-id.ts';
import { replicaOf } from '../testing/replicas.ts';
import { type ViewInput, viewOf } from './view-projection.ts';

const ben = new ParticipantId(new Uint8Array(16).fill(2));
const none: ViewInput = {
  record: { feedback: true },
  replica: undefined,
  disconnected: false,
  messages: [],
  handshake: undefined,
  refusal: undefined,
  creating: false,
};

describe('viewOf', () => {
  it.each([
    [false, [true, true]],
    [true, [true, false]],
  ] as const)(
    'SC-23: disconnected %s, the local member and the other one are shown connected %j',
    (disconnected, connected) => {
      const shown = viewOf({ ...none, replica: replicaOf(ben, [ben]), disconnected });
      const byLocal = shown.participants.toSorted(
        (one, other) => Number(other.isLocal) - Number(one.isLocal),
      );
      expect(byLocal.map((participant) => participant.connected)).toEqual(connected);
      expect(shown.disconnected).toBe(disconnected);
    },
  );

  it.each([
    ['home', none, 'shell'],
    ['in a session', { ...none, replica: replicaOf(ben, [ben]) }, 'session'],
    ['the creator choosing its name', { ...none, creating: true }, 'displayName'],
    [
      'refused by a merge, before the creator',
      { ...none, creating: true, refusal: { max: 4 } },
      'explained',
    ],
    [
      'a QR handshake, before a refusal',
      {
        ...none,
        refusal: { max: 4 },
        handshake: { screen: 'scanning', side: 'newcomer', rolesSwapped: false },
      },
      'scanning',
    ],
  ] as const)('the screen shown, %s: %s', (_case, input: ViewInput, screen) => {
    expect(viewOf(input).screen).toBe(screen);
  });

  it('SC-28: a refusal by a merge explains fullAfterMerge with the app maximum', () => {
    expect(viewOf({ ...none, refusal: { max: 4 } }).handshake).toEqual({
      side: 'newcomer',
      rolesSwapped: false,
      max: 4,
      failure: 'fullAfterMerge',
    });
  });

  it('keeps the language chosen and the sound and vibration choice', () => {
    const shown = viewOf({ ...none, record: { feedback: false, language: 'fr' } });
    expect([shown.language, shown.feedback]).toEqual(['fr', false]);
  });
});
