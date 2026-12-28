# Review: slice 5, step 5g, F4, the end of a resumed leader's old leadership (implementation)

- Date: 2026-12-24
- Reviewer: subagent, skill `implementation`, with `test-strategy`,
  `class-diagrams` for the changed diagrams and `project-conventions`
- Inputs: the uncommitted working tree on top of `3d6e02b`
  (`slice/platform-error-cases`): `session/action-pipeline.ts`,
  `session/leadership-runner.ts`, `session/message-router.ts`,
  `session/leadership/election.ts`, `merge-coordinator.ts`, `parts.ts`,
  `election.test.ts`, `merge-coordinator.test.ts`,
  `tests/integration/disconnection.test.ts`, `class-design-leadership`,
  `class-design-session` and `class-design-session-uses` (`.puml` and
  `.svg`), `traceability.md`, `CHANGELOG.md`; read against
  `message-protocol.md` (P-RESUME-01, -03, -04, P-ORDER-08, P-ORDER-48,
  P-KEPTFOLLOWER-01 to -03, Former leader) and the "5g: F4" rows and the
  "5g: L6" unit row of `slices.md`
- Verdict: approved with corrections

The change does what P-RESUME-03, P-RESUME-04, P-ORDER-08 and P-ORDER-48 say,
and I found no defect in the lines of the diff. The gate passes, the 946 unit
and integration tests pass, 23 of the 28 new tests and the changed one fail on
`3d6e02b`, and 32 of 46 mutants are killed. Over 600 fuzz runs, 559 converge
before and 571 after; no run that converged before stops converging.

The corrections are about what the tests do not pin, and one behaviour next to
the rule that no rule covers:

- The two conditions that keep the rule of a follower of the kept group
  (P-KEPTFOLLOWER-01) apart from the new rule have no test: both can be removed
  and the 946 tests pass (F1).
- Two new unit tests pin nothing of the change (F2).
- A pending proposal of a follower of the group that stayed is refused by the
  resumed leader and lost, in all 12 cases of the integration test when an
  action is proposed between the reload and the code read. This is also so on
  `3d6e02b`, and no rule states it: the maintainer's (F3).
- Smaller gaps, a field never read, a diagram note and comments (F4 to F8).

## Findings

| ID  | Checklist item                       | Severity | Location                                                                                                                                                                         | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Proposed correction                                                                                                                                                                                                                                                                                                                                     |
| --- | ------------------------------------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | implementation M5                    | major    | `message-router.ts` `heartbeat`, `if (above && this.leadership.resumedLeaderApplies()) return`; `leadership-runner.ts` `heartbeat`, the `leaderAbove` branch                     | Two mutants survive the 946 tests. T5: the router returns for every `Heartbeat` above its epoch, so a follower of the kept group whose part ended sends no `ResyncRequest` (P-KEPTFOLLOWER-01). R2: the runner drops `&& this.merges.resumedLeaderApplies()`, so with a merge under way the `Heartbeat` no longer reaches `leaderBeat` and the part does not end at it. Both are the line between P-RESUME-04 and P-KEPTFOLLOWER-01. The two window tests send `Heartbeat`s with the follower's own last entry, so no request is due, though one title says "while it asks for the merge's `EpochStarted` again". A probe test (a merge under way, the leader's `Heartbeat` above with a last entry beyond the follower's) gets 1 `ResyncRequest` on the working tree and 0 under T5. The older test "ends its merge at its leader's `Heartbeat`" has no merge under way at that `Heartbeat`, on `3d6e02b` too (probe: `merges.current()` undefined), so it does not cover R2. | In the first window test, make the leader's last entry differ and assert one `ResyncRequest` to the leader at the `Heartbeat` that ends the part (kills T5). Assert there too that the part ended at that `Heartbeat`, for example by the forwarded handshakes offered again or `shown().screen` (kills R2).                                            |
| F2  | implementation M5                    | minor    | `election.test.ts`, "the resumed leader answers a `ResyncRequest` sent from its saved epoch…" and "…follows that leader's `EpochStarted` naming it… with no `JoinRequest` again" | (a) The first passes with the guard of `ActionPipeline.resyncRequest` removed (mutant A1): Ben's own request, sent during `comeBack` before `sentBy(back)` starts recording, is answered with 3 entries under A1, so the request that the test sends finds nothing to send. The guard is killed by the 12 integration cases only. (b) The second passes on `3d6e02b` and under all 46 mutants.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | (a) Start `sentBy(back)` before `comeBack`, or assert that Ben's last entry is unchanged. (b) Say in the title what it guards (a regression of the returner's QR handshake), or remove it.                                                                                                                                                              |
| F3  | rule consequence (outside the diff)  | major    | `message-router.ts`, `case 'ActionRefused'`; `Replica.refused`; `disconnection.test.ts`, "A leader that reloads its page"                                                        | The change stops a follower from taking its leader's entries, log repair and `JoinRequest` in an epoch above its own, but an `ActionRefused` still counts. Probe: with `ben.logic.proposeAction('stayed')` after the reload, Ben's `ProposeAction` reaches Ana on the new link, Ana, alone under the minimum, answers `ActionRefused {reason: paused}` in epoch 2, and Ben, in epoch 1 with the app running, drops the proposal (`replica.proposals` 1 to 0). At the end every device shows `before`, `also` and never `stayed`. Seen in the 4 cases traced (2 and 3 devices, both readers); the same drop on `3d6e02b`. No rule covers it: P-FILTER-01 drops only a lower `e`, P-ORDER-08 names entries. The integration test proposes nothing after the reload, so "the app state of the group that stayed" is the state before the reload.                                                                                                                                  | The maintainer's: a rule (an `ActionRefused` of its leader sent in an epoch above its own is dropped, the proposal kept for the leader it follows next, as P-ORDER-08 does for entries), then its test. Whatever the choice, add to the integration test an action numbered by the group that stayed after its election, and assert it on every device. |
| F4  | implementation M5                    | minor    | `election.ts` `leaderAbove`; `merge-coordinator.ts` `groupSummary`, `leaderBeat`, `forget`, `armKeptPartEnded`                                                                   | Five more mutants that change behaviour survive. E15: the `ResyncRequest` carries `lastSequence: 0`. M7 and M7b: in `groupSummary`, the `resumedLeaderApplies()` condition removed, or the `return` after `leaderAbove` removed. M9: the window armed whatever `merge.view`. M10: `forget` does not clear the window. M11b: the window lasts `JOIN_RETRY` minus 1 s (the test's last `Heartbeat` inside the window comes at 3 s).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Assert the request's body in the `it.each` test; send a `Heartbeat` at `JOIN_RETRY - 1` in the window test; for M7, M9 and M10, a test each or the line removed if it is not needed (M9: say which part with a view ends at that `Heartbeat`).                                                                                                          |
| F5  | implementation M9, m1                | minor    | `election.ts`, `resumeCheck`; `leaderAbove`; `leadership-runner.ts` `epochStarted`                                                                                               | (a) `resumeCheck.leader` is written and never read (`grep -n resumeCheck election.ts`: lines 111, 239, 253, 256, 365, 366). (b) Mutants E1 (`!this.isLeader(leader)` removed), R4 (`if (ownLeader)` removed) and both together pass: `resumedLeaderApplies()` already excludes the only other caller, a merge's awaited kept leader. (c) E11: `this.resumeCheck = undefined` in the timer is equivalent, `gone` holding the leader until `settle`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | (a) Keep the timer alone, `resumeCheck : TimerId [0..1]`, and drop the `ResumeCheck` record from the diagram. (b), (c) Nothing, or keep one of the two guards.                                                                                                                                                                                          |
| F6  | implementation M8; class-diagrams M5 | minor    | `class-design-session.puml`, note of `MessageRouter`, lines 165 to 181                                                                                                           | The note still says that a participant that is not the leader forwards a `JoinRequest` to the leader it follows, that an `Entry` of the leader it follows goes to the pipeline, and that its `Heartbeat` goes to `leaderHeartbeat`. The three now have the exception of this change; only the `resyncRequest` note was updated.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | One sentence in that note: from the leader it follows in an epoch above its own, an `Entry` goes to `newerEntry`, a `Heartbeat` repairs no log while the rule applies, and a `JoinRequest` whose group shows it, or any while that leadership has ended, is forwarded to no one (P-RESUME-04, P-ORDER-08).                                              |
| F7  | implementation B2                    | minor    | `merge-coordinator.test.ts`, the changed test; `election.test.ts` titles; `slices.md` lines 1030 and 1031                                                                        | (a) The changed test now passes through `leaderAbove` (probe: "leaderAbove sends ResyncRequest", no part ended by `leaderBeat`): it is the only test in which a real kept leader answers the one `ResyncRequest` with its merge `EpochStarted`, the L6 unit row's second clause, but its title says "ends its merge" and cites SC-24 only. (b) No title cites P-ORDER-48, and the L6 row cites SC-28, which no new title does. (c) The "5g: L6" integration row (`network-split.test.ts`) is not written by this group.                                                                                                                                                                                                                                                                                                                                                                                                                                                        | (a) Retitle it with what it shows and cite P-RESUME-04. (b) Cite P-ORDER-48 where the four messages are tested. (c) Leave the L6 integration row open and say so in the commit.                                                                                                                                                                         |
| F8  | implementation m1; producer guide 15 | minor    | `message-router.ts` line 146; `election.test.ts` lines 839 to 912                                                                                                                | (a) The comment of `joinRequest` was edited without a reflow (a line of 81 characters among lines of at most 74). (b) jscpd: the three test files go from 9 clones (49 lines) to 14 (82 lines); four of the five new ones are the summary naming a partner and its arrival, written out in four tests of `election.test.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | (a) Reflow. (b) A helper, for example `mergeUnderWay(world, ana, ben, chloe, dan)` returning the saved epoch.                                                                                                                                                                                                                                           |

## Checklist results

| Item                      | Result (pass, fail, n/a) | Note                                                                                                                                                                                                                                                           |
| ------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| implementation B1         | pass                     | For what I ran (Measurements): format, type check, lint with depcruise and the dependency rules, traceability, diagrams, the 946 unit and integration tests. Not run: adapter tests, build, end-to-end; no adapter, screen or catalog changes.                 |
| implementation B2         | pass                     | Each clause of the F4 unit row and of the L6 unit row has a test, and the F4 integration row has its 12 cases; F7 for the citations. `slices.md` is unchanged and step 5g stays open.                                                                          |
| implementation B3         | pass                     | No browser API, real time or randomness in the changed code; the two timers go through the Clock port. The gate's depcruise and `check-dependency-rules.mjs` pass.                                                                                             |
| implementation B4         | n/a                      | No string added.                                                                                                                                                                                                                                               |
| implementation B5, B6     | pass                     | No dependency added; nothing secret in the diff.                                                                                                                                                                                                               |
| implementation M1         | pass                     | `leaderAbove` and `ended` sit with `leaderGone`; `ElectionLinks` and `MergeCoordinatorLinks` gain the operations that the diagram's dependency labels name.                                                                                                    |
| implementation M2, M3, M4 | n/a                      |                                                                                                                                                                                                                                                                |
| implementation M5         | fail                     | F1, F2, F4. 32 of 46 mutants killed; 14 survive, of which 4 are equivalent (F5).                                                                                                                                                                               |
| implementation M6         | pass                     | Fake clock and fake network only; no sleep, no retry. The `for` loops advance the fake clock by fixed steps.                                                                                                                                                   |
| implementation M7         | n/a                      | Nothing committed yet.                                                                                                                                                                                                                                         |
| implementation M8         | fail                     | F6. The CHANGELOG has its entry under "Fixed"; `traceability.md` lists the new tests under SC-25.                                                                                                                                                              |
| implementation M9         | fail                     | F5 (a): a field that nothing reads. No feature file changed.                                                                                                                                                                                                   |
| implementation M10        | n/a                      |                                                                                                                                                                                                                                                                |
| implementation m1         | fail                     | F8 (a). No `any`, no assertion, no `TODO` in the diff.                                                                                                                                                                                                         |
| implementation m2         | pass                     |                                                                                                                                                                                                                                                                |
| implementation m3         | pass                     | Unit and integration: 1.9 s in the image for 946 tests.                                                                                                                                                                                                        |
| test-strategy (levels)    | pass                     | The rule is tested through `SessionLogic` and its fakes at unit level, and on `FakeWorld` with the test app at integration level.                                                                                                                              |
| test-strategy (M10)       | fail                     | F7 (b).                                                                                                                                                                                                                                                        |
| class-diagrams B1         | pass                     | `npm run docs:diagrams:check`: all 32 diagrams compile, SVGs up to date. The three SVGs rendered to PNG and looked at, `class-design-leadership` whole and around `Election`, `class-design-session-uses` around `MessageRouter`.                              |
| class-diagrams B2, B3     | pass                     | `leaderAbove`, `ended`, `resumedLeaderApplies`, `clearKeptPartEnded`, `keptPartEnded` and the `e : Epoch` of `resyncRequest` match the code; the two dependency labels match `parts.ts`. `ResumeCheck` hangs under `Election` with its note; nothing overlaps. |
| class-diagrams M5         | fail                     | F6.                                                                                                                                                                                                                                                            |
| class-diagrams M7         | fail                     | F5 (a): `ResumeCheck.leader` is the session's leader, a fact already held.                                                                                                                                                                                     |
| project-conventions       | pass                     | English; files in place; `prettier --check .` passes; one changelog entry.                                                                                                                                                                                     |

## Measurements

All in the devcontainer image, on copies of `3d6e02b` ("before") and of the
working tree ("after") under
`/tmp/claude-1000/s/198089657497/scratchpad/rev-f4`. The repository was not
changed.

- **Gate.** `gate` (`prettier --check .`, type check, oxlint, depcruise,
  `check-dependency-rules.mjs`, `check-traceability.mjs`): "gate ok".
  `npm run docs:diagrams:check`: "All 32 diagram(s) compile and their SVGs are
  up to date."
- **Tests.** `runin.sh <copy> --project unit --project integration`: after,
  946 pass (50 files). 16 unit and 12 integration tests are new, one unit test
  is changed.
- **The new tests on `3d6e02b`.** The six source files put back to `HEAD`, the
  three test files kept: 24 fail, 922 pass. Failing: the 12 integration cases
  (not one session within 11 s), 11 of the 16 new unit tests, and the changed
  `merge-coordinator.test.ts` test. Passing: three "does not apply" tests, as
  they must, "one `ResyncRequest` only" (killed by 7 mutants, so pinned) and
  F2 (b).
- **Integration cases, after.** One session 5,000 ms after the code is read in
  all 12 cases (the `JoinRequest` sent again at `JOIN_RETRY` starts the
  merge), Ben leading; the bound is 11,000 ms.
- **Mutation.** 46 mutants, each against the 946 tests
  (`tools/mutate.py`, results in `mut-results.txt`, logs in `mutlogs/`).
  - Killed (32). `action-pipeline.ts`: the guard removed (A1, 12 integration
    cases, no unit test), the receiver's epoch passed (T7). Runner: the
    `Heartbeat` branch removed (R1, 16), the `EpochStarted` call removed (R3),
    `ended` always false (R5). `leaderAbove`: the epoch guard, the `gone`
    guard, the `resumeCheck` guard, the `resumedLeaderApplies` guard removed
    (E2 to E5), `raiseEpoch` removed (E7), no request (E8), a broadcast
    (E17), the wait doubled or halved (E9a, E9b), `elect` in place of
    `leaderGone` (E10), nothing at the timer (E16, 22), `ended` false (E12),
    `clearKeptPartEnded` not called in `follow` (E13), `clearResumeCheck` not
    called in `settle` (E14). Merge coordinator: the window not read (M1), the
    view clause removed (M2), its partner clause removed (M3), the
    `JoinRequest` drop removed (M4) or made for any leader (M5), the summary
    branch removed (M6), the window not armed (M8) or doubled (M11a). Router:
    the `JoinRequest` branch removed (T1), `ended` not read (T2), the entry
    guard removed (T3), the `Heartbeat` return removed (T4), the request
    forwarded as well (T6).
  - Survive, tests missing (10): T5 and R6 (the same line from both sides), R2
    (F1); E15, M7, M7b, M9, M10, M11b (F4); M3b, the view clause reduced to
    "no partner", which differs only for a merge with neither view nor
    partner, that no test builds.
  - Survive, equivalent (4): E1, R4 (and both together), E11 (F5); M12, the
    window not armed again while armed.
  - One more mutant, the guard written with `equals`, fails 50 tests of every
    kind and tells nothing; not counted.
- **Which mutants each new test kills.** From the logs: every new unit test
  but two is the only killer, or one of the killers, of at least one mutant.
  The two are those of F2.
- **Probes** (copies with `console.log` added, removed after).
  - F1: the branch that T5 changes is reached with a differing last entry in
    one integration test only ("three groups of one…", 10 times), which passes
    either way. A probe test added to `election.test.ts`: 1 `ResyncRequest` at
    the `Heartbeat` on the working tree and on `3d6e02b`, 0 under T5.
  - F2 (a): at the guard, during the test, "holds true, entriesAfter 3", twice:
    Ben's own request, then the test's.
  - F3: trace of the case "3 devices, 2000 ms, other": "ProposeAction arrives
    e 1 own e 2", "ActionRefused arrives {counter 2, reason paused} e 2 own e
    1 fromLeader true, pending before 1", "pending after 0"; final actions
    `before+also+late` on the three devices, `late` proposed after the
    election. The same "pending 1" then "pending 0" on `3d6e02b`.
- **Coverage of the changed files** (unit and integration,
  `--coverage.include='packages/core/src/session/**'`). `election.ts`:
  branches 90.75 %, lines 98.96 %; `leadership-runner.ts`: branches 97.91 %,
  the one branch never taken being `if (ownLeader)` false (F5 b);
  `message-router.ts`: branches 97.64 %; `action-pipeline.ts`: 87.43 %.
- **Fuzz, 600 runs** (`FUZZ_COUNT=200 FUZZ_SHOW=60`, seeds 1 to 200, sizes 3,
  4 and 5; outputs `fuzz-before.txt` and `fuzz-after.txt`).
  - Converge: 559 before, 571 after. 69 digests differ.
  - Converged before, not after: none.
  - Not before, converge after (12): 13/5, 21/4, 55/4, 70/4, 79/5, 90/4,
    108/4, 113/3, 121/4, 147/3, 161/4, 192/5. The class "in another epoch" (7
    runs before) is empty after.
  - Do not converge on both sides: 29 runs. Classes after: "lists a member
    disconnected" 19 (23 before), "still has a merge" 8 (8), "follows another
    leader" 2 (3).
  - Runs that do not converge and end with a device that leads and whose own
    replica lists it disconnected (`leader X` on X's line and `X-` among its
    members, `tools/selfdisc.py`): 8 of 41 before (21/4, 26/4, 27/5, 70/4,
    87/5, 113/3, 114/3, 147/3), 4 of 29 after (26/4, 27/5, 87/5, 114/3). The
    four that left all converge now.
- **Dependencies.** depcruise with the repository's configuration, in the
  gate: no violation.
- **Duplication.** `npx jscpd@4 --min-lines 5 --min-tokens 50`, not added to
  the repository, on the three test files: 9 clones (49 lines, 2.58 %) before,
  14 (82 lines, 3.6 %) after (F8).

## Notes outside the checklist

- **The answer side is not new.** A kept leader answers the one
  `ResyncRequest` of a follower that its merge `EpochStarted` names through
  `KeptBranch.resyncRequest`, which the router asks before the pipeline's new
  guard; the changed `merge-coordinator.test.ts` test shows the whole exchange
  with a real leader.
- **The wait does not look at a merge that starts meanwhile.** The timer of
  `leaderAbove` calls `leaderGone` without reading `resumedLeaderApplies()`
  again. While the wait runs, the leader's own summary in the higher epoch goes
  to `leaderAbove` and starts no merge, so I found no way to start one in that
  second, and no fuzz run shows it. Not a finding.
- **A `JoinRequest` whose group shows the leader above is dropped when the
  rule does not apply** (a merge under way): `leaderAbove` returns and the
  request is not forwarded. Its sender is that leader, so forwarding it back
  would do nothing.
- **Epochs are compared with `isOlderThan`**, never by number alone, in every
  new condition.
- **The cost of the rule in the common case.** The session is one again 5 s
  after the code is read, the time of `JOIN_RETRY`, not the 1 s of the wait:
  the first `JoinRequest` is dropped or goes nowhere by design (P-RESUME-03).
  This is within K4's 10 s.

## Corrections after this review

| Finding | Producer's action                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F1      | A new unit test builds a part decided for Ana's branch (Dan's summary reaches Ben too) and sends Ana's `Heartbeat` above the summaries' epoch with an entry beyond Ben's: Ben sends one `ResyncRequest` at once, does not elect within `JOIN_RETRY`, and elects after it. T5, R6 and R2 now fail. The window test sends one more `Heartbeat` 100 ms before the window ends.                                                                                                                                                                                                                                                                                                                                                                                                          |
| F2      | (a) The recording of Ana's messages starts before the `comeBack`, so Ben's own request at her `JoinRequest` is checked too: A1 now fails a unit test. (b) The test of a returner that follows its resumed leader's `EpochStarted` is removed: since `dropView` went (before this review), the end of that view at the followed `EpochStarted` is the existing `followed` path, not this change.                                                                                                                                                                                                                                                                                                                                                                                      |
| F3      | Not changed in this group: a rule choice, put to the maintainer with the trace. The integration cases still propose nothing after the reload until that choice.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| F4      | E15: the first test checks the request's body (the follower's last entry). M10: a test where Ben leaves within the window and joins Eve's session, whose leader then resumes: Ben sends the request and leads one `HEARTBEAT_INTERVAL` later; M10 now fails. M11b: killed by the window test's extra `Heartbeat`. M9: the `merge.view === undefined` condition is removed, the window armed whenever a `Heartbeat` ends a part: a view with a partner is a follower's part (P-KEPTFOLLOWER-01). M7 and M7b stay: an own leader's summary above the follower's epoch during its part does not occur, the part ending at that leader's first `Heartbeat` above it, and with no part the request's wait ends in the election, whose `stopsFollowing` ends any part that M7b would open. |
| F5      | `resumeCheck` becomes `resumeWait`, the timer alone; the `ResumeCheck` record leaves the diagram, its note moves to `Election`. The runner's `ownLeader` check before `leaderAbove` is removed, the election's `isLeader` check kept as the one place (E1 equivalent while the merge guard also holds). The timer's `resumeWait = undefined` stays, for clarity.                                                                                                                                                                                                                                                                                                                                                                                                                     |
| F6      | The `MessageRouter` note in `class-design-session.puml` states the `JoinRequest`, `Entry` and `Heartbeat` exceptions.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| F7      | The `merge-coordinator.test.ts` test is renamed (SC-24, SC-25, P-RESUME-04) here and in `traceability.md`; the first test's title cites P-ORDER-48. The "5g: L6" integration row stays open.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| F8      | The comment reflowed. A `benInAnasMerge` helper and an `anaBeat` helper remove the repeated setup: jscpd on the three test files gives 9 clones again.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

After the corrections: 947 tests pass, gate ok, diagrams up to date; of the reviewer's surviving mutants T5, R2, R6, E15, M10, M11b and A1 now fail, M7, M7b and E1 survive as above.
