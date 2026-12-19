---
status: accepted
date: 2026-12-20
---

# Use React for the user interface

## Context and problem statement

The shell and the apps need a user interface. Accessibility comes first (goal
[G9](../platform/00-framing/README.md#goals), decision D-11 in the
[platform scope](../platform/00-framing/scope.md#decisions-taken-during-framing)),
and the maintainer chose React Aria Components for the UI components (D-12,
ADR-0012). The UI library must be chosen before the Step 3 mockups name
components and before Step 4 designs the UI layer. Dependencies point one way:
the UI depends on app logic, never the reverse
([project-conventions, section 7](../../.claude/skills/project-conventions/SKILL.md)),
so this choice stays out of the domain, protocol and transport.

## Decision drivers

- Mature accessible primitives available (G9, D-11), React Aria Components
  first (D-12).
- Works offline once loaded (G5, IN-14) and on phones.
- Familiar to contributors who add apps (G6).
- Works with Vite and TypeScript, the proposed build stack (`CLAUDE.md`).

## Considered options

- React
- Vue, Svelte, Angular or Solid, with their own accessible primitive libraries
- Preact, with its React compatibility layer
- No framework: web components or plain DOM code

## Decision outcome

Chosen option: "React", because React Aria Components, the component library
chosen for accessibility (ADR-0012), is a React library, and React works with
Vite and TypeScript.

### Consequences

- Good, because React Aria Components and its documentation, examples and MCP
  server apply as they are.
- Bad, because React and React DOM are downloaded on top of the app code; the
  size was not measured here and is checked against the offline cache at the
  Step 6 walking skeleton.
- Bad, because apps written for Qrew must use React for their UI; the app
  contract itself stays framework-free, since UI depends on app logic only.

### Confirmation

- Step 4 design shows React only in the UI layer; a lint rule added at Step 6
  forbids importing React from domain, protocol and transport packages.

## Pros and cons of the options

### React

- Good, because React Aria Components requires it.
- Bad, because it adds a runtime download, measured at Step 6.

### Vue, Svelte, Angular or Solid

- Good, because each has accessible primitive libraries and community ports
  of shadcn/ui (shadcn-vue, shadcn-svelte, spartan/ui, solid-ui).
- Bad, because React Aria Components is not available for them, and their
  primitive libraries are not the one chosen in ADR-0012.

### Preact

- Good, because it is designed as a smaller alternative to React (size not
  measured here).
- Bad, because React Aria does not document Preact support (**unconfirmed**
  that it works); the compatibility layer is a risk for accessibility-critical
  code.

### No framework

- Good, because nothing extra is downloaded.
- Bad, because accessible widgets would have to be written and tested from
  scratch, against D-11 and D-12.

## More information

- React Aria, getting started and frameworks (Vite SPA setup):
  <https://react-aria.adobe.com/getting-started>,
  <https://react-aria.adobe.com/frameworks> (checked 2026-12-20).
- Community ports: <https://www.shadcn-vue.com>,
  <https://www.shadcn-svelte.com>, <https://www.spartan.ng>,
  <https://www.solid-ui.com> (not checked; listed only as alternatives).
- Related: ADR-0012 (React Aria Components), ADR-0013 (Tailwind CSS).
