---
name: use-case-diagrams
description: >-
  Writes and reviews the Step 2 use cases of the platform or of an app: a
  UML use case diagram in PlantUML and a use case table that traces each use
  case to its user stories and scenarios. Contains a producer guide and a
  reviewer checklist; the reviewer renders the diagram first. Use it when
  starting Step 2, when a user story or scenario changes the actors or their
  goals, and to review use cases. Triggers: "use case", "use case diagram",
  "actors", "UC-", "review the use cases", "cas d'utilisation", "diagramme de
  cas d'utilisation", "acteurs".
---

# Use case diagrams

Use cases group the Step 1 scenarios by actor goal. They add no behaviour:
every use case is backed by scenarios, every scenario belongs to a use case.
Layout, naming, rendering and traceability rules come from the
`project-conventions` skill; the words come from the framing glossary.

## Producer guide

1. One diagram, `docs/<scope>/02-analysis/diagrams/usecase-<subject>.puml`,
   real UML use case notation: actors, a system boundary (`rectangle`), use
   cases as ellipses, associations, `<<include>>` and `<<extend>>` only where
   they mean exactly that, actor generalization where a role is a special case
   of another (a creator is a participant).
2. `@startuml` without a name, a `title`, and a `' Traces:` comment listing
   every scenario ID the diagram covers.
3. Actors are the framing's users or glossary persons (participant, creator,
   newcomer, app developer). Time and the network are not actors: behaviour the
   platform does on its own (failover, relays) belongs in state and activity
   diagrams, not here.
4. Use case IDs: `UC-01`, ... for the platform, `<APP>-UC-01` for an app,
   never reused. Names are a verb and an object in glossary terms ("Join a
   session"). The ID is part of the ellipse label.
5. In the step README, a table: ID, name, primary actor, goal (one sentence),
   user stories, scenarios. Every scenario of the scope appears in at least
   one use case, or the README says which diagram covers it instead (for
   example a state diagram for failover).
6. Just enough: no use case that no scenario supports.

## Reviewer checklist

Render the diagram first (`npm run docs:diagrams`, or `bash
scripts/diagrams.sh render`) and look at the SVG. Read the step README, the
Step 1 requirements and feature files, and the framing glossary. Answer each
item pass, fail or n/a.

### Blocking

1. B1 The diagram compiles, its SVG is up to date, and it uses real UML use
   case notation (actors, boundary, ellipses), not a flowchart.
2. B2 Every use case is backed by at least one existing scenario, and every
   scenario of the scope is in a use case or explicitly assigned to another
   diagram.
3. B3 No use case describes behaviour that the framing puts out of scope.

### Major

4. M1 Actors are framing users or glossary persons; no system, time or
   network actor.
5. M2 `<<include>>` and `<<extend>>` are used with their UML meaning (include:
   always part of the base; extend: optional, under a condition), in the right
   direction.
6. M3 The diagram, its `' Traces:` comment and the README table agree (same
   IDs, names, actors and scenarios).
7. M4 Names use glossary terms with no synonyms.

### Minor

8. m1 IDs are sequential and in the prescribed format.
9. m2 The diagram is readable: no crossing that a different order would avoid,
   no label cut off.
