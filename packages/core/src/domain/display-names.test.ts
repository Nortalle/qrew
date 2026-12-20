import { describe, expect, it } from 'vitest';
import { DisplayName } from './display-name.ts';
import { DisplayNames } from './display-names.ts';

describe('I-03: DisplayNames.defaultDisplayName', () => {
  it('names a creator who chose no name "Participant 1"', () => {
    expect(DisplayNames.defaultDisplayName([])).toEqual(DisplayName.of('Participant 1'));
  });
});
