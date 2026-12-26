import { describe, expect, it } from 'vitest';
import { EntryEpoch } from './entry-epoch.ts';
import { Epoch } from './epoch.ts';
import { LogPoint } from './log-point.ts';
import { ParticipantId } from './participant-id.ts';

const ana = new ParticipantId(new Uint8Array(16).fill(1));
const ben = new ParticipantId(new Uint8Array(16).fill(2));
const epoch = (number: number, leader = ana) =>
  new EntryEpoch(Epoch.of(number) ?? Epoch.FIRST, leader);

describe('LogPoint', () => {
  it('SC-19: ends a longer log with a later epoch number, then with a higher number (Catching up)', () => {
    const point = new LogPoint(5, epoch(2));
    expect(new LogPoint(1, epoch(3)).isAfter(point)).toBe(true);
    expect(new LogPoint(6, epoch(2)).isAfter(point)).toBe(true);
    expect(new LogPoint(9, epoch(1)).isAfter(point)).toBe(false);
    expect(new LogPoint(4, epoch(2)).isAfter(point)).toBe(false);
    expect(new LogPoint(5, epoch(2)).isAfter(point)).toBe(false);
  });

  it('SC-28: is the same point only with the same number and entry epoch, its leader included', () => {
    const point = new LogPoint(5, epoch(2));
    expect(point.equals(new LogPoint(5, epoch(2)))).toBe(true);
    expect(point.equals(new LogPoint(5, epoch(2, ben)))).toBe(false);
    expect(point.equals(new LogPoint(5, epoch(3)))).toBe(false);
    expect(point.equals(new LogPoint(4, epoch(2)))).toBe(false);
  });

  it('SC-28: starts a new log at sequence number 0, with epoch 1 and the creator', () => {
    const start = LogPoint.start(ben);
    expect(start.n).toBe(0);
    expect(start.entryEpoch.equals(new EntryEpoch(Epoch.FIRST, ben))).toBe(true);
  });
});
