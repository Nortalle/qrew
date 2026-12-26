# Review: slice 5, step 5g, L7, the member readmitted at its `Heartbeat` with a log that diverged, and the catching-up exclusion ended at a merge `Snapshot` (implementation)

- Date: 2026-12-25
- Reviewer: subagent, skill `implementation`, with `test-strategy`,
  `class-diagrams` for the changed diagram and `project-conventions`
- Inputs: the uncommitted working tree on top of `8a0b719`
  (`slice/platform-error-cases`): `session/leadership/catch-up.ts` (the new
  `adoptedMerge`), `merge-coordinator.ts` (`mergeSnapshot`), `parts.ts`,
  `merge-coordinator.test.ts` (the test "a follower of the kept group whose
  later merge is decided against its own branch"),
  `tests/integration/disconnection.test.ts` (the `it.each` "the member
  readmitted at its `Heartbeat` with a log that diverged", 2 cases),
  `message-protocol.md` (P-NEVERLEFT-05, P-CATCH-03),
  `class-design-leadership` (`.puml` and `.svg`), `slices.md` (the two rows
  "5g: L7"), `traceability.md`, `CHANGELOG.md`; read against P-NEVERLEFT-01
  to P-NEVERLEFT-06, P-CATCH-01 to P-CATCH-04, P-REPEAT-03, SC-28 and the
  first note outside the checklist of
  `platform-06-5g-kept-follower-dropped.md`
- Verdict: approved with corrections; F1 (the rule's other half, "never a
  source", has no test that can fail, which predates this change) is major;
  F2 asks the maintainer to confirm two rule texts

The code does what the two changed rules say in the cases that the tests
walk. The gate passes, the 32 diagrams are up to date, the 1039 unit and
integration tests pass, and the 600 fuzz runs give the same 600 digests on
`8a0b719` and on the working tree (588 converge, the same 12 fail). The new
unit test fails on the source of `8a0b719` and passes now; the two
integration cases pass on both, as the brief says. Of my 8 mutants of the
changed lines, 2 are killed and 6 survive: 1 is equivalent, 5 show that
nothing pins the exclusion itself (F1, F3).

The answers to the brief's questions:

- **P-NEVERLEFT-05: wording, not behaviour.** The two integration cases pass
  on the source of `8a0b719` (`m2` run: 509 of 510, the only failure the new
  unit test). The sentence of `8a0b719` ("its resync, which tells
  `actionsLost`") was false for the case written: probe L shows Ben in phase
  `awaitsSnapshot` until Chloe's `Snapshot`, then `actionsDiscarded`. Both
  messages are reachable as the new sentence says: `actionsDiscarded` in
  probe L, `actionsLost` in probe B. The text still fixes which of two
  messages a person reads, so the maintainer should see it (F2). I recommend
  keeping it: the device did lose its actions to a merge, and
  `message-protocol.md:2533` already treats `actionsLost` there as a defect.
- **The device in both summaries awaits no merge `Snapshot` and is told
  `actionsLost`.** Probe B: Chloe, in both summaries with an action of her
  own in the branch not kept, is in phase `inBoth` until she follows the kept
  leader's `EpochStarted` (+5 s), has no merge from then on, and the
  `Snapshot` that answers her resync (+7.5 s) tells `actionsLost`. So of the
  three devices that the rule lists, only the first is in "any other"; the
  sentence does not say which is which (F4).
- **The integration test goes through P-NEVERLEFT-02, not through a merge.**
  Probe L, after the restore: +1000 ms Chloe numbers `participant-rejoined`
  for Ben, with no merge under way on her and no `GroupSummary`,
  `GroupSeen` or `JoinRequest` from anyone; +5000 ms Ben's `ResyncRequest`
  and Chloe's `Snapshot`. Mutant I1 (no readmission at the `Heartbeat`) fails
  both cases; mutant I2 (the `Snapshot` never taken as the merge's) fails
  the Ben case. What repairs Ben is the `ResyncRequest` of his merge, sent
  each `JOIN_RETRY` (step 4), not one sent at the entry: he keeps the entry
  aside. The test waits exactly as long as that takes (F5).
- **Clearing at the merge `Snapshot` removes no exclusion that the rule
  needs, as far as I could test.** From the adoption the device holds the
  kept leader's log, and the members excluded are those of the other branch
  of an earlier merge: in probe U they are the kept leader and her follower.
  A repeat's or a late `Snapshot` does not reach the call: the router gives
  `mergeSnapshot` a `Snapshot` only while the merge is decided, and the call
  comes after the three guards. A shadow copy of the exclusion kept as
  `8a0b719` keeps it, in an instrumented fuzz copy, never chose another
  source in 3000 runs. Clearing earlier would be wrong (at the decision, at
  an abandon: the device then still holds its own branch), and nothing
  tests that (F3). I found no other place where it should go: after the
  decision against its own branch the device starts no catching up until
  the merge ends, and `KeptBranch.forget` is the leaving device's.
  A device in both summaries, and any device repaired by a resync, still
  keeps an earlier exclusion until its former leader's `Heartbeat` (F6).
- **The unit test's set-up is faithful, and proves the request, not the
  log.** Mutants X1 and X2 fail it. Probe U reaches the same case with the
  real Dan, hidden, holding an action that Ben missed: on the working tree
  Ben asks Dan and both end with the action; on the source of `8a0b719` Ben
  asks nobody, the action is gone on both, and Dan is told `actionsLost`
  when it was his. The test asserts only the `EntriesRequest` (F7).
- **Fuzz reach.** `adoptedMerge` runs 10288 times in 3000 runs, 9 of them
  with an exclusion set (2 in seeds 1 to 200), and none changes a source.

## Findings

| ID  | Checklist item                            | Severity                   | Location                                                                                    | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Proposed correction                                                                                                                                                                                                                                                                                                                                               |
| --- | ----------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | implementation M5; test-strategy M4       | major, predates the change | `merge-coordinator.test.ts:282` to `:295`; `catch-up.ts:69` to `:71`, `:209`                | Mutant X8 (`exclude()` stores nothing: no exclusion ever) passes the 510 tests. The older test of P-CATCH-03 asserts "no `EntriesRequest`" after an `EpochAck` that arrives too late: probe O2 shows Chloe going from `follower` to `leader` in one instant (+4000 ms), never `catchingUp`, naming nobody, so the acknowledgement injected at `:290` changes nothing with or without the exclusion. The new test proves that the exclusion ends; nothing proves that it holds before. This is not caused by the change, but the change adds a sentence to a rule whose first half no test protects.                                                                                                    | Make the first half of the older test reach `catchingUp` with Dan named, as the new test does (Dan's `Away`, then his `Heartbeat`s naming the leader), and assert it before the `EpochAck`; check that X8 then fails. Or add that as a first assertion of the new test, before the second meeting: probe U's state after the first meeting has the exclusion set. |
| F2  | implementation M8                         | major, the maintainer's go | `message-protocol.md:642` to `:645`, `:685` to `:687`                                       | Two rule texts change in a slice deliverable. P-NEVERLEFT-05 now states which message a person reads; it matches the code of `8a0b719` (no behaviour change, see the summary). P-CATCH-03's sentence is a behaviour change: probe U, an action kept where `8a0b719` lost it. Both are sound in my probes, but producer guide item 5 asks for the maintainer's go before code relies on a design correction.                                                                                                                                                                                                                                                                                            | Show the maintainer the two sentences with probes L, B and U. No change of text needed beyond F4.                                                                                                                                                                                                                                                                 |
| F3  | implementation M5                         | minor                      | `merge-coordinator.ts:573`; `catch-up.ts:93`                                                | Four mutants that clear the exclusion too early or too often pass the 510 tests: X3 (cleared before the guards of `mergeSnapshot`, so at a `Snapshot` that is not adopted), X4 (also at the decision against its own branch), X5 (also at the decision in both summaries), X7 (also at any abandon). After an abandon the device keeps its own log, so the exclusion is still the rule's. X6 (the call moved to the end of `mergeSnapshot`) is equivalent. All follow from F1: no test can see an exclusion that is missing.                                                                                                                                                                           | Once F1 is fixed, one case: a device decided against its own branch whose merge is abandoned (its own leader's newer `EpochStarted`, `letsFollow`) still takes no source among the members excluded. If no reachable set-up is found, say so in the row.                                                                                                          |
| F4  | implementation M8; architecture-and-adr   | minor                      | `message-protocol.md:642` to `:650`                                                         | The new sentence splits the devices in two ("still awaits its merge `Snapshot`", "any other"); the list that follows names three devices without saying where each falls. Measured: the hidden device whose merge `Snapshot` was lost and the device whose merge record went are the first (probe L, one device is both); the device in both summaries is the second (probe B). The paragraph's opening also says that the member "sends `ResyncRequest`" on the entry: the awaiting device keeps the entry aside and is repaired by its merge's next `ResyncRequest`, up to `JOIN_RETRY` later (probe L: readmitted at +1000 ms, repaired at +5000 ms, listed connected with its old log in between). | Say in the list which device is told which message, and that the awaiting device's request is the one of step 4, within `JOIN_RETRY`.                                                                                                                                                                                                                             |
| F5  | implementation M6; test-strategy M6       | minor                      | `tests/integration/disconnection.test.ts:419`                                               | The test waits `5 * HEARTBEAT_INTERVAL` = 5000 ms after the restore; probe L at a 50 ms grain shows the `ResyncRequest` and the `Snapshot` at +5000 ms exactly. The fake clock makes it deterministic, but any change of a wait earlier in the test, or of the phase of the `JOIN_RETRY` timer, fails it for a reason that is not the row's.                                                                                                                                                                                                                                                                                                                                                           | Wait `JOIN_RETRY + 2 * HEARTBEAT_INTERVAL`, which names the cause.                                                                                                                                                                                                                                                                                                |
| F6  | implementation M1                         | minor (rule wording)       | `message-protocol.md:685` to `:687`; `action-pipeline.ts:353`; `merge-coordinator.ts:516`   | The rule now ends the exclusion for "a device that adopts a later merge's `Snapshot`". A device that reaches a later merge's kept branch another way keeps it: in both summaries (it follows the `EpochStarted`, then resyncs, probe B) or by any resync (`pipeline.resync`). It is the state that the earlier review noted, for these paths. It ends at the former leader's `Heartbeat`, and the fuzz never shows it choosing a source (0 of 44 consultations with an exclusion set).                                                                                                                                                                                                                 | Keep the code. Either say in P-CATCH-03 that only the merge `Snapshot` ends it early, or note the two paths in the choices section. Not worth code without a probe that loses an action.                                                                                                                                                                          |
| F7  | implementation B2; test-strategy M4       | minor                      | `merge-coordinator.test.ts:315` to `:353`; `CHANGELOG.md:1411` to `:1413`; `slices.md:1029` | The changelog says "it takes the longest log among them"; the test asserts that Ben sends `EntriesRequest` to Dan, on an injected `EpochAck` of sequence 99 that no device holds. Probe U shows the outcome with real devices in about the same number of lines. The loop `while (!follows(ben, ben))` at `:339` has no bound: a mutant that prevents the election hangs the test instead of failing it.                                                                                                                                                                                                                                                                                               | Either keep the test and say "asks" in the row, or use probe U's set-up (Dan hidden, an `Entry` of Chloe's dropped to Ben) and assert Ben's and Dan's logs. Bound the loop.                                                                                                                                                                                       |
| F8  | project-conventions M1; implementation B2 | minor                      | `slices.md:1029`                                                                            | The unit row is labelled "5g: L7". It is not L7: it is the row that `platform-06-5g-kept-follower-dropped.md` raised, and its rule is P-CATCH-03.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Label it "5g: P-CATCH-03".                                                                                                                                                                                                                                                                                                                                        |
| F9  | implementation m1                         | minor                      | `merge-coordinator.test.ts:316` to `:323`                                                   | jscpd: 16 clones on the two test files, 13 on `8a0b719`. The 3 new ones are the first lines of the new unit test (`sessionWith(4)`, `split`, `pass`, `proposeAction`, `settle`, `carryAgain`), the same as at `:417`, `:621`, `:684` and `:718`. None in the new integration test.                                                                                                                                                                                                                                                                                                                                                                                                                     | A helper in `testing/scenarios.ts` for "two groups of two, an action by Ben, the groups meet", when the file is next touched.                                                                                                                                                                                                                                     |
| F10 | test-strategy M4                          | information                | the fuzz harness                                                                            | The fuzz does not exercise the exclusion at all: in 3000 runs, 19223 choices of a source, 44 with an exclusion set, and in none does the exclusion, or its end at the merge `Snapshot`, change the source chosen. The identical digests therefore say nothing for or against the change.                                                                                                                                                                                                                                                                                                                                                                                                               | None for this row.                                                                                                                                                                                                                                                                                                                                                |

## Checklist results

| Item                    | Result (pass, fail, n/a) | Note                                                                                                                                                                                |
| ----------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| implementation B1       | pass                     | For what I ran (Measurements): format, type check, lint with the dependency rules, traceability, diagrams, the 1039 unit and integration tests. Not run: adapter tests, build, e2e. |
| implementation B2       | pass                     | Both rows have their tests, citing their scenarios and rules; `traceability.md` lists both titles. Outcome less proven than stated: F7.                                             |
| implementation B3       | pass                     | No browser API; the dependency rules pass in the gate; `parts.ts` gives the coordinator `exclude` and `adoptedMerge` only.                                                          |
| implementation B4       | n/a                      | No string added.                                                                                                                                                                    |
| implementation B5       | pass                     | No dependency added.                                                                                                                                                                |
| implementation B6       | pass                     | Nothing of that kind in the diff.                                                                                                                                                   |
| implementation M1       | pass                     | `adoptedMerge` is in the class diagram and in the dependency label; the rule's reach: F6.                                                                                           |
| implementation M2, M3   | n/a                      | No screen or component changed.                                                                                                                                                     |
| implementation M4       | n/a                      | No ADR item for this row.                                                                                                                                                           |
| implementation M5       | fail                     | X1, X2 killed by the new unit test; I1, I2 fail the integration cases. X8 and X3, X4, X5, X7 survive: F1, F3.                                                                       |
| implementation M6       | pass                     | Fake clock and fake network only. A wait with no margin: F5; an unbounded loop: F7.                                                                                                 |
| implementation M7       | n/a                      | Not committed yet.                                                                                                                                                                  |
| implementation M8       | fail                     | The docs are in step with the code. Two rule texts changed without their own review or the maintainer's go: F2; their wording: F4.                                                  |
| implementation M9       | pass                     | No feature file changed; the two lines of code are what the unit row needs.                                                                                                         |
| implementation M10      | n/a                      | No manual item.                                                                                                                                                                     |
| implementation m1       | pass                     | Type check and lint pass. Clones: F9.                                                                                                                                               |
| implementation m2       | pass                     | `adoptedMerge` reads as the event it is, next to `heardFrom`.                                                                                                                       |
| implementation m3       | n/a                      | CI not run.                                                                                                                                                                         |
| test-strategy B3        | pass                     | Unit test on the session logic with its fakes; integration test on four devices with the test app.                                                                                  |
| test-strategy M4        | fail                     | P-CATCH-03's exclusion has a row whose test cannot fail: F1.                                                                                                                        |
| test-strategy M6        | pass                     | See implementation M6.                                                                                                                                                              |
| test-strategy M10       | pass                     | Both titles start with their scenario IDs and name their rules.                                                                                                                     |
| class-diagrams B1       | pass                     | `docs:diagrams:check`: 32 diagrams compile, SVGs up to date. I rendered `class-design-leadership.svg` to PNG and read it.                                                           |
| class-diagrams B2, B3   | pass                     | `CatchUp` shows `adoptedMerge() : void`; the dependency `MergeCoordinator ..> CatchUp` reads "exclude, adoptedMerge", as `parts.ts`.                                                |
| class-diagrams M2 to M5 | pass                     | Nothing else changed; `excluded : Outsiders [0..1]` and its composition are as before.                                                                                              |
| class-diagrams m2       | pass                     | The new label sits beside its arrow, between `CatchUp` and `MergeCoordinator`, clear of the others.                                                                                 |
| project-conventions B1  | pass                     | English throughout.                                                                                                                                                                 |
| project-conventions B3  | pass                     | See class-diagrams B1.                                                                                                                                                              |
| project-conventions B5b | pass                     | See test-strategy M10.                                                                                                                                                              |
| project-conventions M1  | fail                     | The unit row's label: F8.                                                                                                                                                           |
| project-conventions M5  | pass                     | One entry for the visible change (P-CATCH-03); the rewording of P-NEVERLEFT-05 changes nothing visible.                                                                             |
| project-conventions m3  | pass                     | `prettier --check .` passes in the gate.                                                                                                                                            |

## Measurements

All commands ran in the devcontainer image (`dr`, `runin.sh`), tests in copies
of the repository under the session's scratchpad (`rl7/`); the repository's
`git status` is the same before and after.

| What                     | Command                                                                                                                                                                                                                                             | Result                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Static gate              | `gate` in the repository                                                                                                                                                                                                                            | `gate ok`                                                                                                                                                                                                                                                                                                                                                                  |
| Diagrams                 | `dr npm run docs:diagrams:check`                                                                                                                                                                                                                    | "All 32 diagram(s) compile and their SVGs are up to date."                                                                                                                                                                                                                                                                                                                 |
| Tests                    | `runin.sh <copy>`                                                                                                                                                                                                                                   | 1039 passed; the browser projects cannot launch in a copy (no browsers), 3 unhandled errors from them                                                                                                                                                                                                                                                                      |
| New tests on `8a0b719`   | copy with `catch-up.ts`, `merge-coordinator.ts`, `parts.ts` from `git show HEAD:`; `runin.sh <copy> packages/core/src/session/ tests/integration/`                                                                                                  | 509 of 510: the new unit test fails (`expected [] to deeply equal [ <Dan> ]`); the two integration cases pass                                                                                                                                                                                                                                                              |
| Mutants, changed lines   | a script in the manner of `k7/mut2.py`, one mutant at a time, `runin.sh <copy> packages/core/src/session/ tests/integration/`                                                                                                                       | X1 (no call) 1 failed; X2 (`adoptedMerge` keeps) 1 failed; X3 (cleared before the guards) 510 passed; X4 (also at the decision against its own branch) 510 passed; X5 (also at the decision in both summaries) 510 passed; X6 (call at the end of `mergeSnapshot`) 510 passed, equivalent; X7 (also at any abandon) 510 passed; X8 (`exclude()` stores nothing) 510 passed |
| Mutants, the test's path | the same script                                                                                                                                                                                                                                     | I1 (`memberBeat` readmits nobody) 23 failed, both L7 cases among them; I2 (router never calls `mergeSnapshot`) 47 failed, the Ben case among them; I3 (the leader answers a member listed disconnected with its `Snapshot`) 1 failed, in `resync.test.ts`, the L7 cases pass                                                                                               |
| Fuzz, seeds 1 to 200     | `FUZZ_COUNT=200 FUZZ_SHOW=60 runin.sh <copy> tests/integration/zz-trace.test.ts`, on a copy of the working tree and on a copy with every changed file from `8a0b719`                                                                                | 588 of 600 on both; the 600 `DIGEST` lines identical (`diff`); the 12 failures are seeds 8, 27, 40, 60, 64, 66, 81, 101, 107, 123, 135, 173, all "Ana lists a member disconnected"                                                                                                                                                                                         |
| Fuzz reach               | a copy with prints in `catch-up.ts` (each `exclude`, each `adoptedMerge` with the exclusion's state, each choice of a source compared with a shadow exclusion kept as `8a0b719` and with none); seeds 1 to 200, then `FUZZ_FROM=201 FUZZ_COUNT=800` | Seeds 1 to 200 (digests equal to the uninstrumented run): `adoptedMerge` 1530 times, 2 with an exclusion set; 3285 choices, 13 with an exclusion set. Seeds 201 to 1000 (2347 of 2400 converge): 8758 and 7; 15938 and 31. In the 3000 runs no choice differs from the shadow's, and none differs from the choice with no exclusion                                        |
| Probe L                  | a test file in `tests/integration/` of a copy: the L7 test with the merge phase, the leader's merge state and every message but `Heartbeat` and `LinkState` printed after the restore, at 250 ms and at 50 ms                                       | Before the restore: Ben `awaitsSnapshot`, listed disconnected, following Chloe. +1000 ms Chloe to all: `Entry participant-rejoined`, Chloe not merging. +5000 ms Ben to Chloe: `ResyncRequest`; Chloe to Ben: `Snapshot`; Ben's merge ended. Nothing else sent. Ben's messages: `actionsDiscarded` with his action, none with Ana's                                        |
| Probe B                  | a test file next to `merge-coordinator.test.ts`: the set-up of `kept-branch.test.ts:378` with an action by Chloe numbered by Ana while Ben leads epoch 3                                                                                            | Chloe `inBoth` with `by Chloe`; +5 s follows Ben, no merge; +7.5 s her log is Ben's; Ben sent `EpochStarted` then `Snapshot` to Ana and Chloe; Chloe's messages hold `actionsLost`, Ana's none. The same on the source of `8a0b719`                                                                                                                                        |
| Probe U                  | the same file: the new unit test's steps, then an `Entry` of Chloe's dropped to Ben, Dan hidden, Ana and Chloe silenced, no message injected; an action by Chloe, then by Dan; on both sources                                                      | Working tree: Ben's exclusion `none` after the second meeting; `EntriesRequest` to Dan; Ben and Dan end at `11@6` with the last action. `8a0b719`: exclusion `leader Ana above e2 members Chloe+Dan` throughout; no `EntriesRequest`; both end at `10@6` without it; Dan's messages hold `actionsLost` when the action was his                                             |
| Probes O, O2             | the same file: the older test `:282` with Chloe's role printed each 50 ms                                                                                                                                                                           | Chloe `follower` until +4000 ms, then `leader` in epoch 5 with nobody named; never `catchingUp`; the `EpochAck` arrives with the role `leader`                                                                                                                                                                                                                             |
| jscpd                    | `dr npx --yes jscpd --min-lines 5 --min-tokens 50 packages/core/src/session/leadership/merge-coordinator.test.ts tests/integration/disconnection.test.ts`, on both copies                                                                           | 16 clones (4.88 % of lines); 13 on `8a0b719`; the 3 new ones at `merge-coordinator.test.ts:316` to `:323`                                                                                                                                                                                                                                                                  |
| Class diagram            | `inkscape --export-type=png` of `class-design-leadership.svg`, whole and cropped around `CatchUp`                                                                                                                                                   | `adoptedMerge() : void` in `CatchUp`; "exclude, adoptedMerge" on the dependency from `MergeCoordinator`                                                                                                                                                                                                                                                                    |

jscpd is not a tool of the repository; adding it to CI would need an ADR. I
propose none here.

## Notes outside the checklist

- Between its readmission and its repair the awaiting device is listed
  connected by everyone while its own screen still shows its discarded
  branch, for up to `JOIN_RETRY` (4 s in probe L). The rule could have the
  kept leader send its `Snapshot` at the readmission; I do not propose it
  for this row.
- The 12 fuzz runs that do not converge all end with a follower of a leader
  that no longer leads ("Ana lists a member disconnected"); they are the
  same on `8a0b719` and are not touched by this change.
- I did not build the case of three groups, where the members excluded by
  the first merge are in neither group of the second. There the device that
  adopts the second merge's `Snapshot` holds neither their branch nor its
  former one, as any member of the kept group, which never excluded them:
  the exclusion of `8a0b719` would protect it only by accident, and only
  until its former leader's next `Heartbeat`.

## Corrections after this review

By the producer, on 2026-12-25.

- F2: the maintainer validated both rule texts, P-CATCH-03's new sentence
  and P-NEVERLEFT-05's rewording.
- F1, F3: the older P-CATCH-03 test now reaches `catchingUp` with Dan
  named, through a shared helper `ackedByAwayDan` that the new test uses
  too. The mutant where `exclude()` stores nothing (X0) now fails it; X1 and
  X2 are still killed. The mutant that clears the exclusion before the
  guards of `mergeSnapshot` (X3) survives: it needs a `Snapshot` of the
  awaited kept leader in an epoch not above both summaries', which no test
  builds. The mutants that clear at the decisions or at an abandon were not
  rerun.
- F4: P-NEVERLEFT-05 says which device gets which message, and that the
  device still awaiting its merge `Snapshot` keeps the entry aside and is
  repaired by its `JOIN_RETRY` `ResyncRequest`.
- F5: the integration test waits `JOIN_RETRY + 2 * HEARTBEAT_INTERVAL`
  after the restore.
- F6: P-CATCH-03 says that a device joining a later kept branch without its
  `Snapshot` keeps the earlier exclusion until its former leader's
  `Heartbeat`.
- F7: the loop is bounded (40 beats, then asserted); the `CHANGELOG` entry
  says that the device asks that member for its entries. The test still
  proves the request, not the log.
- F8: the unit row is labelled "5g: P-CATCH-03".
- F9: the set-up of the two exclusion tests is shared (`ackedByAwayDan`);
  jscpd now finds 10 clones in `merge-coordinator.test.ts`.
- F10: information, no change.
- Measured after the corrections: gate ok; 1039 tests pass.
