---
status: accepted
date: 2026-12-20
---

# Use Oxlint to lint the code

## Context and problem statement

Once code exists, CI must catch the mistakes that type checking lets through:
broken rules of React hooks, unawaited promises (a common bug in WebRTC and
camera code), and JSX that misses accessibility basics, accessibility being
first ([C9](../platform/00-framing/README.md#constraints)). ADR-0004 left the
choice of linter for later and named Biome as a candidate. The
`test-strategy` skill wants every check tool decided at the latest with the
Step 5 strategy. `CLAUDE.md` proposes ESLint. The dependency direction of
ADRs 0011 and 0021 is a separate decision (ADR-0024).

## Decision drivers

- The rules of React hooks, type-aware rules such as unawaited promises, and
  JSX accessibility rules.
- Works with TypeScript 7 (ADR-0022) with no second compiler package.
- Leaves formatting to Prettier (ADR-0004).
- Maintained and widely used.

## Considered options

- Oxlint
- ESLint, with typescript-eslint
- Biome
- Bun's linter
- No linter: type checking and review only

## Decision outcome

Chosen option: "Oxlint", because it runs type-aware rules on TypeScript 7
directly, through tsgolint; that support has been stable since 2026-07-22.
The React hooks rules, the React Compiler-style rules and 36 jsx-a11y rules
are built in. Its benchmarks show it 50 to 100 times faster than ESLint.
ESLint's typed rules would need the TypeScript 6.0 package beside TypeScript 7.

### Consequences

- Good, because one compiler package serves type checking and linting.
- Good, because JSX accessibility rules run from the first commit.
- Bad, because it departs from the ESLint of `CLAUDE.md`'s proposed stack,
  and fewer contributors know it.
- Bad, because its support for ESLint plugins is still alpha, so a rule that
  exists only as an ESLint plugin cannot be added yet.
- Bad, because tsgolint rejects compiler options deprecated in 6.0 and
  `baseUrl`, so the shared TypeScript configuration avoids them.
- Neutral: no formatting rule is enabled, so Oxlint and Prettier never
  disagree.

### Confirmation

- From Step 6, a CI job "Lint" runs `oxlint --type-aware` at each push.

## Pros and cons of the options

### Oxlint

- Good, because of its type-aware rules on TypeScript 7, its built-in React
  and jsx-a11y rules, and its speed (1.98.0, 2026-12-14; 61 million weekly
  downloads).
- Bad, because it is younger than ESLint and its plugin support is alpha.

### ESLint, with typescript-eslint

- Good, because it is the most used linter (227 million weekly downloads),
  with a plugin for every need (10.17.0).
- Bad, because typescript-eslint supports TypeScript only up to 6.0 (8.76.0,
  peer `<6.1.0`). Its TypeScript 7 backend is experimental (8.73.0), so typed
  rules need the 6.0 package beside 7. eslint-plugin-jsx-a11y does not declare
  ESLint 10 yet (issue #1075); its fork `eslint-plugin-jsx-a11y-x` 0.2.1 does,
  at version 0.x.

### Biome

- Good, because one tool would lint and format, Markdown and YAML included,
  so it could replace Prettier (2.6.11, 2026-12-12; 33 million weekly
  downloads).
- Bad, because its type-aware rules use its own inference and are mostly
  experimental (nursery). Superseding ADR-0004 would bring little.

### Bun's linter

- Good, because Bun 1.5 (2026-12-18) ships one with type-aware, React hooks,
  jsx-a11y and path rules.
- Bad, because it needs the Bun runtime beside the pinned Node.js (ADR-0002),
  and it is days old.

### No linter

- Good, because there is nothing to configure.
- Bad, because hooks mistakes and unawaited promises would rest on review
  alone.

## More information

- Oxlint 1.98.0, npm registry, checked 2026-12-20; overview and benchmarks:
  <https://oxc.rs/docs/guide/usage/linter>; rules:
  <https://oxc.rs/docs/guide/usage/linter/rules>; type-aware linting stable,
  2026-07-22: <https://oxc.rs/blog/2026-07-22-type-aware-linting-stable>;
  type-aware usage: <https://oxc.rs/docs/guide/usage/linter/type-aware>; JS
  plugins (alpha): <https://oxc.rs/docs/guide/usage/linter/js-plugins>;
  checked 2026-12-20.
- ESLint v10.0.0 released, 2026-02-06:
  <https://eslint.org/blog/2026/02/eslint-v10.0.0-released/>; typescript-eslint
  issue #10940: <https://github.com/typescript-eslint/typescript-eslint/issues/10940>;
  eslint-plugin-jsx-a11y issue #1075:
  <https://github.com/jsx-eslint/eslint-plugin-jsx-a11y/issues/1075>; checked
  2026-12-20.
- Biome linter domains: <https://biomejs.dev/linter/domains/>; Bun linter:
  <https://bun.com/docs/lint>; checked 2026-12-20.
- Weekly downloads 2026-12-13 to 2026-12-19, npm downloads API
  (<https://api.npmjs.org/downloads/point/last-week/eslint>, same for oxlint
  and @biomejs/biome).
