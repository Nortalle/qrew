---
status: proposed
date: 2026-12-19
---

# Use Prettier to format the repository

## Context and problem statement

Markdown, YAML, JSON and later TypeScript and CSS must be formatted the same way
by every contributor, and the check must be automatic so that reviews do not
discuss formatting
([project-conventions, item m3](../../.claude/skills/project-conventions/SKILL.md)).
The proposed stack in [CLAUDE.md](../../CLAUDE.md) pairs Prettier with ESLint.

## Decision drivers

- Formats Markdown, YAML, JSON, TypeScript, CSS and HTML.
- Automatic check in CI.
- Mature and widely known, minimal configuration.

## Considered options

- Prettier
- Biome
- oxfmt
- No formatter, rely on `.editorconfig`

## Decision outcome

Chosen option: "Prettier", because it formats every file type the repository
will have, HTML included, is the formatter of the proposed stack, and is by far
the most used (about 210 million weekly npm downloads, against 38 million for
oxfmt and 33 million for Biome). Biome formats HTML only experimentally. oxfmt
is fast and covers every file type natively, but it is still before version
1.0. Both remain serious alternatives: Biome could also replace ESLint. That
trade-off belongs to the linting decision, taken when code arrives (Step 6),
where this ADR may be superseded.

### Consequences

- Good, because CI fails on unformatted files.
- Bad, because linting will need a separate tool, unless the Step 6 decision
  moves both formatting and linting to Biome.

### Confirmation

The CI job "Format" runs `npm run format:check`.

## Pros and cons of the options

### Prettier

- Good, because it supports every file type here and is widely known.
- Bad, because it only formats; linting needs another tool.

### Biome

- Good, because one tool formats and lints, including Markdown and YAML.
- Bad, because HTML formatting is experimental and disabled by default.

### oxfmt

- Good, because it is much faster and formats every file type here natively,
  with a Prettier-compatible workflow.
- Bad, because it is still before version 1.0 (0.83.0).

### `.editorconfig` only

- Good, because it adds no dependency.
- Bad, because nothing checks the result.

## More information

- [Prettier](https://prettier.io/), version 3.10.3 on npm (checked
  2026-12-19).
- [Biome language support](https://biomejs.dev/introduction/language-support/),
  version 2.6.11, 2026-12-12 (checked 2026-12-19): formatting supported for
  TypeScript, JSON, CSS, YAML and Markdown; HTML experimental, disabled by
  default.
- [oxfmt language support](https://oxc.rs/docs/guide/usage/formatter/language-support),
  version 0.83.0, 2026-12-14 (checked 2026-12-19): native formatting of
  JavaScript, TypeScript, JSON, CSS, YAML, Markdown, HTML and more.
- npm weekly downloads, week ending 2026-12-18
  ([npm downloads API](https://api.npmjs.org/downloads/point/last-week/prettier)):
  prettier 209.9 million, oxfmt 38.2 million, @biomejs/biome 33.0 million.
