---
status: accepted
date: 2026-12-20
---

# Use Vitest for unit, adapter and integration tests

## Context and problem statement

The Step 5 test strategy (`test-strategy` skill) has three levels below the
end-to-end tests. Unit tests cover the domain, the protocol and app logic in
Node. Adapter tests run each browser adapter against the real browser API.
Integration tests link several devices' session logic with the fake transport
in one process: the logic behind success criteria
[K3](../platform/00-framing/README.md#success-criteria) (same state on 8
devices), K4 (failover within 10 seconds) and K5 (resuming after a reload). Accepted ADRs already ask for some of these tests:

- ADR-0014: the camera scanner reads recorded frames;
- ADR-0015: a drawn QR code decodes;
- ADR-0016: every recorded description encodes and decodes.

The framing calls the K3 and K4 checks "end-to-end test with a fake
transport". The Step 5 strategy maps them to Vitest integration tests or to
Playwright, and states the disagreement if it chooses Vitest (`test-strategy`
skill, items 6 and 11). Vite builds the application (ADR-0018). `CLAUDE.md`
proposes Vitest.

## Decision drivers

- TypeScript (ADR-0022) and ES modules, with the same transforms and plugins
  as the build, Paraglide JS included (ADR-0017).
- Runs in Node for pure code, and in real Chromium, Firefox and WebKit for the
  adapters and UI components.
- One configuration for the npm workspaces (ADR-0003).
- Deterministic time when a test needs it; coverage.
- Maintained and widely used.

## Considered options

- Vitest
- Jest
- Node.js's built-in test runner (`node:test`)
- Playwright Test for every level
- Bun's test runner

## Decision outcome

Chosen option: "Vitest", because it reuses the Vite configuration, so tests
see the code as the build does. It runs TypeScript and ES modules natively.
Its browser mode runs adapter and component tests in real Chromium, Firefox
and WebKit through the Playwright provider; the mode has been stable since
Vitest 4 (2025-10-22). `test.projects` covers the workspaces with one root
configuration. Vitest 5.0 came out on 2026-09-03.

### Consequences

- Good, because one pipeline serves build and tests.
- Good, because adapters are tested in the engines the shell runs in.
- Bad, because browser mode depends on Playwright's browsers (ADR-0026). The
  end-to-end tests download them anyway.
- Bad, because in browser mode, locator and `userEvent` calls advance fake
  timers by the real time they take. Tests that control time therefore run in
  Node, where the session logic uses the fake Clock port of the design.
- Bad, because the default `v8` coverage works only in Node and Chromium, so
  coverage is measured there.

### Confirmation

- From Step 6, a CI job "Unit and integration tests" runs `vitest run` at
  each push, for the Node and browser projects.
- From Step 5, the traceability matrix in `docs/platform/05-testing/` names
  each planned Vitest test that covers a scenario, a criterion or a design
  rule, and from Step 6 the real ones.

## Pros and cons of the options

### Vitest

- Good, because it shares Vite's configuration and has a stable browser mode.
- Bad, because browser mode needs a provider and its browsers.

### Jest

- Good, because it is the best-known JavaScript test runner (30.5.2,
  2026-09-18).
- Bad, because its native ES module support is still experimental, it
  transpiles TypeScript through Babel or ts-jest, and it simulates the DOM
  instead of running a real browser.

### Node.js's built-in test runner

- Good, because it needs no dependency and its runner is stable in Node 26.
- Bad, because it has no browser. Node's type stripping rejects `.tsx` files
  and enums, and it applies no Vite plugin.

### Playwright Test for every level

- Good, because one runner would serve every level.
- Bad, because it has no Vite pipeline for tests in Node. An adapter test in
  a browser would also need a page that serves the module, which Vitest's
  browser mode provides.

### Bun's test runner

- Good, because it is fast and runs TypeScript directly.
- Bad, because it needs the Bun runtime beside the pinned Node.js (ADR-0002).

## More information

- Vitest 5 announcement, 2026-09-03: <https://vitest.dev/blog/vitest-5>;
  migration guide: <https://vitest.dev/guide/migration/>; vitest 5.1.2,
  npm registry, checked 2026-12-20.
- Vitest 4 announcement (browser mode stable), 2025-10-22:
  <https://vitest.dev/blog/vitest-4>; browser mode:
  <https://vitest.dev/guide/browser/>; fake timers:
  <https://vitest.dev/guide/mocking/timers>; projects:
  <https://vitest.dev/guide/projects>; coverage:
  <https://vitest.dev/guide/coverage>; checked 2026-12-20.
- Jest ECMAScript modules: <https://jestjs.io/docs/ecmascript-modules>
  (v30.5); Node.js test runner and TypeScript:
  <https://nodejs.org/api/test.html>, <https://nodejs.org/api/typescript.html>
  (v26.15.1); checked 2026-12-20.
