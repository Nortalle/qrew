# Review: design update after slice 4's leaving step (architecture-and-adr, class-diagrams)

- Date: 2026-12-21
- Reviewer: subagent, skill `architecture-and-adr` with the reviewer
  checklist of `class-diagrams`. Small, focused review.
- Inputs: the uncommitted change `git diff -- docs` on branch
  `slice/platform-networked-session`, HEAD `0bc1cc2`:
  `class-design-session.puml` (and its SVG) and `message-protocol.md`. The
  leaving step's commits `9ff8f13..HEAD` (`8e6c603` to `0bc1cc2`) and the
  code they changed: `packages/core/src/session/session-logic.ts`
  (`leave()`), `leadership-runner.ts`, `action-pipeline.ts`,
  `handshake-runner.ts`, `mesh-runner.ts`, `ports/transport.ts`,
  `testing/fake-network.ts`, the shell's `session-screen.tsx`. Read for
  consistency: `sequence-leave.puml`, `sequence-failover.puml`,
  `class-design-session-uses.puml`, `features/platform/leaving.feature`, the
  protocol's `Leave` row, `LEAVE_GRACE`, Election and Catching up.
- Checks run in the devcontainer image: `npm run docs:diagrams:check` passes
  ("All 28 diagram(s) compile and their SVGs are up to date");
  `npx prettier --check docs/platform/04-design/message-protocol.md` passes.
  `class-design-session.svg` was rendered to PNG and the changed parts were
  looked at in crops: the `SessionLogic` note, `Forwarded` and its note,
  `MeshRunner`, `LeadershipRunner`, `ActionPipeline`. The new lines render
  wrapped like their neighbours.
- Verdict: approved with corrections (two major corrections, both local to
  the leave rule)

## What the change gets right

- `Forwarded.timer : TimerId [0..1]` and its note line match
  `handshake-runner.ts` (`awaitLink`: `LINK_OPEN_TIMEOUT` from the offer or
  the answer sent).
- `MeshRunner.closeLinks()` matches the code, and the transport contract
  makes it complete for open links: `close` reports `linkClosed` on both
  ends, which removes the link from the mesh runner and the entry of a
  linked forwarded handshake.
- The reason for `forget()` holds in the code: today, a device that leaves
  while it is a candidate or catching up keeps that role, so in the next
  session `LeadershipRunner.follows` is false and neither the leader's
  silence, `Away` nor `Leave` starts its election (`visible` returns early
  too); and a leader that leaves while it catches up keeps its `keptAside`
  `JoinRequest`s, which it would admit into the next session the first time
  it leads and catches up there (a newcomer's `Welcome` does not call
  `leaderChanged`, which would clear them).
- The `participant-left` row now matches `leaveOf`, `removeLeaving` and
  `caughtUp`: the leader removes a member at once unless it is catching up;
  a new leader, once caught up, removes every member of `leaving` still in
  the list, a leader that left included, before its kept proposals.

## Checklist

### architecture-and-adr

| Item                         | Result      | Note                                                                                                |
| ---------------------------- | ----------- | --------------------------------------------------------------------------------------------------- |
| B1 to B5, M1 to M5, m1 to m3 | n/a         | No ADR changed.                                                                                     |
| A1                           | pass        | No component diagram changed; the class diagram compiles and its SVG is up to date.                 |
| A2                           | pass        | `forget()` and `closeLinks()` add no dependency; the timer goes through the Clock port.             |
| A3                           | fail        | The leave rule leaves part of the session in the mesh runner and the handshake runner: F1, F2.      |
| A4, A5, A7, A9               | n/a         | Not touched.                                                                                        |
| A6                           | pass, minor | The `participant-left` row is right; the `Leave` row and Catching up were not aligned with it (m3). |
| A8                           | n/a         | Not touched.                                                                                        |

### class-diagrams

| Item | Result      | Note                                                                                                     |
| ---- | ----------- | -------------------------------------------------------------------------------------------------------- |
| B1   | pass        | Compiles, SVG up to date, real UML class diagram.                                                        |
| B2   | fail        | The note promises that "a session joined next starts afresh", which the design does not achieve: F1, F2. |
| B3   | pass        | Dependency direction unchanged.                                                                          |
| M1   | n/a         | Design model.                                                                                            |
| M2   | pass        | No new association.                                                                                      |
| M3   | pass        |                                                                                                          |
| M4   | pass        | `Forwarded.timer` matches the code.                                                                      |
| M5   | pass        | `' Traces:` already lists SC-29, SC-30; the uses diagram misses one dependency of the leaving code (m4). |
| M6   | n/a         | Design model.                                                                                            |
| M7   | pass        |                                                                                                          |
| M8   | pass        | No aggregate rule moved out of the domain.                                                               |
| m1   | pass, minor | `forget()` and `closeLinks()` are described only in the `SessionLogic` note (m1, m2).                    |
| m2   | pass        |                                                                                                          |

## Findings

| ID  | Checklist item | Severity | Location                                                                                                                                                                                                             | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Proposed correction                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | -------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | A3; class B2   | major    | `class-design-session.puml:69-72` (`SessionLogic` note), `MeshRunner` (`:319-344`) and its note (`:345`); `mesh-runner.ts` (`away`, `lastHeard`, `silences`, `mesh`, `seen`)                                         | The mesh runner keeps, past `closeLinks`, what it learnt of each member of the session left: `away`, `lastHeard` and the silence timers, the links the others told (`mesh`) and the dedup windows (`seen`). A new session has new identifiers, so this matters when the device joins the same session again, as a newcomer, which nothing prevents. Example: Chloe hides her page (`Away`) while Ben is a member; Ben leaves; Chloe shows her page again (`Back`), which Ben no longer receives; Ben joins the same session again. Ben's mesh runner still has Chloe in `away`: Ben never ranks her, finds her silent only once no route reaches her (`isHeard`), and once she leads (she may win a later election, which Ben then follows), each time Ben's page shows again `LeadershipRunner.visible` finds her unable to lead (`canLead`: `isAway`) and starts an election against a live leader: Ben leads a group of one and two groups meet. Members Ben heard long before leaving also count as silent until their next message, and `beat` starts no silence count for them. The note's "a session joined next starts afresh" does not hold.                               | Make the mesh runner forget too, when it closes its links, since `Leave` and the relays of the grace still need its state and messages that arrive during `LEAVE_GRACE` refill it: `closeLinks()` (or a `forget()` called in the same timer) drops the told links (`Mesh.EMPTY`), `lastHeard` and the silence timers, `away` and `seen`; `nextId` and `droppedMessages` may stay. Say it in the `SessionLogic` note and the `MeshRunner` note, and add a unit test: a device that leaves and joins the same session again does not hold a member away whose `Back` it missed.                                                   |
| F2  | A3; class B2   | major    | `class-design-session.puml:69-72` (`SessionLogic` note), `HandshakeRunner` (`:98`) and its note, `Forwarded` note (`:166`); `handshake-runner.ts` (`forwarded`), `mesh-runner.ts` (`closeLinks` closes only `links`) | "The mesh runner closes every link" closes only the open links that the mesh runner holds. The link of a forwarded handshake under way (`offerSent`, `linking`) is not in it until it opens, and nothing ends that handshake on leave. If the answer was accepted just before `leave()`, the link may open after `LEAVE_GRACE` (the spike measured 147 to 635 ms after the answer was read; `LINK_OPEN_TIMEOUT` allows 15 s): the mesh runner then adds it with its peer and nobody closes it. The other end closes it only if its own handshake is still under way when `participant-left` reaches it (`drop` closes no linked handshake), which fails when that entry comes late, for example when the device that leaves was the leader. The link then carries the next session's messages to a member of the session left, and the envelope has no session identifier: `LinkState`, relayed `Entry` and `EpochStarted` of one session reach the other. Entries that ended relayed also stay (`busyWith`), so after joining the same session again the device never tries a direct link with those members (until slice 5's rule that the device's own `Welcome` ends them all). | Add `HandshakeRunner.forget()`, called by `leave()` with the other two: it ends every forwarded handshake, cancelling its timer, closing its link unless the handshake is linked (that link is the mesh runner's, closed by `closeLinks`), and dropping its entry; it may also end a QR flow under way (`cancel`), although `leave` is reachable only from the session screen. Say it in the `SessionLogic` note, in the `HandshakeRunner` (or `Forwarded`) note, and change "closes every link" to "closes every open link". Add a unit test: a forwarded handshake under way when its device leaves opens no link afterwards. |

Minor, briefly:

- m1 (class m1). The `LeadershipRunner` and `ActionPipeline` notes do not
  say what `forget()` does. Say it, since the slips matter: back to
  `follower`, its timer cancelled (the class shows no `timer` attribute,
  though the code has one; an `ELECTION_WAIT` or `ENTRIES_WAIT` callback
  after `forget` would refill `skipped` or `givenUp`), `skipped`, `gone`,
  `leaving`, `named`, `acks`, `givenUp`, `source`, `heldEpoch`,
  `heldEntries` dropped and `knownEpoch` back to the first; the pipeline
  drops `keptAside`, `lastRefusals` and `afterGap`.
- m2 (class m1). The `MeshRunner` note does not describe `closeLinks`:
  "closeLinks: closes each open link (Transport.close); each comes back as
  linkClosed, which forgets it (SC-29)."
- m3 (A6). The `Leave` row (`message-protocol.md:178`) still says only that
  the leader numbers `participant-left` and that a new leader does so for a
  leader that left "as its first entry". Align it with the new
  `participant-left` row: every receiver keeps that the sender left (not
  ranked nor named, Election); the leader numbers `participant-left` at
  once, or once caught up; a new leader, once caught up, numbers it for each
  member that sent `Leave` and is still a member, before its kept
  proposals. Catching up (`:344-347`) could say the same: "once caught up,
  it removes the members that sent `Leave`, then handles them in that
  order".
- m4 (class M5). `leave()` adds the session logic's own use of the Clock
  (`setTimer(LEAVE_GRACE)`), which `class-design-session-uses.puml` does not
  show: add `SessionLogic ..> Clock : setTimer` (LEAVE_GRACE).
- m5 (class m1). Stale wording now that the leaving step is coded: "leaving
  and leaveOf come with the leaving step (SC-29)" (`:490`) and "Leave
  (leaveOf, leaving step)" (`:60`). The `LeadershipRunner` note could also
  say what `leaveOf` does on the leader: `Session.remove` at once, or for
  every member of `leaving` once caught up, each entry sent to everyone.
- m6 (conventions). No `CHANGELOG.md` item yet for this design change
  (`forget`, `participant-left`); add one with the commit.

## Notes

- The LEAVE_GRACE timer closes, and with F1 would forget, whatever is open
  then. A session created or joined within that second would lose its
  links; a QR handshake cannot complete in one second, so this is not
  reachable in practice and needs no change.
- During `LEAVE_GRACE` the device still relays messages to everyone
  (`relay`), but, its identifier gone, no longer passes on a message that
  names another participant (`forward` finds no route without `self`). This
  is consistent with leaving and was not part of the change.
- `sequence-leave` and `leaving.feature` stay consistent with the change;
  with F1 and F2, the sequence's note "After LEAVE_GRACE (1 s), close(link)
  for each link" could add "and forgets the session".
