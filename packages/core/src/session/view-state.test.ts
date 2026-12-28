import { describe, expect, it } from 'vitest';
import { type MessageCode, type StatusMessage, withMessage } from './view-state.ts';

const message = (id: number, code: MessageCode, dismissible = false): StatusMessage => ({
  id,
  code,
  values: {},
  dismissible,
});
const codesOf = (messages: readonly StatusMessage[]) =>
  messages.map(({ id, code }) => `${code} ${id}`);

describe('withMessage', () => {
  it('SC-28, DR-03: a message replaces the last one but keeps those that stay; one that stays replaces only an earlier one of its code, so `actionsDiscarded` and `actionsLost` stay together', () => {
    let shown = withMessage([], message(1, 'participantJoined'));
    shown = withMessage(shown, message(2, 'actionsDiscarded', true));
    expect(codesOf(shown)).toEqual(['actionsDiscarded 2']);
    shown = withMessage(shown, message(3, 'actionsLost', true));
    shown = withMessage(shown, message(4, 'participantJoined'));
    expect(codesOf(shown)).toEqual(['actionsDiscarded 2', 'actionsLost 3', 'participantJoined 4']);
    shown = withMessage(shown, message(5, 'actionsDiscarded', true));
    expect(codesOf(shown)).toEqual(['actionsLost 3', 'actionsDiscarded 5']);
    // A message that does not stay never replaces one that does, even of its code.
    expect(codesOf(withMessage(shown, message(6, 'actionsLost')))).toEqual([
      'actionsLost 3',
      'actionsDiscarded 5',
      'actionsLost 6',
    ]);
  });
});
