import type { HandshakeView, Screen } from '@qrew/core';
import { m } from '../i18n/index.ts';

/** Where a QR handshake stands on this device: the same step on both devices (mockups, Texts after a role swap). */
export interface HandshakeStep {
  readonly label: string;
  readonly step: 1 | 2;
}

/** Whether this device reads the offer, rather than the answer, in the camera view. */
export function readsOffer({ side, rolesSwapped }: HandshakeView): boolean {
  return (side === 'newcomer') !== rolesSwapped;
}

/** The step of a handshake's screen; step 1 shows or reads the offer, step 2 the answer. */
export function stepOf(screen: Screen, handshake: HandshakeView): HandshakeStep {
  const first =
    screen === 'scanning'
      ? readsOffer(handshake)
      : screen !== 'answerShown' && screen !== 'answerSwapOffered' && screen !== 'answerExplained';
  if (handshake.rolesSwapped) {
    return first ? { label: m.step_swapped_1(), step: 1 } : { label: m.step_swapped_2(), step: 2 };
  }
  if (screen === 'scanning') {
    return first
      ? { label: m.step_read_offer(), step: 1 }
      : { label: m.step_read_answer(), step: 2 };
  }
  return first ? { label: m.step_show_code(), step: 1 } : { label: m.step_show_answer(), step: 2 };
}
