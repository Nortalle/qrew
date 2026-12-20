---
status: proposed
date: 2026-12-20
---

# Use dependency-cruiser to check the dependency direction

## Context and problem statement

`CLAUDE.md` sets one direction for dependencies: the domain depends on
nothing; app logic depends on the domain, the protocol and the transport port;
the UI depends on app logic; packages never import from `apps/`. ADR-0021 and
ADR-0011 (design rule DR-13) ask for an automatic check that `packages/core`
never imports React, the browser adapters or an app, and the platform design
places the domain, the protocol, the session logic and the ports in folders of
`packages/core` ([platform design](../platform/04-design/README.md#components)).
ADR-0003 notes that npm hoisting lets a package import a dependency it did not
declare. The linter of ADR-0023 checks import strings only, not resolved
paths.

## Decision drivers

- Rules on resolved file paths, between packages and between the layers
  inside `packages/core`.
- Flags a package imported without being declared (ADR-0003).
- Understands TypeScript 7 (ADR-0022) and the workspace package names.
- Runs in CI; maintained and widely used.

## Considered options

- dependency-cruiser
- ESLint with eslint-plugin-import-x
- Oxlint's `no-restricted-imports`
- TypeScript project references, one per layer
- Review only

## Decision outcome

Chosen option: "dependency-cruiser", because it exists to check dependency
rules on resolved paths, written as forbidden `from`/`to` path patterns. Its
`no-non-package-json` rule flags undeclared packages, and it reads TypeScript
from version 7.1 on. Version 18.9.1 came out on 2026-12-08; it is MIT,
maintained since 2016, with 11.5 million weekly downloads.

### Consequences

- Good, because one rule file states the direction of `CLAUDE.md`, and CI
  fails on any import against it or on an undeclared dependency.
- Bad, because it is a second check tool beside the linter.
- Bad, because its rules are path patterns that follow the folder layout of
  the design; moving a folder means updating them.
- Bad, because with TypeScript 7 it needs the compiler's platform-specific
  optional dependency, so installs keep optional dependencies.

### Confirmation

- From Step 6, the CI job "Lint" runs `depcruise` on `packages/` and `apps/`
  at each push.
- From Step 6, a test runs it on three samples and expects three violations:
  React imported in `packages/core`, the domain importing the session logic,
  and an undeclared package.

## Pros and cons of the options

### dependency-cruiser

- Good, because path rules and undeclared dependencies are its purpose.
- Bad, because it is one more tool to configure.

### ESLint with eslint-plugin-import-x

- Good, because `no-restricted-paths` and `no-extraneous-dependencies` cover
  both needs (4.20.4, peer ESLint 10).
- Bad, because it brings ESLint and its TypeScript parser, which needs the
  TypeScript 6.0 package (ADR-0023).

### Oxlint's `no-restricted-imports`

- Good, because it needs no tool beyond the linter.
- Bad, because it matches import strings, not resolved paths, so relative
  imports between the layers of `packages/core` escape it, and it does not
  flag undeclared packages.

### TypeScript project references

- Good, because the compiler itself would refuse an import from a layer that
  a project does not reference.
- Bad, because every layer becomes a separate project with its own
  configuration, and nothing checks undeclared packages.

### Review only

- Good, because there is nothing to configure.
- Bad, because the rule of ADRs 0011 and 0021 would rest on review alone.

## More information

- dependency-cruiser 18.9.1 (2026-12-08), npm registry; FAQ, TypeScript 7
  ("from TypeScript 7.1 on"):
  <https://github.com/sverweij/dependency-cruiser/blob/main/doc/faq.md>;
  repository: <https://github.com/sverweij/dependency-cruiser>; weekly
  downloads 2026-12-13 to 2026-12-19, npm downloads API; checked 2026-12-20.
- eslint-plugin-import-x `no-restricted-paths`:
  <https://github.com/un-ts/eslint-plugin-import-x/blob/master/docs/rules/no-restricted-paths.md>;
  Oxlint rules: <https://oxc.rs/docs/guide/usage/linter/rules>; checked
  2026-12-20.
