import { describe, expect, it } from 'vitest';
import { Epoch } from './epoch.ts';
import { LogPoint } from './log-point.ts';

const epoch = (number: number) => Epoch.of(number) ?? Epoch.FIRST;

describe('LogPoint', () => {
  it('SC-19: ends a longer log with a later entry epoch, then with a higher number (Catching up)', () => {
    const point = new LogPoint(5, epoch(2));
    expect(new LogPoint(1, epoch(3)).isAfter(point)).toBe(true);
    expect(new LogPoint(6, epoch(2)).isAfter(point)).toBe(true);
    expect(new LogPoint(9, Epoch.FIRST).isAfter(point)).toBe(false);
    expect(new LogPoint(4, epoch(2)).isAfter(point)).toBe(false);
    expect(new LogPoint(5, epoch(2)).isAfter(point)).toBe(false);
  });
});
