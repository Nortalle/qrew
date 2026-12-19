---
status: proposed
date: 2026-12-19
---

# Use a full mesh with an elected leader for sessions

## Context and problem statement

A session has several participants (goal
[G2](../platform/00-framing/README.md#goals), at most 8 by decision D-03) and
no participant may be indispensable (G3); a short disconnection must not end
the activity (G4). Connection data travels only by QR codes and through data
channels already open (constraint
[C2](../platform/00-framing/README.md#constraints)). The maintainer plans apps
such as quizzes and a role-playing game, where simultaneous actions must be
settled by one rule ([decision D-09](../platform/00-framing/scope.md#decisions-taken-during-framing)).

This ADR decides two coupled things: how participants are linked (topology)
and how their replicas stay the same (replication). They are decided together
because each replication model needs a specific topology. The
[topology study](../platform/00-framing/topology-study.md) analyses options 3
to 6 in detail.

## Decision drivers

- No single point of failure (G3), including the creator.
- Planned apps (quizzes, role-playing game, D-09) need rules that settle
  simultaneous actions, such as "first answer wins" or "one item, one owner".
- App developers write simple code (G6).
- Platform complexity stays reasonable for v1.
- Works with two devices, the most common session size.

## Considered options

1. Star with a fixed host
2. Star with host migration
3. Full mesh with an elected leader
4. Full mesh without a leader, ordered event log
5. Full mesh without a leader, CRDTs
6. Hybrid: CRDT replicas for every app, plus an optional leader for apps that
   need coordination

## Decision outcome

Chosen option: "3. Full mesh with an elected leader", chosen by the maintainer
on 2026-12-19 (the ADR stays `proposed` until the framing is frozen), because
it is the simplest option that both survives the loss of any device without a new
scan (G3) and settles simultaneous actions in one place, as the planned quizzes
and role-playing game require (D-09), while apps are written as a validation
function and an apply function (G6). Options 1 and 2 keep a host whose loss
suspends the session or forces new scans; option 4 blocks on a silent device or
undoes actions; option 5 cannot settle simultaneous actions. Option 6 would
give the planned apps a leader anyway, on top of a second replication model:
two mechanisms where one is enough.

### Consequences

- Good, because a newcomer needs one QR scan with any participant; the other
  links use forwarded handshakes, which also avoid the slow-scan risk R-01.
- Good, because failover is automatic and needs no vote, so it also works with
  two devices.
- Bad, because a network split creates two leaders; when the halves meet again,
  one branch is kept and the other's actions are discarded (IN-10, R-11, Q-09).
- Bad, because a leader briefly in the background can trigger a needless
  failover (R-12).
- Bad, because an action sent to a leader that disappears before numbering it
  is lost unless participants resend unconfirmed actions to the new leader,
  which must then recognize duplicates.
- Bad, because every action makes a round trip through the leader before it
  shows; a few milliseconds on a local network.
- Bad, because the platform must implement membership, heartbeats, epochs,
  leader election, forwarded handshakes and relays: more than a star.
- Bad, because each phone keeps up to 7 connections (R-13).

### Confirmation

Step 1 scenarios cover joining through any participant, failover and resume;
success criteria K4 and K5 are checked by end-to-end tests with a fake
transport; the feasibility spike (D-08) tests forwarded handshakes on real
devices.

## Pros and cons of the options

### 1. Star with a fixed host

- Good, because it is the simplest.
- Bad, because the session is suspended while the host is away.

### 2. Star with host migration

- Good, because it keeps a single authority with little extra work.
- Bad, because every guest must scan again after a migration.

### 3. Full mesh with an elected leader

- Good, because it has no single point of failure and settles simultaneous
  actions.
- Bad, because splits discard actions and failover adds complexity.

### 4. Ordered event log

- Good, because it needs no leader or election.
- Bad, because it blocks on a silent device or undoes actions, and is the
  hardest to test.

### 5. CRDTs

- Good, because it is always available and merges splits automatically.
- Bad, because it cannot settle simultaneous actions.

### 6. Hybrid

- Good, because apps without coordination needs keep working during a split.
- Bad, because the platform implements two replication models, and the planned
  apps need the leader part anyway.

## More information

- [Topology study](../platform/00-framing/topology-study.md) and its
  [videos](../platform/00-framing/videos/README.md).
- Diego Ongaro, John Ousterhout,
  [In Search of an Understandable Consensus Algorithm](https://www.usenix.org/conference/atc14/technical-sessions/presentation/ongaro)
  (Raft), USENIX ATC 2014, for the leader and epoch ideas.
- Joseph M. Hellerstein, Peter Alvaro, "Keeping CALM: When Distributed
  Consistency Is Easy", Communications of the ACM, 2020,
  [doi:10.1145/3369736](https://doi.org/10.1145/3369736).
