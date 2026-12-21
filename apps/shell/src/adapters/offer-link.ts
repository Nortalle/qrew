/** Marks an offer in its URL, `<origin>/qrew/#o=` (message protocol, Offer as a URL). */
const OFFER_MARK = '#o=';

/** The start of an offer's URL, for a site served at base: `<origin><base>#o=`. */
export function offerPrefix(base: string): string {
  return new URL(`${base}${OFFER_MARK}`, window.location.origin).href;
}

/**
 * The offer that the phone's camera app opened, as the fragment `o=...`,
 * removed from the address so that a reload does not open it again (design,
 * Offer URL); nothing when the address holds none.
 */
export function takeOffer(): string | undefined {
  const { hash, pathname, search } = window.location;
  if (!hash.startsWith(OFFER_MARK)) return undefined;
  window.history.replaceState(window.history.state, '', `${pathname}${search}`);
  return hash.slice(1);
}
