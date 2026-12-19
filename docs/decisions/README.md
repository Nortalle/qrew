# Architecture decision records

Decisions are recorded with [MADR](https://adr.github.io/madr/), one file per
decision, named `NNNN-short-title.md` (for example `0001-record-decisions.md`).
Start from [`adr-template.md`](adr-template.md).

Status values: `proposed`, `accepted`, `rejected`, `deprecated`,
`superseded by NNNN`.

## Index

No decision recorded yet.

## Provisional choices (skeleton)

The repository skeleton had to make these choices before Step 0. Each one gets
its own ADR during platform Step 0, where it may be challenged.

| Choice                       | Current value                                                                                                                        |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Node.js runtime              | Node 26 LTS, pinned in `.node-version`                                                                                               |
| Package manager and monorepo | npm workspaces (`packages/*`, `apps/*`), committed lockfile                                                                          |
| Formatter                    | Prettier                                                                                                                             |
| CI                           | GitHub Actions, actions pinned by commit SHA                                                                                         |
| Development environment      | devcontainer based on `mcr.microsoft.com/devcontainers/typescript-node`                                                              |
| Diagram rendering            | PlantUML 1.2026.10 jar + Graphviz inside the devcontainer image, locally and in CI; alternative to evaluate: a local PlantUML server |
| Dependency updates           | Dependabot (npm, GitHub Actions, Docker, devcontainers)                                                                              |
