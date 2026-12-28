# Review: harness and CI corrections of the end-of-slice test strategy review (test-strategy)

- Date: 2026-12-28
- Reviewer: subagent, skill `test-strategy`
- Inputs: the first batch of corrections of
  `docs/reviews/platform-06-test-strategy-error-cases.md` (F1, F2, F3, F6,
  F14, F15), as `change.diff` and a frozen copy of the repository with it
  applied: `.github/workflows/ci.yml`, `CHANGELOG.md`,
  `docs/platform/05-testing/README.md` and `slices.md`,
  `scripts/check-traceability.mjs`, `tests/e2e/selection.ts`,
  `tests/e2e/steps/` (`disconnection.steps.ts`, `fixtures.ts`,
  `joining.steps.ts`, `screen-checks.ts`, `session-creation.steps.ts`). The
  producer's local end-to-end logs (one worker, per engine) were read. The
  traceability findings (F4, F5, F7, F10 to F13) and the new tests (F8, F9)
  are later batches, out of scope. Sources checked: the earlier report, the
  `test-strategy` skill, `CLAUDE.md`, `playwright.config.ts`, the features.
- Runs, in the devcontainer images, on copies of the frozen copy: Prettier
  check, type check, lint and dependency rules, and
  `node scripts/check-traceability.mjs` pass (107 rows, 93 written, 70 IDs
  cited). The two Firefox shards with `CI=1` (two workers) pass: 29 tests in
  3.6 min and 15 tests in 1.6 min; together they ran exactly the 44 tests of
  the unsharded `--list`, none twice. `@SC-26` in Firefox: limit read as
  105 000 ms, 34.4 s in its shard, 31.0 s alone. The `desktop` project: 11
  tests pass, the three examples of `@SC-37` among them.
  `@action-validator/cli` accepts `ci.yml` (and rejects a copy with a
  misspelt key). Probes on Chromium, all removed afterwards, are in the
  Evidence section. Not run: the unit, integration and adapter suites (no
  file of theirs changes), WebKit, the whole Chromium job, and CI itself.
- Verdict: accepted, with minor corrections. The six corrections do what the
  earlier findings asked and nothing in them blocks the freeze; seven minor
  findings, four of them on what the strategy now says of the change.

## Findings

| ID  | Checklist item         | Severity | Location                                                                                                                                 | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Proposed correction                                                                                                                                                                                                                                                                                                                                     |
| --- | ---------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | m3 (budget), F6        | minor    | `docs/platform/05-testing/README.md`, End-to-end harness, Time: "about 4 min each locally"                                               | The two halves are not halves of the time. Playwright cuts by number of tests, file by file: shard 1 has 29 tests (accessibility, disconnection, display-names, handshake-errors, joining), shard 2 has 15 (K3, languages, leadership, leaving, network-split, session-creation). In the producer's own Firefox log the files of shard 1 sum to 327 s and those of shard 2 to 150 s: 5.4 min and 2.5 min with one worker, not 4 and 4. Measured here with two workers: 3.6 min and 1.6 min. The aim of F6 is met (shard 1 is about 4 to 5 min in CI by the earlier ratio, under 8), but shard 1 holds every heavy file, and the cut moves when a file gains tests.                                                                                                                           | Write the measured figures (29 and 15 tests; 5.4 and 2.5 min with one worker) and that shards split by test count, so the halves are unequal. Say when shard 1 is split again (for example `--shard=x/3` once its CI time passes 6 min, the rule already given for WebKit).                                                                             |
| R2  | M1, M9 (CI table)      | minor    | `docs/platform/05-testing/README.md` line 515, row "End-to-end tests, one job per engine"; `traceability.md` ADR-0026 ("one per engine") | The CI table still says "A matrix of three jobs in parallel" and "Each job keeps its own report (`playwright-report-<engine>`)". There are four jobs, and Firefox's reports are `playwright-report-firefox-1` and `-2`. M-11 reads axe-core's incomplete results in those reports: for Firefox it now has two to read.                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Update the row: four jobs, Firefox in two shards, the two report names. Leave "one per engine" in ADR-0026's row or add "(Firefox in two shards)".                                                                                                                                                                                                      |
| R3  | M1 (harness rule), F14 | minor    | `tests/e2e/steps/session-creation.steps.ts` lines 13 to 21; README "A frame that opens anew (...) is checked as a new page"              | In "{word} creates a session with an app that accepts from {int} to {int} participants" (SC-01, SC-02) `forgetFrame` changes nothing: no check runs between `useApp` and the click on "Create a session", so the page opened anew is never checked on `sc-32-home`; the next check is `sc-04-display-name`, a new screen with or without `forgetFrame`. A mutation in which the first screen of a page opened anew does not focus its `h1` fails `@SC-12`, `@SC-25` and `@SC-26` and passes `@SC-01`. In the two other callers `createSession` checks first, so the correction works there (`@SC-12`, `@SC-26`: without the new `forgetFrame` lines the same mutation passes). The rule also holds by convention only: a fourth caller of `useApp` that forgets `forgetFrame` fails nothing. | Call `checkChangedFrames` after `forgetFrame` in that step. Better, remove the convention without a cycle: `Harness.useApp` and `Harness.reload` add the name to a set of the harness (`anew`), and `checkChangedFrames`, which receives the harness, forgets a frame it finds there; the four `forgetFrame` calls after `useApp` and `reload` then go. |
| R4  | M3 (selection), F3     | minor    | `scripts/check-traceability.mjs` lines 263 to 272; CHANGELOG "compares that project with the desktop mockup states"                      | The check goes one way: every scenario of a desktop row must be in `DESKTOP`. An ID in `DESKTOP` that no desktop row names passes (probe: `'SC-02'` added, exit 0). A row is skipped in silence when its third cell does not hold `` `desktop` `` in backticks (probe: SC-37 removed from `DESKTOP` and the cell written `desktop`, exit 0), and the check passes if it finds no desktop row at all. The strategy's own list (README line 153) is not compared (probe: SC-37 removed from `DESKTOP` and from the row, exit 0).                                                                                                                                                                                                                                                               | Compare the two sets both ways; fail when no row matches `-desktop`; match the row by its first cell alone. Optional: read the list of README line 153 too, or replace it by a pointer to `DESKTOP`.                                                                                                                                                    |
| R5  | M1 (harness rule), F14 | minor    | `tests/e2e/steps/screen-checks.ts` `look`; README "whichever of the region's text nodes it is"                                           | `look` numbers the first child of each `span` of a region, not every text node. Probe on `look`: a second `span` told again is seen (the old code missed it); text told again inside an element of the `span`, a second text node of one `span`, and a region without a `span` are not. Today each region has one `span` with one string, or none (the language switch's region, whose text always differs), so nothing is missed in the product, and no region has two `span`s: the new branch has no effect yet.                                                                                                                                                                                                                                                                           | Number every text node of the region (a `TreeWalker` with `NodeFilter.SHOW_TEXT`), which also covers the region without a `span` and is shorter; or write "the first text node of each `span`" in the strategy.                                                                                                                                         |
| R6  | m3 (figures), F6       | minor    | README, Time: "`@SC-26` 49 s in Firefox"; the end-of-slice figures                                                                       | The producer's Firefox log gives `@SC-26` 46.4 s; 48.8 s is `@SC-12`'s second example. The figures recorded (Chromium 4.3, Firefox 8.0, WebKit 4.6 min; 16.9 min) are those of the faster of two runs of the same suite on the same machine: the earlier review read 5.4, 10.5 and 7.1 min (23.0 min), and `@SC-26` 57.3 s. Nothing in this change makes a test faster, so local times vary by a quarter or more from run to run, which the paragraph does not say; `@SC-26` was 31 to 34 s here. The limit of 105 s covers all of them.                                                                                                                                                                                                                                                     | Correct 49 s to 46 s. Give both runs, or say that local times varied from 16.9 to 23.0 min between two runs and that the margins are reckoned on the slower.                                                                                                                                                                                            |
| R7  | M9 (CI), F15           | minor    | README, Time: "their CI times are read on the slice's first push"; `slices.md` section 5, "CI jobs added"                                | `slices.md` now says rightly that CI runs on `main` and on pull requests. The README still says twice that CI times are read "on the slice's first push", which starts no run. `slices.md` names "the first run of the slice's merge into `main`" as the confirmation: jobs, container and shards never run would then be proven on `main`, after the merge, where a red run blocks the deployment and breaks "CI green at each slice".                                                                                                                                                                                                                                                                                                                                                      | Use the same words in both files. Prefer a pull request for the slice, so that the first run comes before the merge (it needs the maintainer's go, as any push); say so in `slices.md`.                                                                                                                                                                 |

## Checklist

Only the items that the batch touches.

- M1 pass with R2, R3 and R5: the 15 s rule (F2) is stated and matches both
  steps (`count * 15_000` and `members.length * 15_000`; SC-12 with eight,
  180 s; SC-26, 105 s).
- M3 pass with R4: `DESKTOP` has SC-37, the strategy's list, the row
  `sc-17-session-running-desktop` and the project agree.
- M7 pass: the desktop state of SC-37 is now reached and checked (three
  tests in the `desktop` project).
- M9 pass with R7. m3 pass with R1 and R6: the end-of-slice times and slice
  4's CI time are recorded, and Firefox's job is split.
- M6 pass: nothing is retried; no wait added.
- m4 pass: Prettier check passes on every changed file.

## Evidence

- Static gate. `npm run format:check`, `npm run typecheck`, `npm run lint`
  (oxlint, dependency-cruiser, `check-dependency-rules.mjs`) and
  `node scripts/check-traceability.mjs` exit 0. The script still reports,
  without failing, 40 pairs of an ID and a file that its row does not name
  (F7, a later batch).
- F3, the new check. `'SC-37'` removed from `DESKTOP`: exit 1,
  "`sc-17-session-running-desktop` names SC-37, which DESKTOP does not
  run". SC-02 added to the row `sc-07-scanning-desktop`: exit 1, the same
  message for SC-02. The three probes of R4 exit 0. Files restored, exit 0.
- F6, the shards. `npx playwright test --project=harness-firefox
--project=criteria-firefox --list`: 44 tests. `--shard=1/2 --list`: 29;
  `--shard=2/2 --list`: 15; their union is the full list, their
  intersection empty. Run with `CI=1` (two workers): shard 1, 29 passed in
  3.6 min (219 s with the three builds); shard 2, 15 passed in 1.6 min
  (100 s). The titles that ran are the 44 of the list. Slowest tests:
  `@SC-12` example 2, 49.3 s of 180; K3, 40.7 s of 240; `@SC-26`, 34.4 s
  of 105; `@SC-28`, 25.2 s of 60. Chromium probes ran on the same machine
  (16 cores) during these runs, so the times may be a little high.
- F1. A log line after the step's `setTimeout` prints 105000 in
  `harness-firefox`; `@SC-26` alone passes in 31.0 s.
- `desktop` project: 11 passed in 27 s (SC-01, SC-06, SC-07 twice, SC-17,
  SC-34, SC-36 twice, SC-37 three times).
- `ci.yml`. `npx @action-validator/cli ci.yml` exits 0 with no error; a
  copy with `runs_on` for `runs-on` is reported. The matrix is a list of
  `include` entries only, so the two Firefox entries are two jobs. Read,
  not run: `matrix.part` and `matrix.report` are not set for Chromium and
  WebKit, and an unset property is an empty string in an expression, so the
  names are "End-to-end tests (chromium)", "(firefox 1 of 2)", "(firefox 2
  of 2)", "(webkit)" and the reports `playwright-report-chromium`,
  `-firefox-1`, `-firefox-2`, `-webkit`: four different names, as
  `upload-artifact` needs. `deploy` needs `e2e`, so it waits for the four.
  The traceability check still runs once, beside Chromium.
- F14 (a), which pages are checked as new. A log line in
  `checkChangedFrames` where the frame has no earlier look, on Chromium:
  in `@SC-26` Ana, Ben and Chloe are each checked on `sc-32-home` a second
  time after `useApp`; in `@SC-12` Ana is; in `@SC-01`, Ana's second look
  is `sc-04-display-name`, never the home screen again (R3).
- F14 (a), mutation. `ScreenHeading` changed so that the first screen of a
  page opened anew (same frame name) does not focus its `h1`: `@SC-25`
  fails ("Ben: focus on the h1 of sc-23-disconnected"), `@SC-26` and both
  examples of `@SC-12` fail ("Ana: focus on the h1 of sc-32-home"), `@SC-01`
  passes. With the `forgetFrame` lines after `useApp` removed from
  `disconnection.steps.ts` and `joining.steps.ts`, `@SC-26` and `@SC-12`
  pass under the same mutation: the correction is what detects it.
- F14 (b), `look` on built pages (a probe spec that imports `look`):
  second `span` told again `"ab#1,2"` to `"ab#1,3"`; first `span` told
  again `"ab#1,2"` to `"ab#3,2"`; whole `span` replaced `"a#1"` to `"a#2"`;
  nothing changed, same string. Not seen: text inside an element of the
  `span` (`"Benleft#1"` twice), the second text node of a `span`, a region
  without a `span` (R5).
- The checks still detect. On Chromium, unchanged code: `@SC-23`, `@SC-33`
  and the three `@SC-37` pass. `StatusMessage` changed to take the focus
  when its message changes: `@SC-23` and the three `@SC-37` fail with "Ben:
  focus kept when the status changes". The language switch changed to move
  the focus to the `h1` for good: `@SC-33` fails on
  `expect(trigger).toBeFocused()`.

## Notes

- Later batches. Nothing here makes F4, F5, F7 to F13 harder, with one
  thing to watch: the new check reads the Mockup states table by cell
  position and by the backticked `` `desktop` `` of the third cell. F13 adds
  a note to a row of that table; a note put in a new column or in the
  project cell is fine, but a reworded project cell turns the check off in
  silence (R4). F8 adds a test to Chromium's shipped project and F9 an
  integration case: neither touches Firefox's shards.
- Each shard is one more job that installs, runs `bddgen` and builds the
  three servers, two of which Firefox does not use (F15's optional remark
  stands, now twice).
- If the repository has a branch protection that requires the check
  "End-to-end tests (firefox)", that name no longer reports: the required
  checks would be the two new names. Not visible from the copy.
- Out of this batch, seen while probing `@SC-33`: a status region that
  takes the focus 20 ms after the language changes passes. The step's
  `toBeFocused` is true at once, `checkChangedFrames` is told that the step
  checked the focus, and no later change makes the hook look again. It is
  the limit that the earlier report's notes give ("the comparison is made
  once"); the code of this batch does not change it.
- The comments added after `useApp` cite K5; `useApp` sets the test app's
  limits (ADR-0029) and K5 is the reload. `forgetFrame`'s own comment speaks
  of a reload only.

## Producer's corrections

| ID  | Done                                                                                                                                                                                                                                                                                                                         |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | The Time paragraph gives the shards as measured: 29 and 15 tests, 3.6 and 1.6 min with two workers; Playwright shards by file; the first shard, or WebKit's job, is split again past 6 min in CI.                                                                                                                            |
| R2  | The CI table says four jobs, Firefox's two shards, and the four report names that M-11 reads.                                                                                                                                                                                                                                |
| R3  | The harness records the frames that open anew (`Harness.reopened`, set by `useApp`), and `checkChangedFrames` forgets them, so the rule no longer depends on each caller; the SC-01 and SC-02 step runs the checks right after `useApp`, so the reopened home screen is checked. The comments citing K5 went with the calls. |
| R4  | The check is two-way: every scenario that `DESKTOP` runs is named by a desktop mockup state, every desktop state names the `desktop` project, and the check fails when it finds no desktop state. The README's list (line 153) is the same seven scenarios.                                                                  |
| R5  | `look()` numbers every text node of a region with a `TreeWalker`.                                                                                                                                                                                                                                                            |
| R6  | 46 s for `@SC-26` in Firefox; the paragraph states the 16.9 min and the earlier 23.0 min, a third of variance between local runs.                                                                                                                                                                                            |
| R7  | "First CI run" in both places, with CI running on `main` and pull requests, not on a pushed branch. A pull request before the merge would need the maintainer's go; the merge's run on `main` confirms the jobs (`slices.md`).                                                                                               |

After the corrections: gate ok; `harness-chromium` and `desktop`, 54 passed.
