# Review: step 5g, the pace of a follower's resync (implementation)

- Date: 2026-12-26
- Reviewer: subagent, skill `implementation`, with `project-conventions`
- Inputs: the change `q3.patch` (6 files) applied on a frozen copy of the
  working tree: `packages/core/src/session/action-pipeline.ts` (`leaderLast`,
  `behindLeader`, the condition of `entries`, the line of `leaderHeartbeat`),
  one new test of `packages/core/src/session/resync.test.ts`, the bound of the
  `MAX_LOG` case of `tests/integration/disconnection.test.ts`, one row of the
  step 5g table of `docs/platform/05-testing/slices.md`,
  `docs/platform/05-testing/traceability.md` and `CHANGELOG.md`. Read with
  them: `CLAUDE.md`, the `Heartbeat`, `Entries` and `ResyncRequest` rows and
  P-ORDER-02 to P-ORDER-06 of `docs/platform/04-design/message-protocol.md`,
  `packages/core/src/session/message-router.ts`,
  `packages/core/src/domain/session.ts` (`applyEntry`, `entriesAfter`,
  `holds`), `docs/platform/04-design/diagrams/class-design-session.puml`, the
  test toolkit (`packages/core/src/testing/`) and the review
  `platform-06-5g-integration-rows-2.md` (its F7)
- Verdict: approved, corrections proposed (4 minor, 2 notes; no blocking or
  major finding)

The change does what the two protocol rows say, and the producer's evidence
is confirmed: without the change the new unit test fails with
`expected [ 2 ] to deeply equal [ 2, 18, 34 ]`, the suite gives 1063 passed,
and the fuzz gives 588 of 600 ok with the same twelve seeds failing with and
without the change. It cannot loop or flood: each extra `ResyncRequest`
follows one `Entries` received, and a request that the leader does not
answer is followed by none before the leader's next `Heartbeat`. Four
points are worth a correction, none of which blocks the freeze. The check
of the leader in `behindLeader` is covered by no test: without it the 1063
tests pass (F1). `leaderLast` is never cleared, and a value above what the
leader holds costs one request without an answer, after which the next gap
waits for a `Heartbeat` where it was repaired at once before; reaching it
takes a leader that leads again with a shorter log, so it is narrow (F2).
The design class diagram does not list the new attribute (F3). The fuzz
does not exercise the change: its 600 digests are identical with and
without it (N1).

## Findings

| ID  | Checklist item          | Severity | Location                                                                              | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Proposed correction                                                                                                                                                                                                                                                             |
| --- | ----------------------- | -------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | implementation M5, M9   | minor    | `action-pipeline.ts`, `behindLeader`: `known.leader.equals(session.leader) &&`        | With that line removed, "Test Files 50 passed (50)", "Tests 1063 passed (1063)": no test needs the check of the leader. It does matter: probe F below (a `Heartbeat` of Ana showing 50 entries more, Ana's links closed, Ben leads, Chloe follows him with his `Heartbeat` dropped, a gap of two entries) gives one `ResyncRequest`, `[ 3 ]`, with the check and two, `[ 3, 6 ]`, without it, the second answered by nothing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Add a unit test of that shape to `resync.test.ts` (probe F is ready to adapt), with its `slices.md` and `traceability.md` rows; or, if F2's correction clears `leaderLast` when the leader changes, drop the check and the `leader` field, the test then covering the clearing. |
| F2  | implementation B2 (row) | minor    | `action-pipeline.ts`, `leaderLast`: set in `leaderHeartbeat`, cleared nowhere         | `forget`, `leaderChanged`, `awaitMerge`, `merged`, `mergeAbandoned` and `resync` leave it. The check of the leader covers another leader; it does not cover the same leader showing less than before. Probe E: a `Heartbeat` of Ana showing 50 entries more than she holds, then `Entries` that bring Ben to her last entry: Ben sends a second request (`[ 2, 5 ]`), which Ana, holding nothing later, does not answer, and `resyncing` stays set; the next gap (an `Entry` lost, the following one received) then sends no request, Ben at 5 and Ana at 7 until her next `Heartbeat`; without the change the same gap is repaired at once (7 and 7). Bounded by one `HEARTBEAT_INTERVAL`, the pace before the change, and it needs a leader that leads again with a log cut back (discarded by a merge, then elected again) and `Entries` from it before its first `Heartbeat` heard, the follower having heard no `Heartbeat` of the leader in between. `forget`'s comment and the diagram's note say that a session joined next keeps nothing of the one left. | Clear `leaderLast` in `forget` and in the follower's branch of `leaderChanged` (a new epoch of the same leader included), one line each; a unit test for the second (F1's).                                                                                                     |
| F3  | implementation M1, M8   | minor    | `docs/platform/04-design/diagrams/class-design-session.puml`, class `ActionPipeline`  | The class lists the private attributes of the pipeline (`afterGap`, `refusedPaused`, `resyncing`, `diverged`, `mergeWait`); `leaderLast` is not added. The note's text ("again after Entries that leave it behind or, with no answer, on the next such Heartbeat") already agrees with the code, and no doc states the former pace of one page per `Heartbeat` (`grep` over `docs/platform/04-design`, `05-testing`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Add `- leaderLast` and a clause to the note (what "behind" is measured against: the last entry of its leader's latest `Heartbeat`), through the `class-diagrams` skill.                                                                                                         |
| F4  | implementation m1       | minor    | `CHANGELOG.md`, the new entry; `action-pipeline.ts`, the comment of `leaderHeartbeat` | (a) The eleven entries that follow it under "Fixed" start with "Session logic:"; the new one does not. (b) The comment of `leaderHeartbeat` does not say that it now records the leader's last entry; only the field's comment does.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | (a) "Session logic: a follower that `Entries` leave behind …". (b) One clause: "its last entry is kept, for `entries` to tell whether a page leaves this device behind".                                                                                                        |
| N1  | implementation M5       | note     | the fuzz evidence                                                                     | The 600 `DIGEST` lines (frames and hash of every message sent) are the same, line for line, with and without the change: the fuzz proposes at most ten actions per case, fewer than a page of 16, so no `Entries` ever leaves a follower behind there. "588/600 ok, as the baseline" is true and shows no regression of the unchanged paths; it says nothing of the new one, which the unit test, the integration test and the probes below cover.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | None needed; say it in the summary to the maintainer, or give the fuzz an operation that proposes a burst of more than 16 actions.                                                                                                                                              |
| N2  | implementation B2       | note     | `entries`: `this.resyncing = false` before the new request                            | The same page received twice sends two requests, then two pages for each further page (probe D: requests `[ 18, 18, 34, 34 ]`, four `Entries` for three pages' worth): two requests under way at once, where the row says one at a time. It is bounded (one request per page received, the log caught up, none later), it needs two answers to cross (a request repeated at a `Heartbeat` while the first answer is on its way), and the same held before for a follower with entries kept aside.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | None for this change.                                                                                                                                                                                                                                                           |

## Evidence

Scratch copies of the frozen copy `q3`, each run with
`runin.sh <copy> --project unit --project integration`, or on one file
where noted. `base` is `q3` with `patch -R -p1 < q3.patch`. The generated
`apps/*/src/paraglide` folders, absent from the copy, were copied from the
repository (read only) for the suite and the type check.

| Copy and change                                                                                                                  | Result                                                                                                                                                                                                                                       | Producer's claim |
| -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| `q3`, unchanged                                                                                                                  | "Test Files 50 passed (50)", "Tests 1063 passed (1063)"                                                                                                                                                                                      | confirmed        |
| `base` with the two test files of `q3`                                                                                           | "Tests 2 failed \| 1061 passed (1063)": the new unit test, `expected [ 2 ] to deeply equal [ 2, 18, 34 ]`; the `MAX_LOG` case, `expected LogPoint{ n: 18, …(1) } to deeply equal LogPoint{ n: 66, …(1) }`                                    | confirmed        |
| `m1`: `if (this.afterGap.length > 0) this.requestResync();` (`behindLeader()` dropped)                                           | The same two tests fail, with the same messages                                                                                                                                                                                              | not claimed      |
| `m2`: the line `known.leader.equals(session.leader) &&` removed                                                                  | "Test Files 50 passed (50)", "Tests 1063 passed (1063)" (F1); probe F fails on it: `expected [ …(2) ] to have a length of 1 but got 2`                                                                                                       | not claimed      |
| `m3`: `session.last.n <= known.n`                                                                                                | Only the new unit test fails: `expected [ 2, 18, 34, 42 ] to deeply equal [ 2, 18, 34 ]` (the request too many, answered by nothing)                                                                                                         | not claimed      |
| Fuzz, `FUZZ_COUNT=200`, `zz-trace.test.ts`, on `q3` and on `base`                                                                | 588 `DIGEST … ok` lines of 600 on each; the twelve others are the same on both, all "disconnected": seeds 8, 27, 60, 64, 66, 107, 123, 135 at 4 devices, 40, 81, 101, 173 at 5; `diff` of the 600 `DIGEST` lines of the two runs: empty (N1) | confirmed        |
| Probe A (`pr`): 64 entries behind, `Entry` and `Heartbeat` dropped, then restored                                                | Requests `[ 2, 18, 34, 50 ]`, four `Entries`, Ben at 66 of 66 within one `HEARTBEAT_INTERVAL`; no request in the five that follow. On `base`: `[ 2 ]`, one page, Ben at 18                                                                   | not claimed      |
| Probe B: `Entries` dropped, 40 behind, three `HEARTBEAT_INTERVAL`                                                                | Requests `[ 2, 2, 2 ]` on `q3` and on `base`: one per `Heartbeat`, no more                                                                                                                                                                   | not claimed      |
| Probe D: the first page arrives twice                                                                                            | Requests `[ 18, 18, 34, 34 ]`, four `Entries`, Ben at 42 of 42; none in the three `HEARTBEAT_INTERVAL` that follow (N2)                                                                                                                      | not claimed      |
| Probe E: a `Heartbeat` of the leader showing 50 more than it holds, three entries missed, then a gap                             | `q3`: requests `[ 2, 5 ]`, then after the gap still `[ 2, 5 ]` with Ben at 5 and Ana at 7, then `[ 2, 5, 5 ]` and 7 of 7 after a `Heartbeat`. `base`: `[ 2 ]`, then `[ 2, 5 ]` and 7 of 7 at once (F2)                                       | not claimed      |
| Probe F: the former leader showed 50 more, a new leader, a gap of two with its `Heartbeat` dropped                               | `q3`: `[ 3 ]`, 6 of 6. `m2`: `[ 3, 6 ]` (F1)                                                                                                                                                                                                 | not claimed      |
| Phase probe (`pr`): the `MAX_LOG` case with two shifts, 0 to 975 ms by 25 before the drops, 0, 333 or 650 before the links carry | "Tests 120 passed (120)": four `Entries`, Ben holding Ana's log within one `HEARTBEAT_INTERVAL` at every phase                                                                                                                               | not claimed      |

Correctness, by case asked.

- Whose `Heartbeat`. `MessageRouter.heartbeat` calls `leaderHeartbeat`
  only when the sender is the leader of this device's replica and names
  itself as leader, and not under the rule of a leader that resumed
  (P-RESUME-04); `entries` runs only for `Entries` of that leader, this
  device not catching up. So `leaderLast` holds a value of the leader
  followed when it was heard.
- A new leader, an election. The value of the former leader stays, and the
  check of the leader makes it count for nothing (probe F); the new
  leader's first `Heartbeat` replaces it. Not tested in the suite (F1).
- A merge. `entries` returns first while `mergeWait` is set, and `merged`
  does not use `behindLeader`; the kept leader is another leader. Two
  merges that bring the same leader back are F2's case.
- A `Snapshot` that cuts the log back. `resync` does not use
  `behindLeader`; the `Snapshot` is the leader's log at least as far as its
  earlier `Heartbeat`, so the device is not behind the value kept.
- A leader whose log is shorter than the value kept. One request, answered
  by nothing (`resyncRequest` sends `Entries` only when it has some), and
  `resyncing` set until the leader's next `Heartbeat` that differs from the
  device's last entry (F2, probe E).
- Loop or flood. `entries` sends at most one request per page received,
  and the leader one page per request, only when it holds an entry after
  the device's last one; `applyEntry` then applies it (the leader's log
  holds the device's last entry, so the page follows it), which moves the
  device forward, up to the value kept. A page in an epoch older than the
  device's own is applied by none and may send one request, which the
  leader answers in its present epoch. A request from an epoch below the
  leader's, or to a leader catching up, gets nothing, and none follows
  before a `Heartbeat`. Probes A, B and D count the requests.

Docs against code. The `ResyncRequest` row ("again after `Entries` that
leave it behind or, with no answer, on the next `Heartbeat`") and the
`Entries` row ("still behind its leader, it sends `ResyncRequest` again")
are what `entries` and `leaderHeartbeat` now do; the comments of `entries`,
`resyncing`, `leaderLast` and `behindLeader` agree with the code. The
`MAX_LOG` row of the constants ("four `Entries` pages") stands. The
changelog entry is exact (four pages in one `HEARTBEAT_INTERVAL`, probe A).

Traceability. The new unit title is, word for word, once in the step 5g
table of `slices.md` (line 1037, Unit, SC-22) and once in the list of
`resync.test.ts` in the SC-22 section of `traceability.md` (line 227), and
nowhere else. The integration title is unchanged as text (`%i` renders 1),
once in `slices.md` (line 1036) and in the SC-22 and SC-24 sections (lines
226 and 246). `node scripts/check-traceability.mjs` exits 0.

## Checks

Run in the devcontainer image (`qrew-devcontainer:local`) on the copy
`q3`, the repository's `node_modules` mounted read only.

| Command                                                                                   | Result                                                                     |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `npx tsc -p . --noEmit`                                                                   | exit 0, no output (after the generated `paraglide` folders were copied in) |
| `npx oxlint --type-aware packages tests`                                                  | "Found 0 warnings and 0 errors." on 197 files, 265 rules; exit 0           |
| `npx vitest run --project unit --project integration` (through `runin.sh`)                | "Test Files 50 passed (50)", "Tests 1063 passed (1063)"                    |
| `npx prettier --check` on the six files of the change and `docs/platform/05-testing`      | "All matched files use Prettier code style!"; exit 0                       |
| `node scripts/check-traceability.mjs`                                                     | exit 0                                                                     |
| `FUZZ_COUNT=200 runin.sh <copy> --project integration tests/integration/zz-trace.test.ts` | 588 of 600 ok, on `q3` and on `base`, the same seeds failing               |

Not run: `gate`, the end-to-end tests and jscpd; the commits, the copy
being no git repository.

## Checklist results

| Item                    | Result (pass, fail, n/a) | Note                                                                                                                        |
| ----------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| implementation B1       | pass                     | Type check, lint, format and tests pass on the copy; `gate` not run.                                                        |
| implementation B2       | pass with F2             | The new row is written, cites SC-22 at its level, and asserts the requests and the log; the bound of 1 holds at 120 phases. |
| implementation B3       | pass                     | No browser API; the pipeline's dependencies are unchanged.                                                                  |
| implementation B4 to B6 | n/a                      | No string, dependency, secret or personal data in the diff.                                                                 |
| implementation M1       | pass with F3             | Names follow the protocol; the design class lacks the attribute.                                                            |
| implementation M5       | pass with F1             | Two mutants of three are caught; the check of the leader is not.                                                            |
| implementation M6       | pass                     | Fake clock and network only; no loop without a bound in the new test.                                                       |
| implementation M7       | n/a                      | No commit to read.                                                                                                          |
| implementation M8       | pass with F3             | Changelog, `slices.md` and the matrix follow; the protocol needed no change.                                                |
| implementation M9       | pass with F1             | No feature file changed; one condition that no test needs.                                                                  |
| implementation m1       | pass with F4             | Changelog prefix; one comment.                                                                                              |

## Corrections after this review

| Finding | Status                                                                                                                                                                                                                                                                                                                                                        |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1      | Fixed: the reviewer's probe F is a unit test in `resync.test.ts` ("the last entry that a former leader's `Heartbeat` showed does not count once another leader leads"). With F2's clearing in `leaderChanged` the leader check and the clearing each cover the case, so the test fails only with both removed (checked: two `ResyncRequest` in place of one). |
| F2      | Fixed: `leaderLast` is cleared in `forget` and in the follower branch of `leaderChanged`.                                                                                                                                                                                                                                                                     |
| F3      | Fixed: `class-design-session.puml` lists `- leaderLast : ParticipantId × number [0..1]`, rendered again.                                                                                                                                                                                                                                                      |
| F4      | Fixed: the CHANGELOG entry starts with "Session logic:", and the `leaderHeartbeat` comment says that it keeps the leader's last entry.                                                                                                                                                                                                                        |
| N1, N2  | Noted, nothing to change: the fuzz proposes fewer actions than a page; a duplicated page was already bounded the same way.                                                                                                                                                                                                                                    |
