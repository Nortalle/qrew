# Platform requirements

Step 1 of the platform: user stories and Gherkin scenarios. They describe
only what the [platform framing](../00-framing/README.md) puts in
[scope](../00-framing/scope.md), with the terms of its
[glossary](../00-framing/glossary.md). The scenarios live in
[features/platform/](../../../features/platform/README.md); every later
diagram, mockup and test cites their IDs.

## User stories

| ID    | Story                                                                                                                                                                              | Scope                       | Goals  | Scenarios                         |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------ | --------------------------------- |
| US-01 | As a creator, I want to create a session with one of Qrew's apps, so that people nearby can join me.                                                                               | IN-01, IN-13                | G1, G2 | SC-01 to SC-03                    |
| US-02 | As a participant, I want the others to know me by a display name, so that we know who is disconnected or whose turn it is.                                                         | IN-12                       | G2, G4 | SC-04, SC-05                      |
| US-03 | As a newcomer, I want to join a session by exchanging QR codes with anyone already in it, so that I take part without a server, an account or an installation.                     | IN-02 to IN-05, IN-15, D-10 | G1, G2 | SC-06 to SC-13                    |
| US-04 | As a newcomer or a participant, I want each expected failure of a QR handshake explained with what to do next, so that someone can still join.                                     | IN-15                       | G1     | SC-14 to SC-16                    |
| US-05 | As a participant, I want every device to apply the same actions in the same order, so that we all see the same app state.                                                          | IN-06                       | G2     | SC-17, SC-18                      |
| US-06 | As a participant, I want the session to go on when any device, the leader's included, leaves or goes silent, so that nobody is indispensable.                                      | IN-07                       | G3     | SC-19 to SC-21                    |
| US-07 | As a participant, I want to know who is disconnected, myself included, so that we understand why the app waits.                                                                    | IN-08                       | G3, G4 | SC-22, SC-23                      |
| US-08 | As a participant, I want to come back where I was after a disconnection or a page reload, so that a short disconnection does not end the activity.                                 | IN-05, IN-09                | G4     | SC-24 to SC-26                    |
| US-09 | As a participant, I want to know when my actions were discarded after a network split, so that I am not misled about the app state.                                                | IN-07, IN-10                | G3     | SC-27, SC-28                      |
| US-10 | As a participant, I want to leave a session when I want, so that I am free to stop without stopping the others.                                                                    | IN-11                       | G2     | SC-29, SC-30                      |
| US-11 | As a participant, I want Qrew to work on a Wi-Fi network without Internet access, once it was opened online, so that we can use it anywhere.                                       | IN-14                       | G5     | SC-31                             |
| US-12 | As a participant, I want Qrew and its apps in my language, so that I understand them.                                                                                              | IN-16                       | G8     | SC-32 to SC-34                    |
| US-13 | As an app developer, I want the platform to tell my app about participants and to give it only validated actions in one order, so that I add an app without changing the platform. | IN-06, IN-13                | G6     | SC-02, SC-03, SC-17, SC-18, SC-35 |

## Scenario index

| ID    | Scenario                                                                       | Feature file                                                            | User story   | Scope        |
| ----- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------- | ------------ | ------------ |
| SC-01 | The creator of a session is its first leader                                   | [session-creation](../../../features/platform/session-creation.feature) | US-01        | IN-01        |
| SC-02 | An app waits for its minimum number of participants                            | [session-creation](../../../features/platform/session-creation.feature) | US-01, US-13 | IN-13        |
| SC-03 | An app starts once it has its minimum number of participants                   | [session-creation](../../../features/platform/session-creation.feature) | US-01, US-13 | IN-13        |
| SC-04 | A newcomer chooses a display name                                              | [display-names](../../../features/platform/display-names.feature)       | US-02        | IN-12        |
| SC-05 | A newcomer who chooses no display name gets a default one                      | [display-names](../../../features/platform/display-names.feature)       | US-02        | IN-12        |
| SC-06 | A participant starts the camera before showing the offer                       | [joining](../../../features/platform/joining.feature)                   | US-03        | IN-02, D-10  |
| SC-07 | A newcomer joins through a QR handshake                                        | [joining](../../../features/platform/joining.feature)                   | US-03        | IN-02, D-10  |
| SC-08 | A newcomer joins through any participant with a single QR handshake            | [joining](../../../features/platform/joining.feature)                   | US-03        | IN-02, IN-03 |
| SC-09 | A participant relays messages when a link cannot be opened                     | [joining](../../../features/platform/joining.feature)                   | US-03        | IN-04        |
| SC-10 | A link that does not open leads to an offer to swap roles                      | [joining](../../../features/platform/joining.feature)                   | US-03        | IN-15, D-10  |
| SC-11 | Swapping roles makes the newcomer show a fresh offer                           | [joining](../../../features/platform/joining.feature)                   | US-03        | IN-15, D-10  |
| SC-12 | A newcomer is refused when the session is full                                 | [joining](../../../features/platform/joining.feature)                   | US-03        | IN-05, IN-15 |
| SC-13 | A newcomer with an incompatible Qrew version is refused                        | [joining](../../../features/platform/joining.feature)                   | US-03        | IN-15        |
| SC-14 | An expected failure during a QR handshake is explained with a next action      | [handshake-errors](../../../features/platform/handshake-errors.feature) | US-04        | IN-15, AS-04 |
| SC-15 | A link that does not open after swapping roles is explained                    | [handshake-errors](../../../features/platform/handshake-errors.feature) | US-04        | IN-15, D-10  |
| SC-16 | A participant without a usable camera cannot start a QR handshake              | [handshake-errors](../../../features/platform/handshake-errors.feature) | US-04        | IN-15, AS-04 |
| SC-17 | Every participant applies the actions in the leader's order                    | [leadership](../../../features/platform/leadership.feature)             | US-05, US-13 | IN-06        |
| SC-18 | An action that the app's rules refuse is applied by no participant             | [leadership](../../../features/platform/leadership.feature)             | US-05, US-13 | IN-06        |
| SC-19 | The participant with the highest seniority replaces a leader who `<event>`     | [leadership](../../../features/platform/leadership.feature)             | US-06        | IN-07, IN-11 |
| SC-20 | Messages from an older epoch are refused                                       | [leadership](../../../features/platform/leadership.feature)             | US-06        | IN-07        |
| SC-21 | A reconnection counts as joining again for seniority                           | [leadership](../../../features/platform/leadership.feature)             | US-06        | IN-07        |
| SC-22 | The other participants are told that a participant is disconnected             | [disconnection](../../../features/platform/disconnection.feature)       | US-07        | IN-08        |
| SC-23 | A participant is told that they are disconnected                               | [disconnection](../../../features/platform/disconnection.feature)       | US-07        | IN-08        |
| SC-24 | A disconnected participant resumes through a QR handshake with any participant | [disconnection](../../../features/platform/disconnection.feature)       | US-08        | IN-09, IN-12 |
| SC-25 | A participant whose page was reloaded resumes from the current app state       | [disconnection](../../../features/platform/disconnection.feature)       | US-08        | IN-09, D-04  |
| SC-26 | A disconnected participant keeps their place in a full session                 | [disconnection](../../../features/platform/disconnection.feature)       | US-08        | IN-05, IN-09 |
| SC-27 | Each group of a network split goes on with its own leader                      | [network-split](../../../features/platform/network-split.feature)       | US-09        | IN-07, IN-10 |
| SC-28 | One branch is kept when the groups of a network split are linked again         | [network-split](../../../features/platform/network-split.feature)       | US-09        | IN-10        |
| SC-29 | A participant leaves and the others go on                                      | [leaving](../../../features/platform/leaving.feature)                   | US-10        | IN-11        |
| SC-30 | The session ends when its last participant leaves                              | [leaving](../../../features/platform/leaving.feature)                   | US-10        | IN-11        |
| SC-31 | Qrew works without Internet access after one online visit, `<mode>`            | [offline-use](../../../features/platform/offline-use.feature)           | US-11        | IN-14        |
| SC-32 | The language follows the browser                                               | [languages](../../../features/platform/languages.feature)               | US-12        | IN-16        |
| SC-33 | A participant changes the language                                             | [languages](../../../features/platform/languages.feature)               | US-12        | IN-16        |
| SC-34 | Participants of one session each use their own language                        | [languages](../../../features/platform/languages.feature)               | US-12        | IN-16        |
| SC-35 | The app is told when a participant `<event>`                                   | [app-contract](../../../features/platform/app-contract.feature)         | US-13        | IN-13        |

## Scope coverage

| Scope item | Scenarios                  | Note                                                                                                       |
| ---------- | -------------------------- | ---------------------------------------------------------------------------------------------------------- |
| IN-01      | SC-01                      |                                                                                                            |
| IN-02      | SC-06, SC-07, SC-08        | The handshake flow follows decision D-10.                                                                  |
| IN-03      | SC-08                      | Which device offers in a forwarded handshake (D-10) is a design rule for Step 4, not observable behaviour. |
| IN-04      | SC-09                      |                                                                                                            |
| IN-05      | SC-12, SC-26               |                                                                                                            |
| IN-06      | SC-17, SC-18               |                                                                                                            |
| IN-07      | SC-19, SC-20, SC-21, SC-27 |                                                                                                            |
| IN-08      | SC-22, SC-23               |                                                                                                            |
| IN-09      | SC-24, SC-25, SC-26        |                                                                                                            |
| IN-10      | SC-28                      | Which branch is kept is open question Q-09; the scenario holds for any answer.                             |
| IN-11      | SC-19, SC-29, SC-30        |                                                                                                            |
| IN-12      | SC-04, SC-05, SC-24        |                                                                                                            |
| IN-13      | SC-02, SC-03, SC-12, SC-35 | Validation and order of actions: SC-17, SC-18.                                                             |
| IN-14      | SC-31                      |                                                                                                            |
| IN-15      | SC-10 to SC-16             | Every failure listed in IN-15 has a row or a scenario.                                                     |
| IN-16      | SC-32, SC-33, SC-34        |                                                                                                            |
| IN-17      | none here                  | Tic-tac-toe has its own requirements (`TTT-SC-xx`) in `docs/apps/tictactoe/01-requirements/`.              |
| IN-18      | none here                  | The shared counter gets its own framing and requirements when it is built.                                 |

## Success criteria

| Criterion | Scenarios    | Checked outside Gherkin                                                                                |
| --------- | ------------ | ------------------------------------------------------------------------------------------------------ |
| K1        | SC-06, SC-07 | The 60-second limit for a first-time user is a manual, timed test.                                     |
| K2        | none         | An end-to-end test records every request and the ICE servers configured during a session.              |
| K3        | SC-17        | The end-to-end test runs SC-17 with 8 participants; the manual run uses 4 real devices and 3 browsers. |
| K4        | SC-19        |                                                                                                        |
| K5        | SC-25        |                                                                                                        |
| K6        | SC-31        | Run manually, in airplane mode with Wi-Fi on.                                                          |
| K7        | none         | Checked in the second tiny app's pull request.                                                         |
| K8        | none here    | Tic-tac-toe requirements.                                                                              |
| K9        | SC-32, SC-33 | A CI check fails when a message catalog misses a string.                                               |

## Interpretations

Where the scope is silent, the scenarios apply the readings below. They are
validated by the maintainer with this step.

| ID   | Scope left open                                                      | Reading applied                                                                                                                                                                                                                                                                                                                          | Scope        | Scenarios    |
| ---- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------ |
| I-01 | What the platform does with an app's minimum number of participants. | The app does not run until the session reaches the minimum; the creator's device shows how many participants are still needed. If the number later falls below the minimum, the app is told (SC-35) and decides what to do.                                                                                                              | IN-13        | SC-02, SC-03 |
| I-02 | Whether a disconnected participant counts toward the limit.          | Yes: a disconnected participant keeps their place until they leave, so they can always come back. Consequence, accepted by the maintainer: a participant who never comes back (for example, a dead battery) keeps the place for the rest of the session, since nobody can remove a participant (OUT-03); the others start a new session. | IN-05, IN-09 | SC-26        |
| I-03 | Whether the creator has a display name.                              | Creating a session counts as joining it: the creator chooses a display name or gets the default one.                                                                                                                                                                                                                                     | IN-12        | SC-04, SC-05 |
| I-04 | Which language a browser in another language gets.                   | English, the source locale.                                                                                                                                                                                                                                                                                                              | IN-16        | SC-32        |
| I-05 | Whether all participants of a session share one language.            | No: each participant sees Qrew in their own language.                                                                                                                                                                                                                                                                                    | IN-16        | SC-34        |
| I-06 | Whether leaving and being disconnected are told apart.               | Yes: the others see that a participant left, which is final, or is disconnected, who may come back; the app is told which one.                                                                                                                                                                                                           | IN-08, IN-11 | SC-29, SC-35 |
| I-07 | Who is told about incompatible versions.                             | Both devices of the QR handshake, with which one must update Qrew.                                                                                                                                                                                                                                                                       | IN-15        | SC-13        |
| I-08 | When "connection impossible on this network" is reported.            | After swapping roles (D-10) also failed; the first failure only offers to swap roles.                                                                                                                                                                                                                                                    | IN-15, D-10  | SC-10, SC-15 |
| I-09 | How the groups of a network split meet again.                        | Through a reconnection (a QR handshake) between one participant of each group, since closed links cannot reopen without new signaling (C2).                                                                                                                                                                                              | IN-10        | SC-28        |
| I-10 | Whether default display names can repeat.                            | No: the number of a default display name is one that no other participant of the session has.                                                                                                                                                                                                                                            | IN-12        | SC-05        |
| I-11 | Whether a display name survives a reconnection.                      | Yes: a reconnection keeps the participant's display name, although it counts as joining again for seniority.                                                                                                                                                                                                                             | IN-09, IN-12 | SC-24        |
| I-12 | Who a device is after a page reload.                                 | The same participant as before the reload, thanks to the replica kept on the device (D-04), not a newcomer.                                                                                                                                                                                                                              | IN-09        | SC-25        |
| I-13 | When a full session refuses a newcomer.                              | After the QR handshake: a participant can still start one, and the newcomer is then told that the session is full.                                                                                                                                                                                                                       | IN-05        | SC-12        |

## Not covered by scenarios

- Adding an app does not change the platform (K7): checked in the pull request
  of the second tiny app.
- In a forwarded handshake, the offer comes from a device that publishes local
  addresses (D-10): a design rule, specified in Step 4 and tested there.
- An action sent to a leader that disappears before numbering it is resent to
  the new leader without being applied twice
  ([ADR-0010](../../decisions/0010-use-mesh-with-elected-leader.md),
  consequences): a design rule for Step 4, observable through SC-17 and SC-19.

## Changes to the framing

- Glossary: new terms "Display name", "In-page scanner", "Qrew version" and
  "Role swap", used by the scope (IN-12, IN-15, D-10) and by the scenarios.
