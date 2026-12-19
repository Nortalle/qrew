---
name: state-diagrams
description: >-
  Writes and reviews UML state machine diagrams in PlantUML for the platform
  or an app: one diagram per object whose behaviour depends on its state
  (session, participant, QR handshake, leadership), with events, guards and
  actions taken from the scenarios. Contains a producer guide and a reviewer
  checklist; the reviewer renders every diagram first and checks it against
  the scenarios it traces to. Use it in Step 2 analysis, when a scenario
  changes a lifecycle, and to review state diagrams. Triggers: "state
  diagram", "state machine", "lifecycle", "transitions", "review the state
  diagrams", "diagramme d'états", "machine à états", "cycle de vie".
---

# State diagrams

A state diagram shows every state of one object and what moves it from one to
the next. Each transition comes from a scenario; each scenario that changes
the object's state appears as transitions. Layout, naming, rendering and
traceability come from the `project-conventions` skill; the words come from
the framing glossary.

## Producer guide

1. One object per diagram, `docs/<scope>/02-analysis/diagrams/state-<object>.puml`
   (`state-session.puml`). The object is a domain class of the class diagram.
2. `@startuml` without a name, a `title` naming the object and the point of
   view (for example "Participant, as seen by their own device"), a
   `' Traces:` comment with the scenario IDs.
3. Real UML state machine notation: initial and final pseudostates, states
   named as conditions ("Disconnected", not "Disconnect"), transitions labelled
   `event [guard] / action`, composite states for shared exits, choice
   pseudostates for guards on one event. No flowchart boxes for steps.
4. Events are what happens in the scenarios, in glossary terms; guards are
   conditions the scenarios state (the session is full); actions are
   observable effects (tell the participants). Times come from the framing
   (10 seconds).
5. Every state is reachable and every non-final state has a way out, unless a
   note says why not.
6. In the step README, per diagram: the object, the point of view, and the
   scenarios it traces to.

## Reviewer checklist

Render every diagram first (`npm run docs:diagrams`, or `bash
scripts/diagrams.sh render`) and look at each SVG. Read the step README, every
scenario listed in each diagram's `' Traces:` comment, the domain class
diagram, the framing scope and glossary. Answer each item pass, fail or n/a.

### Blocking

1. B1 Every diagram compiles, its SVG is up to date, and it is a real UML
   state machine (pseudostates, states, labelled transitions), not a
   flowchart.
2. B2 Walking each traced scenario through the diagram works: every state
   change the scenario implies is a transition, and no transition contradicts
   a scenario, the scope or a decision.
3. B3 Each diagram models one object that exists in the domain class diagram.

### Major

4. M1 Every state is reachable and every non-final state has an exit, or a
   note explains it.
5. M2 Transitions are labelled with events in glossary terms; guards and
   actions are stated where the scenarios state them; no event leaves a state
   in two ways without guards that exclude each other.
6. M3 States are conditions, named in glossary terms; composite states and
   choices are used where they remove repetition.
7. M4 The `' Traces:` comment lists exactly the scenarios the diagram walks,
   and the README agrees.

### Minor

8. m1 The title names the object and the point of view.
9. m2 The diagram is readable: no crossing that a different order would avoid,
   no label cut off.
