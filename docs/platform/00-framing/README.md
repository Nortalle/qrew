# Platform framing

Step 0 of the platform. This folder is the contract for every later step:
requirements, analysis, mockups, design and tests only describe what is in
scope here, using the terms of the glossary.

| Document                               | Content                                                        |
| -------------------------------------- | -------------------------------------------------------------- |
| This file                              | Vision, users, goals, success criteria, constraints            |
| [scope.md](scope.md)                   | In scope, out of scope, assumptions, decisions, open questions |
| [glossary.md](glossary.md)             | Domain terms                                                   |
| [risks.md](risks.md)                   | Risk register with sources                                     |
| [topology-study.md](topology-study.md) | Study behind the session topology decision                     |
| [spike.md](spike.md)                   | Feasibility spike: plan, results and consequences              |

Decisions taken during this step are in [docs/decisions/](../../decisions/README.md).

## Vision

Qrew lets people in the same room play or work together on their own phones and
laptops, with nothing to install and no account. Someone opens Qrew and creates
a session; the others join by exchanging QR codes with anyone already in it.
The devices then talk directly to each other over the local Wi-Fi: no server
ever sees what they exchange, and the session goes on if any one device
leaves. Developers can add new apps to Qrew.

## Users

- **Participant:** a person taking part in a session, with the one device they
  use.
- **Creator:** the participant who creates a session and picks its app.
- **App developer:** a contributor who builds a new app for Qrew.

All participants are in the same place, on the same Wi-Fi network.

## Goals

- **G1** Nearby devices connect to each other without any server, by
  exchanging QR codes.
- **G2** Several participants can take part in one session.
- **G3** No participant is indispensable: the session goes on when any device,
  the creator's included, leaves or goes silent.
- **G4** A short disconnection does not end the activity: the participant comes
  back and continues where they were.
- **G5** Qrew works on a local network without Internet access once it has been
  opened online.
- **G6** Adding a new app is easy and does not require changes to the platform.
- **G7** The platform is proven by real apps: tic-tac-toe, and a second tiny app
  that validates the app contract.
- **G8** Qrew and its apps are usable in English and in French.
- **G9** Qrew and its apps are accessible: people who use a keyboard, a screen
  reader, zoom or a high contrast mode can take part like anyone else, on
  their own, QR handshakes included
  ([D-13](scope.md#decisions-taken-during-framing), [R-18](risks.md)).

## Success criteria

| ID  | Criterion                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Goal         |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| K1  | Two phones on the same home Wi-Fi go from opening Qrew to a connected session in under 60 seconds, for a first-time user (manual test).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | G1           |
| K2  | During a session, the only HTTP requests go to Qrew's own origin, and no ICE server is configured (end-to-end test; [D-14](scope.md#decisions-taken-during-framing)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | G1           |
| K3  | A session of 8 participants shows the same app state on every device (end-to-end test with a fake transport), and so does a session of at least 4 real devices on at least 3 different supported browsers (manual test). The real devices have a usable camera ([AS-04](scope.md#assumptions)).                                                                                                                                                                                                                                                                                                                                                                                                                                                          | [G2](#goals) |
| K4  | When the leader's device goes silent, the other participants continue within 10 seconds, without any scan (end-to-end test with a fake transport, and manual test).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | G3           |
| K5  | After a participant's page is reloaded, the participant rejoins through a QR handshake with any other participant and sees the current app state (end-to-end test).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | G4           |
| K6  | After one online visit, a device in airplane mode with Wi-Fi on a network without Internet opens Qrew and creates or joins a session (manual test).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | G5           |
| K7  | The second tiny app is added without changing the platform (`packages/core`, `packages/sdk`, `packages/ui-kit`, the shell) beyond registering the app (checked in its pull request).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | G6           |
| K8  | A full tic-tac-toe game is played between two devices of different supported browsers (end-to-end and manual tests). The real devices have a usable camera ([AS-04](scope.md#assumptions)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | G7           |
| K9  | Every user-facing string exists in English and French; a missing translation fails CI.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | G8           |
| K10 | Every state reached by a scenario, in the shell and in each app, has no axe-core violation of the rules tagged `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa` in end-to-end tests. Before each release, a manual check of every scenario finds no barrier: with the keyboard only; with VoiceOver on iOS Safari, TalkBack on Android Chrome and NVDA on Windows Chrome; at 200% zoom and at a width of 320 CSS pixels (reflow); in Windows forced colors mode with Chrome; and with the contrast settings of iOS (Increase Contrast) and Android (high contrast text). Sources: [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [axe-core tags](https://github.com/dequelabs/axe-core/blob/develop/doc/API.md#axe-core-tags) (checked 2026-12-20). | G9           |

## Constraints

Imposed by the maintainer; not reopened in later steps. Each one names its
source.

- **C1** Static web application: HTML, CSS and JavaScript files served as-is.
  No backend operated by the project. (Maintainer brief.)
- **C2** Serverless signaling: devices exchange connection data through QR
  codes and through data channels already open between participants, never
  through a signaling server. No third-party STUN or TURN server is
  used ([D-14](scope.md#decisions-taken-during-framing)). (Maintainer brief; forwarding over open
  data channels follows from [D-01](scope.md#decisions-taken-during-framing).)
- **C3** Devices are on the same local network. (Maintainer brief.)
- **C4** Served over HTTPS, because camera access is only available in a
  secure context (HTTPS, or `localhost` during development). (Maintainer
  brief; [MDN, getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia),
  checked 2026-12-19.)
- **C5** Supported browsers, tested: the two latest major versions of Chrome on
  Android and of Safari on iOS, and the two latest versions of Chrome, Firefox
  and Safari on desktop. (Maintainer decision
  [D-02](scope.md#decisions-taken-during-framing), 2026-12-19.)
- **C6** Internationalized: English source, French first translation, per-app
  message catalogs plus one for the platform. Documentation stays English.
  (Maintainer brief; per-app catalogs from the `project-conventions` skill.)
- **C7** Open source under the MIT license. (Maintainer brief.)
- **C8** Built with the documented step-by-step process (see
  [CLAUDE.md](../../../CLAUDE.md)). (Maintainer brief.)
- **C9** Accessibility first: when an accessibility need conflicts with
  another design wish, accessibility wins; the baseline is WCAG 2.2 level AA.
  (Maintainer decision [D-11](scope.md#decisions-taken-during-framing),
  2026-12-20.)

The session topology (full mesh with an elected leader) is a decision, not a
constraint: see [ADR-0010](../../decisions/0010-use-mesh-with-elected-leader.md).
