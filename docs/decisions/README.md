# Architecture decision records

Decisions are recorded with [MADR](https://adr.github.io/madr/), one file per
decision, named `NNNN-short-title.md` (for example `0001-record-decisions-with-madr.md`).
Start from [`adr-template.md`](adr-template.md).

Status values: `proposed`, `accepted`, `rejected`, `deprecated`,
`superseded by NNNN`.

## Index

| ADR                                                       | Title                                                                            | Status   |
| --------------------------------------------------------- | -------------------------------------------------------------------------------- | -------- |
| [0001](0001-record-decisions-with-madr.md)                | Record architecture decisions as MADR files in the repository                    | proposed |
| [0002](0002-use-node-26-lts-pinned.md)                    | Use Node.js 26 LTS, pinned in `.node-version`                                    | proposed |
| [0003](0003-use-npm-workspaces-monorepo.md)               | Use npm workspaces for the monorepo                                              | proposed |
| [0004](0004-use-prettier-for-formatting.md)               | Use Prettier to format the repository                                            | proposed |
| [0005](0005-use-github-actions-for-ci.md)                 | Use GitHub Actions for continuous integration                                    | proposed |
| [0006](0006-use-devcontainer-as-reference-environment.md) | Use a devcontainer as the reference development environment                      | proposed |
| [0007](0007-render-plantuml-in-devcontainer-image.md)     | Render PlantUML diagrams locally with a pinned jar inside the devcontainer image | proposed |
| [0008](0008-use-dependabot-for-updates.md)                | Use Dependabot to propose dependency updates                                     | proposed |
| [0009](0009-lock-github-actions-with-a-lockfile.md)       | Lock GitHub Actions dependencies with a workflow lockfile                        | proposed |
| [0010](0010-use-mesh-with-elected-leader.md)              | Use a full mesh with an elected leader for sessions                              | proposed |

## Provisional choices

None. Every skeleton choice now has an ADR.
