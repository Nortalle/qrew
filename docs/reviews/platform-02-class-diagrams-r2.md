# Review: platform domain model, second round (class-diagrams)

- Date: 2026-12-19
- Reviewer: subagent, skill `class-diagrams`
- Inputs: `docs/platform/02-analysis/diagrams/class-domain.puml` and its
  `.svg` (rendered to PNG for inspection), "Domain model" and "Scenario
  coverage" sections of `docs/platform/02-analysis/README.md`, first report
  `docs/reviews/platform-02-class-diagrams.md`, the traced scenarios in
  `features/platform/*.feature`, `docs/platform/01-requirements/README.md`
  (interpretations I-01 to I-13), `docs/platform/00-framing/scope.md`,
  `glossary.md`, `README.md`,
  `docs/decisions/0010-use-mesh-with-elected-leader.md`, `CLAUDE.md`; for
  consistency only, `diagrams/state-session.puml`
- Verdict: approved with corrections

`bash scripts/diagrams.sh check` reports that all 7 diagrams compile and their
SVGs are up to date.

## Status of the first-round findings

| ID  | Status          | Evidence                                                                                                                                                                                              |
| --- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | fixed           | Session note now reads `{the app starts once participants reach app.minParticipants (I-01)}`; it no longer claims the app stops below the minimum. `state-session.puml` states the later drop (I-01). |
| F2  | fixed           | `Epoch "0..1" -- "*" Action` plus the note `{numbered only when the app's rules accept it}`; `Replica "*" o-- "*" Action`; `Branch "0..1" o-- "*" Action`.                                            |
| F3  | fixed           | Association renamed `with`; the QrHandshake note states that after a role swap the other device shows a fresh offer (D-10); `roleSwapped: Boolean` added.                                             |
| F4  | fixed           | `Session "1" *-- "0..8" Participant` and the note `{no participant only when state = ended}`.                                                                                                         |
| F5  | fixed           | `Epoch "*" -- "0..1" Participant : led by >` reads correctly and lets a leader leave.                                                                                                                 |
| F6  | fixed           | `Link "1..*" -- "*" Message` and `Participant "0..1" -- "*" Action : proposes`.                                                                                                                       |
| F7  | fixed           | The `' Traces:` comment and the "domain model" entries of the coverage table now list the same 29 scenarios (SC-06, SC-10, SC-14, SC-15, SC-23, SC-31 absent from both).                              |
| F8  | fixed, with N1  | `Platform "1" *-- "2" MessageCatalog` added and the README explains it; the double composition introduces a multiplicity problem (N1).                                                                |
| F9  | fixed           | Relay note `{the relaying participant has a link with both; the two have no link with each other}`; README says why Relay is a class and Leader a role.                                               |
| F10 | partially fixed | The Epoch note now sits next to Epoch. The Relay, QrHandshake and Newcomer lines still meet Participant at one point on its left side, with stacked multiplicities (see N3).                          |
| F11 | fixed           | `IceCandidate` and `CandidateKind` removed; the README lists ICE candidate and Local address as a Step 4 design rule (D-10).                                                                          |

## Findings

| ID  | Checklist item | Severity | Location                                                 | Finding                                                                                                                                                                                                                                                                                                                  | Proposed correction                                                                                                                                                     |
| --- | -------------- | -------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N1  | M2, M3         | major    | `class-domain.puml:72, 74`                               | `Platform "1" *-- "2" MessageCatalog` and `App "1" *-- "2" MessageCatalog` both put `1` on the whole's end, so every catalog must belong to a platform AND to an app at once. That contradicts the glossary ("one for the platform and one per app") and UML composition, where a part has at most one owner.            | Make both whole ends `0..1` and add a note `{each message catalog belongs to either the platform or one app}` (or a `{xor}` constraint between the two associations).   |
| N2  | M1, M5         | minor    | `README.md:38` and `README.md:58`                        | The table maps the `Platform` class to the glossary term Platform, but the paragraph "Glossary terms with no class" still lists Platform among "parts of Qrew or of the process". The README contradicts itself and the diagram.                                                                                         | Remove "Platform" from the "no class" list (keep Shell, In-page scanner, STUN server, Spike).                                                                           |
| N3  | m2             | minor    | rendered diagram, left side of Participant; Link; Branch | (remaining part of F10) The Relay (`relaying`, `between`), QrHandshake (`with`) and Newcomer (`becomes`) lines converge on one point of Participant: the labels "0..1", "2", "1" overlap and cannot be assigned to their lines. Smaller overlaps: "1.._" and "0..1" touch above Link, "0..1" and "_" touch below Branch. | Spread the ends with hidden links or `-left-`/`-down-` directions (for example Relay below Participant, Newcomer above), or add role names so each end is identifiable. |

## Checklist results

| Item | Result (pass, fail, n/a) | Note                                                                                                                                                                                            |
| ---- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1   | pass                     | Compiles, SVG up to date; real UML class diagram with abstract classes, enumerations, generalizations, compositions, aggregations and multiplicities.                                           |
| B2   | pass                     | First-round contradictions with I-01, SC-17, SC-18, SC-27/28, D-10 and IN-11 are resolved; the concepts the traced scenarios rely on are present. N1 is a multiplicity error recorded under M2. |
| B3   | pass                     | No library, browser API or code type; ICE candidate moved to Step 4.                                                                                                                            |
| M1   | pass                     | Class names are glossary terms; platform catalogs now modelled; absences explained (N2 is a wording slip in that explanation, minor).                                                           |
| M2   | fail                     | N1. Other associations have multiplicities on both ends matching the scope and readable names.                                                                                                  |
| M3   | fail                     | N1 (a part with two mandatory composite owners). Other compositions, aggregations and generalizations keep their UML meaning.                                                                   |
| M4   | pass                     | Attributes trace to scenarios (SC-04, SC-05, SC-11, SC-13, SC-16, SC-19, SC-21, SC-22, SC-34) with domain types.                                                                                |
| M5   | pass                     | Traces and coverage table agree (F7 fixed); N2 is a README-internal inconsistency, recorded as minor.                                                                                           |
| m1   | pass                     | Notes hold the participant limit, start gate, empty-session rule, one leader and one current epoch, QR handshake exclusivity and offer roles, relay constraint, numbering rule.                 |
| m2   | fail                     | N3.                                                                                                                                                                                             |

## Notes outside the checklist

- The first-round side notes are addressed: the only navigable association
  (`Session --> App`) is now plain, and `Language` values are lower camel case.
- The Session note no longer says what happens when participants later fall
  below the minimum; this is fine since `state-session.puml` carries it, but
  keeping the second half of the first-round wording (`below it later, the app
is told and decides`) would make the class diagram self-contained.
