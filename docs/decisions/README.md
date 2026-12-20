# Architecture decision records

Decisions are recorded with [MADR](https://adr.github.io/madr/), one file per
decision, named `NNNN-short-title.md` (for example `0001-record-decisions-with-madr.md`).
Start from [`adr-template.md`](adr-template.md).

Status values: `proposed`, `accepted`, `rejected`, `deprecated`,
`superseded by NNNN`.

## Index

| ADR                                                                      | Title                                                                            | Status   |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------- | -------- |
| [0001](0001-record-decisions-with-madr.md)                               | Record architecture decisions as MADR files in the repository                    | accepted |
| [0002](0002-use-node-26-lts-pinned.md)                                   | Use Node.js 26 LTS, pinned in `.node-version`                                    | accepted |
| [0003](0003-use-npm-workspaces-monorepo.md)                              | Use npm workspaces for the monorepo                                              | accepted |
| [0004](0004-use-prettier-for-formatting.md)                              | Use Prettier to format the repository                                            | accepted |
| [0005](0005-use-github-actions-for-ci.md)                                | Use GitHub Actions for continuous integration                                    | accepted |
| [0006](0006-use-devcontainer-as-reference-environment.md)                | Use a devcontainer as the reference development environment                      | accepted |
| [0007](0007-render-plantuml-in-devcontainer-image.md)                    | Render PlantUML diagrams locally with a pinned jar inside the devcontainer image | accepted |
| [0008](0008-use-dependabot-for-updates.md)                               | Use Dependabot to propose dependency updates                                     | accepted |
| [0009](0009-lock-github-actions-with-a-lockfile.md)                      | Lock GitHub Actions dependencies with a workflow lockfile                        | accepted |
| [0010](0010-use-mesh-with-elected-leader.md)                             | Use a full mesh with an elected leader for sessions                              | accepted |
| [0011](0011-use-react-for-the-user-interface.md)                         | Use React for the user interface                                                 | accepted |
| [0012](0012-use-react-aria-components-for-ui-components.md)              | Use React Aria Components for user interface components                          | accepted |
| [0013](0013-use-tailwind-css-for-styling.md)                             | Use Tailwind CSS v4 for styling                                                  | accepted |
| [0014](0014-use-zxing-wasm-to-read-qr-codes.md)                          | Use zxing-wasm to read QR codes                                                  | accepted |
| [0015](0015-use-lean-qr-to-draw-qr-codes.md)                             | Use lean-qr to draw QR codes                                                     | accepted |
| [0016](0016-encode-connection-data-in-a-compact-in-house-form.md)        | Encode connection data in a compact in-house form                                | accepted |
| [0017](0017-use-paraglide-js-for-translations.md)                        | Use Paraglide JS for translations                                                | accepted |
| [0018](0018-use-vite-to-build-the-application.md)                        | Use Vite to build the application                                                | accepted |
| [0019](0019-use-vite-plugin-pwa-for-the-offline-cache.md)                | Use vite-plugin-pwa for the offline cache                                        | accepted |
| [0020](0020-host-on-github-pages.md)                                     | Host Qrew on GitHub Pages                                                        | accepted |
| [0021](0021-use-domain-driven-design.md)                                 | Use domain-driven design                                                         | accepted |
| [0022](0022-use-typescript-7-for-all-code.md)                            | Use TypeScript 7 for all code                                                    | accepted |
| [0023](0023-use-oxlint-to-lint-the-code.md)                              | Use Oxlint to lint the code                                                      | accepted |
| [0024](0024-use-dependency-cruiser-to-check-the-dependency-direction.md) | Use dependency-cruiser to check the dependency direction                         | accepted |
| [0025](0025-use-vitest-for-unit-adapter-and-integration-tests.md)        | Use Vitest for unit, adapter and integration tests                               | accepted |
| [0026](0026-use-playwright-to-drive-browsers-in-end-to-end-tests.md)     | Use Playwright to drive browsers in end-to-end tests                             | accepted |
| [0027](0027-use-playwright-bdd-to-run-the-gherkin-features.md)           | Use playwright-bdd to run the Gherkin features                                   | accepted |
| [0028](0028-use-axe-core-for-automated-accessibility-checks.md)          | Use axe-core for automated accessibility checks                                  | accepted |
| [0029](0029-ship-the-test-app-until-the-shared-counter-arrives.md)       | Ship the test app until the shared counter arrives                               | accepted |
| [0030](0030-keep-npm-hoisted-install-layout.md)                          | Keep npm's hoisted install layout                                                | proposed |

## Provisional choices

None. Every skeleton choice now has an ADR.
