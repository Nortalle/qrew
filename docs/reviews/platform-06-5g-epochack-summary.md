# Review: slice 5, step 5g, P-SUMMARY-17, a member's `EpochAck` counts as its `Heartbeat` in its leader's summary (implementation)

- Date: 2026-12-26
- Reviewer: subagent, skill `implementation`, with `architecture-and-adr`
  (message protocol), `class-diagrams` for the two changed diagrams and
  `project-conventions`
- Inputs: a copy of the working tree with the change applied (its
  `git diff` is identical to the patch `change.diff`): `message-protocol.md`
  (P-SUMMARY-17, the Group summary `members` row, the entry added to the
  choices), `session/leadership/group-meeting.ts` (`acknowledged`),
  `session/leadership-runner.ts` (`epochAck`), `group-meeting.test.ts`
  (describe "a follower that has just followed a merge"),
  `tests/integration/network-split.test.ts` (the `it.each` grid "SC-27,
  SC-28: %i devices, every link carrying nothing…"), `class-design-leadership`
  and `class-tobe-leadership` (`.puml` and `.svg`), `slices.md`,
  `traceability.md`, `CHANGELOG.md`; read against P-BOTH-03, P-PAIR-10 to
  P-PAIR-12, P-NEVERLEFT-02, P-VANISH-11, P-CATCH-02, F2's entry in the
  choices, `message-router.ts`, `election.ts`, `merge-coordinator.ts`,
  `catch-up.ts`
- Verdict: changes required. F1 is blocking: `npm test`, the command of
  `ci.yml`, fails on the change, because the new 8-device case runs past
  vitest's 5 s timeout under coverage. F2 is major (the code counts an
  `EpochAck` of any epoch from any sender, the rule says a member's
  `EpochAck` of the leader's epoch). F3 to F5 are minor

The rule does what the maintainer decided, and every number of the author
holds. With the call in `epochAck` removed, the epoch rises by 2, 5, 9, 13
and 21 for 3, 4, 5, 6 and 8 devices and eight devices take 22 to 23 s; with
it, the rise is exactly N − 1 and eight devices take 9 to 10 s. I shifted
the starts (six outages, ten heartbeat phases, 7 devices added, 360 runs):
the rise is N − 1 in every run. The fuzz gives 588 of 600 ok with and
without the change, the same 12 seeds failing. The option not taken fails
exactly the two convergence tests that the choices entry names.

I found no case in which a member that really acknowledged the leader's
epoch leads to a wrong decision: its next `Heartbeat` replaces the synthetic
one, `ownGroup` still asks for `status === 'connected'` and `mesh.isHeard`
(a member silent for `SILENCE_TIMEOUT` after its `EpochAck` is left out,
probe P3), and a synthetic `Heartbeat` that survives a change of the
leader's epoch still names this leader. The weak point is which `EpochAck`
is counted (F2).

## Findings

| ID  | Checklist item                     | Severity | Location                                                                                                     | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Proposed correction                                                                                                                                                                                                                                                                                                                                            |
| --- | ---------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | implementation B1, m3              | blocking | `tests/integration/network-split.test.ts:1052` to `:1089` (the 8-device case); `.github/workflows/ci.yml:74` | The 8-device case (15 runs) takes 4.3 to 5.0 s of real time without coverage and about 10 s with it, against vitest's default timeout of 5000 ms; no timeout is set. `vitest run --coverage --project unit --project integration` (the first half of `npm test`, which CI runs) failed 2 of 2 times on the unchanged copy: `TestTimeoutError: Test timed out in 5000ms`, 1 failed, 1083 passed. Without coverage it passed at 4341 ms and 4962 ms: 38 ms of margin. The fake clock is not at fault; the cost is 15 sessions of 8 devices.                                                                                                                                                                                                                                                                                                                                                                                           | Give the `it.each` an explicit timeout as its third argument (with `30_000` the coverage run passes: 1084 passed, the case at 10 023 ms), or lighten the 8-device case (one outage, five phases). State the measured time if the integration job nears its budget.                                                                                             |
| F2  | implementation M1; architecture A6 | major    | `group-meeting.ts:93` to `:100`; `leadership-runner.ts:217`; `message-router.ts:112`; P-SUMMARY-17           | The rule says "a member's `EpochAck` of its epoch". The code reads neither the envelope's epoch nor membership: `epochAck(from, body)` gets no `e`, and `acknowledged` stores a `Heartbeat` in the leader's current epoch for any sender. Probe P1b: Dan's real `EpochAck` dropped, an `EpochAck` with envelope epoch 1 (not Chloe's epoch) arrives: Chloe's summary lists Dan (without it: Chloe alone, P1a). Probe P4: an `EpochAck` from an identifier that is no member gives it a `Heartbeat` following Ana, and `followsSince` then drops it as a live leader (P-PAIR-10, F5) until its next `Heartbeat`. Before the change an `EpochAck` outside catching up did nothing; now a late one can list, for up to one `HEARTBEAT_INTERVAL`, a member whose last `Heartbeat` names another leader. Not only in theory: the strict variant changes the digest of 2 of the 600 fuzz runs (seeds 106 n 4 and 164 n 3), both still ok. | Pass the envelope's `e` to `epochAck` and `acknowledged`; return unless `e.number === epoch.number` and `election.isMember(sender)`. With that variant the 1084 tests, the grid and the unit test pass, both probes show the stale and the outsider `EpochAck` ignored, and the fuzz stays at 588 of 600. Add a unit test for an `EpochAck` of an older epoch. |
| F3  | implementation M5                  | minor    | `group-meeting.ts:95`, `:98`; `group-meeting.test.ts:135`                                                    | Two of the rule's three clauses are pinned by no test. Without the guard "unless it already holds one of that epoch or a later one" (line 98 removed) the 1084 tests pass (given a 60 s timeout for the grid; with the default the only failure is F1's timeout). Without the leader guard (line 95 reduced to `replica === undefined`) the 1085 tests pass. The call itself and the direction of the guard are pinned (M1 and M4 fail the unit test and the grid for 4 to 8 devices).                                                                                                                                                                                                                                                                                                                                                                                                                                              | Add to the unit test: a member whose `Heartbeat` in the leader's epoch names another live leader, followed by its `EpochAck`, stays out of the summary; an `EpochAck` that reaches a device that does not lead keeps nothing.                                                                                                                                  |
| F4  | architecture A6, A10               | minor    | `message-protocol.md:961` (P-SUMMARY-17), `:245` (`EpochAck` row), `:2697` (choices title)                   | P-SUMMARY-17 says the `EpochAck` counts "as that member's `Heartbeat` naming it in that epoch", without a scope. Read literally it would also readmit a member listed disconnected (P-NEVERLEFT-02) and carry a last entry; the code does neither (`epochAck` calls `acknowledged` and `catchUp.epochAck` only). The choices title and the `members` row say "in its leader's summary", but the kept `Heartbeat` also feeds P-PAIR-10 and F5 (`followsSince`, probe P4), P-PAIR-12 (`namedAsLeader`), P-VANISH-11 (`lastEpochOf`) and the members named after an abandon (`namesAsLeader`). The `EpochAck` row of the message table still says only "See Catching up".                                                                                                                                                                                                                                                              | Scope the rule in one sentence: it stands for the member's last `Heartbeat` (leader and epoch, no `merging`, no last entry) wherever a rule reads that last `Heartbeat`, and readmits nobody (P-NEVERLEFT-02). Cite P-SUMMARY-17 in the `EpochAck` row's receiver column.                                                                                      |
| F5  | implementation B2                  | minor    | `network-split.test.ts:1052`; `slices.md:1015`                                                               | The grid's 3-device case cannot fail for this rule (rise 2 before and after), and its time bound (33 s for 8 devices) is three times the measured 10 s, so only the epoch bound pins P-SUMMARY-17; the 23 s before the change was inside the bound too. The title and the `slices.md` row are otherwise exact.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Keep as is, or drop the 3-device case from this grid if F1 is fixed by lightening it. No change needed to the bound, which is F2's (P-PAIR-11).                                                                                                                                                                                                                |

## Checklist results

| Item                      | Result | Note                                                                                                                                                                                                                                 |
| ------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| implementation B1         | fail   | F1. `gate` ok (prettier, `tsc`, oxlint type-aware, depcruise, `check-traceability.mjs`); `docs:diagrams:check`: 32 diagrams, SVGs up to date; unit and integration without coverage: 1084 passed; with coverage: 1 failed.           |
| implementation B2         | pass   | Both rows of `slices.md` and the `traceability.md` line name the real tests; both cite SC-28 and P-SUMMARY-17. F5.                                                                                                                   |
| implementation B3, B5, B6 | pass   | No browser API, no dependency, no secret.                                                                                                                                                                                            |
| implementation B4         | n/a    | No string.                                                                                                                                                                                                                           |
| implementation M1         | fail   | F2. Names match the diagrams (`acknowledged(sender : ParticipantId) : void`).                                                                                                                                                        |
| implementation M5         | pass   | Call removed: unit test fails (`expected [ {…} ] to deeply equal [ …, … ]`), grid fails for 4, 5, 6, 8 devices (7 > 5, 11 > 6, 15 > 7, 23 > 9), as the author says. Guards: F3.                                                      |
| implementation M6         | pass   | Fake clock, no sleep, no retry. Real-time margin: F1.                                                                                                                                                                                |
| implementation M8         | pass   | Protocol, `slices.md`, `traceability.md`, `CHANGELOG.md` (Fixed) in step; the CHANGELOG's 21, 7, 23 s and 10 s are measured below.                                                                                                   |
| implementation M9, m1, m2 | pass   | One method, one call, no `any`, no assertion.                                                                                                                                                                                        |
| architecture A6           | fail   | F2, F4. No message changes; `PROTOCOL_VERSION` stays 2, rightly.                                                                                                                                                                     |
| architecture A10          | pass   | P-SUMMARY-17 is new, unique, defined once, cited by the `members` row and the choices; `check-traceability.mjs` passes. Scope: F4.                                                                                                   |
| class-diagrams B1, M5     | pass   | Both compile, SVGs up to date and hold `acknowledged` once; I rendered `class-tobe-leadership` to PNG and looked at it. The operation and its signature match the code; `GroupMeeting ..> LeadershipView` already covers `isLeader`. |
| project-conventions       | pass   | English, files in place, CHANGELOG updated, prettier passes.                                                                                                                                                                         |

## Is the rule safe, and is the text what the code does?

- **Consistent with the `members` row, P-BOTH-03 and F2's argument.** The
  row cites the rule; the rule names P-BOTH-03 as what it avoids. F2's
  argument counts N − 1 merges under the condition that no device is in
  neither summary; before the change that condition failed with no loss at
  all, and the measurements show it now holds. F2's entry is unchanged; a
  mention of P-SUMMARY-17 at that condition would help the reader, no more.
- **The choices entry is honest.** The option "leaving out a member only for
  a `Heartbeat` in an epoch not below the leader's" (applied in `ownGroup`,
  the call removed) passes the grid and fails two tests, the two that the
  entry names: `group-meeting.test.ts`, "a participant in both summaries… a
  device in neither list… meets the kept group as a group of one", and
  `network-split.test.ts`, "a follower whose part of a merge kept its own
  leader's branch… ends its part when that leader hides its page (`Away`)"
  (P-KEPTFOLLOWER-02); 2 failed, 1082 passed.
- **Cases tried.** A member that acknowledges, then is silent: left out
  once `SILENCE_TIMEOUT` has passed since its last message (P3, P3b). A
  member that acknowledges, then sends a `Heartbeat` naming another leader:
  `heard` replaces the kept one without condition (code reading; my probe
  P2 gave no answer to compare, a merge having started). An `EpochAck`
  while the leader is in a merge: the merge's summaries are already made;
  only later ones read it. The leader's epoch changing between the
  `EpochAck` and the summary: the kept `Heartbeat` is older but names this
  leader, so `ownGroup` keeps the member, which the leader's next
  `EpochStarted` names anyway. An `EpochAck` of another epoch, and one from
  a device that is no member: counted, F2.

## Measurements

All in the copy, in the devcontainer image (`runin.sh <copy> …`, or `dr`).

- `gate`: `gate ok`. `dr npm run docs:diagrams:check`: "All 32 diagram(s)
  compile and their SVGs are up to date."
- `dr npx vitest run --project unit --project integration`: 50 files, 1084
  passed; the 8-device case 4341 ms (4962 ms in another run).
- `npx vitest run --coverage --project unit --project integration`, twice:
  exit 1, `× SC-27, SC-28: 8 devices … 10185ms`, `TestTimeoutError: Test
timed out in 5000ms`, 1 failed, 1083 passed. With `30_000` as the
  `it.each` timeout: exit 0, 1084 passed.
- Fuzz, `FUZZ_COUNT=200 … --project integration
tests/integration/zz-trace.test.ts`, lines `DIGEST.* ok`: 588 of 600 with
  the change, 588 without the call (same 12 seeds failing, 52 digests
  differ), 588 with F2's strict variant (2 digests differ from the change).
- Mutants (unit and integration): M1, call removed: 5 failed (unit test;
  grid 4, 5, 6, 8 devices: 7 > 5, 11 > 6, 15 > 7, 23 > 9). M4, guard
  inverted: the same 5. M2, guard at line 98 removed: 1084 passed with a
  60 s grid timeout. M3, leader guard removed: 1085 passed (fuzz file
  present).
- Rise and time, measured with the grid's own steps and a 60 s cap:

  | Devices | Rise before (15 runs) | Time before  | Rise after (60 runs, shifted) | Time after  |
  | ------- | --------------------- | ------------ | ----------------------------- | ----------- |
  | 3       | 2                     | 1.2 to 2 s   | 2                             | 1.1 to 2 s  |
  | 4       | 5                     | 3.2 to 4 s   | 3                             | 2.1 to 3 s  |
  | 5       | 9                     | 7.2 to 8 s   | 4                             | 3.1 to 4 s  |
  | 6       | 13                    | 11.2 to 12 s | 5                             | 4.1 to 5 s  |
  | 7       | not run               | not run      | 6                             | 5.1 to 6 s  |
  | 8       | 21                    | 22.2 to 23 s | 7                             | 9.1 to 10 s |

  "Shifted": outages of 6, 10, 30, 4.5, 7.3 and 17.05 s, phases 0, 130,
  370, 610, 850, 50, 250, 490, 730 and 990 ms; minimum and maximum rise
  equal in every row.

- Probes (appended to `group-meeting.test.ts` in the copy, on the unit
  test's scenario): P1a, no `EpochAck`: members `[Chloe]`. P1b, an
  `EpochAck` with envelope epoch 1: `[Chloe, Dan]`; with the strict
  variant `[Chloe]`. P3, P3b, Dan silent after his `EpochAck`: `[Chloe]`.
  P4, `EpochAck` from the tests' `outsider`: `lastEpochOf(outsider)`
  `{"number":1}`, `followsSince` true; with the strict variant `undefined`,
  false.

## Notes outside the checklist

- The repository was not modified; every run, mutant and probe was in the
  copy, restored after each (its `git diff` equal to the patch again).
- The strict variant of F2 is three lines (`message-router.ts:112`,
  `leadership-runner.ts:217` to `:218`, one condition in `acknowledged`);
  `catchUp.epochAck` reads no epoch either, but only while the device
  catches up and only for the members it named, which is P-CATCH-02's
  business, not this change's.

## Corrections after this review

| Finding | Status                                                                                                                                                                                                                                                                                                                                                                                           |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F1      | Fixed: the grid's `it.each` has a 30 s timeout; `vitest run --coverage --project unit --project integration` gives 1086 passed.                                                                                                                                                                                                                                                                  |
| F2      | Fixed: `MessageRouter` passes the envelope's epoch; `GroupMeeting.acknowledged` counts an `EpochAck` only when that epoch is the leader's own and its sender a member of the replica. P-SUMMARY-17 says so.                                                                                                                                                                                      |
| F3      | Fixed in part: an `it.each` of three cases pins the epoch condition (an `EpochAck` in Dan's former epoch does not count) and the held `Heartbeat` (one of a later epoch naming Ana is not replaced); each fails when its guard is taken out. The leader guard and the member guard stay unpinned: a follower's or a non-member's `EpochAck` changes nothing that a test of these rules observes. |
| F4      | Fixed: P-SUMMARY-17 scopes the counted `Heartbeat` to linking groups again (the summary's members, P-PAIR-10 to P-PAIR-12, P-MEET-02, P-VANISH-11), not P-NEVERLEFT-02; the Choices title says "in linking groups again"; the `EpochAck` row of the message table points to P-SUMMARY-17.                                                                                                        |
| F5      | Fixed: the grid drops the three-device case; the row says why. The time bound stays the protocol's.                                                                                                                                                                                                                                                                                              |
