---
status: accepted
date: 2026-12-20
---

# Use TypeScript 7 for all code

## Context and problem statement

Every package, app and test of Qrew is written in one language. The protocol
messages, the domain's invariants and the ports are contracts between
components ([platform design](../platform/04-design/README.md#components)),
and the Step 5 test strategy checks types as its first, static level
(`test-strategy` skill). `CLAUDE.md` proposes TypeScript; ADRs 0011, 0017 and
0018 assume it, and ADR-0017 relies on `tsc` failing on a missing message, but
no ADR records the language. The compiler now has two lines: TypeScript 7, the
native port, stable since 2026-07-08, and TypeScript 6.0, the last release of
the JavaScript code base.

## Decision drivers

- Types checked in CI, strictly, for the domain, the protocol, the adapters,
  the apps and the tests.
- Works with Vite 8 and Vitest (ADRs 0018, 0025), React (ADR-0011), Paraglide
  JS (ADR-0017), the linter (ADR-0023) and the dependency check (ADR-0024).
- A maintained compiler line.

## Considered options

- TypeScript 7
- TypeScript 6.0
- JavaScript with JSDoc types, checked by TypeScript
- JavaScript without type checking

## Decision outcome

Chosen option: "TypeScript 7", because it is the line Microsoft develops: 7.1
came out on 2026-12-17, while 6.0 patches are "only issued when absolutely
necessary" and there will be no 6.1. Both lines check strictly by default. The
tools of ADRs 0023 and 0024 read TypeScript 7 directly. Vite only transpiles
`.ts` files and does no type checking, and Vitest uses Vite's transforms, so
the compiler version does not change the build.

### Consequences

- Good, because one compiler package checks every workspace quickly, and the
  line stays current.
- Bad, because TypeScript 7's programmatic API is new (7.1). A tool that still
  needs the 6.0 API, typescript-eslint for one, would need the 6.0 package
  beside it; ADR-0023 avoids that case.
- Neutral: TypeScript 7 rewrote the checking of JavaScript files and dropped
  some JSDoc patterns (`@enum`, `@constructor`). The shell and each app
  therefore compile their Paraglide catalogs with `emitTsDeclarations: true`,
  as Paraglide documents for React and Vite, so that `tsc` reads declaration
  files rather than JSDoc. The walking skeleton checks ADR-0017's missing
  message case.

### Confirmation

- From Step 6, a CI job "Type check" runs `tsc --noEmit` on every workspace at
  each push, with `strict` on in the shared configuration.
- From Step 6, the lockfile pins TypeScript and Dependabot proposes its
  updates (ADR-0008).

## Pros and cons of the options

### TypeScript 7

- Good, because it is the maintained line, and fast.
- Bad, because tools that need the 6.0 API cannot use it yet.

### TypeScript 6.0

- Good, because every tool supports it.
- Bad, because it is the last release of its line, gets only necessary
  patches, and the project would migrate to 7 later anyway.

### JavaScript with JSDoc types

- Good, because the source runs without a type-stripping step.
- Bad, because the annotations are longer than TypeScript's, and TypeScript 7
  reduced its JSDoc support.

### JavaScript without type checking

- Good, because there is nothing to configure.
- Bad, because a wrong message shape or a broken port contract would show only
  at run time, on devices.

## More information

- Announcing TypeScript 7.0, 2026-07-08, and 7.1, 2026-12-17:
  <https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/>,
  <https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/>.
- Progress on TypeScript 7, 2025-12-02 (6.0 is the last JavaScript release,
  patch policy, `--strict` on by default, JSDoc changes):
  <https://devblogs.microsoft.com/typescript/progress-on-typescript-7-december-2025/>.
- typescript 7.1.2 (2026-12-17), npm registry, checked 2026-12-20.
- Vite features, TypeScript ("does NOT perform type checking"):
  <https://vite.dev/guide/features>, checked 2026-12-20.
- Paraglide JS README, `emitTsDeclarations`:
  <https://github.com/generaltranslation/paraglide-js>, checked 2026-12-20.
