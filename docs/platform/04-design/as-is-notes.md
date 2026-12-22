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

The session logic's class diagram rendered at 9056 × 6519 px, most of it
notes (about 60 KB of text), and could not be read as a picture. It is now
five diagrams, `class-design-session-overview`, `-handshake`, `-mesh`,
`-leadership` (with the action pipeline) and `-view`, with notes of five
lines at most; their rule prose is section 6. The refactoring should move
those rules into the state machines and the protocol.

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

## 6. Session logic rules, as the code has them

The rules that the notes of the former `class-design-session` diagram held,
moved here when it was split (review `platform-06-as-is-diagrams`, F20), and
corrected where that review found them false against the code (F04, F12).
Each list goes with one of the five session class diagrams; the state
machines draw the same rules where they can. Names are the code's.

### 6.1 Session logic and its hosts

- Runs one device's part of a session through the ports. Every rule of the
  aggregate is a domain call; the runners hold the timing rules (elections,
  catching up, one merge at a time, retries). It receives the Transport and
  Visibility events and dispatches them to the runners. offerPrefix:
  <origin>/qrew/#o=, from the composition root. The screens see only
  SessionApi and ViewState. It gives each runner its host. A JoinRequest tells
  the mesh runner who is at the other end of its link (identify). A
  participant that is not the leader forwards it to the leader it follows, the
  envelope's to naming that leader (SC-08).
- On the leader, one without group goes to the action pipeline (admit); one
  with group, from a returning participant, goes to the leadership runner's
  joinRequest, which starts the merge (SC-24, SC-25, SC-28). Before any of it,
  the device that receives a JoinRequest whose rejoin names another session,
  on its QR link or as the leader, answers JoinRefused otherSession at once,
  catching up or merging included, before identify, LinkState or relay. A
  member drops a Welcome or a Snapshot whose session is not its own, before
  any runner sees it. It passes the mesh runner's routeChanged on to the
  pipeline's (DR-03) and to the leadership runner's.
- It passes an Entry or an ActionRefused to the action pipeline only from the
  leader that this device follows. Once a member, it sends Away when its page
  is hidden and Back when it is visible again, which it also passes to the
  leadership runner's visible (DR-07). The leadership runner receives Away
  (awayOf), Back (backOf), Leave (leaveOf), Heartbeat, EpochStarted, EpochAck,
  EntriesRequest and, on the leader, GroupSeen; Entries and Snapshot from its
  source while it catches up; and an Entry from a leader of a newer epoch that
  this device does not follow yet (newerEntry).
- From the leader it follows, each entry of an Entries goes to the pipeline's
  entry, a Heartbeat also to leaderHeartbeat, and a Snapshot to resync. A
  Snapshot from the kept leader that this device awaits its merge Snapshot
  from (awaitsMergeFrom) goes to the leadership runner's mergeSnapshot
  (Replica.adoptAfterMerge). A GroupSummary goes to the leadership runner's
  groupSummary, with its sender. On the leader, a ResyncRequest goes to the
  leadership runner's resyncRequest, which answers one of a participant that
  it merged in; otherwise to the pipeline's.
- The leadership runner's merged, at a merge's outcome: the handshake runner's
  mergeEnded, its forgetUnlinked for the merge's Snapshot, then reconcile; a
  device disconnected from the others is so no more (connectedAgain).
- leave: Leave to everyone, then the leadership runner, the action pipeline
  and the handshake runner forget what they kept of the session (forget);
  LEAVE_GRACE later (Clock.setTimer), the mesh runner closes every open link
  and forgets the session's members (closeLinks), since Leave and the relays
  of the grace still need them. So a session joined next, the same one
  included, starts afresh (SC-29). graceTimer: that LEAVE_GRACE; creating a
  session, opening an offer or reading a code from the home screen ends the
  grace at once (closeLinks), so that the timer never closes the new session's
  links.
- resumeAfterReload, at each page load: a saved session resumes from its
  record (Codec.decodeReplica, under the limits of this device's own app),
  under the same participant identifier; the mesh runner hears none of its
  members (resumed), so the device is disconnected from the others, and the
  leadership runner leads its group of one (resume). An invalid record, or one
  of an app this device does not have, is no saved session (SC-25, DR-10).
- A session being created: the app chosen, and whether the creator publishes a
  local address, from the throwaway offer that createSession starts (DR-02).
  named: the creator chose a display name. The session is created once it is
  named and that offer has given its result.
- HandshakeHost, MeshHost, LeadershipHost and PipelineHost: what each runner
  asks of the session logic, which gives it. changed: the state to show
  changed; replica: this device's, once it is a member.
- self: the replica's identifier, or the newcomer's until Welcome; epoch: the
  replica's, else the first; seniority: the members' order, which ranks the
  relays; received: a message for this device; routeChanged: this device's
  route to the member changed or appeared (a link of its own opened or closed,
  or a LinkState changed the mesh); heartbeat: what this device's Heartbeat
  carries once it is a member, the leader it follows and its last entry;
  silent: nothing arrived from the member, by any route, for SILENCE_TIMEOUT,
  which the session logic passes to the leadership runner's silenceOf.
- hidden: this device's page is hidden, so it ranks nobody (DR-07). app: the
  session's app, once there is a session; catchingUp: this device leads an
  epoch and has not caught up yet (the leadership runner's catchingUp).
- returning: the summary of the group that a member coming back comes from,
  which its JoinRequest carries (the leadership runner's returning); merging:
  a merge is under way, so a member that comes back starts no forwarded
  handshake until it decides (the leadership runner's merging); merged: a
  merge reached its outcome on this device, by its merge Snapshot (bySnapshot)
  or its own EpochStarted; mergeAbandoned: this device abandoned a merge whose
  kept leader vanished: the QR handshake screens end
  (HandshakeRunner.mergeEnded), with the status message notLinkedAgain, not
  connectedAgain, and the device stays disconnected (sc-23-disconnected).
- refusedInMerge: the kept leader's EpochStarted named this device in refused
  (over the app's maximum, step 4): after its Leave, the session logic forgets
  the session as leave does and shows the explained screen with the failure
  fullAfterMerge and max, its own app's maximum, whether or not a QR handshake
  was under way. No QR flow holds that screen, leave having ended any: the
  session logic shows it itself, from refusal, its ViewState on screen
  explained with a HandshakeView of side newcomer, rolesSwapped false, failure
  fullAfterMerge and max, until cancelHandshake clears refusal (home screen).
- keep: the replica that a command gave becomes this device's and is saved. Of
  its domain events, those that the screens show are told there as status
  messages: participant joined, is disconnected, is back or left, actions
  discarded after a merge (actionsDiscarded) or lost after a resync
  (actionsLost) (a newcomer's joining also ends the QR handshake that brought
  it). An action numbered shows only as the new app state; a leader change or
  a refused action is not shown (SC-18, SC-19). Then the state is shown.
- Unsubscribe: () => void.

### 6.2 Handshake runner

- Holds the screen on while a code is shown or read (DR-06). Counts
  LINK_OPEN_TIMEOUT with the Clock from linkChecking; past it, the link did
  not open: the runner asks the transport why (whyNotOpen): localNetworkDenied
  shows explained with that failure (SC-14) in place of the swap; otherwise
  the offer to swap roles (SC-10), the explanation after a role swap (SC-15).
  A later linkFailed changes nothing already shown. A device showing its
  answer counts it from showing it: with no check received, it keeps the
  answer and adds the offer to swap roles (answerSwapOffered), or after a role
  swap the explanation (answerExplained) (DR-04).
- A participant whose camera, reading the answer, reads an offer not its own
  takes it as the role swap (SC-11); after a swap, the newcomer takes such an
  offer as a new start; an answer read where an offer is awaited is ignored.
- A forwarded answerer counts from sending ForwardedAnswer, the forwarded
  offerer from sending ForwardedOffer; a forwarded handshake never offers a
  swap: past it, the relay (SC-09): the runner forgets the link, then closes
  it, tells its links (MeshRunner.tellLinks), and keeps the entry, so that it
  does not offer to that member again until either of them comes back, their
  groups are linked again, or that member leaves (Forwarded, DR-02).
- Camera failures: cameraDenied on any device, its Try again where this
  device's handshake starts again (the newcomer: the join step; a participant:
  a new invitation, the session kept); cameraMissing on a participant gives
  SC-16's texts. A camera that fails at a role swap shows that failure and
  ends this device's handshake; the QR links closed at LINK_OPEN_TIMEOUT, so
  the other device stays on its swap screen until its person cancels or starts
  again (accepted, mockups README).
- linkFailed: a denied local network is explained on either device (SC-14);
  otherwise as past LINK_OPEN_TIMEOUT, except that a device showing its answer
  keeps waiting.
- joinFromOffer and readACode alike: a device with a saved session (a replica)
  answers as a returner, its JoinRequest with rejoin and group; another
  session refuses it (refusedOtherSession), and its record is replaced only
  after it leaves (SC-29). Sends JoinRequest, with realAddress once the
  throwaway offer that answerAs starts has given its result (DR-02), again
  after JOIN_RETRY until Welcome, JoinRefused or GroupSummary.
- answerAs: once it has read the offer.
- welcomed: the handshake ends and gives who joined; admitted: the
  participant's newcomer was admitted, the handshake ends; refused, on
  JoinRefused full: the flow goes to explained with sessionFull and max, the
  JOIN_RETRY timer stops, the link is closed; busy does not reach the flow
  (SC-12); refusedOtherSession, on JoinRefused otherSession: the returner's
  flow goes to explained with otherSession, the JOIN_RETRY timer stops, the
  link is closed; its Back to the session shows sc-23-disconnected, the
  session kept; newcomerRefused, on the participant's side, once a JoinRefused
  full leaves on its QR link, whether this device leads or routes it: the flow
  ends without closing the link, so that the refusal leaves, the session
  screen comes back, and a status message newcomerRefusedFull with max
  (announce, SC-12).
- The newcomer closes the link (refused); one still open LEAVE_GRACE later is
  closed by this runner. linkClosed, on the participant's side, on the link
  that its flow still holds and that had opened (the runner forgets a link
  before closing it itself, so its own closes end nothing): the newcomer
  cancelled, closed its page, or the network dropped; the flow ends the same
  way, with newcomerLinkClosed (a design rule of step 5a, traced by @SC-14's
  row planned in 5b).
- linkClosed on the newcomer's QR link before Welcome: the JOIN_RETRY timer
  stops and the flow goes to explained with linkClosedBeforeJoining (SC-14);
  its Try again goes back to the home screen's join step, the camera view
  reading the offer.
- visible: takes the screen lock again. The session logic gives feedbackOn
  from its saved choice (HandshakeHost).
- forget, when this device leaves (SC-29): ends every forwarded handshake,
  cancelling its timer, closing its link unless the handshake is linked (that
  link is the mesh runner's, which closeLinks closes), and dropping its entry,
  so that no link opens afterwards and a session joined next offers to every
  member again; it also ends a QR flow under way (cancel), and clears members.
- members: the members at the last reconcile.
- frame: the camera's frames, through ScanGuidance. A member that comes back
  (its host's returning gives the summary of its group) answers a read offer
  at once, under its own name, and sends JoinRequest with rejoin and group,
  again after JOIN_RETRY until the merge's outcome (mergeEnded).
- mergeEnded: the merge reached its outcome; the QR handshake screens end, on
  the returner as on the participant whose code it read, the link kept as the
  session's (SC-24). forgetUnlinked: the forwarded handshakes that ended
  relayed or refused end for good with the members that among keeps, every
  member by default, so that the pair is offered again (Forwarded).
  ParticipantFilter: (peer : ParticipantId) => boolean.
- One forwarded handshake of this device, with the participant at its other
  end and, once the transport gives it, the link it opens (SC-08). peer: the
  end of handshake that is not this device, kept for lookups. reconcile, which
  the session logic calls after each JoinRequest, Welcome, Snapshot, Entry,
  Entries, EpochStarted or LinkState, starts one with each member that this
  device has no link and no entry with, that a route reaches, and to which
  DR-02 makes it the offerer: createOffer, then ForwardedOffer through the
  relays of its route (MeshRunner.sendTo). A member marked disconnected waits
  for its participant-rejoined entry (SC-22, SC-24).
- A returning device starts none until its merge decides: its Snapshot, or, if
  its branch is kept, the others' participant-rejoined entries.
- timer: LINK_OPEN_TIMEOUT, counted from its offer or its answer (SC-09). A
  link that the transport gives after its entry ended closes at once.
  reconcile also drops the entry of a participant that is no longer a member
  (SC-29), closing its link and cancelling its timer if its handshake was
  under way; the entry of a newcomer whose offer came before the entry that
  admits it stays while its handshake is under way or linked, since it is not
  a member yet (SC-08). The entry of a participant that is not a member, and
  that no reconcile saw as one, goes once its handshake ends relayed: at that
  end, or at the next reconcile.
- HandshakeRunner.forget drops them all when this device leaves (SC-29).
  offered answers an offer by the link it came on; answered gives the answer
  to the transport. Connection data that no message can carry end the
  handshake relayed (linkFailed, SC-09). At link open, it names the link's
  peer to the mesh runner (identify). An entry ends when its link closes
  (linkClosed). An entry whose handshake ends relayed or refused (SC-09,
  SC-13) forgets its link before the runner closes it, so that a linkClosed
  that the transport may report ends nothing, and stays: a LinkState or an
  Entry starts no new offer to that member (DR-02).
- It ends when either of them comes back or their groups are linked again: a
  participant-rejoined entry for that member ends it; this device's own
  Welcome, or its own Snapshot after a merge (not one that answers a
  ResyncRequest), ends them all. An offer from a member whose handshake with
  this device ended relayed or refused replaces that handshake; one from a
  member it has a link or a handshake under way with, such as a crossing
  offer, is dropped.
- One device's view of the QR handshake that state-qr-handshake draws: its
  state is the screen shown. The runner keeps it, not the domain: each state
  waits on a port (camera, clock, transport). offerJustRead: the next screen
  says "Code read" (SC-36); preview and guidance: the camera view's; offer:
  the newcomer's, until it chooses its display name; failure: what the
  explained screen tells (SC-12 to SC-16); max: the app's maximum that
  JoinRefused carries, with sessionFull (SC-12).
- The newcomer until Welcome; no display name: the leader gives a default
  (SC-05).
- At most one new message every 2 s, a code read at once; a tone at most every
  0.5 s while a code is in view, a tone and a vibration when it is read,
  unless switched off (DR-05). The handshake runner passes a code that the
  handshake ignores as a frame with no code (DR-04). codeInViewMoveCloser
  after CODE_NOT_READ_HINT (6 s) of frames with a code in view but not read,
  counted from the first; reset by a code read, a scan restart, or no code in
  view for one GUIDANCE_INTERVAL (2 s), so that a flickering detection still
  gets it; no failure screen.

### 6.3 Mesh runner

- Heartbeats every HEARTBEAT_INTERVAL, with what its host's heartbeat gives;
  silence after SILENCE_TIMEOUT, told to its host's silent, after forgetting
  the links that member told (its LinkState taken as listing none,
  routeChanged following) until its next LinkState, so that the relays pass
  its messages to everyone (Relays); a member marked away is silent only once
  no route reaches it (DR-07); LinkState, routes and relays; message
  identifiers against copies.
- nextId: drawn at random from 1 to 2^30 (Random port) when the runner is
  made, at each page load, so that a reload repeats no identifier that
  receivers keep (SC-25). A link to a member not away is quiet when a timer of
  its own, started at its lastArrival, the peer's becoming a member or its
  Back, runs LINK_SILENCE out, until a message arrives on it: left out of
  LinkState (tellLinks when one becomes quiet or carries again; a link that
  carries again is a link change, as a new link: its peer, whose LinkState on
  that link names this device again after one that did not, tells its links
  too, so both ends send them, and routeChanged follows)
- and of this device's own routes, kept open, still used by broadcast, and
  still a link for the forwarded handshakes (no offer). Message: a MessageType
  with its MessageBody (class-design-protocol). send: on one link; sendTo:
  through the relays of the route to the participant; broadcast: to each
  participant it has a link with; forward: along the route to the participant,
  the envelope unchanged but for to, which names it: a message that names
  another participant, or a JoinRequest for the leader. droppedMessages: the
  messages that failed validation, for the tests.
- identify: the participant at the other end of an open link is known, from
  the newcomer's JoinRequest, from the first LinkState that names this device
  on its QR handshake's link, or at a forwarded handshake's link open: it
  sends its LinkState.
- tellLinks: sends its LinkState to everyone it reaches (identify, a closed
  link whose peer was known, a forwarded handshake ended relayed).
- linkClosed: forgets the link; the session logic passes the transport's
  linkClosed to both runners. A JoinRefused full that it sends or forwards is
  told to its host (refusalSent), which the session logic passes to
  HandshakeRunner.newcomerRefused, only when a link carries it (a forward with
  no route tells nothing); busy is not told; a relay's flow, on another link,
  ignores it.
- closeLinks, LEAVE_GRACE after this device leaves: closes each open link
  (Transport.close), each coming back as linkClosed, which forgets it; then
  forgets what it learnt of the session's members: the links they told (an
  empty Mesh), lastHeard and the silence timers, away and seen, so that a
  session joined next, the same one included, holds no member away or silent
  from before; nextId and droppedMessages stay (SC-29).
- reaches: a route reaches the participant, through relays included
  (Mesh.routeTo), so it is connected (SC-22). isHeard: the member's lastHeard
  is within SILENCE_TIMEOUT of the Clock's now(), or it became a member since;
  the members of a session resumed from the record (resumed, which passes over
  this device) are not heard until a message arrives from them, so the resumed
  leader numbers their disconnection at once; a member away is silent only
  once no route reaches it; this device always hears itself. isAway: it sent
  Away, and not Back since. The election ranks the members heard and not away,
  and names every member heard (DR-07).
- An open link of this device, kept by the mesh runner; peer: the participant
  at its other end, once known (identify); quiet: nothing arrived on it for
  LINK_SILENCE, counted by timer while its peer is a member not away; leftOut:
  the peer's last LinkState left this link out.

### 6.4 Leadership runner: elections and catching up

- Elections, epochs and catching up (message protocol, Epochs and leaders,
  Catching up).
- resume: after a page reload, with the replica from the saved record, it
  leads its group of one: an epoch of its own above the saved one, before it
  numbers anything or sends a summary (Linking groups again, step 1; SC-25).
- silenceOf, awayOf and leaveOf: if the member is the leader it follows, its
  election starts; silenceOf of a merge's keptLeader abandons the merge first
  (MergeRules). It follows heldEpoch if its sender is heard, then passes
  heldEntries to the pipeline's entry. If not, with its page hidden (its
  host's hidden), it ranks nobody and waits; otherwise it ranks the members
  heard and not away (MeshRunner.isHeard, isAway), itself included, without
  those skipped or leaving.
- First in rank: Session.startEpoch above knownEpoch, then EpochStarted naming
  every member heard, itself and away ones included, without those skipped or
  leaving; it waits ELECTION_WAIT at most for their EpochAck (catchingUp from
  then on). Not first (candidate): it waits ELECTION_WAIT for the EpochStarted
  of the first in rank, then adds it to skipped and ranks again. backOf and
  heartbeat: the leader it follows, heard again and not away, ends an election
  under way; it keeps following it.
- heartbeat: a Heartbeat from the leader it follows that names another leader,
  in a newer epoch, starts its election as if that leader were gone, heldEpoch
  first (DR-07). visible: its election starts, heldEpoch first, if the leader
  it follows is still silent, away, gone or leaving, or it is a candidate.
  Hidden, it follows at once heldEpoch if its sender is heard, and any
  EpochStarted that names it.
- epochStarted: Session.follow if the epoch rules let it (named, and its
  leader silent, away, gone, leaving or the sender, or its own page hidden, or
  it is a candidate, or the merge kept the sender's branch: awaitsMergeFrom;
  and Session.follow accepts the epoch), then EpochAck and the pipeline's
  leaderChanged. Named while its leader is heard and not away, it is kept as
  heldEpoch: the highest epoch, then the sender with the higher seniority;
  newerEntry keeps that sender's entries in heldEntries meanwhile, 16 at most
  (one Entries page): it drops later ones, and resync fills their gap once it
  follows.
- An EpochStarted with the epoch number of the leader it follows, from another
  leader, named or not, means that two groups meet (Session.follow takes no
  second leader of one number; the merge decides). If that leader is still
  heard SILENCE_TIMEOUT after it arrived, two groups meet; a Heartbeat whose
  leader is heldEpoch's sender, in its epoch, does not make them meet, whoever
  sends it (heartbeat). epochAck: once every member named has acknowledged, or
  after ELECTION_WAIT, its source is the member still heard with the longest
  log acknowledged, if after its own.
- It sends the source EntriesRequest with its last entry, again when
  routeChanged names the source, ENTRIES_WAIT counting from the first request
  for each page, so that route changes do not extend it (K4: 9 s at worst).
  entries applies a page (Session.applyEntry), sends each entry as Entry to
  everyone and asks for the next one; snapshot adopts the source's Snapshot
  (Replica.adoptAfterResync). With no answer within ENTRIES_WAIT, it takes the
  next source, or goes on with its own log when none is left; then
  leaderChanged.
- entriesRequest: as a source, it answers with Entries after the new leader's
  last entry when Session.holds it (Session.entriesAfter, with
  Codec.fitsInMessage), otherwise with Snapshot.
- gone: leaders that a Heartbeat showed following a newer one, not ranked in
  this election; named: the members its EpochStarted named, whose EpochAck it
  waits for; givenUp: the sources given up in this catching up.
- timer: ELECTION_WAIT, or ENTRIES_WAIT while it fetches entries. leaveOf: the
  member is kept in leaving, never ranked nor named; if it is the leader it
  follows, its election starts at once; on the leader, Session.remove at once,
  or for every member of leaving once caught up, each participant-left entry
  sent to everyone (SC-29).
- forget, when this device leaves (SC-29): back to follower, its timer
  cancelled, so that no ELECTION_WAIT or ENTRIES_WAIT fires afterwards;
  skipped, gone, leaving, named, acks, givenUp, source, heldEpoch,
  heldEntries, the merge, mergedIn, outsiders, rejoinsAside, beats, seen and
  summaryAside dropped, and knownEpoch back to the first epoch; mergeStarted
  is never cleared, forget() included.
- merge: the merge under way, one at a time (Merge); mergeStarted: as a
  merge's kept leader, the EpochStarted that it sent, with its epoch, sent
  again to a member that it names on its ResyncRequest from a lower epoch;
  beats: each member's last Heartbeat, a Beat (leader, merging, e), for the
  pairs rule and the live leaders heard; heldTimer: SILENCE_TIMEOUT after
  heldEpoch arrived, at which two groups meet if its leader is still heard;
  outsiders: as a follower of a merge's kept group, the kept leader, the
  merge's epoch and the other branch's members, never a source of its catching
  up until a Heartbeat of the kept leader shows its last entry in that epoch
  or a later one.
- partnerShown: the partner that its Heartbeat names in merging, as a leader
  with a merge under way, the decision and its catching up included (pairs).
- As the code has it: leader and follower do not tell whether this device
  leads; leads() and isLeader() read the replica's leader. A session's creator
  keeps the initial follower role until it first catches up.
  state-leadership-runner-* draw the states that the fields make.

### 6.5 Leadership runner: merges

- A merge under way on this device, one at a time (message protocol, Linking
  groups again), which the leadership runner's merging tells. summaries: the
  latest per leader, a pair once both name each other in to; partner: the
  other leader of the pair, which its summary's to and, on a leader, its
  Heartbeat's merging name until the merge ends or is dropped, the decision
  and the kept leader's catching up included.
- followers: its own summary's members: when it leads its group, itself and
  the connected members it hears, in seniority order, without those that
  follow another leader (the returner, a member whose Heartbeat names another
  leader); as a follower that returns, its view of its leader's group: the
  members it hears following that leader in its epoch, that leader and itself
  included.
- returner: on the leader that a returning participant's JoinRequest reached,
  that request and the link it came by. Once decided against its own group:
  keptLeader, above, the higher of the two epochs, and timer, JOIN_RETRY,
  after which it sends the kept leader ResyncRequest, again after each such
  wait (step 4).
- view: on a returner that still follows a leader, its view of that group,
  which pairs with nothing; returned: on a member that comes back, the summary
  that its JoinRequest carries, the same for a repeat; inBoth: in both
  summaries, no merge Snapshot awaited; kept: decided for its own leader's
  branch, its part ending at that leader's EpochStarted; keeping: on the kept
  leader while it catches up, what it numbers once caught up (own and other
  summaries, the mergeAdmission, the merge's epoch). RejoinAside and MergedIn:
  records of two fields. RejoinAside: a JoinRequest's body and the link it
  came by.
- Beat, Outsiders and Keeping: records of the fields given above.
- How the leadership runner merges (message protocol, Linking groups again).
  Two groups meet (heartbeat, epochStarted, groupSummary: a message from a
  member that shows another live leader): the leader starts step 1, its
  summary to everyone; a follower with no merge under way sends its leader
  GroupSeen, the other leader and its epoch, kept in seen with a
  SILENCE_TIMEOUT timer, after which it sends it again while it still hears
  that group and no merge has started.
- groupSeen, on the leader: step 1 as if it had heard that leader, at once
  even while it catches up, the pairs rule included (only the smaller
  identifier starts, meetAsLeader); dropped when it names itself, during
  another merge, when it names the leader and epoch of a summary in mergedIn,
  or when that leader's last Heartbeat names this leader in its epoch; a
  device that does not lead drops every GroupSeen.
- Over the app's maximum: at the decision, the kept leader asks
  Session.mergeAdmission which members to be joined do not fit (counted after
  the other summary's left, the newest first), names them in EpochStarted's
  refused, neither in members nor in an entry, records each in mergedIn (a
  MergedIn with refused), and sends that EpochStarted again, to one of them,
  on its ResyncRequest or JoinRequest. Such a record goes only at forget() or
  at a Heartbeat of that participant whose last entry is in the merge's epoch
  or a later one: neither its Leave nor its silence removes it (leaveOf never
  touches mergedIn, disconnectSilent walks the session's members only, and
  joinRequest answers a refused record before its delete), so it can stay for
  the session's life. epochStarted receives refused: only from keptLeader,
  above above; a device that sees itself there sends Leave to everyone, then
  the host's refusedInMerge; before that it waits, and abandons, as any device
  decided against its own group.
- With no merge under way, a leader drops a summary that does not name it in
  to (one that names it starts the merge: groupSummary below), and a follower
  keeps another leader's summary in summaryAside for SILENCE_TIMEOUT, so that
  its own leader's summary finds it. returning, on a member that comes back,
  gives the summary of its group, a group of one when it hears no other
  member, its view of its leader's group when it still follows one (that
  leader among its members), and the same one for a repeat; it starts the
  merge.
- A merge that such a view started on the leader it reached, partner the
  leader that the view names, has the merge timer of any undecided merge from
  its own summary: dropped SILENCE_TIMEOUT later without evidence of that
  partner, the returner's presence being none.
- joinRequest, on the leader, from a returning participant: kept in
  rejoinsAside while it catches up, handled once it has; refused with busy
  during another merge, the returner of the merge under way answered with its
  summary again; one whose group names this leader in its own epoch, from a
  member that still follows it, starts no merge: it gets the leader's own
  summary alone; otherwise it sends its own summary to the returner and both
  to its group, then decides.
- A returner whose merge holds only its own summary ends it when a summary
  with no to names its own leader in its epoch: nothing to merge (mergeEnded,
  no message shown); its leader's summary with a to starts its part as a
  follower.
- groupSummary: kept, the latest per leader, a later one replacing the earlier
  until the decision; with no merge under way, on a follower its own leader's
  summary starts one, whatever its epoch (the follower path checks none), and
  on a leader one that names it in to (its sender's leader the partner); a
  leader drops one naming another leader in to, and a third leader's during a
  merge. Pairs: a merge joins two groups; without a JoinRequest only the
  leader with the smaller identifier starts it, and none starts one with a
  leader whose Heartbeat names another partner in merging; a leader whose
  partner's summary or Heartbeat names another partner drops its merge
  (unpaired) and starts again while the groups meet. With a pair (each to
  naming the other's leader, or a returner's own summary and the one naming
  it), it decides (D-15, Branches.chooseKeptBranch). A follower's merge not
  decided yet ends when its leader's Heartbeat names no partner in merging
  (heartbeat), or on the merge's timer, SILENCE_TIMEOUT after its leader's
  latest summary without the partner's; it then sends GroupSeen again while
  the groups meet.
- Its branch kept, the leader starts an epoch above both, sends EpochStarted
  naming both summaries' members, each once, and catches up from its own group
  first (role catchingUp, named: its own summary's members), the merge still
  under way: meanwhile it drops a JoinRequest or a ResyncRequest from a member
  of the other summary, whose JOIN_RETRY or resync timer sends it again, and
  refuses another returner with busy. A participant in both summaries counts
  in its own only: taken out of the other's before it numbers, sends and
  records, and never its source.
- A device in both applies the decision as of the kept group, and without its
  EpochStarted JOIN_RETRY after the decision sends the kept leader
  ResyncRequest, again after each such wait; the kept leader, its merge
  EpochStarted kept for its epoch, answers a member that it names, from an
  epoch below it and with no record in mergedIn, with that EpochStarted again,
  to set; one in neither treats itself as disconnected: no merge Snapshot
  awaited, an epoch of its own above the merge's at once, back by the return
  path.
- Once caught up, it numbers participant-rejoined for each of the other
  summary's members that its replica holds, in its order, then
  participant-left for the other summary's left, then participant-joined for
  each it does not hold (Session.admit, with the summary's display name, or
  the new default that mergeAdmission gave, and realAddress), so that admit
  counts the places after the departures, as mergeAdmission does; it sends
  each of those members its merge Snapshot (by the returner's link when no
  route reaches it), keeps each in mergedIn, and is leader (host's merged).
- MergedIn: the other group's summary that it merged and its own that it sent,
  kept per participant. A later joinRequest of a participant in mergedIn is a
  repeat only when its group has the epoch, leader and lastSequence of the
  summary merged: its own summary and its Snapshot go again; any other starts
  a new merge. The record goes once that participant adopted its merge
  Snapshot (its Heartbeat's last entry in the merge's entry epoch or a later
  one; naming this device is not enough) or is numbered disconnected (step 4).
  Its own leader's branch kept, the merge ends and it follows that leader's
  EpochStarted as any.
- A follower of the kept group ends its merge at the EpochStarted it follows
  (epochStarted), even with one summary of the two, so that merging no longer
  stops its forwarded handshakes, or, that EpochStarted lost, at its leader's
  Heartbeat in an epoch above the summaries' (heartbeat) (step 4). The other's
  kept: the pipeline's awaitMerge, and ResyncRequest every JOIN_RETRY.
  awaitsMergeFrom: it waits for its merge Snapshot from this kept leader;
  mergeSnapshot: the first Snapshot from it above the two epochs, adopted
  (Replica.adoptAfterMerge), then it follows the kept leader, the pipeline's
  merged and the host's merged.
- resyncRequest: as the kept leader, a ResyncRequest of a participant in
  mergedIn gets its Snapshot again; whether it answered. No exit through the
  kept leader: decided against its own group, with no merge Snapshot and
  nothing heard from keptLeader for SILENCE_TIMEOUT (MeshRunner.isHeard),
  ResyncRequest sent or not, the merge ends before any election (silenceOf
  abandons first): the kept leader and the decision forgotten, the pipeline's
  and the host's mergeAbandoned, its own log kept.
- Then a leader, or a device that followed the merge's epoch, leads an epoch
  of its own at once, never an election, above the merge's (one above
  knownEpoch, at least two above above), naming itself and the members heard
  whose latest Heartbeat (beats) names it, none for a device that followed
  another leader before the merge. A follower that still follows and hears its
  own leader keeps following it, starts nothing and follows that leader's
  EpochStarted; one whose leader is silent too leads alone.
- Until then it starts no election (elect suppressed while decided: silenceOf,
  awayOf, leaveOf, visible, a Heartbeat of its leader naming another leader);
  its leader's Heartbeat naming keptLeader shows the merge's EpochStarted
  lost, which the JOIN_RETRY ResyncRequest gets again (or the merge Snapshot).
  It also drops any EpochStarted but keptLeader's and, while it follows it,
  its own leader's, at which it abandons the merge first, then follows it.
- A member of the kept group in an election takes no source among the members
  that the merge's EpochStarted named and its own leader's summary did not
  list (outsiders), until a Heartbeat of keptLeader shows its last entry in
  the merge's epoch. A returner is back in SC-23's state and can read any
  participant's code again.
- newHandshake (the handshake host's starting): a new QR handshake that this
  device starts ("Read a code", "Invite someone", an offer opened; not a later
  step of one on screen), decided against its own group and with no merge
  Snapshot, abandons the merge first, before returning takes the new
  JoinRequest's summary; then it starts an epoch of its own at once, above the
  merge's, never an election, keptLeader heard or not; the pipeline's
  mergeAbandoned, not the host's: it says nothing and ends no screen (step 4).
- On the leader, a merge not decided yet ends on the merge's timer, so that it
  answers busy no longer and starts again while the groups meet (step 1):
  SILENCE_TIMEOUT after its own summary without evidence of its partner, then
  after the last: the partner's summary naming it in to, or the partner's
  Heartbeat naming it in merging. Never mere presence (MeshRunner.isHeard),
  another leader's Heartbeat, or the returner of a view. A returner keeps
  JOIN_RETRY until the merge's outcome, its next JoinRequest carrying its
  group as it stands.

### 6.6 Action pipeline and app adapter

- Admission and the leader's order; each command's replica and events go to
  the host's keep.
- admit: on the leader, admits the newcomer of a JoinRequest without group
  (Session.admit), sends its participant-joined entry to the others and
  Welcome by the link the request came on; a repeated request from the same
  newcomer, whose Welcome was lost, gets the same Welcome (SC-03 to SC-05,
  SC-07, SC-08); a full session answers JoinRefused (SC-12).
- propose: this device's action, under its next counter, is kept after its
  earlier proposals, in order (Replica.propose, DR-03); none is dropped. Only
  the first, pending, is under way: the leader numbers its own at once (kept
  aside while it catches up; kept pending while the app is paused, until the
  group has its minimum again or a merge's Snapshot), another participant
  sends ProposeAction to the leader; refused with paused, it keeps its pending
  one and sends it again once an entry or a Snapshot shows the app no longer
  paused (DR-17).
- Once the pending one is numbered (its counter at most this device's
  lastCounter in the session recorded, by an entry or a Snapshot) or refused,
  the next is proposed. The list has no bound: sessions are short and actions
  come from taps.
- proposal: the leader numbers it (Session.number) and sends the entry to
  everyone it reaches, or answers ActionRefused (SC-17, SC-18); a repeat is
  dropped (DR-03). lastRefusals: per proposer, the last counter refused and
  its reason, in memory on the leader only, for a refusal with rules: one with
  paused is not kept, so that the proposal sent again once the app runs is
  validated then (DR-17); a repeat of a kept one gets the same ActionRefused
  without being validated again.
- keptAside: while catchingUp, the leader keeps aside the ProposeAction and
  JoinRequest that reach it, resends included, and its own proposals (message
  protocol, Catching up).
- entry and refused: the session logic passes only those of the leader that
  this device follows; e, the envelope's epoch, goes to the domain as the
  sender's epoch, which drops older epochs from SC-20 (slice 4, the failover
  step). entry is applied (applyEntry). refused: with rules, the replica
  forgets its pending proposal if counter names it (Replica.refused), then
  proposes the next; with paused, it keeps it; no participant applies the
  refused action, and the app is not told (SC-18).
- leaderChanged: the leadership runner calls it once this device follows a new
  leader, after EpochStarted, or leads and has caught up. A follower resends
  its pending proposal, same counter, to the new leader. A new leader handles
  what it kept aside in arrival order, its own kept proposals first, the
  repeat check first (DR-03; the failover step of slice 4).
  routeChanged(member): this device's route to the member changed or appeared.
  If the member is the leader it follows, a follower resends its pending
  proposal, same counter: one in flight on a link that closed may be lost, and
  one that found no route is sent now.
- The leader drops a repeat, and answers a repeat of a refused one from
  lastRefusals. No retry timer: a link that stays open loses nothing (DR-03).
  It repairs a follower's log (message protocol, Ordering, duplicates and
  loss).
- afterGap: the entries of its leader that come after a gap, kept aside in
  order. The gap, an entry already applied with another entry epoch, or a
  Heartbeat of its leader that shows either, or a last entry before its own
  (leaderHeartbeat), sends the leader ResyncRequest with its last entry, one
  at a time (resyncing): again after Entries that leave it behind or, with no
  answer, on the next such Heartbeat. diverged: its log diverged from its
  leader's, every later entry kept aside until the Snapshot, or until Entries,
  which clear it. refusedPaused: its pending proposal was refused with paused
  (DR-17).
- resyncRequest: the leader answers with Entries, the next page
  (Session.entriesAfter, with Codec.fitsInMessage), when Session.holds the
  participant's last entry, otherwise with Snapshot, except to a member that
  its replica lists as disconnected, which gets nothing (it goes through a
  merge); a device that does not lead, or that catches up, answers nothing.
  entries applies each entry of Entries from its leader, then the entries kept
  aside that follow. resync: a Snapshot from its leader whose last entry its
  log holds is dropped when every entry after it there was numbered in the
  sender's own entry epoch (a late answer); otherwise, a former leader having
  numbered some, it cuts the log back.
- An adopted one replaces its replica (Replica.adoptAfterResync, at the fork
  point that Branches.forkPoint finds in the two epoch histories): actionsLost
  if the entries it replaces hold an own action, and its kept proposals follow
  the snapshot (DR-03); a pending one still kept goes again to its leader,
  same counter, since messages were lost, perhaps it, and the repeat check
  makes it safe; then the entries kept aside that follow it are applied.
- awaitMerge: a merge kept the other group's branch (mergeWait): the kept
  leader's entries are kept aside, Entries dropped, and no ResyncRequest or
  proposal sent, until its merge Snapshot (step 4). merged: that Snapshot was
  adopted; the entries kept aside that follow it are applied, a gap left
  resynced, and its pending proposal, if kept, goes to the kept leader (step
  5, DR-03). mergeAbandoned: the merge was abandoned, its kept leader silent:
  mergeWait cleared, and the kept leader's entries kept aside dropped (step
  4).
- forget, when this device leaves (SC-29): drops keptAside, lastRefusals and
  afterGap, and clears its flags, so that a session joined next keeps no
  proposal, refusal or entry of the one left; the replica's own kept proposals
  go with the record (SessionLogic.leave).
- Realizes AppStep with the app contract: converts AppJson to the app's own
  state and action types, members to AppParticipant with an opaque id, and
  domain events to ParticipantsChanged (SC-35).

### 6.7 View state

- code: the text drawn as a QR code: the offer URL, the answer or a refusal
  code (SC-06, SC-07, SC-13). language absent: the browser's (SC-32).
- feedback: sound and vibration on (DR-05).
- disconnected: this device is a member, the session has another member, and
  it hears none of them (MeshRunner.isHeard): none heard within
  SILENCE_TIMEOUT, or since this page load, so that a device resumed after a
  reload starts disconnected (SC-25). The session screen is then
  sc-23-disconnected, whatever paused says (SC-23). The screen draws its
  status from this field, announced when it becomes true; messages show below
  it. A device cannot tell which side lost the network: participants give its
  own with no status and every other disconnected, from the replica, saved one
  included; the app's view gets the replica's app state and participants.
- proposeAction keeps no action meanwhile and tells pausedUntilConnected, each
  with a new message id. The participantDisconnected events of its own group
  of one's entries tell nothing: the list is enough, and no text names the
  side that lost the network; nor does its own participant's: a device is
  never told its own disconnection, which its leader numbered while its page
  was hidden, for example. A device that started no epoch of its own meanwhile
  (a leader, or a hidden page) ends the state once it hears its leader again
  and another member: for a leader, which hears itself, another member.
- One that started an epoch of its own ends it only at the merge's outcome,
  its merge Snapshot or its own EpochStarted when its branch is kept, which
  also ends a returner's QR handshake screens. Either way with the status
  connectedAgain (SC-24); or when it leads a group in which it hears another
  member, a newcomer admitted, whose participantJoined status is told instead.
- Present during a QR handshake, for the texts of its screens (SC-10, SC-11).
- side: the participant shows the first code; the newcomer joins. failure, on
  the explained screen, chosen by side and failure: sessionFull with max, "max
  of max participants" (sc-12-refused-newcomer); fullAfterMerge with max,
  either side, on sc-14-handshake-failure's layout (mockups, Failure texts),
  also with no handshake under way: refusedInMerge; ownMustUpdate or
  otherMustUpdate, which name this device or the other as the one to update:
  the newcomer's, with ViewState.code holding the refusal code
  (sc-13-versions-newcomer), or the participant's
  (sc-13-versions-participant).
- One code for each status message and next action of the mockups; the shell's
  catalogs give its text (SC-34, SC-37), a count in a plural form
  (newcomerRefusedFull, SC-12): max as decimal text in values, which the
  shell's catalog call converts to a number for the plural form.
  pausedUntilConnected and connectedAgain: an action tried while disconnected,
  and the end of it (SC-23); participantBack: values.name is back (SC-24).
- notLinkedAgain: a merge that this device abandoned, its kept leader gone
  (SC-24).
- actionsLost: a resync's Snapshot replaced actions of this device's own; a
  text of its own, not sc-28's, dismissible as actionsDiscarded is (DR-03).
