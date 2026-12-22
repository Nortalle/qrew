# As-is notes — session logic and tests

Part of the [platform design](README.md). These notes go with the as-is
diagrams: the session and domain class diagrams, the state machines of the
session logic (design README, "State machines of the session logic, as the
code has it"), the merge, network split and reconnection sequences, and the
test diagrams of the [test strategy](../05-testing/README.md). They describe
the code at commit `2a29d16` of `slice/platform-error-cases`. They are input
for a refactoring that will be designed in diagrams first. They decide
nothing.

## 1. Where the code and the design documents differ

### 1.1 Step 5g design that the code does not have yet

Six design commits after the last code change wrote step 5g into the message
protocol and into the class diagrams. The as-is class diagrams no longer
show them. The message protocol and the design README keep them until they
are implemented.

| Commit    | Designed                                                                                                                                                                                                   | The code today                                                                                                                                                                               |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `512fdfd` | The log is bounded (`MAX_LOG`, 64), the epoch history is cut at its base (`MAX_HISTORY`, 65), and `forkPoint` returns 0 when the cut histories share nothing                                               | The log is not bounded. The codec reads at most 16 epoch starts (`MAX_HISTORY = 16` in `codec.ts`). `Branches.forkPoint` compares the histories index by index from their first start        |
| `b7b532f` | Merges happen one pair after another: a leader starts one only with the smallest live leader it hears, and only if its own identifier is smaller than all of them                                          | `meetAsLeader` compares two identifiers: it starts when its own identifier is smaller than the other leader's and that leader's Heartbeat names no other partner                             |
| `60dbdc1` | A caught-up leader readmits a member numbered disconnected whose Heartbeat names it in its epoch (`participant-rejoined`), with no merge                                                                   | `heartbeat` never readmits. Only `finishKeep`, at a merge's outcome, calls `Session.readmit`                                                                                                 |
| `81913d2` | A follower whose leader shows an epoch above its own (Heartbeat, summary, JoinRequest or EpochStarted) ends that leader's old leadership at once; a leader drops a JoinRequest naming it in an older epoch | Only a Heartbeat of its leader that names another leader, in a newer epoch, puts that leader in `gone`. A JoinRequest naming this leader in an older epoch starts a merge                    |
| `9f4f132` | GroupSeen is sent again only while the named device's latest Heartbeat still names itself; the leader drops a GroupSeen whose named leader's Heartbeat names any other leader                              | `tellLeader` sends GroupSeen again while that leader can lead. `groupSeen` drops it only when that leader's Heartbeat names this leader, in this leader's epoch, and that leader is heard    |
| `965b3f1` | A follower of the kept group that lost the merge's EpochStarted sends ResyncRequest at each Heartbeat of its leader above the summaries, and the kept leader answers with that EpochStarted again          | That Heartbeat ends the follower's part of the merge (`merged(false)`) and sends nothing. `resyncRequest` resends `mergeStarted` only to a member that it names and that is in a lower epoch |

`keepBranch` starts an epoch above both `knownEpoch` and the summaries'
epochs, as the code has it. The removed text "one above knownEpoch, not more"
is part of `81913d2`.

### 1.2 Other differences

1. **The JOIN_RETRY ResyncRequest of a device decided against its branch.**
   In the code, `askForMergeSnapshot` sends ResyncRequest to the kept leader
   JOIN_RETRY after the decision, and again after each such wait. The
   protocol's Ordering table says that such a device "sends no
   `ResyncRequest`". Its step 4 describes the JOIN_RETRY request, so the
   protocol contradicts itself. Only the action pipeline sends none
   (`mergeWait`). The merge sequence now shows the request.
2. **"Could not link again" on every device that abandons.** At the kept
   leader's silence, every device decided against its branch tells
   `notLinkedAgain`, through `SessionLogic.mergeAbandoned`. That includes a
   follower of the group that never read a code. The protocol ties that
   message to the QR handshake screens. Decide whether a plain follower
   should be told.
3. **The `Role` enumeration does not say who leads.** `leads()` and
   `isLeader()` read the replica's leader. `role` is `follower` on a
   session's creator until it first catches up, and becomes `leader` only in
   `caughtUp`. The analysis diagram `state-leadership` has Leader and
   Follower states, which no single field holds.
4. **Analysis state diagrams versus the code.** `state-leadership` (Step 2)
   has no catching up, no candidate waiting, no hidden candidate and no
   merge states. The as-is state machines show them. `state-participant`
   and `state-session` were not compared in detail.

Only the session logic, the domain classes and the protocol constants were
compared line by line. `class-design-protocol`, `class-design-mesh` and
`class-design-ports` were checked only for their class lists and constants,
and they match.

## 2. Transitions that look missing

1. **A merge kept by its own leader has no end of its own.**
   (`state-leadership-runner-merge-decided`, KeptByOwnLeader.) After
   `decide`, a follower of the kept group sets `kept = true` and cancels the
   merge's timer. Its part ends only at its own leader's EpochStarted
   followed, at a Heartbeat of that leader above both summaries, at a new
   `returning()`, or at `forget()`. If that leader falls silent first, the
   election runs (`elect` checks only `keptLeader`), but the merge stays.
   As long as it stays:
   - `merging()` is true, and `HandshakeRunner.reconcile` starts no
     forwarded handshake;
   - as a leader after the election, `joinRequest` answers busy to every
     returner, and `meetAsLeader` and `tellLeader` start nothing;
   - `partnerShown()` names `merge.partner` in its Heartbeats.

   This looks like a bug. A test should confirm it.

2. **A leader's undecided merge after its own election.** A follower's part
   (FollowerPart) survives a change of role. Its timer ends it within
   SILENCE_TIMEOUT, so the effect is short. The other undecided states are
   the same.
3. **Leading after a reload, seen by the others.** The code has no
   transition for a leader that resumed (item `81913d2`). The old
   leadership ends only through silence or a merge.
4. **CatchingUp while hidden.** A device that catches up and whose page
   becomes hidden follows any EpochStarted that names it, leaving the epoch
   it started; the members it named learn it only through that other
   epoch. That may be intended (DR-07); no document says so.

## 3. Duplicated or tangled code (input for the refactoring)

1. **The merge is an implicit state machine.** `Merge` has nine optional
   fields: `partner`, `view`, `returned`, `returner`, `keptLeader`, `above`,
   `inBoth`, `kept` and `keeping`. Their combinations make the eight states
   of the merge diagrams. `undecided()` derives one state from three fields.
   A discriminated union, one variant per state, would make each state's
   data and exits explicit: LeaderAwaits, ReturnerAwaits, FollowerPart,
   Keeping, KeptByOwnLeader, AwaitsSnapshot and InBoth.
2. **Who leads is stated twice.** `role` and the replica's leader both say
   it, and they disagree on a creator (section 1.2, item 3).
3. **One timer field has two meanings.** `timer` counts ELECTION_WAIT
   (a candidate, or awaiting acks) and ENTRIES_WAIT (fetching).
   `requestEntries` keeps ENTRIES_WAIT on a route change only when that
   field is already set.
4. **"Two groups meet" has three timers.** `seen` (GroupSeen),
   `summaryAside` and `heldTimer` (a held EpochStarted) each run
   SILENCE_TIMEOUT. The merge has its own timer as well, with two arming
   functions: `armEvidence` and `armFollower`.
5. **Abandoning a merge happens in four places.** `silenceOf`,
   `epochStarted` (its own leader's newer epoch), `newHandshake`, and the
   guard in `elect`. Each picks its own next step.
6. **A merge ends in many places.** `endMerge()` is called 14 times and
   `host.merged(...)` 5 times in `leadership-runner.ts`. `epochStarted`
   alone mixes the refused-in-merge exit, the decided-against filter, two
   groups meeting, following, holding, and two merge ends behind six guards
   (`free`).
7. **Merge state is mirrored across runners.** The pipeline's `mergeWait`
   mirrors `Merge.keptLeader` (not `inBoth`). `SessionLogic.ownEpoch` is set
   from a `leaderChanged` event in `keep`, and `disconnected` from the mesh
   runner's `silent`. The disconnection state machine therefore depends on
   events from three runners.
8. **"Number an entry and send it to everyone" is repeated.**
   `LeadershipRunner.number`, `disconnectSilent`, `removeLeaving`, the
   per-entry loop of `entries`, and `ActionPipeline.number` each do it.
9. **Member-keyed sets use base64url strings.** The leadership runner has
   `skipped`, `gone`, `leaving`, `givenUp`, `acks`, `mergedIn` and `beats`;
   the mesh runner and the pipeline have their own. A `ParticipantMap`
   value object would remove the `key()` calls.
10. **The leadership runner answers returners' JoinRequests.** That is
    admission work, split with `ActionPipeline.admit` by the session logic
    on whether the JoinRequest carries a group.

## 4. Size of each runner's responsibilities

Lines of `packages/core/src/session/*.ts`, excluding tests. A public method
here is an operation called by another class.

| Class              | Lines | Public | Private | Fields | Timers set | Responsibilities                                                                                                                                                                                                      |
| ------------------ | ----: | -----: | ------: | -----: | ---------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LeadershipRunner` |  1554 |     26 |      44 |     21 |          7 | Elections (rank, wait, skip); leading (disconnect, remove); catching up (acks, source, pages); merges (meet, pair, decide, keep, await, abandon); returners' JoinRequests; merged-in records and their resync answers |
| `HandshakeRunner`  |  1064 |     27 |      27 |      8 |          6 | The QR handshake flow and its screens; forwarded handshakes; the newcomer's JoinRequest retries; scan guidance; screen wake lock                                                                                      |
| `SessionLogic`     |   729 |     24 |      23 |     16 |          1 | Session API; port listeners; message dispatch to the runners; saved record; view state and status messages; disconnection state (sc-23); leave and its grace                                                          |
| `ActionPipeline`   |   528 |     15 |       8 |      7 |          0 | Proposals and their order; admission; applying entries; gaps and resyncs; keeping entries aside during catching up and merges                                                                                         |
| `MeshRunner`       |   494 |     18 |      17 |      8 |          4 | Links, identifiers, duplicates; routes and relays; LinkState; heartbeats; silence and away; quiet links                                                                                                               |

The leadership runner holds about a third of the session logic. Its merge
part is about half of its lines: from `returning` to `resyncRequest`, plus
`decide`, `keepBranch`, `finishKeep`, `abandon` and the meet functions.
Splitting it would give:

- an election and catching-up runner, the `state-leadership-runner-election`
  states;
- a merge runner, the two merge state machines;
- the kept leader's merge records, perhaps beside the action pipeline's
  admission.

The class diagram `class-design-session` renders at 9056 × 6519 px, most of
it notes (about 60 KB of text). It cannot be read as a picture. The
refactoring should move the rules into the state machines and the protocol,
and keep the class diagram to structure.

## 5. Test-side findings

From the as-is test diagrams (`docs/platform/05-testing/diagrams/`).

1. **Duplicated helpers.**
   - `packages/core/src/testing/test-device.ts` (97 lines) and
     `tests/integration/devices.ts` (159 lines) are near copies. In
     `devices.ts`, `device()` and `reload()` repeat a 15-line body.
   - Each integration file redefines its own helpers: `sessionOf` in three
     files, `appliedActions` (the same in four), `follows`/`leads` in three,
     and `epochOf`, `idOf` and `listed` in two each.
   - Message spies are written four ways: `typesReceived`, `onArrival`,
     `ownSummaries` and `envelopesSentBy`. Bytes are decoded two ways.
   - `split`, `disconnect` and `comeBack` each exist in two or three copies,
     across the integration tests, the end-to-end harness and the step
     files.
   - End to end: `statusesOf` has three copies, and the `Harness` fixture is
     copied into four spec files.
2. **Tests hard to read.**
   - Large files: `leadership.test.ts` in core (2160 lines),
     `qr-handshake.test.ts` (1190) and `tests/integration/leadership.test.ts`
     (864).
   - Long titles: the median is 83 characters, 62 titles are over 200 and 12
     over 400.
   - `device()` takes seven positional arguments.
   - A device has two identities: a name string for the network and a
     `Device` for the logic.
   - The global `AfterStep` hook is hidden in `accessibility.steps.ts`.
   - The `Harness` fixture keeps its own record of the scenario beside the
     page's `FakeWorld`.
   - Test comments use gendered pronouns, in 149 lines across 14 files, and
     personas outside the project's list.
3. **Crafted states.**
   - Integration assertions read the domain aggregate through
     `logic.replica` 58 times.
   - Core session unit tests inject hand-encoded envelopes (53 in
     `mesh-runner.test.ts`) with hand-made identifiers.
   - `qr-handshake.test.ts` calls `linkFailed` directly.
   - `session-logic.test.ts` writes saved records by hand.
4. **Fakes that differ from the adapters.**
   - `FakeTransport` never calls `linkFailed`, so that path is never reached
     outside unit tests.
   - Delivery is in order and without latency.
   - `drop`, `silence`, `carryAgain`, `cutOff` and `holdInChecks` have no
     real counterpart.
   - Only four ports have a contract suite.
   - The `WebRtcTransport` contract runs in Chromium only.
   - `PageClock` and `PageStorage` (reload) have no contract.
   - `devices.ts` `reload()` drops the test app's refused actions, which
     looks like a bug.
5. **Rules that are only conventions.**
   - No dependency-cruiser rule starts from `tests/`, so production code
     could import `@qrew/core/testing`, whose contract suites import Vitest.
   - Placement relies only on the Vitest include globs.
   - `tests/unit/` holds no test.
6. **The traceability check.**
   - `check-traceability.mjs` checks only that some test title cites each
     ID. It does not check that the row's file or quoted titles match: 31 of
     396 quoted titles do not match, at least 5 of them real drift.
   - Eight scenarios have feature files but no end-to-end run: SC-08, SC-09,
     SC-18, SC-20, SC-21, SC-27, SC-31 and SC-35.
   - The matrix is 991 KB for 187 lines, because Prettier pads the cells
     that quote full test titles.
