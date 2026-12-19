# Platform scope

Part of the [platform framing](README.md). Terms are defined in the
[glossary](glossary.md).

## In scope

| ID    | Capability                                                                                                                                                                                                                                              | Goals  |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| IN-01 | A participant creates a session from the shell and picks its app. The creator is the first leader.                                                                                                                                                      | G1, G2 |
| IN-02 | A newcomer joins through a QR handshake with **any** participant already in the session. Which device shows and which scans each code is decided by [Q-08](#open-questions).                                                                            | G1     |
| IN-03 | The handshakes between the newcomer and the other participants are forwarded over data channels already open: no further scan.                                                                                                                          | G1, G2 |
| IN-04 | Full mesh: every participant has a link with every other one. When a link cannot be opened, a participant linked to both acts as a relay.                                                                                                               | G2, G3 |
| IN-05 | A session has at most 8 participants, or fewer if its app accepts fewer (D-03). A newcomer beyond that limit is refused with a "session full" message.                                                                                                  | G2     |
| IN-06 | One participant, the leader, validates every app action against the app's rules and gives it a sequence number; every participant applies the actions in that order.                                                                                    | G2     |
| IN-07 | Leader failover: when the leader stops sending heartbeats, the remaining participant with the highest seniority becomes leader of a new epoch, without any scan; messages from older epochs are refused.                                                | G3     |
| IN-08 | Every participant is told when another participant is disconnected, and a participant is told when they are themselves disconnected.                                                                                                                    | G3, G4 |
| IN-09 | Reconnection with resume: a disconnected participant, including one whose page was reloaded, rejoins through a QR handshake with any participant and continues from the current app state. Each participant keeps their replica on their device (D-04). | G4     |
| IN-10 | After a network split, when the halves reconnect, one branch is kept and the participants whose actions were discarded are told so.                                                                                                                     | G3     |
| IN-11 | A participant can leave a session. The session ends when its last participant leaves.                                                                                                                                                                   | G2     |
| IN-12 | Participants can choose a display name when joining; the default is "Participant" followed by a number. Decided by the maintainer (D-05) so that participants know who is disconnected or whose turn it is.                                             | G2, G4 |
| IN-13 | The app contract: an app declares the minimum and maximum number of participants it accepts, validates and applies actions, and is told about participants joining, leaving and being disconnected. Apps are built into Qrew.                           | G6     |
| IN-14 | Offline use: after one online visit, Qrew opens without Internet access, in the browser or installed on the home screen, and sessions work on the local network.                                                                                        | G5     |
| IN-15 | Clear error messages with a next action for the expected failures: camera denied or missing, QR code not readable, connection impossible on this network, local network access denied by the browser, session full, incompatible Qrew versions.         | G1     |
| IN-16 | The shell and every app are available in English and French; the language follows the browser and can be changed.                                                                                                                                       | G8     |
| IN-17 | The tic-tac-toe app (framed separately in `docs/apps/tictactoe/`).                                                                                                                                                                                      | G7     |
| IN-18 | A second tiny app (a shared counter) that validates the app contract before it is frozen.                                                                                                                                                               | G6, G7 |

## Out of scope

| ID     | Excluded                                                                  | Reason                                                                                                                                                                                       |
| ------ | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OUT-01 | Connecting devices on different networks or over the Internet             | It needs Internet relay (TURN) servers, which a static app without a backend ([C1](README.md#constraints)) cannot operate, and [C3](README.md#constraints) limits Qrew to one local network. |
| OUT-02 | Accounts, sign-in, user profiles                                          | Being in the same room and scanning a code is the only trust needed.                                                                                                                         |
| OUT-03 | Removing a participant, or approving a newcomer before it joins           | Scanning a code in person is the consent; no goal needs moderation.                                                                                                                          |
| OUT-04 | Changing the app during a session                                         | Starting a new session is enough; no goal needs it.                                                                                                                                          |
| OUT-05 | Majority voting to prevent split brain                                    | With two devices the majority is both, so any disconnection would stop most sessions; IN-10 handles splits instead.                                                                          |
| OUT-06 | Working through a network split without losing actions (CRDT-style merge) | Such a merge cannot settle simultaneous actions, which the planned apps need (D-09).                                                                                                         |
| OUT-07 | Audio and video streams                                                   | No goal needs them; data channels only.                                                                                                                                                      |
| OUT-08 | Loading third-party apps at runtime                                       | Apps are built into Qrew; runtime loading raises security issues no goal needs.                                                                                                              |
| OUT-09 | Keeping history across sessions (scores, past games)                      | Resume covers one session only.                                                                                                                                                              |
| OUT-10 | Native apps and app stores                                                | Contradicts [C1](README.md#constraints); the installable web app covers [G5](README.md#goals).                                                                                               |
| OUT-11 | Languages other than English and French                                   | The catalogs make adding a language possible later.                                                                                                                                          |
| OUT-12 | Joining by typing connection data by hand                                 | The connection data is hundreds of characters long, too error-prone to type.                                                                                                                 |
| OUT-13 | Browsers other than those of [C5](README.md#constraints)                  | They may work, but they are not tested.                                                                                                                                                      |
| OUT-14 | Ending a session for everyone at once                                     | Each participant leaves when they want; no goal needs one participant to end it for the others.                                                                                              |
| OUT-15 | Watching a session without taking part (spectators)                       | No goal needs it; the participant limit of the app applies to everyone.                                                                                                                      |

## Assumptions

| ID    | Assumption                                                                                                              | If false                                                                                                                        |
| ----- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| AS-01 | Devices on the same Wi-Fi can reach each other directly (no client isolation).                                          | The connection fails; Qrew explains why and suggests another network (IN-15, [R-03](risks.md)).                                 |
| AS-02 | The connection data of one side, once compacted, fits in one QR code readable from a screen.                            | Split it over several QR codes, at the cost of a slower handshake ([R-02](risks.md)).                                           |
| AS-03 | Users open Qrew online at least once before using it offline.                                                           | Offline use is impossible for that device until it goes online once.                                                            |
| AS-04 | In each first QR handshake, one device can show a code and the other can scan it; at least one of the two has a camera. | Two devices without a camera cannot connect to each other directly; one of them joins through a third participant that has one. |
| AS-05 | Participants keep Qrew in the foreground most of the time.                                                              | Frequent disconnections and leader changes; resume and failover limit the impact ([R-05, R-12](risks.md)).                      |
| AS-06 | The browser keeps Qrew's offline files and the saved replica between visits.                                            | Offline use or resume after a reload fails for that device; it must go online or rejoin from scratch ([R-16](risks.md)).        |

## Decisions taken during framing

Taken by the maintainer on 2026-12-19.

| ID   | Decision                                                                                                                                                                        | Recorded in                                                                      |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| D-01 | Session topology: full mesh with an elected leader (model 3 of the [topology study](topology-study.md)).                                                                        | [ADR-0010](../../decisions/0010-use-mesh-with-elected-leader.md), IN-04 to IN-07 |
| D-02 | Supported browsers: mobile and desktop, as listed in C5.                                                                                                                        | C5                                                                               |
| D-03 | At most 8 participants per session (former question Q-01).                                                                                                                      | IN-05                                                                            |
| D-04 | Resume covers every participant, including after a page reload; each participant keeps its replica on its device (former question Q-02).                                        | IN-09                                                                            |
| D-05 | Optional display names (former question Q-06).                                                                                                                                  | IN-12                                                                            |
| D-06 | Offline use is in scope for v1.                                                                                                                                                 | IN-14                                                                            |
| D-07 | Reconnection resumes the app state instead of only reporting the disconnection.                                                                                                 | IN-09                                                                            |
| D-08 | A feasibility spike on real devices runs after this framing is frozen and before Step 1: throwaway code on a `spike/` branch, results documented. The same applies to each app. | [risks.md](risks.md), [CLAUDE.md](../../../CLAUDE.md)                            |
| D-09 | Planned future apps include quizzes and a role-playing game, which need rules that settle simultaneous actions; this is why model 3 was chosen.                                 | [ADR-0010](../../decisions/0010-use-mesh-with-elected-leader.md)                 |

## Open questions

None of them blocks Step 1. Q-08 shapes the wording of the join scenarios, but
the spike answers it before Step 1 starts.

| ID   | Question                                                                                                                                       | Owner                              | Answer by               | Blocks Step 1 |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ----------------------- | ------------- |
| Q-05 | Accessibility baseline (keyboard use, screen reader labels, contrast)? Proposal: WCAG 2.2 AA for the shell and apps, as a new goal.            | Maintainer                         | Before Step 3           | No            |
| Q-07 | Are third-party STUN servers acceptable when online, to help connections that fail on the local network? Proposal: no, to keep G5 and K2 true. | Maintainer                         | Before Step 4           | No            |
| Q-08 | Handshake flow: which device shows and which scans each code, and whether the offer is put in a URL opened by the phone's camera app.          | Maintainer, on the spike's results | End of the spike (D-08) | No            |
| Q-09 | Which branch is kept after a network split? Proposal: the branch of the larger group; on a tie, the higher epoch.                              | Maintainer                         | Before Step 4           | No            |

Question numbers Q-01, Q-02, Q-03, Q-04 and Q-06 were used in earlier drafts:
Q-01, Q-02 and Q-06 are now D-03 to D-05, Q-03 is Q-07 and Q-04 is Q-08.
