---
status: accepted
date: 2026-12-20
---

# Use playwright-bdd to run the Gherkin features

## Context and problem statement

The Step 1 scenarios are Gherkin `.feature` files in `features/platform/`, one
`@SC-xx` tag per scenario ([features](../../features/platform/README.md)).
`CLAUDE.md` asks that they be executed with playwright-bdd where relevant. The
end-to-end tests drive browsers with Playwright (ADR-0026), and the test
strategy selects which scenarios run there (`test-strategy` skill).

## Decision drivers

- The feature files themselves are the test source, so tests cannot drift from
  the scenarios.
- Scenarios are selected by tag expression on their IDs.
- Steps run inside Playwright's runner: a project per browser, fixtures for
  several devices, parallel workers, traces.
- Typed step definitions (ADR-0022).
- Maintained, with an open-source license.

## Considered options

- playwright-bdd
- Cucumber.js with Playwright as a library
- QuickPickle (Vitest)
- vitest-cucumber
- CodeceptJS
- Hand-written Playwright tests that cite the scenario IDs

## Decision outcome

Chosen option: "playwright-bdd", because it generates Playwright tests from
the feature files, so they run with Playwright's runner. Gherkin tags become
Playwright tags, and a Cucumber tag expression selects scenarios at
generation. Step definitions use Cucumber expressions and receive Playwright
fixtures, typed. Version 10.0.0 came out on 2026-12-18; the package is MIT.

### Consequences

- Good, because a scenario's text is what runs: a changed step fails until its
  definition matches.
- Bad, because of a generation step (`bddgen`) before `playwright test`.
  bddgen writes the specs to `.features-gen` beside its configuration by
  default, and deletes every `*.spec.js` in that folder. Its `outputDir` is
  therefore a folder of its own under `tests/e2e/`, ignored by git, as the
  `test-strategy` skill places it.
- Bad, because 10.0 is two days old. The lockfile pins it and Dependabot
  proposes updates (ADR-0008). It supports the latest Playwright minor and the
  ten before it.
- Bad, because one person maintains it. The feature files stay plain Gherkin
  and the steps plain Playwright code, so Cucumber.js or hand-written tests
  remain a fallback.

### Confirmation

- From Step 6, the CI job "End-to-end tests" runs `bddgen`, then
  `playwright test`.
- From Step 6, each scenario that the traceability matrix places at the
  end-to-end level has a generated test.

## Pros and cons of the options

### playwright-bdd

- Good, because the features run on Playwright's runner with its fixtures.
- Bad, because of the generation step and its output folder.

### Cucumber.js with Playwright as a library

- Good, because it is the reference Gherkin runner (13.3.0, 2026-10-05).
- Bad, because Playwright's runner, projects, fixtures and traces are lost.
  Browsers, contexts and reports would be set up by hand.

### QuickPickle

- Good, because it runs features inside Vitest (1.12.0, 2026-12-10).
- Bad, because its browser package declares only Vitest 2 and 3, and scenarios
  with several devices need Playwright's contexts.

### vitest-cucumber

- Good, because it supports Vitest 5 (8.0.1, 2026-11-16).
- Bad, because it runs in Vitest, without Playwright's browser contexts for
  several devices, and it does not mention browser mode. Shared steps exist
  through `defineSteps`.

### CodeceptJS

- Good, because it runs Gherkin features with a Playwright helper (4.2.12,
  2026-12-17).
- Bad, because it uses its own runner, without Playwright Test's fixtures,
  projects and traces.

### Hand-written Playwright tests

- Good, because there is no generation step.
- Bad, because the scenarios would be copied into code and drift from the
  features, against `CLAUDE.md`.

## More information

- playwright-bdd v10 release notes, 2026-12-18:
  <https://github.com/vitalets/playwright-bdd/blob/main/docs/release-notes/v10.md>;
  repository and documentation: <https://github.com/vitalets/playwright-bdd>;
  checked 2026-12-20.
- Cucumber.js changelog:
  <https://github.com/cucumber/cucumber-js/blob/main/CHANGELOG.md>; QuickPickle:
  <https://github.com/dnotes/quickpickle>; vitest-cucumber:
  <https://github.com/amiceli/vitest-cucumber>, predefined steps:
  <https://amiceli.github.io/vitest-cucumber-docs/features/predefine-steps/>;
  CodeceptJS: <https://codecept.io/bdd/>; npm registry, checked 2026-12-20.
