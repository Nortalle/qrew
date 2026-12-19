---
status: accepted
date: 2026-12-20
---

# Use React Aria Components for user interface components

## Context and problem statement

The shell and the apps need buttons, dialogs, lists, menus, toasts and form
fields that are accessible (goal [G9](../platform/00-framing/README.md#goals),
WCAG 2.2 AA by decision D-11), work on phones first, and look consistent
across apps (G6). The Step 3 mockups will name the components they use, so the
component library must be chosen now. The maintainer first proposed shadcn/ui;
after comparing it with React Aria Components, the maintainer chose React Aria
Components directly on 2026-12-20 (decision D-12 in the
[platform scope](../platform/00-framing/scope.md#decisions-taken-during-framing)).

## Decision drivers

- Accessibility of the primitives (keyboard, focus, ARIA semantics, screen
  readers, touch) and of their default styling (G9, D-11).
- Internationalization in the primitives (G8): translated built-in strings,
  locale-aware formats, right-to-left support for later languages.
- The component code lives in the repository and can be fixed when an audit
  finds a barrier.
- As few layers as possible between the primitives and our styling, each one
  being a place where accessibility can break.
- Tooling that helps contributors and agents use the components correctly.

## Considered options

- React Aria Components, with its styled examples copied into the repository
  (styling approach in ADR-0013)
- shadcn/ui, on its React Aria, Base UI or Radix base
- HeroUI v3 (React Aria and Tailwind CSS v4, installed as a package)
- Copy-paste collections on React Aria: Untitled UI React, Intent UI
- Headless UI, by the makers of Tailwind CSS
- A packaged styled library on its own primitives (for example MUI or Chakra
  UI)

## Decision outcome

Chosen option: "React Aria Components, with its styled examples", chosen
by the maintainer on 2026-12-20, because the primitives and their styled
examples come from one team, which leaves one layer less to audit than
shadcn/ui on the same base. React Aria states that its components are tested
with many screen readers and devices, work without a keyboard for touch screen
reader users, and include strings in more than 30 languages and right-to-left
layout. Its examples are copied into the repository (as files, by ZIP, or with
the shadcn CLI), and an official MCP server, `@react-aria/mcp`, helps agents
use the components.

### Consequences

- Good, because components are source files in `packages/ui-kit`: a barrier
  found by an audit is fixed in place.
- Good, because built-in strings and formats follow the locale, which helps
  the French translation.
- Bad, because the UI layer must give React Aria the active locale
  (`I18nProvider`) and keep it in step with the message catalogs' language
  (Paraglide JS is the candidate i18n library); Vite needs the
  `@react-aria/optimize-locales-plugin` to ship only English and French
  strings. Designed in Step 4.
- Bad, because fewer ready-made compositions and community blocks exist than
  for shadcn/ui; missing ones are written by us.
- Bad, because the copied styles can still fail contrast or focus visibility:
  each component is checked against WCAG 2.2 AA when it is added.
- Neutral: installing the MCP server is a repository setting, proposed at the
  Step 6 walking skeleton with the maintainer's go.

### Confirmation

- The mockups review (Step 3) checks that every component named exists in
  React Aria Components.
- The UI review at Step 6 checks each component against WCAG 2.2 AA
  (contrast, focus visible, target size, labels).
- End-to-end tests run axe-core on every state reached by a scenario (success
  criterion K10).

## Pros and cons of the options

### React Aria Components with its styled examples

- Good, because primitives and styles come from the same team; MCP server and
  shadcn CLI install available.
- Bad, because there are fewer ready-made compositions than in shadcn/ui.

### shadcn/ui

- Good, because it is widely used, with many compositions, a registry and an
  MCP server.
- Bad, because its styling layer sits on top of the primitives and must be
  audited too; its React Aria base exists only since July 2026, and its
  default is Base UI.

### HeroUI v3

- Good, because it is a complete collection (75+ web components) on React Aria
  and Tailwind CSS v4.
- Bad, because it is installed as a package with its own styling layer: the
  code is not in the repository to fix, and updates come from the vendor.

### Untitled UI React, Intent UI

- Good, because they copy React Aria components styled with Tailwind CSS into
  the project.
- Bad, because they add a third party's styling layer, like shadcn/ui;
  Untitled UI React also has a commercially licensed PRO tier.
  Intent UI's license was not checked.

### Headless UI

- Good, because it is made for Tailwind CSS.
- Bad, because it offers 16 React components (v2.1), fewer than React Aria
  Components.

### A packaged styled library

- Good, because it is complete and themed out of the box.
- Bad, because the code is not ours to fix, and its primitives are not the
  ones with React Aria's testing record.

## More information

- React Aria home, accessibility and internationalization claims:
  <https://react-aria.adobe.com> (checked 2026-12-20).
- Getting started, copy, ZIP or shadcn CLI install:
  <https://react-aria.adobe.com/getting-started> (checked 2026-12-20).
- Styling with Tailwind CSS v4 and the `tailwindcss-react-aria-components`
  plugin: <https://react-aria.adobe.com/styling> (checked 2026-12-20).
- MCP server, `claude mcp add react-aria npx @react-aria/mcp@latest`:
  <https://react-aria.adobe.com/ai> (checked 2026-12-20).
- Locales, `I18nProvider`, Vite locale plugin:
  <https://react-aria.adobe.com/frameworks> (checked 2026-12-20).
- shadcn/ui React Aria base: <https://ui.shadcn.com/docs/changelog/2026-07-react-aria>
  (July 2026, checked 2026-12-20).
- Headless UI components: <https://headlessui.com> (checked 2026-12-20).
- Untitled UI React: <https://www.untitledui.com/react>; Intent UI:
  <https://intentui.com> (found by web search on 2026-12-20, pages not read).
- HeroUI v3, March 2026, React Aria and Tailwind CSS v4:
  <https://heroui.com/docs/react/releases> (checked 2026-12-20).
- Related: ADR-0011 (React), ADR-0013 (Tailwind CSS).
