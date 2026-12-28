---
name: architecture-and-adr
description: >-
  Writes and reviews architecture decision records (MADR) in docs/decisions/,
  and, from Step 4, the architecture documents: the component diagram with
  its responsibilities and interfaces, and the message protocol. Contains a
  producer guide and a reviewer checklist; the reviewer renders every
  component diagram first. Use it whenever a stack choice, dependency, tool,
  hosting option, protocol or structural decision is made or challenged, when
  an ADR is superseded, when designing components or messages, and to review
  ADRs or architecture documents. Triggers: "ADR", "decision record", "MADR",
  "record this decision", "why did we choose", "supersede", "architecture",
  "components", "component diagram", "message protocol", "wire format",
  "review the ADRs", "review the architecture", "décision d'architecture",
  "enregistrer cette décision", "pourquoi ce choix", "composants",
  "protocole de messages".
---

# Architecture and ADRs

File naming, numbering and the rule for when an ADR is required come from the
`project-conventions` skill (section 6). This skill covers the content.

## Producer guide

### 1. One decision per ADR

- Copy `docs/decisions/adr-template.md` to `NNNN-short-title.md`, with the next
  free number. The title states the decision ("Use npm workspaces for the
  monorepo"), not the topic ("Monorepo").
- One decision per file. Related decisions link to each other.
- Front matter: `status` and `date` (ISO). A new ADR is `proposed`; it becomes
  `accepted` only when the maintainer validates it.

### 2. Content

- Context: the problem and why it must be decided now, in a few sentences, with
  links to the framing (goals, constraints, risks), scenarios, `CLAUDE.md` or
  the `project-conventions` skill. A tooling decision that serves no product
  goal says so and links the process constraint it serves.
- Decision drivers: the criteria that separate the options, taken from goals,
  constraints and risks where possible.
- Considered options: at least two real options, including "do nothing" or the
  status quo when it is plausible, and every well-known current alternative.
  No straw men. Check what changed recently: a new feature can make a past
  best practice obsolete.
- One decision per ADR: a title of the form "Use X, with Y", or options that
  vary along two independent axes, usually hide two decisions.
- Decision outcome: the chosen option and the reason, tied to the drivers. If
  the chosen option does not fully meet a driver, the gap is a consequence.
- Consequences: good and bad, honestly. Include costs the project accepts.
- Confirmation: how compliance is checked (CI job, lint rule, test, review
  item). Prefer an automatic check.
- Pros and cons per option.
- More information: sources. Every factual claim about a tool, version,
  browser or library cites a current source (URL and date or version).

### 3. Lifecycle

- Never rewrite an accepted ADR's decision. To change it, write a new ADR and
  mark the old one `superseded by NNNN` (and the new one links back).
- Typos and broken links can be fixed in place.
- Keep the index table in `docs/decisions/README.md` up to date: number, title,
  status. Remove a choice from the provisional list once its ADR exists.

### 4. Size

Keep ADRs short: one page is the norm. A long ADR usually hides two decisions.

### 5. Architecture documents (Step 4)

Files, for each scope:

| File                                                    | Content                                                        |
| ------------------------------------------------------- | -------------------------------------------------------------- |
| `docs/<scope>/04-design/README.md`                      | Architecture overview, design rules, index of the Step 4 parts |
| `docs/<scope>/04-design/diagrams/component-<name>.puml` | UML component diagrams                                         |
| `docs/<scope>/04-design/message-protocol.md`            | Message protocol                                               |

**Components**

- A UML component diagram (`component`, `interface`, provided and required
  interfaces, `package` for the repository packages), not boxes and arrows.
  `@startuml` without a name, a `title`, and a `' Traces:` comment listing the
  scenarios whose responsibilities it allocates.
- Each component maps to a folder of the repository: a package of the
  repository map in `CLAUDE.md` (`packages/core`, `packages/sdk`,
  `packages/ui-kit`, `apps/shell`, each app), or a folder inside one. Each
  layer that `CLAUDE.md` names (domain, protocol, transport port, app logic,
  user interface) is at least one component, so that the diagram shows the
  dependency direction; a `package` groups the components of one repository
  package. The README gives, per component: its responsibility in one or two
  sentences, the interfaces it provides and requires, with their operations,
  and what it must never depend on.
- The architecture documents give interfaces and their operations; sequence
  diagrams (`sequence-diagrams` skill) use them; design classes
  (`class-diagrams` skill) detail them without adding dependencies between
  components.
- Dependencies point one way, as `CLAUDE.md` states: the domain depends on
  nothing; app logic depends on the domain, the protocol and the transport
  port; the user interface depends on app logic. The browser's WebRTC, camera,
  storage and screen wake lock (the screen stays on while a code is shown:
  mockup `sc-07-answer-shown`) sit behind ports, each with a fake for tests.
- Every responsibility that a scenario needs is allocated to exactly one
  component; nothing outside the stated scope is added ("just enough").
- A design rules table lists every rule that earlier steps left to Step 4
  (framing decisions, requirement interpretations, analysis and mockup
  notes): the rule, its source, and where the design settles it.
- Quality goals of the framing (success criteria K1 to K10) each get a
  design response, or a note saying which step settles them.
- Every stack choice the design relies on has an ADR (section 1).

**Message protocol**

- An envelope common to every message: protocol version, message type,
  sender's participant identifier, epoch, sequence number where order
  matters; its encoding and size limits.
- One entry per message: name, sender, receivers, when it is sent, fields
  with types and limits, what the receiver does, and the scenarios and
  sequence diagrams that use it.
- The connection data that travel in QR codes: content, compaction, encoding,
  and their size, measured in the spike, against the QR capacity limit of
  risk R-02.
- Ordering, duplicates and loss: what the receiver does with a message that
  arrives late, twice or from an older epoch.
- Versioning: how two devices tell that their versions are compatible
  (SC-13), and how a later version adds a message.
- Privacy: what leaves the device, and to whom.
- Each normative rule outside the tables is a paragraph of its own with a
  stable ID, `P-<TOPIC>-<nn>`, under the heading of its topic; a rule
  stands alone (no sentence that opens on "It" or "Otherwise" of another
  rule), is written once, and other places cite its ID. No topic code is a
  prefix or a one-letter variant of another. An ID is never renumbered or
  reused: a removed rule keeps its ID marked "Removed.", with the ID that
  replaces it; a rule whose meaning changes takes a new ID; a split keeps
  the ID on one part. `scripts/check-traceability.mjs` checks that IDs are
  unique and that every cited ID is defined. The ordering table cites rule
  IDs rather than repeating them, and the reasons for a rule go to "Choices
  and the options not taken".

## Reviewer checklist

Read the ADRs, `docs/decisions/README.md`, the documents they link to, and the
repository files their confirmations refer to. Check sources on the web or with
`gh api`. For architecture documents, render every component diagram first
(`npm run docs:diagrams`, or `bash scripts/diagrams.sh render`), look at each
SVG, and read the scenarios, the framing, the analysis and the mockups they
draw on. Answer each item pass, fail or n/a, per ADR or per document when
relevant; items A1 to A10 apply to architecture documents only.

### Blocking

1. B1 Each ADR records exactly one decision, and its title states it.
2. B2 Each ADR lists at least two real options, no well-known current
   alternative is missing, and the outcome names one of them.
3. B3 The outcome's justification refers to the decision drivers, and the
   chosen option meets each driver it claims, or the gap is a stated
   consequence.
4. B4 Every claim the outcome depends on cites a current source, with a date or
   version, that still supports it.
5. B5 No ADR contradicts a framing constraint or another non-superseded ADR.

### Major

6. M1 Consequences include at least one honest downside or cost, and every
   known gap of the chosen option.
7. M2 Each ADR has a confirmation, and it is true in the repository today (or
   the ADR says when it will be).
8. M3 Front matter has a valid status and an ISO date; new ADRs are
   `proposed`.
9. M4 The index in `docs/decisions/README.md` lists every ADR with its status,
   and the provisional list no longer contains decided choices.
10. M5 The context links to the goals, constraints, risks, scenarios,
    `CLAUDE.md` or `project-conventions` rules the decision serves.

### Minor

11. m1 Each ADR fits in about one page.
12. m2 Names and numbers follow the project-conventions skill.
13. m3 Claims the outcome does not depend on are sourced; links are canonical
    (no redirects) and dated.

### Architecture documents

Blocking:

14. A1 Every component diagram compiles, its SVG is up to date, and it is a
    real UML component diagram.
15. A2 Dependencies point one way as `CLAUDE.md` states, and every browser
    capability sits behind a port with a fake for tests.
16. A3 Every responsibility a scenario needs is allocated to one component,
    and every protocol message that a scenario implies exists, with its
    sender and receivers.

Major:

17. A4 Each component has a responsibility, provided and required
    interfaces, and a folder of the repository map; nothing outside the scope
    is designed.
18. A5 The design rules table lists every rule left to Step 4 by earlier
    steps, each settled or assigned to a later step.
19. A6 Each message has typed fields with limits, a receiver behaviour, and
    the scenarios that use it; the envelope, ordering, duplicates, epochs and
    versioning are specified.
20. A7 The QR connection data fit the QR capacity limit of risk R-02, with
    their size measured in the spike and both sources.

Minor:

21. A8 Each success criterion of the framing has a design response or a note
    naming the step that settles it.
22. A9 The `' Traces:` comment of each component diagram lists the scenarios
    whose responsibilities it allocates, and the README agrees.
23. A10 Every rule of the message protocol outside the tables has a unique
    ID and stands alone; every cited ID exists; compared with the previous
    version, no ID changed its meaning, moved to another rule or was reused
    (a removed rule is marked "Removed."); no rule is stated twice in
    different words.
