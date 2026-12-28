# Review, second pass: platform Step 6, slice 5c design changes (disconnection and return)

Skills applied: `architecture-and-adr`, `class-diagrams`, `sequence-diagrams`,
`mockups`, with `project-conventions`. First pass:
`platform-06-architecture-and-adr-disconnection.md` (findings F1 to F14).

## What was reviewed

Three commits on `slice/platform-error-cases` that apply the first pass:

| Commit    | Subject                                                                |
| --------- | ---------------------------------------------------------------------- |
| `3f04e78` | docs(requirements): say SC-23's device is disconnected from the others |
| `d6f0579` | docs(design): settle the resync rules around a merge and a reload      |
| `e6140c8` | docs(design): let a disconnected device show its code and say less     |

Files: `features/platform/disconnection.feature`, the requirements index, the
traceability matrix, `message-protocol.md`, the design README,
`sequence-merge.puml`, `sequence-reconnection.puml`,
`class-design-session.puml`, `state-participant.puml` (and their SVGs), the
mockups README, `sc-23-disconnected.svg`, `sc-07-linking.svg`, `slices.md`,
`CHANGELOG.md`.

Rendered and looked at: `sc-23-disconnected`, `sc-07-linking`,
`sequence-merge`, `sequence-reconnection`, `state-participant`,
`class-design-session`.

Checks run in docker on the branch head (`e6140c8`):

| Check                                             | Result                             |
| ------------------------------------------------- | ---------------------------------- |
| `npm run typecheck`                               | pass                               |
| `npm run lint`                                    | pass                               |
| `npm run format:check`                            | pass                               |
| `vitest run --project unit --project integration` | pass, 38 files, 628 tests          |
| `vitest run --project adapter` (browsers image)   | pass                               |
| `npm run build`                                   | pass                               |
| `npm run docs:diagrams:check`                     | pass, 28 diagrams, SVGs up to date |
| `node scripts/check-traceability.mjs`             | pass, 107 rows, 71 written         |

The end-to-end tests were not run (not asked).

## Verdict

**Approved with corrections.** The blocking finding is resolved and so are
the thirteen others. The fixes open two new holes, both major and both
closed by one more sentence in the rules (R1, R2), and leave five minor
points.

## First pass findings

| ID  | Status   | How                                                                                                                                                                                                                                   |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | resolved | "Invite someone" stays on `sc-23`, a full session included; the explanation says to read a code or show one's own; a 5c integration row returns in a session of two.                                                                  |
| F2  | resolved | SC-23 reworded through the requirements; neutral texts; the device's own entry has no status, the others are disconnected from the replica. See R3 for one text that still names a side.                                              |
| F3  | resolved | The state holds at once after a reload, the list comes from the saved replica, 5d's plan and a 5d test say so, and `sequence-reconnection` draws it. See R5 for the `MeshRunner` note.                                                |
| F4  | resolved | The state ends when the device again follows a leader that it hears, at the merge's outcome when it started an epoch of its own; the arrow moved after the merge. See R1 for a case the rule does not end.                            |
| F5  | resolved | Step 4 of Linking groups again, the Ordering table, `sequence-merge` and a test row carry the rule. See R2 for its liveness.                                                                                                          |
| F6  | resolved | No `inert`: the view stays readable and focusable, an action tried meanwhile is not kept and "Paused until the connection is back" is announced. The focus rule now holds.                                                            |
| F7  | resolved | A device resumed after a reload starts an epoch of its own before it numbers anything or sends a summary; `branches.test.ts` gains the order-independence of two equal summaries. See R6 for a consequence.                           |
| F8  | resolved | Ordering table and a test row: `Entries` are applied, a kept entry that still does not follow is dropped, the latch cleared.                                                                                                          |
| F9  | resolved | Ordering table and a test row: a resync `Snapshot` whose last entry the log holds is dropped. The words "answering a resync" keep the merge's `Snapshot` out of the rule, as needed for a returner whose log the kept branch extends. |
| F10 | reopened | The clause was replaced by "SC-23's screen never showed them", which F2's decision makes false: see R4.                                                                                                                               |
| F11 | resolved | Reworded; a page is cut to fit `MAX_MESSAGE_SIZE`, with a test row for `entriesAfter`.                                                                                                                                                |
| F12 | resolved | The view gets the replica's app state and participants; 5f's plan names the group of one's entries.                                                                                                                                   |
| F13 | resolved | The status is drawn from `ViewState.disconnected`; other messages show below it.                                                                                                                                                      |
| F14 | resolved | "joignable", "injoignable", `session_full_why`, "Chloe est de retour". See R7 for two remarks.                                                                                                                                        |

## Remaining findings

| ID  | Checklist item                | Severity | Location                                                                                                   | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Proposed correction                                                                                                                                                                                                                                                                                                         |
| --- | ----------------------------- | -------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | class B2; architecture A3     | major    | `class-design-session.puml`, `ViewState` note ("It ends when…"); slices.md, Choices and the SC-23 unit row | The end rule does not cover a newcomer. F1 lets a disconnected device invite, and a newcomer may be admitted when the session is not full: the device, leader of its group of one, then leads a group of two and hears its newcomer. By the definition ("hears none of them") it is no longer disconnected; by the end rule it is, since it started an epoch of its own and no merge comes: the screen stays on `sc-23`, the status stays, and every action is refused with "Paused until the connection is back", for good. | Add the third end: the device leads a group in which it hears another member (a newcomer admitted). Say which status is told then (the newcomer's "joined" is enough; "Connected to the others again" would be false), and add the case to the SC-23 unit row.                                                              |
| R2  | architecture A6 (loss)        | major    | message-protocol.md, Linking groups again, step 4; Ordering table, last new row; `JOIN_RETRY`              | The merge rule has no way out of a lost message. From the decision to its merge `Snapshot`, a participant of the discarded branch sends no `ResyncRequest`; `JOIN_RETRY` stops once a `GroupSummary` came. If the `Snapshot` (or the `EpochStarted`) is lost, for example on a relay's link that closes, the participant waits for ever: entries kept aside, the QR handshake screens or `sc-23` never end. The leader no longer "owes" the `Snapshot` once sent, so it would answer, but nobody asks.                       | Give the wait a bound: a participant still without its merge `Snapshot` `JOIN_RETRY` after the decision sends `ResyncRequest` (again on each such wait), and adopts the `Snapshot` that answers as the merge's (`adoptAfterMerge`); the leader answers it once its first merge `Snapshot` has gone. Add a test with item 4. |
| R3  | mockups B2; class B2          | minor    | `ViewState` note; mockups README, `sc-23`; `SessionLogic.keep`                                             | Nothing says what a disconnected device does with the `participantDisconnected` events of the entries it numbers alone. The first version said they changed no message; that sentence went with F2. As the code stands, the device would announce "Ana is disconnected", then "Chloe is disconnected", below its own status: in French "Ana a perdu la connexion", which names the side that lost the network, what F2 decided no text would do.                                                                             | State that a disconnected device tells no `participantDisconnected` for the entries of its own group of one (the list is enough), and put it in the SC-23 unit row.                                                                                                                                                         |
| R4  | architecture A6 (consistency) | minor    | message-protocol.md, Linking groups again, step 5                                                          | "SC-23's screen never showed them (design, `ViewState.disconnected`)" is now false: the list of `sc-23` shows every other participant disconnected from the replica, which is those entries.                                                                                                                                                                                                                                                                                                                                 | "…they cost the person nothing: SC-23's list showed them, and the `Snapshot` replaces it."                                                                                                                                                                                                                                  |
| R5  | class M5                      | minor    | `class-design-session.puml`, `MeshRunner` note (`isHeard`), against the `ViewState` note and 5d's plan     | Two definitions of heard. `ViewState` and 5d's plan say that a resumed device hears no member until a message arrives; the `MeshRunner` note still says that a member is heard when "it became a member since", which is how the code treats every member after a load. The leadership runner uses the same `isHeard` to name members and to number `participant-disconnected`: under the old wording the resumed device's list shows the others connected for about 5 s, against the mockup.                                | Update the `MeshRunner` note: the members of a session resumed from the record are not heard until a message arrives from them; a member that joins later counts as heard from then. The resumed leader then numbers their disconnection at once.                                                                           |
| R6  | architecture A6               | minor    | message-protocol.md, Linking groups again, step 1 and the closing sentence                                 | A consequence of the reload's own epoch is not stated. In a session of two, the device that stayed keeps its epoch and the one that reloaded (or was cut off) has a higher one, so D-15's second criterion keeps the returner's branch. With an app whose minimum is 1, the actions that the staying device numbered meanwhile are discarded, with SC-28's message, after the other one's reload. "In a two-participant session nothing is discarded" holds only for a minimum of 2.                                         | Say so beside step 1 and correct the closing sentence ("for an app whose minimum is 2"). Whether the tie should favour the device that did not restart is the maintainer's call; D-15 as it is gives a deterministic answer.                                                                                                |
| R7  | mockups M6 (French)           | minor    | mockups README, French strings                                                                             | (a) "Chacun garde sa place" uses a masculine generic for the participants, which the README's own rule avoids. (b) The list now says "injoignable" while SC-22's message stays "Chloe a perdu la connexion": two words again, and one that names a side, where English says "is disconnected" in both places.                                                                                                                                                                                                                | (a) "Toutes les places sont gardées." (b) "Chloe est injoignable", if the maintainer wants one word; otherwise leave it, it is correct on a device that still hears the others.                                                                                                                                             |

## Checklist answers

- Architecture documents: A1 n/a, A2 pass, A3 pass with R1, A4 pass, A5
  pass, A6 fail (R2; minor R4, R6), A7 to A9 n/a. No ADR changed.
- Class diagram (`class-design-session`): B1 pass, B2 fail (R1; minor R3),
  B3 pass, M1 to M4 pass, M5 fail (R5), M6 n/a, M7 pass, M8 pass, m1 pass,
  m2 pass.
- Sequence diagrams (`sequence-reconnection`, `sequence-merge`): B1 pass.
  B2 pass: SC-23, SC-24, SC-25 and SC-28 walk through, the reload fragment
  now sends its state to the screens, and the end of the state follows the
  merge. B3, B4 pass. M1 to M5 pass. m1, m2 pass.
- State diagram (`state-participant`, one label changed): compiles, SVG up
  to date, the label agrees with SC-22 and the new SC-23.
- Mockups (`sc-23-disconnected`, `sc-07-linking`): B1 pass. B2 pass: SC-23's
  new outcome is visible and announced; a way back exists in a session of
  two. B3 pass (colours unchanged). B4 pass. M1 to M5 pass; the focus order
  now includes the app's controls. M6 pass with R7. m1, m2 pass; no text is
  cut in either rendering.

## Notes

**Nothing wrong added, checked.** The rule for a late resync `Snapshot` and
the merge rule do not collide: the first is limited to a resync's answer.
`sequence-merge` now sends the kept leader's entries to both groups, as the
`Entry` row of the protocol says. The new SC-23 step has no step definition
yet, and the traceability check passes with the new title. The first
review's report was committed with `d6f0579`, as the working loop asks.

**For item 4 and 5d, besides R1, R2 and R5.**

- Before the device leads its group of one (up to `ELECTION_WAIT` when it
  waits for a candidate ranked before it), the status says disconnected
  while the list, from the replica, still shows the others connected. A
  test that reads the list right after the status would be fragile; assert
  it after the device's own epoch.
- The status "Paused until the connection is back" will be told several
  times in a row. A live region does not always repeat an unchanged text:
  give each one a new message identifier, and check it in 5f's
  accessibility pass.
- A reload's own epoch is saved like any other. If that save is lost and
  the page reloads again, the device starts the same epoch number once
  more; this is harmless as long as nobody joined its group of one in
  between, which the design may state.
- In a session of two the returner can be the kept side. The device that
  showed the code then receives the merge `Snapshot` and the reader starts
  the epoch: the 5c integration row for a session of two should assert the
  end of the state on both devices, whichever branch is kept.
