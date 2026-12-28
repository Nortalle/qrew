import { describe, expect, it } from 'vitest';
import {
  NO_SLOTS,
  placeMessages,
  sameSlots,
  type KeptMessage,
  type Slots,
} from './status-slots.ts';

const discarded = (id: number): KeptMessage => ({ id, slot: 'kept1' });
const lost = (id: number): KeptMessage => ({ id, slot: 'kept2' });
const slots = (partial: Partial<Slots>): Slots => ({ ...NO_SLOTS, ...partial });

describe('placeMessages', () => {
  it('I-14: a message alone takes the status region; while disconnected, the region below', () => {
    expect(placeMessages(NO_SLOTS, false, [], 1)).toEqual(slots({ status: 1 }));
    expect(placeMessages(NO_SLOTS, true, [], 1)).toEqual(slots({ below: 1 }));
  });

  it('SC-28, DR-03: a message that stays takes the region of its kind, connected or not, and a message told after it goes below', () => {
    expect(placeMessages(NO_SLOTS, false, [lost(1)], undefined)).toEqual(slots({ kept2: 1 }));
    expect(placeMessages(NO_SLOTS, false, [lost(1), discarded(2)], 3)).toEqual(
      slots({ kept1: 2, kept2: 1, below: 3 }),
    );
    expect(placeMessages(NO_SLOTS, true, [discarded(1), lost(2)], 3)).toEqual(
      slots({ kept1: 1, kept2: 2, below: 3 }),
    );
  });

  it('SC-23, SC-28: a message that stays keeps its region when the device is disconnected or linked again', () => {
    const connected = placeMessages(NO_SLOTS, false, [discarded(1)], undefined);
    const cutOff = placeMessages(connected, true, [discarded(1)], undefined);
    expect(cutOff).toEqual(connected);
    expect(placeMessages(cutOff, false, [discarded(1)], undefined)).toEqual(connected);
  });

  it('I-14, SC-28: a dismissal moves no message into another region: the message below stays below', () => {
    const before = slots({ kept1: 1, kept2: 2, below: 3 });
    const one = placeMessages(before, false, [lost(2)], 3);
    expect(one).toEqual(slots({ kept2: 2, below: 3 }));
    expect(placeMessages(one, false, [], 3)).toEqual(slots({ below: 3 }));
  });

  it('I-14, SC-28, DR-03: a kind told again takes its region with the new message, whatever else stays', () => {
    const before = slots({ kept1: 1, kept2: 2 });
    expect(placeMessages(before, false, [lost(2), discarded(3)], undefined)).toEqual(
      slots({ kept1: 3, kept2: 2 }),
    );
    expect(placeMessages(before, true, [discarded(1), lost(4)], undefined)).toEqual(
      slots({ kept1: 1, kept2: 4 }),
    );
  });

  it('I-14: a new message takes the status region once nothing stays, and the region below while something does', () => {
    expect(placeMessages(slots({ kept1: 1, below: 3 }), false, [discarded(1)], 4)).toEqual(
      slots({ kept1: 1, below: 4 }),
    );
    expect(placeMessages(slots({ below: 3 }), false, [], 4)).toEqual(slots({ status: 4 }));
  });

  it('SC-23: once disconnected, a message in the status region goes below; once linked again, a new message takes the status region', () => {
    expect(placeMessages(slots({ status: 1 }), true, [], 1)).toEqual(slots({ below: 1 }));
    expect(placeMessages(slots({ below: 2 }), false, [], 3)).toEqual(slots({ status: 3 }));
  });

  it('placing again what it placed changes nothing, so the screen settles after one render', () => {
    const cases: [boolean, KeptMessage[], number | undefined][] = [
      [false, [], 1],
      [true, [discarded(1), lost(2)], 3],
      [false, [lost(1)], 2],
      [true, [], undefined],
    ];
    for (const [disconnected, kept, latest] of cases) {
      const once = placeMessages(NO_SLOTS, disconnected, kept, latest);
      expect(sameSlots(placeMessages(once, disconnected, kept, latest), once)).toBe(true);
    }
    expect(sameSlots(slots({ below: 1 }), slots({ status: 1 }))).toBe(false);
  });
});
