# Review: platform Step 6, slice 4 "Networked session", correction round (implementation, class-diagrams)

- Date: 2026-12-21
- Reviewer: subagent, skills `implementation` (slice checklist) and
  `class-diagrams` (reviewer checklist), report format and commits from
  `project-conventions`
- Inputs: branch `slice/platform-networked-session`, the 22 commits
  `ff6bf26..HEAD` (`fbab721` to `fd72314`, 31 files changed), and the two
  design commits `9ff8f13` and `ff6bf26`, which had no review of their own;
  the three first-round reports
  (`platform-06-implementation-networked-session.md`,
  `platform-06-mockups-networked-session.md`,
  `platform-06-test-strategy-networked-session.md`);
  `packages/core/src/session/` (session logic, handshake runner, mesh
  runner), `tests/e2e/harness/`, `apps/test-app`, `packages/ui-kit`;
  `class-design-session.puml` and `class-design-session-uses.puml`, rendered;
  `slices.md`, `traceability.md`, the strategy, the design README and the
  message protocol.
- Verdict: approved with corrections

## How the review was run

Every check ran in the devcontainer images, one heavy command at a time, on
`fd72314`. Mutations, experiments and older commits ran in copies exported
with `git archive` in the scratch folder; the working tree was not touched
except for this report.

- Gate (format, type check, Oxlint, dependency rules, traceability): pass,
  18 s. Diagrams: 28 compile, SVGs up to date. Build: pass.
- Unit and integration with coverage: 36 files, 492 tests pass in 3.6 s;
  100 % on the domain, the protocol and its fixtures.
- Adapter, three engines: 60 files, 206 tests pass, 10 skipped, 17 s.
- Full end to end (`CI=1`, `--workers=1`, then the traceability check):
  **82 passed, 0 failed, 10.1 min** (610 s with the web servers' builds).
  Test time per project: harness-chromium 79 s, harness-firefox 183 s,
  harness-webkit 133 s, desktop 32 s, K3 25 s, 66 s and 42 s (Chromium,
  Firefox, WebKit), rules-harness-chromium 16 s (four tests), shipped, rules
  and real link 5 s. Traceability after it: 107 rows, 62 written, 51 IDs
  cited.
- F2's flake: `harness-webkit`, SC-02 and SC-03 (the two scenarios that call
  `setApp`), `--repeat-each=20`: 40 passed, 3.4 min. With the full run, 42
  WebKit calls of `setApp` without a failure.
- Mutations, each in the copy, unit and integration projects: `endGrace()`
  removed from `createSession` (the "creates another" SC-29 test fails);
  removed from `joinFromOffer` (the "joins another" SC-29 test fails);
  `reconcile` put back to "not a member now" (the SC-08, SC-29 test fails:
  `close` called once). A fourth mutation survives: R1.
- Experiment: in the "creates another within LEAVE_GRACE" test, an added
  check that Ana's session has one member after Ben's early end of grace
  passes: `Leave` still arrives when the links close at once (FakeNetwork;
  the WebRTC adapter closes the data channel, which sends what is queued).
- M7: `fbab721` (first commit) and `f0b3e62` (middle), exported, pass the
  type check and their unit and integration tests (484 and 489 tests).
- Screens: the shipped build driven by keyboard in Chromium at 360 × 640.
  The focused "Leave" and "Invite someone" items show a solid 3 px
  outline, `rgb(0, 80, 179)`, offset −3 px, on `rgb(242, 242, 242)`, whole inside the
  menu; the test app's list shows "1." and "2." and sits in
  `<div role="log">`. Screenshots, not committed, in the scratch folder
  `s6/rev-r2/shots/`.
- Class diagrams: `class-design-session` and `class-design-session-uses`
  rendered to PNG and read against the code.

## First-round findings: are they fixed?

| Finding                                         | Result                 | Evidence                                                                                                                                                                                                                                                               |
| ----------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Implementation F1 (SC-33 red for 22 commits)    | fixed (recorded)       | `slices.md`, exceptions: the range, its cause, and the adapter project before each commit that touches the shell, the test app or the UI kit.                                                                                                                          |
| Implementation F2 (`setApp` hang, WebKit)       | bounded, cause unknown | `setApp` opens a new frame instead of asking a reload, and rejects after 15 s naming the device. No failure in 42 WebKit calls here; the commit states 48 more. The cause was never reproduced, so "removed" is plausible, not shown: see R6.                          |
| Implementation F3 (LEAVE_GRACE timer)           | fixed                  | `graceTimer` kept and cancelled; `endGrace` on create, open an offer and read a code from home. Two unit tests, both shown to fail without the code. See R5 for a side effect.                                                                                         |
| Implementation F4, F12 (slice 5 items)          | fixed (recorded)       | Three lines in slice 5's table of `slices.md`.                                                                                                                                                                                                                         |
| Implementation F5 (pipeline coverage)           | fixed                  | Two tests in `session/leadership.test.ts`; the path with no app is recorded as known, untested.                                                                                                                                                                        |
| Implementation F6, mockups F1 (proposer's JSON) | fixed, half tested     | The action carries `{ by, name }`; the list shows the current name, else the carried one, else "An action". `proposerName` has unit tests. No test sees the list after a proposer left: R1.                                                                            |
| Implementation F7 (design after code)           | fixed (recorded)       | Recorded in the exceptions; `9ff8f13` and `ff6bf26` are reviewed here (checklist below). `b862360` repeats the pattern: R4.                                                                                                                                            |
| Implementation F8, F9, F10, F13, F14            | fixed                  | Groundwork named in the plan; K4's titles exact; budget restated with measures and `workers: 2` in CI; changelog split; commit exceptions recorded, `5fd7bc0` included.                                                                                                |
| Implementation F11 (`reconcile`)                | fixed, two gaps left   | `members` at the last reconcile; a test that holds the admitting entry, shown to fail without the code. R3.                                                                                                                                                            |
| Mockups F2 (menu item focus, blocking)          | fixed                  | Measured and seen (above); the ADR-0012 rule test now arrows through the items (19 stops).                                                                                                                                                                             |
| Mockups F3 (French elision)                     | fixed                  | "Action proposée par {name}"; the ADR-0017 test expects it.                                                                                                                                                                                                            |
| Mockups F4 (`role="log"`)                       | fixed                  | The log is in the page before the first action. R2 for the language change and the test's title.                                                                                                                                                                       |
| Mockups F5 (`list-decimal`)                     | fixed                  | Seen; the rule test reads `list-style-type: decimal` and `display: list-item`.                                                                                                                                                                                         |
| Mockups F6 (32-character name)                  | fixed                  | `min-w-0 wrap-anywhere` on the status text and the participants' names, `wrap-anywhere` on the list items; the rule test narrows a frame to 320 CSS px. The built CSS holds `overflow-wrap: anywhere`.                                                                 |
| Mockups F7 (status announced again)             | fixed (decided)        | The mockups README says the status is rewritten in place and may be announced again; M-11 checks it.                                                                                                                                                                   |
| Test strategy F1 to F8                          | fixed                  | Rows DR-03, SC-19, K4 and the two protocol rows quote the tests; the plan's table lists rows and titles; the harness section names `silence`, the epoch and proposals at the same time; Determinism names the held links and the wrapped `message`; Unit row reworded. |

## Findings

| ID  | Checklist item                           | Severity | Location                                                                                                                                                                                                        | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Proposed correction                                                                                                                                                                                                                                                                                 |
| --- | ---------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | M5, B2                                   | minor    | `apps/test-app/src/view.tsx:21` (`propose({ by, name })`); `tests/e2e/steps/leaving.steps.ts:59-70`                                                                                                             | The fix of the proposer who left is tested only in `proposerName`, on hand-made actions. With `name` removed from the action that the view proposes, the 489 unit and integration tests pass, and no end-to-end test reads the list after a proposer left (SC-29's "go on" step proposes after the leave; the ADR-0012 and ADR-0017 tests keep both proposers). The list would then show "An action" for anyone who left, unseen. The mockups review asked for this test.                                                                                                                                                                                                                                                                   | Let a test read the list after a leave: for example an ADR-0012 harness rule test, or the SC-29 step, where Ben proposes, leaves, and Ana's list still shows "Action by Ben".                                                                                                                       |
| R2  | M2 (announcements); B2                   | minor    | `apps/test-app/src/view.tsx:27-41`; `tests/e2e/rules/harness/adr-0012-test-app-list.spec.ts:20-31`; `docs/platform/03-mockups/README.md:43-46`; strategy, M-11                                                  | (a) A language change rewrites the text of every listed action inside the log; a log's default `aria-relevant` is "additions text", so a screen reader may read the whole list again, not one status. The new README sentence and M-11 cover the status only. (b) The rule test's title says "without moving the focus", and asserts nothing about focus (its click is dispatched by script).                                                                                                                                                                                                                                                                                                                                               | (a) Add the test app's list to the M-11 line on a language change, and decide there; if it is read whole, try `aria-relevant="additions"`. (b) Assert the focused element before and after, with a real click, or drop the words from the title (and from the matrix and plan lines that quote it). |
| R3  | Handshake runner (bug hunt)              | minor    | `packages/core/src/session/handshake-runner.ts:286-295` (`reconcile`), `:120-121`; `class-design-session.puml:753` (`"0..7" Forwarded`)                                                                         | Found by reading, not reproduced. An entry answered for a participant that no reconcile ever saw as a member is now never dropped by `reconcile`: (a) an offerer that is never admitted; (b) a newcomer admitted and removed between two reconciles, for example when its participant-joined entry waited after a gap and is applied together with its participant-left entry, or both come in one `Entries`. If that handshake ended relayed, its link is forgotten, so `linkClosed` does not end it either: the entry stays, `busyWith` stays true, and the "at most one per other member" bound no longer holds.                                                                                                                         | In `reconcile`, also drop the entry of a participant that is not a member once its handshake is no longer under way (relayed, or its `LINK_OPEN_TIMEOUT` passed). Or record both cases with slice 5's items, where a comeback ends relayed entries.                                                 |
| R4  | implementation M8; class-diagrams M5, M2 | minor    | `docs/platform/04-design/message-protocol.md:42`, `:178`; `diagrams/sequence-leave.puml:45`; `class-design-session-uses.puml:64`; `class-design-session.puml:108`, Forwarded note ("after each JoinRequest, …") | The class diagram's notes say that creating, opening an offer or reading a code ends the grace at once; the other documents do not. The protocol's `LEAVE_GRACE` and `Leave` rows and the leave sequence's note still say that the links close after `LEAVE_GRACE`, with no exception; the uses diagram shows `setTimer` only, where the session logic now cancels too. Two details of `class-design-session`: `members : ParticipantId [0..*]`, where its neighbours give bounds (`[0..8]`); and the Forwarded note lists the messages after which `reconcile` runs without `Entries` and `EpochStarted`, which the code includes. `b862360` changed the design after its code (`f0b3e62`, `8cc6a92`), as F7 recorded for the first round. | Add "or at once when the device creates or joins a session before" to the two protocol rows and the sequence note; `setTimer, cancelTimer` on the uses arrow; `[0..8]`; `Entries` and `EpochStarted` in the note. Add `b862360` to the plan's exceptions line on design changes after their code.   |
| R5  | Session logic (bug hunt)                 | minor    | `packages/core/src/session/session-logic.ts:127-166` (`createSession`, `joinFromOffer`, `readACode`), `:222-227`                                                                                                | The first round said that only scripted flows reached F3. The fix's early end of grace is reached by a person: pressing "Create a session" or "Join a session" within 1 s of leaving closes the old links at that press, before any display name or code. `Leave` was already sent and still arrives (experiment above), but the grace's relaying for the others stops early, and no committed test checks that the others still show "left" then.                                                                                                                                                                                                                                                                                          | Keep the design, and add that check to the two new SC-29 unit tests (the leader's session has one member, or its status tells "Ben left"). If the full grace matters, end it when the new session's first link is asked for (`answerAs`, `invite`) instead of at the first press.                   |
| R6  | B1; strategy, Flaky tests                | minor    | `tests/e2e/harness/harness.ts:67-93` (`setApp`); commit `76f532e`                                                                                                                                               | The hang's cause is unconfirmed, as the commit says: it never came back, before or after the change. The change removes the one call that was suspected (a reload asked from the parent page) and bounds the wait, so a repeat would now fail in 15 s with the device's name and whether its page loaded, instead of a 60 s timeout. That is the most the evidence allows; the strategy's rule still applies if it shows again. The reject path has no automated test (checked by hand, per the commit).                                                                                                                                                                                                                                    | Nothing to change in code. If `setApp`'s error ever shows in CI, open the issue that the flaky-test rule asks for, with the error's "page loaded" or "did not load" part, which tells a frame that never loaded from one that loaded and never registered.                                          |

## Checklist results

### Implementation skill, slice (correction round)

| Item | Result (pass, fail, n/a) | Note                                                                                                                                                                                               |
| ---- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1   | pass                     | Every check passes, the full end to end included (82 of 82). No workflow changed.                                                                                                                  |
| B2   | pass, with R1 and R2     | The rows stay written; the new tests cite their rows (SC-08, SC-18, SC-19, SC-29, DR-17, ADR-0012) and the matrix quotes their titles. DR-17 and ADR-0012 stay planned, with the new tests listed. |
| B3   | pass                     | No browser API in core; the harness's `setTimeout` is in the test page. Dependency rules pass.                                                                                                     |
| B4   | pass                     | `action_unnamed` in English and French; "Action proposée par {name}".                                                                                                                              |
| B5   | pass                     | No dependency added.                                                                                                                                                                               |
| B6   | pass                     | No secret or personal data in the diff.                                                                                                                                                            |
| M1   | pass                     | `graceTimer`, `members`, `forget`, `reconcile`, `closeLinks` match the class diagram.                                                                                                              |
| M2   | pass, with R2            | Menu item indicator and numbered list seen on the shipped build; axe-core runs in the new rule tests (`checkChangedFrames`).                                                                       |
| M3   | pass                     | Focus indicator 3 px `#0050B3` inside the item (7.5:1 on white, 6.7:1 on `#F2F2F2`); forced colors keep an outline; no runtime styling.                                                            |
| M4   | pass                     | ADR-0017's and ADR-0012's tests pass.                                                                                                                                                              |
| M5   | pass, with R1            | Three mutations caught, one survives (R1).                                                                                                                                                         |
| M6   | pass                     | The new unit tests use FakeWorld and hold or drop messages; no sleep, no retry. `setApp`'s 15 s bound is a real-time limit of the harness page, not a wait.                                        |
| M7   | pass, with a note        | Small commits, each fix with its test; `fbab721` and `f0b3e62` pass when checked out. `5fd7bc0` uses the scope `e2e` again, which the plan's exceptions already record.                            |
| M8   | fail                     | R4. The strategy, mockups README, matrix, plan and changelog are in step; the plan's status is "done" ahead of the merge.                                                                          |
| M9   | pass                     | No feature file changed; nothing outside the findings' scope.                                                                                                                                      |
| M10  | pass                     | Unchanged; M-11 gains the language change with a status shown.                                                                                                                                     |
| m1   | pass                     | No `any`, no assertion, no `TODO`; comments say why.                                                                                                                                               |
| m2   | pass                     | Grace, newcomer, member, forwarded handshake, as in the glossary and the design.                                                                                                                   |
| m3   | pass                     | The strategy states the measured times and the CI budget (8 min with 2 workers); this run took 10.1 min with one worker, as the first round did without its timeout.                               |

### Class diagrams (`class-design-session`, `class-design-session-uses`; commits `9ff8f13`, `ff6bf26`, `b862360`)

| Item | Result (pass, fail, n/a) | Note                                                                                                                                                                                                                                               |
| ---- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1   | pass                     | Both compile, SVGs up to date, real UML class diagrams.                                                                                                                                                                                            |
| B2   | pass                     | `9ff8f13`: `heartbeat(sender, body, e)` and the sets `gone`, `named`, `givenUp` are in `leadership-runner.ts` with those roles. `ff6bf26`: `ended` closes at once a link given after its entry ended. `b862360`: `graceTimer` and `members` match. |
| B3   | pass                     | The session package depends on the domain, the protocol and the ports only.                                                                                                                                                                        |
| M1   | pass                     | Names are the code's and the glossary's.                                                                                                                                                                                                           |
| M2   | pass, with R4            | `members [0..*]` beside bounded neighbours.                                                                                                                                                                                                        |
| M3   | pass                     | Compositions unchanged.                                                                                                                                                                                                                            |
| M4   | pass                     | The new attributes are the ones the code keeps.                                                                                                                                                                                                    |
| M5   | fail                     | R4: the Forwarded note's list of messages, the uses arrow, and the protocol and sequence texts on the grace.                                                                                                                                       |
| M6   | n/a                      | Design model.                                                                                                                                                                                                                                      |
| M7   | pass                     | `members` copies the session's members on purpose, to compare two reconciles; the note says so.                                                                                                                                                    |
| M8   | pass                     | No invariant moved out of the domain: who is a member stays the session's.                                                                                                                                                                         |
| m1   | pass                     | The notes hold the grace's and the reconcile's rules.                                                                                                                                                                                              |
| m2   | pass                     | Readable at full size; the notes are long, as before.                                                                                                                                                                                              |

### Project conventions

| Item     | Result (pass, fail, n/a) | Note                                                                                                 |
| -------- | ------------------------ | ---------------------------------------------------------------------------------------------------- |
| B1 to B8 | pass                     | English throughout except the French catalog; files in place; diagrams up to date; no personal data. |
| M1       | pass                     | Names follow the rules; the three reports are named as the conventions say.                          |
| M2       | pass, with a note        | All subjects within 72 characters; `test(e2e)` in `5fd7bc0`, recorded in the plan.                   |
| M3       | pass                     | No literal text in code.                                                                             |
| M4       | n/a                      | No skill changed.                                                                                    |
| M5       | pass                     | "Fixed" entries for each fix; the slice's entry split by step.                                       |
| M6       | pass                     | Nothing outside the framing.                                                                         |
| m1, m3   | pass                     | Links resolve; format check passes.                                                                  |
| m2       | n/a                      | No placeholder README.                                                                               |

## Notes outside the checklist

- `setApp` drops the old frame without telling its page: that page's session
  logic stays registered on the parent page's shared clock (its heartbeat
  timer still fires, and sends nothing outside a session). A reload did the
  same, so nothing changed here; it is worth knowing if a later step calls
  `setApp` on a device that is in a session.
- `HeaderMenuItem` shows the indicator on React Aria's `data-focus-visible`,
  which Tailwind's `focus-visible:` variant maps for its components; the
  pointer keeps the grey background alone, as the mockups review proposed.
- The second new pipeline test cites DR-17 while that row stays planned;
  the matrix lists it there, which is consistent.
- Experiments and exported copies are in the scratch folder `s6/rev-r2/`
  only.
