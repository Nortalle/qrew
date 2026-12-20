import { describe, expect, it } from 'vitest';
import { DisplayName } from './display-name.ts';
import { DisplayNames } from './display-names.ts';

describe('DisplayNames.defaultDisplayName', () => {
  it('names a creator who chose no name "Participant 1" (I-03)', () => {
    expect(DisplayNames.defaultDisplayName([])).toEqual(DisplayName.of('Participant 1'));
  });
});
