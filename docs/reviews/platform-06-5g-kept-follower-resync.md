# Review: slice 5, step 5g, F6, the merge `EpochStarted` asked again by a follower of the kept group (implementation)

- Date: 2026-12-25
- Reviewer: subagent, skill `implementation`, with `test-strategy`,
  `class-diagrams` for the changed diagrams and `project-conventions`
- Inputs: the uncommitted working tree on top of `da2ec53`
  (`slice/platform-error-cases`): `session/action-pipeline.ts`,
  `leadership-runner.ts`, `message-router.ts`,
  `leadership/merge-coordinator.ts`, `leadership/election.test.ts`,
  `tests/integration/network-split.test.ts`, `class-design-leadership`,
  `class-design-session`, `class-design-session-uses` (`.puml` and `.svg`),
  `slices.md`, `traceability.md`, `CHANGELOG.md`; read against
  `message-protocol.md` (P-KEPTFOLLOWER-01 to -04, P-RESUME-04, P-BOTH-02, the
  `Heartbeat` and `ResyncRequest` rows, `JOIN_RETRY`, the Choices entry) and
  the three "5g: F6" rows of `slices.md`
- Verdict: approved with corrections

The code does what P-KEPTFOLLOWER-01 and P-KEPTFOLLOWER-03 say, and I found
no defect in the lines of the diff. The gate passes, the 962 unit and
integration tests pass, 11 of 14 mutants are killed. I found no
`ResyncRequest` sent outside the rules in what I could measure. The
corrections are about what the tests prove:

- Only the two unit cases fail on `da2ec53`. The three integration cases
  pass there unchanged, so the two integration rows do not show the change
  (F1). Measured, the change makes the follower reach the merge's epoch one
  `HEARTBEAT_INTERVAL` earlier (1 s instead of 2 s in the tests' own
  scenario), and the kept leader number 1 s earlier. With
  `HEARTBEAT_INTERVAL` in place of `JOIN_RETRY - 100` the two cases pass on
  the working tree and fail on `da2ec53`.
- Most of the rules was already met at `da2ec53`: the part ending at the
  `Heartbeat`, the `JOIN_RETRY` window, the kept leader's answer, the follow
  with `EpochAck`, and the request itself whenever the logs differ. The
  change adds the request while the logs are equal, which happens before the
  kept leader has numbered its first entry of the merge's epoch.
- The two conditions that keep the new request inside the rule (the
  `Heartbeat` above the follower's epoch, the window open) are pinned by no
  test: three mutants that widen them pass the 962 tests and give the same
  600 fuzz digests (F2).
- The fuzz does not reach the new path: the 600 digests are the same on
  `da2ec53`, on the working tree and in the producer's run (F7).
- Smaller gaps: `slices.md` rows and test titles that say different things,
  a garbled title in `traceability.md`, a CHANGELOG sentence that the
  measurements do not support, an unused default parameter (F3 to F6).

## Findings

| ID  | Checklist item                                                                 | Severity | Location                                                                                                                           | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Proposed correction                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --- | ------------------------------------------------------------------------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | implementation M5, B2; test-strategy M4                                        | major    | `tests/integration/network-split.test.ts:532` to `:573` (the `it.each` of two cases and the third test); `slices.md:1018`, `:1035` | With the four source files at `da2ec53` and the new tests kept, `election.test.ts` has 2 failures (`expected [] to deeply equal [Ana]`, line 979) and `network-split.test.ts` has none: 70 of 72 pass. The three integration cases describe behaviour that `da2ec53` already has: there the kept leader waits for the follower's `EpochAck`, numbers `participant-rejoined` 2 s after the decision, its next `Heartbeat` shows another last entry, and the request goes by the older log comparison. Probe XP1 (the tests' own scenario, stepped by 50 ms): follower in the merge's epoch at 1000 ms on the working tree and at 2000 ms on `da2ec53`, the kept leader's first entry at 1000 ms and 2000 ms; with the resends lost for 2.5 s and more the two trees give the same times. Instrumented, the two `it.each` cases do run the new path on the working tree (`asksEpochStarted` true with equal logs, once each), but assert nothing that depends on it.                                                                                                                                                                                             | In the `it.each` cases, wait `HEARTBEAT_INTERVAL` instead of `JOIN_RETRY - 100` and say so in the title ("at its leader's first `Heartbeat` in the merge's epoch"): run as variant XI, 2 pass on the working tree and 2 fail on `da2ec53` (`expected ['Heartbeat'] to include 'ResyncRequest'`). The third test is a regression test of behaviour that existed (mutants M12a, M12b, M16 fail it): say in the CHANGELOG that it covers, not that it shows the fix.                                           |
| F2  | implementation M5; the brief's question on a `ResyncRequest` outside the rules | minor    | `message-router.ts:191` (`above && asksEpochStartedAgain()`); `merge-coordinator.ts:128` to `:130`                                 | Three mutants pass the 962 tests and give the 600 digests of the working tree (M2, M3 run in the fuzz; M4 equals M3 behind `above`). M2, `asks` without `above`: the request would go at a `Heartbeat` of the leader in the follower's own epoch while the window is open. M3, `asks = above`, and M4, `asksEpochStartedAgain()` always true: the request would go at any `Heartbeat` of the leader above the follower's epoch that the rule of a leader that resumed does not take, that is with a merge under way that this `Heartbeat` does not end. As written, the working tree sends none of these: scratch test XT-A (window open, then a `Heartbeat` of the leader in the follower's epoch, equal logs) gives 1 request on the working tree and 2 under M2. I could not build the case of M3 and M4 in a unit test: both tries were dropped by the router before the merge coordinator, and the summaries of a part are rarely above its leader's next epoch. Scratch test XT-C (a `Heartbeat` every second, equal logs, no answer): 5 requests in the window, 1 more at its end, the one of P-RESUME-04, then none: "for `JOIN_RETRY` at most" holds. | Add XT-A's assertion to the new unit test (two lines: a `Heartbeat` in `saved` after the first, the count unchanged), which pins "that still shows it in an epoch above its own". For M3 and M4, either a unit test of a part whose other summary is above the `Heartbeat`'s epoch, or a comment at `message-router.ts:191` that the condition is what limits the request to P-KEPTFOLLOWER-03's window. Add to the new unit test the count after `JOIN_RETRY` (XT-C), which no test states for equal logs. |
| F3  | implementation B2, M8                                                          | minor    | `slices.md:1017`, `:1018`, `:1035`; `election.test.ts:964` to `:991`                                                               | The unit row has five clauses. The new test shows three: the request at each `Heartbeat`, `merging` named or not, and the follow with `EpochAck`. "The kept leader answers with that `EpochStarted`, `to` set" is not in it: the `EpochStarted` is injected by `arrives`, with no `to`, though the title says "that answers"; the answer to a follower of the leader's own group is shown only end to end (mutant M17 fails the two `it.each` cases and `merge-coordinator.test.ts:200`), and `to` is asserted only for a device in both summaries (`kept-branch.test.ts:377`). "Without it `JOIN_RETRY` later, the rule of a leader that resumed applies" is in two tests of `da2ec53` that cite SC-25 (`election.test.ts:945`, `:1010`), not in the row's test. Row `:1035` says "its leader then moving to another epoch that does not name it": in the test the kept leader stays in the merge's epoch, which names the follower, and only the resends are lost. Row `:1018` says "each order of the followers"; the cases are each kept group. Only the file name of row `:1017` changed in the diff.                                                     | Reword the three rows as the tests are named, or add what they say: in the unit test, the real kept leader's answer with `to` (as `kept-branch.test.ts:377` does) and the election after `JOIN_RETRY`. If "that leader having moved to another epoch that does not name it" of P-KEPTFOLLOWER-01 is meant as a condition, it has no test and the code does not check it; if it is an example, say so in the row.                                                                                            |
| F4  | project-conventions m1; implementation M8                                      | minor    | `traceability.md`, SC-28, the unit and integration lists                                                                           | The unit title is garbled and cut: "the merge `` `EpochStarted`lost, sends that leader a`ResyncRequest`at each of its`Heartbeat`s `` in the higher epoch, its log already…". The spaces around three code spans are gone and "%s in `merging`," is missing. `grep -c` of a code span followed by a letter: 0 at `da2ec53`, 3 now. The backtick used as an apostrophe in the test's title (``leader`s``) pairs with the next one. The third integration title lacks "the rule of a leader that resumed applies," which the test's title has. `check-traceability.mjs` does not read titles, so the gate passes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Write the three titles as in the tests; for the unit one, escape or avoid the apostrophe backticks so that Prettier leaves the spans alone.                                                                                                                                                                                                                                                                                                                                                                 |
| F5  | project-conventions M5; implementation M8                                      | minor    | `CHANGELOG.md:1402` to `:1409`                                                                                                     | "before, it asked only while its log differed, so a repaired log left it in the older epoch" is F6's wording of 2026-12-22, not what `da2ec53` does. At `da2ec53` a follower in the older epoch gets no repair (`action-pipeline.ts:328`, and an `Entry` of the higher epoch is kept aside), the kept leader answers its request with the `EpochStarted`, and the fuzz class "in another epoch" of F6 (7 of 450 runs then) has 0 runs of 600. What the change removes, measured (XP1, XT-C): with equal logs the follower sent nothing until its leader numbered an entry (1 s later in XP1) or, with none, until `JOIN_RETRY`, when P-RESUME-04's one request went. Also "Two integration tests": there are two titles, three cases, and the unit test that alone fails without the change is not named.                                                                                                                                                                                                                                                                                                                                                      | Say what changed against `da2ec53`: the request now goes at the first `Heartbeat` in the higher epoch, before the kept leader has numbered, so the follower's `EpochAck` counts in the leader's catching up; name the unit test.                                                                                                                                                                                                                                                                            |
| F6  | implementation m1; producer guide 15                                           | minor    | `action-pipeline.ts:298`; `network-split.test.ts:99` to `:110`, `:559` to `:561`; `election.test.ts:969` to `:980`                 | `leaderHeartbeat(body, asksEpochStarted = false)`: the one caller always passes the argument (`grep leaderHeartbeat(`), so the default is never used, and the diagram shows no default. `npx jscpd --min-lines 5 --min-tokens 50` on the two test files: 8 clones before and after. At `--min-lines 4 --min-tokens 35`: `network-split.test.ts` 10 to 11 (the new helper's first four lines repeat `keptForBenWithoutEpochStarted`, lines 69 to 72 and 99 to 102), `election.test.ts` 11 to 13 (the new test's first lines repeat the test at `:945`). Two `world.pass` calls in a row at `:560` and `:561` add up to `JOIN_RETRY`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Drop the default. Optional: build `keptForBenWithoutEpochStarted` on the new helper, and one `pass(JOIN_RETRY)` with the comment.                                                                                                                                                                                                                                                                                                                                                                           |
| F7  | the brief, evidence 4                                                          | info     | `zz-trace.test.ts` (scratch)                                                                                                       | The 600 digests of `da2ec53`, of the working tree and of the producer's file are identical: 576 converge, the same 24 do not (15 "lists a member disconnected", 8 "still has a merge", 1 "follows another leader"). Instrumented on the working tree: the window opens 13 times in 600 runs, `leaderHeartbeat` is told `asksEpochStarted` 59 times, each time with logs that differ, never with equal logs: the new condition changes no message in any run. The fuzz says nothing for or against the change. Of the 13 windows, 3 end by following the `EpochStarted`; 10 end by the timer, and in all 10 the leader's merge `EpochStarted` does not name the follower (the leader lists it disconnected): 5 requests with no answer, then P-RESUME-04's, then its election. That is P-KEPTFOLLOWER-01's last sentence at work, the same at `da2ec53`.                                                                                                                                                                                                                                                                                                        | Nothing for this change. The path is reached by the integration tests (15 times in the 962 tests), so F1's correction is what covers it. If the maintainer wants the fuzz to reach it: an operation that drops `EpochStarted` to one device for one `HEARTBEAT_INTERVAL` at a merge's decision. For the maintainer to weigh, outside F6: a follower that the merge's `EpochStarted` does not name waits `JOIN_RETRY` before the rule of a leader that resumed applies.                                      |

## Which clauses were met at `da2ec53`

| Clause                                                                                                               | At `da2ec53`     | Evidence                                                                                  |
| -------------------------------------------------------------------------------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------- |
| P-KEPTFOLLOWER-01: the part ends at the leader's `Heartbeat` above the summaries' epochs, `merging` named or not     | met              | `leaderBeat` unchanged; `election.test.ts:945`, `:1010` pass there; M16 fails 5 tests     |
| `ResyncRequest` at that `Heartbeat` and each later one above its epoch, logs differing                               | met              | `election.test.ts:945`; fuzz: 59 of 59                                                    |
| The same, logs equal                                                                                                 | **not met, new** | the 2 unit cases fail; XT-C: 0 requests in the window at `da2ec53`, 5 on the working tree |
| One request at a time                                                                                                | met              | `requestResync`, unchanged                                                                |
| The leader answers a member that its merge `EpochStarted` names with it, `to` set                                    | met              | `kept-branch.ts:161`, unchanged; M17 fails 5 tests                                        |
| The follower follows it, with its `EpochAck`; its log repaired after                                                 | met              | XP1 at `da2ec53`: follows at 2000 ms                                                      |
| P-KEPTFOLLOWER-03: `JOIN_RETRY` from the `Heartbeat` that ended the part; no rule of a leader that resumed meanwhile | met              | `keptPartEnded`, unchanged; M12a, M12b fail 3 tests                                       |
| After it, the rule applies and the follower elects                                                                   | met              | the third integration test passes there                                                   |
| Slices `:1018`: within `JOIN_RETRY` every device in the merge's epoch, same log                                      | met              | passes there (F1)                                                                         |

## Checklist results

| Item                       | Result (pass, fail, n/a) | Note                                                                                                                                                                                                                                                                                               |
| -------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| implementation B1          | pass                     | For what I ran (Measurements): format, type check, lint with depcruise and the dependency rules, traceability, diagrams, the 962 unit and integration tests. Not run: adapter tests, build, end-to-end; no adapter, screen or catalog changes.                                                     |
| implementation B2          | fail                     | F1, F3. The three rows have their tests, each citing SC-28 and its rule; two rows are not shown by their tests, and the rows' wording differs from the tests'.                                                                                                                                     |
| implementation B3          | pass                     | No browser API, time or randomness in the changed code; depcruise and `check-dependency-rules.mjs` pass in the gate.                                                                                                                                                                               |
| implementation B4, B5, B6  | n/a, pass, pass          | No string; no dependency; nothing secret.                                                                                                                                                                                                                                                          |
| implementation M1          | pass                     | `asksEpochStartedAgain` and the new parameter are in the three diagrams, with the names of the code.                                                                                                                                                                                               |
| implementation M2, M3, M4  | n/a                      |                                                                                                                                                                                                                                                                                                    |
| implementation M5          | fail                     | F1, F2. 11 of 14 mutants killed; the 3 survivors widen the new condition.                                                                                                                                                                                                                          |
| implementation M6          | pass                     | Fake clock and fake network only.                                                                                                                                                                                                                                                                  |
| implementation M7          | n/a                      | Nothing committed yet.                                                                                                                                                                                                                                                                             |
| implementation M8          | fail                     | F3, F4, F5. `message-protocol.md` needed no change: its rules, rows and Choices entry agree with the code.                                                                                                                                                                                         |
| implementation M9          | pass                     | No feature file changed; each changed line serves F6.                                                                                                                                                                                                                                              |
| implementation M10         | n/a                      |                                                                                                                                                                                                                                                                                                    |
| implementation m1          | fail                     | F6. No `any`, no assertion, no `TODO` in the diff.                                                                                                                                                                                                                                                 |
| implementation m2          | pass                     |                                                                                                                                                                                                                                                                                                    |
| implementation m3          | pass                     | Unit and integration projects: 2.1 s in the image.                                                                                                                                                                                                                                                 |
| test-strategy B3, M6       | pass                     | The tests drive the session logic through its fakes.                                                                                                                                                                                                                                               |
| test-strategy M4           | fail                     | F1, F2: "at each `Heartbeat`" with equal logs has its unit test; "that still shows it in an epoch above its own" has none.                                                                                                                                                                         |
| test-strategy M10          | pass                     | Each new test cites SC-28 and its rules, next to its class or in the integration file of network splits.                                                                                                                                                                                           |
| class-diagrams B1          | pass                     | `docs:diagrams:check`: 32 diagrams compile, SVGs up to date. I rendered the three SVGs to PNG and looked at the changed parts: the operation in `MergeCoordinator` and in `LeadershipRunner`, the parameter in `ActionPipeline`, the two notes, the label of `MessageRouter ..> LeadershipRunner`. |
| class-diagrams B2, B3      | pass                     |                                                                                                                                                                                                                                                                                                    |
| class-diagrams M4, M7      | pass                     | No attribute added; the operation reads `keptPartEnded`, already there.                                                                                                                                                                                                                            |
| class-diagrams m1          | pass                     | The router's note and the pipeline's note say when the request goes; the default value of the parameter is not in the diagram (F6).                                                                                                                                                                |
| class-diagrams m2          | pass                     | The label of the dependency has one line more; still readable.                                                                                                                                                                                                                                     |
| project-conventions B1, B3 | pass                     | English only; as class-diagrams B1.                                                                                                                                                                                                                                                                |
| project-conventions M5     | pass                     | CHANGELOG has its entry under "Fixed"; its wording: F5.                                                                                                                                                                                                                                            |
| project-conventions m1     | fail                     | F4.                                                                                                                                                                                                                                                                                                |
| project-conventions m3     | pass                     | `prettier --check .` passes in the gate.                                                                                                                                                                                                                                                           |

## Can the change send a `ResyncRequest` where the rules do not ask for one?

Not in what I measured. The new request needs four things at once
(`message-router.ts:186` to `:192`): the sender is the leader that the device
follows, its `Heartbeat` names itself, its epoch is above the device's, and
`keptPartEnded` is set. That timer is set in one place, `leaderBeat`, when the
part ends at such a `Heartbeat`, and cleared when the device follows an
`EpochStarted`, when it leaves, and `JOIN_RETRY` later.

- After the window: XT-C gives 5 requests, then P-RESUME-04's one, then none.
- In the follower's own epoch: XT-A gives none.
- A device that waits for its merge `Snapshot` (`mergeWait`): `requestResync`
  returns before sending, unchanged.
- A device that leads: `fromLeader` is false, and `requestResync` returns for
  a leader.
- A follower that the merge's `EpochStarted` does not name still asks, 5
  times, with no answer (F7): the rule lets it, since the follower cannot
  know, and it did so at `da2ec53` whenever its log differed.
- In the fuzz the new condition adds no message at all (F7), so it adds none
  in the 600 runs' splits, drops, reloads and returns.

What is not pinned is F2: nothing fails if the condition is widened.

## Measurements

All commands ran in the image `qrew-devcontainer:local`; the copies are under
`/tmp/claude-1000/s/704764804049/scratchpad/rev-f6/`. The repository was not
changed (`git status --short` the same before and after the gate).

- `gate` (in the repository): `gate ok`. `dr npm run docs:diagrams:check`:
  "All 32 diagram(s) compile and their SVGs are up to date."
  `dr node scripts/check-traceability.mjs`: exit 0, with its usual reported
  lines.
- `runin.sh work --project unit --project integration`: 50 files, 962 tests
  pass, 2.10 s.
- New tests on `da2ec53`'s source (`headsrc`: the four source files from
  `git show HEAD:<path>`, the tests of the working tree),
  `runin.sh headsrc election.test.ts network-split.test.ts`: 2 failed, 70
  passed; the 2 are the unit `it.each` cases.
- Mutants, each in a copy, `--project unit --project integration`:

  | Mutant     | Change                                                                   | Result                                              |
  | ---------- | ------------------------------------------------------------------------ | --------------------------------------------------- |
  | M1         | `action-pipeline.ts`: without `asksEpochStarted \|\|`                    | killed, 2 (the unit cases)                          |
  | M2         | `message-router.ts`: `asks` without `above &&`                           | **survives**; fuzz: same 600 digests; XT-A kills it |
  | M3         | `asks = above`                                                           | **survives**; fuzz: same 600 digests                |
  | M4         | `asksEpochStartedAgain()` returns `true`                                 | **survives**                                        |
  | M5         | `asksEpochStartedAgain()` returns `false`                                | killed, 2                                           |
  | M6         | `asks = true`                                                            | killed, 11                                          |
  | M7         | `if (asksEpochStarted)` alone                                            | killed, 9                                           |
  | M8         | no `resyncing = false` when it asks                                      | killed, 2                                           |
  | M9         | the pipeline told before the leadership runner hears the `Heartbeat`     | killed, 2                                           |
  | M12a, M12b | the timer `JOIN_RETRY + 2000`, `- 2000` (line of `da2ec53`)              | killed, 3 each                                      |
  | M13        | `follow` without `clearKeptPartEnded` (line of `da2ec53`)                | killed, 1                                           |
  | M16        | `leaderBeat` without `armKeptPartEnded` (line of `da2ec53`)              | killed, 5                                           |
  | M17        | the kept leader never sends its `EpochStarted` again (line of `da2ec53`) | killed, 5                                           |

- Fuzz, `FUZZ_COUNT=200 FUZZ_SHOW=60 runin.sh <copy> tests/integration/zz-trace.test.ts`,
  82 s a run: `da2ec53` 600 digests, 576 ok; working tree 600, 576 ok;
  `diff` of the two digest lists, and of each with `fuzz-producer.txt`:
  empty.
- Instrumented fuzz (working tree with `console.log` in `armKeptPartEnded`,
  its timer, `clearKeptPartEnded`, `leaderHeartbeat` and the kept leader's
  `resyncRequest`): 13 windows opened, 59 `Heartbeat`s told to ask, 59 with
  logs that differ, 0 equal; 3 windows cleared by a follow, 10 by the timer;
  the kept leader sends its `EpochStarted` again 4 times; in the 10 timed
  out windows each request reaches a leader whose merge `EpochStarted` does
  not name the sender (seeds 13, 25, 55, 72, 79, 121, 161, 192). The same
  instrumentation under the 962 tests: 26 windows, 15 asks with equal logs,
  78 with logs that differ.
- Probe XP1 (scratch `zz-f6-probe.test.ts`: the helper's scenario, each kept
  group, the `EpochStarted` and its resends lost for 0 to 4.5 s after the
  kept leader's decision, 50 ms steps). Time from the decision to the
  follower in the merge's epoch, and to the kept leader's first entry:

  | Lost for  | Working tree: follows, leader numbers, requests | `da2ec53`: follows, leader numbers, requests |
  | --------- | ----------------------------------------------- | -------------------------------------------- |
  | 0, 500 ms | 1000, 1000, 1                                   | 2000, 2000, 1                                |
  | 1500 ms   | 2000, 2000, 2                                   | 2000, 2000, 1                                |
  | 2500 ms   | 3000, 2000, 3                                   | 3000, 2000, 2                                |
  | 3500 ms   | 4000, 2000, 4                                   | 4000, 2000, 3                                |
  | 4500 ms   | 5000, 2000, 5                                   | 5000, 2000, 4                                |

  The same for both kept groups; every run ends with the four devices in
  epoch 3.

- Probe XP2 (scratch: Dan hears nobody, leads alone, never numbered
  disconnected by Ana; the merge keeps Ana's branch, Ben's `EpochStarted`
  lost): Ben in Ana's epoch at 1000 ms on the working tree, 2000 ms on
  `da2ec53`; with every resend lost, both elect and end in epoch 5 with one
  log, at 11 000 ms.
- Variant XI (`HEARTBEAT_INTERVAL` in place of `JOIN_RETRY - 100` in the
  `it.each` cases): working tree 2 pass; `da2ec53`'s source 2 fail.
- Scratch unit tests in `election.test.ts`: XT-A, working tree pass, M2 fail
  (2 requests for 1), `da2ec53` 0 requests; XT-C, requests after each of 9
  `Heartbeat`s one second apart: working tree `1,2,3,4,5,6,6,6,6`, `da2ec53`
  `0,0,0,0,0,1,1,1,1`. XT-B, my try at M3's case, is not valid: the other
  group's summary in a higher epoch does not reach the merge coordinator.
- `npx jscpd` (not a tool of the repository; run from `npx` in the image, on
  copies): figures in F6. Adding it to the gate would need an ADR; I do not
  propose one for this change.
- Diagrams: `inkscape --export-type=png` of the three committed SVGs, then
  crops around the changed text, read as images.

## Corrections after this review

| Finding | Producer's action                                                                                                                                                                                                                                                                                                                                                                                       |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1      | Applied as proposed: the two `it.each` integration cases wait `HEARTBEAT_INTERVAL` after the decision, not `JOIN_RETRY - 100`, and their title says so; both fail on `da2ec53`'s source and pass on the change.                                                                                                                                                                                         |
| F2      | XT-A promoted to a unit test in `election.test.ts` ("sends no `ResyncRequest` at a `Heartbeat` of that leader in its own epoch"); it kills M2. M3 and M4 left: no message sequence that devices can send reaches the router with an epoch above the follower's, the rule of a leader that resumed not applying and no part ended at that `Heartbeat`, other than a merge under way, which no test pins. |
| F3      | The unit test's `EpochStarted` now carries `to` set to the follower. The three `slices.md` rows say what the tests do: either group kept, within `HEARTBEAT_INTERVAL`, the leader staying in the merge's epoch, the request with equal logs and none in the own epoch, and the `JOIN_RETRY` window pointing to the SC-25 tests of the same file.                                                        |
| F4      | The traceability notes give the titles with plain apostrophes, the `%s in merging` part, the new unit title, and the missing clause of the third integration title.                                                                                                                                                                                                                                     |
| F5      | The CHANGELOG entry says what `da2ec53` did (the request waited for the kept leader's first merge entry) and names the unit tests and the three integration cases.                                                                                                                                                                                                                                      |
| F6      | The default `asksEpochStarted = false` is gone; the duplication at 4 lines / 35 tokens is left, below the repository's usual threshold.                                                                                                                                                                                                                                                                 |
| F7      | No change in F6. The ten windows ended by the timer, the leader's merge `EpochStarted` not naming the follower, are reported to the maintainer as an open point outside F6.                                                                                                                                                                                                                             |

After the corrections: 963 tests pass, gate ok, diagrams up to date; the five
new test cases fail on `da2ec53`'s source and pass on the change. The only
source change after the review removes a default parameter value that no call
used, so the fuzz digests (600 identical to `da2ec53`, 576 converging) stand.
