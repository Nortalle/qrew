import { describe, expect, it } from 'vitest';
import { browserLanguage } from './language.ts';

describe('browserLanguage', () => {
  it("SC-32: gives the browser's language when Qrew has it", () => {
    expect(browserLanguage(['fr-FR'])).toBe('fr');
    expect(browserLanguage(['fr-CA'])).toBe('fr');
    expect(browserLanguage(['FR'])).toBe('fr');
    expect(browserLanguage(['en-GB'])).toBe('en');
  });

  it('SC-32: gives English to a browser in another language (I-04)', () => {
    expect(browserLanguage(['de-DE'])).toBe('en');
    expect(browserLanguage([])).toBe('en');
  });

  it("SC-32: takes the first of the browser's preferred languages that Qrew has", () => {
    expect(browserLanguage(['de-DE', 'fr-FR', 'en-US'])).toBe('fr');
  });
});
