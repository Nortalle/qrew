# Review: slice 5, step 5g, F3, a member numbered disconnected that never left (implementation)

- Date: 2026-12-24
- Reviewer: subagent, skill `implementation`, with `test-strategy`,
  `class-diagrams` for the changed diagram and `project-conventions`
- Inputs: the uncommitted working tree on top of `b85a135`
  (`slice/platform-error-cases`): `session/leadership/election.ts`,
  `session/leadership/parts.ts`, `session/leadership-runner.ts`,
  `session/session-logic.ts`, `election.test.ts`,
  `tests/integration/disconnection.test.ts`, `class-design-leadership.puml`
  with its SVG, `CHANGELOG.md`; read against `message-protocol.md`
  (P-NEVERLEFT-01 to P-NEVERLEFT-05, P-ORDER-36) and the "5g: F3" rows of
  `slices.md`
- Verdict: approved with corrections

`memberBeat` does what P-NEVERLEFT-02 and P-NEVERLEFT-04 say, and I found no
defect in it. Each of its six guards is needed by a test, the 20 new tests
that can fail without the change do fail on `b85a135`, and in the timing cases
the member is listed connected everywhere within 1,000 ms of the link carrying
again. Dropping the "sent `Leave`" guard is right (see Notes). The corrections
are about what is not pinned or not written down:

- Three behaviours have no test: the `realAddress` kept, the `Entry` sent at
  once, and what the leader itself is told (F1, F2).
- The change in `session-logic.ts` is wider than the producer describes. It is
  the consistent reading of SC-23 and SC-24, not a new choice, but it changes
  what `b85a135` shows outside F3: there, a device that came back through a
  merge could be left with "⟨its own name⟩ is back" on its own screen. The
  maintainer should know, and the CHANGELOG and the design note should say it
  (F3).
- The matrix does not list the new tests (F4).
- One fuzz run that converged before no longer does (seed 147, 3 devices).
  Its cause is not in this change: a leader whose own replica lists it
  disconnected, which no rule brings back. That state is the most frequent
  reason a fuzz run does not converge, before and after (19 and 20 of the 42
  and 41 runs). It needs a rule, so it is the maintainer's (F5).

Over 600 fuzz runs, 558 converge before and 559 after.

## Findings

| ID  | Checklist item                       | Severity | Location                                                                                 | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Proposed correction                                                                                                                                                                                                                                                             |
| --- | ------------------------------------ | -------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | implementation M5                    | major    | `election.ts` `memberBeat`, `session.readmit(member, listed.realAddress, app)`           | The `realAddress` that the `participant-rejoined` entry carries is not tested. Three mutants survive the 918 tests: always `true` (R1), always `false` (R2), negated (R3). Every member of every test has `realAddress` false and no new test reads the entry. The comment of `memberBeat` states "with its kept realAddress"; a wrong value would change the member's address on every device, silently.                                                                                                                                                                                                                                                                | A unit test with a member whose `realAddress` is true (and one false), asserting the `realAddress` of the `participant-rejoined` entry and of the member afterwards.                                                                                                            |
| F2  | implementation M5                    | minor    | `election.ts` `memberBeat`, last two lines; `election.test.ts`                           | Two more mutants survive. B1: the `Entry` is not broadcast; the followers then get it through the gap that the next `Heartbeat` shows and a `ResyncRequest`, within the `2 * HEARTBEAT_INTERVAL` that the tests wait. K2: the replica is kept with no events, so the leader tells nothing and ends no handshake; no test reads what the leader shows (the integration probe shows `participantBack` on the leader with 3 devices, `connectedAgain` with 2).                                                                                                                                                                                                              | In the first unit test, assert right after the `Heartbeat` arrives and `world.settle()` (no time passed) that the followers hold the entry, and that the leader shows `participantBack` with the member's name.                                                                 |
| F3  | implementation M8; visible behaviour | minor    | `session-logic.ts` `keep`; `CHANGELOG.md`; `class-design-session.puml`, note of the view | "Its own return tells nothing" is the consistent reading: the returner's text is `connectedAgain` (SC-23, SC-24), and the design note already says that a device is never told its own disconnection. But it is not only F3's. On `b85a135`, a device applies a `participant-rejoined` entry about itself in 46 of 600 fuzz runs (merges), and in 19 device end states the lasting message was `participantBack` with the device's own name; after, 12 of them show `connectedAgain` and 7 another member's `participantBack`. The CHANGELOG entry and the design note say nothing of it. One test kills the removal of the check, and its title does not name the rule. | Tell the maintainer. Add a sentence to the CHANGELOG entry and to the note of `class-design-session.puml` next to "a device is never told its own disconnection". Add `expect(codes(chloe)).not.toContain('participantBack')` to the test that caught it, or a test of its own. |
| F4  | implementation B2, M8                | major    | `docs/platform/05-testing/traceability.md`, SC-22 and SC-24                              | The matrix lists each file's tests by their sentences, and the F1 commit of this step added its own. The diff does not touch `traceability.md`: none of the 26 new tests is listed (no "never left", no P-NEVERLEFT in the file). `check-traceability.mjs` passes because it does not check sentences.                                                                                                                                                                                                                                                                                                                                                                   | Add the nine unit sentences and the two integration sentences under SC-22 and SC-24 (and SC-28, SC-29 for the two tests that cite them).                                                                                                                                        |
| F5  | rule consequence (outside the diff)  | minor    | `election.ts`; P-NEVERLEFT-02; fuzz seed 147, 3 devices                                  | A leader whose own replica lists it disconnected stays so for good: it hears no `Heartbeat` of its own, and a merge readmits only the other group's members. The state exists on `b85a135` (19 of its 42 non-converging runs end in it). It comes from P-RESUME-04's case: a leader reloads, numbers the others disconnected alone, and they apply those entries while still following it in the older epoch; one of them is later elected. Seed 147/3 converged before by chance (the new leader's summary named it alone and the other branch was kept); now the new leader readmits its follower, its branch is kept, and it stays disconnected.                      | The maintainer's: either a rule (a leader caught up that finds itself listed disconnected numbers `participant-rejoined` for itself in its upkeep), or leave it to F4's group with this seed as its case. Not a correction of this change.                                      |
| F6  | implementation B2 (plan)             | minor    | `slices.md` line 1024, "5g: F3, L7"; `disconnection.test.ts`, the gap case               | The producer wrote the gap half and left the diverged-log half for L7. That is acceptable: the divergence needs a merge with the member in both summaries, which L7 builds, and the repair is the resync's, not `memberBeat`'s. In the fuzz, 4 of the 6 runs with a readmission readmit a member holding entries of another branch, and none ends with a log apart. But the row is one row, and it must not be marked written by this group.                                                                                                                                                                                                                             | Split the row in `slices.md`: the gap case under "5g: F3" (written), the diverged case under "5g: L7" (open). Or leave the row open and say so in the commit.                                                                                                                   |
| F7  | implementation B2                    | minor    | `disconnection.test.ts`, the 16 timing cases                                             | (a) The row cites SC-22, SC-23 and SC-24; the titles cite SC-22 and SC-24. (b) The bound is the row's 10 s; the measured time is 200 to 1,000 ms in the 16 cases, so a readmission several seconds late would pass.                                                                                                                                                                                                                                                                                                                                                                                                                                                      | (a) Cite SC-23 or drop it from the row (the cases assert nothing of what the member itself shows). (b) Optional: assert `2 * HEARTBEAT_INTERVAL`, the unit test's own bound.                                                                                                    |
| F8  | implementation m1; producer guide 15 | minor    | `session-logic.ts`, comment of `keep`; `election.ts`, comment of `memberBeat`; test file | (a) Both comments were edited without a reflow: lines of 104 characters next to lines of 20. (b) The unit test "for a member listed disconnected that sent `Leave`" passes with and without a `Leave` guard, so it tests `leaveOf`, which the SC-29 test above it already does; keep it only as the row's "not for a member that sent `Leave`". (c) jscpd finds one new clone in `election.test.ts` (lines 433 to 440 and 453 to 460): the `Heartbeat` body and `arrives`, written out in five tests.                                                                                                                                                                    | (a) Reflow. (b) Nothing, or say in its title that the leader removes it at its `Leave`. (c) A helper `beat(world, to, from, leader, e)`.                                                                                                                                        |

## Checklist results

| Item                      | Result (pass, fail, n/a) | Note                                                                                                                                                                                                                                                         |
| ------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| implementation B1         | pass                     | For what I ran (Measurements): format, type check, lint with depcruise and the dependency rules, traceability, diagrams, the 918 unit and integration tests with coverage. Not run: adapter tests, build, end-to-end; no adapter, screen or catalog changes. |
| implementation B2         | fail                     | F4, F6, F7. The two "5g: F3" rows are written, each clause of the unit row has its test, and the tests cite P-NEVERLEFT-02, -04 and -05.                                                                                                                     |
| implementation B3         | pass                     | No browser API, time or randomness in the changed code. depcruise: no violation (269 modules, 1,140 dependencies, one more than before: `merging` is a method of a part already linked).                                                                     |
| implementation B4         | n/a                      | No string added; `participantBack` and `connectedAgain` exist.                                                                                                                                                                                               |
| implementation B5, B6     | pass                     | No dependency added; nothing secret in the diff.                                                                                                                                                                                                             |
| implementation M1         | pass                     | `memberBeat` sits with `silenceOf`, `awayOf`, `leaveOf`, `backOf`; `ElectionLinks.merges` gains `merging`, and the diagram's dependency label says so.                                                                                                       |
| implementation M2, M3, M4 | n/a                      |                                                                                                                                                                                                                                                              |
| implementation M5         | fail                     | 20 of 26 mutants that change behaviour are killed, the six guards among them. Survivors: R1, R2, R3 (F1), B1, K2 (F2), and X2, equivalent. See Measurements.                                                                                                 |
| implementation M6         | pass                     | Fake clock and fake network only; no sleep, no retry. The `for` loops advance the fake clock by fixed steps.                                                                                                                                                 |
| implementation M7         | n/a                      | Nothing committed yet.                                                                                                                                                                                                                                       |
| implementation M8         | fail                     | F3, F4. The CHANGELOG has its entry under "Changed"; `slices.md` unchanged, step 5g stays open, which is right.                                                                                                                                              |
| implementation M9         | pass                     | No feature file changed. Every line of `memberBeat` is reached; F8 (b) for one test that pins nothing new.                                                                                                                                                   |
| implementation M10        | n/a                      |                                                                                                                                                                                                                                                              |
| implementation m1         | fail                     | F8 (a). No `any`, no assertion, no `TODO`.                                                                                                                                                                                                                   |
| implementation m2         | pass                     |                                                                                                                                                                                                                                                              |
| implementation m3         | pass                     | Unit and integration: 1.9 s in the image for 918 tests.                                                                                                                                                                                                      |
| test-strategy (levels)    | pass                     | The rule is tested through `SessionLogic` and its fakes at unit level, and on `FakeWorld` with the test app at integration level.                                                                                                                            |
| test-strategy (coverage)  | pass                     | `domain/**` and `protocol/**`: 100 % branches, the threshold. Changed files, see Measurements.                                                                                                                                                               |
| class-diagrams B1         | pass                     | `scripts/diagrams.sh check`: all 32 diagrams compile, SVGs up to date. `class-design-leadership.svg` looked at as an image, whole and around `Election`.                                                                                                     |
| class-diagrams B2, B3     | pass                     | `memberBeat(member, leader, e)` has the code's signature and place; the label "stopsFollowing, awaitsSnapshot, clearAside, merging" matches `ElectionLinks`. The box grows by one line; nothing moves or overlaps.                                           |
| class-diagrams M5         | fail                     | F3: the session diagram's note does not say that a device is not told its own return.                                                                                                                                                                        |
| project-conventions       | pass                     | English; files in place; `prettier --check .` passes; one changelog entry.                                                                                                                                                                                   |

## Measurements

All in the devcontainer image, on copies of `b85a135` ("before") and of the
working tree ("after"); the copy is the same, file by file, as the nine
changed files. Scratch files:
`/tmp/claude-1000/s/198089657497/scratchpad/rev10b`.

- **Gate.** `prettier --check`, type check, lint (oxlint, depcruise,
  `check-dependency-rules.mjs`), `check-traceability.mjs`: pass.
  `diagrams.sh check`: pass.
- **Tests.** Before 892 pass, after 918 pass (50 files): 9 unit and 17
  integration tests added.
- **The new tests on `b85a135`.** With the two new test files copied in, 20
  of the 26 fail: the 16 timing cases (the member is still listed
  disconnected after 10 s), the gap case, and three unit tests (the
  readmission, the resync at the entry, the merge dropped). The six that pass
  are the five "numbers nothing" tests and the `Leave` test, as they must.
- **Timing cases, after.** Listed connected on every device 200 to 1,000 ms
  after the link carries again, in all 16 (2 and 3 devices, `SILENCE_TIMEOUT`
  plus 100, 500, 1,000, 2,500 ms, phases 0 and 370 ms). The member's own
  screen shows no new message and was never "disconnected".
- **Mutation.** 26 mutants and a control, each against the 918 tests.
  - Killed (20): each of the six guards removed (G1 to G6: 4, 1, 1, 1, 1, 1
    failing tests), both epoch guards removed, the status check loosened or
    inverted (56 and 73 failures), the replica not kept, the call site removed
    (the same 20 tests as on `b85a135`), the sender passed as the leader, the
    leader's own epoch passed, the self check of `session-logic.ts` removed (1
    test, the hidden-page one) or inverted.
  - Survive (6): R1, R2, R3 (F1); B1, K2 (F2); X2, the call moved after
    `meets`, equivalent since `meets` does nothing for a member naming this
    leader.
  - Not mutants, checks: the `Leave` guard put back (918 pass); a probe that
    throws when a member in `leaving` reaches the readmission (918 pass, never
    reached); the call made for every sender, an extra "member heard" guard,
    the epochs compared by number (918 pass each, equivalent).
- **Coverage of the changed files** (unit and integration). `election.ts`:
  branches 90.47 % before, 90.18 % after; `session-logic.ts` 90.38 % to
  91.5 %; `leadership-runner.ts` 100 %. In `memberBeat` every guard is taken
  both ways; the two branches never taken are the missing replica or app and
  an applied entry that is undefined, as in the sibling operations. The
  readmission runs 27 times in the suite.
- **Fuzz, 600 runs** (seeds 1 to 200, sizes 3, 4 and 5), with a counter of
  readmissions added to the "after" copy. Before 558 converge, after 559.
  46 digests differ.
  - 6 are runs with a readmission (8 readmissions in all): 21/4, 29/3, 70/4,
    147/3, 188/4, 194/5. No run with a readmission keeps its digest. 29/3 and
    194/5 did not converge and now do (194/5: 15,959 frames before, 3,311
    after); 147/3 converged and no longer does (F5); 21/4 and 70/4 still do
    not; 188/4 converges on both sides.
  - 40 are runs with no readmission and the same number of frames. A variant
    of the working tree without the self check of `session-logic.ts` differs
    from `b85a135` on the 6 runs above and no other, so these 40 are that
    check alone. In 20 only message identifiers differ (one message fewer was
    told); in the others a device's lasting message changes (F3).
  - Only 2 of the 6 are the plain case of P-NEVERLEFT-01. The other 4 are
    members that applied a reloaded leader's entries while following it in the
    older epoch, then followed a new leader: the rule readmits them there too.
- **Dependencies.** depcruise with the repository's configuration: no
  violation.
- **Duplication.** jscpd through `npx`, not added to the repository:
  `packages/core/src` without tests, 2 clones (31 lines) before and after;
  the three changed code and test files, 5 clones before, 6 after (F8).

## Notes outside the checklist

- **The dropped "sent `Leave`" guard is redundant.** A member is in `leaving`
  and still listed only while this device follows or catches up: `leaveOf`
  removes it at once on a leader caught up, merge or not, and every way to
  lead goes through `lead`, the catching up and `leaderUpkeep`, which removes
  those that left before anything else runs. `memberBeat` returns while
  catching up. `removeLeaving` and `memberBeat` need the same replica and
  app. And a device that left has no replica and sends no `Heartbeat`. The
  probe above never fires.
- **Epochs are compared by number.** Two leaders can hold the same epoch
  number (seen in the fuzz traces); the `leader` guard is what tells them
  apart, and its removal fails four tests.
- **A member mid-election is readmitted too**, if its `Heartbeat` still names
  this leader in its epoch; the leader's next `Heartbeat` ends that election.
  This is the rule as written and the wanted outcome.
- **A loss that comes and goes** numbers a `participant-disconnected` and a
  `participant-rejoined` each time, and the member takes the lowest seniority
  each time (SC-21). `MAX_LOG` bounds the log. Seed 29/3 shows both entries
  numbered in the same millisecond.
- **Before this step.** In the runs of F5 the two sides stall first: the
  reloaded leader waits for a summary, and its former followers, which
  applied its new entries without following its new epoch, send
  `Heartbeat`s that name it in the older epoch, which P-NEVERLEFT-04 leaves
  to a merge that does not start. That is F4's group (P-RESUME-04).

## Corrections after this review

| Finding | Producer's action                                                                                                                                                                                         |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1      | The readmission test runs with Ben publishing a real address and without: the entry's `realAddress` and the listed member's equal the one kept. The three `realAddress` mutants now fail.                 |
| F2      | The same test reads the entry on Chloe right after Ana numbers it, before any `Heartbeat` of Ana's, so only the broadcast brings it, and checks Ana's `participantBack` message. Both survivors now fail. |
| F3      | The CHANGELOG and the `class-design-session.puml` note state that a device's own return tells nothing; reported to the maintainer.                                                                        |
| F4      | `traceability.md` lists the new tests under SC-22, SC-23 and SC-24; the SC-24 row names `election.test.ts`.                                                                                               |
| F5      | Not changed in this group: a rule choice, put to the maintainer.                                                                                                                                          |
| F6      | The `slices.md` row is split: the gap case is F3's, written; the diverged-log case is L7's, still open.                                                                                                   |
| F7      | The timing titles cite SC-23 too. The 10 s bound is the row's own and stays.                                                                                                                              |
| F8      | Both comments reflowed; the `Leave` test removed; the clone removed with a `beatNaming` helper.                                                                                                           |
