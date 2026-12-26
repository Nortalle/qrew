---
name: test-strategy
description: >-
  Writes and reviews the Step 5 test strategy of the platform or an app: test
  levels, tools and fakes, how each success criterion, design rule and
  accessibility check is verified, and the scenario-to-test traceability
  matrix. Contains a producer guide and a reviewer checklist. Use it when
  starting Step 5, when a scenario, criterion or design rule changes, before
  writing a test in Step 6, and to review the strategy. Triggers: "test
  strategy", "test pyramid", "traceability matrix", "which test covers",
  "where does this test go", "Step 5", "stratégie de test", "pyramide de
  tests", "matrice de traçabilité", "quel test couvre", "où mettre ce test",
  "étape 5".
---

# Test strategy

The test strategy says, before any code, how every scenario, success
criterion, design rule, risk and decision of a scope will be checked, at
which level, with which tools, and where the tests live. It ends with the
traceability matrix that links each scenario to its diagrams, mockups and
tests. Layout, naming, scenario IDs and the ADR rule come from the
`project-conventions` skill; the scenarios from `features/<scope>/` and the
requirements README; the criteria and risks from the framing; the components,
ports, fakes and design rules from the Step 4 design; the tests that
decisions ask for from the Confirmation sections of the ADRs.

## Producer guide

1. **Files.** In `docs/<scope>/05-testing/`: `README.md` for the strategy,
   `traceability.md` for the matrix, and `manual-results.md` for the results
   of the manual runs, one dated section per run. No drawing of a pyramid: a
   table gives the levels. A diagram, if one is needed, is real UML and
   follows the `project-conventions` skill.
2. **Levels.** One row per level, from the fastest to the slowest, with:
   what it tests; what it runs against; the tools; the fakes or doubles;
   where its files live; when it runs (every push in CI, before a release);
   and a CI time budget, as a target that Step 6 revises. The usual levels
   are:
   - **static and build checks**: type check, lint rules, the comparison of
     the message catalogs (a missing translation fails), the offline cache's
     precache manifest, and any other check that an ADR asks of the build;
   - **unit**: the domain, the protocol and each app's logic, as pure
     functions with no port, no browser and no real time; the session logic
     with the fakes of its ports;
   - **adapter**: each browser adapter against the real browser API, in a
     browser, with the recorded inputs that the ADRs name (for example the
     recorded descriptions of the connection data), and contract tests shared
     by an adapter and its fake where the port's behaviour matters (Transport,
     Camera, Storage, Clock), so that a fake behaves like the real thing;
   - **integration**: several devices' session logic in one process, linked
     by the fake transport, with a fake clock and a test app behind the app
     contract that the strategy names, from the Session API down;
   - **end-to-end**: the built application in browsers, driven by the
     Gherkin features with playwright-bdd, with the accessibility checks. It
     may open real links between browsers on one machine, use a browser's
     fake media device, and run against the deployed site; the strategy says
     which tests do. For each double, say whether it replaces an adapter (a
     test build, with a test composition root) or feeds the real adapter (a
     browser's fake camera, the shipped build), and whether that build
     differs from the shipped one; a check of the shipped site, such as K2,
     needs the shipped build;
   - **manual**: on real devices, real cameras and real Wi-Fi, for what the
     other levels cannot reach, with the protocol of item 10.

   Say where the UI components and the screens are tested, and give each
   component of the design's component table a level, or say why not.

3. **Placement.** A unit test of one module sits next to it as
   `<module>.test.ts`; `tests/unit/` holds unit tests that span packages;
   integration tests sit in `tests/integration/` and end-to-end tests in
   `tests/e2e/`, whatever packages they use; playwright-bdd step definitions
   sit in `tests/e2e/steps/`, and its generated specs under `tests/e2e/`,
   ignored by git. Say how the end-to-end runner selects its scenarios (for
   example a tag expression of their IDs, kept with the matrix).
4. **IDs in tests.** A test that realizes a scenario cites its ID: the
   Gherkin tag (`@SC-17`) for an executed feature, the start of the test title
   (`SC-17: ...`) otherwise. A test of a success criterion or a design rule
   cites it the same way (`K2: ...`, `DR-05: ...`). A search then finds every
   test of a row of the matrix.
5. **Scenario levels.** Each scenario gets at least one level. The main one
   is the lowest level that can show every outcome of its Then steps; say why
   when it needs a higher one (a screen, an announcement, the browser's camera
   or network). List every test of the scenario with its level. A scenario
   that only manual tests can show says why, and names the risk or assumption
   that explains it.
6. **Success criteria.** For each criterion of the framing, the check that it
   states (end-to-end, manual, CI, review of a pull request), how it is done,
   and at which level. Where the framing names a check that no level defines
   (for example an end-to-end test with a fake transport), say how it is done.
   A criterion checked in another scope points to that scope's strategy; an
   app's strategy also covers the platform criteria that name every app.
   Accessibility: axe-core with exactly the rule tags of the criterion, run at
   every screen state that a scenario reaches (one check per mockup state at
   least), plus the manual checks that the criterion lists, in the manual
   protocol.
7. **Rules, decisions and requirements.** Each design rule, protocol
   statement, framing decision and ADR Confirmation item that asks for a
   test, a lint rule or a CI check gets a row with its test. So does each
   entry of the requirements README checked outside Gherkin, each item it
   lists as not covered by scenarios, and each interpretation that widens a
   scenario. Timings that only real devices can tune say so and point to the
   manual protocol.
8. **Risks.** Every risk whose mitigation or "Addressed in" names Step 5 or
   Step 6 gets a row: the test or measurement, its level (usually manual), the
   devices and browsers, and the result that closes the risk or keeps it
   open.
9. **Determinism.** Unit and integration tests use no real network, camera,
   browser API or time: they use the fake clock and the seeded random, and
   nothing sleeps. Multi-device tests say how devices share one fake transport
   and how a test cuts or fails links, with the capabilities that the design
   gives the fake; a capability that a scenario or rule needs and the design
   lacks is added to the design first. Name the policy for a flaky test: fix
   it or remove it, never retry it silently.
10. **Browsers and manual protocol.** Map the automated browsers to the
    supported browsers of the framing. The manual protocol, a section of
    `README.md`, names the devices, the browsers and their versions under the
    supported-browser constraint, the installed app where a risk asks for it,
    the steps for each scenario, criterion or risk it covers (everything the
    automated browsers miss, for example Safari on iOS), and records the
    results in `manual-results.md`.
11. **Disagreements.** Where the framing, the requirements, the design and an
    ADR disagree on how something is checked, do not choose silently: state
    the disagreement and have the document at fault corrected with its own
    skill (`framing`, `gherkin-scenarios`, `architecture-and-adr`).
12. **Tools are ADRs.** Every test or check tool (runner, browser driver,
    Gherkin runner, accessibility engine, linter) has an ADR, written and
    reviewed with the `architecture-and-adr` skill, proposed at the latest
    with the strategy; the strategy links it. A plugin within a chosen tool
    needs none (`project-conventions`).
13. **TDD, CI and releases.** Say how Step 6 slices add their tests first,
    which levels CI runs on each push and which before a release, and any
    coverage target with its reason (for example every branch of the domain).
    Define what a release is (for example a version tag in `CHANGELOG.md`,
    deployed from `main`) and which checks must pass before one.
14. **Traceability matrix.** In `traceability.md`, one row per scenario ID of
    the requirements index, in ID order (a removed scenario keeps its row,
    marked removed, with no test), with: the scenario's name; the diagrams
    that trace to it (from their `' Traces:` comments); the mockups (from the
    mockup table); each test with its level, as a planned file and test name
    in Step 5, then the real ones from Step 6; and its status, planned or
    written (CI keeps written tests passing). Then one table for the success
    criteria, one for the rules, decisions and requirements of item 7, and one
    for the risks of item 8, with the same columns where they apply. Keep
    each table short: its test cell names the files by level only, and the
    row's ID links to a section under the table (`### <ID>`) that gives the
    test titles and notes, a scenario's diagrams and mockups, and what a
    rule checks; `scripts/check-traceability.mjs` reads the tables and checks
    that each section names the same test files as its row.
15. **Just enough.** No level, tool, double or check that no scenario,
    criterion, rule, decision or risk needs.

## Reviewer checklist

Read the strategy, the matrix, every `.feature` file of the scope, the
requirements README, the framing (success criteria, constraints, decisions,
risks) and its glossary, the design README (components, ports, fakes, design
rules, success criteria), the message protocol, the `' Traces:` comments of
the scope's diagrams, the mockup table, the ADR index and the Confirmation
section of every accepted ADR. Render any diagram of the strategy first.
Answer each item pass, fail or n/a.

### Blocking

1. B1 The matrix has exactly one row per scenario ID of the requirements
   index, and no other ID; a removed scenario's row is marked removed; every
   other row has at least one test with its level, or a manual test with its
   reason.
2. B2 Every success criterion of the framing is checked the way the framing
   states, and nothing in the strategy contradicts the framing, a decision,
   the design or an ADR without stating the disagreement (producer guide item
   11).
3. B3 The levels respect the architecture: domain, protocol and app logic
   are tested without ports or browsers; the session logic through its ports
   with their fakes; unit and integration tests use no real network, camera,
   browser API or time; only manual tests use real cameras, real Wi-Fi and
   real devices.
4. B4 Every test or check tool has an ADR, accepted or proposed, linked from
   the strategy.

### Major

5. M1 Each level states what it tests, what it runs against, its tools, its
   fakes, where its files live and when it runs.
6. M2 Each scenario's main level is the lowest that can show the outcomes of
   its Then steps, or the strategy says why not; every test of a scenario is
   listed with its level.
7. M3 The matrix has the columns of producer guide item 14; the diagrams and
   mockups of each row match the diagrams' `' Traces:` comments and the
   mockup table; each manual-only row gives its reason.
8. M4 Every design rule, protocol statement, framing decision, ADR
   Confirmation item and requirements entry of producer guide item 7 has a row
   with its test, and every risk of item 8 has a row with its test or
   measurement.
9. M5 Every component of the design's component table is tested at a stated
   level, or the strategy says why not; each fake that a level relies on is
   checked against its adapter, or the strategy says why not; each end-to-end
   double says whether it replaces an adapter or feeds the real one.
10. M6 Determinism: fake clock and seeded random, no real waits in unit and
    integration tests, a stated way to share a fake transport and to cut or
    fail links within the design's capabilities, and a flaky-test policy.
11. M7 Accessibility checks use exactly the criterion's rule tags and run at
    every screen state a scenario reaches; the manual checks of the criterion
    are in the manual protocol.
12. M8 Automated browsers map to the supported browsers; the manual protocol
    names devices, browsers and versions, steps, and records its results in
    `manual-results.md`.
13. M9 The strategy says how Step 6 slices add their tests first, which
    levels CI runs on each push and before a release, what a release is, and
    gives any coverage target with its reason.
14. M10 Tests will cite scenario, criterion and design rule IDs as producer
    guide item 4 says, and the placement rules of item 3 agree with the
    repository map.

### Minor

15. m1 Scenario names and terms match the features and the glossary.
16. m2 The strategy, the matrix and the manual results are the files of
    producer guide item 1; any diagram is real UML.
17. m3 Each level has a CI time budget, as a target.
18. m4 Tables are in ID order and readable; links resolve; no level, tool,
    double or check is there that nothing needs.
