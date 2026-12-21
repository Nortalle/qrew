import { afterEach, describe, expect, it } from 'vitest';
import { offerPrefix, takeOffer } from './offer-link.ts';

describe('offer link', () => {
  const start = `${window.location.pathname}${window.location.search}`;
  afterEach(() => window.history.replaceState(null, '', start));

  it("gives the start of an offer's URL from the site's base", () => {
    expect(offerPrefix('/qrew/')).toBe(`${window.location.origin}/qrew/#o=`);
  });

  it('takes the offer from the address, once, and removes it from the address', () => {
    window.history.replaceState(null, '', `${start}#o=AQEB`);
    expect(takeOffer()).toBe('o=AQEB');
    expect(window.location.hash).toBe('');
    expect(`${window.location.pathname}${window.location.search}`).toBe(start);
    expect(takeOffer()).toBeUndefined();
  });

  it('takes nothing from another fragment', () => {
    window.history.replaceState(null, '', `${start}#top`);
    expect(takeOffer()).toBeUndefined();
    expect(window.location.hash).toBe('#top');
  });
});
