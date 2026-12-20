# Platform analysis

Step 2 of the platform: use cases, domain model, state diagrams and activity
diagram. They structure the [Step 1 requirements](../01-requirements/README.md)
and add no behaviour: every element traces to scenarios (`SC-xx`), and the
words come from the [glossary](../00-framing/glossary.md). Analysis stays free
of technology; how the code realizes it is Step 4.

## Use cases

![Platform use cases](diagrams/usecase-platform.svg)

| ID    | Use case                         | Primary actor         | Goal                                                                                                    | User stories               | Scenarios                                              |
| ----- | -------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------ |
| UC-01 | Create a session                 | Creator               | Start a session with one app so that others can join.                                                   | US-01, US-11               | SC-01, SC-02, SC-03, SC-31                             |
| UC-02 | Join a session                   | Newcomer              | Become a participant through a QR handshake with any participant.                                       | US-03, US-04, US-08, US-11 | SC-07, SC-08, SC-09, SC-12, SC-13, SC-14, SC-26, SC-31 |
| UC-03 | Start a QR handshake             | Participant           | Let a newcomer join, or a disconnected participant come back.                                           | US-03, US-04               | SC-06, SC-07, SC-14, SC-16                             |
| UC-04 | Swap roles                       | (extension)           | Try again with the newcomer showing the offer when the link failed.                                     | US-03, US-04               | SC-10, SC-11, SC-15                                    |
| UC-05 | Choose a display name            | (extension)           | Be known by a chosen name instead of the default one.                                                   | US-02                      | SC-04, SC-05                                           |
| UC-06 | Propose an action                | Participant           | Change the app state, in the leader's order for everyone.                                               | US-05, US-13               | SC-17, SC-18                                           |
| UC-07 | Come back through a reconnection | Participant           | Resume from the current app state after a disconnection or a reload.                                    | US-08, US-09               | SC-24, SC-25, SC-28                                    |
| UC-08 | Leave a session                  | Participant           | Stop taking part without stopping the others.                                                           | US-06, US-10               | SC-19, SC-29, SC-30                                    |
| UC-09 | Choose the language              | Participant, Newcomer | Use Qrew and its apps in English or French.                                                             | US-12                      | SC-32, SC-33, SC-34                                    |
| UC-10 | Add an app                       | App developer         | Build an app that the platform tells about participants and gives only validated actions, in one order. | US-13                      | SC-02, SC-03, SC-17, SC-18, SC-35                      |

UC-04 and UC-05 have no primary actor of their own: they extend the use cases
of the newcomer, the creator and the participant. Behaviour the platform does
on its own, with no actor goal, is in the state diagrams: failover and epochs
(SC-19, SC-20, SC-21, SC-27), disconnection notices (SC-22, SC-23) and network
splits (SC-27, SC-28).

## Domain model

![Platform domain model](diagrams/class-domain.svg)

| Class                                      | Glossary term or source                                                                                                               |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Platform                                   | Platform; it builds the apps in and has its own message catalogs                                                                      |
| Session, SessionState                      | Session; states from SC-01 to SC-03 and SC-30                                                                                         |
| App                                        | App; minimum and maximum number of participants from IN-13                                                                            |
| MessageCatalog, Language                   | Message catalog, one per locale for the platform and for each app; English and French from IN-16                                      |
| Participant, ParticipantStatus             | Participant, Disconnected, Display name, Seniority, Qrew version, Usable camera                                                       |
| Newcomer                                   | Newcomer                                                                                                                              |
| Epoch                                      | Epoch, Leader (the participant who leads the epoch)                                                                                   |
| Link, Relay                                | Link, Relay; a relay is a class because it ties three participants, while Leader is only a role in an epoch                           |
| Message, Action, Heartbeat                 | Message, Action, Heartbeat                                                                                                            |
| Replica, AppState, Branch                  | Replica, App state, Branch                                                                                                            |
| Handshake, QrHandshake, ForwardedHandshake | QR handshake (with or without a role swap), Forwarded handshake, Reconnection (a QR handshake through which a participant comes back) |
| ConnectionData, Offer, Answer              | Connection data, Offer, Answer                                                                                                        |

Glossary terms with no class: Creator, Leader and Follower are roles of a
participant (the first leader, the participant who leads an epoch, and the
others); ICE candidate and Local address belong to the forwarded handshake
rule of D-10, a Step 4 design rule; Data channel,
Connectivity check, ICE, Signaling and Transport describe how links work, not
data the scenarios hold; Failover, Resume, Network split, Role swap, Offline
use and Installed app are behaviour, in the state diagrams; Mesh is the set of
links; Shell, In-page scanner, STUN server and Spike are parts of
Qrew or of the process.

## State diagrams

| Diagram                                               | Object                             | Point of view    | Scenarios                                                                   |
| ----------------------------------------------------- | ---------------------------------- | ---------------- | --------------------------------------------------------------------------- |
| [state-session](diagrams/state-session.svg)           | Session                            | Its participants | SC-01, SC-02, SC-03, SC-29, SC-30, SC-35                                    |
| [state-participant](diagrams/state-participant.svg)   | Participant                        | The session      | SC-01, SC-07, SC-21, SC-22, SC-23, SC-24, SC-25, SC-26, SC-27, SC-28, SC-29 |
| [state-qr-handshake](diagrams/state-qr-handshake.svg) | QR handshake                       | Its two devices  | SC-06, SC-07, SC-10, SC-11, SC-14, SC-15, SC-16                             |
| [state-leadership](diagrams/state-leadership.svg)     | Participant, as leader or follower | Its group        | SC-01, SC-17, SC-18, SC-19, SC-20, SC-21, SC-27, SC-28                      |

![Session states](diagrams/state-session.svg)

![Participant states](diagrams/state-participant.svg)

![QR handshake states](diagrams/state-qr-handshake.svg)

![Leadership states](diagrams/state-leadership.svg)

## Activity diagram

Joining a session, from the first QR handshake to the last forwarded
handshake. Swimlanes: the participant's device that shows the first offer,
the newcomer's device, and the other participants' devices. Scenarios: SC-06
to SC-16.

![Join a session](diagrams/activity-join-session.svg)

## Scenario coverage

Every Step 1 scenario appears in at least one analysis diagram, except SC-36
and SC-37. Those two were added after this analysis was frozen, with the
accessibility baseline (D-11, D-13): they describe announcements and focus,
which are user interface behaviour, not domain states. They are traced by the
Step 3 mockups.

| Scenario | Diagrams                                                                    |
| -------- | --------------------------------------------------------------------------- |
| SC-01    | use cases, domain model, state-session, state-participant, state-leadership |
| SC-02    | use cases, domain model, state-session                                      |
| SC-03    | use cases, domain model, state-session                                      |
| SC-04    | use cases, domain model                                                     |
| SC-05    | use cases, domain model                                                     |
| SC-06    | use cases, state-qr-handshake, activity                                     |
| SC-07    | use cases, domain model, state-participant, state-qr-handshake, activity    |
| SC-08    | use cases, domain model, activity                                           |
| SC-09    | use cases, domain model, activity                                           |
| SC-10    | use cases, state-qr-handshake, activity                                     |
| SC-11    | use cases, domain model, state-qr-handshake, activity                       |
| SC-12    | use cases, domain model, activity                                           |
| SC-13    | use cases, domain model, activity                                           |
| SC-14    | use cases, state-qr-handshake, activity                                     |
| SC-15    | use cases, state-qr-handshake, activity                                     |
| SC-16    | use cases, domain model, state-qr-handshake, activity                       |
| SC-17    | use cases, domain model, state-leadership                                   |
| SC-18    | use cases, domain model, state-leadership                                   |
| SC-19    | use cases, domain model, state-leadership                                   |
| SC-20    | domain model, state-leadership                                              |
| SC-21    | domain model, state-participant, state-leadership                           |
| SC-22    | domain model, state-participant                                             |
| SC-23    | state-participant                                                           |
| SC-24    | use cases, domain model, state-participant                                  |
| SC-25    | use cases, domain model, state-participant                                  |
| SC-26    | use cases, domain model, state-participant                                  |
| SC-27    | domain model, state-participant, state-leadership                           |
| SC-28    | use cases, domain model, state-participant, state-leadership                |
| SC-29    | use cases, domain model, state-session, state-participant                   |
| SC-30    | use cases, domain model, state-session                                      |
| SC-31    | use cases                                                                   |
| SC-32    | use cases, domain model                                                     |
| SC-33    | use cases, domain model                                                     |
| SC-34    | use cases, domain model                                                     |
| SC-35    | use cases, domain model, state-session                                      |
| SC-36    | none: user interface behaviour, traced by the Step 3 mockups                |
| SC-37    | none: user interface behaviour, traced by the Step 3 mockups                |
