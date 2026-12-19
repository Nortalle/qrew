---
status: accepted
date: 2026-12-20
---

# Use Tailwind CSS v4 for styling

## Context and problem statement

The React Aria Components examples chosen in ADR-0012 come in two styles:
plain CSS and Tailwind CSS. The styling approach shapes every component in
`packages/ui-kit` and every app UI, so it is recorded on its own. It must be
chosen before the first component is copied. Styling affects accessibility
through contrast, focus visibility and forced colors (goal
[G9](../platform/00-framing/README.md#goals), decision
[D-11](../platform/00-framing/scope.md#decisions-taken-during-framing)).

## Decision drivers

- Ready-made styled examples from React Aria (ADR-0012).
- Static CSS produced at build time: no runtime cost, works offline
  ([IN-14](../platform/00-framing/scope.md#in-scope)).
- Consistent design tokens (colors, spacing, focus ring) shared by all apps
  (G6), so a contrast fix applies everywhere.
- Styling of React Aria states (focus visible, pressed, disabled) without
  custom code.

## Considered options

- Tailwind CSS v4, with the `tailwindcss-react-aria-components` plugin
- Plain CSS, from React Aria's CSS examples
- CSS Modules
- Zero-runtime CSS-in-JS (for example vanilla-extract or Panda CSS)
- CSS-in-JS at runtime (for example styled-components)

## Decision outcome

Chosen option: "Tailwind CSS v4", because React Aria documents it with its own
plugin for component states, its Tailwind examples can be copied as they are,
and it produces static CSS at build time through `@tailwindcss/vite`. Design
tokens live in one theme file in `packages/ui-kit`.

### Consequences

- Good, because state variants such as focus visible come from the plugin,
  and the theme gives one place to fix contrast.
- Bad, because Tailwind CSS and its Vite plugin become build dependencies, and
  long class lists make markup harder to read.
- Bad, because colors set in classes must still be checked in forced colors
  mode (Windows high contrast), which K10 includes.

### Confirmation

- The Step 6 walking skeleton sets up Tailwind CSS v4 with the plugin; its
  review checks that no component uses runtime styling.

## Pros and cons of the options

### Tailwind CSS v4

- Good, because React Aria provides examples and a plugin for it.
- Bad, because of the extra build dependency and verbose markup.

### Plain CSS

- Good, because no dependency is added; React Aria provides CSS examples too.
- Bad, because shared tokens and state styling are written by hand.

### CSS Modules

- Good, because Vite supports them with no extra dependency.
- Bad, because React Aria's examples would have to be converted.

### Zero-runtime CSS-in-JS

- Good, because styles are typed and extracted to static CSS at build time.
- Bad, because React Aria's examples would have to be converted, and it adds
  a build dependency like Tailwind CSS does.

### CSS-in-JS at runtime

- Good, because styles live next to components.
- Bad, because it adds runtime work and is not what React Aria's examples use.

## More information

- React Aria styling, Tailwind CSS v4 setup and plugin:
  <https://react-aria.adobe.com/styling> (checked 2026-12-20).
- Tailwind CSS with Vite: <https://tailwindcss.com/docs/installation/using-vite>
  (v4.3, checked 2026-12-20).
- Related: ADR-0011 (React), ADR-0012 (React Aria Components).
