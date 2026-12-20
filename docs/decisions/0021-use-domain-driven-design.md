---
status: accepted
date: 2026-12-20
---

# Use domain-driven design

## Context and problem statement

The platform's logic (sessions, handshakes, leadership, ordering of actions,
network splits) is the hard part of Qrew, and it must be testable without a
browser or a network (K3, K4). Apps must be added without changing the
platform ([G6](../platform/00-framing/README.md#goals), K7). The hexagonal architecture is not
decided here: `CLAUDE.md` already requires that the domain depends on nothing
and that WebRTC sits behind a transport port, and the
[platform design](../platform/04-design/README.md#architecture) puts every browser capability behind a
port. The maintainer asked whether domain-driven design, which they know from
NestJS projects, fits Qrew (2026-12-20).

## Decision drivers

- The rules of the domain are tested as pure code, with fakes for the browser.
- One vocabulary across documents, scenarios, code and protocol.
- Apps isolated from the platform's internals (K7).
- "Just enough" design (`CLAUDE.md`): no pattern without a need.

## Considered options

- Domain-driven design: its strategic patterns and selected tactical ones
- No domain-driven design: layers and ports only, without its vocabulary
- Full tactical domain-driven design as in NestJS projects (repositories,
  command and query buses, dependency injection container)

## Decision outcome

Chosen option: "domain-driven design: its strategic patterns and selected
tactical ones", as the [platform design](../platform/04-design/README.md#domain-driven-design) describes,
because:

- the session aggregate gathers the domain's rules (participant limit, order
  of actions, epochs) in pure code that tests run with fakes;
- the glossary as ubiquitous language gives documents, scenarios, code and
  protocol one vocabulary;
- the bounded contexts and the app contract as anticorruption layer keep apps
  away from links, epochs and leaders (K7);
- only the patterns that answer a need are kept: no repository, bus or
  container.

### Consequences

- Good, because the domain and the session logic run in unit and integration
  tests with fakes, several devices in one process.
- Good, because domain events give the protocol messages and the app
  notifications their names.
- Bad, because the vocabulary (aggregate, bounded context) is one more thing
  to learn for contributors who do not know it; the design document defines
  each term where it is used.
- Neutral: repositories, command buses, CQRS, event sourcing as such, and a
  dependency injection container are left out; the composition root wires the
  components by hand.

### Confirmation

- A lint rule (Step 6) forbids imports against the dependency direction:
  `packages/core` never imports React, the browser adapters or an app.
- Item M8 of the `class-diagrams` reviewer checklist checks that the design
  classes keep the aggregate's invariants inside the domain.

## Pros and cons of the options

### Domain-driven design, strategic and selected tactical patterns

- Good, because it names what the design already does and keeps the domain
  testable.
- Bad, because of the vocabulary cost.

### No domain-driven design

- Good, because it is the simplest.
- Bad, because it gives no name to the aggregate's invariants or to the
  boundary between the platform and the apps.

### Full tactical domain-driven design

- Good, because it is familiar from NestJS projects.
- Bad, because a static app with one stored record needs no repositories,
  buses or container; they would add code without a need.

## More information

- Eric Evans, _Domain-Driven Design: Tackling Complexity in the Heart of
  Software_, Addison-Wesley, 2003.
- Martin Fowler, "Bounded Context", 2014,
  <https://martinfowler.com/bliki/BoundedContext.html>.
- Alistair Cockburn, "Hexagonal architecture", 2005,
  <https://alistair.cockburn.us/hexagonal-architecture/>.
- The domain model in `docs/platform/02-analysis/` and the glossary in
  `docs/platform/00-framing/glossary.md`.
