---
status: accepted
date: 2026-12-20
---

# Use Vite to build the application

## Context and problem statement

Qrew is a static web application ([C1](../platform/00-framing/README.md#constraints)) built from
TypeScript and React (ADR-0011) in npm workspaces (ADR-0003). It needs a
development server over HTTPS for the camera ([C4](../platform/00-framing/README.md#constraints)),
a production build of static files, and plugins for translations (ADR-0017)
and the offline cache (ADR-0019). `CLAUDE.md` proposes Vite; the spike used
Vite 8.4.4.

## Decision drivers

- Builds static files for any static host (C1).
- React, TypeScript and workspace packages without extra setup.
- Plugins for Paraglide JS and the offline cache.
- Vitest (proposed in `CLAUDE.md`) shares its configuration.
- Maintained, widely used.

## Considered options

- Vite
- Rsbuild
- Parcel
- webpack
- No bundler (native ES modules and import maps)

## Decision outcome

Chosen option: "Vite", because the spike ran on it, vite-plugin-pwa (ADR-0019)
targets it only, and Vitest reuses its configuration. Vite 8.4.4 was released
on 2026-12-15.

### Consequences

- Good, because one tool serves development, build and unit tests.
- Bad, because a local HTTPS development server makes each phone trust a
  private certificate, which Firefox hides behind a setting; the spike gave
  up on it for a deployed preview. Phones test against a preview deployment;
  the laptop uses `localhost`, a secure context.
- Bad, because the build depends on plugin compatibility at each major Vite
  version; Dependabot proposes updates and CI checks them (ADR-0008).

### Confirmation

- CI builds the shell with Vite at every push; the walking skeleton is
  deployed from that build (Step 6).

## Pros and cons of the options

### Vite

- Good, because it is the default for React applications, with the plugins we
  need and Vitest.
- Bad, because its plugin ecosystem moves with each major version.

### Rsbuild

- Good, because it is fast and webpack-compatible (2.3.10, December 2026).
- Bad, because vite-plugin-pwa has no Rsbuild version, and Vitest would need
  its own configuration (Paraglide JS ships an Rspack plugin, so it is no
  obstacle).

### Parcel

- Good, because it needs almost no configuration.
- Bad, because its last release, 2.16.4, dates from 2026-02-02, and neither
  vite-plugin-pwa nor Vitest works with it.

### webpack

- Good, because it is mature, with plugins for everything (5.114.1,
  2026-12-18).
- Bad, because its configuration is longer, and Vitest would need its own
  configuration.

### No bundler

- Good, because there is nothing to configure.
- Bad, because TypeScript, JSX, Tailwind CSS and Paraglide JS all need a build
  step.

## More information

- Vite 8.0.0 (2026-03-12) and 8.4.4 (2026-12-15), @rsbuild/core 2.3.10,
  parcel 2.16.4, webpack 5.114.1, npm registry, checked 2026-12-20; Paraglide
  JS 3.5.1 (Vite, Rspack and webpack plugins); spike report, section on HTTPS
  on phones.
