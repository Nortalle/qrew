/**
 * Which status region of the session screen tells each message (mockups,
 * Status messages; I-14). The screen keeps four regions in the page, empty
 * when unused, so that a message is told by a text change in a region that
 * is already there: the status (`status`), one per kind of message that
 * stays until dismissed (`kept1`, `kept2`: the core shows at most one of
 * each, and has two kinds), and one for the messages told below them
 * (`below`).
 *
 * A message that stays always has its kind's region, so that it never moves.
 * A message that does not stay keeps the region that first told it, so that
 * a dismissal moves no text into another region, where it would be
 * announced again; new, it takes the status region while nothing stays and
 * the device is not disconnected, else the region below.
 */
export type StatusSlot = 'status' | 'kept1' | 'kept2' | 'below';

/** The region of a message that stays: one per kind. */
export type KeptSlot = 'kept1' | 'kept2';

export interface KeptMessage {
  readonly id: number;
  readonly slot: KeptSlot;
}

/** What each region shows: a message's identifier, or nothing. */
export type Slots = Readonly<Record<StatusSlot, number | undefined>>;

/**
 * The regions of the messages shown, given those of the previous render.
 * `disconnected`: the status region tells sc-23-disconnected's status, so no
 * message may use it. `kept`: the messages that stay, at most one per
 * region; `latest`: the newest message that does not stay, if any.
 */
export function placeMessages(
  previous: Slots,
  disconnected: boolean,
  kept: readonly KeptMessage[],
  latest: number | undefined,
): Slots {
  const slots: Record<StatusSlot, number | undefined> = { ...NO_SLOTS };
  for (const { id, slot } of kept) slots[slot] = id;
  if (latest !== undefined) {
    const statusFree = !disconnected && kept.length === 0;
    const told =
      previous.status === latest ? 'status' : previous.below === latest ? 'below' : undefined;
    slots[(told ?? 'status') === 'status' && statusFree ? 'status' : 'below'] = latest;
  }
  return slots;
}

/** Whether two placements show the same message in each region. */
export function sameSlots(one: Slots, other: Slots): boolean {
  return (['status', 'kept1', 'kept2', 'below'] as const).every(
    (slot) => one[slot] === other[slot],
  );
}

/** No message shown. */
export const NO_SLOTS: Slots = {
  status: undefined,
  kept1: undefined,
  kept2: undefined,
  below: undefined,
};
