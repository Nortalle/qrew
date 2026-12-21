# Review, round 2: design and plan of slice 4's failover step (architecture-and-adr, test-strategy)

- Date: 2026-12-21
- Reviewer: subagent, skills `architecture-and-adr` (with the reviewer
  checklists of `class-diagrams`, `sequence-diagrams` and `state-diagrams`)
  and `test-strategy`. Second and last round, focused.
- Inputs: the uncommitted change `git diff -- docs CHANGELOG.md` on branch
  `slice/platform-networked-session`, HEAD `387632f`: `CHANGELOG.md`,
  `state-leadership.puml`, the design `README.md` (DR-03, DR-07, K4, ports
  and design classes tables), `message-protocol.md`, `class-design-domain`,
  `class-design-ports`, `class-design-session`, `class-design-session-uses`,
  `sequence-failover`, the strategy `README.md` (Determinism), `slices.md`
  and `traceability.md`. First round: `platform-06-architecture-and-adr-failover.md`
  (F1 to F14) and `platform-06-test-strategy-failover.md` (F1 to F12). Read
  for consistency: `class-design-protocol`, the committed code
  (`packages/core/src/protocol/codec.ts` and `codec.test.ts` from `041b893`,
  `domain/*.test.ts`), the framing's K4, the scenario names of the matrix,
  and the producer's prototype patch (read only).
- Checks run in the devcontainer image: `npm run docs:diagrams:check`
  passes ("All 28 diagram(s) compile and their SVGs are up to date");
  `node scripts/check-traceability.mjs` passes (107 rows, 56 written, 46
  IDs cited); `npx prettier --check` passes on the six changed Markdown
  files. Every test title that the changed matrix cells cite as written was
  found in the test files. The SVGs of `state-leadership`,
  `sequence-failover`, `class-design-domain`, `class-design-ports`,
  `class-design-session` (with crops of `LeadershipRunner`, `MeshRunner` and
  the hosts' note) and `class-design-session-uses` were rendered to PNG and
  looked at.
- Verdict: approved with corrections (three major corrections, each local)

## First round: resolution, finding by finding

### architecture-and-adr

| ID  | Status   | How                                                                                                                                                                                                                                                                    |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | partly   | The kept `EpochStarted`'s sender no longer makes two groups meet (`Heartbeat` row, Following a new epoch, Two groups meet, `LeadershipRunner` note, slice 5 test). The exemption names only the sender's own `Heartbeat`, not its followers': new finding F1.          |
| F2  | resolved | An election under way ends on the leader's `Back` or `Heartbeat`; `visible` ranks only if the leader is still silent, away or gone; `backOf` and the routing of `Back` are added. The new rule opens a narrow race: new finding F2.                                    |
| F3  | resolved | Choice (a): resend on a route change, give up after `ENTRIES_WAIT`, next longest log; a source without the entry answers with `Snapshot`; a resync `Snapshot` tells of discarded actions, and DR-03 records it.                                                        |
| F4  | resolved | Differently from the proposal, and soundly: `EntriesRequest` carries the new leader's last entry, and a source whose log does not hold it answers with a `Snapshot` that the new leader adopts. The wire change is not carried to the committed codec: new finding F3. |
| F5  | resolved | The `elect` choice has three exclusive, complete guards, the `visible` transition and the qualified note. One guard is too wide (minor m2).                                                                                                                            |
| F6  | resolved | A device whose page is hidden ranks nobody and follows at once an `EpochStarted` that names it; `isHeard` comes from `lastHeard` and the Clock. A kept `EpochStarted` is not followed while hidden (minor m1).                                                         |
| F7  | resolved | Highest epoch, then higher seniority, in the protocol, the note and the plan.                                                                                                                                                                                          |
| F8  | resolved | One resend rule, the same in the `ResyncRequest` row and the `ActionPipeline` note.                                                                                                                                                                                    |
| F9  | resolved | Former leader and `ResyncRequest` now agree.                                                                                                                                                                                                                           |
| F10 | resolved | `newerEntry` and `heldEntries` keep the newer leader's entries with the kept `EpochStarted`; the protocol row says the same.                                                                                                                                           |
| F11 | resolved | `skipped`, `leaving`, `knownEpoch`, `source`, `heldEpoch`, `heldEntries`, `leaveOf` (leaving step), routing of every message in the `SessionLogic` note.                                                                                                               |
| F12 | resolved | Guards exclude each other but for a leader that left and is still heard during `LEAVE_GRACE` (minor m3); the timing note says "at once after Away or Leave".                                                                                                           |
| F13 | resolved | K4's budget, 4 + 2 + 2 + 1 = 9 s, in the constants, the K4 response and the sequence note (choice (a)); the "at worst" assumption is not stated (minor m4).                                                                                                            |
| F14 | partly   | The Markdown and the CHANGELOG are wrapped; one new `MeshRunner` note line is unwrapped (minor m9).                                                                                                                                                                    |

### test-strategy

| ID  | Status   | How                                                                                                                                                                               |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | resolved | Slice 4 lists the committed domain tests (`session`, `epoch`, `log-point`, `leadership`, `fake-network`); SC-19 to SC-21 cite their real titles; DR-03's "with failover" is gone. |
| F2  | resolved | The leaving step's test is named, with how it adds SC-19 to `WRITTEN`.                                                                                                            |
| F3  | resolved | `FakeNetwork.drop` is in `class-design-ports`, the ports table and Determinism, with the tests that use it.                                                                       |
| F4  | resolved | `mesh-runner.test.ts`: "DR-07: a member away ... is silent only once no route reaches it", in the DR-07 row.                                                                      |
| F5  | resolved | The four unit tests are planned in `session/leadership.test.ts`.                                                                                                                  |
| F6  | resolved | "K4: a skipped candidate and an unanswered `EntriesRequest`".                                                                                                                     |
| F7  | resolved | A catch-up of more than 16 entries (slice 4) and "`Entries` that leave the follower behind" (slice 5).                                                                            |
| F8  | resolved | The reason is reworded and holds for the planned slice 4 tests.                                                                                                                   |
| F9  | resolved | The slice 5 bullet now starts with what slice 5 builds.                                                                                                                           |
| F10 | resolved | Planned in slice 5's `forwarded-handshake.test.ts`; the DR-02 matrix row misses it (minor m7).                                                                                    |
| F11 | resolved | DR-07's Rule cell follows the changed DR-07.                                                                                                                                      |
| F12 | resolved | Slice 5's resync integration test checks DR-03 outcomes.                                                                                                                          |

## Deliberate choices checked

- (a) Giving up a source after `ENTRIES_WAIT` on an unchanged route keeps K4
  at 9 s for one failure besides the leader's, and its cost (entries held
  only by a live but slow source are lost, then cut by a resync `Snapshot`
  that tells their owner) is stated in Catching up, DR-03 and the sequence.
  It breaks nothing; two edges are listed in m4.
- (b) The two partial link loss cases are recorded as a slice 5 choice with
  options and the test that checks them. The record names the wrong
  scenario (m6); SC-28's planned `drop` test depends on that choice, which
  the bullet says.

## Findings

| ID  | Checklist item                         | Severity | Location                                                                                                                                                                                                                                                               | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Proposed correction                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | -------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | A6; first round F1                     | major    | `message-protocol.md:165` (`Heartbeat`), `:266-267` (Following a new epoch), `:278-279` (Two groups meet); `class-design-session.puml:441-445` (LeadershipRunner note); `sequence-failover.puml:75`; `slices.md:630` (SC-28 test); `CHANGELOG.md`                      | The first round's F1 is fixed for the new leader's own `Heartbeat` only. Following a new epoch, the `LeadershipRunner` note, the CHANGELOG, the sequence note and slice 5's test all say "a `Heartbeat` from its sender"; the `Heartbeat` row and Two groups meet are ambiguous. With four devices, Dan, who found Ana silent first, follows Ben at once and sends a `Heartbeat` with `leader: Ben` every second. While Chloe keeps Ben's `EpochStarted` aside (she still hears Ana, by a skew of up to about one heartbeat interval), Dan's `Heartbeat` is "from a participant that follows another live leader": two groups meet at once, Chloe tells Ana, which is going silent, and "nobody follows the other group's epoch before the merge decides". This is the ordinary failover of a group of four or more, and the case the hold exists for.                                                                                                                                                                                                 | State in the five places that a `Heartbeat` whose `leader` is the sender of the `EpochStarted` kept aside, in that epoch, is not two groups meeting, whoever sends it. Extend slice 5's SC-28 test (or add a slice 4 unit test, since slice 4 builds the hold) with a fourth device that follows the new leader before the holder does.                                                                                                                                                                           |
| F2  | A6; DR-07; "a device that stays stuck" | major    | `message-protocol.md:248-253` (Election), `:257-274` (Following a new epoch), `:165` (`Heartbeat`), `:167` (`Back`); README DR-07; LeadershipRunner note (`backOf`, `heartbeat`)                                                                                       | No rule covers a participant whose leader now follows another leader, and the new "an election ends on `Back`" rule makes it reachable. Ana, the leader, hides: `Away`. Ben, first in rank, starts epoch 2 at once and names Ana (away, heard) and Chloe. Ana, hidden, follows Ben at once (DR-07) and then shows her page again: `Back`. If Ana's `Back` reaches Chloe before Ben's `EpochStarted` (Ben's route to Chloe slower, for example through a relay), Chloe's election ends, and Ben's `EpochStarted` is kept aside because Ana is heard and not away. Chloe's own election never starts again, since Ana stays heard and visible. Ana's `Heartbeat` (`leader: Ben`), or the hold's end `SILENCE_TIMEOUT` later, makes two groups meet, and Chloe tells her leader Ana, which is a follower and sends no `GroupSummary`; Chloe's `ResyncRequest`s go to Ana too. Chloe stays stuck, in slice 4 and in slice 5. The same happens when a hidden leader's `Away` is lost on a closing link. The window is narrow, but the outcome is permanent. | Add one rule: a `Heartbeat` from the leader it follows whose `leader` is another participant (in a newer epoch) means that its leader no longer leads, as if it were gone: its election starts, and it follows the `EpochStarted` kept aside from that new leader if it names it (which F1's rule makes safe). Give `Back` the same check once the next `Heartbeat` arrives, say it in DR-07, the `Heartbeat` row, the LeadershipRunner note (`heartbeat`), and plan a unit test in `session/leadership.test.ts`. |
| F3  | A6; class M5; test-strategy M2, M3     | major    | `message-protocol.md:170` (`EntriesRequest`), `:39` (`ENTRIES_WAIT`); `class-design-protocol.puml:142-153` (Constants); committed `packages/core/src/protocol/codec.ts:70`, `:318-321`, `codec.test.ts:131`, `:561`; `slices.md` slice 4; matrix "Protocol: Constants" | The change rewrites `EntriesRequest` from `{from, to}` (at most 15 after `from`) to `{lastSequence, lastEntryEpoch}` and adds `ENTRIES_WAIT`. The committed codec (`041b893`) still encodes and validates `{from, to}`, and its written tests ("an EntriesRequest for more than 16 entries", the round trip) check it, under the row "Protocol: Constants", marked written. No slice line plans the codec change or those tests' new form, and `class-design-protocol`'s Constants class, which lists every constant, lacks `ENTRIES_WAIT`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Add a slice 4 failover-step line: `packages/core/src/protocol/codec.test.ts`, `EntriesRequest` carries the new leader's last entry (`lastSequence`, `lastEntryEpoch`) and is refused with a negative or missing one (rows "Protocol: Constants", SC-19), replacing the range test. Add `ENTRIES_WAIT = 1 s` to `class-design-protocol`'s Constants and render it. Mention the codec change in the CHANGELOG item.                                                                                                 |

Minor, briefly:

- m1 (A6, class M5). Hidden device and a kept `EpochStarted`: the
  LeadershipRunner note (`class-design-session.puml:413`, `:431`) makes a
  hidden device rank nobody and wait without following `heldEpoch`, and
  `visible` "ranks", whereas the protocol has a hidden device follow at once
  an `EpochStarted` that names it, and an election follow the kept one
  instead of ranking. Read literally, `visible` makes the device rank, wait
  `ELECTION_WAIT` for a first in rank that already sent its `EpochStarted`,
  skip it and start a needless epoch. Say: hidden, it follows `heldEpoch` at
  once if its sender is heard; `visible` starts the election as `silenceOf`
  does, `heldEpoch` first. The hosts' note says `hidden` means "does not rank
  itself"; the protocol says "ranks nobody".
- m2 (state M2). `state-leadership.puml:18-19`: "no new leader's epoch
  named it" should read "no new leader that it still hears named it", since
  a kept `EpochStarted` whose sender is no longer heard is not followed and
  the participant ranks (and may lead).
- m3 (sequence M2). `sequence-failover.puml:72`: add "and Ana has not left"
  to the second guard (a leaving Ana is heard during `LEAVE_GRACE`).
- m4 (A8). K4's "9 s at worst" assumes one candidate skipped and one source
  given up; a second of either needs a second failure or a partial link loss
  (slice 5's choice). Say so in the K4 response. Also say what happens when
  the route to the source disappears (no route: given up at once, or after
  `ENTRIES_WAIT`), and that a resend on a route change restarts
  `ENTRIES_WAIT`, which link closings bound.
- m5 (A6). Catching up does not say what a new leader does with an
  `EpochAck` that arrives after step 1, which the hold now makes expected:
  it does not change the source, and the acker's longer log, if any, is
  repaired by resync (slice 5).
- m6 (test-strategy m4). `slices.md:717`: "before SC-26's code (network
  split)" should name SC-27 (SC-26 is the full session). Add to that choice
  an `EpochStarted` of the same epoch number that does not name the
  receiver (a candidate skipped at the `ELECTION_WAIT` boundary): Two groups
  meet and "the other leader follows it too" then disagree.
- m7 (test-strategy M3). The DR-02 matrix row (`traceability.md:117`) lacks
  slice 5's new test "DR-02: a `Snapshot` that answers a `ResyncRequest`
  leaves a relayed or refused handshake as it is".
- m8 (test-strategy M4). DR-07's Rule cell includes "an election ends when
  the leader is heard again and not away", whose planned test is titled
  SC-19: cite DR-07 in that title too, or point to the SC-19 row.
- m9 (class m2). `class-design-session.puml:367` is unwrapped and renders
  wider than the rest of the `MeshRunner` note.
- m10 (class M5). The `SessionLogic` note (`:66`) sends a `Snapshot` from
  the leader it follows to the pipeline's `resync` (`adoptAfterResync`); a
  merge's `Snapshot` comes from that leader too and needs `adoptAfterMerge`
  (slice 5). Say that, during a merge, it goes to the leadership runner.
- m11 (A6). A log longer than its leader's on the same branch (the holder
  of entries lost with a source given up) is found only when the leader
  numbers its next entry. After a failover of an away leader, which numbers
  no `participant-disconnected`, a turn-based app can wait on both sides.
  Consider adding "a leader's `Heartbeat` whose last entry is before its
  own" to the `ResyncRequest` triggers.

## Checklist results

### architecture-and-adr

| Item  | Result | Note                                                                           |
| ----- | ------ | ------------------------------------------------------------------------------ |
| B1-m3 | n/a    | No ADR changed.                                                                |
| A1    | pass   | Component diagram unchanged; 28 diagrams compile and are up to date.           |
| A2    | pass   | `LeadershipHost.hidden` keeps the Visibility port behind the session logic.    |
| A3    | pass   | Every message has its sender and receivers, the source's `Snapshot` included.  |
| A4    | pass   | `LeadershipHost` is allocated to the session logic; nothing outside the scope. |
| A5    | pass   | DR-07 and DR-03 updated and settled.                                           |
| A6    | fail   | F1, F2, F3; m1, m5, m10, m11.                                                  |
| A7    | n/a    | Connection data unchanged.                                                     |
| A8    | pass   | K4's budget stated (9 s); m4 asks to state its assumption.                     |
| A9    | n/a    | Component diagram unchanged.                                                   |

### class-diagrams (`class-design-domain`, `class-design-ports`, `class-design-session`, `class-design-session-uses`)

| Item | Result | Note                                                                             |
| ---- | ------ | -------------------------------------------------------------------------------- |
| B1   | pass   | All compile and are up to date.                                                  |
| B2   | pass   | F2 is a protocol gap, not a contradiction with a scenario.                       |
| B3   | pass   | Dependencies point to the domain, the ports and the protocol only.               |
| M1   | pass   |                                                                                  |
| M2   | pass   | `LeadershipRunner --> "1" LeadershipHost : host`.                                |
| M3   | pass   |                                                                                  |
| M4   | pass   | `Session.holds`, `Replica.adoptAfterResync`, `FakeNetwork.drop`.                 |
| M5   | fail   | F3 (`class-design-protocol` Constants); m1, m10.                                 |
| M6   | n/a    | Design model.                                                                    |
| M7   | pass   |                                                                                  |
| M8   | pass   | `holds`, `entriesAfter` and `adoptAfterResync` keep the log rules in the domain. |
| m1   | pass   |                                                                                  |
| m2   | fail   | m9.                                                                              |

### sequence-diagrams (`sequence-failover`)

| Item | Result | Note                                                                              |
| ---- | ------ | --------------------------------------------------------------------------------- |
| B1   | pass   |                                                                                   |
| B2   | pass   | SC-19 (three examples), SC-20 and SC-21 walk through.                             |
| B3   | pass   | `EntriesRequest`, `Entries`, `Snapshot`, `EpochAck` match the protocol's senders. |
| B4   | pass   |                                                                                   |
| M1   | pass   |                                                                                   |
| M2   | pass   | m3 is a formal overlap only.                                                      |
| M3   | pass   | 9 s note matches the constants and K4.                                            |
| M4   | pass   | Traces SC-19 to SC-21; the README row lists `Snapshot` now.                       |
| M5   | pass   | The hold note must follow F1's wording.                                           |
| m1   | pass   |                                                                                   |
| m2   | pass   | About 30 messages; readable.                                                      |

### state-diagrams (`state-leadership`)

| Item | Result | Note                                                                   |
| ---- | ------ | ---------------------------------------------------------------------- |
| B1   | pass   |                                                                        |
| B2   | pass   | SC-19, SC-20 (through the merge), SC-21, SC-27 and SC-28 walk through. |
| B3   | pass   | Participant role, domain `Leadership`.                                 |
| M1   | pass   | The hidden participant's wait now has an exit (`visible`).             |
| M2   | pass   | Guards exclusive and complete; m2 narrows one.                         |
| M3   | pass   |                                                                        |
| M4   | pass   | Traces unchanged.                                                      |
| m1   | pass   |                                                                        |
| m2   | pass   |                                                                        |

### test-strategy

| Item | Result | Note                                                                                                                    |
| ---- | ------ | ----------------------------------------------------------------------------------------------------------------------- |
| B1   | pass   | 107 rows in ID order; the script passes.                                                                                |
| B2   | pass   | K4 stays end to end with a fake transport, integration and manual (M-03), with the combined worst case planned.         |
| B3   | pass   | `drop` is a FakeNetwork capability; no real time or network.                                                            |
| B4   | n/a    | No new tool.                                                                                                            |
| M1   | pass   | Levels unchanged.                                                                                                       |
| M2   | fail   | F3 (the codec tests' change is not planned).                                                                            |
| M3   | fail   | m7.                                                                                                                     |
| M4   | pass   | DR-07's away rule has its test; m8 is a citation detail.                                                                |
| M5   | pass   | `FakeNetwork.drop` is checked in `fake-network.test.ts`.                                                                |
| M6   | pass   | `drop` and the tests that use it are named in Determinism and in the plan.                                              |
| M7   | n/a    | No new screen state.                                                                                                    |
| M8   | pass   | M-03 unchanged.                                                                                                         |
| M9   | pass   | Statuses: SC-19, SC-20, K4, DR-07 planned until the failover and leaving steps; DR-03, SC-22, SC-28 planned to slice 5. |
| M10  | pass   | Planned titles start with their IDs.                                                                                    |
| m1   | pass   |                                                                                                                         |
| m2   | pass   |                                                                                                                         |
| m3   | n/a    |                                                                                                                         |
| m4   | fail   | m6.                                                                                                                     |

## Notes

- Every planned test is in exactly one slice: the slice 4 and slice 5 lines
  of `session/leadership.test.ts`, `tests/integration/leadership.test.ts`,
  `domain/replica.test.ts` and `domain/leadership.test.ts` plan different
  tests, and slice 5's `domain/leadership.test.ts` line says that the
  members'-order test was written in slice 4.
- `drop`'s rule (a message dropped on a direct link reaches that receiver by
  no other route) agrees with Relays: a message to everyone is relayed only
  to participants without a direct link with its sender, and a message with
  a `to` follows its route. The slice 4 hold test works with `drop` then
  `silence` of the old leader before `SILENCE_TIMEOUT` passes after the
  `EpochStarted`; slice 5's SC-28 `drop` test depends on choice (b), as
  recorded.
- Order of correction: F1 then F2 (F2's fix relies on F1's wording), then
  F3, which is mechanical.
