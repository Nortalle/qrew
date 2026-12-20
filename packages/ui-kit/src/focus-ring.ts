/**
 * The mockups' focus indicator: 3 px in #0050B3, 2 px away from the control.
 * In Tailwind CSS v4, outline-hidden sets the outline style to none, which
 * outline-3 keeps, so the focused state sets the style to solid itself.
 */
export const focusRing =
  'outline-hidden focus-visible:outline-solid focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus forced-colors:focus-visible:outline-[Highlight]';
