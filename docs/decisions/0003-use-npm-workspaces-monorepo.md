---
status: accepted
date: 2026-12-19
---

# Use npm workspaces for the monorepo

## Context and problem statement

Qrew is split into packages (`core`, `sdk`, `ui-kit`) and apps (`shell`,
`tictactoe`, later others), with dependencies that point one way
([project-conventions, section 7](../../.claude/skills/project-conventions/SKILL.md)).
Adding an app must be easy (goal
[G6](../platform/00-framing/README.md#goals)). The packages and apps must be
developed, tested and built together from one repository.

## Decision drivers

- One repository, one lockfile, local packages linked to each other.
- Few tools to install.
- Enough for a handful of packages.

## Considered options

- npm workspaces
- pnpm workspaces
- Yarn workspaces
- Bun workspaces
- A monorepo tool (Nx, Turborepo) on top of a package manager

## Decision outcome

Chosen option: "npm workspaces", because npm ships with Node
([ADR-0002](0002-use-node-26-lts-pinned.md)), so there is no extra tool to
install or pin, and its workspaces link local packages and run scripts across
them, which covers a handful of packages. pnpm, Yarn and Bun each add a tool
to install and pin, for benefits (strictness, speed) that npm's linked install
strategy or the project's size make unnecessary.

### Consequences

- Good, because the toolchain stays minimal.
- Bad, because npm hoists dependencies to the root `node_modules` by default,
  so a package can import a dependency it did not declare; pnpm prevents this.
  npm's `install-strategy=linked` gives the same isolation and will be
  evaluated when code arrives (Step 6), together with an import lint rule.
- Bad, because there is no task caching; acceptable at this size.

### Confirmation

`package.json` declares `"workspaces": ["packages/*", "apps/*"]`; CI runs
`npm ci` with the committed `package-lock.json`.

## Pros and cons of the options

### npm workspaces

- Good, because it is built into Node.
- Bad, because hoisting allows undeclared imports.

### pnpm workspaces

- Good, because only direct dependencies are reachable from a package.
- Bad, because it is one more tool to install and pin everywhere.

### Yarn workspaces

- Good, because it is mature and supports a strict Plug'n'Play mode.
- Bad, because it is one more tool to install and pin.

### Bun workspaces

- Good, because installs are very fast.
- Bad, because Bun is a separate runtime and toolchain to install.

### Nx or Turborepo

- Good, because they offer task graphs and caching.
- Bad, because they are oversized for a few packages.

## More information

- [npm docs, workspaces](https://docs.npmjs.com/cli/v11/using-npm/workspaces/)
  (npm 11, checked 2026-12-19).
- npm 11.20 configuration reference, `install-strategy`: values `hoisted`
  (default), `nested`, `shallow`, `linked`; `linked` only exposes declared
  dependencies (checked in the devcontainer image, 2026-12-19).
- Latest versions on npm (checked 2026-12-19): Yarn 4.19.0
  (`@yarnpkg/cli-dist`, 2026-11-21), Bun 1.5.0 (2026-12-18).
- [pnpm, motivation](https://pnpm.io/motivation) (checked 2026-12-19): pnpm
  links only direct dependencies into a package's `node_modules`, while npm
  hoists everything.
