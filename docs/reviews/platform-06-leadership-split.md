# Review: slice 5 refactoring, step 8, the leadership runner split (implementation)

- Date: 2026-12-24
- Reviewer: subagent, skill `implementation`, with `class-diagrams` for the
  changed and new diagrams and `project-conventions`
- Inputs: the uncommitted working tree on top of `0c6e9b3`:
  `packages/core/src/session/leadership-runner.ts`, the new folder
  `packages/core/src/session/leadership/` (six modules, five test files),
  the removed `packages/core/src/session/leadership.test.ts`,
  `packages/core/src/testing/scenarios.ts` and `envelopes.ts`;
  `docs/platform/04-design/diagrams/class-design-session.puml`,
  `class-design-leadership.puml`, `class-design-session-uses.puml` and their
  SVGs, `docs/platform/04-design/README.md`, `to-be-refactoring.md`,
  `docs/platform/05-testing/traceability.md` and `slices.md`, `CHANGELOG.md`
- Verdict: approved with corrections

The code changes no behaviour that any measurement below can see. Over 1,200
fuzz runs of my own (600 of them on seeds that the producer did not run),
every frame sent and the final state are the same before and after; the
producer's 2,100 digests are the same too. 109 pairs of mutants placed at the
same spot on both sides give the same kill result, pair by pair, with the
same failed tests. The 70 tests are the same 70, with the same bodies. The
corrections are on the documents and on what the types promise: the diagram
draws read-only views that no code is typed against (F1), and a few
sentences of the documents say more than the code does (F2 to F5).

## Findings

| ID  | Checklist item                                      | Severity | Location                                                                                                                                                          | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Proposed correction                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | --------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | implementation M1; class-diagrams M5                | major    | `class-design-leadership.puml` lines 572, 575, 579; `leadership/election.ts` line 61; `leadership/group-meeting.ts` line 18; `leadership/parts.ts` lines 50 to 56 | The diagram draws `GroupMeeting ..> LeadershipView`, `MergeCoordinator ..> LeadershipView` and `MergeCoordinator ..> GroupView`, and the to-be gives `GroupView` as read-only. In the code no part is typed against either interface: each holds `LeadershipParts`, whose five fields are the concrete classes. `LeadershipView` and `GroupView` appear once as a declaration and once in an `implements` clause, nowhere else. Checked with `tsc` in a copy: with both interfaces deleted, and with `GroupMeeting` calling `election.becomeLeader()`, `catchUp.stop()` and `kept.forget()` (three links that the design does not have), `tsc --noEmit -p packages/core` exits 0. So the set of links and the split between reads and writes are a convention that only a reader checks.                                       | The maintainer's choice. Either give each part a record typed with what it may use (for example `election: LeadershipView & Pick<Election, 'raiseEpoch' \| …>`), so that the compiler refuses a link that the design lacks; or remove the two interfaces from the code and redraw the three arrows to the classes, with the operations read on their labels. In both cases the diagram and the code then agree. |
| F2  | implementation M8 (docs in step)                    | minor    | `to-be-refactoring.md` lines 116 and 117                                                                                                                          | "`KeptBranch` numbers with a private method, the only place that numbers inside the leadership runner": `Election.disconnectSilent` and `Election.removeLeaving` (`election.ts` lines 479 and 492) also number an entry, keep the replica and send `Entry` to everyone, each with its own copy of those three lines. Three places number, not one.                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | "No shared `Numbering` class: `KeptBranch` numbers with a private method, and `Election` numbers the departures and disconnections of its upkeep inline, as before."                                                                                                                                                                                                                                            |
| F3  | implementation M8                                   | minor    | `leadership/parts.ts` lines 46 to 48; `to-be-refactoring.md` line 112; `CHANGELOG.md` line 526; the note of `Parts` in `class-design-leadership.puml`             | "Never a field read or written from outside" has one exception that these four places do not state: `Election.catchingUpRole()` hands out the role object, and `CatchUp` writes its fields in five places (`catch-up.ts` lines 96, 185, 206, 231, 232: `acks`, `named`, `source`, `givenUp`). The member table of the to-be foresees it ("CatchUp writes only inside CatchingUp") and the comment of `CatchingUpRole` says it, so the gap is in the general sentences only; lowered from major for that reason. These writes are not among the 49 operations counted. `MergeCoordinator.current()` likewise hands the changeable `Merge` to the facade, which only passes it back.                                                                                                                                             | Add the exception where the rule is stated: "but the catching up's data, which `Election` holds in its role and `CatchUp` writes". Moving `named`, `acks`, `givenUp` and `source` into `CatchUp` would remove it; that is a change for a later step, if wanted.                                                                                                                                                 |
| F4  | implementation M8, lowered                          | minor    | `docs/platform/05-testing/slices.md` lines 445 and 956 (also 777, 840 to 844); `leadership/merge-coordinator.test.ts` line 565                                    | Two rows of the plan name the wrong test file for five tests. Line 445 gives `election.test.ts` for four tests that are in `catch-up.test.ts` ("a source answers `EntriesRequest` …", "a new leader sends `EntriesRequest` again …", "gives up at once a source that no route reaches …", "gives up a source whose page brings no new entry …"); line 956 gives `group-meeting.test.ts` for "K4: a source whose route changes without closing …", also in `catch-up.test.ts`. Found by matching each title of the plan against the test files. The matrix is right: its 63 titles all sit under the file that holds them, and `check-traceability.mjs` passes; lowered from major for that reason. Lines 777 and 840 to 844, and the comment in the test file, still name `session/leadership.test.ts`, two with line numbers. | Split the two rows by file. For the older notes, either leave them as history or name the new files without line numbers; change the comment to the new path or drop it.                                                                                                                                                                                                                                        |
| F5  | implementation m1, producer guide 15                | minor    | `leadership/election.ts` line 336; `class-design-leadership.puml` line 64                                                                                         | `Election.elect()` is public and drawn `+ elect()`, but neither the facade nor another part calls it (script over the six modules: it is the only public operation of the five parts with no caller outside its class).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Make it `private` and remove it from the diagram.                                                                                                                                                                                                                                                                                                                                                               |
| F6  | class-diagrams m2, M5                               | minor    | `class-design-leadership.puml` and its SVG; `docs/platform/04-design/README.md` line 423                                                                          | The diagram is hard to read: 2,762 by 7,958 px, two notes of 132 and 207 lines of prose that fill most of it, the eleven boxes spread over the whole height (`Parts` near the top, `KeptBranch` and `LeadershipView` at the bottom), and the 16 dependency arrows crossing. `Parts` is drawn in `session/leadership`; the class is in `session/leadership-runner.ts`, and the interface of that folder is `LeadershipParts`. The README row lists the five parts, `Role`, `Merge` and `MergePhase`, not `LeadershipView`, `GroupView` and `Parts`, which the diagram has.                                                                                                                                                                                                                                                      | Move the two long notes out (they repeat the message protocol and the comments of the code), or attach a short one to each part; `together { … }` or hidden links to keep the five parts close. Draw `Parts` in `session` or name it `LeadershipParts`. Add the three names to the README row, or drop the two interfaces (F1).                                                                                 |
| F7  | implementation M1, lowered (the document states it) | minor    | `to-be-refactoring.md` lines 110 to 112; the five parts                                                                                                           | The parts form one knot, not a layering. Measured: 49 operations over 16 of the 20 ordered pairs (the producer's count, confirmed), 75 call sites; 7 of the 10 pairs of parts call each other in both directions; an ad hoc `no-circular` rule of dependency-cruiser finds 7 new import cycles in the folder, all type-only (2 before, both in the domain; 9 after; 0 at run time on both sides); the five parts offer 81 public operations where the runner offered 26, and 19 of its private methods are now public. `MergeCoordinator` alone is 672 lines with 24 public operations and reaches all four others. No part can be built or tested without the four others, and the tests still go through `SessionLogic`, as the to-be asks. The document says "not about twenty" openly; this gives the rest.                | No change asked for this step. For the maintainer, who asked to compare: the split buys smaller files and named links, not independence. If step 10 is to change merge rules safely, F1's typed records would at least make the compiler hold the links.                                                                                                                                                        |
| F8  | implementation M8                                   | minor    | `to-be-refactoring.md`, "As built (step 8)"                                                                                                                       | The list "Where it differs from the target above" leaves out three differences from the member table below it: `heldEpoch`, `heldEntries` and `heldTimer` are still three fields, not "one HeldEpoch"; `mergeStarted` is an inline type, not "a MergeStarted record"; `GroupView` has `namesAsLeader` and `lastEpochOf` and no "live leaders heard" (rule L4, step 10).                                                                                                                                                                                                                                                                                                                                                                                                                                                        | One more bullet with these three.                                                                                                                                                                                                                                                                                                                                                                               |

## Checklist results

Items that apply to a refactoring step with no row of its own.

| Item                    | Result (pass, fail, n/a) | Note                                                                                                                                                                                                          |
| ----------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| implementation B1       | pass                     | For what I ran, see Measurements. Adapter tests, build and end-to-end tests not run: the diff touches `packages/core/src/session` and `testing` only, and no adapter imports them.                            |
| implementation B2       | n/a                      | No new row. The rows keep their tests: same 70 test cases, see Tests.                                                                                                                                         |
| implementation B3       | pass                     | No browser API in the six modules; depcruise: no violation (207 modules, 894 dependencies); the rules match `^packages/core/src/session/`, which covers the new folder.                                       |
| implementation B4       | n/a                      |                                                                                                                                                                                                               |
| implementation B5, B6   | pass                     | No dependency added; nothing secret in the diff.                                                                                                                                                              |
| implementation M1       | fail                     | F1; F7 (lowered).                                                                                                                                                                                             |
| implementation M5       | pass                     | 66 of 109 mutants killed, on both sides alike.                                                                                                                                                                |
| implementation M6       | pass                     | The moved tests use the fake world and clock only.                                                                                                                                                            |
| implementation M7       | n/a                      | Nothing committed yet.                                                                                                                                                                                        |
| implementation M8       | fail                     | F2, F3, F4, F8.                                                                                                                                                                                               |
| implementation M9       | pass                     | No feature file changed; the six helpers moved to the toolkit are each used by two or three test files.                                                                                                       |
| implementation m1       | fail                     | F5. Otherwise: no `any`, no assertion, no non-null assertion, no `TODO`, named exports, kebab-case files.                                                                                                     |
| implementation m2       | pass                     | The names are the to-be's.                                                                                                                                                                                    |
| class-diagrams B1       | pass                     | `npm run docs:diagrams:check`: all 32 diagrams compile, SVGs up to date. Real UML: classes, interfaces, compositions with multiplicities, realizations, dependencies.                                         |
| class-diagrams B2, B3   | pass                     | Every class, field and public operation of the five parts in the diagram is in the code and the reverse (script over the `.puml` and the modules; private methods and ports are left out, as in the session). |
| class-diagrams M2, M3   | pass                     | `Parts` composes the five parts, one each; `Election` its `Role`; `MergeCoordinator` its `Merge [0..1]`.                                                                                                      |
| class-diagrams M5       | fail                     | F1, F6. The 16 labelled arrows name the 49 operations exactly.                                                                                                                                                |
| class-diagrams M7       | pass                     | The runner box of `class-design-session` lost the fields that moved; none is drawn twice.                                                                                                                     |
| class-diagrams m2       | fail                     | F6.                                                                                                                                                                                                           |
| project-conventions B1  | pass                     | English throughout.                                                                                                                                                                                           |
| project-conventions B2  | pass                     | `session/leadership/` is inside the component's folder; test files next to their modules.                                                                                                                     |
| project-conventions B3  | pass                     | See class-diagrams B1.                                                                                                                                                                                        |
| project-conventions B5b | pass                     | The diagram's `' Traces:` line lists the scenarios that the modules and tests cite.                                                                                                                           |
| project-conventions B6  | pass                     |                                                                                                                                                                                                               |
| project-conventions M1  | pass                     | For the deliverable. For this report, see Notes.                                                                                                                                                              |
| project-conventions M5  | pass                     | `CHANGELOG.md`, "Changed", one entry; see F3 for one sentence of it.                                                                                                                                          |
| project-conventions m3  | pass                     | `prettier --check .` passes.                                                                                                                                                                                  |

## Measurements

All in the devcontainer image. `base` is `git archive` of `0c6e9b3`, `after`
a copy of the working tree, both made by me (the six modules checked equal to
the producer's copy, file by file).

| Check                                                   | base                          | after                                                 |
| ------------------------------------------------------- | ----------------------------- | ----------------------------------------------------- |
| Gate: Prettier, `npm run typecheck`, lint, traceability | n/a                           | pass ("gate ok")                                      |
| `npm run docs:diagrams:check`                           | n/a                           | all 32 diagrams compile, SVGs up to date              |
| depcruise, the repository's rules                       | n/a                           | no violation, 207 modules, 894 dependencies           |
| Unit and integration suites                             | 44 files, 850 tests, all pass | 48 files, 850 tests, all pass                         |
| Frame digests, seeds 1 to 200 (600 runs)                | reference, 42 failing runs    | identical, run by run                                 |
| Frame digests, seeds 2001 to 2200 (600 runs, new seeds) | reference, 52 failing runs    | identical, run by run                                 |
| The producer's digest files, 2,100 runs                 | reference                     | identical (the files compared; seeds 1 to 200 re-run) |
| Coverage of the runner, lines                           | 608 of 621                    | 717 of 731                                            |
| Coverage, statements                                    | 708 of 751                    | 819 of 862                                            |
| Coverage, branches                                      | 561 of 614                    | 555 of 609                                            |
| Coverage, functions                                     | 107 of 108                    | 176 of 177                                            |
| Uncovered: lines, statements, branches, functions       | 13, 43, 53, 1                 | 14, 43, 54, 1                                         |
| Mutant pairs (109)                                      | 66 killed, 43 survive         | 66 killed, 43 survive, the same ones                  |
| Import cycles in `session`, type-only included (ad hoc) | 2 (both in the domain)        | 9 (7 new, in `session/leadership`)                    |
| Import cycles at run time (ad hoc)                      | 0                             | 0                                                     |
| jscpd 4.3.0, production code of `session` and `testing` | 1 clone                       | 4 clones                                              |
| jscpd, test code of `session` and `testing`             | 36 clones                     | 36 clones                                             |
| Lines: the runner; its tests                            | 1,625; 2,160                  | 285 and 1,983 in six modules; 2,239 in five files     |
| tplant inventory: types; members of `LeadershipRunner`  | 107; 92 (26 public)           | 118; 33 (26 public)                                   |

The fuzz failures are convergence failures of the harness, present before
this step; the harness never fails its test.

**Coverage.** The facade is covered in full (87 statements, 41 branches). The
uncovered statements are the same 43, line for line once the calls through
`parts` are matched. One branch arm is newly uncovered, from one condition
split: `abandon`'s `if (above !== undefined && this.knownEpoch.isOlderThan(…))`
became `if (above !== undefined) this.parts.election.raiseEpoch(…)`, whose
"no `above`" arm no test reaches. That is 0 more statements and 1 more branch,
not the 3 and 4 that the request reported; measured twice, on the producer's
summaries and on a run of my own.

**jscpd.** The three new clones are the constructors that unpack the ports
(`Election`, `CatchUp` and `MergeCoordinator`, 135 tokens) and `wait` with
`cancelTimer`, now once in `Election` and once in `CatchUp` (15 lines), as
the to-be says ("each its own timer"). With its default limit of 1,000 lines
jscpd skips the old runner and the old test file; the figures above are with
`--max-lines 6000`.

**tplant.** `tplant_compare.py` on the two inventories gives the producer's
output again, byte for byte; the sources of the inventories are the code
reviewed. The 26 public operations of the facade are the same; four of them
differ in a parameter name only (`body` where the old signature destructured).
Every member of the old runner is in one part, except `outsiders` (now
`CatchUp.excluded`) and `fetchesFrom` (inlined).

## What could change behaviour, and the run that shows it does not

A script compared each method of the old runner with the method of the same
name in the parts, calls through `parts` rewritten: 41 bodies are the same;
the others differ by the moves only. Three places are not plain moves.

- **One timer became two.** The old runner had one `timer` for
  `ELECTION_WAIT` and `ENTRIES_WAIT`; arming one cancelled the other. Now
  `Election` and `CatchUp` each have one, and `settle` stops both. They would
  differ if `elect()` ran while the catching up's timer is armed, or if the
  catching up armed its timer during an election. Probes in a copy of each
  side, over the whole suite and 600 fuzz runs: `elect` (1,565 calls in the
  fuzz file) never runs while the role is catching up, on either side;
  never with the catching up's timer armed; `CatchUp.wait` (2,318 calls)
  never with the election's timer armed; `settle` (15,698 calls) never finds
  both armed. The role handed to `acksEnded` (4,274 calls), `requestEntries`
  and `giveUp` is always the current one. No probe fired; the digests with
  the probes in are unchanged.
- **`heartbeat` reads the merge again.** The old code read `this.merge` once,
  before the partner step; `leaderBeat` now reads it after. They differ only
  if the partner step ends the merge and the sender is also the leader
  followed, which needs the device both to lead and to follow. Probe on both
  sides: at each of the 218,960 leader beats of the fuzz file the merge is
  the one read first.
- **`keepBranch` raises the known epoch** where the old code assigned it.
  The same, since `startEpoch` gives an epoch above the one passed; probe:
  2,431 calls, the new epoch always above the known one. Mutants K01 and K02
  give the same result on both sides.

The order of the calls in `heartbeat`, `epochStarted`, `silenceOf`, `forget`,
`lead`, `caughtUp` and `decide` is the old order, read line by line and
covered by the pairs below (H, S, L, T, E, C, M).

## Tests

- The 850 tests have the same full names on both sides; the 70 of the old
  file are in the five new ones (26, 21, 8, 8 and 7), under the same 25
  `describe` titles.
- The 65 `it` blocks are the same text, compared as a multiset after
  whitespace; 348 `expect` calls before and after.
- The helpers moved to `testing/scenarios.ts` (`danSilent`) and
  `testing/envelopes.ts` (`dansSummary`, `linksOf`, `sentTo`, `mergingOf`,
  `leading`) are each used by two or three of the new files.
- The matrix cites 63 of the 70 titles, as before, each now under the file
  that holds it.

## Mutant pairs

109 mutants, each written twice, at the same logical spot of the old runner
and of the part that now holds it: 13 on `heartbeat`, 17 on `epochStarted`,
8 on `silenceOf`, 7 on `forget`, 16 on the election and its edge with the
catching up, 11 on the catching up, 19 on the merge coordinator, 9 on the
kept branch, 9 on the meeting. Each side runs the unit and integration suites
and 120 fuzz runs with the frame digest.

- **No pair differs in its kill result**: 66 killed on both sides, 43
  survive on both.
- All 66 killed pairs fail the same tests on both sides. H07 hangs on both
  sides after its 120 digests (stopped at 240 s).
- 107 pairs have the same digests on both sides. The two others are the two
  mutants that cannot be written the same way, since they are about the
  timer that became two:

| Pair | Fault                                          | base                       | after                       | Why they differ                                                                                                                                             |
| ---- | ---------------------------------------------- | -------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E01  | `settle` does not stop the catching up's timer | survives, 1 digest changed | survives, 7 digests changed | In `base` the timer left over is still the runner's, and the next `wait` cancels it; in `after` nothing cancels `CatchUp`'s, which fires on a dropped role. |
| E02  | `settle` does not cancel the election's timer  | 2 tests fail, 36 digests   | the same 2 tests, 37        | The same, the other way round.                                                                                                                              |

- 58 of the 109 mutants change at least one digest: the harness sees what
  the mutants do, and for 12 of the survivors it sees what no test does.

**Pairs that survive on both sides** (test gaps, there before this step;
"digest" is the number of the 120 fuzz runs that the mutant changes):

| Pair | Mutant                                                                                | Digest |
| ---- | ------------------------------------------------------------------------------------- | ------ |
| H03  | `heartbeat`: the beat is kept only after the replica and self guard                   | 0      |
| H06  | `heartbeat`: the partner step after the meeting step (order)                          | 0      |
| H12  | `heartbeat`: the newer-epoch test of the gone leader dropped                          | 0      |
| H13  | `heartbeat`: a leader beat above the summaries does not tell the host                 | 1      |
| S04  | `epochStarted`: refused does not return                                               | 0      |
| S05  | `epochStarted`: decided against its branch, every `EpochStarted` goes on, no abandon  | 0      |
| S06  | `epochStarted`: its own leader's epoch while decided against: goes on without abandon | 0      |
| S07  | `epochStarted`: decided against, the `follows` test dropped                           | 0      |
| S12  | `epochStarted`: the merge does not hear that it followed (step 5 skipped)             | 37     |
| S13  | `epochStarted`: step 5, the leader-is-not-itself test dropped                         | 0      |
| S14  | `epochStarted`: step 5 ends whatever the leader                                       | 0      |
| S16  | `epochStarted`: held even when the epoch is not newer                                 | 1      |
| L07  | `silenceOf`: `stays` computed after the abandon (order)                               | 0      |
| T02  | `forget`: the merges forget nothing                                                   | 0      |
| T03  | `forget`: the kept branch forgets nothing                                             | 0      |
| T04  | `forget`: the catching up forgets nothing                                             | 0      |
| T05  | `forget`: the meeting forgets nothing                                                 | 0      |
| E01  | `settle`: the catching up's timer is not stopped                                      | 1, 7   |
| E07  | `lead`: `EpochStarted` sent after the catching up starts (order)                      | 81     |
| E11  | `disconnectSilent`: the record of a member merged in stays                            | 0      |
| E12  | `follow`: what it told its leader (`seen`) stays                                      | 4      |
| E13  | `follow`: the summary aside stays                                                     | 0      |
| C03  | `caughtUp`: the `JoinRequest`s aside are not replayed                                 | 0      |
| C04  | `caughtUp`: the merge finishes before it is the leader (order)                        | 0      |
| C06  | `caughtUp`: aside replayed before the pipeline hears of the leader (order)            | 0      |
| C07  | `caughtUp`: `keeping` read after it became the leader (order)                         | 0      |
| C10  | `acksEnded`: the acknowledgement timer is not cancelled                               | 0      |
| M04  | `decide`, own branch kept: names the members in both summaries too                    | 1      |
| M05  | `decide`, kept by its own leader: the other branch is not excluded as a source        | 0      |
| M07  | `mergeSnapshot`: the known epoch does not rise                                        | 0      |
| M08  | `mergeSnapshot`: the `EpochStarted` held is kept                                      | 0      |
| M10  | `joinRequest`: a new return keeps the old record                                      | 0      |
| M11  | `joinRequest`: one that comes while catching up is not kept aside                     | 0      |
| M12  | `groupSummary` on a follower: another leader's summary makes no groups meet           | 21     |
| M15  | `meetAsLeader`: the summary sent before the merge is recorded (order)                 | 0      |
| K01  | `keepBranch`: the known epoch is not raised to the merge's epoch                      | 0      |
| K02  | `keepBranch`: starts above the summaries only, not above the known epoch              | 5      |
| K06  | `finishKeep`: the returner's link is never used                                       | 0      |
| K07  | `finishKeep`: the returner's link read when the `Snapshot` goes (order)               | 0      |
| G01  | `groupSeen`: accepted during another merge                                            | 0      |
| G04  | `meets`: a leader starts the merge even with a record of it                           | 2      |
| G07  | `tellLeader`'s timer: tells again though it leads                                     | 5      |
| G09  | `meets`: a candidate makes groups meet                                                | 2      |

## Notes outside the checklist

- Four of the seven mutants on `forget` survive (T02 to T05): no test sees
  whether the merges, the kept branch, the catching up or the meeting forget
  when the device leaves (SC-29). It was so before the split; the split makes
  it one line per part in the facade, each of which can now be lost alone. A
  test that leaves during a merge and joins again would pin them.
- E07 and S12 survive the tests but change 81 and 37 of 120 digests: the
  order of `EpochStarted` against the start of the catching up, and step 5 of
  `epochStarted`, are held by the fuzz digest only. Step 10 changes rules
  around both.
- The `epochStarted` survivors S05, S06 and S07 are on `letsFollow`, the
  second operation of step 2: no test tells its three conditions apart.
- The request for this review gave the report's name,
  `platform-08-leadership-split.md`. By `project-conventions` section 3 the
  number is the step of the process, and the earlier reports of this
  refactoring are `platform-06-…` (`platform-06-role-merge-phase.md`); the
  name by the rule would be `platform-06-leadership-split.md`. The
  maintainer's choice.
- `scripts/check-dependency-rules.mjs` ran inside the gate on the repository
  itself and passed.
- The untracked `.devcontainer/devcontainer-lock.json`, reported at steps 5
  and 6, is still in the working tree; it is not part of this step.
- jscpd and tplant ran from the image's npm cache, offline; nothing was
  added to the repository. The ad hoc dependency-cruiser rule is in the
  scratch folder.
- The mutant list (`mutants.py`), the probes, the method comparison, the
  digest outputs and every result are in the review's scratch folder,
  `rev8/mine`, `rev8/tools` and `rev8/out`.

## Corrections after this review

| Finding | Producer's action                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1      | Each part now receives the others typed as its own record of links (`ElectionLinks`, `CatchUpLinks`, `GroupMeetingLinks`, `MergeCoordinatorLinks`, `KeptBranchLinks` in `parts.ts`), built from `Pick`s of the classes and from `LeadershipView` and `GroupView`, so the drawn dependencies are what the compiler allows. Probe: `GroupMeeting` calling `election.becomeLeader()` now fails with TS2339. Gate, 850 tests and 600 digests (seeds 1–200) unchanged. |
| F2      | "As built" now says that `KeptBranch` numbers a merge's entries and that `Election`'s leader upkeep numbers the leaving and silent members inline.                                                                                                                                                                                                                                                                                                                |
| F3      | The exception is stated in `parts.ts`, in "As built", in the `Parts` note and in the CHANGELOG entry: the catching up's role, handed by `Election` to `CatchUp`, which writes its fields.                                                                                                                                                                                                                                                                         |
| F4      | Rows 445 and 956 of `slices.md` name `catch-up.test.ts` too; the sentence on 5c's abandon test gives the file where it is now; the comment in `merge-coordinator.test.ts` no longer reads as an instruction to append to the old file. Lines 777 and 840–844 stay: they record slice 5c's plan and its line numbers of that time.                                                                                                                                 |
| F5      | `Election.elect()` is private, and drawn `- elect()`.                                                                                                                                                                                                                                                                                                                                                                                                             |
| F6      | The two long notes go back to `class-design-session`, attached to the facade; `class-design-leadership` is 3,087 × 2,987 px; `Parts` is drawn in the `session` package, with a note on the link records; the README row names `Parts`, `LeadershipView` and `GroupView`.                                                                                                                                                                                          |
| F7      | No code change, as proposed; "As built" states the knot.                                                                                                                                                                                                                                                                                                                                                                                                          |
| F8      | "As built" adds the three differences: the held `EpochStarted` in three fields, `mergeStarted` inline, `GroupView` without the live leaders.                                                                                                                                                                                                                                                                                                                      |
| Name    | The report is saved as `platform-06-leadership-split.md`, by `project-conventions` section 3.                                                                                                                                                                                                                                                                                                                                                                     |
