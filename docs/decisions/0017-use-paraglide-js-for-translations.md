---
status: accepted
date: 2026-12-20
---

# Use Paraglide JS for translations

## Context and problem statement

Qrew and its apps are usable in English and French
([G8](../platform/00-framing/README.md#goals), [C6](../platform/00-framing/README.md#constraints)): one message catalog
for the platform and one per app; a missing translation fails CI (K9). An app
adds its catalogs without changing the shell (K7). The language changes during
a session (SC-33), and a reload would close the device's data channels and
force a reconnection (G3, K5). React Aria's locale follows the catalogs
(ADR-0012, DR-14). `CLAUDE.md` names Paraglide JS as the main candidate.

## Decision drivers

- Type-safe messages: a missing key fails the build.
- Small: only the messages used ship.
- Changing the language must not reload the page (SC-33, G3).
- Per-app catalogs (C6, K7).
- Works with Vite and React; maintained.

## Considered options

- Paraglide JS
- i18next with react-i18next
- FormatJS (react-intl)
- Lingui
- React Aria's string formatter (`@internationalized/string`)

## Decision outcome

Chosen option: "Paraglide JS", because it compiles messages into typed
functions that the bundler removes when unused, needs no provider in React, and
has a Vite plugin in its main package (3.5.1, 2026-12-09).

### Consequences

- Good, because a missing or misspelled message key is a type error.
- Good, because each app's catalogs compile to its own message functions.
- Bad, because `setLocale()` reloads the document by default. Qrew must use
  `setLocale(locale, { reload: false })`, which the documentation calls a
  narrow escape hatch, and re-render the screens itself: the Localization
  component holds the language in React state and sets React Aria's
  `I18nProvider` at the same time (DR-14).
- Bad, because it moved from inlang to General Translation, and its major
  version changed twice in 21 months (2.0.0 on 2025-03-17, 3.0.0 on
  2026-11-03); upgrades may cost work.
- Bad, because each compiled Paraglide project has its own runtime and its own
  locale state. Every app's catalogs are compiled as a project of their own,
  and the app's runtime reads the shell's language through
  `overwriteGetLocale`, set by the app contract's host when the app is
  registered. Adding an app adds its project to its own folder and its entry
  to the app registry, nothing in the shell's configuration (K7); the design
  classes detail it.
- Neutral: K9's check that every English key has a French one is a small
  script in CI that compares the catalogs, so that it does not depend on the
  library's own fallback.

### Confirmation

- `tsc` in CI fails on a missing message function.
- The catalog comparison script fails CI on a missing French message (K9).
- An end-to-end test changes the language during a session and checks that
  the links stay open (SC-33).

## Pros and cons of the options

### Paraglide JS

- Good, because it is compiled, typed and tree-shaken; no provider.
- Bad, because of the reload default and its frequent major versions.

### i18next with react-i18next

- Good, because it is the most widely used, with plugins for everything
  (27.2.15 and 18.0.4, December 2026).
- Bad, because keys are strings checked only by extra typing setup, and its
  runtime ships every loaded message.

### FormatJS

- Good, because it follows the ICU message format and standard `Intl`.
- Bad, because messages are looked up by string keys at run time, which needs
  an extraction and typing step to catch a missing key.

### Lingui

- Good, because it compiles catalogs and offers macros.
- Bad, because its typed workflow relies on extraction from the source
  (`@lingui/vite-plugin` 6.13.0 compiles the catalogs; macros are optional),
  one step more than Paraglide's compiled functions.

### React Aria's string formatter

- Good, because it is already installed with React Aria Components
  (ADR-0012) and formats plurals with `Intl`.
- Bad, because it is built for a component library's own strings: no
  compiler, no typed message functions, no tooling for catalogs.

## More information

- Paraglide JS 3.5.1 README (Vite plugin, React usage, `setLocale` reload and
  `reload: false`), npm publish dates of 2.0.0 and 3.0.0; i18next,
  react-i18next, react-intl 13.0.0, @lingui/core 6.13.0 and
  @internationalized/string 3.2.10 versions; `overwriteGetLocale` in
  Paraglide's runtime; npm
  registry, checked 2026-12-20.
