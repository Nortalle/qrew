# Review: fix of the `ELECTION_WAIT` restarted at each `Heartbeat` (implementation)

- Date: 2026-12-22
- Reviewer: subagent, skill `implementation`, with `test-strategy` and
  `project-conventions`
- Inputs: the uncommitted working tree of `slice/platform-error-cases`
  (`git diff`, on commit `10d7529`):
  `packages/core/src/session/leadership-runner.ts` (`elect()` and the new
  field `awaited`), the new unit test of
  `packages/core/src/session/leadership.test.ts` ("SC-19: a candidate skips
  the first in rank `ELECTION_WAIT` after its election started, ..."), and
  the line under "Fixed" in `CHANGELOG.md`. Not reviewed: the change to
  `docs/platform/04-design/message-protocol.md` and its "Changed" line, a
  separate deliverable. Read with them: rules P-ELECT-01 to P-ELECT-04 of the
  message protocol, the finding F1 of
  `docs/reviews/platform-06-protocol-kept-follower-r2.md`, the strategy,
  `traceability.md` and `slices.md`. No diagram changed.
- Verdict: approved with corrections

## Findings

| ID  | Checklist item | Severity | Location                                                                                                                                                                      | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Proposed correction                                                                                                                                                                                                                                                                                         |
| --- | -------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | M8, B2         | major    | `docs/platform/05-testing/traceability.md`, SC-19, "Unit:" list of `packages/core/src/session/leadership.test.ts` (line 203); `docs/platform/05-testing/slices.md`, section 5 | Both documents list the unit tests of this file by title, and the tests that slice 5 adds to an earlier slice's code have their own line in section 5 of `slices.md`. The new title is in neither. `node scripts/check-traceability.mjs` passes all the same, since it checks files, not titles.                                                                                                                                                                   | Add the title to the SC-19 unit list of `traceability.md` and a line for it in section 5 of `slices.md`, in the same commit as the fix.                                                                                                                                                                     |
| F2  | Producer 9, M5 | minor    | `leadership.test.ts`, the new test, `for (let beat = 0; beat < 3; ...)`                                                                                                       | The number of beats is a literal, though the title speaks of `ELECTION_WAIT`: the test passes because 3 × `HEARTBEAT_INTERVAL` is more than `ELECTION_WAIT` today. If the timing values are tuned (DR-07) so that `ELECTION_WAIT` is 3 s or more, it fails though the code is right. The beats after the skip (at 2 s and 3 s) also reach a Chloe that already leads, where they are handled as a meeting of two groups, which the test does not mean to exercise. | Derive the loop from the constants, for example beats while the time passed is under `ELECTION_WAIT`, each `HEARTBEAT_INTERVAL` apart, and assert right after `ELECTION_WAIT` has passed. Optionally assert just before it that Chloe does not lead yet, so that "not before, not restarted" is both shown. |
| F3  | m1             | minor    | `leadership-runner.ts`, JSDoc of `elect()` and of `heartbeat()`                                                                                                               | The JSDoc of `elect()` still reads "another waits ELECTION_WAIT for its EpochStarted, then skips it and ranks again", and that of `heartbeat()` "starts its election as if that leader were gone": neither says that an election started again keeps the wait under way for an unchanged first in rank. Only the inline comment does.                                                                                                                              | One clause in the JSDoc of `elect()`: a wait under way for the same first in rank goes on.                                                                                                                                                                                                                  |
| F4  | m1             | minor    | `leadership-runner.ts`, `settle()` and the field `awaited`                                                                                                                    | `awaited` is not cleared when the election ends (`settle()`, `forget()`), unlike `skipped` and `gone`. It cannot be read stale (see the notes): `elect()` reads it only as a candidate with a timer running. But that safety rests on an invariant that is written nowhere: as a candidate, `timer` is always the `ELECTION_WAIT` of `awaited`.                                                                                                                    | Either clear `awaited` in `settle()` with the rest of what the election kept, or state the invariant in the field's comment.                                                                                                                                                                                |

## Checklist

| Item       | Answer     | Note                                                                                                                                                                                                                                                                                                                                                              |
| ---------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1         | pass       | In the devcontainer image, on the working tree: `npx prettier --check .`, `npm run typecheck`, `npm run lint` (0 warnings, 0 errors, no dependency violation), `node scripts/check-traceability.mjs` (exit 0), `vitest run --project unit --project integration` (43 files, 796 tests passed). Adapter, build and end-to-end not run: nothing they cover changed. |
| B2         | fail       | F1 (the test exists, cites SC-19 and asserts the outcome; the documents do not list it).                                                                                                                                                                                                                                                                          |
| B3         | pass       | No browser API, time only through the clock port.                                                                                                                                                                                                                                                                                                                 |
| B4, B5, B6 | n/a / pass | No string, no dependency, no secret or personal data.                                                                                                                                                                                                                                                                                                             |
| M1         | pass       | No design name changed; `awaited` is private. The behaviour is what P-ELECT-02 says.                                                                                                                                                                                                                                                                              |
| M5         | pass       | In a scratch copy, with `leadership-runner.ts` of `HEAD` and the new test: the new test fails at its only assertion (`follows(chloe, chloe)` false), the 62 others pass. With the fix: 63 pass.                                                                                                                                                                   |
| M6         | pass       | Fake clock, no sleep, no retry.                                                                                                                                                                                                                                                                                                                                   |
| M7         | n/a        | Not committed. The intended type `fix:` fits.                                                                                                                                                                                                                                                                                                                     |
| M8         | fail       | F1. `CHANGELOG.md` is in step (see the notes). The protocol needs no change: the code now does what P-ELECT-02 already says.                                                                                                                                                                                                                                      |
| M9         | pass       | No feature file changed; nothing beyond the defect.                                                                                                                                                                                                                                                                                                               |
| m1         | fail       | F3, F4. No `any`, no assertion, the comment says why.                                                                                                                                                                                                                                                                                                             |
| m2         | pass       | "first in rank", "candidate", "skips" are the protocol's words.                                                                                                                                                                                                                                                                                                   |
| Others     | n/a        | No slice plan, screen, UI component, ADR item, CI job or manual item.                                                                                                                                                                                                                                                                                             |

## Notes

**Correctness, path by path.** `elect()` has six callers. Three
(`silenceOf`, `awayOf`, `leaveOf`) go through `follows()`, which is false for
a candidate: they only ever start a first election, from the role follower,
where the previous `awaited` is ignored and a full wait starts, as before.
Three can call it during an election:

- the `Heartbeat` branch (P-ELECT-04), the defect: the first in rank
  unchanged, the wait goes on; changed (the one awaited no longer heard, away
  or leaving, or a senior heard again), a full wait starts for the new one,
  as before;
- `visible()`: a hidden candidate has no timer (`elect()` cancels it when
  hidden), so a full wait starts when the page is visible again, as before;
  a candidate already visible with a wait under way now keeps it instead of
  restarting it, the only change of behaviour outside the defect, and in the
  direction of P-ELECT-02;
- the `ELECTION_WAIT` callback: `wait()` clears `timer` before it runs the
  callback, so the previous `awaited` is ignored, the one awaited is skipped
  and a full wait starts for the next in rank, or the device leads.

The other exits are unchanged: decided against its own branch (returns before
anything, as before); a held epoch followed (`follow()` calls `settle()`,
which cancels the timer); hidden, nobody present, or first itself (each now
cancels the timer explicitly, where the single `cancelTimer()` did before;
`lead()` then calls `settle('catchingUp')`). Every path either cancels the
timer, replaces it, or keeps it for the same first in rank: no path leaves a
timer that the old code would have cancelled, other than the kept wait.

**Can `awaited` go stale?** It is read only when the role is candidate and a
timer runs. The role leaves candidate only through `settle()`, which cancels
the timer; the two other users of `timer` (the acknowledgements' wait in
`lead()` and in the merge's keeping, and `ENTRIES_WAIT`) run only after
`settle('catchingUp')`, and `routeChanged()` checks that role. `elect()` is
never reached while leading or catching up (`follows()` and `visible()`
exclude it, and the `Heartbeat` branch needs a leader other than itself). A
new election after following someone starts from the role follower with no
timer, the skipped set cleared by `settle()`. So the value read is always the
one that the running timer's callback will skip. F4 asks to write this down.

**First in rank changing during the wait.** Without a call to `elect()`
(silence, `Away` or `Leave` of the one awaited while a candidate), nothing
ranks again until the wait ends, as before the fix. With a `Heartbeat` of the
former leader in between, the device ranks again and starts a full wait for
the new first in rank, also as before. A member that flaps between heard and
silent could still restart the wait at each change; that is not new and no
fuzz run showed it.

**Fuzz.** The fix was ported into a scratch copy that holds the earlier
review's fuzz and its `RULE` switch (never the repository), 600 runs (200
seeds, 3 to 5 devices) each:

| Variant                                                     | Without the fix (earlier review) | With the fix                                                                        |
| ----------------------------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------- |
| No rule (`RULE=0`)                                          | 42                               | 42, the same runs                                                                   |
| Widened P-KEPTFOLLOWER-02 (`RULE=1`)                        | 46                               | 42, the same runs as with no rule: seeds 11, 41, 80 and 162 with 5 devices converge |
| Rule for a decided part only (`RULE=2`)                     | 42                               | 42, the same runs                                                                   |
| Widened rule and that review's `Heartbeat` guard (`RULE=3`) | 42                               | 42, the same runs                                                                   |

The fix alone repairs none of the 42 and breaks none; with the widened rule
it does what that review's guard did. That guard and this fix differ: the
guard ignores a later such `Heartbeat` altogether, the fix ranks again and
keeps the wait only if the first in rank is the same, which also follows a
change of who is heard.

**Test.** Unit level, in the `describe` of an election, next to the DR-07
test of the same `Heartbeat`; the title cites SC-19, the scenario that
P-ELECT-02 names, in the strategy's form. It drives the session logic through
messages and the fake clock and asserts an outcome (Chloe leads), not the
timer or the field. See F2 for its literal count of beats.

**CHANGELOG.** The line is under "Unreleased", "Fixed", says what was wrong
and what a participant gets, and cites P-ELECT-02. "its former leader" is
exact: the `Heartbeat` is from the leader it followed. No correction.
