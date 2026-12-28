# Review, round 2: one test toolkit for the session logic tests (test-strategy, implementation)

- Date: 2026-12-24
- Reviewer: subagent, skills `test-strategy` and `implementation`, with
  `project-conventions`
- Inputs: the uncommitted working tree of branch
  `slice/platform-error-cases` on top of `ee972fd` (`git diff`: 22 files,
  454 insertions, 905 deletions, and three new files,
  `packages/core/src/testing/session-queries.ts`, `envelopes.ts` and
  `scenarios.ts`), with the producer's corrections of round 1
  (`platform-06-test-toolkit.md`, findings F1 to F7). The corrections were
  read as the difference between the tree that round 1 reviewed (kept in the
  scratchpad) and the working tree: 22 files.
- Verdict: approved with corrections

The corrections keep the step behaviour-preserving. The same 811 tests with
the same titles pass, the coverage of the production code is the same file
for file, a seeded convergence run gives the same 42 failures with the same
traces, and of 1306 mutants of the production code none is detected before
and missed after. Six of the seven findings of round 1 are closed; F2 and F7
each leave a small remainder (N2). The corrections bring one measurable
loss of strength, in the Given of the integration leadership and leaving
tests (N1), and two small points in `sessionWith` (N3, N4). No blocking or
major finding.

## What was run

Every command ran in the devcontainer image. "Before" is a `git archive HEAD`
extract of `ee972fd` with the generated Paraglide catalogs copied in,
"after" a copy of the working tree, both on the repository's `node_modules`.
No production file differs between the two
(`diff -rq` of `packages/core/src` without the tests and `testing/`: empty),
so one list of mutants applies to both.

| Check                                                                                                                               | Before (`ee972fd`)                                                                                                  | After (working tree)                                                                                      | Producer's figure                                |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Gate (`gate`: Prettier, type check, lint and dependency rules, traceability), in the repository                                     | not run                                                                                                             | `gate ok`                                                                                                 | confirmed                                        |
| `vitest run --project unit --project integration`, JSON reporter                                                                    | `numTotalTests: 811, numPassedTests: 811, numFailedTests: 0`                                                        | `numTotalTests: 811, numPassedTests: 811, numFailedTests: 0`                                              | confirmed                                        |
| Test titles: sorted `file > full name [status]`, `cmp` and `sha256sum`                                                              | 811 lines, 811 distinct, `4ddc02f2…35848d42`                                                                        | 811 lines, 811 distinct, `4ddc02f2…35848d42`: identical                                                   | confirmed (see the first note)                   |
| Coverage of `packages/core/src/**`, tests and `testing/` excluded, both projects, `json-summary`                                    | lines 2462/2478, statements 2910/3002, functions 654/657, branches 2004/2119, 49 files                              | the same four pairs, 49 files; files whose figures differ: `[]`                                           | confirmed                                        |
| `jscpd@4.3.0 --min-lines 4 packages/core/src/session packages/core/src/testing tests/integration`                                   | `Found 57 exact clones with 424(4.59%) duplicated lines in 48 (2 formats) files`                                    | `Found 46 exact clones with 312(3.39%) duplicated lines in 51 (2 formats) files`                          | confirmed                                        |
| Top-level names defined in more than one test or toolkit file of those three folders (script)                                       | 27 names, 51 surplus definitions                                                                                    | 7 names, 8 surplus; 6 and 7 without `kinds`                                                               | confirmed (see the second note)                  |
| Scratch fuzz harness, 200 seeds times 3, 4 and 5 devices; at `ee972fd` with its `join`, `read` and `code` in place of the toolkit's | `FUZZ: 42 failures, 0 slow, of 600`; failed seeds `sha256` `bde9aa45…`; classes and traces, 1147 lines, `446b7fe3…` | `FUZZ: 42 failures, 0 slow, of 600`; `bde9aa45…`; 1147 lines, `446b7fe3…`: `cmp` finds no difference      | confirmed (see the third note)                   |
| Mutants of the production code, the session and integration tests run for each (next section)                                       | 804 detected, 210 survived, 292 without an end                                                                      | the same 804, 210 and 292; detected before and missed after: 0                                            | none given                                       |
| Probe: every identifier a device gives a message, and every `newId`, written to a file during the 811 tests (scratch copy)          | not run                                                                                                             | devices: 22,475 identifiers, 1 to 1,073,741,824; `newId`: 117, 2,130,706,433 to 2,130,706,526; in both: 0 | F7's range confirmed                             |
| Probe: in round 1's tree, `arrives` fails when its `name` is not `device.transport.name`, and writes the name; unit and integration | n/a                                                                                                                 | 811 passed, 93 calls (Ana 28, Ben 36, Chloe 24, Dan 4, Eve 1), no mismatch                                | confirmed (the producer ran the unit suite: 738) |
| Probe: open links per device right after the joins and one `HEARTBEAT_INTERVAL` later, 3, 4 and 8 devices, at `ee972fd`             | `2,2,2`, `3,3,3,3`, `7,…,7` at both moments; the clock goes from 0 to 1000                                          | n/a                                                                                                       | none given                                       |

Notes on the producer's figures:

- Titles: with the catalogs in the "before" copy, the three
  `apps/shell/src/i18n/language.test.ts` tests load, and the two lists are
  the same 811 lines; no exception is left.
- Duplicate names: the seventh name is `kinds`, in
  `testing/contracts/transport.contract.ts` and
  `tests/integration/network-split.test.ts`, two different things; the
  producer's six are `anasSession`, `hold`, `leads`, `names` (three files),
  `namesOf` and `twoDevices`, which round 1 judged (its section on what is
  left).
- Fuzz: the saved output of the run "before the step"
  (`fuzz-base.txt` in the scratchpad) is cut after its thirtieth seed (435
  bytes against 608), so it does not show "the same seed list" by itself.
  The run above was made again on both trees and compares the whole output.

### Mutants: did a test lose strength?

1244 mutants made by script over the 18 production files of
`packages/core/src/session` and `packages/core/src/domain` (a condition
negated, a call statement removed, `&&` and `||` swapped, `===` and `!==`
swapped where the line is not already negated, a boundary moved, `+ 1` to
`+ 2`, and round 1's 10 hand mutants), then 62 timing mutants (each use of
`HEARTBEAT_INTERVAL`, `SILENCE_TIMEOUT`, `ELECTION_WAIT`, `ENTRIES_WAIT`,
`JOIN_RETRY`, `LEAVE_GRACE`, `LINK_OPEN_TIMEOUT` and `LINK_SILENCE` in the
four runners 500 ms longer and shorter, and each constant halved and
half as long again). For each mutant, on each tree:
`vitest run packages/core/src/session tests/integration --project unit --project integration`,
and the list of failing tests kept.

| File                                                   | Mutants | Detected before and after | Survived before and after | No end within the limit, before and after | Detected before, missed after |
| ------------------------------------------------------ | ------- | ------------------------- | ------------------------- | ----------------------------------------- | ----------------------------- |
| `session-logic.ts`                                     | 191     | 138                       | 12                        | 41                                        | 0                             |
| `leadership-runner.ts`                                 | 442     | 263                       | 103                       | 76                                        | 0                             |
| `action-pipeline.ts`                                   | 125     | 74                        | 19                        | 32                                        | 0                             |
| `handshake-runner.ts`                                  | 245     | 164                       | 30                        | 51                                        | 0                             |
| `mesh-runner.ts`                                       | 105     | 49                        | 4                         | 52                                        | 0                             |
| 13 other files (the domain, the smaller session files) | 136     | 73                        | 23                        | 40                                        | 0                             |
| Timing mutants (4 runners, `constants.ts`)             | 62      | 43                        | 19                        | 0                                         | 0                             |
| Total                                                  | 1306    | 804                       | 210                       | 292                                       | 0                             |

No mutant changes class either way. The 292 runs without an end are the
same mutants on both sides: the run was killed after 20 s (30 s for the
first 127). Forty of them, drawn at random, ran again alone with 60 s: all
forty were killed again on both trees, and the first one after 150 s. They
are loops that never end, which a CI run would show as a failure on both
sides; they give no list of tests to compare.

The list of failing tests differs for 17 mutants, all detected on both
sides; the 14 of the first batch gave the same lists when run again alone.

| Mutants                                                                                                                                    | Failing tests before → after | What differs                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `action-pipeline.ts:230`, the leader's `this.mesh.broadcast({ t: 'Entry', … })` removed                                                    | 83 → 59                      | The 23 tests of `tests/integration/leadership.test.ts` and SC-29 of `leaving.test.ts` fail before and pass after (N1). 54 unit tests, 4 of `joining.test.ts` and 1 of `app-contract.test.ts` fail on both sides.         |
| `action-pipeline.ts:247` and `:252` (a follower's diverged log), `session-logic.ts:379` and `:488` (a follower drops its leader's `Entry`) | 101 → 95, 55 → 51, 100 → 94  | 4 to 6 tests of the Failover group of `tests/integration/leadership.test.ts` fail before only (N1).                                                                                                                      |
| `leadership-runner.ts:1073`, two mutants                                                                                                   | 65 → 64, 52 → 49             | 1 and 3 tests of the same group fail before only (N1).                                                                                                                                                                   |
| `leadership-runner.ts:315`, `:321`, `:328`, `:341` (twice), a `GroupSummary` taken from the wrong sender                                   | 162 or 163 → 172 or 173      | 10 more tests fail after: 3 of `app-contract.test.ts` and 7 of `tests/integration/leadership.test.ts`. Stronger.                                                                                                         |
| `session-logic.ts:378`                                                                                                                     | 196 → 197                    | One more test of `app-contract.test.ts` fails after.                                                                                                                                                                     |
| Round 1's hand mutant, the devices' identifiers in 1,000,001 to 1,000,050 (`mesh-runner.ts:490`)                                           | 13 → 9                       | Four tests of the unit `leadership.test.ts` failed before only because a crafted identifier met a device's. None does now, and the `resync.test.ts` test that round 1 saw fail after and not before no longer fails: F7. |
| Timing: the first heartbeat 500 ms later and earlier (`mesh-runner.ts:124`)                                                                | 13 → 15, 3 → 5               | Two more K4 tests fail after.                                                                                                                                                                                            |
| Timing: the next heartbeats 500 ms later (`mesh-runner.ts:324`)                                                                            | 11 → 8                       | Three tests of the Failover group fail before only (N1).                                                                                                                                                                 |

On the four points the task names:

- The `HEARTBEAT_INTERVAL` now in the Given of `joinedInThatOrder` and of
  the leaving test: no mutant escapes, but for 8 of the 1306 mutants
  between 1 and 24 of these tests stop failing. Finding N1. The interval
  does not change the links (the probe shows the full mesh right after the
  joins at `ee972fd` already); it moves the clock from 0 to 1000 and lets
  one heartbeat pass, which repairs a follower that missed an entry.
- The fourth device, Dan, in `session-logic.test.ts` and `resync.test.ts`:
  `threeDevices` already made Dan at `ee972fd`; for `resync.test.ts` he is
  new and stays on the home screen. No mutant's list differs in
  `resync.test.ts` or `session-logic.test.ts` except the identifier mutant
  above. One test now makes a second Dan (N3).
- The strict `codes` in `session-logic.test.ts`: 10 uses, two of them
  `expect(codes(…)).toEqual([])` (lines 250 and 386), which the former
  lenient copy also passed for a device that showed nothing. Stronger; no
  test changed its result.
- The identifier range: the probe above (0 shared identifier, more than a
  thousand million between the two ranges) and the hand mutant (13 → 9).

## Round 1's findings

| ID  | State                 | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F1  | closed, with N1       | `sessionWith` and `NAMES` are in `scenarios.ts` and exported; 81 calls (56 in `leadership.test.ts`, 15 in `resync.test.ts`, 10 in `session-logic.test.ts`); `threeDevices`, `session`, `participants` and the body of `joinedInThatOrder` are gone, the last two on `testAppSession` with the refused actions. `leadership.test.ts` defines 22 names at its top level (41 at `ee972fd`, 24 in round 1).                                                                                          |
| F2  | closed but one point  | `session-logic.test.ts` imports `comeBackLinked`, `sessionWith`, `split` and `codes`, and keeps none of its copies; `app-adapter.test.ts` imports `fail`; the integration `join` is gone (the toolkit's `joinThrough` in its place); no hand-written `carryAgain` loop is left in `network-split.test.ts`; `isSmaller` is in `session-queries.ts`, its two copies gone; `shownIdOf` is in `devices.ts`. Left: `followers.test.ts` keeps `deliver` with its `name` argument, now on `newId` (N2). |
| F3  | closed                | No name has two meanings any more: the script finds `sessionOf`, `comeBack` and `cutOff` defined once each; `testAppSession` and `comeBackLinked` are the new names.                                                                                                                                                                                                                                                                                                                             |
| F4  | closed                | The Test fakes row of the design and the Unit and Integration rows of the strategy name the toolkit, its four files, that only tests import it, and that `tests/integration/devices.ts` gives its devices the test app. `gate ok` (Prettier and the dependency rules included).                                                                                                                                                                                                                  |
| F5  | closed                | `deviceIn` and `reloadIn` share the private `running`; jscpd reports no clone in `testing/` outside `fake-network.test.ts`. `joinThrough` uses `fragmentOf`. `arrives` has no `name` argument (63 calls; the probe shows that the two were always equal). `leadership.test.ts:958` uses `fragmentOf`. `devices.ts` imports `@qrew/core` once. `joinThrough` still plays the camera itself rather than call `read`, which needs the world: no matter.                                             |
| F6  | closed                | `follows` reads `idOf(leader)`, which fails the test when the leader is in no session.                                                                                                                                                                                                                                                                                                                                                                                                           |
| F7  | closed but two places | `newId` counts from 2^31 − 2^24, and the comment says why; probe and mutant above. Two crafted identifiers of `forwarded-handshake.test.ts` are still written by hand inside the devices' range (N2).                                                                                                                                                                                                                                                                                            |

## Findings

| ID  | Checklist item                                                 | Severity | Location                                                                                                                                               | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Proposed correction                                                                                                                                                                                                                                                                                |
| --- | -------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N1  | implementation 9 (a test asserts never less); correction of F1 | minor    | `tests/integration/devices.ts:86`; `tests/integration/leadership.test.ts:26-38`; `tests/integration/leaving.test.ts:13-16`                             | `joinedInThatOrder` and SC-29 checked that every member lists the names right after the joins. `testAppSession` now passes one `HEARTBEAT_INTERVAL` first, and a heartbeat repairs a follower that missed the entry. With the leader's broadcast of an `Entry` removed (`action-pipeline.ts:230`), the 23 tests of `tests/integration/leadership.test.ts` and SC-29 failed at `ee972fd` and all pass now, SC-17 included; six more mutants lose 1 to 6 of these tests. Every one of these mutants is still detected elsewhere (59 tests for the first, 5 of them integration tests), so nothing escapes; what is lost is the check itself, in the two files that had it. | Check before the wait: in `testAppSession`, fail when a device does not list the `count` names, then pass the interval. Every integration test built on it then has the check, which is more than before. Or keep `joinedInThatOrder` and SC-29 without the interval and say why in their comment. |
| N2  | round 1, F2 and F7; test-strategy M6 (determinism)             | minor    | `packages/core/src/session/forwarded-handshake.test.ts:631`, `:693`; `followers.test.ts:17-32`; `resync.test.ts:23-28`, `:142`, `:247`, `:293`, `:326` | Two crafted messages keep identifiers written by hand, 3,000,000 and 3,000,001, inside the range from which a device draws its first identifier (1 to 2^30), which F7 was about; the three others of that file now use `newId`. `followers.test.ts` keeps `deliver`, with the `name` argument that `arrives` just lost, and `resync.test.ts` builds the same envelope by hand five times (`entryFromAna` and four in the tests): they are `arrives` with another signature.                                                                                                                                                                                              | `newId()` at the two lines of `forwarded-handshake.test.ts`. `arrives` in `followers.test.ts` (its four calls name a member as sender) and for `entryFromAna`; the other four of `resync.test.ts` can wait for step 8 if said so.                                                                  |
| N3  | test-strategy M6 (determinism); correction of F1               | minor    | `packages/core/src/session/resync.test.ts:284-286`                                                                                                     | `sessionWith(3)` now makes a fourth device, Dan (seed 4), and the test "a message of another session" still makes its own `deviceIn(world, 'Dan', 4, …)`: two transports named Dan in one `FakeNetwork`, whose operations (`openLinks`, `drop`, `silence`, `reload`) find a device by its name. Harmless today, neither Dan has a link when the test reads one; a trap for the next edit of that test.                                                                                                                                                                                                                                                                   | `const { world, ana, ben, dan } = await sessionWith(3);` and drop the local `deviceIn`; the `MemoryStorage` and `deviceIn` imports of the file may then go.                                                                                                                                        |
| N4  | implementation 15 (just enough); 7 (comments)                  | minor    | `packages/core/src/testing/scenarios.ts:19-27`, `:43`; `session-logic.test.ts` (10 calls)                                                              | `sessionWith(count, apps)`: the ten calls that pass `apps` pass `[app]`, and `app` is `listApp` under another name (`listApp as app`), which is the default. No test needs the parameter. Its comment says "Ana's session of these apps", but `sessionOf` always creates the session of `listApp.id`: with a list that does not hold the list app, no session would start.                                                                                                                                                                                                                                                                                               | Remove the parameter and write `sessionWith(3)` in `session-logic.test.ts`; add it back, with the app to create, when `qr-handshake.test.ts` comes to the toolkit (step 9).                                                                                                                        |

## Checklist results

Only the items that the corrections touch; the others stand as in round 1.

| Item                                                                               | Result            |
| ---------------------------------------------------------------------------------- | ----------------- |
| implementation 7: one responsibility per function, comments say what the code does | pass, with N4     |
| implementation 9: a refactoring changes no behaviour; a test asserts never less    | pass, with N1     |
| implementation 15: just enough                                                     | pass, with N4     |
| implementation M8: the documents follow in the same step                           | pass (F4 closed)  |
| test-strategy M6: determinism (seeds, FakeClock, no shared state between tests)    | pass, with N2, N3 |
| project-conventions: naming, one name per meaning, English, report format          | pass (F3 closed)  |
| project-conventions: dependency direction (`gate`)                                 | pass              |

## Notes

- `shownIdOf` (`tests/integration/devices.ts`) and the toolkit's `encodedId`
  give the same string: a probe test on four devices of `testAppSession`
  passes `expect(devices.map(shownIdOf)).toEqual(devices.map(encodedId))`.
  Round 1 asked for the integration copy under its own name, and reading the
  identifier from the view fits tests that work from the Session API down;
  one sentence in its comment naming `encodedId` would tell the next reader
  that the two agree.
- `SC-17, K3 … with 8 participants` and `SC-12 … at most 8 participants`
  ran into the 5 s limit of a test once more when the suite ran beside
  sixteen other containers, as round 1 noted for the first; neither does on
  a free machine.
- The mutant runs of this round were first started on sixteen containers,
  which overloaded the machine; that run was stopped and its results thrown
  away. The figures above come from a second start (three, then five
  containers a tree), and the 14 mutants whose lists differ were run again
  alone.
- Working files are in the session's scratchpad (`rev-s3b`); nothing in the
  repository but this report. The probes were made in copies there.

## Corrections after this review

Written by the producer after the review; checked by tool runs, not reviewed again.

| Finding | Correction                                                                                                                                                                                                     | Evidence                                                                                                                                                                                                                   |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N1      | `testAppSession` fails the test when a device does not list every name right after the joins, before the heartbeat interval passes; its comment says so.                                                       | With the leader's `Entry` broadcast removed (`action-pipeline.ts:230`), the 23 tests of `tests/integration/leadership.test.ts` fail again (53 of 73 integration tests fail). The seven smaller mutants were not run again. |
| N2      | `forwarded-handshake.test.ts` takes `newId()` for its two hand-written identifiers. `followers.test.ts` `deliver` and `resync.test.ts` `entryFromAna` go, with the four inline envelopes; they call `arrives`. | `gate ok`; 811 tests pass.                                                                                                                                                                                                 |
| N3      | SC-24 of `resync.test.ts` uses the `dan` that `sessionWith` returns.                                                                                                                                           | 811 tests pass.                                                                                                                                                                                                            |
| N4      | `sessionWith` loses its `apps` parameter; its comment says the list app.                                                                                                                                       | 811 tests pass.                                                                                                                                                                                                            |
| Note    | `shownIdOf`'s comment names `encodedId`.                                                                                                                                                                       | —                                                                                                                                                                                                                          |

After the corrections: jscpd (same command) `Found 45 exact clones with 308(3.36%) duplicated lines in 51 (2 formats) files`; the names defined in more than one file stay 7, with 8 surplus definitions; the fuzz harness gives `FUZZ: 42 failures, 0 slow, of 600`, with the same failed seeds as before the step.
