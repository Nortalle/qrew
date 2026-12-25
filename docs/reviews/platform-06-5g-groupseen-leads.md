# Review: slice 5, step 5g, F5, `GroupSeen` only for a device that still leads (implementation)

- Date: 2026-12-25
- Reviewer: subagent, skill `implementation`, with `test-strategy`,
  `class-diagrams` for the changed diagram and `project-conventions`
- Inputs: the uncommitted working tree on top of `94fba5d`
  (`slice/platform-error-cases`): `session/leadership/group-meeting.ts`,
  `group-meeting.test.ts`, `testing/envelopes.ts`, `message-protocol.md`
  (P-MEET-02, P-ORDER-18, P-ORDER-19, the `GroupSeen` row),
  `class-design-leadership` (`.puml` and `.svg`), `traceability.md`,
  `CHANGELOG.md`; read against
  `platform-06-implementation-error-cases.md` (F5) and the "5g: F5" rows of
  `slices.md`
- Verdict: approved with corrections

The change does what F5 asked, and I found no defect in the lines of the
diff. The gate passes, the 957 unit and integration tests pass, the 3 new
tests fail on `94fba5d`, and 17 of 22 mutants are killed. Over 600 fuzz runs,
575 converge before and 576 after; no run that converged before stops
converging. The run that now converges (seed 50, 5 devices) is F5's case: on
`94fba5d` its leader starts 11 merges, one every 4 s, on a `GroupSeen` naming
a device that follows another leader; after the change it starts none, in
any run.

The epoch condition is sound in what I could measure. The new condition
stopped or dropped a `GroupSeen` 91 times in the 600 runs, and the named
device led at none of those moments. Without the epoch condition (mutant M4)
an integration test of `network-split.test.ts` fails, so the condition is
needed, not only allowed. The corrections:

- The leader now drops a `GroupSeen` whether it still hears the named device
  or not. No test covers the case where it does not, and the fuzz never
  reaches it: the mutant that drops only when the device is heard passes the
  957 tests and gives the same 600 digests (F1).
- The same stale information still starts a merge when the leader hears it
  itself instead of through a `GroupSeen`: 45 such starts in 600 runs, before
  and after. This is outside F5's wording, and a choice for the maintainer
  (F2).
- Smaller gaps: a decision record and a `slices.md` row that still give the
  rule without its epoch condition, a field that holds more than its comment
  says, four mutants that survive, duplicated test lines (F3 to F6).

## Findings

| ID  | Checklist item                            | Severity | Location                                                                                                                                                 | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Proposed correction                                                                                                                                                                                                                                                                                                                                        |
| --- | ----------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | implementation M5; test-strategy M4       | major    | `group-meeting.test.ts`, "a leader drops a `GroupSeen` naming a device whose last `Heartbeat` names another leader, not this one"; `group-meeting.ts:95` | The old condition dropped only while the named device was heard (`isHeard`); the new one drops heard or not. Mutant M12 (`followsSince(leader, epoch) && this.mesh.isHeard(leader)`) passes the 957 tests. In the fuzz it gives the same 600 digests as the working tree: the leader's drop fires 3 times in 600 runs, each time with the device heard. Probe XP1 (the third test's setting, then `SILENCE_TIMEOUT + HEARTBEAT_INTERVAL` with nothing from Chloe, then `GroupSeen {Chloe, 3}`): the working tree sends no summary, M12 and `94fba5d` send three to Chloe; all three start on `GroupSeen {Chloe, 4}`. So the behaviour that the brief asks about is real, and nothing pins it. I found no case where it is unsafe: see "Is the rule sound?".                                                                                                                                                                       | Add XP1's case to the third test: the named device silent for more than `SILENCE_TIMEOUT` after its `Heartbeat` naming another leader, a `GroupSeen` in that epoch dropped, one in an epoch above started. Name "heard or not" in the test's title, since P-ORDER-19 says "last `Heartbeat` that it heard".                                                |
| F2  | rule completeness; implementation M8      | minor    | `group-meeting.ts:115` to `:118` (`meets`, the leader's branch); `message-protocol.md`, P-MEET-01                                                        | `tellLeader` and `groupSeen` check `followsSince`; the leader's own path (`meets` then `meetAsLeader`) does not. Probe XP2: Ana, leading, has heard Chloe follow Dan in epoch 3; `GroupSeen {Chloe, 2}` from Ben is dropped, and a `Heartbeat` of Dan naming Chloe in epoch 2, received by Ana itself, starts a merge with Chloe (three summaries to Chloe). Instrumented fuzz: a leader starts a merge on its own hearing with a device whose last `Heartbeat` names another leader in an epoch not below the message's 45 times in 600 runs, on `94fba5d` and on the working tree; at 44 of them the device followed another leader, at 1 it led a newer epoch. None of these runs fails to converge: each such merge is dropped `SILENCE_TIMEOUT` later. Variant X1 (the same check in `meets`, after `shownLeading`, for both roles): 957 tests pass, 576 runs converge, the same 24 fail, 39 digests differ, the 45 go to 0. | For the maintainer to decide, since it extends P-MEET-01 beyond F5: either apply the check in `meets` for both roles (variant X1, which makes the one in `tellLeader` redundant), with its rule text and a test like XP2, or keep it and say in P-MEET-01 that a leader's own hearing is not filtered, and why.                                            |
| F3  | implementation M8; project-conventions M5 | minor    | `message-protocol.md` lines 2194 to 2208 ("`GroupSeen` names only a device that still leads"); `slices.md:1015`                                          | `git diff HEAD -U0 -- message-protocol.md` has four hunks (lines 254, 487, 1656, 1670). The decision record of F5, further down, is unchanged: "The follower now repeats it only while the named device's latest message shows it leading, and a leader drops one naming a device whose last `Heartbeat` it heard names another leader". It gives neither the epoch condition nor the epoch that the repeat names, and its "Not taken" list does not say why the leader's `isHeard` condition went. `slices.md` is not in the diff: its unit row still reads "not once it names another; a leader drops a `GroupSeen` naming a device whose last `Heartbeat` names another leader", without the epoch, while `traceability.md` lists the three tests with it.                                                                                                                                                                     | Add to the decision record: the epoch condition and its reason (a `Heartbeat` heard before a split), the repeat's epoch, the leader dropping heard or not, with the date. Reword the `slices.md` row as the tests are named.                                                                                                                               |
| F4  | implementation m1; class-diagrams m1      | minor    | `group-meeting.ts:48` to `:53` (`ledIn`), `:170`; `merge-coordinator.ts:706` to `:713` (`endUndecided`); `class-design-leadership.puml`, the new note    | The comment, the diagram's note and P-MEET-02 say that `ledIn` holds the latest epoch in which a message showed the device leading. `endUndecided` calls `meets(self, partner, lastEpochOf(partner))`, the epoch of the partner's last `Heartbeat` whoever it names, and `meets` records it. Instrumented fuzz: `shownLeading` raises `ledIn` to the epoch of a `Heartbeat` naming another leader 73 times in 600 runs (for example seed 16, 5 devices: Ben records Chloe leading epoch 8, from 5, while Chloe's `Heartbeat` of epoch 8 names Ana). It does no harm: `followsSince` is then true with equal epochs, and no stop was wrong in the 600 runs.                                                                                                                                                                                                                                                                        | In `endUndecided`, tell the leader again only when the partner's last `Heartbeat` names itself (`namesAsLeader(partner, partner)`), which is what "if the groups still meet" asks; or say in the comment and the note that a follower's ended part also records its partner's last epoch.                                                                  |
| F5  | implementation M5                         | minor    | `group-meeting.ts:77`, `:115`, `:210`, `:218`                                                                                                            | Four more mutants pass the 957 tests. M20: the repeat without `?? e`; `meets` always records before `tellLeader`, and `forget` cancels the timer, so the fallback cannot run: redundant, kept for the type. M23: the first send compares with `ledIn`, not with the message's epoch; P-MEET-02 says "not below that one", the latest, and the code compares with the epoch of the message at hand; the two differ only for a message older than one already seen, and no test tells them apart. M22: `shownLeading` before the `held` and `canLead` guards. M11: `forget` without `ledIn.clear()`; M21, `forget` without `beats.clear()`, a line of `94fba5d`, passes too, so this gap is older than the change.                                                                                                                                                                                                                  | M20: nothing, or `?? e` with a comment that it is for the type. M23: say in P-MEET-02 which epoch the first send compares with, or compare with the latest in both places. M22: nothing. M11, M21: one assertion in a test of SC-29 that a device that left and joined again sends `GroupSeen` as a new one does, if the maintainer wants `forget` pinned. |
| F6  | implementation m1; producer guide 15      | minor    | `group-meeting.test.ts:265` to `:276` and `:297` to `:309`; `:216` to `:223` and `:266` to `:274`; the second new test                                   | `npx jscpd --min-lines 5 --min-tokens 50` on the test file: 0 clones on `94fba5d`, 3 after (26 lines, 6.2 %). The two follower tests start with the same 12 lines (Chloe silenced, Dan silent, the drop, `seen`), 8 of them also in the test above. In the second test, Dan's own `Heartbeat` names itself in epoch 2 after one that named Chloe in epoch 3: a sequence that no device sends, used to tell `ledIn` from the last `Heartbeat`'s epoch (it is the only test that fails under M10).                                                                                                                                                                                                                                                                                                                                                                                                                                  | Move the shared lines into a helper of the test file. For the second test, a sequence that a device can send gives the same check: Dan's own `Heartbeat` leading epoch 4, then Chloe's naming Dan in epoch 5, the repeat naming 5.                                                                                                                         |

## Checklist results

| Item                      | Result (pass, fail, n/a) | Note                                                                                                                                                                                                                                           |
| ------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| implementation B1         | pass                     | For what I ran (Measurements): format, type check, lint with depcruise and the dependency rules, traceability, diagrams, the 957 unit and integration tests. Not run: adapter tests, build, end-to-end; no adapter, screen or catalog changes. |
| implementation B2         | pass                     | The unit row of "5g: F5" has its three tests, each citing SC-28 and its rule; `traceability.md` lists them under SC-28. The integration row is planned with the other network-split rows, as the brief says. Its wording: F3.                  |
| implementation B3         | pass                     | No browser API, time or randomness in the changed code beyond the `Clock` port; the gate's depcruise and `check-dependency-rules.mjs` pass.                                                                                                    |
| implementation B4         | n/a                      | No string added.                                                                                                                                                                                                                               |
| implementation B5, B6     | pass                     | No dependency added; nothing secret in the diff.                                                                                                                                                                                               |
| implementation M1         | pass                     | `ledIn` is in the class diagram; the private operations are not, as for the class's other private operations. What `ledIn` holds: F4.                                                                                                          |
| implementation M2, M3, M4 | n/a                      |                                                                                                                                                                                                                                                |
| implementation M5         | fail                     | F1, F5. 17 of 22 mutants killed; of the 5 survivors, 1 changes behaviour that the rule states (F1), 1 changes behaviour that the text and the code state differently (M23), 1 is a line that cannot run (M20), 2 show nothing (M22, M11).      |
| implementation M6         | pass                     | Fake clock and fake network only; no sleep, no retry.                                                                                                                                                                                          |
| implementation M7         | n/a                      | Nothing committed yet.                                                                                                                                                                                                                         |
| implementation M8         | fail                     | F3. The `GroupSeen` row, P-MEET-02, P-ORDER-18 and P-ORDER-19 agree with the code, but for the first send's epoch (F5, M23); the CHANGELOG has its entry under "Fixed".                                                                        |
| implementation M9         | pass                     | No feature file changed; each changed line serves F5.                                                                                                                                                                                          |
| implementation M10        | n/a                      |                                                                                                                                                                                                                                                |
| implementation m1         | fail                     | F4, F6. No `any`, no assertion, no `TODO` in the diff.                                                                                                                                                                                         |
| implementation m2         | pass                     |                                                                                                                                                                                                                                                |
| implementation m3         | pass                     | The unit and integration projects run in 5 s in the image.                                                                                                                                                                                     |
| test-strategy B3, M6      | pass                     | The three tests drive the session logic through its fakes.                                                                                                                                                                                     |
| test-strategy M4          | fail                     | F1: the statement "heard or not" of P-ORDER-19 has no test.                                                                                                                                                                                    |
| test-strategy M10         | pass                     | Each new test cites SC-28 and P-MEET-02 or P-ORDER-19, in `group-meeting.test.ts` next to its class.                                                                                                                                           |
| class-diagrams B1         | pass                     | `docs:diagrams:check`: 32 diagrams compile, SVGs up to date. I rendered `class-design-leadership.svg` to PNG and looked at it: `ledIn` is in `GroupMeeting`, the new note hangs under it and reads well.                                       |
| class-diagrams B2, B3     | pass                     |                                                                                                                                                                                                                                                |
| class-diagrams M4, M7     | pass                     | `ledIn : Map<ParticipantId, Epoch>` is not derivable from `beats`: it also comes from other members' messages.                                                                                                                                 |
| class-diagrams m1         | fail                     | F4: the note gives four sources of `ledIn`; the code has a fifth.                                                                                                                                                                              |
| class-diagrams m2         | pass                     |                                                                                                                                                                                                                                                |
| project-conventions B1    | pass                     | English only.                                                                                                                                                                                                                                  |
| project-conventions B3    | pass                     | As class-diagrams B1.                                                                                                                                                                                                                          |
| project-conventions M5    | pass                     | CHANGELOG updated.                                                                                                                                                                                                                             |
| project-conventions m3    | pass                     | `prettier --check .` passes in the gate.                                                                                                                                                                                                       |

## Is the rule sound?

**Can the condition stop a `GroupSeen` that is needed?** I found no case.

- The condition is wrong only if a device leads epoch `e` while its last
  `Heartbeat` names another leader in an epoch not below `e`. A device that
  followed in an epoch leads next only by an election, a merge's kept epoch
  or an epoch of its own after a merge, each above every epoch it knew. The
  instrumented fuzz checks this against the devices' real state: in 600 runs
  with splits, drops, reloads and returns, `followsSince` is true 88 times on
  a follower and 3 times on a leader, and the named device leads its own
  session at none of them.
- After a split where a follower hears only a follower of the other group:
  the integration test "the link between a follower of each group, which
  stayed open" passes. A `Heartbeat` heard before the split is the case that
  the epoch condition is for: under mutant M4 (no epoch condition) the
  integration test "a participant that still hears its leader
  `SILENCE_TIMEOUT` after an `EpochStarted` that names it, kept aside, starts
  the merge" fails, and under M19 (the leader compares with its own epoch,
  not the `GroupSeen`'s) too.
- After a reload, the reloaded device has no `Heartbeat` kept, so it stops
  nothing. An election race and a merge's kept leader give a higher epoch
  than the `Heartbeat` kept. The fuzz has reloads in its operations and shows
  no wrong stop.
- With the leader's check alone (M2) or the follower's alone (M1), the fuzz
  still gives 576 runs and no wrong stop: each half is enough for seed 50,
  and neither loses a run. With the follower's check alone, one merge in 600
  runs still starts on a stale `GroupSeen` (seed 11, 5 devices).

**Can a stale one still pass?** Not through `GroupSeen` in the 600 runs:
merges started on a `GroupSeen` naming a device that does not lead go from 11
to 0. Three ways remain, none of them F5's loop:

- The leader's own hearing, which the change does not filter (F2).
- A `GroupSeen` sent in the second before the named device's next
  `Heartbeat` arrives: 222 of 5011 `GroupSeen` name a device that no longer
  leads when they are sent (1432 of 6660 before). 212 of the 222 are in runs
  of the class "still has a merge" or in runs whose epochs pass 500 at one
  instant, which is another defect.
- A device with no `Heartbeat` kept on the receiver.

**Is the leader's change safe?** In what I measured, yes, and it is hardly
used: with the follower's check in place the leader drops 3 `GroupSeen` in
600 runs. Dropping for a device that is no longer heard is safe for the same
reason as above: that device can only lead a later epoch, and a `GroupSeen`
of that epoch passes (XP1, the second `GroupSeen`). It is the part with no
test (F1).

**The 8 runs "still has a merge"** are the same before and after (seeds 31,
58, 95, 100, 117, 197 with 4 devices, 32 and 121 with 5). Their end state is
followers that await a merge `Snapshot` from a kept leader that has no merge,
with epochs above 500: not a leader merging with a device that follows
another leader. In the end states of the runs that do not converge, before
and after, every leader with a merge has a partner that names itself as
leader (for example seed 89, 5 devices: Ana undecided with Eve, Eve awaiting
its merge `Snapshot` from Ana). F5's loop does not show in an end state; the
count of stale starts above shows it.

## Measurements

All in the devcontainer image, on copies under
`/tmp/claude-1000/s/198089657497/scratchpad/rf5`: `head` (`94fba5d`), `wt`
(the working tree), `headsrc` (the working tree with `group-meeting.ts` of
`94fba5d`), `mut` (mutants), `fz-m1`, `fz-m2`, `fz-m12`, `fz-x1` (fuzz
variants). The repository was not changed, but for this report.

- **Gate.** `gate` (`prettier --check .`, type check, lint with depcruise and
  the dependency rules, `check-traceability.mjs`): "gate ok".
  `npm run docs:diagrams:check`: "All 32 diagram(s) compile and their SVGs are
  up to date."
- **Tests.** `runin.sh <copy> --project unit --project integration`: `head`
  954 pass, `wt` 957 pass (50 files, 5 s).
- **The new tests on `94fba5d`** (`headsrc`): 3 fail, 954 pass. The repeat
  test: 2 `GroupSeen` where 1 is expected. The second: `GroupSeen {Dan, 3}`
  where none is expected. The leader's: three summaries where none is
  expected.
- **Mutation.** 22 mutants of the changed lines and 1 of a line next to them
  (M21), each against the 957 tests (`tools/mutate.py`, `mutlogs/`).
  - Killed (17). `groupSeen`: the drop removed (M1), only when it names this
    leader (M13), only when it names another (M14), compared with the
    leader's own epoch (M19). `tellLeader`: the stop removed (M2), kept only
    for the repeat (M17), compared with the follower's own epoch (M18).
    `followsSince`: `>` (M3), no epoch (M4, also an integration test), `===`
    (M15), any `Heartbeat` of that epoch (M5: 5 tests fail and one never
    ends; I stopped its container). `shownLeading`: not called (M6), the last
    value (M7), the first (M8), the lowest (M16). The repeat: the first
    send's epoch (M9), the last `Heartbeat`'s epoch as on `94fba5d` (M10).
  - Survived (5, and M21). M12 (F1); M20, M23, M22, M11 (F5).
- **Fuzz** (`zz-trace.test.ts`, `FUZZ_COUNT=200 FUZZ_SHOW=60`, 600 runs,
  82 s).

  |                                         | `94fba5d` | working tree |
  | --------------------------------------- | --------- | ------------ |
  | Runs that converge                      | 575       | 576          |
  | Converged before, not after             |           | 0            |
  | Did not converge before, converge after |           | 1            |
  | "lists a member disconnected"           | 15        | 15           |
  | "still has a merge"                     | 8         | 8            |
  | "follows another leader"                | 2         | 1            |
  | Digests that differ                     |           | 43           |

  The run that now converges is seed 50 with 5 devices. Seed 4 with 4 devices
  stays in "follows another leader".

- **Fuzz, instrumented** (`tools/zz-inst.test.ts`, `tools/zz-inst-v4.test.ts`:
  the harness, with each `GroupSeen` and each summary sent, each merge
  started and each `followsSince` checked against the devices' real state;
  its digests are those of the plain harness).

  |                                                                                                                  | `94fba5d` | working tree | M1 (follower only) | M2 (leader only) | M12   | X1    |
  | ---------------------------------------------------------------------------------------------------------------- | --------- | ------------ | ------------------ | ---------------- | ----- | ----- |
  | Runs that converge                                                                                               | 575       | 576          | 576                | 576              | 576   | 576   |
  | Digests that differ from the working tree                                                                        | 43        |              | 1                  | 43               | 0     | 39    |
  | `GroupSeen` sent                                                                                                 | 6660      | 5011         | 5011               | 6212             | 5011  | 4988  |
  | of which name a device that does not lead when sent                                                              | 1432      | 222          | 222                | 1421             | 222   | 222   |
  | Merges started on a `GroupSeen`                                                                                  | 495       | 484          | 485                | 484              | 484   | 484   |
  | of which with a device that does not lead                                                                        | 11        | 0            | 1                  | 0                | 0     | 0     |
  | Stops on a follower, of which the device leads                                                                   |           | 88, 0        | 88, 0              | 0                | 88, 0 | 47, 0 |
  | Drops on a leader, of which the device leads                                                                     |           | 3, 0         | 0                  | 1197, 0          | 3, 0  | 84, 1 |
  | Merges started on the leader's own hearing, the device's `Heartbeat` naming another leader in an epoch not below | 45        | 45           | 44                 | 45               | 45    | 0     |

  The 11 on `94fba5d` are all seed 50 with 5 devices: Ana, leading epoch 31,
  on Ben's `GroupSeen {Dan, 32}`, every 4 s from 36 s to 76 s, Dan's
  `Heartbeat` of epoch 32 naming Eve and Dan heard. The 1 under X1 is seed 2
  with 4 devices: a message showing Dan in epoch 6 while Dan's `Heartbeat` of
  epoch 7 names Ana and Dan leads epoch 8; the stop is of an old message.
  `ledIn` raised to the epoch of a `Heartbeat` naming another leader: 73 of
  32 092 calls (F4).

- **Probes** (`tools/zz-probe.test.ts`, run in `wt`, `fz-m12` and `headsrc`).
  XP1: F1. XP2: F2.
- **Duplication.** `npx jscpd --min-lines 5 --min-tokens 50` on
  `group-meeting.test.ts`: 0 clones on `94fba5d`, 3 on the working tree, 26
  lines (F6). jscpd is not a tool of the repository; using it in CI would
  need an ADR.

## Notes outside the checklist

- **Epochs above 500 at one instant.** In seed 31 with 4 devices the epoch
  reaches 561 while the clock stays at 29 s, and 73 `GroupSeen` are sent in
  each of seeds 32 and 121 with 5 devices. It is the same on `94fba5d` and
  belongs to the class "still has a merge", not to F5.
- **`slices.md`, the integration row of F5.** It asks that the leader "starts
  no merge with that former leader". With F2 left as it is, a leader that
  hears the former leader's follower itself can still start one; the row's
  test should have the leader hear that group only through its follower, or
  F2 be settled first.

## Corrections after this review

| Finding | Producer's action                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1      | The third test now lets Chloe fall silent for `SILENCE_TIMEOUT` + `HEARTBEAT_INTERVAL` and checks that a `GroupSeen {Chloe, 3}` is still dropped; mutant M12 (drop only while heard) fails it.                                                                                                                                                                                                                                                                                   |
| F2      | Applied, as the planned integration row of F5 already asks ("its leader starts no merge with that former leader"): `meets` returns for a leader whose own last `Heartbeat` names another leader in an epoch not below the message's, before it records anything, on a leader and on a follower alike. P-MEET-01 says so, and the F5 decision record. The third test adds XP2 (Dan's `Heartbeat` naming Chloe in epoch 3 starts no merge); the mutant without the check fails it. |
| F3      | The F5 decision record in `message-protocol.md` and the unit row of `slices.md` now give the epoch condition, the repeat's epoch, "heard or not" and F2.                                                                                                                                                                                                                                                                                                                         |
| F4      | Settled by F2: `endUndecided`'s call goes through the same check, so `ledIn` no longer takes the epoch of a `Heartbeat` naming another leader. The comment and the diagram's note list the follower's merge part ended undecided as a source.                                                                                                                                                                                                                                    |
| F5      | `tellLeader` compares and names `ledIn`'s epoch, the latest, on the first send as on the repeat (M23 now fails a test); the repeat passes the epoch it had, so the `?? e` fallback of M20 is gone, its replacement covering only a call before any record. M22 and M11 left: the place of `shownLeading` after the guards is what F2 needs, and `forget` clears `ledIn` as it clears `beats`, untested in both.                                                                  |
| F6      | The two follower tests share a `benHearsDan` helper. The second test no longer has Dan's own `Heartbeat` in epoch 2 after one in epoch 3: Dan leads epoch 4, named first by Chloe's `Heartbeat`. The first test adds Chloe still following Dan in epoch 4 while Dan leads epoch 5, so that the repeat's epoch (the latest, not the last) is tested by a sequence devices can send; the mutant that always overwrites `ledIn` fails it.                                           |

After the corrections: 957 tests pass, gate ok, diagrams up to date (the note
rendered and read); mutants OLD, M1, M2, M3, M5, M6, M12, M23 and the one
without F2's check fail `group-meeting.test.ts`; fuzz, 600 runs: 576
converge, the same 24 failures as before the corrections, seed 50 with 5
devices converging, no run that converged on `94fba5d` failing.
