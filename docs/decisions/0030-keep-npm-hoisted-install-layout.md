---
status: accepted
date: 2026-12-20
---

# Keep npm's hoisted install layout

## Context and problem statement

[ADR-0003](0003-use-npm-workspaces-monorepo.md) chose npm workspaces and left
one consequence open: npm hoists dependencies to the root `node_modules`, so a
workspace can import a package that it does not declare. It planned to
evaluate npm's `install-strategy=linked`, which exposes to a workspace the
packages that it declares and those that the root declares, "when code
arrives (Step 6), together with an import lint rule". The walking skeleton is
that moment: its slice plan asks for the setting to be kept in `.npmrc` or
refused in a new ADR
([slices.md](../platform/05-testing/slices.md#1-walking-skeleton)). No product
goal depends on it. With linked installs (npm 11.20.0, Node 26, the
devcontainer image), on the skeleton's code:

- `npm ci` succeeds and the shell builds.
- playwright-bdd 10.0.0 ([ADR-0027](0027-use-playwright-bdd-to-run-the-gherkin-features.md))
  does not start: it looks for the `playwright` package from its own place in
  npm's store, where a linked install puts only its declared dependencies.
  `bddgen` stops with `Package "playwright" is not installed.`, and so does
  `playwright test`, whose configuration loads playwright-bdd. No end-to-end
  test can run.
- An incremental install into one workspace,
  `npm install -w @qrew/core -D vitest@5.1.2`, moves `vitest` to a new folder
  of the store and leaves the root's link to the old one broken: `vitest` is
  then "not found" at the root until the next full `npm install` at the root.

The import lint rule exists now: dependency-cruiser
([ADR-0024](0024-use-dependency-cruiser-to-check-the-dependency-direction.md))
has a rule, named `no-non-package-json` in `.dependency-cruiser.cjs`, that
fails on an import of a package that the importing file's nearest
`package.json` does not declare.

## Decision drivers

- A workspace never relies on a package that it does not declare (ADR-0003).
- The chosen test tools run as they are, without patches or workarounds that
  each upgrade could break.
- Installs are reliable, incremental ones included.
- Few tools and few settings (ADR-0003).

## Considered options

- Keep npm's hoisted layout, and catch undeclared imports with
  dependency-cruiser
- Use npm's `install-strategy=linked`
- Use npm's `install-strategy=linked`, with `playwright` and `playwright-core`
  declared at the root
- Move to pnpm workspaces

## Decision outcome

Chosen option: "Keep npm's hoisted layout, and catch undeclared imports with
dependency-cruiser", because it is the only option that keeps every chosen
tool working as it is with reliable installs, and the Lint job already catches
the undeclared import that a linked install would refuse. In this repository
the Lint check is the stricter of the two: it also catches an import of a
package that only the root declares, which a linked install would resolve.
`.npmrc` sets no `install-strategy`, so npm uses its default, hoisted.

### Consequences

- Good, because playwright-bdd finds Playwright, and incremental installs
  work.
- Good, because the Lint job fails on an undeclared package import in
  `packages/`, `apps/` and `tests/` before any code runs.
- Good, because the path rules of ADR-0024, written against
  `node_modules/react/`, keep matching; a later move to a linked layout must
  rewrite them.
- Bad, because the isolation is checked, not enforced by the file layout: an
  undeclared import still resolves when the code runs, and only the Lint job
  stops it. The configuration files and scripts at the root use the root's
  dependencies, which they declare.
- Bad, because an import of another workspace is not checked against the
  importing workspace's `package.json`: dependency-cruiser types such imports
  `undetermined`, declared or not, so an undeclared import that the direction
  rules of ADR-0024 allow (for example `@qrew/sdk` in `packages/ui-kit`)
  passes. A linked install would not catch it either, the root declaring
  every workspace.

### Confirmation

- `.npmrc` holds no `install-strategy` line; `scripts/check-dependency-rules.mjs`
  fails if it sets `linked`, its React and undeclared-package samples then
  escaping their rules.
- The Lint job runs `depcruise` with the `no-non-package-json` rule, and
  `scripts/check-dependency-rules.mjs` checks that an undeclared package
  imported by a workspace is caught.

## Pros and cons of the options

### Keep npm's hoisted layout, and catch undeclared imports with dependency-cruiser

- Good, because no tool needs a workaround, and the check runs in an existing
  job.
- Bad, because the isolation is checked, not enforced.

### Use npm's `install-strategy=linked`

- Good, because a package that neither the workspace nor the root declares
  cannot be resolved; npm's documentation recommends it to package authors,
  to catch undeclared dependencies before publishing.
- Bad, because playwright-bdd does not start, so no end-to-end test runs.
- Bad, because an incremental install breaks links until the next full
  `npm install` at the root.
- Bad, because in this repository a workspace would still resolve what the
  root declares (React, Vite, Vitest, every workspace), which only the Lint
  job catches.
- Bad, because the React rules of ADR-0024 stop matching, React resolving
  inside `node_modules/.store/`.

### Use npm's `install-strategy=linked`, with `playwright` and `playwright-core` declared at the root

- Good, because `bddgen` and the end-to-end test list then work (tried
  2026-12-20).
- Bad, because the root would declare two packages that no root file imports,
  pinned to the version of `@playwright/test` and moved together at each
  Playwright upgrade, only for a tool's internal lookup.
- Bad, because the incremental install problem stays.
- Bad, because in this repository a workspace would still resolve what the
  root declares, which only the Lint job catches.
- Bad, because the React rules of ADR-0024 stop matching, React resolving
  inside `node_modules/.store/`.

### Move to pnpm workspaces

- Good, because its strict layout is mature, with settings to hoist the
  packages that a tool expects (`hoistPattern`, `publicHoistPattern`).
- Bad, because it adds a tool that ADR-0003 set aside, and would supersede
  ADR-0003 for one consequence that a lint rule covers.

## More information

- Linked installs tried on 2026-12-20 in the devcontainer image (npm 11.20.0,
  Node 26.13.1), on a copy of the walking skeleton's working tree: `npm ci`,
  `npx bddgen`, `npx playwright test --list`, `npm run build -w @qrew/shell`,
  then `npm install -w @qrew/core -D vitest@5.1.2`, `npx vitest`, and a full
  `npm install` at the root, which restores the link.
- The reviewer's trial of option 3, the same day: with `playwright@1.66.1`
  alone declared at the root, `bddgen` stops with
  `Cannot find module 'playwright-core/lib/utilsBundle'`; with
  `playwright-core@1.66.1` declared as well, `bddgen` succeeds and
  `playwright test --list` lists the same tests as the hoisted install
  ([review report](../reviews/platform-06-architecture-and-adr-npm-installs.md)).
- playwright-bdd 10.0.0 resolves Playwright from its own folder, without
  declaring the package: `requirePlaywrightModule` in
  `dist/playwright/utils.js` calls `resolvePackageRoot('playwright')`, which
  runs `require.resolve` on `playwright/package.json` and throws
  `Package "playwright" is not installed.` (`dist/utils/index.js`).
  The same error under pnpm:
  <https://github.com/vitalets/playwright-bdd/issues/332>.
- npm 11.20.0 configuration reference, `install-strategy`: default
  `hoisted`; `linked` installs in `node_modules/.store`, "link in place,
  unhoisted", and is recommended during development to catch undeclared
  dependencies (`docs/content/using-npm/config.md` of the npm package in the
  devcontainer image, read 2026-12-20; online:
  <https://docs.npmjs.com/cli/v11/using-npm/config#install-strategy>).
- dependency-cruiser 18.9.1: its configuration template defines the
  `no-non-package-json` rule on the `npm-no-pkg` and `npm-unknown` dependency
  types (`src/cli/init-config/config-template.mjs` of the installed package,
  read 2026-12-20); rules reference, read 2026-12-20:
  <https://github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md>.
- pnpm settings reference, `hoistPattern` and `publicHoistPattern`, read
  2026-12-20: <https://pnpm.io/settings>.
- To reconsider when playwright-bdd declares `playwright` as a peer
  dependency or resolves it from the project, which would remove option 2's
  first Bad.
