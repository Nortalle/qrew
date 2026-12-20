---
name: class-diagrams
description: >-
  Writes and reviews UML class diagrams in PlantUML: the Step 2 domain model
  (concepts, attributes, associations, multiplicities, no technology) and,
  from Step 4, design classes. Contains a producer guide and a reviewer
  checklist; the reviewer renders every diagram first and checks it against
  the scenarios it traces to. Use it when modelling the domain, when a
  scenario adds a concept, when designing classes, and to review class
  diagrams. Triggers: "class diagram", "domain model", "domain classes",
  "design classes", "multiplicity", "review the class diagram", "diagramme de
  classes", "modèle du domaine", "classes de conception".
---

# Class diagrams

The domain model names the concepts the scenarios talk about and how they
relate; design classes (Step 4) show how code realizes them. Layout, naming,
rendering and traceability come from the `project-conventions` skill; the
words come from the framing glossary.

## Producer guide

### 1. Files

`docs/<scope>/02-analysis/diagrams/class-<subject>.puml` for the domain model,
`docs/<scope>/04-design/diagrams/class-<subject>.puml` for design classes.
`@startuml` without a name, a `title`, a `' Traces:` comment with the scenario
IDs covered. Embed the SVG in the step README and list there, per class, the
glossary term it models.

### 2. Domain model (Step 2)

- One class per glossary concept that has data or takes part in a
  relationship; class names are the glossary terms in singular PascalCase
  (`QrHandshake` for "QR handshake").
- Attributes only when a scenario or the scope needs them, with a domain type
  (`displayName: Text`, `epoch: Number`), no visibility, no methods, no
  technology types (no `RTCPeerConnection`, no `string[]`).
- Associations named or with role names where the meaning is not obvious, and
  multiplicities on both ends taken from the scope (at most 8 participants:
  `1..8`). Composition only for true ownership (a replica belongs to one
  participant). Generalization only for "is a kind of".
- Enumerations for closed lists stated by the scope (participant status).
- Constraints the diagram cannot show go in a note (`{only one leader per
epoch}`).
- Normal forms, applied to the domain model:
  - 1NF: every attribute is atomic and single-valued. A list or a composite
    value becomes an associated class with a `*` multiplicity.
  - 2NF: every attribute depends on the whole of what identifies its class,
    not on part of it. An attribute that depends on only one of the classes
    of an association belongs to that class, or to an association class.
  - 3NF: no attribute depends on another non-identifying attribute (no
    transitive dependency). `city` next to `postalCode` signals a missing
    class.
- Non-redundancy: each fact is stated once. A value that can be computed is a
  derived attribute (`/participantCount`) or is left out; an association
  that another path already gives is derived (`/`) or left out.
- Just enough: no class that no scenario or scope item needs.

### 3. Design classes (Step 4)

- Classes, interfaces and packages of the code, with the dependency direction
  of `project-conventions` (domain, app logic, UI); the transport is an
  interface.
- Each design class names the domain class or scenario it realizes.
- The design follows the domain-driven design section of the design README
  (ADR-0021): the aggregate's invariants are checked by domain classes, not
  by the session logic or an adapter; entities and value objects are the ones
  that section names, and value objects are immutable.

## Reviewer checklist

Render every diagram first (`npm run docs:diagrams`, or `bash
scripts/diagrams.sh render`) and look at each SVG. Read the step README, the
scenarios listed in each diagram's `' Traces:` comment, the framing scope and
glossary. Answer each item pass, fail or n/a.

### Blocking

1. B1 Every diagram compiles, its SVG is up to date, and it is a real UML
   class diagram (classes, associations with multiplicities, generalization),
   not boxes and arrows.
2. B2 Each concept that the traced scenarios rely on is in the model, and
   nothing in the model contradicts a traced scenario, the scope or a
   decision (for example the participant limit, one leader per epoch).
3. B3 A domain model contains no technology (no library, browser API or code
   type); a design model respects the dependency direction.

### Major

4. M1 Class names are glossary terms; every glossary concept with data or
   relationships that the scenarios use is modelled or its absence explained.
5. M2 Every association has multiplicities on both ends that match the scope,
   and its meaning is clear from its name or roles.
6. M3 Composition, aggregation and generalization are used with their UML
   meaning.
7. M4 Attributes are those the scenarios or scope need, with domain types.
8. M5 The `' Traces:` comment, the README and the diagram agree.
9. M6 The domain model meets the first three normal forms: atomic,
   single-valued attributes (1NF); each attribute depends on all of what
   identifies its class (2NF); no attribute depends on another
   non-identifying attribute (3NF). For each fail, name the attribute and the
   class or association it belongs to.
10. M7 No redundancy: no fact is stored in two places; computable attributes
    and associations given by another path are marked derived (`/`) or
    removed.
11. M8 In a design model, the aggregate's invariants named in the design
    README's domain-driven design section are checked by domain classes, not
    by the session logic or an adapter; entities and value objects match that
    section, and value objects are immutable. n/a for a domain model.

### Minor

12. m1 Notes hold the constraints that the diagram cannot show.
13. m2 The diagram is readable: related classes close, few crossings.
