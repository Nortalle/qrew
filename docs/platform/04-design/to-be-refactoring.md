# To-be design of the session logic (slice 5 refactoring)

The target structure of `packages/core/src/session/` and of the pure rules
that move to `domain/`, agreed with the maintainer before the end of slice 5.
It is the plan of a behaviour-preserving refactoring: it changes the shape of
the code, not what the code does. Rule changes are kept apart: each is a rule
of [the message protocol](message-protocol.md) (and an ADR when it changes a
recorded choice), coded in its own commits, never inside a refactoring commit.

Inputs: the class inventory generated from the code by tplant (not committed
until a tools ADR), the reviewed as-is state and sequence diagrams of the
leadership runner, the refactoring inventory (16 ranked candidates), the
liveness review `docs/reviews/platform-06-architecture-and-adr-liveness.md`
(L1 to L9) and the as-is review (27 findings, one confirmed bug).

| Diagram                                                                   | Object, point of view                                        | Scenarios                                        |
| ------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------ |
| [class-tobe-session-structure](diagrams/class-tobe-session-structure.svg) | The session logic, its domain rules and the protocol modules | all the platform's, as the session class diagram |
| [class-tobe-leadership](diagrams/class-tobe-leadership.svg)               | Today's `LeadershipRunner`, split into five parts            | SC-19, SC-20, SC-22 to SC-29                     |
| [state-tobe-merge-phase](diagrams/state-tobe-merge-phase.svg)             | `MergePhase`, as one device sees its part in a merge         | SC-24, SC-27, SC-28                              |

## Why

Four classes hold most of the session logic: `LeadershipRunner` (1554 lines,
25 fields, 70 methods), `HandshakeRunner` (1064 lines), `SessionLogic` (729)
and `ActionPipeline` (528). In the leadership runner, a merge is an implicit
state machine spread over ten optional fields of one record, a merge ends in
fourteen places, and the order of the tests that route an `EpochStarted` is
hidden in the five terms of one guard. Participant identifiers are compared
by hand 125 times. The edge cases of slice 5 came from these places.

## Structure

![To-be structure of the session logic](diagrams/class-tobe-session-structure.svg)

- **Domain, pure.** `ParticipantId.equals` and `key`, `ParticipantSet` and
  `ParticipantMap<V>`. The existing `Branches` module gains `decide`, the
  pairing and outcome of today's `decide` (`partner`, then `decide`, which
  returns a `MergeOutcome` union);
  the existing `Leadership` module replaces `chooseLeader` with the ranking,
  the choice between held `EpochStarted`s and the longest source. `Session`
  holds a `History` value: the starts of its epochs, the members that left
  and the base's last action. Each rule is tested with tables of cases.
- **Session.** `SessionLogic` stays the facade of the `SessionApi`. A
  `MessageRouter` has one arm per message type, with named guards, and the
  compiler checks that every type has its arm. A wiring module builds the
  objects, a view projection module computes the view without effects, and
  `Connectivity` holds the connection state. `Numbering` is the one place
  that numbers an entry and sends it to everyone (five copies today).
  `ActionPipeline` reads the merge phase instead of mirroring it in its own
  flag; its operations called by the leadership runner stay, since they keep
  entries aside and release them. `MeshRunner` does not change.
  As built (step 9): `wiring.ts` (`wire`, which builds the runners in
  today's order and gives each its host through one `SessionHooks`
  record), `view-projection.ts` (`viewOf`) and `Connectivity` (whether the
  device is disconnected from the others and has an epoch of its own).
  Where it differs from the target above: `wire` takes the offer prefix
  and a `SessionHooks` record of twelve operations that call back into
  `SessionLogic`, and returns the `Runners`, not `SessionParts`; `viewOf`
  takes a `ViewInput`; `Connectivity` is a mutable object that asks the
  mesh runner whether a member is heard, not a value; the status messages
  stay in `SessionLogic`; `Numbering` is not created (see "As built (step 8)");
  `ActionPipeline` still mirrors the merge in its own flag (`mergeWait`), a change
  left to step 10, whose rules change the merge.
- **Handshake.** `HandshakeRunner` becomes `QrHandshake` (one flow, a state
  machine over its screens), `ForwardedHandshakes` and `VersionCheck`.
  As built (step 9): `QrHandshake` and `ForwardedHandshakes` in
  `session/handshake/`, `VersionCheck` a module of functions (this build's
  versions, `readCode`, `compatible`, `mustUpdate`); the two handshake test
  files move into the folder. Where it differs from the target above:
  `HandshakeRunner` stays, as a facade with the same public operations,
  which the router and the session logic call instead of the two parts; an
  opened link goes to the forwarded handshakes first, then to the QR flow,
  and a closed link goes to both. `QrHandshake` is not a state machine over
  its screens: the flow keeps its `screen` field, and its transitions stay
  in its operations, since the step moves code and changes no type. That
  state machine is deferred to the end-of-slice fixes, where the maintainer
  may also drop it.
- **Protocol.** `codec.ts` becomes a messages module (types), a JSON readers
  module and one encode and decode pair per message type. The wire format
  stays byte-identical.
  As built (step 9): `messages.ts` (the types), `json-read.ts` (the readers
  and `Refused`) and `codec.ts`, where `encodeMessage` and `decodeMessage`
  dispatch each type to its `BodyCodec`. Where it differs from the target:
  a fourth module, `structures.ts`, holds what several messages and the
  saved replica share (entries, the snapshot, the group summary, entry
  epochs and last entries), so that `replica-encoding.ts` no longer
  imports the message codec and shares `MAX_INTEGER` instead of keeping
  its own copy; types that carry the same body share one
  pair (16 pairs for 21 types); the dispatch stays two `switch`
  statements, which narrow each body without a type assertion.

## The leadership runner

![The leadership runner split](diagrams/class-tobe-leadership.svg)

- `Election`: the role (a union whose variants carry their own data), the
  known epoch, the held `EpochStarted`, the gone and leaving sets, and the
  leader's upkeep. It offers the other parts named writes: raise the known
  epoch, settle as a follower, start catching up with a given epoch and
  named members, clear the held `EpochStarted`.
- `CatchUp`: acknowledgements, source, pages of entries, given up sources,
  and the members excluded as sources after a merge kept by their own leader.
- `GroupMeeting`: the beats and `GroupSeen`; it detects another leader and
  offers a read-only `GroupView` (own group, view, a partner named, the live
  leaders heard).
- `MergeCoordinator`: the merge (the returned summary, the view and the
  returner, kept for the merge's whole life) and its phase, one timer per
  phase, the summaries
  and returners' `JoinRequest`s that pair and decide, the summary and
  requests kept aside.
- `KeptBranch`: the work of the leader whose branch is kept: the merge's
  epoch, then its entries and `Snapshot`s, the merged-in records and the
  answers to their `ResyncRequest`s.

The parts depend on one another (about twenty links): every link is an
operation named in its owner's interface, never a field read or written from
outside. The facade keeps today's public operations. Each one that concerns
several parts calls them in one written order. For `epochStarted`, the
merge and whether its sender is the awaited kept leader are read once, before
the first step, and passed on:

1. `Election`: raise the known epoch, whatever follows, so that a dropped
   `EpochStarted` still raises it;
2. `MergeCoordinator`: refused in a merge, the decided-against filter, an
   abandon;
3. `GroupMeeting`: another leader's epoch;
4. `Election`: follow or hold;
5. `MergeCoordinator` again, with whether the device followed: that ends a
   merge.

This order is where the refactoring must be read with most care.

**Checkpoint.** The split is the target, not yet a decision. Steps 2 to 6 of
the order of work come first and do not change the classes; then the
leadership runner is measured again, and the split is decided on the code:
this one, a variant, or fewer parts.

**As built (step 8).** The checkpoint kept these five parts. The code is in
`packages/core/src/session/leadership/`, described by
[class-design-leadership](diagrams/class-design-leadership.svg); the
facade stays `LeadershipRunner`. Where it differs from the target above:

- Links: 49 operations cross between parts, over 16 of the 20 ordered pairs,
  not about twenty; 24 of them are reads. Each part receives the others
  typed as its own record of links (`ElectionLinks`, `CatchUpLinks`,
  `GroupMeetingLinks`, `MergeCoordinatorLinks`, `KeptBranchLinks` in
  `parts.ts`), which names the operations that it may call, so the compiler
  refuses any other. One object crosses: `Election` hands the catching up's
  role to `CatchUp`, which writes its acknowledgements, sources given up and
  source, as the member table foresees. The parts form one knot (7 of the 10
  pairs call each other both ways).
- `KeptBranch` calls `MergeCoordinator` (`keeping`, `returnerLink`, `end`),
  and `CatchUp` calls `KeptBranch` (`finishKeep`) once caught up: the
  kept leader's numbering ends the merge.
- No shared `Numbering` class: `KeptBranch` numbers a merge's entries with
  a private method, and `Election`'s leader upkeep numbers the leaving and
  silent members inline.
- `Election` also offers `becomeLeader`, `leaderUpkeep` (leaving members
  removed, silent ones numbered disconnected) and `epochNaming`, which takes
  the session's leader and epoch as the `EpochStarted` found them.
- `epochStarted` keeps the five steps; step 2 is two operations,
  `refusedIn` then `letsFollow`.
- The held `EpochStarted` stays three fields of `Election` (the epoch, its
  entries, its timer), not one `HeldEpoch`; `mergeStarted` is an inline
  record of `KeptBranch`; `GroupView` offers `namesAsLeader` and
  `lastEpochOf`, and the live leaders heard stay inside `GroupMeeting`.
- The merge keeps its summaries, partner and timer on `Merge`, as step 6
  left them: step 8 moves code and changes no type. The phases that tell a
  leader's, a returner's and a follower's undecided part apart wait for
  step 10, whose rules change those parts.

Where each field and private method of today's `LeadershipRunner` goes:

| Member                                                            | Kind     | Place                                                                                                  | Note                                                                   |
| ----------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| `role`                                                            | field    | Election                                                                                               | the Role union; CatchUp writes only inside CatchingUp                  |
| `timer`                                                           | field    | Election (ELECTION_WAIT as a candidate) and CatchUp (ELECTION_WAIT for acknowledgements, ENTRIES_WAIT) | today one field with two meanings; leaving catching up stops CatchUp's |
| `skipped`                                                         | field    | Election, in Role.Candidate                                                                            |                                                                        |
| `awaited`                                                         | field    | Election, in Role.Candidate                                                                            | the first in rank awaited while the timer is ELECTION_WAIT             |
| `gone`                                                            | field    | Election                                                                                               |                                                                        |
| `leaving`                                                         | field    | Election                                                                                               |                                                                        |
| `knownEpoch`                                                      | field    | Election                                                                                               | others raise it through raiseEpoch                                     |
| `named`                                                           | field    | CatchUp, in Role.CatchingUp                                                                            |                                                                        |
| `acks`                                                            | field    | CatchUp, in Role.CatchingUp                                                                            |                                                                        |
| `givenUp`                                                         | field    | CatchUp, in Role.CatchingUp                                                                            |                                                                        |
| `source`                                                          | field    | CatchUp, in Role.CatchingUp                                                                            |                                                                        |
| `heldEpoch`, `heldEntries`, `heldTimer`                           | field    | Election, as one HeldEpoch                                                                             |                                                                        |
| `merge`                                                           | field    | MergeCoordinator, as MergePhase                                                                        | the unused followers field goes                                        |
| `mergedIn`                                                        | field    | KeptBranch                                                                                             |                                                                        |
| `mergeStarted`                                                    | field    | KeptBranch                                                                                             | a MergeStarted record                                                  |
| `rejoinsAside`                                                    | field    | MergeCoordinator                                                                                       | replayed at caughtUp                                                   |
| `beats`                                                           | field    | GroupMeeting                                                                                           |                                                                        |
| `seen`                                                            | field    | GroupMeeting                                                                                           |                                                                        |
| `summaryAside`                                                    | field    | MergeCoordinator                                                                                       | read by groupSummary only                                              |
| `outsiders`                                                       | field    | CatchUp, as excluded                                                                                   | outlives the merge; set by decide, cleared by a Heartbeat              |
| `mesh`, `pipeline`, `clock`, `host`                               | field    | each part receives the ports it uses                                                                   |                                                                        |
| `decide`                                                          | method   | MergeCoordinator                                                                                       | pairing and outcome move to Branches.partner and Branches.decide       |
| `abandon`                                                         | method   | MergeCoordinator                                                                                       |                                                                        |
| `askForMergeSnapshot`                                             | method   | MergeCoordinator                                                                                       |                                                                        |
| `keepBranch`                                                      | method   | KeptBranch                                                                                             | starts catching up through startCatchingUp                             |
| `finishKeep`                                                      | method   | KeptBranch                                                                                             |                                                                        |
| `number`                                                          | method   | Numbering                                                                                              |                                                                        |
| `realAddressOf`                                                   | method   | KeptBranch                                                                                             |                                                                        |
| `ownGroup`                                                        | method   | GroupMeeting, in GroupView                                                                             |                                                                        |
| `viewOf`                                                          | method   | GroupMeeting, in GroupView                                                                             | not the view projection of the session                                 |
| `endMerge`                                                        | method   | MergeCoordinator                                                                                       | a phase change to NoMerge                                              |
| `cancelMergeTimer`                                                | method   | MergeCoordinator                                                                                       | the timer of the phase                                                 |
| `undecided`                                                       | method   | MergeCoordinator                                                                                       | a test on the variant                                                  |
| `leads`                                                           | method   | Election, in LeadershipView                                                                            |                                                                        |
| `isMember`                                                        | method   | Election, in LeadershipView                                                                            |                                                                        |
| `namesOtherPartner`                                               | method   | GroupMeeting, in GroupView                                                                             |                                                                        |
| `merged`                                                          | method   | KeptBranch                                                                                             |                                                                        |
| `meets`                                                           | method   | GroupMeeting                                                                                           |                                                                        |
| `meetAsLeader`                                                    | method   | GroupMeeting                                                                                           |                                                                        |
| `tellLeader`                                                      | method   | GroupMeeting                                                                                           |                                                                        |
| `clearSeen`                                                       | method   | GroupMeeting                                                                                           |                                                                        |
| `keepAside`, `clearAside`                                         | method   | MergeCoordinator                                                                                       |                                                                        |
| `keepLatest`                                                      | method   | MergeCoordinator                                                                                       |                                                                        |
| `armEvidence`, `armFollower`                                      | method   | MergeCoordinator                                                                                       | one arm per phase                                                      |
| `endUndecided`                                                    | method   | MergeCoordinator                                                                                       | calls GroupMeeting.meets                                               |
| `follows`, `isLeader`, `canLead`                                  | method   | Election, in LeadershipView                                                                            |                                                                        |
| `hold`, `clearHeld`, `follow`                                     | method   | Election                                                                                               |                                                                        |
| `elect`, `lead`, `settle`                                         | method   | Election                                                                                               |                                                                        |
| `acksEnded`, `nextSource`, `requestEntries`, `giveUp`, `caughtUp` | method   | CatchUp                                                                                                |                                                                        |
| `disconnectSilent`, `removeLeaving`                               | method   | Election                                                                                               | the leader's upkeep                                                    |
| `wait`, `cancelTimer`                                             | method   | Election and CatchUp                                                                                   | each its own timer                                                     |
| `higher` (module function)                                        | function | `Epoch.max` in the domain                                                                              |                                                                        |

## Merge phases

![MergePhase, one variant per state](diagrams/state-tobe-merge-phase.svg)

**As built (step 10).** `MergePhase` has the three undecided variants
`leaderAwaits`, `returnerAwaits` and `followerPart`. A returner that leads
moves to `leaderAwaits` once a leader's summary names it in `to`; a device
in `leaderAwaits` or `returnerAwaits` that follows moves to `followerPart`
at its own leader's summary with `to`. The summaries, the partner, the
timer and the returner's fields stay on `Merge`: a returner's `view`
outlives its move to `followerPart`, and both timers end any undecided
variant, the one armed deciding how. In an undecided merge the partner is
unset exactly in `returnerAwaits`, which the answer to a returner that
follows its own leader reads (P-SUMMARY-14). The change keeps every
behaviour: that invariant held as a runtime assertion over the tests and
900 seeded fuzz runs, and the fuzz digests are the same before and after,
though they cannot tell the variants apart.

Every phase is checked against one invariant: it ends on its own timer, or on
a message that a live device must send. A timer that only sends a request
again (`JOIN_RETRY`) is no end, unless it can also end the phase, as the
`JOIN_RETRY` after the first `ResyncRequest` does (P-VANISH-12). The coloured exits are rule changes that today's
code lacks:

| Exit                                                                                                                                                                                                              | Source                                             | When                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | -------------------------------------- |
| `KeptByOwnLeader` ends as soon as the device stops following its own leader, whatever the cause                                                                                                                   | confirmed bug, F4                                  | before the refactoring, as its own fix |
| `AwaitsSnapshot` and `InBoth` abandon when the kept leader's `Heartbeat` names another leader, in an epoch not below its summary's                                                                                | L5, 5g review G8                                   | step 5g                                |
| `Keeping` ends with an abandon when the device follows another `EpochStarted`                                                                                                                                     | as-is F07                                          | step 5g                                |
| `returning()` during `Keeping` gives nothing; `QrHandshake` sends its `JoinRequest` again at `JOIN_RETRY`                                                                                                         | as-is F06, option A                                | step 5g                                |
| `AwaitsSnapshot` and `InBoth` abandon when, `JOIN_RETRY` + `HEARTBEAT_INTERVAL` after the decision, the kept leader's `Heartbeat` is still in an epoch not above `above` and no merge `EpochStarted` was followed | to-be review F5, maintainer's choice; 5g review G7 | step 5g                                |
| `KeptByOwnLeader` ends when its own leader's `Heartbeat` names no partner, or another, in `merging`, in an epoch not above the summaries'                                                                         | 5g review G3                                       | step 5g                                |
| `AwaitsSnapshot` and `InBoth` abandon at a `JOIN_RETRY` after the first `ResyncRequest` when the kept leader's latest `Heartbeat` names the device in `merging`                                                   | F2's chain of leaders, P-VANISH-12's review        | step 5g                                |

One case broke the invariant, found by the review of this design and not
run: with one summary lost, one leader could stay in `LeaderAwaits` and the
other in `AwaitsSnapshot` for good, since each `Heartbeat` re-arms the
evidence timer. The maintainer chose its rule on 2026-12-24 (last row of the
table but one): `AwaitsSnapshot` and `InBoth` end `JOIN_RETRY` +
`HEARTBEAT_INTERVAL` after the decision when the kept leader's `Heartbeat`
is still in an epoch not above the summaries', so that the other leader's
evidence stops and `LeaderAwaits` ends on its own timer; the review of the
step 5g rules added the last row, so that `KeptByOwnLeader` on that
leader's followers ends at its next `Heartbeat`. The protocol states each
exit with its rule ID (P-VANISH-10, P-KEPTLEADER-07, P-KEPTLEADER-08,
P-VANISH-11, P-KEPTFOLLOWER-04, P-VANISH-12). A chain of leaders that hear
each other only through relays broke the invariant again: a device decided on
an older summary of its kept leader, which then led another merge and started
one with it, waited in `AwaitsSnapshot` while that leader waited in
`LeaderAwaits`; the last row ends it.

## The other step 5g rules

| Rule                                                                  | Place                                                                                                   |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| L1: a summary from a leader that a heard member's `Heartbeat` names   | `MergeCoordinator.groupSummary`, reading `GroupView`                                                    |
| G2: a follower keeps aside a summary naming its own leader            | `MergeCoordinator.groupSummary`, the follower's part                                                    |
| L2: the history bounded by its count                                  | `History`, held by `Session`                                                                            |
| L3: `left` and the base's last action kept when entries are cut       | `History`, read by `Session.summary`                                                                    |
| L4: one definition of the live leaders heard                          | `GroupView.liveLeaders`, reading the mesh and `Election`                                                |
| L6: the resumed-leader rule only after one unanswered `ResyncRequest` | `Election`, which reads the merge phase and waits                                                       |
| L7: one sentence of the protocol                                      | `message-protocol.md` only                                                                              |
| L8: a seeded convergence run, with message loss                       | the shared test toolkit                                                                                 |
| L9: the merge records typed                                           | `MergeStarted`, `MergedIn` in `KeptBranch`; `RejoinAside`, `MergePhase`, `Keeping`, `Beat`, `Outsiders` |

The rules themselves stay in the protocol, their one source; the diagrams
only show where each will live.

## Order of work

1. Fix the confirmed bug: protocol rule, reviewed; the integration test,
   leader's silence, `Away` and `Leave` included; the code.
2. Participant identity helpers.
3. One test toolkit for the session logic tests.
4. The message router.
5. The pure leadership and merge rules in the domain. `History` waits for
   step 5g, whose rules L2 and L3 are its reason.
6. Explicit states: `Role` and `MergePhase` as unions. Step 6 gives each
   role its data, and gives the merge the phases that today's fields hold
   (undecided, keeping, kept by its own leader, awaiting the merge Snapshot,
   in both); no merge stays `undefined`, and the summaries, the partner and
   the timer stay on the merge. The phases that carry those, and the ones
   that tell a leader's, a returner's and a follower's undecided part
   apart, wait for step 10 (see "As built (step 8)").
7. Checkpoint: measure the leadership runner again and decide its split.
8. The leadership runner split, then its tests split the same way.
9. The handshake runner split; `SessionLogic` wiring and view; the codec.
10. Step 5g. With the undecided phases of step 6, it also settles what a
    leader does when it reads a code during a merge that is neither its
    keep nor its own return (decided against its own branch, or started by
    another leader): today it drops that merge for the return, a case that
    no rule states (`docs/reviews/platform-06-5g-kept-leader-follows.md`,
    F5).

The black-box `SessionLogic` tests are the safety net throughout: no test
reaches into a runner's internals.
