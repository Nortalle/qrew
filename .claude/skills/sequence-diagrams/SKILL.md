---
name: sequence-diagrams
description: >-
  Writes and reviews UML sequence diagrams in PlantUML for the Step 4 design
  of the platform or an app: one diagram per interaction between devices and
  components (QR handshake, forwarded handshake, election and failover,
  reconnection, linking the groups of a network split), with the messages of
  the message protocol, combined fragments for alternatives and timing from
  the framing. Contains a producer guide and a reviewer checklist; the
  reviewer renders every diagram first and checks it against the scenarios it
  traces to, the component diagram and the message protocol. Use it in Step 4
  design, when a scenario or a protocol message changes an interaction, and
  to review sequence diagrams. Triggers: "sequence diagram", "interaction",
  "message flow", "who sends what", "review the sequence diagrams",
  "diagramme de séquence", "échange de messages", "qui envoie quoi".
---

# Sequence diagrams

A sequence diagram shows, in time order, the messages that devices and their
components exchange to carry out one interaction. Each diagram realizes one
or more scenarios with the components of the component diagram and the
messages of the message protocol. Layout, naming, rendering and traceability
come from the `project-conventions` skill; the words come from the framing
glossary; the components and the protocol come from the Step 4 architecture
documents (`architecture-and-adr` skill).

## Producer guide

1. One interaction per diagram,
   `docs/<scope>/04-design/diagrams/sequence-<interaction>.puml`
   (`sequence-qr-handshake.puml`). Split a diagram that grows past about 30
   messages, and link the parts with an interaction use (`ref over`).
2. `@startuml` without a name, a `title` naming the interaction, and a
   `' Traces:` comment with the scenario IDs it realizes.
3. Real UML sequence notation:
   - lifelines named `instance : Component`, using only components of the
     component diagram, and quoted when the name has spaces or an
     apostrophe: `participant "Ana's device : Shell" as anaShell`; `actor`
     for a person;
   - lifelines grouped in a `box` per device, or per group of participants
     when the interaction sets groups against each other (a network split, a
     merge), so that the gap between boxes falls where the groups part; each
     lifeline name then says whose device it is;
   - `->` (solid line, filled head) for a call inside one device that waits
     for a result, and `-->` (dashed) for its reply; `->>` (solid line, open
     head) for a message that does not wait, which includes every message
     over a data channel or a QR code, and `-->>` for an asynchronous reply;
   - combined fragments with guards for alternatives and repetition: `alt`
     and `else`, `opt`, `loop`, `break`; `par` for parallel parts, without
     guards;
   - interaction uses (`ref over a, b : name`) to reuse another diagram,
     without guards;
   - time constraints and delays as notes or `...` separators, with the times
     of the framing (10 seconds).
4. Messages between devices carry the exact names of the message protocol,
   with the fields that matter to the interaction, and go from the transport
   port lifeline of the sending device to the transport port lifeline of the
   receiving device. A QR code goes from the user interface lifeline that
   shows it to the camera port lifeline of the reading device, with a note
   saying it travels through a camera. Calls inside a device use the
   operations of the component interfaces given by the architecture
   documents; design classes (`class-diagrams` skill) detail those
   operations later and do not add calls between components.
5. Calls follow the dependency direction of `CLAUDE.md`: the domain calls
   nothing; app logic calls the domain, the protocol and the transport port;
   the user interface calls app logic. A callback against that direction goes
   through an interface that the lower layer declares, and the diagram says
   so.
6. Each diagram covers the main path of its scenarios and, in `alt` or
   `break` fragments, every alternative or failure that those scenarios state.
   A failure handled the same way in several places is drawn once and
   referenced.
7. A design rule that the interaction depends on (for example which device
   offers in a forwarded handshake) appears as a guard or a note that names
   where the rule is specified.
8. In the step README, per diagram: the interaction, the scenarios it
   realizes, the components and the protocol messages it uses.

## Reviewer checklist

Render every diagram first (`npm run docs:diagrams`, or `bash
scripts/diagrams.sh render`) and look at each SVG. Read the step README, every
scenario listed in each diagram's `' Traces:` comment, the component diagram,
the message protocol, the framing scope and glossary. Answer each item pass,
fail or n/a.

### Blocking

1. B1 Every diagram compiles, its SVG is up to date, and it is a real UML
   sequence diagram (lifelines, messages, combined fragments), not a
   flowchart or an activity diagram.
2. B2 Walking each traced scenario through the diagram works: every outcome
   of its Then steps comes from a message or an action on a lifeline, in an
   order that the scenario allows, and nothing contradicts a scenario, the
   scope or a decision.
3. B3 Every lifeline is a component of the component diagram (or an actor),
   and every message between devices exists in the message protocol with the
   same name, sender and receiver, and goes between transport port lifelines
   (or, for a QR code, from a user interface to a camera port).
4. B4 No call goes against the dependency direction of `CLAUDE.md` without an
   interface declared by the lower layer.

### Major

5. M1 Synchronous calls, asynchronous messages and replies use the right
   arrows; every message over a data channel or a QR code is asynchronous.
6. M2 Alternatives and failures that the traced scenarios state are drawn in
   fragments with guards that exclude each other, or referenced to the
   diagram that draws them.
7. M3 Times and limits match the framing and the protocol (timeouts, sizes,
   the maximum number of participants).
8. M4 The `' Traces:` comment lists exactly the scenarios the diagram
   realizes, and the README agrees, with the components and messages it
   lists.
9. M5 Design rules the interaction depends on are visible as guards or notes
   that name where they are specified.

### Minor

10. m1 The title names the interaction; lifeline names use glossary terms.
11. m2 The diagram is readable: lifelines ordered to limit crossings, no
    label cut off, no more than about 30 messages.
