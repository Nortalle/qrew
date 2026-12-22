# Review — as-is diagrams of the session logic, the domain and the tests

## What was reviewed

Branch `docs/as-is-diagrams`, commits `09bdb30`, `5879557`, `ac81f56`,
`fe6c0f4` and `9499b76` (`git log 2a29d16..HEAD`):

- state machines `state-leadership-runner-election`,
  `state-leadership-runner-merge-start`,
  `state-leadership-runner-merge-decided`, `state-mesh-runner-silence` and
  `state-session-logic-disconnection`;
- class diagrams `class-design-session`, `class-design-session-uses`,
  `class-design-domain` and `class-design-domain-values`;
- `sequence-merge`;
- the seven test diagrams of `docs/platform/05-testing/diagrams/`;
- `docs/platform/04-design/as-is-notes.md` and the README sections that embed
  the diagrams.

Skills: `state-diagrams`, `class-diagrams`, `sequence-diagrams` and
`test-strategy` (reviewer checklists), with `project-conventions`.

The deliverable claims fidelity to the code, so each diagram was checked
against the code and not against the message protocol:
`packages/core/src/session/`, `domain/`, `protocol/`, `testing/`,
`tests/integration/` and `tests/e2e/`. Every diagram was rendered to PNG and
looked at. For the leadership runner, each of the 26 public methods and each
of the 9 places that set a timer was walked to its transition; the mesh
runner and the disconnection fields of the session logic were walked the same
way. The class diagrams and the test diagrams were checked member by member.

Checks run in the devcontainer image: the static gate (format, types, lint,
dependency rules, traceability) passes, and `npm run docs:diagrams:check`
reports "All 40 diagram(s) compile and their SVGs are up to date".

## Verdict

**Changes requested.** The state machines and the sequences are close to the
code and already useful, and the notes' "probable bug" is real (see the
section below). But the deliverable's one promise is fidelity, and it is
broken in places that matter for the refactoring: the session class diagram
draws the identifier-keyed sets as typed by `ParticipantId` where the code
has base64url strings (the very smell the notes want to remove), two
enumerations have literals that do not exist, one merge note states a
clean-up that the code does not do, and the merge state machines miss exits
that the code has. The session class diagram cannot be read as a picture.

## The "probable bug" of the notes (section 2, item 1): confirmed

A scratch integration test (not committed; kept outside the repository as
`asis-kept-by-own-leader.scratch.test.ts` in the session scratchpad)
reproduces it with the real session logic on the fakes:

1. Four devices; a split into {Ana, Ben} and {Chloe, Dan}; Chloe is elected;
   Ben proposes an action, so D-15 keeps Ana's branch.
2. The links carry again, except that Ana's `EpochStarted` never reaches Ben
   (`drop('Ana', 'Ben', ['EpochStarted'])`). Ben decides: `merge.kept = true`,
   no timer.
3. Ana falls silent before a Heartbeat of its new epoch reaches Ben.

Seventy-five seconds later, as the code is:

- Ben was elected and leads alone (epoch 2), with `merge = {kept: true,
partner: Chloe}` still there; `merging()` is true and its Heartbeat still
  names Chloe as its partner;
- Chloe leads Chloe and Dan (epoch 5), with an undecided merge whose partner
  is Ben, and its evidence timer is armed again at each of Ben's Heartbeats,
  because that Heartbeat names Chloe in `merging`;
- Ben drops Chloe's summaries (`groupSummary`: a merge that is not undecided
  returns), so the two groups never merge. All links carry. The split is
  permanent until a `returning()` or `forget()` on Ben.

Control: the same run with Ben's stale merge ended by hand 15 seconds after
Ana's silence converges, with one leader for Ben, Chloe and Dan. So the stale
merge is the cause.

The notes understate the effect: it is not only "busy to returners and no
forwarded handshake" on the stuck device; the stale Heartbeat also keeps the
other leader's undecided merge alive forever, so neither side can merge with
anyone. The window is narrow (the merge's `EpochStarted` lost to a follower
of the kept group, and the kept leader silent before its next Heartbeat,
about one second), but nothing ends it afterwards. Design commit `965b3f1`
(step 5g) does not cover it: it resends the lost `EpochStarted` on a
Heartbeat of the kept leader, which never comes here.

## Findings

Checklist items: SD = `state-diagrams`, CD = `class-diagrams`, SQ =
`sequence-diagrams`, TS = `test-strategy`. "Fidelity" is the deliverable's own
criterion, mapped to the B2 item of each skill.

| ID  | Checklist item      | Severity | Location                                                                         | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Proposed correction                                                                                                                                                                                                                   |
| --- | ------------------- | -------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F01 | CD B2 (fidelity)    | blocking | `class-design-session`: `LeadershipRunner`, `MeshRunner`, `ActionPipeline`       | Identifier-keyed collections are drawn as typed by `ParticipantId` with bounds: `skipped`, `gone`, `leaving`, `givenUp : ParticipantId[0..7]`, `lastHeard : Map<ParticipantId, number>`, and `acks`, `mergedIn`, `beats` "by member". The code has `Set<string>` and `Map<string, …>` keyed by `toBase64Url(member.bytes)` (`leadership-runner.ts:167-194`, `mesh-runner.ts:98-104`), and enforces none of the bounds. The diagram hides the smell that notes section 3, item 9 reports.                      | Draw `Set<string> {key: base64url of the identifier}` and `Map<string, X>`; drop the bounds that no code enforces; keep `ParticipantId[]` only for `named`, `outsiders.members` and the handshake runner's `members`.                 |
| F02 | CD B2 (fidelity)    | blocking | `class-design-domain`: `EntryRefusal`                                            | Literal `newerEpoch` does not exist: the type is `'duplicate' \| 'diverged' \| 'gap' \| 'olderEpoch'` (`domain/applied.ts:49`).                                                                                                                                                                                                                                                                                                                                                                               | Delete the literal.                                                                                                                                                                                                                   |
| F03 | CD B2 (fidelity)    | blocking | `class-design-domain-values`: `Language`                                         | Literals drawn `english`, `french`; the code has `'en' \| 'fr'` (`domain/language.ts:2`).                                                                                                                                                                                                                                                                                                                                                                                                                     | Literals `en`, `fr`.                                                                                                                                                                                                                  |
| F04 | CD B2 (fidelity)    | blocking | `class-design-session`: note `MergeRules`                                        | "keeps them in mergedIn until their Leave or silence" (members refused) is false: `leaveOf` never touches `mergedIn`; `disconnectSilent` walks session members only, and a refused participant is not one; `joinRequest` returns before its delete when `record.refused` is set (`leadership-runner.ts:604-607`). The record goes only at `forget()` or at a Heartbeat whose last entry epoch reaches the merge's (`:317-319`).                                                                               | State what the code does, and add it to the notes as a record that can stay for the session's life.                                                                                                                                   |
| F05 | SD B2, M1           | major    | `state-leadership-runner-merge-start`: `FollowerPart`, `ReturnerAwaits`          | Two exits of an undecided follower's part are missing: its own leader's `EpochStarted` that it follows ends the merge with `merged(false)` "even with one summary of the two" (`epochStarted`, `ends`, `:419-424`), and its leader's Heartbeat above the summaries' epochs does the same (`heartbeat`, `:338-342`). Both guards test only `keptLeader === undefined`, so they apply before the decision as well as in `KeptByOwnLeader`.                                                                      | Add both transitions from `FollowerPart` (and `ReturnerAwaits` with a view) to `NoMerge`.                                                                                                                                             |
| F06 | SD B2, M1           | major    | both merge diagrams: `returning()`                                               | `returning()` is drawn only from `NoMerge`. In the code it ends whatever merge is under way without a `returned` summary and starts a new one (`:538-551`): from `LeaderAwaits`, `FollowerPart`, `KeptByOwnLeader`, `InBoth`, and from `Keeping`, where the role stays `catchingUp` and `caughtUp` then finds no `keeping`, so `finishKeep` never runs. Only the `KeptByOwnLeader` note mentions it.                                                                                                          | Draw `returning()` from the composite states (or state it once on each diagram), and add the `Keeping` case to notes section 2 as a transition to check.                                                                              |
| F07 | SD B2, M1           | major    | `state-leadership-runner-merge-decided`: `Keeping`                               | `Keeping` has a second stuck exit that the diagram and the notes miss: a kept leader whose page is hidden follows any `EpochStarted` that names it (election diagram, `CatchingUp --> Following`). The merge then keeps `keeping`: `ends` is false because the sender is not its own leader (`:419-421`), `caughtUp` never runs, and `joinRequest` drops or refuses with busy from then on. Read from the code, not run.                                                                                      | Add the transition with its missing end to the diagram's note and to notes section 2 (item 4 names the hidden case for an election only).                                                                                             |
| F08 | SD B2               | major    | `state-leadership-runner-election`: `Leading`, `CatchingUp`                      | `hold` is drawn as an internal transition of `Following` only. A leader, caught up or not, whose page is visible also holds a newer `EpochStarted` that names it (`free` is false, `:412-425`); SILENCE_TIMEOUT later `heldTimer` calls `meets(…, force)`, which starts a merge on a leader. That is how a leader named by another leader's epoch meets it.                                                                                                                                                   | Add "epochStarted naming it [page visible, newer epoch] / hold" to `Leading` and `CatchingUp`.                                                                                                                                        |
| F09 | SD B2               | major    | `state-leadership-runner-election`: whole diagram                                | No transition for the public method `entriesRequest`: any member with a replica, in any role, answers with a page of `Entries` or its `Snapshot` (`:457-466`). It is the other half of `Fetching`.                                                                                                                                                                                                                                                                                                            | Add it as an internal transition of `Member`.                                                                                                                                                                                         |
| F10 | SD M2               | major    | `state-leadership-runner-election`: `Candidate --> Following`                    | "epochStarted naming it / follow" has no guard. The code follows only when the sender is its own leader or the epoch number differs from its own (otherwise `meets`, which returns for a candidate), and when `Session.follow` accepts (`:407-418`). A candidate also runs `elect` again at its leader's Heartbeat naming another leader in a newer epoch (`:333-335`); that event is drawn from `Following` only. The `backOf` guard omits "not gone, not leaving" (`canLead`).                              | Add the guards and the Heartbeat transition from `Candidate`.                                                                                                                                                                         |
| F11 | SD B2               | major    | `state-session-logic-disconnection`: `Disconnected`, `Following`                 | `mergeAbandoned / notLinkedAgain` is drawn on `Disconnected`. The code tells it in any state (`session-logic.ts:453-457`), and notes section 1.2, item 2 says so. The state `Following` also holds a leader whose members all fell silent (`disconnected`, `ownEpoch = false`, no `leaderChanged`), so its name is wrong for that device. `proposeAction` while disconnected (`pausedUntilConnected`, `:217-223`) is not drawn. A resume alone in its session goes to `Connected`, not drawn.                 | Move the internal transition to `InSession`; rename `Following` (for example `SameEpoch`); add the `proposeAction` internal transition and the resume case.                                                                           |
| F12 | CD B2 (fidelity)    | major    | `class-design-session`: notes `MergeRules`, `LeadershipRunner`, `ActionPipeline` | Four note statements contradict the code. (a) "only its own leader's summary of its current epoch starts one": the follower path checks no epoch (`:693-722`). (b) "another leader's summary starts step 1 on the leader": a leader drops a summary that does not name it in `to` (`:668`). (c) the follow rule omits "or it is a candidate" (`:414`). (d) `resyncRequest` "otherwise with Snapshot": the pipeline sends none to a member numbered disconnected, and answers nothing while catching up.       | Correct the four statements.                                                                                                                                                                                                          |
| F13 | CD M4               | major    | `class-design-session`: attribute and parameter types                            | Types that do not exist or differ: `seen : GroupSeen` is `{leader, timer}`; `summaryAside : GroupSummary` is `{summary, timer}`; `keptAside : Envelope[*]` is a union of two records; `afterGap : Envelope[*]` is `{entry, e}[]`; `HeldEntry`, `RejoinAside` and `Outsiders` are anonymous in the code. Operation parameters are flattened to `MessageBody`; `newerEntry` and `ActionPipeline.entry` take an `Entry`.                                                                                         | Correct the types; mark the invented names "anonymous in the code".                                                                                                                                                                   |
| F14 | CD B2 (fidelity)    | major    | `class-design-session`: private operations                                       | Private fields are drawn, private methods are not: 47 of the leadership runner's 73 methods are missing, among them the ones the notes and the state machines name (`decide`, `keepBranch`, `finishKeep`, `abandon`, `meets`, `meetAsLeader`, `tellLeader`, `elect`, `lead`, `hold`, `follow`, `armEvidence`, `armFollower`). A baseline for splitting the class needs them.                                                                                                                                  | Draw the leadership runner's private methods, grouped by concern (election, catching up, merge, meeting, timers): the grouping is the candidate split.                                                                                |
| F15 | CD M4, M2           | major    | `class-design-domain`, `class-design-domain-values`                              | `DomainEvent.participant` is drawn `[0..1]`; it is required (`applied.ts:24`). The `Replica` note says a `paused` refusal keeps `pending`; the code keeps it only when the session is paused (`replica.ts:128`). Missing public members: `Epoch.FIRST`, `Epoch.of`, `LogPoint.start`, `LogPoint.equals`. `EntryEpoch` and `LogPoint` have `equals`; `ParticipantId` has only `compare`: the asymmetry behind the 125 hand comparisons is not visible.                                                         | Correct the multiplicity and the note; add the members.                                                                                                                                                                               |
| F16 | CD M2               | major    | `class-design-session-uses`                                                      | Missing dependencies: `LeadershipRunner` and `ActionPipeline` use `fitsInMessage`; `SessionLogic` uses `decodeReplica` and `Session.restore`. `Codec` is drawn as one class and stands for three modules (`codec.ts`, `connection-data.ts`, `replica-encoding.ts`). `forkPointOf` is an exported function of `action-pipeline.ts`, not a method.                                                                                                                                                              | Add the edges; draw the three modules or say that the box groups them.                                                                                                                                                                |
| F17 | TS m2 (fidelity)    | major    | `class-test-device-helpers`: note on `<module>.test.ts`                          | "inject hand-encoded envelopes through logic.message (53 calls in mesh-runner.test.ts)": the 53 calls are `mesh.message` on a `MeshRunner` built alone; that file has no `logic.message` call. Ten core test files import `fake-world.ts` directly; the diagram shows `test-device.ts` as their only entry.                                                                                                                                                                                                   | Reword the note and add `<module>.test.ts ..> FakeWorld`. Correct notes section 5, item 3 the same way.                                                                                                                               |
| F18 | TS m2 (fidelity)    | major    | `component-test-levels`: `Unit ..> LogicFakes`                                   | "one device + listApp" is false: the core session unit tests build sessions of several devices (`leadership.test.ts:40`, `mesh-runner.test.ts:585`, 11 `deviceIn` calls in `qr-handshake.test.ts`) and use variants of `listApp`.                                                                                                                                                                                                                                                                             | "1 to N devices + listApp or a variant". The difference from integration is the app and the helper, not the device count.                                                                                                             |
| F19 | TS m2 (fidelity)    | major    | `component-test-dependency-rules`; notes section 5, item 5                       | Missing edges: `tests/e2e/harness ..> @qrew/core` (`device.tsx` builds a `SessionLogic`: a second composition root); `@qrew/sdk`; `@qrew/core/testing ..>` the core's internals. "Nothing stops production code from importing `@qrew/core/testing`" is too broad: `shell-parts-not-session`, `offline-cache-alone`, `apps-not-core-shell`, `ui-kit-not-core` and `sdk-not-core` already do, leaving `main.tsx`, the screens and the adapters. "No rule starts from `tests/`" is not the reason given.        | Add the edges; restrict the grey edge, the legend and the notes' sentence to the three unguarded places.                                                                                                                              |
| F20 | CD m2               | major    | `class-design-session` (picture)                                                 | 9056 × 6519 px, 36 boxes, 20 notes, 49 KB of note text in a 64 KB file; the note columns are taller than the class layer. Nothing is legible at any size that shows the structure. The notes say so; the deliverable still ships it as the class baseline.                                                                                                                                                                                                                                                    | Split into an overview (session API, logic, four runners, four hosts), then handshake, mesh, leadership with pipeline, and view. Move the rule prose to the state machines and sequences; keep notes of five lines at most per class. |
| F21 | SD M2               | minor    | `state-leadership-runner-merge-start`                                            | Guards incomplete or misplaced: "GroupSeen [none of the drops]" also needs `meetAsLeader`'s guards (identifier smaller, no other partner); the returner-follower `joinRequest` is dropped when its leader's Heartbeat names another partner; `joinRequest [the group names it in its epoch]` is drawn in `NoMerge` but is the first test in every state; `Undecided: joinRequest … busy` holds only when not catching up (kept aside otherwise, `rejoinsAside`).                                              | Complete the guards; move the first `joinRequest` case to a note for all states.                                                                                                                                                      |
| F22 | SD M2               | minor    | `state-leadership-runner-merge-decided`                                          | Not drawn: `joinRequest` answers busy in `KeptByOwnLeader`, `AwaitsSnapshot` and `InBoth`; a merge `Snapshot` is also adopted in `InBoth` (`mergeSnapshot` tests only `above` and the sender); `mergedIn` records also go in `disconnectSilent` and at a new return; `mergeStarted` is never cleared, `forget()` included. The `KeptByOwnLeader` note should name the consequence found by the test.                                                                                                          | Add the internal transitions and one line for `mergeStarted`.                                                                                                                                                                         |
| F23 | SD M2, m2           | minor    | `state-mesh-runner-silence`                                                      | `NotCounted --> Counting` also happens at any message on the link (`arrived`). A duplicate copy restarts a link's quiet count but does not count as heard, and an invalid message likewise. Two objects (a member as heard, an open link) share one diagram with one top-level initial state. The labels "Away" and "Back / count its link's quiet again" run into each other.                                                                                                                                | Add the transition; say "a valid, new message" for `Heard`; consider one diagram per object.                                                                                                                                          |
| F24 | SD m2               | minor    | `state-leadership-runner-election`, `state-session-logic-disconnection`          | The held-epoch note points to `state-leadership-runner-merge`, which does not exist (`-merge-start`). In the disconnection diagram the labels "resumeAfterReload …" and "leave(), or refusedInMerge" float above the frame, away from their arrows.                                                                                                                                                                                                                                                           | Fix the name; shorten or anchor the two labels.                                                                                                                                                                                       |
| F25 | TS m2 (fidelity)    | minor    | test class and sequence diagrams                                                 | `class-test-e2e-harness`: `device.tsx` is an empty box though it builds `SessionLogic` and reads `logic.replica`; `Specs ..> actions.ts`, `handshake.ts ..> Harness`, `screenOf` and `DeviceSetup` are missing. `class-test-infrastructure`: `cameraContract(name, scene)` is `(name, make)`; `PageStorage` holds a `Storage`, not a `MemoryStorage`; no port realization is drawn; `FakeTransport` operations are public. `sequence-e2e-harness-step`: `state('Chloe')` for `self` is read once, not polled. | Correct these members and messages.                                                                                                                                                                                                   |
| F26 | TS m2 (fidelity)    | minor    | notes section 5                                                                  | "`statusesOf` has three copies": two definitions by that name; the same one-line body exists five times under four names. Integration glob is `tests/integration/**/*.test.ts`. The matrix is 999 585 bytes in this worktree. The pronoun count depends on the word list (152 to 155 lines in 16 files by a word-boundary search). Every other number checked matches (see notes).                                                                                                                            | Correct the three figures.                                                                                                                                                                                                            |
| F27 | project-conventions | minor    | notes section 2, item 1                                                          | "This looks like a bug. A test should confirm it." is now answered; the item understates the effect.                                                                                                                                                                                                                                                                                                                                                                                                          | Replace with the confirmed scenario and its effect on the other leader; decide separately whether to fix it before or within the refactoring.                                                                                         |

## Notes

- **What matches.** Apart from the findings, every state, transition, guard
  and timer of the five state machines was found in the code. All seven
  leadership timers have a transition (`ELECTION_WAIT` twice, `ENTRIES_WAIT`,
  `JOIN_RETRY`, and `SILENCE_TIMEOUT` for `seen`, `summaryAside`,
  `heldTimer`, evidence and the follower's part). The decision guards, the
  abandon rules (epoch at least two above, held `EpochStarted` dropped, "then
  lead unless its own leader is still heard") and the kept leader's answers
  match line by line. `sequence-merge` matches the code in both branches,
  including the `JOIN_RETRY` request and `notLinkedAgain` on a follower.
- **Class boxes.** Public operations and fields are complete: leadership
  runner 26 of 26 and 21 of 21, mesh runner 17 and 8, action pipeline 15 and
  7, handshake runner 24 and 8, `Session` 16, `Replica` 7, the four host
  interfaces, `Merge` with its 12 fields. Constants match
  `protocol/constants.ts`. No step 5g design appears in any class diagram.
  About 60 note statements were sampled; those that fail are in F04 and F12.
- **Test diagrams.** The two sequences follow their code paths in order
  (`network-split.test.ts:196-225`; `network-split.steps.ts:25-35` with the
  `AfterStep` hook). All Playwright and Vitest projects, ports and CI jobs in
  `component-test-levels` match. Of the notes' numeric claims, 20 were
  confirmed; "31 of 396 quoted titles do not match" was not checked.
- **Notes section 1.** The six step 5g rows were compared with the code for
  `meetAsLeader`, `heartbeat`, `tellLeader`, `groupSeen` and `resyncRequest`,
  and they describe the code correctly. `MAX_LOG` and the codec's history
  limit were not re-read.
- **Readability.** The three leadership state machines are readable at full
  size (2300 to 2500 px wide), with long arcs around `NoMerge` in
  `-merge-start`. `class-design-session-uses` is marginal (about 45 crossing
  dashed edges). `class-design-domain`, `class-design-domain-values` and the
  test diagrams are readable; `class-test-infrastructure` and
  `class-test-e2e-harness` are about 3000 px wide. All are real UML of their
  kind.
- **Not checked.** The handshake runner's notes beyond a sample; the SC ids
  of each `' Traces:` line against the scenarios (the diagrams trace to code
  here); F07 by execution; the analysis diagrams.
- **Method.** The state machines, the merge sequence and the bug test were
  reviewed directly; the class diagrams and the test diagrams were checked
  member by member by two helper reviewers given only the files, and their
  blocking findings were verified again against the code.
