# Review: platform Step 6, slice 5c design changes (disconnection and return)

Skills applied: `architecture-and-adr` (message protocol and design README),
`class-diagrams`, `sequence-diagrams`, `mockups`, with `project-conventions`.

## What was reviewed

Five design commits on `slice/platform-error-cases`:

| Commit    | Subject                                                           |
| --------- | ----------------------------------------------------------------- |
| `6abea47` | docs(design): show SC-23's screen from what the device hears      |
| `a030ebb` | docs(design): check each entry against the entry before it        |
| `4812ba7` | docs(design): word three behaviours of step 5c's code             |
| `aec3856` | docs(design): tell lost actions after a resync in their own words |
| `b1d5194` | docs(mockups): give the French of a disconnection and a return    |

Files: `docs/platform/04-design/message-protocol.md`, `04-design/README.md`,
`diagrams/class-design-domain.puml`, `class-design-protocol.puml`,
`class-design-session.puml`, `sequence-reconnection.puml` (and their SVGs),
`docs/platform/03-mockups/README.md`, `sc-23-disconnected.svg`,
`docs/platform/05-testing/slices.md`, `CHANGELOG.md`.

Read against: `features/platform/disconnection.feature` (SC-21 to SC-26),
`sequence-merge.puml`, the code already on the branch
(`packages/core/src/session/action-pipeline.ts`, `session-logic.ts`,
`mesh-runner.ts`, `leadership-runner.ts`, `view-state.ts`,
`packages/core/src/domain/replica.ts`, `session.ts`, `branches.ts`) and the
shell's catalogs (`apps/shell/messages/en.json`, `fr.json`).

Rendered and looked at: `sc-23-disconnected`, `sequence-reconnection`,
`class-design-domain`, `class-design-protocol`, `class-design-session`.

Checks run in docker on the branch head (`b1d5194`):

| Check                                             | Result                                    |
| ------------------------------------------------- | ----------------------------------------- |
| `npm run typecheck`                               | pass                                      |
| `npm run lint`                                    | pass                                      |
| `npm run format:check`                            | pass                                      |
| `vitest run --project unit --project integration` | pass, 38 files, 628 tests                 |
| `vitest run --project adapter` (browsers image)   | pass                                      |
| `npm run build`                                   | pass (catalogs, locales, precache checks) |
| `npm run docs:diagrams:check`                     | pass, 28 diagrams, SVGs up to date        |
| `node scripts/check-traceability.mjs`             | pass, 107 rows, 71 written                |

The end-to-end tests were not run (not asked).

## Verdict

**Changes requested.** One blocking finding (F1: in a session of two, the
design puts both devices on `sc-23-disconnected`, where neither can show a
code, so nobody can come back) and six major ones. The log matching rule
itself (`previous`) is correct and is the right fix; what is missing around
it is its meeting with the merge (F5). The wording of the three coded
behaviours (`4812ba7`) matches the code.

## Findings

| ID  | Checklist item                                     | Severity | Location                                                                                                               | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Proposed correction                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --- | -------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | mockups B2; architecture A3                        | blocking | `sc-23-disconnected.svg` annotation 1; mockups README, `sc-23` bullets "When" and "The app's view"; slices.md, Choices | In a session of two (and whenever only one other member is left), both devices hear nobody, so both show `sc-23-disconnected`. The README says "either can show its code to the other", but the same screen says "Invite someone is disabled while disconnected", "inviting someone is disabled, and the way back is Read a code", and its explanation only says to ask a participant to show a code. Neither device can show an offer: SC-24 and SC-25 cannot be reached in a session of two, which is every session of the first app (tic-tac-toe, two players), a page reload included. The same holds for a participant whose peers are gone for good: it can neither invite a newcomer nor continue, only leave. Before this change the last device of a group fell to the waiting state, which could invite.                         | Let a disconnected device show a code: keep "Invite someone" (or "Show a code") enabled on `sc-23`, at least in the menu, and say so in the explanation text (English and French) and annotation 1. The protocol already carries it: the reader sends `JoinRequest` with `rejoin` and `group`, the device showing the code is the leader of its group of one. Add a 5c test of a return in a session of two (both disconnected, one shows, the other reads), and of a newcomer invited by the last device left.                                                           |
| F2  | mockups B2; sequence B2 (SC-22)                    | major    | mockups README `sc-23` "When"; `ViewState.disconnected` note; slices.md, Choices                                       | In a session of two, the device that did not lose anything says "You are disconnected", lists itself as disconnected and the other as connected ("as last heard"), and never says that the other is disconnected: SC-22's outcome does not exist there, and the screen states as fact something the device cannot know. A peer that closes its page without Leave is the common end of a two-player session. The design accepts it in one sentence ("neither can tell which one lost the network"), but the texts ("You are disconnected", "The others keep your place") assert more than that. No scenario covers the case.                                                                                                                                                                                                               | Put the decision to the maintainer explicitly. Options: texts that do not say who lost the link when every other member is silent ("Connection lost with the others", the others listed without a status or as not heard); or keep the texts and record the limit in the requirements (a note or a scenario row for a session of two, through `gherkin-scenarios`) so that SC-22's meaning there is decided, not implied.                                                                                                                                                 |
| F3  | class B2; sequence B2 (SC-25); architecture A6     | major    | `class-design-session.puml`, `ViewState` note; mockups README ("After a page reload the device shows it too"); 5d plan | The reload case is not buildable as written. (a) `MeshRunner.isHeard` is true for a member never heard since the page loaded ("or it became a member since"), and silence is counted from the first heartbeat tick, so after a reload the device is "not disconnected" for about 5 s: it shows the running session with an active app view and no "Read a code" button, with no link at all. (b) The only trigger given is the host's `silent`; nothing sets `disconnected` at `resumeAfterReload`. (c) "The participants as they were then" is kept in memory: after a reload it is gone, and a device that was cut off for more than 4 s before the reload has a saved replica whose entries mark every other member disconnected, so the list after the reload differs from the list before it. 5d's plan mentions none of this.        | Define `disconnected` so that it holds at once after a reload: for example "the session has another member and no route reaches any of them, or none is heard". Give the list a rule that survives a reload: save the statuses as last heard in the record, or derive the list from the replica without the entries of its own group of one. Add both to 5d's plan and tests, and draw the state sent to the screens in `sequence-reconnection`'s reload fragment.                                                                                                        |
| F4  | sequence B2, M3; class B2                          | major    | `ViewState` note ("A message received from another member ends it"); `sequence-reconnection.puml`; mockups README      | The disconnection ends at the first message heard, before the merge. Between that message and the merge's `Snapshot` (tens of milliseconds, but `JOIN_RETRY` 5 s after a `busy`, or longer after a lost `JoinRequest`): the list follows the replica again, which still holds the group of one's entries, so every other member flips to disconnected, then back; the app's view is no longer inert while the device still leads its group of one, so with an app whose minimum is 1 an action is numbered alone and the merge then discards it with SC-28's message, the very case the design gives for making the view inert; and "You are back" is said before the device is back. In the sequence, "You are back (Chloe heard)" is also drawn before Ben's `JoinRequest`, although Chloe's device learns who Ben is from that request. | End the state, and say "You are back", when the device again follows a leader that it hears: at once when it never started an epoch of its own, otherwise at the merge's outcome (its `Snapshot`, or its own `EpochStarted` when its branch is kept). Keep the list and the inert view until then. Move the arrow in `sequence-reconnection` after the merge `ref`.                                                                                                                                                                                                       |
| F5  | architecture A6 (ordering, epochs)                 | major    | message-protocol.md, Ordering table, `ResyncRequest`, `Snapshot`, Linking groups again step 4; `sequence-merge.puml`   | The new rule meets the merge badly, and item 4 (a return as the merge of a group of one) will hit it. Step 4: the kept leader sends `EpochStarted` to both groups, numbers `participant-rejoined` (`Entry` goes to everyone it reaches), then sends each `Snapshot`. A participant of the discarded branch that follows the new epoch receives those entries before its `Snapshot`: a gap, an entry already applied with another entry epoch, or now a `previous` that differs. By the Ordering table it sends `ResyncRequest`, and the leader answers with a second `Snapshot`. Nothing tells the two apart on the wire, yet they differ: `actionsLost` or `actionsDiscarded`, proposals kept and sent again or dropped, forwarded handshakes started again or not. "Resync never replaces a merge" is stated as a principle only.        | State the rule: a participant of the discarded branch, from the decision to its merge `Snapshot`, keeps the kept leader's entries aside and sends no `ResyncRequest`; the first `Snapshot` from the kept leader in the merge's epoch is the merge's (`adoptAfterMerge`), and the leader does not answer a `ResyncRequest` from a participant it still owes a merge `Snapshot`. Add it to the Ordering table and to `sequence-merge` (today it draws the entries to Dan only), with a test in item 4.                                                                      |
| F6  | mockups B2, B4, M2 (WCAG 2.2: 1.3.1, 2.4.3, 4.1.2) | major    | `sc-23-disconnected.svg` annotation 7 and Focus order; design README, Screens row; slices.md, Choices                  | Making the app's view inert has two accessibility costs, one of them not stated. (a) Not stated: the focus is most likely inside the app's view when the disconnection comes (the person was playing). An element that becomes inert loses the focus, which falls to the document: "On arrival the focus stays where it was" cannot hold, and a keyboard or screen reader user starts again from the top. (b) Stated as accepted: the last app state stays visible but is removed from the accessibility tree, so sighted users can read the board and screen reader users cannot. Visible content hidden from assistive technology is hard to defend under 1.3.1 and K10, and axe-core will not flag it. The inert view also looks operable: nothing but the line below it says why taps do nothing.                                      | Preferred: do not use `inert`. Leave the view readable and focusable, and have the shell's `propose` answer while disconnected with the status "Paused until you come back" (announced) instead of keeping the action. This is not the rejected "drop without a word", and it fits the app contract, where a view is never told of a refusal (SC-18). If `inert` is kept: say where the focus goes when it was in the view (the "Read a code" button), record the screen reader limit against K10 and ADR-0028 with the maintainer's agreement, and show the view dimmed. |
| F7  | architecture A6; class M7                          | major    | message-protocol.md, Linking groups again, steps 1 and 2; `Branches.chooseKeptBranch`                                  | Gap for item 4 and 5d: a returner that leads no epoch of its own. A device that reloads and comes back before its silence timer fires (about 5 s after the load, F3), or a leader that reloads while the others still follow it, sends a group summary with the same epoch and leader as the group it returns to. With equal sizes (a session of two) the two summaries tie on all three criteria of D-15, and `chooseKeptBranch(a, b)` then returns its first argument, which may differ on each device. A reloaded leader also goes on numbering in its old entry epoch: if its last save (`Storage.save` is asynchronous and not awaited) was lost, it numbers a second entry under a sequence number and entry epoch that the others already hold, which is the one premise the log matching rule depends on.                          | State that a device resuming after a reload starts a new epoch of its own before it numbers anything or sends a summary (it is then a plain group of one, and each leader numbers a sequence number once per entry epoch), or that a returner whose summary names the other group's leader and epoch is the discarded side by rule. Add the tie to `branches.test.ts`.                                                                                                                                                                                                    |
| F8  | architecture A6                                    | minor    | message-protocol.md, Ordering table, second row; `ActionPipeline.entry`, `entries`                                     | "Sends `ResyncRequest`, which a `Snapshot` answers" holds only while the follower's log is the diverged one. If the entry is the foreign one (the leader's log holds the follower's last entry), the leader answers with `Entries`. With the code as it stands, a `diverged` result latches `diverged = true`, only a `Snapshot` clears it, and `entries()` then keeps every entry aside and asks again at once: an endless `ResyncRequest` and `Entries` exchange. I found no reachable case under the current rules, so this is a robustness point for the producer, not a flaw of the rule.                                                                                                                                                                                                                                             | Say what the follower does when `Entries` answers: it applies them, and drops a kept entry that still does not follow. In the code, clear the latch on `Entries` and add the test.                                                                                                                                                                                                                                                                                                                                                                                        |
| F9  | architecture A6                                    | minor    | message-protocol.md, `Snapshot` row and Ordering table                                                                 | No rule for a `Snapshot` that the follower no longer needs: one whose last entry its log already holds, or one that arrives late by another route. The code adopts any `Snapshot` from its leader. A second request can be under way (a `Heartbeat` that arrives before the first answer sends another), and a late `Snapshot` would cut the log back and, since `actionsLost` now exists and stays until dismissed, tell of lost actions that the next `Entries` bring back.                                                                                                                                                                                                                                                                                                                                                              | Add a row: a `Snapshot` from its leader whose last entry its log holds is dropped. One line in `resync()` and a test.                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| F10 | architecture A6 (consistency)                      | minor    | message-protocol.md, Linking groups again, step 5                                                                      | Left from before `6abea47`: "the disconnections they showed (SC-23) stay as shown until the `Snapshot`". SC-23's screen no longer shows those entries.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Remove the clause, or say that SC-23's screen does not show them (`ViewState.disconnected`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| F11 | architecture A6                                    | minor    | message-protocol.md, Choices, the `previous` item; commit message of `a030ebb`                                         | "No `Heartbeat` shows the gap, since its last sequence number is the leader's" is true only once the next entry is applied. Before that, the leader's `Heartbeat` gives the same number with another entry epoch, which the `Heartbeat` rule does treat as diverged; the failure is one of timing, as the "not taken" option says correctly. Also "within `MAX_MESSAGE_SIZE` for a page": 16 actions of `MAX_ACTION_SIZE` already reach 64 KiB, and `entriesAfter` bounds a page by count only (not new here).                                                                                                                                                                                                                                                                                                                             | Reword: "the next entry usually comes before the next `Heartbeat`, and once it is applied no `Heartbeat` shows the divergence". Say that a page is cut to fit `MAX_MESSAGE_SIZE`, and check that the code does.                                                                                                                                                                                                                                                                                                                                                           |
| F12 | class B2; mockups B2                               | minor    | `ViewState` note; mockups README, "The app's view keeps the last app state"                                            | "Its last state kept" will not hold once SC-35 is built (5f): the group of one's `participant-disconnected` entries call the app's `participantsChanged`, which may change the app state, and the design does not say which participants the app's view receives while disconnected. The view could show every other player gone beside a platform list that shows them as last heard.                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Say which app state and which participants the view receives while disconnected (those as last heard, or the replica's), and add it to 5f's plan.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| F13 | mockups B4; class m1                               | minor    | `ViewState` note, `MessageCode` note; mockups README, status messages rule                                             | "You are disconnected" is a status message told once, and "a new message replaces the last one". A message that comes while disconnected (a QR handshake that brought nobody, a link closed) replaces it, and after a reload no message exists at all; the mockup shows the status as long as the state lasts.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Draw the status of `sc-23` from `ViewState.disconnected`, announced when it becomes true, and show other messages below it, as for the messages that stay until dismissed.                                                                                                                                                                                                                                                                                                                                                                                                |
| F14 | mockups M6 (French)                                | minor    | mockups README, French strings; slices.md, catalog corrections; `apps/shell/messages/fr.json`                          | The French is correct and the invariable rule is sound ("de retour" is invariable too). Three remarks. (a) The list of catalog corrections leaves `session_full_why` as "Les participants déconnectés gardent leur place", so French would use three words for one status: "hors ligne", "déconnectés", "a perdu la connexion". (b) "en ligne" and "hors ligne" suggest the Internet in an app whose point is to work without it; "connexion perdue" would stay in the family of "a perdu la connexion" and of the page title. A choice for the maintainer. (c) The table gives "Vous êtes de retour" but not the other devices' "Ben is back" (SC-24), which 5c also needs; the catalogs have neither yet.                                                                                                                                | Add `session_full_why` to the list (for example "Les participants hors ligne gardent leur place…"), have the maintainer confirm "en ligne / hors ligne", and add "{name} is back" / "{name} est de retour" to the table.                                                                                                                                                                                                                                                                                                                                                  |

## Checklist answers

Architecture documents (`architecture-and-adr`; B1 to m3 are n/a, no ADR
changed; the choices are recorded in the protocol's "Choices and the options
not taken" and the slice plan, as the earlier ones of this slice):

- A1 n/a (no component diagram changed). A2 pass. A3 fail (F1: the
  responsibility "a disconnected device of a session of two comes back" has
  no path).
- A4 pass. A5 pass. A6 fail (F5, F7; minor F8 to F11). A7 n/a. A8, A9 n/a.

Class diagrams (`class-design-domain`, `class-design-protocol`,
`class-design-session`):

- B1 pass (compile, SVGs up to date). B2 fail (F3, F4, F12). B3 pass.
- M1 to M5 pass. M6 n/a. M7 pass, with F7's remark. M8 pass: the `previous`
  check is an invariant of `Session.applyEntry`, not of the session logic.
- m1 pass, m2 pass (the notes are long but readable).

Sequence diagram (`sequence-reconnection`):

- B1 pass. B2 fail (F3: SC-25's reload shows no state to the screens; F4:
  "You are back" before the `JoinRequest`). B3 pass. B4 pass.
- M1 pass. M2 pass. M3 pass. M4 pass. M5 pass.
- m1 pass. m2 pass.

Mockup (`sc-23-disconnected`):

- B1 pass. B2 fail (F1, F2). B3 pass (#4D4D4D on #FFFFFF is 8.5:1, #1A1A1A
  on #FFFFFF 17.4:1, white on #1A1A1A the same). B4 pass, with F13.
- M1 pass. M2 fail (F6: the focus cannot stay in a view that becomes inert).
  M3 pass. M4 pass. M5 pass. M6 pass, with F14.
- m1 pass. m2 pass.

## Notes

**The log matching rule, checked case by case.**

- Base: the first entry after a base carries the base's entry epoch; for a
  new session, epoch 1 and the creator, which is also what a `Welcome` at
  sequence number 0 gives. Sound.
- A new leader's resent entries keep the `previous` that their leader wrote.
  This is consistent because the new leader applied them under the same
  check from a source whose log holds its own last entry, so its log is one
  chain. Its own first entry carries the entry epoch of its last entry.
- The case of the commit (last entry from a former leader, the new leader's
  entry at that number missed) is refused, and the leader's log does not
  hold the follower's last entry, so a `Snapshot` answers. A follower cannot
  apply on a diverged log any more, provided each leader numbers a sequence
  number once per entry epoch (F7 is the one place where that can break).
- Entries kept aside are applied through the same command, so each is
  checked again; one kept from an older epoch is refused as `olderEpoch`,
  and the next `Heartbeat` shows the gap. No loop in the design; the loop of
  F8 is in the code's latch.
- A `Snapshot` has no check of its own: it relies on coming from the leader
  followed, in an epoch not older (F9).
- The merge's fork point comes from the epoch histories and does not use
  `previous`; the two agree as long as F7's premise holds.
- Choosing it before any slice 5 build is deployed, with `PROTOCOL_VERSION`
  kept at 2, is right: `main` is deployed per slice, not per step.

**`4812ba7`, checked against the code.** The resend after a resync
`Snapshot` (`resync()`, `stillPending`), the `paused` refusal not kept
(`proposal()`, `lastRefusals`), and `record` dropping nothing for the lost or
discarded actions all match. `adoptAfterMerge` and `Adopted` are design only
so far and are buildable as described.

**`aec3856`.** A message of its own for a resync is right. Until 5e builds
the Dismiss button, `actionsLost` stays on screen with no way to remove it;
acceptable only because nothing is deployed before the slice ends.

**SC-23, the points that hold.** A member away that a route still reaches
counts as heard, so a peer that only switches apps does not disconnect a
session of two. A member alone in its session is not disconnected. The state
does not depend on `paused`. Flapping links give "You are disconnected" and
"You are back" in turn, each replacing the last, with a merge each time: an
announcement cost, never an app state cost. Not making it a `Screen` value
keeps the focus rule of I-14, subject to F6.

**Other gaps the producer will meet in item 4**, besides F5 and F7: what
ends the returner's QR handshake screens (a newcomer's end on `Welcome`; a
returner's should end on the merge's outcome, its own `EpochStarted`
included when its branch is kept, as in a session of two); and showing a
code for a returner from a device whose session is full (tic-tac-toe is
always full), which F1's correction needs.

**Conventions.** Commits follow Conventional Commits, `CHANGELOG.md` is
updated in each, the `.puml` and `.svg` files are committed together, and
the mockup keeps its `<title>`, `<desc>` and `Traces`.
