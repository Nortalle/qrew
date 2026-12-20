---
name: implementation
description: >-
  Plans, writes and reviews the Step 6 implementation of the platform or an
  app, one vertical slice at a time with TDD: the slice plan, the code and its
  tests, CI, and the matrix rows marked written. Contains a producer guide and
  a reviewer checklist. Use it when starting Step 6 or a slice, before writing
  production code, and to review a slice. Triggers: "Step 6", "implement",
  "vertical slice", "walking skeleton", "TDD", "write the code", "review the
  slice", "étape 6", "implémenter", "tranche verticale", "squelette", "écris
  le code", "relis la tranche".
---

# Implementation

Step 6 turns the frozen documents of a scope into working code, one vertical
slice at a time. A slice crosses every layer that its rows need, from the
screen down to the domain, with its tests written first. The slice plan and
each slice are deliverables of the working loop in `CLAUDE.md`: produced,
reviewed, shown, validated, frozen. A slice is finished when CI is green on
`main`. The rows to build come from the traceability matrix and the test
strategy in `docs/<scope>/05-testing/`; the components, ports, classes and
rules from the Step 4 design and the message protocol; the screens from the
Step 3 mockups; the tools from the ADRs; layout, naming, commits and the ADR
rule from the `project-conventions` skill.

## Producer guide

1. **The slice plan, a deliverable of its own.** Before the first slice,
   write `docs/<scope>/05-testing/slices.md`, have it reviewed (report
   `<scope>-06-implementation-plan.md`), show it, and commit it on `main` once
   the maintainer validates it. The slices follow `CLAUDE.md`: the walking
   skeleton, then the local game, the QR connection, the networked game and
   the error cases. For the platform, whose test app stands in for a game,
   they are the walking skeleton, the local session (one device), the QR
   connection, the networked session and the error cases. One section per
   slice gives: its goal in one sentence; the matrix rows it marks written,
   with their automated tests; the CI jobs it adds; the ADR Confirmation
   items and consequences that name Step 6 or the walking skeleton and that
   it meets; the choices it settles; the manual items it makes possible; and
   its status (planned, in progress, done). Every automated test that the
   matrix plans belongs to exactly one slice; the rows checked in another
   scope (for example K7, K8) or by hand only are listed as such. The plan
   also says how phones reach a slice for the manual items (the site deployed
   from `main`). The strategy's TDD section points to the plan. A change to
   the plan goes through the same loop.
2. **The walking skeleton.** The thinnest path through every layer and every
   stage of the pipeline: the scope's own workspaces (for the platform,
   `packages/core`, `packages/sdk`, `packages/ui-kit`, `apps/shell` and
   `apps/test-app`, ADR-0029; each app's workspace comes with that app's
   steps); the screens that its
   scenario reaches, with their English and French catalogs; the build and
   the offline cache; the harness running that scenario; the shipped-build
   checks that the strategy gives it (K2, the real link); every CI job of the
   strategy, even with few tests; and the deployment workflow. It settles
   what the ADRs leave to it (for example React's size against the offline
   cache, ADR-0011; `install-strategy=linked`, ADR-0003; where the browsers
   are installed, ADR-0026) and records each choice where that ADR says, in
   the strategy's Browser adapters section, or in a new ADR.
3. **Branch and commits.** Each slice is built on a local branch
   `slice/<scope>-<slice>` from `main`. Commits are small, follow the
   Conventional Commits of `project-conventions`, and hold a test with the
   code that makes it pass. Each commit passes the type check, the lint and
   the tests of the levels it touches.
4. **TDD, row by row.** Take the slice's rows in plan order. For each: write
   the test of the row's main level first (the scenario's steps, the
   integration test, the criterion's check) and see it fail for the expected
   reason; add the unit tests under it; write the least code that passes;
   refactor with the tests green; in the same commit, mark the row written in
   the matrix with the real file and test names. Tests cite their IDs as the
   strategy says. Production code comes only after a failing test, except
   configuration and wiring (build, CI, composition root), which the build
   and end-to-end checks cover.
5. **Architecture.** Code follows the design: the component folders, the port
   interfaces and their operations, the class, operation and message names of
   the design class diagrams and the message protocol, the design rules. The
   domain, the protocol, the session logic, the ports and the test fakes use
   no browser API; the domain and the protocol use no time or randomness
   except through their arguments; only the composition root creates
   adapters. Each component respects the "Never depends on" column of the
   design's component table, which dependency-cruiser checks (ADR-0024,
   DR-13). When the code needs something that the design, a scenario or a
   mockup lacks or contradicts, stop the slice: write the correction with its
   skill (`architecture-and-adr`, `class-diagrams`, `sequence-diagrams`,
   `state-diagrams`, `gherkin-scenarios`, `mockups`), have it reviewed, show
   it, and wait for the maintainer's go before any code relies on it; then
   commit it on the slice branch with its report.
6. **Dependencies and commands.** Every new runtime dependency and every new
   build, test or CI tool has an accepted ADR; propose one first if it is
   missing. Helper libraries within a chosen tool need none
   (`project-conventions` section 6). Versions are exact (`save-exact`) and
   the lockfile is committed. Every `npm`, `npx` and tool command runs in the
   devcontainer (ADR-0006): in a devcontainer session, or in its image, built
   with `docker build --platform linux/amd64 -t qrew-devcontainer:local .devcontainer`
   (again after any change to the Dockerfile) and run as the host user, for
   example
   `docker run --rm --platform linux/amd64 --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD":/w -w /w qrew-devcontainer:local npm ci`.
7. **TypeScript.** The shared configuration of ADR-0022, `strict` on. No
   `any`; no non-null assertion or type assertion without a comment that says
   why it holds. ES modules; named exports, except where a tool requires a
   default export (for example `vite.config.ts`); one responsibility per
   module; kebab-case file names. Value objects are immutable (`readonly`). A
   domain command that refuses returns the refusal with its reason, as the
   design says, rather than throwing. Comments say why, not what; no
   commented-out code; no `TODO`: an open point goes to the maintainer.
8. **User interface.** Each screen state follows its mockup: elements and
   their order, texts, focus order, announcements and the React Aria
   component that the annotation names. Before using a React Aria component,
   read its page, through the React Aria MCP server when it is installed
   (`get_react_aria_page`), otherwise on react-aria.adobe.com, and start from
   its styled Tailwind example, copied into `packages/ui-kit` (ADR-0012).
   Check each new UI kit component against WCAG 2.2 AA when it is added:
   contrast, focus visible, target size, labels (ADR-0012). Each screen's
   root element carries `data-screen` with its mockup state's name. No text
   in the code: every string comes from the Paraglide catalogs, added in
   English and French together (ADR-0017, K9). Tailwind CSS v4, no runtime
   styling (ADR-0013). Layouts are phone first; desktop states follow the
   desktop mockups.
9. **Tests.** As the strategy says: placement and naming, levels, the
   harness, the fakes in `packages/core/src/testing` and their contract
   suites, the fake clock and seeded random, no sleep, no retry. A test
   asserts what its scenario's Then steps or its row say, never less. Step
   definitions reuse the feature's wording; a feature file changes only
   through the `gherkin-scenarios` skill.
10. **CI and deployment.** A slice adds the CI jobs that the plan gives it
    and keeps each job's time budget in view; a job over budget is stated in
    the strategy with its measured time. Each new `uses:` line in a workflow
    names a version tag and is recorded in `actions.lock` with
    `gh actions-lock` (ADR-0009), in a devcontainer session or with the
    maintainer when the extension needs their GitHub sign-in. The deployment
    workflow follows ADR-0020. Enabling GitHub Pages, any repository setting
    and any custom domain are done by the maintainer, or with their explicit
    go; the domain never appears in the repository.
11. **Docs in step.** In the same slice: the matrix (status, real files and
    test names), the slice's status in `slices.md`, the design or the
    protocol where a value is tuned (for example the timing values, DR-07),
    the test folders' READMEs, and `CHANGELOG.md` ("Unreleased", "Added" for
    what a user or a developer can now do). Any other change to the strategy
    (budgets, engines, tools) goes through the `test-strategy` skill, as item
    5 says for the design.
12. **Ready for review.** Every row that the plan gives the slice is written
    and passes, and every check passes in the devcontainer: format, diagrams,
    type check, lint, unit, integration and adapter tests, build, end-to-end
    tests except those against the deployed site, and the strategy's
    scripts. Each new screen state has a screenshot from the harness, kept in
    the ignored `test-results/` folder or the scratch folder, never
    committed.
13. **Presentation.** Show the maintainer what the slice now does, the rows
    marked written, the screenshots next to their mockups, as images, the
    check results, any document corrected, and the reviewer's proposed
    corrections.
14. **Freeze.** Once the maintainer validates: commit the corrections and the
    review report on the slice branch; if `main` moved, rebase the branch on
    it and run every check again; merge with `git merge --ff-only`; with the
    maintainer's go, push `main` and watch CI, and for the walking skeleton
    the deployment and the K2 test against the deployed site. The slice is
    done when CI is green on `main`. A red run is fixed through the same loop
    before the next slice starts. The manual items that the slice makes
    possible run on the deployed site when a risk asks for it, otherwise on
    the next release candidate, and their results go to `manual-results.md`
    as the strategy says.
15. **Just enough.** No code, abstraction, option, dependency or test double
    that no row of the slice needs. The SDK stays minimal; it is frozen only
    after the second tiny app proves it (K7).

## Reviewer checklist

### Slice plan

Read `slices.md`, the matrix, the strategy, `CLAUDE.md` and the Confirmation
sections of the ADRs. Answer each item pass, fail or n/a.

1. P1 Blocking. Every automated test that the matrix plans is in exactly one
   slice, and every other row is listed as checked in another scope or by
   hand only.
2. P2 Major. Each slice has the fields of producer guide item 1, the slices
   follow `CLAUDE.md`'s order, and the walking skeleton holds what item 2
   lists.
3. P3 Major. Each ADR Confirmation item or consequence that names Step 6 or
   the walking skeleton is given to a slice, and the plan says how phones
   reach a slice for the manual items.
4. P4 Minor. The strategy's TDD section points to the plan, and the slice
   names agree between them.

### Slice

Read the slice's diff (`git diff main...slice/<scope>-<slice>`) and its
commits, `slices.md`, the matrix and the strategy, the design (components,
ports, design classes, design rules), the message protocol, the glossary, the
`project-conventions` skill, the mockups of the screen states that the slice
reaches, the features of its scenarios, and the ADRs it relies on. Run every
check in the devcontainer, on the slice's last commit. Run the harness, take a
screenshot of each screen state that the slice reaches, and compare it with
its mockup's SVG. Break code and check out older commits only in a temporary
`git worktree`, after `npm ci` there; the main working tree stays clean.
Answer each item pass, fail or n/a.

#### Blocking

5. B1 Every check of producer guide item 12 passes in the devcontainer; the
   workflows define the jobs that the plan gives this slice; `actions.lock`
   lists every `uses:` line of the workflows.
6. B2 Every row that `slices.md` gives the slice is marked written, with every
   automated test that the matrix lists for it, each citing the row's ID, at
   its level, and asserting the outcomes of its Then steps or the row's check.
7. B3 The domain, the protocol, the session logic, the ports and the test
   fakes use no browser API; only the composition root creates adapters; each
   component respects the "Never depends on" column of the design's component
   table.
8. B4 No user-facing string is outside the catalogs, and every key exists in
   English and French.
9. B5 Every new runtime dependency and every new build, test or CI tool has an
   accepted ADR (helper libraries within a chosen tool excepted); every
   dependency is pinned to an exact version in the committed lockfile.
10. B6 The diff holds no secret, credential, personal data or custom domain.

#### Major

11. M1 Names and folders match the design (components, ports and operations,
    classes, messages, constants), or the design was corrected as producer
    guide item 5 says.
12. M2 Each screen state reached matches its mockup (elements, order, texts,
    focus order, announcements, React Aria component), has its `data-screen`
    attribute, and passes axe-core with exactly K10's tags.
13. M3 Each new UI component meets WCAG 2.2 AA on contrast, focus visible,
    target size and labels, and no component uses runtime styling (ADRs 0012,
    0013).
14. M4 Each ADR Confirmation item or consequence that `slices.md` gives this
    slice is met, and each choice that it leaves to the slice is recorded.
15. M5 Tests would fail without the code they cover: for at least three rows,
    break the code under test, check that a test fails, then discard the
    change.
16. M6 Determinism: no real time, network, camera or randomness in unit and
    integration tests; no sleep; no retry.
17. M7 Commits follow `project-conventions`, are small, and hold each test
    with its code; the first commit and one in the middle pass the type check
    and their tests when checked out.
18. M8 Docs are in step (producer guide item 11); every correction of the
    design, a scenario, a mockup or the strategy went through its skill, has
    its review report, and had the maintainer's go before code relied on it.
19. M9 No feature file changed outside the `gherkin-scenarios` skill; no
    feature outside the scope's framing; no code that no row of the slice
    needs.
20. M10 The manual items that the slice makes possible are listed in
    `slices.md`.

#### Minor

21. m1 TypeScript follows every rule of producer guide item 7.
22. m2 Names come from the glossary and the design.
23. m3 Each CI job's time in the devcontainer is within its budget, or the
    strategy states the measured time.
