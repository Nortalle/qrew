# Contributing to Qrew

Thanks for your interest. This project is built step by step with a strict,
documented process. Please read this file before opening a pull request.

## Conventions

The detailed conventions (layout, naming, diagrams, scenario IDs, ADRs, commit
types and scopes, reviews) live in
[`.claude/skills/project-conventions/SKILL.md`](.claude/skills/project-conventions/SKILL.md).
This file summarizes them; the skill wins if they differ.

## Language

Everything in the repository is written in English: code, comments, docs,
commit messages, scenarios. User-facing strings are internationalized (English
source, French first translation).

## Process

Work follows a fixed order, first for the platform, then for each app:

0. Framing (vision, scope, glossary, first ADR), then a feasibility spike on
   real devices (throwaway code, results documented)
1. Requirements (user stories, Gherkin scenarios with IDs `SC-xx` or `<APP>-SC-xx`)
2. Analysis (use cases, domain class diagram, state diagrams, activity diagram)
3. Mockups (mobile-first, one per scenario state)
4. Design (components, sequence diagrams, design classes, message protocol)
5. Test strategy (test pyramid, scenario-to-test traceability matrix)
6. Implementation in vertical slices with TDD, CI green at each slice
7. Retrospective

Each step produces a deliverable, which is reviewed against the matching project
skill in `.claude/skills/` before it is frozen. Keep the design "just enough":
no feature outside the stated scope.

## Development environment

Use the devcontainer (`.devcontainer/`). It pins Node, Java, Graphviz and
PlantUML so that rendered diagrams are byte-identical to the ones CI produces.

## Diagrams

- Write diagrams as PlantUML `.puml` files in a `diagrams/` folder next to the
  document that uses them.
- Use real UML (use case, class, sequence, state, activity, component). No
  flowchart approximations.
- Run `npm run docs:diagrams` and commit the generated `.svg` next to its
  `.puml`. Embed the SVG in the Markdown document.
- CI fails if a diagram does not compile or a committed SVG is out of date.
- Never render through the public PlantUML server.

## Traceability

Every scenario has an ID: `SC-xx` for the platform, `<APP>-SC-xx` for an app
(`TTT-SC-01` for tic-tac-toe). Diagrams, mockups and tests reference the
scenario IDs they cover. The traceability matrix lives in each `05-testing/`.

## Decisions

Significant choices are recorded as MADR files in `docs/decisions/`.

## Commits and pull requests

- [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`,
  `docs:`, `test:`, `refactor:`, `build:`, `ci:`, `chore:`, with an optional scope
  such as `docs(platform):`. Allowed types and scopes
  are listed in the project-conventions skill.
- Small commits, one logical change each.
- Fill in the pull request template. CI must be green.
- Update `CHANGELOG.md` under "Unreleased" for user-visible changes.

## Reporting issues

Use the issue templates. Report security issues privately, see
[SECURITY.md](SECURITY.md).
