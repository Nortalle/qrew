# Traceability matrix — platform

Part of the [platform test strategy](README.md). Diagrams come from their
`' Traces:` comments, mockups from the [mockup table](../03-mockups/README.md).
Tests are planned in Step 5 and replaced by the real files in Step 6. Each
test is titled `<ID>: <scenario name>`, or `<ID>: <what the row checks>` for a
criterion, a rule or an ADR; a test of a feature file carries the tag `@<ID>`.
Each table names a row's test files by level; the section under the table
with the row's ID, linked from it, gives the same files with their test
titles and the note after a file, which says what the test sets up or
checks, and for a scenario its diagrams and mockups, for a rule what is
checked. Status: planned or written (CI keeps written tests passing).
"E2E" is the end-to-end harness, "E2E, shipped" the shipped build; feature
files are in `features/platform/`.

Main levels: 27 end-to-end, 9 integration, 1 manual.

## Scenarios

| ID              | Scenario                                                                       | Tests                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Status  |
| --------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| [SC-01](#sc-01) | The creator of a session is its first leader                                   | E2E (main): `session-creation.feature`, `@SC-01`<br>Integration: `tests/integration/session-creation.test.ts`<br>Unit: `packages/core/src/domain/session.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | written |
| [SC-02](#sc-02) | An app waits for its minimum number of participants                            | E2E (main): `session-creation.feature`, `@SC-02`<br>Integration: `tests/integration/session-creation.test.ts`<br>Unit: `packages/core/src/domain/session.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | written |
| [SC-03](#sc-03) | An app starts once it has its minimum number of participants                   | E2E (main): `session-creation.feature`, `@SC-03`<br>Integration: `tests/integration/session-creation.test.ts`<br>Unit: `packages/core/src/session/qr-handshake.test.ts`; `packages/core/src/domain/session.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                        | written |
| [SC-04](#sc-04) | A newcomer chooses a display name                                              | E2E (main): `display-names.feature`, `@SC-04`<br>Unit: `packages/core/src/domain/display-name.test.ts`; `packages/core/src/session/followers.test.ts`; `packages/core/src/domain/session.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | written |
| [SC-05](#sc-05) | A newcomer who chooses no display name gets a default one                      | E2E (main): `display-names.feature`, `@SC-05`<br>Unit: `packages/core/src/domain/display-names.test.ts`; `packages/core/src/session/qr-handshake.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | written |
| [SC-06](#sc-06) | A participant starts the camera before showing the offer                       | E2E (main): `joining.feature`, `@SC-06`<br>Unit: `packages/core/src/session/qr-handshake.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | written |
| [SC-07](#sc-07) | A newcomer joins through a QR handshake                                        | E2E (main): `joining.feature`, `@SC-07`<br>Integration: `tests/integration/joining.test.ts`<br>Unit: `packages/core/src/session/qr-handshake.test.ts`<br>Manual: M-01 (the phone's camera app)                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | written |
| [SC-08](#sc-08) | A newcomer joins through any participant with a single QR handshake            | Integration (main): `tests/integration/joining.test.ts`<br>Unit: `packages/core/src/session/forwarded-handshake.test.ts`; `packages/core/src/session/leadership.test.ts`<br>Manual: M-09                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | written |
| [SC-09](#sc-09) | A participant relays messages when a link cannot be opened                     | Integration (main): `tests/integration/joining.test.ts`<br>Unit: `packages/core/src/session/mesh-runner.test.ts`; `packages/core/src/session/forwarded-handshake.test.ts`; `packages/core/src/domain/forwarded-handshake.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                          | written |
| [SC-10](#sc-10) | A link that does not open leads to an offer to swap roles                      | E2E (main): `joining.feature`, `@SC-10`<br>Unit: `packages/core/src/session/qr-handshake.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | written |
| [SC-11](#sc-11) | Swapping roles makes the newcomer show a fresh offer                           | E2E (main): `joining.feature`, `@SC-11`<br>Unit: `packages/core/src/session/qr-handshake.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | written |
| [SC-12](#sc-12) | A newcomer is refused when the session is full                                 | E2E (main): `joining.feature`<br>Integration: `tests/integration/joining.test.ts`<br>Unit: `packages/core/src/domain/session.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | written |
| [SC-13](#sc-13) | A newcomer with an incompatible Qrew version is refused                        | E2E (main): `joining.feature`<br>Unit: `packages/core/src/protocol/connection-data.test.ts`; `packages/core/src/session/forwarded-handshake.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | written |
| [SC-14](#sc-14) | An expected failure during a QR handshake is explained with a next action      | E2E (main): `handshake-errors.feature`<br>Adapter: `apps/shell/src/adapters/camera-scanner.test.ts`<br>Unit: `packages/core/src/session/qr-handshake.test.ts`<br>Manual: M-08 (local network refused)                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | written |
| [SC-15](#sc-15) | A link that does not open after swapping roles is explained                    | E2E (main): `handshake-errors.feature`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | written |
| [SC-16](#sc-16) | A participant without a usable camera cannot start a QR handshake              | E2E (main): `handshake-errors.feature`<br>Adapter: `apps/shell/src/adapters/camera-scanner.test.ts`<br>Manual: M-10                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | written |
| [SC-17](#sc-17) | Every participant applies the actions in the leader's order                    | Integration (main): `tests/integration/leadership.test.ts`<br>E2E: `leadership.feature`, `@SC-17`; `tests/e2e/criteria/k3-eight-participants.spec.ts`<br>Unit: `packages/core/src/domain/session.test.ts`; `packages/core/src/domain/replica.test.ts`; `packages/core/src/session/followers.test.ts`; `apps/test-app/src/index.test.ts`<br>Manual: M-02                                                                                                                                                                                                                                                                                                                    | written |
| [SC-18](#sc-18) | An action that the app's rules refuse is applied by no participant             | Integration (main): `tests/integration/leadership.test.ts`<br>Unit: `packages/core/src/domain/session.test.ts`; `packages/core/src/domain/replica.test.ts`; `packages/core/src/session/followers.test.ts`; `packages/core/src/session/leadership.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                  | written |
| [SC-19](#sc-19) | The participant with the highest seniority replaces a leader who <event>       | Integration (main): `tests/integration/leadership.test.ts`<br>E2E: `leadership.feature`, `@SC-19`<br>Unit: `packages/core/src/session/leadership.test.ts`; `packages/core/src/domain/session.test.ts`; `packages/core/src/domain/epoch.test.ts`; `packages/core/src/domain/log-point.test.ts`; `packages/core/src/domain/leadership.test.ts`; `packages/core/src/testing/fake-network.test.ts`; `packages/core/src/session/leadership.test.ts`<br>Manual: M-03                                                                                                                                                                                                             | written |
| [SC-20](#sc-20) | Messages from an older epoch are refused                                       | Integration (main): `tests/integration/leadership.test.ts`<br>Unit: `packages/core/src/domain/session.test.ts`; `packages/core/src/domain/epoch.test.ts`; `packages/core/src/domain/replica.test.ts`; `packages/core/src/testing/fake-network.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                     | written |
| [SC-21](#sc-21) | A reconnection counts as joining again for seniority                           | Integration (main): `tests/integration/leadership.test.ts`<br>Unit: `packages/core/src/domain/leadership.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | written |
| [SC-22](#sc-22) | The other participants are told that a participant is disconnected             | E2E (main): `disconnection.feature`, `@SC-22`<br>Integration: `tests/integration/disconnection.test.ts`<br>Unit: `packages/core/src/domain/replica.test.ts`; `packages/core/src/domain/session.test.ts`; `packages/core/src/session/leadership.test.ts`; `packages/core/src/session/resync.test.ts`                                                                                                                                                                                                                                                                                                                                                                        | written |
| [SC-23](#sc-23) | A participant is told that their device is disconnected from the others        | E2E (main): `disconnection.feature`, `@SC-23`<br>Integration: `tests/integration/disconnection.test.ts`<br>Unit: `packages/core/src/session/session-logic.test.ts`<br>Unit: `packages/core/src/session/leadership.test.ts`<br>Adapter: `apps/shell/src/i18n/localization.test.tsx`                                                                                                                                                                                                                                                                                                                                                                                         | written |
| [SC-24](#sc-24) | A disconnected participant resumes through a QR handshake with any participant | E2E (main): `disconnection.feature`, `@SC-24`<br>Integration: `tests/integration/disconnection.test.ts`<br>Unit: `packages/core/src/domain/replica.test.ts`; `packages/core/src/domain/session.test.ts`; `packages/core/src/session/forwarded-handshake.test.ts`; `packages/core/src/session/qr-handshake.test.ts`; `packages/core/src/session/leadership.test.ts`; `packages/core/src/protocol/codec.test.ts`; `packages/core/src/session/action-pipeline.test.ts`; `packages/core/src/session/resync.test.ts`; `packages/core/src/session/session-logic.test.ts`<br>Adapter: `apps/shell/src/i18n/localization.test.tsx`                                                 | written |
| [SC-25](#sc-25) | A participant whose page was reloaded resumes from the current app state       | E2E (main): `disconnection.feature`, `@SC-25`<br>Integration: `tests/integration/disconnection.test.ts`<br>Unit: `packages/core/src/session/qr-handshake.test.ts`<br>Unit: `packages/core/src/session/session-logic.test.ts`<br>Unit: `packages/core/src/session/mesh-runner.test.ts`<br>Unit: `packages/core/src/testing/fake-network.test.ts`<br>Adapter: `apps/shell/src/adapters/indexed-db-storage.test.ts`                                                                                                                                                                                                                                                           | written |
| [SC-26](#sc-26) | A disconnected participant keeps their place in a full session                 | E2E (main): `disconnection.feature`, `@SC-26`<br>Unit: `packages/core/src/domain/session.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | written |
| [SC-27](#sc-27) | Each group of a network split goes on with its own leader                      | Integration (main): `tests/integration/network-split.test.ts`<br>Unit: `packages/core/src/session/mesh-runner.test.ts`; `packages/core/src/domain/leadership.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | written |
| [SC-28](#sc-28) | One branch is kept when the groups of a network split are linked again         | E2E (main): `network-split.feature`<br>Integration: `tests/integration/leadership.test.ts`; `tests/integration/network-split.test.ts`<br>Unit: `apps/shell/src/i18n/localization.test.tsx`; `packages/core/src/domain/branches.test.ts`; `packages/core/src/domain/log-point.test.ts`; `packages/core/src/domain/replica.test.ts`; `packages/core/src/domain/session.test.ts`; `packages/core/src/protocol/codec.test.ts`; `packages/core/src/session/action-pipeline.test.ts`; `packages/core/src/session/leadership.test.ts`; `packages/core/src/session/mesh-runner.test.ts`; `packages/core/src/session/resync.test.ts`; `packages/ui-kit/src/status-message.test.tsx` | written |
| [SC-29](#sc-29) | A participant leaves and the others go on                                      | E2E (main): `leaving.feature`, `@SC-29`<br>Integration: `tests/integration/leaving.test.ts`<br>Unit: `packages/core/src/session/leadership.test.ts`; `packages/core/src/session/mesh-runner.test.ts`; `packages/core/src/session/forwarded-handshake.test.ts`; `packages/core/src/domain/session.test.ts`; `packages/core/src/protocol/codec.test.ts`; `apps/test-app/src/index.test.ts`; `tests/e2e/rules/harness/adr-0012-test-app-list.spec.ts`<br>Adapter: `packages/ui-kit/src/status-message.test.tsx`                                                                                                                                                               | written |
| [SC-30](#sc-30) | The session ends when its last participant leaves                              | E2E (main): `leaving.feature`, `@SC-30`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | written |
| [SC-31](#sc-31) | Qrew works without Internet access after one online visit, <mode>              | Manual (main): M-04 (K6, AS-03, AS-06)<br>E2E, shipped: `tests/e2e/shipped/offline.spec.ts`<br>Static: `scripts/check-precache.mjs`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | written |
| [SC-32](#sc-32) | The language follows the browser                                               | E2E (main): `languages.feature`<br>Unit: `apps/shell/src/i18n/language.test.ts`; `packages/core/src/session/session-logic.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | written |
| [SC-33](#sc-33) | A participant changes the language                                             | E2E (main): `languages.feature`<br>Unit: `packages/core/src/session/session-logic.test.ts`<br>Adapter: `apps/shell/src/i18n/localization.test.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | written |
| [SC-34](#sc-34) | Participants of one session each use their own language                        | E2E (main): `languages.feature`, `@SC-34`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | written |
| [SC-35](#sc-35) | The app is told when a participant <event>                                     | Integration (main): `tests/integration/app-contract.test.ts`<br>Unit: `packages/core/src/session/app-adapter.test.ts`, `packages/core/src/domain/session.test.ts`, `apps/test-app/src/index.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | written |
| [SC-36](#sc-36) | A QR handshake is guided without sight, <who> scanning                         | E2E (main): `accessibility.feature`, `@SC-36`<br>Unit: `packages/core/src/session/scan-guidance.test.ts`; `packages/core/src/session/qr-handshake.test.ts`<br>Adapter: `apps/shell/src/adapters/camera-scanner.test.ts`<br>Manual: M-11                                                                                                                                                                                                                                                                                                                                                                                                                                    | written |
| [SC-37](#sc-37) | A message for a participant is announced, <message>                            | E2E (main): `accessibility.feature`<br>Manual: M-11                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | written |

### SC-01

- Diagrams: class-domain, state-leadership, state-participant, state-session, usecase-platform, class-design-domain-values, class-design-domain, class-design-ports, class-design-session-uses, class-design-session, component-platform
- Mockups: sc-32-home, sc-04-display-name, sc-17-session-running, sc-17-session-running-desktop
- E2E (main): `session-creation.feature`, `@SC-01` (the leader read from the device's replica; the creator's display name, I-03, on `sc-04-display-name`)
- Integration: `tests/integration/session-creation.test.ts` (SC-01: The creator of a session is its first leader)
- Unit: `packages/core/src/domain/session.test.ts` (SC-01: Session.create, makes its creator the only member and the leader)

### SC-02

- Diagrams: class-domain, state-session, usecase-platform, class-design-app-contract, class-design-domain, class-design-session, component-platform
- Mockups: sc-32-home, sc-02-waiting
- E2E (main): `session-creation.feature`, `@SC-02` (the test app at 2 to 4 participants; `sc-02-waiting` and its status)
- Integration: `tests/integration/session-creation.test.ts` (SC-02: An app waits for its minimum number of participants)
- Unit: `packages/core/src/domain/session.test.ts` (SC-02: Session.create below the minimum, leaves the app not started)

### SC-03

- Diagrams: class-domain, state-session, usecase-platform, class-design-app-contract, class-design-domain, class-design-session-uses, class-design-session, component-platform, sequence-admission
- Mockups: sc-02-waiting, sc-17-session-running
- E2E (main): `session-creation.feature`, `@SC-03`
- Integration: `tests/integration/session-creation.test.ts` (SC-03: An app starts once it has its minimum number of participants)
- Unit: `packages/core/src/session/qr-handshake.test.ts` (SC-03: starts the app on both devices once its minimum is reached); `packages/core/src/domain/session.test.ts` (SC-03: starts the app once its minimum is reached; SC-03: starts the app once the entry reaches its minimum)

### SC-04

- Diagrams: class-domain, usecase-platform, class-design-domain-values, class-design-domain, class-design-session-uses, class-design-session, component-platform, sequence-admission
- Mockups: sc-04-display-name, sc-17-session-running
- E2E (main): `display-names.feature`, `@SC-04`
- Unit: `packages/core/src/domain/display-name.test.ts` (trimming, at most 32 code points); `packages/core/src/session/followers.test.ts` (SC-04: every participant, not only the leader, sees the newcomer under its display name); `packages/core/src/domain/session.test.ts` (SC-04: appends the newcomer under the display name it chose, connected; SC-04: appends the member that the leader's participant-joined entry names, as the leader did)

### SC-05

- Diagrams: class-domain, usecase-platform, class-design-domain-values, class-design-domain, class-design-session-uses, class-design-session, component-platform, sequence-admission
- Mockups: sc-04-display-name, sc-17-session-running
- E2E (main): `display-names.feature`, `@SC-05`
- Unit: `packages/core/src/domain/display-names.test.ts` (each default number is unique, I-10); `packages/core/src/session/qr-handshake.test.ts` (SC-05: a newcomer who chose no display name gets a default one from the leader)

### SC-06

- Diagrams: activity-join-session, state-qr-handshake, usecase-platform, class-design-ports, class-design-protocol, class-design-session-uses, class-design-session, component-platform, component-ports, sequence-qr-handshake
- Mockups: sc-06-camera-starting, sc-06-offer-shown, sc-06-offer-shown-desktop
- E2E (main): `joining.feature`, `@SC-06` (the FakeCamera takes 1 s of the FakeClock to start, so that `sc-06-camera-starting` is seen and checked)
- Unit: `packages/core/src/session/qr-handshake.test.ts` (SC-06, DR-01: shows the offer only once the camera runs)

### SC-07

- Diagrams: activity-join-session, class-domain, state-participant, state-qr-handshake, usecase-platform, class-design-domain, class-design-ports, class-design-protocol, class-design-session-uses, class-design-session, component-platform, component-ports, sequence-qr-handshake
- Mockups: sc-32-home, sc-06-offer-shown, sc-07-scanning, sc-07-answer-shown, sc-07-linking, sc-06-offer-shown-desktop, sc-07-scanning-desktop
- E2E (main): `joining.feature`, `@SC-07` (the camera-app example opens the offer URL in the frame)
- Integration: `tests/integration/joining.test.ts` (SC-07: A newcomer joins through a QR handshake, with his phone's camera app; SC-07: A newcomer joins through a QR handshake, with Qrew's in-page scanner)
- Unit: `packages/core/src/session/qr-handshake.test.ts` (SC-07: a newcomer joins through a QR handshake, with his phone's camera app; SC-07: a newcomer joins through a QR handshake, with Qrew's in-page scanner)
- Manual: M-01 (the phone's camera app)

### SC-08

- Diagrams: activity-join-session, class-domain, usecase-platform, class-design-domain, class-design-mesh, class-design-ports, class-design-protocol, class-design-session-uses, class-design-session, component-platform, component-ports, sequence-forwarded-handshake
- Mockups: sc-06-offer-shown
- Integration (main): `tests/integration/joining.test.ts` (SC-08: A newcomer joins through any participant with a single QR handshake)
- Unit: `packages/core/src/session/forwarded-handshake.test.ts` (SC-08: a participant that is not the leader forwards the newcomer's request, and the leader's Welcome reaches the newcomer through it; SC-08: the participant forwards the newcomer's request with to naming the leader, the rest of the envelope unchanged; SC-08, DR-02: the member that publishes a real address offers, not the newcomer; SC-08, DR-02: the newcomer that publishes a real address offers, not the member; SC-08, DR-02: if both publish one, the smaller participant identifier offers; SC-08, DR-02: if neither publishes one, the smaller participant identifier offers; SC-08: carries them whole, with the candidates that one QR code could not hold; SC-08, SC-29: the answerer keeps the handshake of a newcomer that is not yet a member, and drops that of a member that left; SC-08, SC-09: the answerer drops its entry once the handshake ends relayed, and answers a later offer from it); `packages/core/src/session/leadership.test.ts` (SC-08, SC-19: a JoinRequest that reaches a new leader while it catches up is kept aside, then handled once it has caught up, after its own kept proposals and the ProposeAction that came first)
- Manual: M-09

### SC-09

- Diagrams: activity-join-session, class-domain, usecase-platform, class-design-mesh, class-design-ports, class-design-protocol, class-design-session-uses, class-design-session, component-platform, component-ports, sequence-forwarded-handshake
- Mockups: none
- Integration (main): `tests/integration/joining.test.ts` (SC-09: A participant relays messages when a link cannot be opened)
- Unit: `packages/core/src/session/mesh-runner.test.ts` (SC-09: relays a LinkState, a message to everyone, unchanged, to each participant that has no direct link with its sender; SC-09: relays an Entry, a message to everyone, unchanged, to each participant that has no direct link with its sender; SC-09: relays a message to everyone to each participant when its sender has told no links yet; SC-09: relays no newcomer's JoinRequest, which goes to its QR handshake participant only; SC-09: drops a copy of a message it saw before, from the same sender with the same identifier; SC-09: keeps each sender's last 256 identifiers against copies; SC-09: tells its links again when asked, as when a forwarded link did not open; SC-09: forgets a link that closes and tells its links, without it); `packages/core/src/session/forwarded-handshake.test.ts` (SC-09: the offerer counts LINK_OPEN_TIMEOUT from sending its offer; past it, the handshake ends relayed, its link closed, and it tells its links; SC-09: the answerer counts LINK_OPEN_TIMEOUT from sending its answer; past it, the handshake ends relayed, its link closed, and it tells its links; SC-09: an offer that no message can carry ends the handshake relayed at once: the offerer closes its link, sends no offer and tells its links; SC-09: an answer that no message can carry ends the handshake relayed at once: the answerer closes its link, sends no answer and tells its links; SC-08, SC-09: the answerer drops its entry once the handshake ends relayed, and answers a later offer from it); `packages/core/src/domain/forwarded-handshake.test.ts` (SC-09: ends relayed when its link fails, with its offer sent or while linking)

### SC-10

- Diagrams: activity-join-session, state-qr-handshake, usecase-platform, class-design-ports, class-design-session, component-platform, component-ports, sequence-role-swap
- Mockups: sc-10-swap-offered-answer-shown, sc-10-swap-offered-newcomer, sc-10-swap-offered-participant
- E2E (main): `joining.feature`, `@SC-10` (the FakeNetwork cuts the newcomer off: no check reaches its answer, so it keeps the answer beside the offer to swap roles)
- Unit: `packages/core/src/session/qr-handshake.test.ts` (SC-10: offers to swap roles on both devices when the link does not open within LINK_OPEN_TIMEOUT; SC-10, DR-04: keeps the answer of a device that no check reaches, and offers to swap roles beside it)

### SC-11

- Diagrams: activity-join-session, class-domain, state-qr-handshake, usecase-platform, class-design-ports, class-design-session, component-platform, component-ports, sequence-role-swap
- Mockups: sc-06-camera-starting, sc-07-scanning, sc-07-answer-shown, sc-10-swap-offered-newcomer, sc-10-swap-offered-participant, sc-10-swap-offered-answer-shown, sc-11-fresh-offer-shown, sc-15-network-failure-answer-shown
- E2E (main): `joining.feature`, `@SC-11` (the FakeNetwork holds the link in its checks; the newcomer's FakeCamera takes 1 s to start; the offer is one no camera has read)
- Unit: `packages/core/src/session/qr-handshake.test.ts` (SC-11: swapping roles makes the newcomer show a fresh offer once its camera runs, and they link; DR-04, SC-11: takes the other device's fresh offer, read where its answer is awaited, as its role swap)

### SC-12

- Diagrams: activity-join-session, class-domain, usecase-platform, class-design-domain-values, class-design-domain, class-design-mesh, class-design-session-uses, class-design-session, component-platform, sequence-admission
- Mockups: sc-12-refused-newcomer, sc-17-session-running
- E2E (main): `joining.feature` (test app maximum 2, then 8 with nine frames)
- Integration: `tests/integration/joining.test.ts`
- Unit: `packages/core/src/domain/session.test.ts` (`admit` refuses a newcomer when the session is full)

### SC-13

- Diagrams: activity-join-session, class-domain, usecase-platform, class-design-mesh, class-design-protocol, class-design-session, component-platform, sequence-qr-handshake-failures
- Mockups: sc-13-versions-newcomer, sc-13-versions-participant
- E2E (main): `joining.feature` (connection data made by a step helper with another protocol version)
- Unit: `packages/core/src/protocol/connection-data.test.ts` (`isCompatible`, `whoMustUpdate`, `encodeRefusal`); `packages/core/src/session/forwarded-handshake.test.ts` (a forwarded handshake that a member refuses keeps its entry, and neither offers again until a return or a merge)

### SC-14

- Diagrams: activity-join-session, state-qr-handshake, usecase-platform, class-design-mesh, class-design-ports, class-design-session, component-platform, component-ports, sequence-qr-handshake-failures
- Mockups: sc-07-scanning, sc-07-scanning-desktop, sc-14-handshake-failure
- E2E (main): `handshake-errors.feature` (FakeCamera and FakeNetwork failures)
- Adapter: `apps/shell/src/adapters/camera-scanner.test.ts` (camera refused or missing)
- Unit: `packages/core/src/session/qr-handshake.test.ts` (the QR link closed before the newcomer is admitted: the newcomer's failure, the participant's `newcomerLinkClosed`)
- Manual: M-08 (local network refused)

### SC-15

- Diagrams: activity-join-session, state-qr-handshake, usecase-platform, class-design-mesh, class-design-ports, class-design-protocol, class-design-session, component-platform, component-ports, sequence-role-swap
- Mockups: sc-10-swap-offered-answer-shown, sc-15-network-failure, sc-15-network-failure-answer-shown
- E2E (main): `handshake-errors.feature` (the FakeNetwork holds the link in connectivity checks, or cuts a device off)

### SC-16

- Diagrams: activity-join-session, class-domain, state-qr-handshake, usecase-platform, class-design-mesh, class-design-ports, class-design-session, component-platform, component-ports, sequence-qr-handshake-failures
- Mockups: sc-14-handshake-failure
- E2E (main): `handshake-errors.feature`
- Adapter: `apps/shell/src/adapters/camera-scanner.test.ts` (in-app browsers by user agent, DR-11)
- Manual: M-10

### SC-17

- Diagrams: class-domain, state-leadership, usecase-platform, class-design-app-contract, class-design-domain, class-design-protocol, class-design-session-uses, class-design-session, component-platform, sequence-action
- Mockups: sc-17-session-running, sc-17-session-running-desktop
- Integration (main): `tests/integration/leadership.test.ts` (SC-17: Every participant applies the actions in the leader's order; SC-17, K3: Every participant applies the actions in the leader's order, with 8 participants; SC-17, DR-03: actions proposed in a row by a participant are all applied, in their order)
- E2E: `leadership.feature`, `@SC-17`; `tests/e2e/criteria/k3-eight-participants.spec.ts` (SC-17, K3: Every participant applies the actions in the leader's order, with 8 participants)
- Unit: `packages/core/src/domain/session.test.ts` (SC-17: numbers an action after the last entry, in the current epoch, and applies it; SC-17: numbers actions in the order it receives them, and applies them in that order; SC-17: applies the leader's action entries in the order of their numbers, as the leader did); `packages/core/src/domain/replica.test.ts` (SC-17, DR-03: proposes under its next counter, one more for each, and keeps them in order; SC-17, DR-03: keeps its proposals until an entry numbers the pending one, the next one then pending; SC-17, DR-03: drops every kept proposal that its last numbered counter shows numbered; SC-17, DR-03: keeps its proposals through an entry that numbers an older action of its own; SC-17, DR-03: once the leader refuses the pending proposal, the next one is pending); `packages/core/src/session/followers.test.ts` (SC-17, SC-18: drops an Entry or an ActionRefused from a member that is not the leader it follows); `apps/test-app/src/index.test.ts` (SC-17: names an action's proposer by the participant's current display name)
- Manual: M-02

### SC-18

- Diagrams: class-domain, state-leadership, usecase-platform, class-design-app-contract, class-design-domain, class-design-session-uses, class-design-session, component-platform, sequence-action
- Mockups: none
- Integration (main): `tests/integration/leadership.test.ts` (SC-18, DR-03: An action that the app's rules refuse is applied by no participant, and the next one in a row by every participant)
- Unit: `packages/core/src/domain/session.test.ts` (SC-18: refuses an action that the app's rules refuse, and numbers nothing; SC-18: asks the app's rules with the session's state and members); `packages/core/src/domain/replica.test.ts` (SC-18: forgets its proposal when the leader refuses it, and raises actionRefused; SC-18: keeps its proposal when the refusal names another counter); `packages/core/src/session/followers.test.ts` (SC-17, SC-18: drops an Entry or an ActionRefused from a member that is not the leader it follows); `packages/core/src/session/leadership.test.ts` (SC-18, DR-17: the leader's own proposal that the app refuses, by its rules or while paused, is dropped, sent to no one, and its next one is numbered)

### SC-19

- Diagrams: class-domain, state-leadership, usecase-platform, class-design-domain-values, class-design-domain, class-design-ports, class-design-protocol, class-design-session-uses, class-design-session, component-platform, component-ports, sequence-failover
- Mockups: sc-17-session-running
- Integration (main): `tests/integration/leadership.test.ts` (failover step: SC-19: The participant with the highest seniority replaces a leader who goes silent; SC-19: a participant that still hears the leader keeps the new leader's `EpochStarted` aside, with the entries that its sender numbers meanwhile, and follows it when its own election starts, without a merge; leaving step: SC-19: The participant with the highest seniority replaces a leader who leaves)
- E2E: `leadership.feature`, `@SC-19` (K4)
- Unit: `packages/core/src/session/leadership.test.ts` (SC-19: no election before the leader has been silent for `SILENCE_TIMEOUT`, one then; SC-19, DR-07: an election under way ends when its leader is heard again and not away; SC-19: a follower that does not rank first waits `ELECTION_WAIT` for the first in rank, then ranks again without it; SC-19: a candidate skips the first in rank `ELECTION_WAIT` after its election started, though its former leader goes on sending `Heartbeat`s that name another leader; the new leader's `EpochStarted` leaves out a skipped candidate; SC-19: a kept `EpochStarted` whose sender is no longer heard is not followed: the device ranks; SC-19: the kept `EpochStarted` is the one with the highest epoch, then the sender with the higher seniority, and the entries that its sender numbers meanwhile are applied once the device follows it; SC-19: a source answers `EntriesRequest` with the `Entries` after the new leader's last entry when its log holds that entry; SC-19: a new leader sends `EntriesRequest` again when its route to the source changes, and gives up a source that does not answer within `ENTRIES_WAIT` for the next longest log acknowledged by a member still heard; SC-19: a new leader gives up at once a source that no route reaches, as it chooses its source or once the route to it is gone; SC-19: a new leader gives up a source whose page brings no new entry, for the next longest log acknowledged; SC-19, SC-29: a member that sent `Leave` is neither ranked nor named, and the new leader removes it once caught up); `packages/core/src/domain/session.test.ts` (SC-19: leads an epoch one higher than any it knows, and tells that the leader changed; SC-19: the new leader numbers in its epoch, which starts a new part of the epoch history; SC-19: follows the leader of a higher epoch; SC-19: holds a point that is its base, or one of its entries with the same number and entry epoch); `packages/core/src/domain/epoch.test.ts` (SC-19: is followed by the epoch one higher, which a new leader starts); `packages/core/src/domain/log-point.test.ts` (SC-19: ends a longer log with a later entry epoch, then with a higher number (Catching up)); `packages/core/src/domain/leadership.test.ts` (SC-19, SC-21: chooses the present participant with the highest seniority, the first in the members' order); `packages/core/src/testing/fake-network.test.ts` (drops a silenced device's messages both ways, those in flight included, while its links stay open (SC-19, SC-20); loses the chosen messages that one device sends another on their link, every type when none is chosen, while it stays open, until restore (SC-19, K4, DR-03)); `packages/core/src/session/leadership.test.ts` (SC-08, SC-19: a JoinRequest that reaches a new leader while it catches up is kept aside, then handled once it has caught up, after its own kept proposals and the ProposeAction that came first)
- Manual: M-03

### SC-20

- Diagrams: class-domain, state-leadership, class-design-domain-values, class-design-domain, class-design-ports, class-design-protocol, class-design-session-uses, class-design-session, component-platform, sequence-failover
- Mockups: none
- Integration (main): `tests/integration/leadership.test.ts` (SC-20: Messages from an older epoch are refused)
- Unit: `packages/core/src/domain/session.test.ts` (SC-20: applyEntry refuses an entry of an older epoch; SC-20: refuses an older epoch, and a sender of an older epoch; SC-20: refuses a snapshot from a sender of an older epoch); `packages/core/src/domain/epoch.test.ts` (SC-20: is older than an epoch of a higher number only); `packages/core/src/domain/replica.test.ts` (SC-20: a refusal from an older epoch is dropped); `packages/core/src/testing/fake-network.test.ts` (drops a silenced device's messages both ways, those in flight included, while its links stay open (SC-19, SC-20))

### SC-21

- Diagrams: class-domain, state-leadership, state-participant, class-design-domain-values, class-design-domain, class-design-ports, class-design-session-uses, class-design-session, component-platform, component-ports, sequence-failover
- Mockups: sc-17-session-running
- Integration (main): `tests/integration/leadership.test.ts` (SC-21: A reconnection counts as joining again for seniority)
- Unit: `packages/core/src/domain/leadership.test.ts` (SC-19, SC-21: chooses the present participant with the highest seniority, the first in the members' order, written in slice 4; SC-21: the member that comes back is last in the members' order, so the next in rank leads before it; SC-21, SC-27: each group ranks its own present members, and has a leader of its own)

### SC-22

- Diagrams: class-domain, state-participant, class-design-domain, class-design-mesh, class-design-ports, class-design-session-uses, class-design-session, component-platform, component-ports, sequence-reconnection
- Mockups: sc-17-session-running
- E2E (main): `disconnection.feature`, `@SC-22` (the harness closes Ben's links)
- Integration: `tests/integration/disconnection.test.ts` (SC-22: the other participants are told that a participant is disconnected)
- Unit: `packages/core/src/domain/replica.test.ts` (SC-22, DR-03: `adoptAfterResync` gives `actionsLost` only when the log holds an action of this device's own after the fork point, and keeps the proposals as `record` does); `packages/core/src/domain/session.test.ts` (SC-22, SC-26: numbers a participant-disconnected entry: the member keeps its place, disconnected, and a follower applies it alike); `packages/core/src/session/leadership.test.ts` (SC-22: the leader numbers `participant-disconnected` for a member silent for `SILENCE_TIMEOUT`, which keeps its place, and every member that applies it says so); `packages/core/src/session/resync.test.ts` (SC-22: a follower that misses entries keeps the later ones aside and sends `ResyncRequest`, one at a time; the leader answers with `Entries`, the next page, when its log holds the follower's last entry, and the follower applies them, then the entries kept aside; SC-22: `Entries` that leave the follower behind lead to another `ResyncRequest`, until the gap is filled; SC-22: a leader's `Heartbeat` beyond the follower's last entry sends `ResyncRequest`, again on the next one while no answer comes; SC-22: an entry after one refused as diverged is kept aside until the resync, not applied on the diverged log)

### SC-23

- Diagrams: state-participant, class-design-ports, class-design-session, component-platform, component-ports, sequence-reconnection
- Mockups: sc-23-disconnected
- E2E (main): `disconnection.feature`, `@SC-23` (`sc-23-disconnected`: its status, explanation, list and "Read a code"; an action tried twice is not kept, and "Paused until the connection is back" is announced again, a new text in the same region)
- Integration: `tests/integration/disconnection.test.ts` (DR-03, SC-23: a participant cut off long enough to number `participant-disconnected` alone, as the leader of its group of one, keeps its pending proposal and has it applied once after its return, with no "actions discarded"; SC-23, SC-24: in a session of two, both devices disconnected from each other, one shows its code through "Invite someone" in a full session and the other reads it: the reader comes back, keeps its place, both show the current app state, and the state ends on both devices; SC-23, SC-24: with three devices, a returner whose kept leader's link closes before its `EpochStarted` and `Snapshot` arrive abandons the merge, then comes back through the third device's code; SC-23, SC-24: a returner that receives the kept leader's `EpochStarted` but not its `Snapshot`, the kept leader then gone, abandons the merge at the kept leader's silence, before its election, starts an epoch of its own above the merge's and stays on `sc-23-disconnected`; SC-23, SC-24: Ben and Chloe each alone, Chloe reads Ben's code, nothing of the merge reaches Ben and Chloe's link closes: Ben reads Ana's code at once, which abandons the decided merge, and Ana and Ben end with one leader, both connected and the same list; SC-23, SC-24: a disconnected member of one session that reads the code of another session's participant (Read a code, the camera app) is refused with `otherSession`: it shows that failure, then `sc-23-disconnected` in its own session, its replica unchanged; the other session numbers nothing, and its participant's flow ends with `newcomerLinkClosed`)
- Unit: `packages/core/src/session/session-logic.test.ts` (SC-23: a member that hears no other member, its session having another, is disconnected, whatever `paused` says: its own participant with no status, every other disconnected, from the replica; the disconnections that its group of one numbers tell no status; the list is asserted once the device leads its own epoch; SC-23: on arrival, no message from before the state shows below its status: only those told since, a message that stays until dismissed aside; SC-23: an action tried meanwhile is not kept and gives "Paused until the connection is back", each time with a new message identifier; SC-23: one that started no epoch of its own, its leader itself, ends it once it hears another member again, with "Connected to the others again"; SC-23: a follower that started no epoch of its own, its page hidden, ends it once it follows its leader again; SC-23: a message from another member does not end it while the device leads an epoch of its own; SC-23: a newcomer admitted through its invitation, which it hears, ends it with "Dan joined the session", not "Connected to the others again"; SC-23, SC-24: a returner whose branch is discarded ends it at its merge `Snapshot`, with "Connected to the others again", which ends the QR handshake screens on both devices; SC-23, SC-24: in a session of two, the device whose branch is kept ends it at its own `EpochStarted`, the other at its merge `Snapshot`, each with "Connected to the others again"; SC-23: a member alone in its session is not disconnected)
- Unit: `packages/core/src/session/leadership.test.ts` (SC-23, SC-24: a leader whose merge, not decided yet, hears neither its returner nor the other group for `SILENCE_TIMEOUT` drops the merge, and answers the next returner without `busy`)
- Adapter: `apps/shell/src/i18n/localization.test.tsx` (I-14, SC-23: the status region of sc-17-session-running is the same node once sc-23-disconnected shows, and back; the region for the messages below it exists, empty, before its first message)

### SC-24

- Diagrams: class-domain, state-participant, usecase-platform, class-design-domain, class-design-ports, class-design-protocol, class-design-session-uses, class-design-session, component-platform, component-ports, sequence-merge, sequence-reconnection
- Mockups: sc-06-offer-shown, sc-07-answer-shown, sc-07-linking, sc-23-disconnected
- E2E (main): `disconnection.feature`, `@SC-24`
- Integration: `tests/integration/disconnection.test.ts` (SC-24: a disconnected participant resumes through a QR handshake with any participant: a link with every other member, the current app state, and the same display name everywhere; SC-23, SC-24: in a session of two, both devices disconnected from each other, one shows its code through "Invite someone" in a full session and the other reads it: the reader comes back, keeps its place, both show the current app state, and the state ends on both devices; SC-24: after the comeback the returner has a link with every other member, a pair whose forwarded handshake ended relayed before included; SC-24: a participant that comes back a second time, after a new disconnection, through the same kept leader: a new merge starts, and the session ends with one leader, the same list on every device, the returner last (three devices); SC-24: a participant that comes back a second time, after a new disconnection, through the same kept leader: a new merge starts, and the session ends with one leader and the same list on every device (two devices, each device reading the code each time); SC-23, SC-24: with three devices, a returner whose kept leader's link closes before its `EpochStarted` and `Snapshot` arrive abandons the merge, then comes back through the third device's code; SC-23, SC-24: a returner that receives the kept leader's `EpochStarted` but not its `Snapshot`, the kept leader then gone, abandons the merge; SC-23, SC-24: Ben and Chloe each alone, Chloe reads Ben's code, nothing of the merge reaches Ben and Chloe's link closes: Ben reads Ana's code at once, which abandons the decided merge; SC-23, SC-24: a disconnected member of one session that reads the code of another session's participant is refused with `otherSession`)
- Unit: `packages/core/src/domain/replica.test.ts` (SC-24, SC-25: with only membership entries after the fork point, discarded silently, or none, `adoptAfterMerge` keeps the proposals as `adoptAfterResync` does, with no `actionsDiscarded`); `packages/core/src/domain/session.test.ts` (SC-21, SC-24: numbers a participant-rejoined entry: the member moves to the end of the list, connected, its name and counter kept; SC-24: `summary` counts the followers given, with the epoch, leader, last sequence number, history and the members that left); `packages/core/src/session/forwarded-handshake.test.ts` (SC-24: offers to a returning member only once its participant-rejoined entry arrives); `packages/core/src/session/qr-handshake.test.ts` (SC-24: opens the camera view from a session's screen, where a member comes back through the code it reads; ignores an offer that cannot be read; SC-24: a device with a saved session that opens an offer answers it at once as a returner, with no display name step; SC-24: the QR handshake participant, a follower or the leader, answers a JoinRequest whose rejoin names another session with JoinRefused otherSession before it identifies the link, sends LinkState or relays anything on it; the returner’s flow goes to explained with otherSession, JOIN_RETRY stopped and the link closed, and Back to the session shows sc-23-disconnected); `packages/core/src/session/leadership.test.ts` (SC-24: the kept leader answers a `JoinRequest` whose `group` has the epoch, leader and `lastSequence` of the summary merged with the same `GroupSummary` and its `Snapshot` again; its record stays while the participant's `Heartbeat` shows a last entry before the merge's epoch, its `ResyncRequest` getting the merge `Snapshot` again, not `Entries`, and goes once that `Heartbeat` shows one in the merge's entry epoch: a `JoinRequest` then starts a new merge; SC-24: a `JoinRequest` whose `group` has the epoch and leader of the summary merged but another `lastSequence` starts a new merge; once the participant is numbered disconnected, its record is gone and its `ResyncRequest` is answered with `Entries`, as any follower's; SC-24: a returner decided against its own branch, its kept leader silent by every route without the merge `EpochStarted` and `Snapshot`, abandons the merge `SILENCE_TIMEOUT` after it last heard it, not before and before any election: `sc-23-disconnected` with `notLinkedAgain`, its own log kept, then an epoch of its own at least two above the higher epoch of the two summaries; SC-24: a returner that followed the merge's `EpochStarted` but lost its `Snapshot`, having sent `ResyncRequest`, abandons the merge once the kept leader is silent for `SILENCE_TIMEOUT`, before its election, the entries kept aside dropped, and starts an epoch above the merge's; SC-24: a leader decided against its own branch that still hears a follower of the kept group abandons by the kept leader's silence alone; SC-24: a returner decided against its own branch, with no merge `Snapshot` and its kept leader still heard, that starts a new QR handshake (Read a code, Invite someone, an offer opened) abandons the merge at once and starts an epoch of its own above the merge's, with no `notLinkedAgain` and its new handshake's screen kept, then or at the kept leader's silence; SC-23, SC-24: a leader whose merge, not decided yet, hears neither its returner nor the other group for `SILENCE_TIMEOUT` drops the merge, and answers the next returner without `busy`; SC-24: a returner abandons the merge at the silence of a kept leader that joined after it was cut off, heard from its summary alone, never taken for heard while it is silent; SC-24: a follower of the kept group that received only one of the two summaries ends its merge at the `EpochStarted` it follows, after which it starts its forwarded handshakes again; SC-24: a follower of the kept group whose leader's `EpochStarted` is lost ends its merge at its leader's `Heartbeat` in an epoch above the summaries', not at one in the summaries' epoch); `packages/core/src/protocol/codec.test.ts` (JoinRefused, another session (SC-24); SC-24: JoinRefused otherSession with a max); `packages/core/src/session/action-pipeline.test.ts` (SC-24, SC-28: a device that awaits its merge `Snapshot` keeps aside the kept leader's entry that follows its own log, which does not diverge, and applies it only once merged); `packages/core/src/session/resync.test.ts` (SC-24, SC-28: keeps the kept leader's entries aside and sends no `ResyncRequest` until its merge `Snapshot`; one whose merge `Snapshot` was lost sends `ResyncRequest` `JOIN_RETRY` after the decision, again after each such wait, and adopts the answering `Snapshot` as the merge's (`adoptAfterMerge`), then applies the entries that follow it; SC-24: a member drops a `Welcome` and a `Snapshot`, a merge's included, whose `session` is not its own, its replica unchanged); `packages/core/src/session/session-logic.test.ts` (SC-23, SC-24: a returner whose branch is discarded ends it at its merge `Snapshot`, with "Connected to the others again", which ends the QR handshake screens on both devices; SC-23, SC-24: in a session of two, the device whose branch is kept ends it at its own `EpochStarted`, the other at its merge `Snapshot`, each with "Connected to the others again")
- Adapter: `apps/shell/src/i18n/localization.test.tsx` (SC-24, SC-34: gives the `otherSession` failure its h1, page title, status, explanation, next action and primary action in English and French; SC-24, SC-34: gives the status `notLinkedAgain`, after an abandoned merge, in %s, with the warning icon)

### SC-25

- Diagrams: class-domain, state-participant, usecase-platform, class-design-domain, class-design-ports, class-design-protocol, class-design-session-uses, class-design-session, component-platform, component-ports, sequence-reconnection
- Mockups: sc-06-offer-shown, sc-23-disconnected
- E2E (main): `disconnection.feature`, `@SC-25` (the frame reloaded: links closed, record kept, K5; the device shows `sc-23-disconnected`, then comes back through Ana with the same participant identifier and the current app state)
- Integration: `tests/integration/disconnection.test.ts` (SC-25: the messages a participant sends after its page reload reach the others, having sent at most 256 before; SC-25: the messages a participant sends after its page reload reach the others, having sent more than 256 before, which passes with identifiers from 1 too; DR-03, SC-25: a participant whose page reloads with a pending proposal keeps it and has it applied once after its return, with no "actions discarded")
- Unit: `packages/core/src/session/qr-handshake.test.ts` (SC-25: SessionLogic, an offer opened by a device with a saved session: a device with a saved session that opens an offer’s link (`joinFromOffer`) sends a `JoinRequest` with `rejoin` and `group`, as "Read a code" does, not a newcomer’s, and comes back; another session’s offer gives `otherSession`, the record kept; after Leave, the same offer joins as a newcomer and replaces the record)
- Unit: `packages/core/src/session/session-logic.test.ts` (SC-25: a device resumed after a reload is disconnected at once, from its saved replica, and starts an epoch of its own before it numbers anything or sends a summary; SC-25: a device alone in its session resumes connected, in an epoch of its own; SC-25: if the save of its epoch is lost and the page reloads again, it starts the same epoch number once more)
- Unit: `packages/core/src/session/mesh-runner.test.ts` (SC-25: the first message identifier comes from the Random port, from 1 to 2^30, and two seeds start apart)
- Unit: `packages/core/src/testing/fake-network.test.ts` (SC-25, SC-30: closes every link of the device whose page reloads, on both ends, and no other device's; K5, SC-25: ends the page's timers and saves, and opens the device again on the same storage)
- Adapter: `apps/shell/src/adapters/indexed-db-storage.test.ts` (Storage contract; SC-25: keeps the record for the next page, which opens the database again)

### SC-26

- Diagrams: class-domain, state-participant, usecase-platform, class-design-domain, class-design-session, component-platform, sequence-reconnection
- Mockups: sc-12-refused-newcomer
- E2E (main): `disconnection.feature`, `@SC-26`
- Unit: `packages/core/src/domain/session.test.ts` (SC-12, SC-26: a disconnected participant still counts, as it keeps its place; SC-22, SC-26: numbers a participant-disconnected entry: the member keeps its place, disconnected, and a follower applies it alike)

### SC-27

- Diagrams: class-domain, state-leadership, state-participant, class-design-domain-values, class-design-ports, class-design-session-uses, class-design-session, component-platform, component-ports, sequence-network-split
- Mockups: sc-17-session-running
- Integration (main): `tests/integration/network-split.test.ts` (SC-27: Each group of a network split goes on with its own leader; SC-27: a direct link that stops carrying messages both ways without closing (`drop`): its two ends keep hearing each other through a relay, nobody is marked disconnected and no election starts; once it carries messages again, it is used again)
- Unit: `packages/core/src/session/mesh-runner.test.ts` (SC-27: a link to a member not away on which nothing arrived for `LINK_SILENCE` is left out of `LinkState` and of the routes, stays open and still carries messages to everyone; a message on it tells it again; a link to a member away stays told; SC-27: a quiet link that carries messages again is a link change, as a new link: the end on which it was quiet sends its `LinkState` again, its peer, whose `LinkState` names it again, sends its own again, the routes over it change (`routeChanged`), and a `LinkState` that changes nothing sends none); `packages/core/src/domain/leadership.test.ts` (SC-21, SC-27: each group ranks its own present members, and has a leader of its own)

### SC-28

- Diagrams: class-domain, state-leadership, state-participant, usecase-platform, class-design-domain-values, class-design-domain, class-design-ports, class-design-protocol, class-design-session-uses, class-design-session, component-platform, component-ports, sequence-merge, sequence-network-split
- Mockups: sc-17-session-running, sc-28-actions-discarded
- E2E (main): `network-split.feature`
- Integration: `tests/integration/leadership.test.ts` (SC-19, SC-28, K4: two candidates that start one epoch number at the `ELECTION_WAIT` boundary: one merge, whichever candidate it keeps; every participant follows one leader within 10 s of the old leader's last message; the other's participants are numbered `participant-rejoined` and moved last, and no action is lost); `tests/integration/network-split.test.ts` (SC-28: after a split, the links that stayed open carry messages again: each follower sends its leader `GroupSeen`, the leaders exchange their summaries, one merge keeps one branch and every device follows its leader; SC-28: after a split, the link between a follower of each group, which stayed open, carries messages again: each follower sends its leader `GroupSeen`, the leaders exchange their summaries, one merge keeps one branch and every device follows its leader; SC-28: the leader hidden and visible again before the new leader's `EpochStarted` reaches a waiting candidate, through a relay: the two groups that this makes merge (slice 4's implementation review, F4); SC-28: a participant that still hears its leader `SILENCE_TIMEOUT` after an `EpochStarted` that names it, kept aside, starts the merge of the two groups (`drop`), and before then, with four devices, no `Heartbeat` whose `leader` is that `EpochStarted`'s sender does, neither its own nor those of Dan, who already follows it; SC-28: a pair whose forwarded handshake ended relayed before the split links once the groups are linked again; SC-28, SC-12: an app of maximum 3, a session of two split, each group admitting a newcomer: once the groups are linked again, the other group's newcomer is refused, shows `fullAfterMerge` and has left, the three others follow one leader and show the kept branch's app state; SC-28: three groups of one, and three groups of which two have two members, meet at once over links that stayed open: they merge pair by pair, every merge decided on a pair, a third leader meeting a kept leader while it catches up and sending its summary again once its merge was dropped, and the session ends with one leader that every device follows; SC-28: a merge whose kept leader, a new leader still catching up, has a follower with a longer log: it catches up from that follower first, and the merge `Snapshot` that the other group gets holds the follower's entries; and, the kept leader silenced (`silence`) while it catches up, the other group abandons the merge `SILENCE_TIMEOUT` after its last message, keeps its own log and leads an epoch of its own above the merge's, the kept group's new leader catches up from its own branch only, and the groups merge by D-15, the follower's entries kept)
- Unit: `apps/shell/src/i18n/localization.test.tsx` (SC-28, SC-34: gives the `fullAfterMerge` failure, in %s, for an app of maximum %s, its h1, page title, status with the plural of the app's maximum, explanation, next action and primary action; SC-28, DR-03: in %s, `%s` stays above a newer message, with a warning icon and a Dismiss button after it that moves the focus to the h1; SC-28: with %s, the menu lists "Read a code" only when a participant is disconnected); `packages/core/src/domain/branches.test.ts` (SC-28, DR-15: Branches.chooseKeptBranch; SC-28, DR-15: Branches.forkPoint); `packages/core/src/domain/log-point.test.ts` (SC-28: is the same point only with the same number and entry epoch, its leader included; SC-28: starts a new log at sequence number 0, with epoch 1 and the creator); `packages/core/src/domain/replica.test.ts` (SC-28: a merge that discards this device's actions drops every kept proposal and gives `actionsDiscarded`, also when only proposals are kept, if its log holds an action entry after the fork point); `packages/core/src/domain/session.test.ts` (SC-28: `follow` takes no second leader of the epoch number followed; SC-28, DR-15: Session.mergeAdmission; SC-28: holds and applyEntry tell apart two entry epochs of one number with different leaders; SC-28: a new session's base has sequence number 0, epoch 1 and the creator; SC-28, DR-15: `summary` gives the last action entry of the log as `lastAction`, else the base's `baseLastAction` kept from the snapshot, none when neither; a session's snapshot carries its `/lastAction`; SC-24, SC-28: `summary` lists the members given in seniority order, each with its display name and `realAddress`, names its partner in `to`, with the epoch, leader, last sequence number, history and the members that left); `packages/core/src/protocol/codec.test.ts` (SC-28: entry epochs that name their leader; SC-24, SC-28: a returning participant and its group summary; SC-28: a `GroupSummary`'s `members`, each `{participant, displayName, realAddress}`, round trip in order; its `to`, present or none, round trips (Group summary); SC-28: refuses a `GroupSummary` with %s; SC-28: a `Heartbeat`'s `merging`, present or none, round trips; an `EpochStarted`'s `refused`, empty or up to 7, round trips; SC-28: a `GroupSeen` `{leader, epoch}` round trips; SC-28: refuses a `GroupSeen` %s); `packages/core/src/session/action-pipeline.test.ts` (SC-24, SC-28: a device that awaits its merge `Snapshot` keeps aside the kept leader's entry that follows its own log, which does not diverge, and applies it only once merged); `packages/core/src/session/leadership.test.ts` (SC-28: the entries held with a kept `EpochStarted` are 16 at most, later ones dropped, and resync fills their gap once the device follows its sender; DR-03: a source whose log does not hold the new leader's last entry answers its `EntriesRequest` with a `Snapshot`, which the new leader adopts, its kept proposals following the snapshot; SC-28: it tells the new leader that its actions were discarded when the entries it replaces hold one of them; SC-28: a member admitted in the other group during the split, which the kept replica does not hold, is numbered `participant-joined` after the `participant-rejoined` entries and the `participant-left` entries of the other summary's `left`, last in seniority, one that fits only once those members left joined too, a default name already used replaced by a new default; SC-28: with an app maximum that the merged group would exceed, the newest members to be joined are named in `EpochStarted`'s `refused`, neither in its `members` nor numbered; a refused member whose `EpochStarted` was lost (`drop`) gets it again on its `ResyncRequest`; a device accepts `refused` only from the kept leader of the merge it decided, not from another member; once refused it sends `Leave` to everyone, forgets the session, closes its links `LEAVE_GRACE` later and shows `fullAfterMerge`; SC-28: a member refused over the maximum whose kept leader vanishes before its `EpochStarted` reaches it abandons the merge with the others of its group and keeps its log; SC-28: an `EpochStarted` with the epoch number of the leader followed, from another leader, named or not, makes two groups meet, so that a follower that it did not name goes through the merge with its own leader (slice 4's implementation review, F12); SC-28: a leader's own summary lists itself and the connected members it hears, in seniority order, without the returner and without a member whose `Heartbeat` names another leader; the kept leader numbers `participant-rejoined` for each of the other summary's `members`, in that order, names both summaries' `members` once each in `EpochStarted`, and sends each of the other summary's `members` its merge `Snapshot`, a member of the other group that it does not hear included; SC-28: a participant in both summaries of a decided merge counts in the kept leader's own list only: named once in `EpochStarted`, no `participant-rejoined`, no merge `Snapshot`, no `mergedIn` record, never the source of the kept leader's catching up; that device follows the `EpochStarted` and awaits no merge `Snapshot`; a device in neither list awaits no merge `Snapshot` and starts an epoch of its own above the merge's at once, after which it meets the kept group as a group of one; SC-28: a device decided against its own branch, its kept leader silent before its merge `Snapshot`, drops another participant's `EpochStarted` meanwhile and, once it abandons, leads an epoch of its own above the merge's, naming itself and the members whose latest `Heartbeat` names it, itself alone if it followed another leader before the merge, whether or not it had followed the merge's `EpochStarted`; SC-28: a follower decided against its own branch that never followed the merge's `EpochStarted` and still hears its own leader keeps following it once the kept leader is silent, starts nothing, and follows that leader's new epoch, which names it, abandoning the merge at it should it come first; SC-28: a device decided against its own branch starts no election, its own leader silent or its `Heartbeat` naming the kept leader, which shows the merge's `EpochStarted` lost and is answered by the `JOIN_RETRY` `ResyncRequest`; SC-28: a new leader of the kept group takes no source among the members that the merge's `EpochStarted` named and its own leader's summary did not list, until a `Heartbeat` of the kept leader shows its last entry in the merge's epoch; SC-28: a kept leader whose own follower holds entries that it does not catches up from that follower before it numbers `participant-rejoined` or sends a merge `Snapshot`, so that the merge `Snapshot` holds them; meanwhile it drops a `JoinRequest` and a `ResyncRequest` from a member of the other summary, refuses another returner with `busy`, and keeps no `mergedIn` record; once caught up, the other group's next `ResyncRequest` gets its merge `Snapshot`; SC-28: a device in both summaries of a decided merge whose kept leader's `EpochStarted` is lost, that leader still heard, sends it `ResyncRequest` `JOIN_RETRY` after the decision, again after each such wait; the kept leader answers with that `EpochStarted` again, `to` set to that device, which follows it and ends its part of the merge; a `ResyncRequest` in the merge's epoch gets no `EpochStarted`; SC-28: a follower with no merge under way that hears a member following another leader sends its leader `GroupSeen` with that leader and epoch, and none once its leader's summary has started a merge; a leader drops a `GroupSeen` that names itself, and one whose named leader's last `Heartbeat` names this leader in its epoch; a device that does not lead drops a `GroupSeen`; SC-28: a leader drops a `GroupSeen` during another merge and one that names the leader and epoch of a summary in `mergedIn`; a merge that `GroupSeen` started is dropped `SILENCE_TIMEOUT` after its summary while the participant that it named is heard every second as a follower; with no merge under way, a follower keeps another leader's `GroupSummary` aside, so that its own leader's summary decides with both; SC-28: a follower sends its leader `GroupSeen` again `SILENCE_TIMEOUT` later while it still hears that group and no merge has started; a leader starts step 1 on a `GroupSeen` at once even while it catches up; a leader whose identifier is the larger starts nothing on it; SC-28, pairs: a leader's summary names its partner in `to` and its `Heartbeat` names it in `merging` until the merge ends; without a `JoinRequest`, only the leader with the smaller identifier starts, the other on a summary that names it; a leader drops a summary naming another leader, a third leader's during a merge, and starts no merge with a leader whose `Heartbeat` names another partner; a leader whose partner's summary or `Heartbeat` names another partner drops its merge and starts again once that leader names none; a follower decides only on its leader's latest summary and the partner's that names it; SC-28, pairs: without a `JoinRequest`, the leader with the larger identifier starts no merge on another leader's `Heartbeat`, and starts one on a summary that names it, with that summary's leader as its partner; SC-28: a leader's undecided merge lasts only on evidence of its partner: with its starting summary lost (`drop`), it drops the merge `SILENCE_TIMEOUT` after that summary and sends a new one once the partner names no other partner; a partner whose `Heartbeat` names it in `merging` keeps it, then frees it `SILENCE_TIMEOUT` after that last evidence, while another leader's `Heartbeat` and a participant's presence do not keep the merge; SC-28: a partner whose `Heartbeat` names another leader frees the leader's undecided merge `SILENCE_TIMEOUT` after its last evidence; SC-24: a merge that a returner's view started, its named leader silent, ends the same way though the returner is heard, after which the leader refuses no returner with `busy`, and the returner's `JOIN_RETRY`, going on until the merge's outcome, sends a `JoinRequest` with its own summary once it leads, its group then merged with the leader's; SC-28: a follower's merge started by its leader's summary ends undecided when its leader's `Heartbeat` names no partner in `merging`; after it, it sends `GroupSeen` again; SC-28: a follower's merge started by its leader's summary, with no `Heartbeat` of its leader naming no partner, ends undecided `SILENCE_TIMEOUT` after that summary without the partner's, after which it sends `GroupSeen` again; a later summary of the same leader, with other `members`, replaces the earlier, and the follower decides on it as its leader does); `packages/core/src/session/mesh-runner.test.ts` (SC-28: relays a `GroupSummary` on to everyone it reaches, as message protocol, Relays, lists it, so that a member with no direct link to its leader gets both summaries; SC-28: a member silent for `SILENCE_TIMEOUT` has the links it told forgotten, as if its `LinkState` listed none: its next message to everyone is passed on to each participant that this device has a link with, and no route goes through it, until its next `LinkState` tells its links again); `packages/core/src/session/resync.test.ts` (SC-28, DR-03: a `Snapshot` that replaces entries holding an action of the follower's own tells it that its last actions were lost (`actionsLost`, dismissible), and one that replaces none does not; SC-28, DR-03: `dismissMessage` removes a message that stays until dismissed, by its identifier, and leaves the others; an identifier shown by no message changes nothing; SC-24, SC-28: keeps the kept leader's entries aside and sends no `ResyncRequest` until its merge `Snapshot`; one whose merge `Snapshot` was lost sends `ResyncRequest` `JOIN_RETRY` after the decision, again after each such wait, and adopts the answering `Snapshot` as the merge's (`adoptAfterMerge`), then applies the entries that follow it; SC-28: a leader with no record of a merge with a member that its replica lists as disconnected drops its `ResyncRequest` rather than answer with a `Snapshot`, which a device waiting for a merge `Snapshot` would take as the merge's; a connected member's gets its `Snapshot`); `packages/ui-kit/src/status-message.test.tsx` (SC-28, DR-03: a message that stays until dismissed has a button named by its label, after the status p and outside it, which dismisses it; SC-28: the status region stays the same node when its message becomes dismissible, and back)

### SC-29

- Diagrams: class-domain, state-participant, state-session, usecase-platform, class-design-domain, class-design-ports, class-design-session-uses, class-design-session, component-platform, sequence-leave
- Mockups: sc-17-session-running
- E2E (main): `leaving.feature`, `@SC-29`
- Integration: `tests/integration/leaving.test.ts` (SC-29: A participant leaves and the others go on)
- Unit: `packages/core/src/session/leadership.test.ts` (SC-29: a participant that leaves sends `Leave` to everyone, closes its links `LEAVE_GRACE` later, and shows the home screen, its record keeping only the language and the sound and vibration choice; SC-19, SC-29: a member that sent `Leave` is neither ranked nor named, and the new leader removes it once caught up; SC-29: a device that left and joins a session next keeps no role, election, catching up or kept proposal from the first); `packages/core/src/session/mesh-runner.test.ts` (SC-29: forgets the members of a session LEAVE_GRACE after leaving it, so that a device that joins it again holds no member away whose Back it missed; SC-29: closes the links of the session it left at once when it joins another within LEAVE_GRACE, and keeps the new links after it; SC-29: closes the links of the session it left at once when it creates another within LEAVE_GRACE); `packages/core/src/session/forwarded-handshake.test.ts` (SC-29: a device that leaves ends its forwarded handshakes, whose links never open afterwards, and a QR flow under way; SC-08, SC-29: the answerer keeps the handshake of a newcomer that is not yet a member, and drops that of a member that left); `packages/core/src/domain/session.test.ts` (SC-29: numbers a participant-left entry after the last one, in the current epoch, which removes the member and tells that it left; SC-29: a follower applies the leader's participant-left entry as the leader did); `packages/core/src/protocol/codec.test.ts` (SC-29: encodes the leader's participant-left entry, and gives it as a domain value); `apps/test-app/src/index.test.ts` (SC-29: names a proposer who left by the display name that the action carries); `tests/e2e/rules/harness/adr-0012-test-app-list.spec.ts` ("ADR-0012: the test app's list still names a proposer who left", on the harness in Chromium: Ben proposes, leaves, and Ana's list still shows "Action by Ben")
- Adapter: `packages/ui-kit/src/status-message.test.tsx` (SC-29: shows a broken-link icon for a participant who left, skipped by assistive technologies)

### SC-30

- Diagrams: class-domain, state-session, usecase-platform, class-design-domain, class-design-ports, class-design-session, component-platform, sequence-leave
- Mockups: sc-32-home, sc-17-session-running
- E2E (main): `leaving.feature`, `@SC-30` (Ana's frame reloaded after she left: the home screen, no session resumed)

### SC-31

- Diagrams: usecase-platform, component-platform, component-ports
- Mockups: sc-32-home, sc-06-offer-shown
- Manual (main): M-04 (K6, AS-03, AS-06)
- E2E, shipped: `tests/e2e/shipped/offline.spec.ts` (SC-31: Qrew works without Internet access after one online visit; K6, ADR-0019, ADR-0029: once cached, Qrew reloads offline and creates a session with the first registered app; Chromium)
- Static: `scripts/check-precache.mjs` (Build job)

### SC-32

- Diagrams: class-domain, usecase-platform, class-design-domain-values, class-design-ports, class-design-session, component-platform
- Mockups: sc-32-home
- E2E (main): `languages.feature` (the device frame's preferred languages per example)
- Unit: `apps/shell/src/i18n/language.test.ts` (I-04); `packages/core/src/session/session-logic.test.ts` (SC-32: gives no language until one is chosen, so that the browser is followed)

### SC-33

- Diagrams: class-domain, usecase-platform, class-design-domain-values, class-design-ports, class-design-session, component-platform, class-design-app-contract
- Mockups: sc-32-home
- E2E (main): `languages.feature` (no page reload, ADR-0017)
- Unit: `packages/core/src/session/session-logic.test.ts` (SC-33: the chosen language saved, and given again by the Session API after a reload; SC-33: keeps the language on every screen, and the session in the record)
- Adapter: `apps/shell/src/i18n/localization.test.tsx` (SC-33: gives a registered app's view the same language, from the app's own catalogs)

### SC-34

- Diagrams: class-domain, usecase-platform, class-design-app-contract, class-design-domain-values, class-design-protocol, class-design-session, component-platform
- Mockups: sc-17-session-running, sc-17-session-running-desktop
- E2E (main): `languages.feature`, `@SC-34` (each device's browser languages; the app's texts and the joining message)

### SC-35

- Diagrams: class-domain, state-session, usecase-platform, class-design-app-contract, class-design-domain, class-design-session-uses, class-design-session, component-platform
- Mockups: none
- Integration (main): `tests/integration/app-contract.test.ts` (the test app records the events: SC-35: The app is told when a participant joins; SC-35: The app is told when a participant leaves; SC-35: The app is told when a participant is disconnected, and a disconnected device's group of one tells its own app of the others' disconnection, which its app view shows through the replica's app state)
- Unit: `packages/core/src/session/app-adapter.test.ts` (SC-35: tells the app %s as %s, the participant and the participants as the app sees them, with opaque identifiers; SC-35: a domain event that is no participant change leaves the state as it is), `packages/core/src/domain/session.test.ts` (SC-35: once the app has started, each membership entry tells the app its kind, the participant as it was before the entry and the members after it; the join that starts the app gives initialState only), `apps/test-app/src/index.test.ts` (SC-35: records each participant event it is told, its kind and its participant identifier, in order, its actions kept)

### SC-36

- Diagrams: class-design-ports, class-design-session-uses, class-design-session, component-platform, component-ports
- Mockups: sc-04-display-name, sc-07-scanning, sc-07-answer-shown, sc-07-scanning-desktop
- E2E (main): `accessibility.feature`, `@SC-36` (FakeCamera frames; the status regions, the focus kept; FakeFeedback calls; "Code read." on the next screen)
- Unit: `packages/core/src/session/scan-guidance.test.ts` (SC-36, DR-05); `packages/core/src/session/qr-handshake.test.ts` (DR-05, SC-36: SessionLogic, the scan guidance)
- Adapter: `apps/shell/src/adapters/camera-scanner.test.ts` (recorded frames)
- Manual: M-11

### SC-37

- Diagrams: class-design-session, component-platform
- Mockups: sc-17-session-running, sc-23-disconnected, sc-17-session-running-desktop
- E2E (main): `accessibility.feature` (a status message; focus unchanged)
- Manual: M-11

## Mockup states

Each mockup state gets at least one axe-core check, with K10's tags, in the
end-to-end scenarios that reach it. Desktop states run in the Playwright
project `desktop` (Chromium, every frame 1280 × 800). The column names the
scenarios whose own steps reach and check the state; the scenarios that join
through the shared joining step reach the QR states too.

| Mockup state                         | Reached end to end by                                                              | Project                   | Status  |
| ------------------------------------ | ---------------------------------------------------------------------------------- | ------------------------- | ------- |
| `sc-32-home`                         | SC-01, SC-02, SC-07, SC-30, SC-32, SC-33                                           | Chromium, Firefox, WebKit | written |
| `sc-04-display-name`                 | SC-01, SC-04, SC-05, SC-07, SC-36                                                  | Chromium, Firefox, WebKit | written |
| `sc-02-waiting`                      | SC-02, SC-03                                                                       | Chromium, Firefox, WebKit | written |
| `sc-06-camera-starting`              | SC-06, SC-11                                                                       | Chromium, Firefox, WebKit | written |
| `sc-06-offer-shown`                  | SC-06, SC-07, SC-10, SC-11, SC-24, SC-25, SC-36                                    | Chromium, Firefox, WebKit | written |
| `sc-07-scanning`                     | SC-07, SC-10, SC-11, SC-36                                                         | Chromium, Firefox, WebKit | written |
| `sc-07-answer-shown`                 | SC-07, SC-10, SC-11, SC-24, SC-36                                                  | Chromium, Firefox, WebKit | written |
| `sc-07-linking`                      | SC-07, SC-10, SC-11, SC-24, SC-36                                                  | Chromium, Firefox, WebKit | written |
| `sc-10-swap-offered-newcomer`        | SC-11 (SC-10 reaches it in the unit tests)                                         | Chromium, Firefox, WebKit | written |
| `sc-10-swap-offered-participant`     | SC-10, SC-11                                                                       | Chromium, Firefox, WebKit | written |
| `sc-10-swap-offered-answer-shown`    | SC-10 (the status of `sc-07-answer-shown` changes: its `data-screen` stays)        | Chromium, Firefox, WebKit | written |
| `sc-11-fresh-offer-shown`            | SC-11                                                                              | Chromium, Firefox, WebKit | written |
| `sc-14-handshake-failure`            | SC-14, SC-16                                                                       | Chromium, Firefox, WebKit | written |
| `sc-15-network-failure`              | SC-15                                                                              | Chromium, Firefox, WebKit | written |
| `sc-15-network-failure-answer-shown` | SC-15 (the status of `sc-07-answer-shown` changes: its `data-screen` stays)        | Chromium, Firefox, WebKit | written |
| `sc-12-refused-newcomer`             | SC-12, SC-26                                                                       | Chromium, Firefox, WebKit | written |
| `sc-13-versions-newcomer`            | SC-13                                                                              | Chromium, Firefox, WebKit | written |
| `sc-13-versions-participant`         | SC-13                                                                              | Chromium, Firefox, WebKit | written |
| `sc-17-session-running`              | SC-01, SC-03, SC-04, SC-05, SC-17, SC-19, SC-22, SC-28, SC-29, SC-30, SC-34, SC-37 | Chromium, Firefox, WebKit | written |
| `sc-23-disconnected`                 | SC-23, SC-24, SC-25, SC-37                                                         | Chromium, Firefox, WebKit | written |
| `sc-28-actions-discarded`            | SC-28                                                                              | Chromium, Firefox, WebKit | written |
| `sc-17-session-running-desktop`      | SC-01, SC-17, SC-34, SC-37                                                         | `desktop`                 | written |
| `sc-06-offer-shown-desktop`          | SC-06, SC-07, SC-36                                                                | `desktop`                 | written |
| `sc-07-scanning-desktop`             | SC-07, SC-36                                                                       | `desktop`                 | written |

## Success criteria

| Criterion | Check the framing states                                       | Level and how                                                                                                                                                                                | Tests                                                                                                                                                                                                 | Status  |
| --------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| K1        | Manual test                                                    | Manual: timed first session on two phones                                                                                                                                                    | M-01                                                                                                                                                                                                  | planned |
| [K2](#k2) | End-to-end test                                                | E2E, shipped (Chromium): every request goes to Qrew's origin and every `RTCPeerConnection` has no ICE server, while the camera scans (ADR-0014); locally and on the deployed site (ADR-0020) | `tests/e2e/shipped/k2-own-origin.spec.ts`                                                                                                                                                             | written |
| [K3](#k3) | End-to-end test with a fake transport; manual test             | E2E: SC-17 with 8 participants in the harness; integration with 8 devices; manual with 4 devices on 3 browsers                                                                               | `tests/e2e/criteria/k3-eight-participants.spec.ts`; `tests/integration/leadership.test.ts`; M-02                                                                                                      | written |
| [K4](#k4) | End-to-end test with a fake transport; manual test             | E2E: SC-19 in the harness, FakeClock; integration; manual                                                                                                                                    | SC-19 row; `tests/integration/leadership.test.ts`; `packages/core/src/session/leadership.test.ts`, the fourth at the design's worst case, 9 s; `packages/core/src/testing/fake-network.test.ts`; M-03 | written |
| K5        | End-to-end test                                                | E2E: SC-25 in the harness, the device's frame reloaded                                                                                                                                       | SC-25 row                                                                                                                                                                                             | written |
| [K6](#k6) | Manual test                                                    | Manual in airplane mode with Wi-Fi on; E2E, shipped: the offline reload                                                                                                                      | M-04; `tests/e2e/shipped/offline.spec.ts`                                                                                                                                                             | written |
| K7        | Checked in the pull request                                    | Review of the second tiny app's pull request                                                                                                                                                 | Pull request review                                                                                                                                                                                   | planned |
| K8        | End-to-end and manual tests                                    | In the tic-tac-toe app's strategy                                                                                                                                                            | `docs/apps/tictactoe/05-testing/`                                                                                                                                                                     | planned |
| K9        | CI check                                                       | Static: the catalog script, `tsc` and Oxlint's `react/jsx-no-literals` (no text outside the catalogs); E2E: SC-32 to SC-34                                                                   | `scripts/check-catalogs.mjs`; Type check and Lint jobs; SC-32 to SC-34 rows                                                                                                                           | written |
| K10       | axe-core in end-to-end tests; manual check before each release | E2E: axe-core with exactly K10's tags at every [mockup state](#mockup-states); manual: M-11                                                                                                  | Harness step hook (`tests/e2e/steps/accessibility.steps.ts`), incomplete results attached to the CI report; M-11                                                                                      | written |

### K2

- Tests: `tests/e2e/shipped/k2-own-origin.spec.ts` (K2, D-14, ADR-0014: every request goes to its origin and no link has an ICE server, while the camera scans; Chromium's fake camera films `tests/e2e/shipped/fixtures/code.mjpeg`)

### K3

- Tests:
  - `tests/e2e/criteria/k3-eight-participants.spec.ts` (SC-17, K3: Every participant applies the actions in the leader's order, with 8 participants)
  - `tests/integration/leadership.test.ts` (SC-17, K3: Every participant applies the actions in the leader's order, with 8 participants)
  - M-02

### K4

- Tests:
  - SC-19 row
  - `tests/integration/leadership.test.ts` (K4: a new leader within 10 s of the leader going silent, and not before `SILENCE_TIMEOUT` after the leader's last message; K4: a candidate that does not start its epoch is skipped after `ELECTION_WAIT`, and the new leader comes within 10 s; K4: a new leader whose `EntriesRequest` gets no answer within `ENTRIES_WAIT`, its source silent, goes on with its own log, numbers the next action within 10 s, and the participants still heard apply it; K4: a skipped candidate and an unanswered `EntriesRequest`: the new leader numbers within 10 s; K4: a new leader that catches up more than 16 entries, page after page, then numbers)
  - `packages/core/src/session/leadership.test.ts` (K4: a source whose route changes without closing, a link becoming quiet then carrying again, is given up `ENTRIES_WAIT` after the first request for each page), the fourth at the design's worst case, 9 s
  - `packages/core/src/testing/fake-network.test.ts` (loses the chosen messages that one device sends another on their link, every type when none is chosen, while it stays open, until restore (SC-19, K4, DR-03))
  - M-03

### K6

- Tests:
  - M-04
  - `tests/e2e/shipped/offline.spec.ts` (K6, ADR-0019, ADR-0029: once cached, Qrew reloads offline and creates a session with the first registered app)

## Rules, decisions and requirements

Design rules, protocol statements, framing decisions and constraints, ADR
Confirmation items and requirements entries that ask for a test or a check. A
framing constraint has a row when no other row checks it; the strategy's
[framing constraints](README.md#framing-constraints) section names the rows
that check the others, and those that need no test.

| ID                                                                   | Source                                                | Level                              | Test                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Status  |
| -------------------------------------------------------------------- | ----------------------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| [DR-01](#dr-01)                                                      | Design                                                | Unit; E2E                          | `packages/core/src/session/qr-handshake.test.ts`; SC-06, SC-11                                                                                                                                                                                                                                                                                                                                                                                                              | written |
| [DR-02](#dr-02)                                                      | Design; requirements (not covered by scenarios)       | Unit; adapter; integration; manual | `packages/core/src/domain/forwarded-handshake.test.ts`; `packages/core/src/session/forwarded-handshake.test.ts`; `packages/core/src/domain/session.test.ts`; `packages/core/src/session/session-logic.test.ts`; `packages/core/src/testing/contracts/transport.contract.ts`; `packages/core/src/testing/fake-network.test.ts`; `apps/shell/src/adapters/web-rtc-transport.test.ts`; `tests/integration/joining.test.ts`; M-09                                               | planned |
| [DR-03](#dr-03)                                                      | Design; requirements (not covered by scenarios)       | Unit; integration                  | `packages/core/src/domain/replica.test.ts`; `packages/core/src/domain/session.test.ts`; `packages/core/src/protocol/codec.test.ts`; `packages/core/src/session/leadership.test.ts`; `packages/core/src/session/mesh-runner.test.ts`; `packages/core/src/session/resync.test.ts`; `tests/integration/disconnection.test.ts`; `tests/integration/leadership.test.ts`; `packages/core/src/testing/fake-network.test.ts`; `packages/core/src/protocol/replica-encoding.test.ts` | written |
| [DR-04](#dr-04)                                                      | Design; requirements (not covered by scenarios)       | Unit; adapter; manual              | `packages/core/src/session/qr-handshake.test.ts`; `packages/core/src/session/wake-lock.test.ts`; `packages/core/src/testing/contracts/transport.contract.ts`; M-13; M-14                                                                                                                                                                                                                                                                                                    | written |
| [DR-05](#dr-05)                                                      | Design; ADR-0014                                      | Unit; E2E; adapter; manual         | `packages/core/src/session/scan-guidance.test.ts`; `packages/core/src/session/qr-handshake.test.ts`; SC-36; `camera-scanner.test.ts`; M-05                                                                                                                                                                                                                                                                                                                                  | written |
| [DR-06](#dr-06)                                                      | Design                                                | Unit                               | `packages/core/src/session/wake-lock.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                               | written |
| [DR-07](#dr-07)                                                      | Design; protocol (timings tuned in Step 6)            | Unit; integration; manual          | `packages/core/src/session/leadership.test.ts`; `packages/core/src/session/mesh-runner.test.ts`; `tests/integration/leadership.test.ts`; M-03                                                                                                                                                                                                                                                                                                                               | written |
| [DR-08](#dr-08)                                                      | Design; protocol; ADR-0016                            | Unit; manual                       | `packages/core/src/protocol/connection-data.test.ts` on `packages/core/src/protocol/fixtures/`; M-14 records the fixtures                                                                                                                                                                                                                                                                                                                                                   | planned |
| [DR-09](#dr-09)                                                      | Design; protocol                                      | Unit; E2E; E2E, shipped            | `packages/core/src/protocol/connection-data.test.ts`; SC-13; `tests/e2e/shipped/update.spec.ts`                                                                                                                                                                                                                                                                                                                                                                             | written |
| [DR-10](#dr-10)                                                      | Design                                                | Unit; adapter; integration         | `apps/shell/src/adapters/indexed-db-storage.test.ts`; `packages/core/src/protocol/replica-encoding.test.ts`; `packages/core/src/session/session-logic.test.ts`; `packages/core/src/session/storage.test.ts`; `tests/integration/disconnection.test.ts`                                                                                                                                                                                                                      | written |
| [DR-11](#dr-11)                                                      | Design                                                | Adapter; manual                    | `camera-scanner.test.ts`; M-10                                                                                                                                                                                                                                                                                                                                                                                                                                              | written |
| [DR-12](#dr-12)                                                      | Design; ADR-0014                                      | Adapter                            | `apps/shell/src/adapters/camera-scanner.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                            | written |
| [DR-13](#dr-13)                                                      | Design; ADRs 0011, 0021, 0024                         | Static                             | `depcruise` in the Lint job (`.dependency-cruiser.cjs`); `scripts/check-dependency-rules.mjs`                                                                                                                                                                                                                                                                                                                                                                               | written |
| [DR-14](#dr-14)                                                      | Design; ADR-0017                                      | Adapter; static                    | `apps/shell/src/i18n/localization.test.tsx`; `scripts/check-react-aria-locales.mjs`, in the build                                                                                                                                                                                                                                                                                                                                                                           | written |
| [DR-15](#dr-15)                                                      | Design; D-15                                          | Unit; integration; E2E             | `packages/core/src/domain/branches.test.ts`; `packages/core/src/domain/session.test.ts`; `packages/core/src/protocol/replica-encoding.test.ts`; `tests/integration/network-split.test.ts`; SC-28's end-to-end test                                                                                                                                                                                                                                                          | written |
| [DR-16](#dr-16)                                                      | Design; protocol                                      | Unit                               | `packages/core/src/session/identity.test.ts`; `packages/core/src/protocol/replica-encoding.test.ts`; `packages/core/src/protocol/codec.test.ts`; `packages/core/src/session/qr-handshake.test.ts`                                                                                                                                                                                                                                                                           | written |
| [DR-17](#dr-17)                                                      | Design; D-16; requirements (not covered by scenarios) | Unit; integration; E2E             | `packages/core/src/domain/replica.test.ts`; `packages/core/src/domain/session.test.ts`; `packages/core/src/session/leadership.test.ts`; `tests/integration/network-split.test.ts`; `tests/e2e/rules/harness/dr-17-paused-group.spec.ts`                                                                                                                                                                                                                                     | written |
| [Protocol: Transport and encoding](#protocol-transport-and-encoding) | Protocol, transport and encoding                      | Unit                               | `packages/core/src/protocol/codec.test.ts`; `packages/core/src/session/mesh-runner.test.ts`                                                                                                                                                                                                                                                                                                                                                                                 | written |
| [Protocol: Constants](#protocol-constants)                           | Message protocol, limits                              | Unit                               | `packages/core/src/protocol/codec.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                  | written |
| [C4](#c4)                                                            | Framing constraint                                    | E2E, shipped (deployed site)       | `tests/e2e/shipped/deployed-https.spec.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                  | written |
| [D-10](#d-10)                                                        | Framing decision (to check in Step 6)                 | Manual                             | M-14; M-01                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | planned |
| [D-14](#d-14)                                                        | Framing decision                                      | E2E, shipped; adapter              | K2 test; `web-rtc-transport.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                        | written |
| [ADR-0002](#adr-0002)                                                | Confirmation                                          | Static                             | CI jobs `setup-node`; `package.json`, `.npmrc`                                                                                                                                                                                                                                                                                                                                                                                                                              | written |
| [ADR-0003](#adr-0003)                                                | Confirmation                                          | Static                             | Format job                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | written |
| [ADR-0003 (consequences)](#adr-0003-consequences)                    | Consequences                                          | Static                             | `depcruise`; `scripts/check-dependency-rules.mjs`                                                                                                                                                                                                                                                                                                                                                                                                                           | written |
| [ADR-0004](#adr-0004)                                                | Confirmation                                          | Static                             | Format job                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | written |
| [ADR-0005](#adr-0005)                                                | Confirmation                                          | CI                                 | `.github/workflows/ci.yml`                                                                                                                                                                                                                                                                                                                                                                                                                                                  | written |
| [ADR-0006](#adr-0006)                                                | Confirmation                                          | Static                             | Diagrams job                                                                                                                                                                                                                                                                                                                                                                                                                                                                | written |
| [ADR-0007](#adr-0007)                                                | Confirmation                                          | Static                             | Diagrams job                                                                                                                                                                                                                                                                                                                                                                                                                                                                | written |
| [ADR-0009](#adr-0009)                                                | Confirmation                                          | CI                                 | Verify actions lockfile job                                                                                                                                                                                                                                                                                                                                                                                                                                                 | written |
| [ADR-0010](#adr-0010)                                                | Confirmation                                          | E2E                                | K4, K5 rows                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | written |
| [ADR-0012](#adr-0012)                                                | Confirmation                                          | E2E; review                        | K10 row; `tests/e2e/rules/adr-0012-focus-visible.spec.ts`; `tests/e2e/rules/harness/adr-0012-test-app-list.spec.ts`; Step 6 UI review                                                                                                                                                                                                                                                                                                                                       | written |
| [ADR-0013](#adr-0013)                                                | Confirmation                                          | Review                             | Implementation review of the walking skeleton, no component with runtime styling (`docs/reviews/platform-06-implementation-walking-skeleton.md`)                                                                                                                                                                                                                                                                                                                            | written |
| [ADR-0014](#adr-0014)                                                | Confirmation                                          | E2E, shipped; adapter; manual      | K2 test; `camera-scanner.test.ts`; M-05                                                                                                                                                                                                                                                                                                                                                                                                                                     | written |
| [ADR-0015](#adr-0015)                                                | Confirmation                                          | Adapter                            | `packages/ui-kit/src/qr-code.test.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                      | written |
| [ADR-0016](#adr-0016)                                                | Confirmation                                          | Unit; E2E, shipped; manual         | `connection-data.test.ts`; `tests/e2e/shipped/real-link.spec.ts`; M-14                                                                                                                                                                                                                                                                                                                                                                                                      | planned |
| [ADR-0017](#adr-0017)                                                | Confirmation                                          | Static; E2E                        | Type check job; `scripts/check-catalogs.mjs`; `tests/e2e/rules/harness/adr-0017-language-keeps-links.spec.ts`                                                                                                                                                                                                                                                                                                                                                               | written |
| [ADR-0018](#adr-0018)                                                | Confirmation                                          | Static                             | Build job; Deployment job (its build step and the deployed URL, in the run's log), then the deployed site's checks (K2, C4)                                                                                                                                                                                                                                                                                                                                                 | written |
| [ADR-0019](#adr-0019)                                                | Confirmation                                          | Static; E2E, shipped; manual       | `scripts/check-precache.mjs`; `tests/e2e/shipped/offline.spec.ts`; M-04                                                                                                                                                                                                                                                                                                                                                                                                     | written |
| [ADR-0020](#adr-0020)                                                | Confirmation                                          | CI; E2E, shipped (deployed site)   | Deployment job of `.github/workflows/ci.yml`; K2 and C4 tests (project `deployed`)                                                                                                                                                                                                                                                                                                                                                                                          | written |
| [ADR-0021](#adr-0021)                                                | Confirmation                                          | Static                             | DR-13 row                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | written |
| [ADR-0022](#adr-0022)                                                | Confirmation                                          | Static                             | Type check job                                                                                                                                                                                                                                                                                                                                                                                                                                                              | written |
| [ADR-0023](#adr-0023)                                                | Confirmation                                          | Static                             | Lint job                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | written |
| [ADR-0024](#adr-0024)                                                | Confirmation                                          | Static                             | Lint job; `scripts/check-dependency-rules.mjs`                                                                                                                                                                                                                                                                                                                                                                                                                              | written |
| [ADR-0025](#adr-0025)                                                | Confirmation                                          | Unit; adapter; integration         | Unit and integration tests job                                                                                                                                                                                                                                                                                                                                                                                                                                              | written |
| [ADR-0026](#adr-0026)                                                | Confirmation                                          | E2E                                | End-to-end jobs (one per engine); job "Checks on the deployed site (K2, C4)", project `deployed`                                                                                                                                                                                                                                                                                                                                                                            | written |
| [ADR-0027](#adr-0027)                                                | Confirmation                                          | E2E                                | End-to-end tests jobs; `scripts/check-traceability.mjs`                                                                                                                                                                                                                                                                                                                                                                                                                     | written |
| [ADR-0028](#adr-0028)                                                | Confirmation                                          | E2E                                | K10 row                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | written |
| [ADR-0029](#adr-0029)                                                | Confirmation                                          | E2E, shipped; static               | `tests/e2e/shipped/offline.spec.ts`; dependency-cruiser rules (DR-13 row)                                                                                                                                                                                                                                                                                                                                                                                                   | written |
| [ADR-0030](#adr-0030)                                                | Confirmation                                          | Static                             | `scripts/check-dependency-rules.mjs`; `depcruise`                                                                                                                                                                                                                                                                                                                                                                                                                           | written |
| [I-03](#i-03)                                                        | Requirements interpretation                           | Unit; E2E                          | `packages/core/src/session/session-logic.test.ts`; `packages/core/src/domain/display-names.test.ts`; E2E: SC-01 through `sc-04-display-name`                                                                                                                                                                                                                                                                                                                                | written |
| [I-14](#i-14)                                                        | Requirements interpretation                           | E2E                                | Harness screen checks (`tests/e2e/steps/screen-checks.ts`), run by the step hook (`accessibility.steps.ts`) and by a step that reaches a screen within it                                                                                                                                                                                                                                                                                                                   | written |
| [K7](#k7)                                                            | Requirements (not covered by scenarios)               | Review                             | K7 row                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | planned |

### DR-01

- What is checked: The offer is created only after the camera started, on both sides of a role swap
- Test:
  - `packages/core/src/session/qr-handshake.test.ts`
  - SC-06, SC-11

### DR-02

- What is checked: The device that publishes a local address offers in a forwarded handshake; ties go to the smaller identifier; the pair is offered once, and if the link does not open neither offers again until one of them comes back or their groups are linked again; each device learns whether it publishes one from a throwaway offer that opens no link, the creator when it creates the session, a newcomer when it joins. Stays planned until the adapter test reads M-14's offers
- Test:
  - `packages/core/src/domain/forwarded-handshake.test.ts` (DR-02: the device that publishes a real address offers; DR-02: if both publish one, the smaller participant identifier offers; DR-02: if neither publishes one, the smaller participant identifier offers)
  - `packages/core/src/session/forwarded-handshake.test.ts` (DR-02: the creator learns it from a throwaway offer when it creates the session; DR-02: a newcomer learns it from a throwaway offer when it joins, never from its answer, and tells the others; the four SC-08, DR-02 tests of the SC-08 row; DR-02: offers once only to a member whose forwarded handshake ended relayed, its link closed leaving the entry; DR-02: a forwarded link that opened and then closes ends its entry, and the offerer offers again while a route reaches the member; planned with slice 5: an offer from a member whose forwarded handshake ended relayed or refused replaces that handshake; "DR-02: a `Snapshot` that answers a `ResyncRequest` leaves a relayed or refused handshake as it is")
  - `packages/core/src/domain/session.test.ts` (DR-02: keeps whether the newcomer publishes its real address)
  - `packages/core/src/session/session-logic.test.ts` (DR-02: creates no session when the creator cancels before its throwaway offer is read)
  - `packages/core/src/testing/contracts/transport.contract.ts` (DR-02: tells whether it publishes a real address from a throwaway offer that opens no link)
  - `packages/core/src/testing/fake-network.test.ts` (DR-02: sets whether each device publishes a real address, none by default)
  - `apps/shell/src/adapters/web-rtc-transport.test.ts` (DR-02: reads a throwaway offer with a local address beside a `.local` name, with a `.local` name only, with no candidate; DR-02: reads the candidates gathered so far when ICE gathering does not complete in time; then on M-14's offers)
  - `tests/integration/joining.test.ts` (DR-02: in a forwarded handshake, the device that publishes a real address offers, else the smaller identifier; DR-02: neither publishes one, the link fails, a relay carries their messages, and neither offers again)
  - M-09

### DR-03

- What is checked: An action resent to a new leader is not applied twice; a participant's proposals kept in order, none dropped, one under way at a time.
- Test:
  - `packages/core/src/domain/replica.test.ts` (SC-17, DR-03: proposes under its next counter, one more for each, and keeps them in order; SC-17, DR-03: keeps its proposals until an entry numbers the pending one, the next one then pending; SC-17, DR-03: drops every kept proposal that its last numbered counter shows numbered; SC-17, DR-03: keeps its proposals through an entry that numbers an older action of its own; SC-17, DR-03: once the leader refuses the pending proposal, the next one is pending; DR-03: a snapshot (adopt) that shows a kept proposal numbered drops it; SC-22, DR-03: `adoptAfterResync` gives `actionsLost` only when the log holds an action of this device's own after the fork point, and keeps the proposals as `record` does)
  - `packages/core/src/domain/session.test.ts` (DR-03: refuses as a repeat an action whose counter is not above its proposer's last numbered one; DR-03: a follower that applied the entry refuses its repeat, so that a new leader numbers it at most once; DR-03: the leader's commands give each entry the entry epoch of the one before it, the base's for the first; DR-03: `applyEntry` refuses `diverged` the next entry whose `previous` is not the entry epoch of the last one, and applies it when it is; DR-03: `entriesAfter` cuts a page to fit `MAX_MESSAGE_SIZE`, which the caller tells, the first entry always kept)
  - `packages/core/src/protocol/codec.test.ts` (DR-03: tells whether an Entries page fits in MAX_MESSAGE_SIZE, the envelope included; DR-03: refuses an entry without its previous)
  - `packages/core/src/session/leadership.test.ts` (DR-03: a source whose log does not hold the new leader's last entry answers its `EntriesRequest` with a `Snapshot`, which the new leader adopts, its kept proposals following the snapshot; SC-28: it tells the new leader that its actions were discarded when the entries it replaces hold one of them)
  - `packages/core/src/session/mesh-runner.test.ts` (DR-03: tells its host each member whose route changes or appears, as its links and the LinkStates change)
  - `packages/core/src/session/resync.test.ts` (DR-03: an entry already applied with another entry epoch sends `ResyncRequest`, which the leader answers with a `Snapshot`; the follower adopts it, dropping the kept proposals that it shows numbered; DR-03: a leader's `Heartbeat` whose last entry the follower holds with another entry epoch sends `ResyncRequest`, answered with a `Snapshot`; DR-03: a leader's `Heartbeat` whose last entry comes before the follower's own sends `ResyncRequest`, and the leader's `Snapshot` cuts the follower's log back, the entry after it numbered by a former leader; SC-28, DR-03: a `Snapshot` that replaces entries holding an action of the follower's own tells it that its last actions were lost (`actionsLost`, dismissible), and one that replaces none does not; DR-03: a follower whose last entry `n` came from a former leader, and that missed the new leader's entry `n`, does not apply the new leader's entry `n` + 1, whose `previous` differs, keeps it aside and sends `ResyncRequest`; the leader's `Snapshot` replaces its log, then the entries kept aside that follow it are applied; DR-03: `Entries` that answer a `ResyncRequest` sent for a foreign entry are applied and clear the divergence, a kept entry that still does not follow dropped, with no endless exchange; DR-03: a `Snapshot` from its leader whose last entry the follower's log holds is dropped when every entry after it was numbered in the leader's own entry epoch (a late answer))
  - `tests/integration/disconnection.test.ts` (DR-03, SC-23: a participant cut off long enough to number `participant-disconnected` alone, as the leader of its group of one, keeps its pending proposal and has it applied once after its return, with no "actions discarded"; DR-03, SC-25: a participant whose page reloads with a pending proposal keeps it and has it applied once after its return, with no "actions discarded")
  - `tests/integration/leadership.test.ts` (SC-17, DR-03: actions proposed in a row by a participant are all applied, in their order; SC-18, DR-03: An action that the app's rules refuse is applied by no participant, and the next one in a row by every participant; DR-03: a pending proposal lost on a link that closes is resent by another route and applied once; DR-03: a `ProposeAction` that found no route to the leader is sent once a route through a relay appears; DR-03: a resend of a refused proposal gets the same `ActionRefused`; DR-03: a follower's kept proposals, the first not numbered when the leader goes silent, resent to the new leader after `EpochStarted` in their order, each applied once, and the new leader's own kept proposals numbered once it has caught up; DR-03: with four devices, an action that the old leader numbered and that reached only a third device (`drop`) is applied once, its resend reaching the new leader before it has caught up; DR-03: after a failover whose new leader got no answer to its `EntriesRequest`, the source of the longer log, heard again, resyncs from the leader's `Snapshot` once the leader numbers its next action: its own action in the entries replaced shows `actionsLost`, its kept proposals that the `Snapshot` shows numbered are dropped, and the next one is numbered once)
  - `packages/core/src/testing/fake-network.test.ts` (loses the chosen messages that one device sends another on their link, every type when none is chosen, while it stays open, until restore (SC-19, K4, DR-03))
  - `packages/core/src/protocol/replica-encoding.test.ts` (DR-03: the record keeps `nextCounter` and the kept proposals in order)

### DR-04

- What is checked: No scan time limit: the session logic sets no timer while a code is read or the offer shown; a device showing its answer keeps it, and is offered to swap roles beside it once no check has reached it within `LINK_OPEN_TIMEOUT`; a participant whose camera reads an offer where it awaits the answer takes it as the role swap
- Test:
  - `packages/core/src/session/qr-handshake.test.ts` (DR-04: waits without a time limit while a code is shown or read; SC-10, DR-04: keeps the answer of a device that no check reaches, and offers to swap roles beside it; DR-04: goes on to link when a check reaches the answer after the offer to swap roles; DR-04: counts LINK_OPEN_TIMEOUT from the checks once they start, not from the answer shown; DR-04: shows the linking screen when a check reaches the answer after the offer to swap roles; DR-04, SC-11: takes the other device's fresh offer, read where its answer is awaited, as its role swap; DR-04: ignores an answer read where an offer is awaited, and keeps reading; DR-04: a newcomer that awaits the answer after a role swap does not take an offer as a role swap)
  - `packages/core/src/session/wake-lock.test.ts` (DR-04: keeps the screen on while the answer stays beside the offer to swap roles)
  - `packages/core/src/testing/contracts/transport.contract.ts` (DR-04: reports no checks on the answerer before the offerer accepts its answer)
  - M-13
  - M-14

### DR-05

- What is checked: Scan guidance: at most one message every 2 s, tone in view, vibration when read
- Test:
  - `packages/core/src/session/scan-guidance.test.ts` (SC-36, DR-05: ScanGuidance)
  - `packages/core/src/session/qr-handshake.test.ts` (DR-05, SC-36: SessionLogic, the scan guidance)
  - SC-36
  - `camera-scanner.test.ts`
  - M-05

### DR-06

- What is checked: The wake lock is held while a code is shown or read, taken again when visible, released after
- Test: `packages/core/src/session/wake-lock.test.ts`

### DR-07

- What is checked: Away notice; an away participant is not ranked, is named in the new leader's `EpochStarted` and follows it, a hidden leader included, and is silent only once no route reaches it; a device whose page is hidden ranks nobody, and ranks when visible only if its leader is still silent, away or gone; an election ends when the leader is heard again and not away, and starts when the leader's `Heartbeat` names another leader; heartbeat detection within 10 s; timing values tuned on phones
- Test:
  - `packages/core/src/session/leadership.test.ts` (DR-07: a member sends a `Heartbeat` every `HEARTBEAT_INTERVAL`, with the leader it follows and its last entry, and a device in no session sends none; DR-07: a leader's `Away` starts an election at once, a follower's does not; DR-07: a device whose page is hidden ranks nobody when its leader goes silent, and follows at once a new leader's `EpochStarted` that names it; DR-07: a device whose page is hidden follows at once the `EpochStarted` it kept aside when its leader goes silent, if its sender is heard; DR-07: a device whose page becomes visible starts its election only if its leader is still silent, away or gone; DR-07: a member back after `Away` is ranked again; DR-07: a `Heartbeat` from the leader it follows that names another leader starts its election, and it follows the kept `EpochStarted` that names it; SC-19, DR-07: an election under way ends when its leader is heard again and not away)
  - `packages/core/src/session/mesh-runner.test.ts` (DR-07: a member away from which nothing arrives for `SILENCE_TIMEOUT` is silent only once no route reaches it)
  - `tests/integration/leadership.test.ts` (DR-07: a hidden leader sends `Away`, the others replace it at once, and it follows the new leader; DR-07: a hidden follower stays a participant, is not ranked, is named in the new leader's `EpochStarted` and follows it)
  - M-03

### DR-08

- What is checked: Every recorded description, from every C5 browser, encodes and decodes field by field; an offer URL never needs a QR version above 10. Stays open until M-14 records Safari's descriptions and Firefox descriptions with candidates
- Test:
  - `packages/core/src/protocol/connection-data.test.ts` on `packages/core/src/protocol/fixtures/`
  - M-14 records the fixtures

### DR-09

- What is checked: Version compatibility and who must update; a new version waits and activates at the next start
- Test:
  - `packages/core/src/protocol/connection-data.test.ts`
  - SC-13
  - `tests/e2e/shipped/update.spec.ts` (DR-09: a new version activates at the next start, Chromium)

### DR-10

- What is checked: Persistent storage asked when a session starts; a device without a saved record joins as a newcomer; a record that cannot be saved or loaded, or that holds an unexpected value, counts as one that vanished.
- Test:
  - `apps/shell/src/adapters/indexed-db-storage.test.ts` (DR-10: counts a text, nothing, a choice that is not a boolean, another language or a session that is not a text as no record (an older format, for example); DR-10: gives up a database that does not open in time, so that the first screen still shows)
  - `packages/core/src/protocol/replica-encoding.test.ts` (DR-10: gives the app's limits from the device's own app, and Invalid for an app it does not have; DR-10: gives Invalid for text that is no JSON and for a record as slice 4 writes it; DR-10: gives Invalid for a record with a participant that is not a member, a log that does not start after its base, a last entry that is not the log's, a proposal of a counter not below the next, proposals out of order, or a proposal already numbered)
  - `packages/core/src/session/session-logic.test.ts` (DR-10: counts a record that cannot be loaded as no record; DR-10: counts a record as slice 4 writes it as no saved session, its language and feedback choice kept)
  - `packages/core/src/session/storage.test.ts` (DR-10: is asked once, when a session starts; DR-10: refused, it leaves the session under way; DR-10: a record that cannot be saved leaves the session under way, as one that vanished)
  - `tests/integration/disconnection.test.ts` (DR-10: a record that cannot be loaded after a reload counts as no saved session: the device joins as a newcomer, and the others keep its participant disconnected)

### DR-11

- What is checked: Known in-app browsers reported as "blocked by an in-app browser"
- Test:
  - `camera-scanner.test.ts`
  - M-10

### DR-12

- What is checked: The scanner reads, locates or reports no code on recorded frames
- Test: `apps/shell/src/adapters/camera-scanner.test.ts` (Camera contract: CameraScanner, on the frames of `apps/shell/src/adapters/fixtures/`: a sharp code read, DR-05: a blurred code located, no code)

### DR-13

- What is checked: The rules encode the "Never depends on" column of the components table: React only in the UI layer, adapters included; `packages/core` never imports React or the adapters; no file under `packages/`, tests included, imports an app; the domain imports nothing
- Test:
  - `depcruise` in the Lint job (`.dependency-cruiser.cjs`)
  - `scripts/check-dependency-rules.mjs` (three samples, ADR-0024)

### DR-14

- What is checked: React Aria's locale follows the catalogs' language; the build keeps React Aria's strings for English and French only
- Test:
  - `apps/shell/src/i18n/localization.test.tsx`
  - `scripts/check-react-aria-locales.mjs`, in the build

### DR-15

- What is checked: The kept branch: most participants, then the later last action entry (`lastAction`), then higher epoch, then smaller leader identifier; the others told their actions were discarded
- Test:
  - `packages/core/src/domain/branches.test.ts` (SC-28, DR-15: Branches.chooseKeptBranch; SC-28, DR-15: Branches.forkPoint)
  - `packages/core/src/domain/session.test.ts` (SC-28, DR-15: Session.mergeAdmission; SC-28, DR-15: `summary` gives the last action entry of the log as `lastAction`, else the base's `baseLastAction` kept from the snapshot, none when neither; a session's snapshot carries its `/lastAction`)
  - `packages/core/src/protocol/replica-encoding.test.ts` (DR-15: keeps the base's `baseLastAction`, present or none; DR-15: a replica decoded from the record gives the same `summary`, which a resumed device's merge needs; DR-15: keeps the base's `baseLastAction` of a session restored from a snapshot)
  - `tests/integration/network-split.test.ts` (the SC-28 tests that SC-28's row lists)
  - SC-28's end-to-end test

### DR-16

- What is checked: 128 random bits per participant, saved with the replica, encoded as the protocol says
- Test:
  - `packages/core/src/session/identity.test.ts`
  - `packages/core/src/protocol/replica-encoding.test.ts` (the saved replica)
  - `packages/core/src/protocol/codec.test.ts`
  - `packages/core/src/session/qr-handshake.test.ts` (DR-16: saves the newcomer in its record once welcomed)

### DR-17

- What is checked: A group below the app's minimum pauses: proposals refused with `paused`, the waiting state shown.
- Test:
  - `packages/core/src/domain/replica.test.ts` (DR-17: keeps its pending proposal when the leader refuses it with paused while the app is paused, and forgets it with paused before the app starts)
  - `packages/core/src/domain/session.test.ts` (DR-17: isPaused is false before the app starts, and true once a participant disconnects or leaves below the minimum; DR-17: refuses an action with paused while the app is paused)
  - `packages/core/src/session/leadership.test.ts` (DR-17: a new leader that has caught up numbers `participant-disconnected` for the members already silent before its own kept proposals; DR-17: alone below the app's minimum, a new leader keeps its pending proposal pending, neither numbered nor refused, and numbers it once the group has its minimum again; DR-17: a follower's proposal to a paused leader is refused with `paused`; the follower keeps it pending and sends it again, with the same counter, once an entry shows the app no longer paused, where it is numbered once; SC-18, DR-17: the leader's own proposal that the app refuses, by its rules or while paused, is dropped, sent to no one, and its next one is numbered)
  - `tests/integration/network-split.test.ts` (DR-17: in a network split, a group below the app's minimum pauses: its proposals stay pending, applied by no participant, and every device shows the app paused, not disconnected)
  - `tests/e2e/rules/harness/dr-17-paused-group.spec.ts` (DR-17: a group below the test app's minimum shows `sc-02-waiting`)

### Protocol: Transport and encoding

- What is checked: A message that fails validation is dropped and counted
- Test:
  - `packages/core/src/protocol/codec.test.ts` (EntriesRequest with a negative lastSequence; EntriesRequest with no lastEntryEpoch; EntriesRequest with a lastSequence that is not an integer)
  - `packages/core/src/session/mesh-runner.test.ts` (Protocol: Transport and encoding: drops and counts a message that fails validation, and gives the others)

### Protocol: Constants

- What is checked: Messages, actions, app states and display names above their limits are refused
- Test: `packages/core/src/protocol/codec.test.ts` (refuses an Entries of more than 16 entries, and takes one at its limit; an `EntriesRequest` names no range, so it has no limit test)

### C4

- What is checked: Qrew is served over HTTPS: the deployed address is `https://`, HTTP redirects to it, and the deployed page is a secure context, with the camera API and the offline cache
- Test: `tests/e2e/shipped/deployed-https.spec.ts` (C4: the deployed address is HTTPS, and HTTP redirects to it; C4: the deployed page is a secure context, with the camera API and the offline cache; Chromium, project `deployed`)

### D-10

- What is checked: A running camera makes Firefox (desktop and Android) and Safari publish local addresses; the camera-app path reaches an open link
- Test:
  - M-14
  - M-01

### D-14

- What is checked: No ICE server, online or offline
- Test:
  - K2 test
  - `web-rtc-transport.test.ts` (no ICE server in the configuration)

### ADR-0002

- What is checked: CI uses `.node-version`; `engines` and `engine-strict` refuse another Node
- Test:
  - CI jobs `setup-node`
  - `package.json`, `.npmrc`

### ADR-0003

- What is checked: Workspaces declared; CI runs `npm ci` with the committed lockfile
- Test: Format job

### ADR-0003 (consequences)

- What is checked: No package imports an undeclared dependency
- Test:
  - `depcruise` (`no-non-package-json`, ADR-0030)
  - `scripts/check-dependency-rules.mjs`

### ADR-0004

- What is checked: Every file is formatted
- Test: Format job

### ADR-0005

- What is checked: CI runs on every push to `main` and every pull request
- Test: `.github/workflows/ci.yml`

### ADR-0006

- What is checked: The Diagrams job renders inside the devcontainer image
- Test: Diagrams job

### ADR-0007

- What is checked: Every diagram compiles and its SVG is up to date
- Test: Diagrams job

### ADR-0009

- What is checked: Every action is pinned by the lockfile and verified
- Test: Verify actions lockfile job

### ADR-0010

- What is checked: K4 and K5 by end-to-end tests with a fake transport
- Test: K4, K5 rows

### ADR-0012

- What is checked: axe-core on every state; each component reviewed against WCAG 2.2 AA at Step 6
- Test:
  - K10 row
  - `tests/e2e/rules/adr-0012-focus-visible.spec.ts` (ADR-0012: every control focused by keyboard shows the 3 px focus indicator; Chromium, shipped build)
  - `tests/e2e/rules/harness/adr-0012-test-app-list.spec.ts` ("ADR-0012: the test app's list announces each action applied, politely, without moving the focus", "ADR-0012: the test app's list still names a proposer who left", "ADR-0012: the test app's list numbers each action, its place in the leader's order", "ADR-0012: a 32-character display name without spaces wraps at 320 CSS px, in the status line and the lists"; on the harness in Chromium, two devices)
  - Step 6 UI review

### ADR-0013

- What is checked: No component uses runtime styling
- Test: Implementation review of the walking skeleton, no component with runtime styling (`docs/reviews/platform-06-implementation-walking-skeleton.md`)

### ADR-0014

- What is checked: K2 while the camera scans; recorded frames read; share of frames in view per phone
- Test:
  - K2 test
  - `camera-scanner.test.ts`
  - M-05

### ADR-0015

- What is checked: A drawn offer decodes with zxing-wasm, imported directly (the UI kit cannot import the shell's adapter)
- Test: `packages/ui-kit/src/qr-code.test.tsx` (ADR-0015: draws an offer that the reader of ADR-0014 reads back)

### ADR-0016

- What is checked: Recorded descriptions encode and decode; a real link opens between two browsers from rebuilt descriptions, from the walking skeleton on; version 10 at most
- Test:
  - `connection-data.test.ts`
  - `tests/e2e/shipped/real-link.spec.ts` (Chromium; Firefox and WebKit by hand, strategy, Browser adapters)
  - M-14

### ADR-0017

- What is checked: `tsc` fails on a missing message function; the catalog script fails on a missing French string; a language change keeps the links open
- Test:
  - Type check job
  - `scripts/check-catalogs.mjs`
  - `tests/e2e/rules/harness/adr-0017-language-keeps-links.spec.ts` (ADR-0017: a language change during a session keeps the links open, without a page reload; on the harness in Chromium, project `rules-harness-chromium`: two devices linked through the fake network, the frame not reloaded, the links still open and carrying the session)

### ADR-0018

- What is checked: CI builds the shell with Vite; the walking skeleton is deployed from a second build of the same commit, with the base path that `actions/configure-pages` gives (ADR-0020)
- Test:
  - Build job
  - Deployment job (its build step and the deployed URL, in the run's log), then the deployed site's checks (K2, C4)

### ADR-0019

- What is checked: Every file of `dist/` is precached; offline reload creates a session; K6 manual
- Test:
  - `scripts/check-precache.mjs` (Build job)
  - `tests/e2e/shipped/offline.spec.ts`
  - M-04

### ADR-0020

- What is checked: Deployment only from `main` after CI, over HTTPS; K2 and C4 against the deployed site
- Test:
  - Deployment job of `.github/workflows/ci.yml`
  - K2 and C4 tests (project `deployed`)

### ADR-0021

- What is checked: Imports follow the dependency direction
- Test: DR-13 row

### ADR-0022

- What is checked: `tsc --noEmit`, strict, on every workspace
- Test: Type check job

### ADR-0023

- What is checked: `oxlint --type-aware`
- Test: Lint job

### ADR-0024

- What is checked: `depcruise`; three samples give three violations
- Test:
  - Lint job
  - `scripts/check-dependency-rules.mjs`

### ADR-0025

- What is checked: One job runs Vitest's Node and browser projects
- Test: Unit and integration tests job

### ADR-0026

- What is checked: Playwright in three engines; K2 on the deployed site
- Test:
  - End-to-end jobs (one per engine)
  - job "Checks on the deployed site (K2, C4)", project `deployed`

### ADR-0027

- What is checked: `bddgen` then Playwright; each end-to-end row has a generated test
- Test:
  - End-to-end tests jobs
  - `scripts/check-traceability.mjs`

### ADR-0028

- What is checked: axe-core with K10's tags at each state
- Test: K10 row

### ADR-0029

- What is checked: The shell's app registry lists the test app, and the shipped build creates a session with the first registered app; no file under `packages/`, tests included, imports an app
- Test:
  - `tests/e2e/shipped/offline.spec.ts`
  - dependency-cruiser rules (DR-13 row)

### ADR-0030

- What is checked: `.npmrc` holds no `install-strategy` line; an undeclared package imported by a workspace is caught
- Test:
  - `scripts/check-dependency-rules.mjs` (Lint job; its samples escape their rules if the layout becomes linked)
  - `depcruise` (`no-non-package-json`)

### I-03

- What is checked: Creating a session counts as joining it: the creator chooses a display name or gets the default one
- Test:
  - `packages/core/src/session/session-logic.test.ts` (I-03: asks the creator for a display name once an app is chosen; I-03: gives a creator who chose no name a default one)
  - `packages/core/src/domain/display-names.test.ts` (I-03: names a creator who chose no name "Participant 1")
  - E2E: SC-01 through `sc-04-display-name`

### I-14

- What is checked: Every platform message that a device shows is announced without moving focus, not only SC-37's three
- Test:
  - Harness screen checks (`tests/e2e/steps/screen-checks.ts`), run by the step hook (`accessibility.steps.ts`) and by a step that reaches a screen within it: a message on the current screen is in a `role="status"` region and focus does not move, a message told again, a new text node, counted as a new message
  - on a new screen (a new `Screen` of the design, not a move into or out of `sc-23-disconnected` within the session screen, where focus stays) focus is on its `h1`
  - a step whose own action moves the focus (choosing a language, SC-33) checks that the focus stays on that control

### K7

- What is checked: Adding an app changes only its folder and the app registry
- Test: K7 row

## Risks

Risks whose mitigation or "Addressed in" names Step 5 or Step 6.

| Risk | Test or measurement                                                                                              | Level                | Devices and browsers                                     | Closes when, or stays open when                                                                                                                                                                                                                                                                              | Test                                                         | Status  |
| ---- | ---------------------------------------------------------------------------------------------------------------- | -------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ | ------- |
| R-01 | First QR handshakes per ordered pair of devices, timed; first attempt or after a role swap                       | Manual               | Two phones, home Wi-Fi; each C5 browser                  | Closes when every pair links at the first or swapped attempt; stays open for a pair that fails                                                                                                                                                                                                               | M-01, M-12, M-14                                             | planned |
| R-02 | Read time of each code from a screen without aiming help, from the first frame reported "in view" to "code read" | Manual               | Safari on iOS, Chrome on Android                         | Closes when both read a version 10 code; else multi-QR is reconsidered (AS-02)                                                                                                                                                                                                                               | M-05                                                         | planned |
| R-03 | A session over a phone's hotspot                                                                                 | Manual               | Two phones, one hotspot                                  | Closes when the link opens or the failure is explained                                                                                                                                                                                                                                                       | M-06                                                         | planned |
| R-05 | Background survival, 30 s, 2 min, 5 min                                                                          | Manual               | Safari on iOS                                            | Closes when failover and resume behave; the measured times are recorded                                                                                                                                                                                                                                      | M-03                                                         | planned |
| R-06 | Background survival, 30 s, 2 min, 5 min                                                                          | Manual               | Chrome on Android                                        | As R-05                                                                                                                                                                                                                                                                                                      | M-03                                                         | planned |
| R-07 | In-app browser detection; the installed app in the device matrix                                                 | Adapter; manual      | iOS and Android, an in-app browser and the installed app | Closes when the in-app case is explained and the installed app scans                                                                                                                                                                                                                                         | `camera-scanner.test.ts`; M-10                               | written |
| R-09 | The offer opened by the phone's camera app                                                                       | Manual               | iOS camera app; Android camera app, reader noted         | Closes when the fragment reaches the browser; stays open on a camera app that drops it                                                                                                                                                                                                                       | M-01                                                         | planned |
| R-13 | Eight real devices in a full mesh                                                                                | Manual               | Eight devices, mixed browsers                            | Closes when no link drops for 10 minutes; stays open with fewer than eight devices                                                                                                                                                                                                                           | M-07                                                         | planned |
| R-15 | A local network permission prompt                                                                                | Adapter; E2E; manual | Latest Chrome, desktop and Android                       | Rechecked at each Chrome release; open while a prompt is not handled. `localNetworkDenied` is tested by the adapter (`whyNotOpen` and an ICE failure on each permission state) and end to end through the fake network (SC-14's local network row); a real browser's denied permission stays checked by hand | `web-rtc-transport.test.ts`; SC-14's local network row; M-08 | written |
| R-17 | A forwarded handshake with a `.local` offer                                                                      | Manual               | A Firefox for Android newcomer                           | Closes when the device with a real address offers and the link opens                                                                                                                                                                                                                                         | M-09                                                         | planned |
| R-18 | The QR handshake with screen reader users                                                                        | Manual; E2E          | VoiceOver, TalkBack, NVDA                                | Closes when a blind participant joins unaided; open otherwise                                                                                                                                                                                                                                                | M-11; SC-36                                                  | written |
