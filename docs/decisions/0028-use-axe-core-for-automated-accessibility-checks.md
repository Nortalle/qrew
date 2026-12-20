---
status: accepted
date: 2026-12-20
---

# Use axe-core for automated accessibility checks

## Context and problem statement

Success criterion [K10](../platform/00-framing/README.md#success-criteria)
asks that every state reached by a scenario, in the shell and in each app,
have no axe-core violation of the rules tagged `wcag2a`, `wcag2aa`, `wcag21a`,
`wcag21aa` and `wcag22aa` in end-to-end tests, plus manual checks before each
release (goal G9). ADR-0012 confirms its components this way. The framing
names the engine, but no ADR records it as a test tool, as the
`project-conventions` skill requires.

## Decision drivers

- Runs exactly the rule tags of K10.
- Runs inside the Playwright end-to-end tests (ADR-0026), at each state a
  scenario reaches, with no outside service.
- Few false positives, so that CI can fail on any violation.
- An open-source license usable for a development dependency of an MIT
  project.
- Maintained.

## Considered options

- axe-core, through @axe-core/playwright
- Pa11y
- IBM Equal Access Accessibility Checker
- Lighthouse accessibility audit
- Manual checks only

## Decision outcome

Chosen option: "axe-core, through @axe-core/playwright", because K10 states
its tags, and `AxeBuilder` runs exactly those tags (`withTags`) on the page's
current state, inside a Playwright test. axe-core aims at zero false positives
and reports uncertain results separately, as "incomplete". axe-core 4.14.1 and
@axe-core/playwright 4.14.1 are current.

### Consequences

- Good, because each state is checked where the scenario reaches it.
- Bad, because automated checks find on average 57% of WCAG issues, by
  Deque's own figure. K10's manual checks stay in the manual protocol.
- Bad, because "incomplete" results need a person. The test strategy says
  how they are reviewed and recorded.
- Neutral: axe-core is MPL-2.0. It is a development dependency only, and
  nothing of it ships in the application.

### Confirmation

- From Step 6, an end-to-end step runs `AxeBuilder` with K10's tags at each
  state a scenario reaches and fails on any violation.
- From Step 5, the traceability matrix lists at least one check per mockup
  state.

## Pros and cons of the options

### axe-core, through @axe-core/playwright

- Good, because K10 is written in its tags and it runs in the test's page.
- Bad, because it finds only part of the issues, like every automated tool.

### Pa11y

- Good, because it is a ready command-line tool (10.0.0, 2026-08-28).
- Bad, because it runs HTML_CodeSniffer, whose standards do not cover WCAG
  2.2, or axe-core, in its own Chrome through Puppeteer, outside the
  scenario's state. It is LGPL-3.0.

### IBM Equal Access Accessibility Checker

- Good, because it works with Playwright and is Apache-2.0 (4.0.36,
  2026-12-11).
- Bad, because its rule sets are its own policies, not the axe-core tags that
  K10 names.

### Lighthouse accessibility audit

- Good, because it is built into Chrome's tools (13.9.1, 2026-12-19).
- Bad, because it gives a weighted score, of a page load or a snapshot, in
  Chrome through Puppeteer only, not a pass or fail per scenario state; its
  audit runs a subset of axe-core.

### Manual checks only

- Good, because a person finds what tools miss.
- Bad, because K10 requires automated checks, and nothing would catch a
  regression between releases.

## More information

- axe-core README (57% figure, zero false positives) and API (tags):
  <https://github.com/dequelabs/axe-core>,
  <https://github.com/dequelabs/axe-core/blob/develop/doc/API.md>; axe-core
  4.14.1 (2026-11-16), npm registry, checked 2026-12-20.
- @axe-core/playwright 4.14.1 (2026-11-24):
  <https://github.com/dequelabs/axe-core-npm/blob/develop/packages/playwright/README.md>;
  Playwright accessibility testing:
  <https://playwright.dev/docs/accessibility-testing>; checked 2026-12-20.
- Pa11y: <https://github.com/pa11y/pa11y>; Lighthouse user flows:
  <https://github.com/GoogleChrome/lighthouse/blob/main/docs/user-flows.md>;
  IBM Equal Access:
  <https://github.com/IBMa/equal-access>; Lighthouse accessibility scoring:
  <https://developer.chrome.com/docs/lighthouse/accessibility/scoring>;
  checked 2026-12-20.
