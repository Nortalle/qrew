import { describe, expect, it } from 'vitest';
import { ParticipantId } from '../domain/participant-id.ts';
import { replicaOf } from '../testing/replicas.ts';
import { Connectivity } from './connectivity.ts';

const ana = new ParticipantId(new Uint8Array(16).fill(1));
const ben = new ParticipantId(new Uint8Array(16).fill(2));
const chloe = new ParticipantId(new Uint8Array(16).fill(3));

const hearing = (...heard: readonly ParticipantId[]) =>
  new Connectivity((member) => heard.some((id) => id.equals(member)));

describe('Connectivity', () => {
  it.each([
    ['no replica', undefined, [], false],
    ['a session of one', replicaOf(ana, []), [], false],
    ['no other member heard', replicaOf(ben, [ben, chloe]), [], true],
    ['one other member heard', replicaOf(ben, [ben, chloe]), [chloe], false],
  ] as const)('SC-23: hearsNoMember, %s: %s', (_case, replica, heard, expected) => {
    expect(hearing(...heard).hearsNoMember(replica)).toBe(expected);
  });

  it.each([
    ['not disconnected', false, replicaOf(ben, [ben, chloe]), [ana, chloe], false],
    ['its leader and another member heard', true, replicaOf(ben, [ben, chloe]), [ana], true],
    ['another member heard, not its leader', true, replicaOf(ben, [ben, chloe]), [chloe], false],
    ['itself the leader, no other member heard', true, replicaOf(ana, [ben]), [ana], false],
    ['no replica', true, undefined, [ana], false],
  ] as const)('SC-23: hearsAgain, %s: %s', (_case, cut, replica, heard, expected) => {
    const connectivity = hearing(...heard);
    if (cut) connectivity.cutOff();
    expect(connectivity.hearsAgain(replica)).toBe(expected);
  });

  it('SC-23, SC-24: disconnected, a device that became leader has an epoch of its own, which only reconnect ends', () => {
    const replica = replicaOf(ben, [ben, chloe]);
    const connectivity = hearing(ana);
    connectivity.cutOff();
    connectivity.becameLeader();
    expect(connectivity.hearsAgain(replica)).toBe(false);
    connectivity.reconnect();
    expect(connectivity.disconnected).toBe(false);
    connectivity.cutOff();
    expect(connectivity.hearsAgain(replica)).toBe(true);
  });

  it('SC-23: a device that became leader while connected has no epoch of its own once cut off', () => {
    const connectivity = hearing(ana);
    connectivity.becameLeader();
    connectivity.cutOff();
    expect(connectivity.disconnected).toBe(true);
    expect(connectivity.hearsAgain(replicaOf(ben, [ben, chloe]))).toBe(true);
  });
});
