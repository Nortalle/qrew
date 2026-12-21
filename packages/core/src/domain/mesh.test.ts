import { describe, expect, it } from 'vitest';
import { Mesh } from './mesh.ts';
import { ParticipantId } from './participant-id.ts';

const id = (byte: number) => new ParticipantId(new Uint8Array(16).fill(byte));
const ana = id(1);
const ben = id(2);
const chloe = id(3);
const dan = id(4);
const eve = id(5);
const bytes = (route: readonly ParticipantId[] | undefined) =>
  route?.map((relay) => relay.bytes[0]);

/** Ana, Ben and Chloe linked to each other, and Dan to Chloe only, as their LinkState tell it. */
const meshOfFour = Mesh.EMPTY.withLinks(ana, [ben, chloe])
  .withLinks(ben, [ana, chloe])
  .withLinks(chloe, [ana, ben, dan])
  .withLinks(dan, [chloe]);
const seniority = [ana, ben, chloe, dan];

describe('Mesh.routeTo', () => {
  it('routes to a participant with a direct link through no relay', () => {
    expect(bytes(meshOfFour.routeTo(ben, chloe, seniority))).toEqual([]);
  });

  it('routes through the participant whose LinkState names both ends', () => {
    expect(bytes(meshOfFour.routeTo(ben, dan, seniority))).toEqual([3]);
    expect(bytes(meshOfFour.routeTo(dan, ana, seniority))).toEqual([3]);
  });

  it('takes the shortest path, through two relays if needed', () => {
    const line = Mesh.EMPTY.withLinks(ana, [ben]).withLinks(ben, [chloe]).withLinks(chloe, [dan]);
    expect(bytes(line.routeTo(ana, dan, seniority))).toEqual([2, 3]);
  });

  it('between paths of equal length, goes through the relay with the highest seniority', () => {
    const both = meshOfFour.withLinks(ana, [ben, chloe, dan]);
    expect(bytes(both.routeTo(ben, dan, seniority))).toEqual([1]);
    expect(bytes(both.routeTo(ben, dan, [chloe, ana, ben, dan]))).toEqual([3]);
  });

  it('ranks the participants that are not members yet after the members, by identifier', () => {
    const newcomers = Mesh.EMPTY.withLinks(ana, [eve, dan])
      .withLinks(dan, [ben])
      .withLinks(eve, [ben]);
    expect(bytes(newcomers.routeTo(ana, ben, [ana, ben]))).toEqual([4]);
  });

  it('gives no route to a participant that no known link reaches', () => {
    expect(meshOfFour.routeTo(ana, eve, seniority)).toBeUndefined();
    expect(Mesh.EMPTY.routeTo(ana, ben, seniority)).toBeUndefined();
  });

  it('replaces the links that a participant told before with the ones it tells now', () => {
    const moved = meshOfFour.withLinks(chloe, [ana, ben]);
    expect(moved.routeTo(ben, dan, seniority)).toBeUndefined();
    expect(moved.lists).toHaveLength(4);
  });
});
