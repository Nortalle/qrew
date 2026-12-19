---
name: activity-diagrams
description: >-
  Writes and reviews UML activity diagrams in PlantUML: a flow of actions
  across several devices or people (for example joining a session), with
  swimlanes, decisions, forks and joins, traced to the scenarios it walks.
  Contains a producer guide and a reviewer checklist; the reviewer renders
  every diagram first and checks it against the scenarios it traces to. Use it
  in Step 2 analysis, when a flow spans several participants, and to review
  activity diagrams. Triggers: "activity diagram", "workflow", "swimlanes",
  "flow of the handshake", "review the activity diagram", "diagramme
  d'activité", "couloirs", "flux".
---

# Activity diagrams

An activity diagram shows who does what, in which order, in one flow that
involves several devices or people. Each path through it is one or more
scenarios. Layout, naming, rendering and traceability come from the
`project-conventions` skill; the words come from the framing glossary.

## Producer guide

1. One flow per diagram, `docs/<scope>/02-analysis/diagrams/activity-<flow>.puml`.
2. `@startuml` without a name, a `title`, a `' Traces:` comment with the
   scenario IDs. Use the PlantUML activity syntax (`start`, `:action;`,
   `if`/`else`, `fork`, `repeat`, `|swimlane|`, `stop`, `end`), never the
   legacy syntax.
3. One swimlane per device or person role (newcomer's device, participant's
   device, other participants), named in glossary terms.
4. Actions are verbs in glossary terms; decisions are questions whose branches
   are labelled with the answers; parallel work uses fork and join.
5. Every expected failure in the traced scenarios is a branch that ends in a
   labelled outcome (refused, explained), not left out.
6. Analysis level: what happens, not how it is coded (no message formats, no
   function names).
7. In the step README: the flow, the swimlanes and the scenarios it traces to.

## Reviewer checklist

Render every diagram first (`npm run docs:diagrams`, or `bash
scripts/diagrams.sh render`) and look at each SVG. Read the step README, every
scenario listed in each diagram's `' Traces:` comment, the framing scope,
decisions and glossary. Answer each item pass, fail or n/a.

### Blocking

1. B1 Every diagram compiles, its SVG is up to date, and it is a real UML
   activity diagram in the current PlantUML syntax.
2. B2 Each traced scenario is a path through the diagram, and no path
   contradicts a scenario, the scope or a decision.

### Major

3. M1 Every expected failure of the traced scenarios has a branch with a
   labelled outcome.
4. M2 Swimlanes match device or person roles in glossary terms, and each
   action sits in the lane of whoever does it.
5. M3 Decisions have labelled branches that exclude each other; forks have
   matching joins.
6. M4 No design detail (message formats, code names).
7. M5 The `' Traces:` comment lists exactly the scenarios the diagram walks,
   and the README agrees.

### Minor

8. m1 Actions and decisions use glossary terms.
9. m2 The diagram is readable on one screen.
