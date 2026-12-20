import { DisplayName } from './display-name.ts';
import type { Participant } from './participant.ts';

export const DisplayNames = {
  /** "Participant" and a number that no member's name has (SC-05, I-03). */
  defaultDisplayName(members: readonly Participant[]): DisplayName {
    const taken = new Set(members.map((member) => member.displayName.text));
    let number = 1;
    while (taken.has(`Participant ${number}`)) number += 1;
    return DisplayName.of(`Participant ${number}`) as DisplayName; // "Participant n" is short and never empty
  },
};
