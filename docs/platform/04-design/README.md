# Design — platform

Step 4 of the platform: how the code realizes the
[analysis](../02-analysis/README.md). Diagrams go in `diagrams/`. The parts
come in this order, each reviewed and frozen before the next, because each one
uses the previous ones:

1. Architecture and components (`architecture-and-adr` skill): this
   document, then the ADRs that the design relies on.
2. Message protocol, in [message-protocol.md](message-protocol.md)
   (`architecture-and-adr` skill).
3. Sequence diagrams, in [Sequence diagrams](#sequence-diagrams)
   (`sequence-diagrams` skill), which use the components and the protocol
   messages.
4. Design classes, in [Design classes](#design-classes) (`class-diagrams`
   skill), which detail the component interfaces.

## Architecture

Qrew is a static web application ([C1](../00-framing/README.md#constraints)).
Every device runs the same code: the shell, the session logic and the built-in
apps. There is no server; devices exchange connection data through QR codes
and messages through data channels
([C2](../00-framing/README.md#constraints),
[D-14](../00-framing/scope.md#decisions-taken-during-framing)).

The code is split into layers whose dependencies point one way, as
`CLAUDE.md` states: the domain depends on nothing; the session logic (app
logic) depends on the domain, the protocol and the ports; the user interface
depends on the session logic. Every browser capability (WebRTC, camera,
storage, screen wake lock, page visibility, sound and vibration, time,
randomness) sits behind a port, with a browser adapter in the shell and a fake
for tests.

![Platform components and their dependencies](diagrams/component-platform.svg)

Dashed arrows are dependencies (`<<use>>` unless labelled `<<create>>`); a
circle is an interface, and a solid line to it means the component provides
it. The app contract has two parts: the app's logic, with no React, which the
session logic uses, and the app's view, which the screens use (DR-13).

![Platform ports](diagrams/component-ports.svg)

## Domain-driven design

The design follows domain-driven design where it helps, on the hexagonal
architecture (ports and adapters) that `CLAUDE.md` requires for everything the
browser provides. [ADR-0021](../../decisions/0021-use-domain-driven-design.md)
records what is kept and what is left out.

### Ubiquitous language

The [glossary](../00-framing/glossary.md) is the ubiquitous language: the
documents, the scenarios, the code and the protocol use its terms and no
synonym. A type, function or message that names a domain concept uses the
glossary's term.

### Bounded contexts

| Context                     | Code                            | Its language                                                                    | Relation to the others                                                                                                               |
| --------------------------- | ------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Session (the platform)      | `packages/core`                 | Session, participant, newcomer, handshake, link, relay, epoch, leader, replica. | Upstream of every app: it publishes the app contract and knows nothing of an app's rules.                                            |
| One context per app         | `apps/<app>`                    | The app's own terms, declared in its framing (for tic-tac-toe: board, mark).    | Downstream of the session context; sees only the app contract, its published language.                                               |
| Presentation                | `apps/shell`, `packages/ui-kit` | Screens, status messages, focus, announcements; the mockups' terms.             | Downstream of the session context through the Session API; hosts the apps' views.                                                    |
| Browser (generic subdomain) | `apps/shell/src/adapters`       | WebRTC, `getUserMedia`, IndexedDB, wake lock.                                   | Kept out of the session context by the ports: the adapters translate the browser's terms into the domain's, an anticorruption layer. |

The app contract is the published language between the session context and
the apps, and an anticorruption layer on both sides: the session context
passes an app opaque actions and states, and an app never sees links, epochs
or leaders. This is what K7 asks.

### Tactical patterns

- **Aggregate: the session.** Its root is the session; it holds the
  participants, the epochs and the numbered actions. Only the leader of the
  current epoch changes it, by numbering actions; every device holds a replica
  of it. Its invariants, checked by the domain: at most 8 participants;
  sequence numbers without gaps within a branch; a message from an older epoch
  is refused (SC-20); an action is numbered at most once (DR-03).
- **Entities:** session, participant (identified by its participant
  identifier, DR-16), handshake, link.
- **Value objects:** epoch, participant identifier, display name, action,
  connection data, language. They are immutable and compared by value.
- **Domain events:** participant joined, participant disconnected,
  participant came back, participant left, leader changed, action numbered,
  action refused, branch kept, actions discarded. The session logic publishes
  them to the screens through the Session API and to the app through the app
  contract (SC-35); the message protocol derives its messages from them.
- **Domain services:** the choice of a leader and the choice of the kept
  branch (D-15), pure functions of the domain.
- **Application service:** the session logic, which runs the use cases of the
  [analysis](../02-analysis/README.md) through the ports.
- **Left out:** repositories (the Storage port saves one record, the replica),
  command buses, CQRS and event sourcing as such (the replica is already an
  ordered log of actions), and dependency injection containers (the
  composition root wires the components by hand).

## Components

| Component        | Folder                          | Responsibility                                                                                                                                                                                                                                                                                                                                                                                 | Provides                                    | Requires                                                         | Never depends on                  |
| ---------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------- | --------------------------------- |
| Domain           | `packages/core/src/domain`      | The concepts of the domain model and their rules, as pure functions: participants and seniority, epochs and the choice of a leader, the order of actions, the replica, the participant limit, default display names, the branch kept after a network split (D-15).                                                                                                                             | Domain operations                           | nothing                                                          | anything                          |
| Protocol         | `packages/core/src/protocol`    | The message envelope and messages, their encoding and validation, the compact form of the connection data carried by QR codes, and version compatibility. Specified in part 2.                                                                                                                                                                                                                 | Protocol operations                         | Domain                                                           | Session logic, ports, React       |
| Session logic    | `packages/core/src/session`     | The application service: runs one device's part of a session: QR and forwarded handshakes, the mesh and relays, leadership, heartbeats, away participants and failover, the action pipeline with the app's validation, reconnection and resume, linking groups after a network split, the scan guidance, the saved language and display name, and the state that the screens show.             | Session API                                 | Domain, Protocol, the ports, App contract (logic part)           | React, browser APIs, any app      |
| Ports            | `packages/core/src/ports`       | Declare the interfaces through which the session logic uses the browser; see [Ports](#ports).                                                                                                                                                                                                                                                                                                  | Declares the platform ports (8)             | nothing                                                          | anything                          |
| Test fakes       | `packages/core/src/testing`     | Controllable implementations of every port for unit, integration and end-to-end tests: a fake network that links several devices' fake transports in one process, a fake camera that reads given codes, fake time; and a test app behind the app contract (its minimum and maximum set by each test, a rule that refuses chosen actions; it records the participant events it is told, SC-35). | Platform ports; App contract (the test app) | Ports; App contract (logic part)                                 | browser APIs                      |
| App contract     | `packages/sdk/src`              | The interface that an app implements and the types it sees, in two entry points: the logic part (`@qrew/sdk`: participants, actions, validation, application), with no React, and the view part (`@qrew/sdk/view`: the type of the app's view). Kept minimal; frozen only after the second tiny app proves it (IN-18).                                                                         | App contract (logic), App view              | nothing; the view part only React types                          | Session logic, Domain, the shell  |
| UI components    | `packages/ui-kit/src`           | The styled React Aria components of the mockups: buttons, switch, select, disclosure, progress, the status message with its announcement and optional dismiss button, the QR code image (drawn with lean-qr), the camera view (which shows the camera preview that the Session API state carries), the column layout and header.                                                               | UI components                               | React, React Aria, Tailwind CSS, lean-qr                         | Session logic, any app            |
| Screens          | `apps/shell/src/screens`        | The shell's screens of the mockups; they show the state that the Session API gives and call its operations; they list the apps of the app registry and, on a session screen, host the app's view.                                                                                                                                                                                              | none                                        | Session API, UI components, Localization, App registry, App view | Domain, Protocol, ports, adapters |
| Localization     | `apps/shell/src/i18n`           | Applies the active language, which the Session API gives (the session logic saves it): sets the language of the message catalogs and of React Aria's `I18nProvider` together; gives the browser's language for a first visit.                                                                                                                                                                  | Localization                                | the message catalogs                                             | Session logic                     |
| App registry     | `apps/shell/src/apps.ts`        | The list of built-in apps, given to the composition root and the screens; the only place that changes when an app is added (K7).                                                                                                                                                                                                                                                               | the list of apps                            | every app, App contract                                          | Session logic                     |
| Browser adapters | `apps/shell/src/adapters`       | One adapter per port, over the browser's APIs; see [Ports](#ports).                                                                                                                                                                                                                                                                                                                            | Platform ports                              | Ports, browser APIs, the scanner library                         | Screens, Session logic            |
| Offline cache    | `apps/shell/src/service-worker` | Keeps Qrew's files on the device after one online visit (IN-14) and activates a new version at the next start.                                                                                                                                                                                                                                                                                 | none                                        | nothing                                                          | the rest of the code              |
| Composition root | `apps/shell/src/main.tsx`       | Creates the adapters, the session logic and the screens, wires them by hand, and registers the offline cache.                                                                                                                                                                                                                                                                                  | none                                        | everything in the shell, Session logic                           | none                              |
| Tic-tac-toe      | `apps/tictactoe`                | The first app; designed in its own steps.                                                                                                                                                                                                                                                                                                                                                      | App contract, App view                      | App contract, UI components                                      | `packages/core`, the shell        |
| Shared counter   | `apps/counter` (planned)        | The second tiny app, which validates the app contract before it is frozen (IN-18, K7).                                                                                                                                                                                                                                                                                                         | App contract, App view                      | App contract, UI components                                      | `packages/core`, the shell        |

### Interfaces and their operations

Operations are named here; the message protocol and the design classes give
their parameters in detail.

| Interface    | Provided by   | Operations                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------ | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Session API  | Session logic | `createSession(appId)`, `joinFromOffer(fragment)` (Qrew opened from an offer's link: the shell takes the address's fragment and removes it), `setDisplayName(name)`, `inviteSomeone()`, `readACode()` ("Read a code", "Read their answer": starts the camera), `showMyCodeAgain()`, `swapRoles()`, `cancelHandshake()`, `proposeAction(action)`, `dismissMessage(id)`, `setFeedback(on)` ("Sound and vibration"), `setLanguage(language)`, `leave()`, `resumeAfterReload()`, `subscribe(listener)`; the listener receives the state to show: screen, participants and their status, status messages, scan guidance, whether the app is paused (D-16), camera preview (an opaque handle that the camera view shows), language, app state. |
| App contract | each app      | Logic part: `id`, `name` (a key of its catalogs), `minParticipants`, `maxParticipants`, `wideArea` (whether its area may grow to 960 px), `messages` (its catalogs), `initialState(participants)`, `validate(state, action, proposer)`, `apply(state, action)`, `participantsChanged(state, event)` (SC-35). View part: `View`, its React view, given the state, the participants, the local participant and `propose(action)`.                                                                                                                                                                                                                                                                                                          |
| Domain       | Domain        | The session aggregate's commands, which refuse what breaks an invariant: `create`, `admit` (refused when full), `readmit`, `disconnect`, `remove`, `number` (refused as a repeat, while paused or by the app's rules), `applyEntry`, `startEpoch`, `follow`, `adopt`; its queries `isPaused()` (D-16), `summary`, `entriesAfter`; the replica's `propose`, `record`, `adoptAfterMerge`, `refused`; the domain services `chooseLeader(presentParticipants)`, `defaultDisplayName(participants)`, `chooseKeptBranch(groupA, groupB)`, `forkPoint`.                                                                                                                                                                                         |
| Protocol     | Protocol      | `encodeMessage(message)`, `decodeMessage(bytes)`, `encodeConnectionData(description, kind, qrPrefix)`, `encodeRefusal()`, `decodeConnectionData(text)`, `toDescription(data)`, `isCompatible(own, other)` and `whoMustUpdate(own, other)` (each a protocol version and the oldest compatible one), `encodeReplica(replica)`, `decodeReplica(text)`.                                                                                                                                                                                                                                                                                                                                                                                      |

### Ports

| Port       | Operations                                                                                                                                                                                                                                                                                                                                           | Browser adapter                                                                                              | Fake                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Transport  | `createOffer()` and `acceptOffer(description)` return the link handle with the description, `acceptAnswer(link, description)`, `send(link, bytes)`, `close(link)`, `publishesRealAddress()` (from a throwaway offer, DR-02); events: connectivity checks started (ICE state `checking`), link open, message, link closed, link failed with a reason. | WebRTC transport: native `RTCPeerConnection` with no ICE server, non-trickle ICE, one data channel per link. | One per device, all owned by one FakeNetwork, which delivers the messages of each link in order when the FakeClock moves. On demand, the network cuts a link (both ends see it close), fails a link before it opens (with a reason), holds a link in connectivity checks so that it never opens, silences a device (its messages are dropped both ways while its links stay open) and restores it, closes every link of a device whose page reloads, cuts every link between two groups, and sets each device's `publishesRealAddress()`. |
| Camera     | `listen(listener)`, `start()` returns the preview handle, `stop()`; events per frame: no code, a code in view but not read, a code read with its text; failure with a reason (denied, missing, blocked by an in-app browser).                                                                                                                        | Camera scanner: `getUserMedia` and the scanner library (ADR-0014).                                           | Plays a scripted list of frames.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Storage    | `load()`, `save(record)`, `requestPersistence()`; the record holds plain values: the session under way, if any (the replica as Protocol's `encodeReplica` gives it, with the participant identifier and the display name), the language and the sound and vibration choice.                                                                          | IndexedDB.                                                                                                   | In memory.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Wake lock  | `keepScreenOn()`, `release()`.                                                                                                                                                                                                                                                                                                                       | Screen Wake Lock API; does nothing where it is missing.                                                      | Records calls.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Visibility | `isHidden()`, `listen(listener)`; events: hidden, visible.                                                                                                                                                                                                                                                                                           | Page Visibility API.                                                                                         | Hidden or visible on demand.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Feedback   | `tone(kind)`, `vibrate(kind)`, `canVibrate()`.                                                                                                                                                                                                                                                                                                       | Web Audio and the Vibration API; vibration does nothing where it is missing.                                 | Records calls.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Clock      | `now()`, `setTimer(delay, callback)`, `cancelTimer(timer)`.                                                                                                                                                                                                                                                                                          | `performance.now()` and `setTimeout`.                                                                        | Time that tests move forward.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Random     | `bytes(count)`.                                                                                                                                                                                                                                                                                                                                      | `crypto.getRandomValues`.                                                                                    | Seeded.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

## Design rules

Rules that earlier steps left to Step 4, and where the design settles them.

| ID    | Rule                                                                                    | Source                                                                                      | Design response                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Settled in                                         |
| ----- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| DR-01 | The device showing an offer starts its camera first.                                    | D-10, R-01, R-04                                                                            | The session logic creates an offer only after the Camera port has started, on the participant's device and, after a role swap, on the newcomer's.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Session logic; sequence diagrams                   |
| DR-02 | In a forwarded handshake, the offer comes from a device that publishes local addresses. | D-10, IN-03, R-17, analysis (ICE candidate, Local address), requirements (not covered)      | Each device learns whether it publishes a real address from a throwaway offer it creates when it joins (`publishesRealAddress()`), never from an answer: Firefox for Android puts real addresses in answers but only `.local` names in offers (spike H-03). It tells the others. The device that publishes one offers; if both do, the one with the smaller participant identifier offers; if neither does, the smaller identifier offers once, and if the link fails a relay carries their messages (IN-04, SC-09).                                                                                                                                                         | Session logic; message protocol; sequence diagrams |
| DR-03 | An action resent to a new leader is not applied twice.                                  | ADR-0010 consequences, requirements (not covered)                                           | Each action carries its proposer's identifier and a counter of that proposer; the leader keeps, in the replica, the last counter numbered for each proposer and ignores repeats. A follower keeps its actions until it sees them numbered and resends them to a new leader after a failover.                                                                                                                                                                                                                                                                                                                                                                                 | Domain; message protocol                           |
| DR-04 | The scan time limit is adjustable.                                                      | WCAG 2.2.1, R-18, requirements (not covered), mockups `sc-06-offer-shown`, `sc-07-scanning` | No time limit: the QR screens and the camera view wait until the person cancels, and an offer kept open does not expire in Qrew. If the Step 6 tests show offers going stale, a limit is added with a way to extend it.                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Session logic                                      |
| DR-05 | Non-visual aiming feedback.                                                             | D-13, SC-36, R-18, mockups `sc-07-scanning`                                                 | The Camera port reports, for each frame, no code, a code in view but not read yet, or a code read. The scan guidance in the session logic turns that into at most one message every 2 s ("No code in view", "Code in view, hold still", "Code read"), shown and announced by the screens, plus a tone while a code is in view and a vibration when it is read (Feedback port, unless switched off). The first criterion of [ADR-0014](../../decisions/0014-use-zxing-wasm-to-read-qr-codes.md) is reporting a code in view before it is read. Fallback if no candidate can: the guidance goes from "No code in view" to "Code read", and R-18 records the loss.              | Session logic; ADR-0014                            |
| DR-06 | The screen stays on while a code is shown.                                              | mockups `sc-07-answer-shown`                                                                | The session logic holds the Wake lock port while it shows a code, takes it again when the page becomes visible, and releases it after.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Session logic                                      |
| DR-07 | Background pages and false failovers.                                                   | R-05, R-06, R-12, AS-05                                                                     | On the Visibility port's hidden event, a participant sends an away notice, and the others mark it away; this status lives in the session logic, not in the domain model, which passes only present participants to `chooseLeader`. A leader that sends it is replaced at once by a failover, since a hidden page cannot validate actions; when it comes back, the merge makes it a follower of the kept branch (message protocol, Former leader). A follower stays in the session until its links close. Every participant's heartbeats let the others detect a silent leader within the 10 s of K4; their interval and timeout are set in the protocol and tuned in Step 6. | Session logic; message protocol                    |
| DR-08 | The connection data fit one QR code readable from a screen.                             | R-02, R-10, AS-02, spike H-01                                                               | The protocol keeps the spike's in-house reduced form (95 to 121 bytes, QR version 10 at most), carried in the URL fragment of the offer, and rebuilds a minimal description on the other side; tested with recorded offers from every supported browser. [ADR-0016](../../decisions/0016-encode-connection-data-in-a-compact-in-house-form.md) records the choice.                                                                                                                                                                                                                                                                                                           | Protocol; message protocol; ADR-0016               |
| DR-09 | Incompatible versions are refused, and the update flow is defined.                      | R-14, IN-15, SC-13                                                                          | The connection data carry the protocol version; versions are compatible when the protocol says so; the device that must update is told so (SC-13). The offline cache activates a new version at the next start of Qrew; no screen offers to restart, so that no screen exists without a mockup.                                                                                                                                                                                                                                                                                                                                                                              | Protocol; message protocol; Offline cache          |
| DR-10 | Stored data may vanish (Safari).                                                        | R-16, AS-06                                                                                 | The session logic asks the Storage port for persistent storage when a session starts. A device without a saved replica joins as a newcomer. No screen recommends installing Qrew: the rest of R-16 is accepted.                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Session logic                                      |
| DR-11 | In-app browsers may block the camera.                                                   | R-07                                                                                        | The camera scanner adapter recognizes known in-app browsers and reports the failure reason "blocked by an in-app browser"; the failure text suggests opening Qrew in the device's browser, and its primary action goes back to the previous screen, so that a participant stays in the session.                                                                                                                                                                                                                                                                                                                                                                              | Browser adapters; mockups failure texts            |
| DR-12 | The QR scanner library is chosen.                                                       | R-08                                                                                        | [ADR-0014](../../decisions/0014-use-zxing-wasm-to-read-qr-codes.md) compares the candidates on: offline use with its files shipped with Qrew, every browser of C5, maintenance, and detection with a position (DR-05).                                                                                                                                                                                                                                                                                                                                                                                                                                                       | ADR-0014                                           |
| DR-13 | React is used only in the user interface layer.                                         | ADR-0011                                                                                    | Only the UI components, the screens and the apps' views import React. The app contract's view part (`@qrew/sdk/view`) holds the only React type; `packages/core` imports only the logic part (`@qrew/sdk`) and never React, which dependency-cruiser checks from Step 6 ([ADR-0024](../../decisions/0024-use-dependency-cruiser-to-check-the-dependency-direction.md)).                                                                                                                                                                                                                                                                                                      | Components; ADR-0024                               |
| DR-14 | React Aria's locale follows the message catalogs.                                       | ADR-0012                                                                                    | Localization sets the catalogs' language and React Aria's `I18nProvider` locale together; the build keeps only English and French strings of React Aria. [ADR-0017](../../decisions/0017-use-paraglide-js-for-translations.md) chooses the i18n library.                                                                                                                                                                                                                                                                                                                                                                                                                     | Localization; ADR-0017                             |
| DR-15 | One branch is kept when the groups of a network split are linked again.                 | D-15, R-11, IN-10                                                                           | When a reconnection links two groups, their leaders exchange a summary of their group (participants, epoch, leader's identifier); every device applies `chooseKeptBranch`; the participants of the other group receive the kept replica and are told that their actions were discarded, including the actions they proposed that were not numbered yet.                                                                                                                                                                                                                                                                                                                      | Domain; session logic; message protocol            |
| DR-16 | Each participant has a random identifier, unique by construction.                       | D-15                                                                                        | 128 random bits from the Random port, drawn when a participant first joins a session, saved with the replica; its encoding is in the message protocol.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Session logic; message protocol                    |
| DR-17 | An app pauses in a group below its minimum.                                             | D-16, R-11, SC-02, SC-28                                                                    | The domain's `isPaused` counts the connected members after each entry; while it holds, the leader refuses proposals with the reason `paused` and the screens show that more participants are needed, as for a new session (mockup `sc-02-waiting`).                                                                                                                                                                                                                                                                                                                                                                                                                          | Domain; message protocol                           |

## Success criteria

| Criterion | Design response                                                                                                                                                                                                                        |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| K1        | Two codes per first link, the camera started before the offer (DR-01), the offer readable by the phone's camera app or the in-page scanner; measured in the Step 6 manual tests.                                                       |
| K2        | The WebRTC transport configures no ICE server (D-14); every file comes from Qrew's own origin, with no external font, script or service; checked by an end-to-end test (Step 5).                                                       |
| K3        | The leader orders every action; integration tests and the end-to-end test with a fake transport run 8 devices ([test strategy](../05-testing/README.md)); the manual test runs 4 real devices in Step 6.                               |
| K4        | Heartbeats and the away notice (DR-07), with the Clock port faked in tests.                                                                                                                                                            |
| K5        | The Storage port keeps the replica and the identifier; a reload resumes through a reconnection; a device whose record was lost joins as a newcomer (DR-10).                                                                            |
| K6        | The offline cache keeps every file after one online visit (IN-14); [ADR-0018](../../decisions/0018-use-vite-to-build-the-application.md) and [ADR-0019](../../decisions/0019-use-vite-plugin-pwa-for-the-offline-cache.md) record how. |
| K7        | Apps depend only on the app contract and the UI components; adding one changes only the app registry.                                                                                                                                  |
| K8        | Settled in the tic-tac-toe app's own design, on this platform.                                                                                                                                                                         |
| K9        | Every user-facing string comes from a message catalog; [ADR-0017](../../decisions/0017-use-paraglide-js-for-translations.md) records how a missing French string fails CI.                                                             |
| K10       | The UI components are built on React Aria and follow the mockups; axe-core checks are set in the Step 5 test strategy.                                                                                                                 |

## Decisions

The ADRs that this design relies on:

- [ADR-0014](../../decisions/0014-use-zxing-wasm-to-read-qr-codes.md): read
  QR codes with zxing-wasm (DR-05, DR-12);
- [ADR-0015](../../decisions/0015-use-lean-qr-to-draw-qr-codes.md): draw QR
  codes with lean-qr;
- [ADR-0016](../../decisions/0016-encode-connection-data-in-a-compact-in-house-form.md):
  the compact form of the connection data (DR-08);
- [ADR-0017](../../decisions/0017-use-paraglide-js-for-translations.md):
  translations with Paraglide JS (DR-14, K9);
- [ADR-0018](../../decisions/0018-use-vite-to-build-the-application.md):
  build with Vite;
- [ADR-0019](../../decisions/0019-use-vite-plugin-pwa-for-the-offline-cache.md):
  the offline cache with vite-plugin-pwa (K6, DR-09);
- [ADR-0020](../../decisions/0020-host-on-github-pages.md): hosting on GitHub
  Pages;
- [ADR-0021](../../decisions/0021-use-domain-driven-design.md):
  domain-driven design.

## Sequence diagrams

Each diagram shows one interaction in time order, with the components above
and the messages of the [message protocol](message-protocol.md). Messages
between devices go between transport ports; a QR code goes from a screen to
the camera of the reading device. The session logic reaches the screens only
through the listener given to `subscribe()`, a type that the Session API
declares, and port events reach it through callbacks that each port
declares. Protocol operations, such as `encodeMessage` before
`send(link, bytes)`, appear as notes on the session logic, and the `send`
call itself is drawn only where it adds something, to keep the diagrams
readable. One arrow may carry several messages of the same type and route, listed in its label. Message labels give the body fields that matter; the envelope's
epoch `e` is written as "envelope e" where it matters. A Domain lifeline
stands for the aggregate and the domain services; the domain calls the app's
`validate`, `apply` and `participantsChanged` through `AppStep`, which the
session logic's `AppAdapter` realizes. Where a device's Domain lifeline is not
drawn, the session logic's note names the domain operation.

| Diagram                          | Interaction                                                                                                                                   | Scenarios                         | Components                                                       | Protocol messages                                                                                               |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `sequence-qr-handshake`          | A newcomer and a participant open a link: offer, answer, link.                                                                                | SC-06, SC-07                      | Screens, Session logic, Protocol, Camera, Transport              | the offer and answer codes                                                                                      |
| `sequence-admission`             | The leader admits a newcomer, with its display name, or refuses it.                                                                           | SC-03, SC-04, SC-05, SC-12        | Screens, Session logic, Domain, Protocol, Transport, Storage     | `JoinRequest`, `JoinRefused`, `Welcome`                                                                         |
| `sequence-qr-handshake-failures` | Camera, scanner, version and local network failures; a link that does not open leads to the role swap.                                        | SC-13, SC-14, SC-16               | Screens, Session logic, Protocol, Camera, Transport              | offer, answer and refusal codes                                                                                 |
| `sequence-role-swap`             | After a link that did not open, the roles are swapped; a second failure points to the network.                                                | SC-10, SC-11, SC-15               | Screens, Session logic, Camera, Transport                        | the offer and answer codes                                                                                      |
| `sequence-forwarded-handshake`   | The newcomer links with every participant through forwarded handshakes, or through a relay.                                                   | SC-08, SC-09                      | Session logic, Domain, Protocol, Transport                       | `JoinRequest`, `Entry`, `Welcome`, `ForwardedOffer`, `ForwardedAnswer`, `LinkState`, `Heartbeat`                |
| `sequence-action`                | An action is proposed, validated, numbered and applied in the leader's order, or refused.                                                     | SC-17, SC-18                      | Screens, Session logic, Domain, App contract, Transport, Storage | `ProposeAction`, `ActionRefused`, `Entry`                                                                       |
| `sequence-failover`              | A silent, away or leaving leader is replaced; a former leader's older epoch is refused.                                                       | SC-19, SC-20, SC-21               | Session logic, Domain, Clock, Transport                          | `Heartbeat`, `Away`, `Leave`, `EpochStarted`, `EpochAck`, `EntriesRequest`, `Entries`, `Entry`, `ProposeAction` |
| `sequence-leave`                 | A follower leaves and the others go on; the last participant ends the session.                                                                | SC-29, SC-30                      | Screens, Session logic, Domain, Storage, Transport               | `Leave`, `Entry`                                                                                                |
| `sequence-reconnection`          | A participant is disconnected, keeps its place, then comes back after a disconnection or a reload, as a group of one merged into the session. | SC-22, SC-23, SC-24, SC-25, SC-26 | Screens, Session logic, Domain, Storage, Transport               | `Entry`, `JoinRequest`; the merge's messages through `sequence-merge`                                           |
| `sequence-network-split`         | Each group of a split goes on with its own leader, until a reconnection links them again.                                                     | SC-27, SC-28                      | Session logic, Domain, Transport                                 | `EpochStarted`, `EpochAck`, `Entry`, `ProposeAction`, `JoinRequest`                                             |
| `sequence-merge`                 | Two groups are linked again: one branch is kept, and the participants whose actions were discarded are told.                                  | SC-28                             | Screens, Session logic, Domain, Transport                        | `GroupSummary`, `EpochStarted`, `EpochAck`, `Entry`, `Snapshot`                                                 |

![QR handshake](diagrams/sequence-qr-handshake.svg)

![Admission](diagrams/sequence-admission.svg)

![QR handshake failures](diagrams/sequence-qr-handshake-failures.svg)

![Role swap](diagrams/sequence-role-swap.svg)

![Forwarded handshakes](diagrams/sequence-forwarded-handshake.svg)

![Proposing an action](diagrams/sequence-action.svg)

![Failover](diagrams/sequence-failover.svg)

![Leaving a session](diagrams/sequence-leave.svg)

![Disconnection and reconnection](diagrams/sequence-reconnection.svg)

![Network split](diagrams/sequence-network-split.svg)

![Merging two groups](diagrams/sequence-merge.svg)

Scenarios without a sequence diagram rest on one device, or add no exchange
to those drawn: SC-01 and SC-02 (creating a session, waiting for the
minimum), SC-31 to SC-37 (offline use, languages, app contract events,
accessibility).

## Design classes

The design classes detail the components and their interfaces; their
signatures prevail over the operation names of the tables above. They follow
the [domain-driven design section](#domain-driven-design): the session is the
aggregate, and its root checks every invariant, since the leader's commands
(`admit`, `number`, `readmit`, `disconnect`, `remove`, `startEpoch`) number
the entries themselves and refuse what breaks an invariant, and the
follower's operations (`applyEntry`, `follow`, `adopt`) refuse an entry, an
epoch or a snapshot that breaks one. Every class of the domain is a pure
value: a command returns a new value, with the domain events it raised. Types
are those of TypeScript.

![Domain: the session aggregate](diagrams/class-design-domain.svg)

![Domain: value objects and services](diagrams/class-design-domain-values.svg)

![Domain: handshakes and the mesh](diagrams/class-design-mesh.svg)

![Protocol](diagrams/class-design-protocol.svg)

![Session logic: its structure](diagrams/class-design-session.svg)

![Session logic: what each part uses](diagrams/class-design-session-uses.svg)

![Ports, adapters and fakes](diagrams/class-design-ports.svg)

![App contract](diagrams/class-design-app-contract.svg)

| Class                                                                                                                | Kind                                  | Realizes                                                                                                                        | Diagram                                             |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `Session`                                                                                                            | aggregate root                        | Session (glossary, domain model); its invariants (DDD section); SC-01 to SC-03, SC-12, SC-17, SC-20, SC-26                      | `class-design-domain`                               |
| `Participant`, `ParticipantStatus`                                                                                   | entity, enumeration                   | Participant; seniority as the members' order (SC-21)                                                                            | `class-design-domain`                               |
| `Replica`                                                                                                            | entity                                | Replica: one device's own wrapper around its copy of the aggregate, outside the aggregate (DR-03, SC-25, SC-28)                 | `class-design-domain`                               |
| `Entry`, `EntryKind`                                                                                                 | value object, enumeration             | Entry, the leader's log (message protocol)                                                                                      | `class-design-domain`                               |
| `Action`                                                                                                             | value object                          | Action; proposer and proposal counter (DR-03)                                                                                   | `class-design-domain`                               |
| `Applied`, `Refusal`, `EntryRefusal`                                                                                 | value object, enumerations            | The result of a command, or why it was refused (SC-12, SC-18, SC-20, D-16)                                                      | `class-design-domain`                               |
| `DomainEvent`, `DomainEventKind`                                                                                     | domain event, enumeration             | The domain events of the DDD section (SC-35)                                                                                    | `class-design-domain`                               |
| `AppStep`, `AppJson`                                                                                                 | interface, data type                  | What the domain needs of an app: its pure steps on JSON values                                                                  | `class-design-domain`                               |
| `ParticipantId`, `SessionId`                                                                                         | value object                          | Participant identifier (DR-16); session identifier                                                                              | `class-design-domain-values`                        |
| `DisplayName`                                                                                                        | value object                          | Display name and its length (SC-04, SC-05)                                                                                      | `class-design-domain-values`                        |
| `Epoch`, `LogPoint`, `EpochStart`                                                                                    | value object                          | Epoch; a position in a log; the epoch history of a log (merge)                                                                  | `class-design-domain-values`                        |
| `GroupSummary`                                                                                                       | value object                          | Group summary (D-15, SC-28)                                                                                                     | `class-design-domain-values`                        |
| `AppLimits`                                                                                                          | value object                          | An app's limits and the participant limit (I-01, I-02, D-16)                                                                    | `class-design-domain-values`                        |
| `Language`                                                                                                           | value object                          | Language (SC-32 to SC-34)                                                                                                       | `class-design-domain-values`                        |
| `Leadership`, `Branches`, `DisplayNames`                                                                             | domain service                        | Choice of a leader (SC-19, SC-21); kept branch and fork point (D-15, SC-28); default display name (SC-05)                       | `class-design-domain-values`                        |
| `QrHandshake`, `HandshakeRole`, `QrHandshakeState`, `HandshakeEvent`, `HandshakeFailure`                             | entity, enumerations                  | QR handshake, one device's side of the analysis state diagram `state-qr-handshake` (SC-06, SC-07, SC-10, SC-11, SC-13 to SC-16) | `class-design-mesh`                                 |
| `ForwardedHandshake`, `ForwardedHandshakeState`                                                                      | entity, enumeration                   | Forwarded handshake (SC-08, SC-09, SC-13, DR-02)                                                                                | `class-design-mesh`                                 |
| `Link`, `LinkStatus`                                                                                                 | entity, enumeration                   | Link                                                                                                                            | `class-design-mesh`                                 |
| `Mesh`, `LinkList`                                                                                                   | value object                          | Mesh and relay: routes (IN-04, SC-09, SC-22)                                                                                    | `class-design-mesh`                                 |
| `Codec`, `Constants`, `Invalid`, `Impossible`, `UpdateSide`                                                          | utility, value object, enumeration    | The message protocol's encoding, validation, versions and constants (SC-13, SC-15)                                              | `class-design-protocol`                             |
| `ConnectionData`, `Candidate`, `ProtocolVersions`, `ConnectionKind`, `DtlsSetup`, `AddressFamily`                    | value object, enumerations            | Connection data, offer and answer (ADR-0016)                                                                                    | `class-design-protocol`                             |
| `Envelope`, `MessageType`, `MessageBody` and its subclasses                                                          | value object, enumeration             | Message: the envelope and the 20 message types of the protocol; bodies that carry domain values                                 | `class-design-protocol`                             |
| `SessionApi`, `StateListener`, `ViewState`, `Screen`                                                                 | interface, value object, enumeration  | The Session API and the state the screens show (the mockups' screen states)                                                     | `class-design-session`                              |
| `ParticipantView`, `StatusMessage`, `MessageCode`, `GuidanceMessage`                                                 | value object, enumerations            | Participants as shown; status messages and their announcements (SC-14, SC-34, SC-36, SC-37)                                     | `class-design-session`                              |
| `SessionLogic`, `Ports`                                                                                              | application service, parameter object | The session logic component                                                                                                     | `class-design-session`, `class-design-session-uses` |
| `HandshakeRunner`, `ScanGuidance`                                                                                    | application                           | QR and forwarded handshakes; scan guidance (DR-05, DR-06, SC-36)                                                                | `class-design-session`, `class-design-session-uses` |
| `MeshRunner`, `Connection`                                                                                           | application, value object             | Links, heartbeats, relays, members away (DR-07, SC-09, SC-22, SC-23)                                                            | `class-design-session`, `class-design-session-uses` |
| `LeadershipRunner`, `Role`                                                                                           | application, enumeration              | Elections, epochs, catching up and merges (SC-19 to SC-21, SC-27, SC-28)                                                        | `class-design-session`, `class-design-session-uses` |
| `ActionPipeline`                                                                                                     | application                           | Proposals, numbering and application (SC-17, SC-18, D-16)                                                                       | `class-design-session`, `class-design-session-uses` |
| `AppAdapter`                                                                                                         | application                           | Anticorruption layer between the domain's `AppStep` and the app contract (SC-35)                                                | `class-design-session`, `class-design-app-contract` |
| The 8 port interfaces and their listeners                                                                            | interface                             | The ports table above                                                                                                           | `class-design-ports`                                |
| `Opened`, `LinkId`, `LinkFailure`, `Frame`, `FrameKind`, `CameraFailure`, `PreviewHandle`, `FeedbackKind`, `TimerId` | value object, enumerations            | The ports' own types                                                                                                            | `class-design-ports`                                |
| `SavedRecord`                                                                                                        | value object                          | What the Storage port saves; leaving removes the session (SC-29, SC-30)                                                         | `class-design-ports`                                |
| Browser adapters and fakes, `FakeNetwork`                                                                            | class                                 | The ports table above; FakeNetwork owns the fake transports of one test                                                         | `class-design-ports`                                |
| `AppContract`, `AppParticipant`, `ParticipantsChanged`, `ChangeKind`, `MessageCatalogs`                              | interface, value object, enumeration  | App contract, logic part (IN-18, K7, SC-35)                                                                                     | `class-design-app-contract`                         |
| `AppView`, `AppViewProps`                                                                                            | interface                             | App contract, view part                                                                                                         | `class-design-app-contract`                         |
| `TestAppLogic`                                                                                                       | class                                 | Test fakes: the test app's logic                                                                                                | `class-design-app-contract`                         |

**Beyond the DDD section.** The design adds value objects that the section
does not name: `Entry`, `LogPoint`, `EpochStart`, `GroupSummary`,
`AppLimits`, `SessionId`, `Mesh` and `LinkList`. The replica is an entity
outside the aggregate: the device's own identifier, proposal counter and
pending proposal around its copy of the session, which it changes only
through the aggregate's commands (`record`).

**Where the types live.** `AppJson` is declared by the domain; the SDK
declares its own JSON types for an app's state and actions, and `AppAdapter`
converts them. `MessageCode` and `Unsubscribe` belong to the session logic,
`MessageKey` and `Catalog` to the SDK, `Invalid` and `Impossible` to the
protocol. The participant limit and the display name length are domain
constants (`AppLimits.MAX_PARTICIPANTS`, `DisplayName.MAX_LENGTH`) that the
protocol's validation uses; the protocol's own constants are those of the
wire and of time.

**From the domain model.** Step 2's classes map as follows: `Platform`
becomes the shell, with its app registry and catalogs, and the session logic; `App` and `MessageCatalog`
become the app contract and its catalogs; `Newcomer` is the handshake
runner's `newcomer` until `Welcome`; the `Handshake` generalization becomes
two unrelated entities, since a QR handshake and a forwarded one share no
operation; `SessionState` becomes the presence of a session in the saved
record (none: ended or never started) and `/started`; `AppState` becomes
`appState`; `Relay` becomes the mesh's routes; `Message` and `Heartbeat`
become the protocol's envelope and bodies; `Branch` becomes the part of a log
after the fork point. Of `Participant`'s attributes, `language` stays on each
device and is not shared (SC-34); `qrewVersion` is checked once, in the
connection data (SC-13); `hasUsableCamera` is the Camera port's failure; and
`lastJoinedAt` gives way to the members' order.

**Offer URL.** The shell takes the fragment of an offer's URL, removes it from
the address with `history.replaceState`, and passes it to
`joinFromOffer(fragment)`, so that the session logic uses no browser API. The
composition root gives the session logic the offer URL's start,
`<origin>/qrew/#o=`, which the protocol counts when it fits an offer into one
QR code.

Two questions of the earlier parts are settled here: the Transport port's
link handle comes with the description that `createOffer` and `acceptOffer`
return; the Storage port has no `clear()`, since leaving saves the record
without its session and keeps the preferences. The Clock port gains
`cancelTimer`, which the election and silence timers need, and the Transport
port an event when connectivity checks start, which the linking screen and
`LINK_OPEN_TIMEOUT` need (mockup `sc-07-linking`).

## Notes for the next parts

- The protocol's messages carry no user-facing text: each participant shows
  the texts of its own language (SC-34), so messages carry codes and values.
- Actions not yet numbered in a discarded branch are dropped, and their
  proposers are told (DR-15).
- [ADR-0017](../../decisions/0017-use-paraglide-js-for-translations.md) states how an app's catalogs are added without changing the
  shell's configuration (K7).

## Scenario coverage

`component-platform` allocates the responsibilities of every platform scenario,
SC-01 to SC-37. `component-ports` traces each scenario whose steps need at
least one port: SC-01 (Random, Storage), SC-04 to SC-30 (Camera, Transport,
Clock, Storage, Visibility, Wake lock, Feedback), SC-33 (Storage), SC-35
(Transport) and SC-36 (Camera, Feedback). SC-02, SC-03, SC-31, SC-32, SC-34
and SC-37 need none: they rest on the session logic, the offline cache, the
browser's language or the screens alone.
