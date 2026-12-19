# Study: sharing a session without a single host

Status: done. The maintainer chose model 3 on 2026-12-19 ([ADR-0010](../../decisions/0010-use-mesh-with-elected-leader.md)). It compares three ways to
run a Qrew session where no single device is indispensable, and feeds
ADR-0010 on the session topology.

Four short videos illustrate the common mesh and the three models: see
[videos/](videos/README.md).

Terms follow the [glossary](glossary.md), except "host" and "guest", which
this study uses for the roles of the star topology it moves away from (the
glossary's "creator" and "participant"). "Replica" means the copy of the app
state that each participant keeps.

## 1. Why the question

In the current framing, the host plays three roles at once:

1. **Entry point**: a newcomer runs a QR handshake with the host.
2. **Relay**: messages between guests go through the host.
3. **Authority**: the host holds the reference app state and decides what is
   valid.

If the host disappears (tab in the background on iOS, battery, page reload),
all three roles are lost at once. The three models below remove that single
point of failure in different ways. They all start from the same network
layer, described first.

## 2. Common ground: a mesh built with a single QR scan per newcomer

A QR handshake is only needed for a device's **first** connection. Once a
newcomer is connected to any member, that member can forward the offer and
answer between the newcomer and every other member over the data channels
that are already open. These forwarded handshakes take milliseconds and need
no camera.

Consequences, valid for the three models:

- A full mesh (everyone connected to everyone) costs one scan per newcomer,
  with any member, not only the session creator. With 8 devices, the mesh has
  28 links, which is small for data channels.
- Forwarded handshakes are fast, so they avoid the slow-scan timing problem of
  risk R-01. Only the first link of each newcomer is exposed to it.
- Some pairs may still fail to connect directly (mDNS names that do not
  resolve, R-04). A member connected to both sides then forwards their
  messages: the mesh becomes partial, with relaying as a fallback.
- A device whose page is reloaded loses all its connections. It rejoins by
  scanning any member that is still there.

What changes between the models is **how the replicas stay the same**.

## 3. Model 3: mesh with an elected leader

### How it works

- One participant is the **leader**. Every action (for example "X plays the
  centre cell") is sent to the leader as a proposal.
- The leader checks the proposal against the app rules, gives it the next
  sequence number, and broadcasts it. Every replica applies actions in
  sequence-number order, so all replicas go through the same states.
- The leader sends a heartbeat every second or so. If the heartbeats stop for
  a few seconds, the participants pick a new leader with a **deterministic
  rule** that needs no vote, for example "the oldest member still present".
- Each leader period has an **epoch** number. Messages from an older epoch are
  rejected, so a former leader that comes back cannot overwrite newer
  decisions.

This is a simple form of state machine replication with a primary.
Consensus protocols such as Raft do the same thing with stronger guarantees,
at the cost of a majority vote (see section 6).

### Problems it solves

- **Total order**: every replica sees the same actions in the same order.
- **Rules are enforced in one place**: "it is your turn", "this cell is free",
  "the first to answer wins" are checked by the leader. Two conflicting
  actions can never both be accepted.
- **Simple app model**: an app is a pure function `(state, action) → state`
  plus a validation function. App developers do not deal with conflicts.
- **Survives the loss of any device**, the leader included, without a new
  scan.

### What it avoids

- Conflicts and merges: they cannot happen, since one device decides.
- Waiting for slow devices: only the leader has to be reachable.

### Its problems

- **Split brain.** If the Wi-Fi splits the group in two, each half stops
  hearing the other half's leader and elects its own. Both halves continue,
  and their logs diverge. When they reconnect, one branch must win (for
  example the higher epoch, or the larger group) and the other branch's
  actions are **discarded**. Preventing this requires a majority vote, which
  does not work with two devices.
- **False failovers on mobile.** iOS suspends a page in the background (R-05).
  A leader whose user glances at a message looks dead after a few seconds: the
  group elects another leader, then the old one comes back. Epochs keep this
  safe, but frequent leader changes cause pauses.
- **Lost in-flight actions.** A proposal sent to a leader that dies before
  broadcasting it is lost. Participants must resend unconfirmed proposals to
  the new leader, and the leader must recognize duplicates.
- **Extra hop.** Each action goes to the leader and back. On a local network
  this costs a few milliseconds, which is negligible for Qrew's apps.

## 4. Model 4: mesh without a leader, ordered event log

### How it works

- Every participant broadcasts its actions directly to all others.
- Each action carries a **logical timestamp** (a Lamport clock: a counter that
  each device increments and that jumps ahead when it receives a higher
  value), plus the sender's ID to break ties. Sorting by `(timestamp, sender)`
  gives the same total order on every device, without any coordinator.
- The difficulty is knowing **when** an action can be applied: an action with
  a smaller timestamp may still be on its way. Two strategies exist:
  - **Pessimistic (stable delivery)**: apply an action only once every member
    has sent something with a higher timestamp, which proves nothing earlier
    can still arrive. This needs to hear from **every** member.
  - **Optimistic (rollback)**: apply actions immediately, and when an earlier
    action arrives late, roll the state back and replay the log in the right
    order. Fighting games use this technique ("rollback netcode").

### Problems it solves

- **No coordinator, no election, no failover**: every device is equal.
- **Total order** like model 3, so rules can be checked deterministically: each
  replica validates actions as it replays them, and all replicas reach the same
  verdict.
- **Lowest latency in the optimistic variant**: your own action shows
  instantly.

### What it avoids

- Leader elections, epochs and false failovers.
- The extra hop through a leader.

### Its problems

- **Pessimistic variant: one silent device blocks everyone.** If a phone goes
  to the background, nobody can apply any new action until it comes back or
  is removed from the group. Removing a member safely requires the group to
  agree on the new member list, which is again a coordination problem (known
  as view-synchronous membership).
- **Optimistic variant: actions can be undone.** If two players act
  concurrently, the replay may make one action invalid (the cell was taken by
  an earlier action). That player sees their move disappear. All app logic must
  be deterministic and replayable, and the log must be kept until every member
  has seen it.
- **Split brain** is not solved either: two halves keep ordering their own
  actions, and the merge after reconnection can invalidate many actions.
- **Most complex of the three to implement and test correctly**.

## 5. Model 5: mesh without a leader, CRDTs

### How it works

A CRDT (conflict-free replicated data type) is a data type whose replicas can
be modified independently and always **merge** to the same result, whatever
the order in which updates arrive, and however many times they arrive. The
merge is commutative, associative and idempotent. Each device modifies its own
replica immediately and sends the update; there is no order to agree on.

Examples:

- **Grow-only counter**: each device counts its own increments in its own
  slot. The value is the sum of the slots; merging takes, slot by slot, the
  maximum of the two replicas. Two devices that each add 1 while disconnected
  both see 2 after they reconnect.
- **Last-writer-wins register**: a value with a timestamp; the merge keeps the
  most recent write.
- **Observed-remove set**, **sequences** for collaborative text, and whole
  JSON documents (libraries such as Yjs and Automerge).

### Problems it solves

- **Always available**: every device keeps working, even alone, even during a
  partition. Nothing ever blocks.
- **Split brain becomes harmless**: both halves continue, and they merge
  automatically and correctly when they reconnect.
- **No leader, no election, no ordering**: the simplest network behaviour of
  the three. Any device can bring a newcomer up to date by sending its replica.
- **Offline-friendly**: matches goal G4 (short disconnection) and the
  offline use of IN-14 naturally.

### What it avoids

- Coordination of any kind: no waiting, no rollback, no failover.

### Its problems

- **CRDTs cannot enforce rules that need coordination.** A rule like "only one
  player can take this cell" or "only one participant wins the race" is an
  invariant over the whole group. Theory says that such non-monotonic rules
  cannot be guaranteed without coordination (the CALM theorem). With a CRDT,
  two concurrent claims of the same cell are both accepted locally, then the
  merge picks one deterministically, and the other player's action
  **silently disappears**.
- **Nuance for strictly turn-based games.** In tic-tac-toe, a player can only
  act after receiving the opponent's previous move, so two moves are never
  concurrent. If the platform delivers updates in **causal order** (an update
  is applied only after the updates it depends on), the game never meets a
  conflict. Conflicts come back with simultaneous actions, more than two
  active players, or concurrent controls such as "new game" pressed on two
  devices at once; each needs a deterministic resolution rule.
- **Metadata grows**: deletions leave tombstones, and per-device slots grow
  with the number of devices that ever joined. Negligible at Qrew's scale.
- **Modelling effort**: app state must be expressed as CRDTs, which is a new
  way of thinking for app developers. JSON-document libraries hide most of it
  but add weight to the bundle.

## 6. Background: what theory says no model can do

- **CAP**: during a network partition, a replicated system must choose between
  staying available (keep working on both sides) and staying consistent (all
  replicas agree). Model 5 chooses availability. Models 3 and 4 nominally
  choose consistency but, without a majority rule, behave like available
  systems that must repair divergence afterwards.
- **Majority quorums need at least three devices.** Consensus (Raft, Paxos)
  tolerates the loss of a minority. With two devices the majority is two: no
  failure is tolerated. Most Qrew sessions, tic-tac-toe included, have two
  active devices.
- **With two devices, resilience cannot save the activity.** If one of two
  tic-tac-toe players disappears, the game cannot continue in any model. What
  every model guarantees is that the state survives on the remaining device
  and the game resumes when the other comes back.

## 7. Comparison

| Criterion                              | Model 3: elected leader                         | Model 4: ordered log                                | Model 5: CRDTs                                |
| -------------------------------------- | ----------------------------------------------- | --------------------------------------------------- | --------------------------------------------- |
| Order of actions                       | Total, set by the leader                        | Total, from logical timestamps                      | None needed; merge is order-independent       |
| App rules (turns, unique claims)       | Enforced by the leader                          | Enforced by deterministic replay                    | Not enforceable without coordination          |
| One device goes silent                 | Leader: pause, then failover. Others: no effect | Pessimistic: everyone blocks. Optimistic: no effect | No effect                                     |
| Network split                          | Two leaders, one branch discarded on merge      | Two logs, merge may invalidate actions              | Both halves continue, automatic merge         |
| Own action shows                       | After a round trip to the leader                | Immediately (optimistic) or after stability         | Immediately                                   |
| What app developers write              | `validate` and `apply` functions                | Deterministic, replayable `apply`                   | State as CRDTs, plus rules for rare conflicts |
| Platform complexity                    | Medium: heartbeats, election, epochs, resend    | High: clocks, stability or rollback, membership     | Medium: causal delivery, replica sync         |
| Testing difficulty                     | Medium: failover cases                          | High: every interleaving                            | Low to medium: merge properties are testable  |
| Fit for tic-tac-toe                    | Very good                                       | Good                                                | Good with causal delivery                     |
| Fit for the shared counter             | Good                                            | Good                                                | Ideal                                         |
| Fit for a future "first to answer" app | Very good                                       | Good                                                | Poor                                          |

## 8. A combination worth considering

The three models are not exclusive. The CALM theorem suggests a split: use
coordination **only** for the rules that need it.

- **Base layer for every app**: mesh, causal delivery, replicas that merge as
  CRDTs. This gives availability, offline behaviour and automatic repair after
  a split.
- **Optional coordination**: an app that has a coordination-requiring rule
  (unique claims, races) asks the platform for an ordered decision, served by
  a leader as in model 3.

For Qrew's first two apps, the base layer alone would be enough: the counter is
a CRDT, and strictly alternating tic-tac-toe needs only causal delivery plus a
rule for concurrent "new game" requests. Following the "just enough" rule, the
optional coordination layer would then be out of scope until an app needs it,
and the app contract would be designed so that it can be added later.

The price of this direction is the novelty for app developers (thinking in
CRDTs) and the risk of discovering a rule that needs coordination earlier than
expected.

## 9. Questions for the decision

1. Which apps after tic-tac-toe and the counter are plausible? If "first to
   answer" games (quizzes, races) are likely, model 3 or the combination is
   safer than pure CRDTs.
2. Is losing an action after a network split acceptable (models 3 and 4), or
   must every action survive (model 5)?
3. How much platform complexity is acceptable for v1, given that the app
   contract is frozen only after the second app proves it?

## References

- Leslie Lamport, "Time, Clocks, and the Ordering of Events in a Distributed
  System", Communications of the ACM, 1978.
- Marc Shapiro, Nuno Preguiça, Carlos Baquero, Marek Zawirski, "Conflict-free
  Replicated Data Types", SSS 2011.
- Seth Gilbert, Nancy Lynch, "Brewer's Conjecture and the Feasibility of
  Consistent, Available, Partition-Tolerant Web Services", ACM SIGACT News, 2002.
- Joseph M. Hellerstein, Peter Alvaro, "Keeping CALM: When Distributed
  Consistency Is Easy", Communications of the ACM, 2020.
- Diego Ongaro, John Ousterhout, "In Search of an Understandable Consensus
  Algorithm" (Raft), USENIX ATC 2014.
- Martin Kleppmann, "Designing Data-Intensive Applications", O'Reilly, 2017,
  chapters 5 and 9.
