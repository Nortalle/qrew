# Message protocol — platform

Part 2 of the platform design: what devices send to each other, through QR
codes and through data channels. It uses the components and design rules of
the [platform design](README.md) and the decisions
[ADR-0010](../../decisions/0010-use-mesh-with-elected-leader.md) (mesh with an
elected leader) and
[ADR-0016](../../decisions/0016-encode-connection-data-in-a-compact-in-house-form.md)
(compact connection data). The Protocol component (`packages/core/src/protocol`)
encodes, decodes and validates everything described here; the session logic
decides when to send it. The sequence diagrams (part 3) show the exchanges in
order.

## Principles

- Every link starts from connection data that carry both ends' protocol
  versions, so versions are checked before any data channel opens, for QR and
  forwarded handshakes alike (SC-13).
- Messages carry codes and values, never user-facing text: each participant
  shows the texts of its own language (SC-34).
- The leader's log is the only source of order: app actions and membership
  changes are numbered entries of one log, applied in order by every replica
  (SC-17, ADR-0010).
- An app pauses in a group whose connected participants are fewer than its
  minimum (D-16): the leader numbers no action until the group has enough
  again.
- Names follow the [glossary](../00-framing/glossary.md) and the domain events
  of the [domain-driven design section](README.md#domain-driven-design).

## Constants

| Name                 | Value  | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PROTOCOL_VERSION`   | 2      | 1 until slice 4; 2 from slice 5, whose entry epochs name their leader ([Choices](#choices-and-the-options-not-taken)); see [Versioning](#versioning).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `OLDEST_COMPATIBLE`  | 2      | The oldest protocol version this build can talk to: a slice 5 build refuses the connection data of a slice 4 build, at version 1, and explains it with SC-13's message; the slice 4 build has no such check and goes on scanning or showing its answer, until it updates at its next start online; no link opens either way.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `HEARTBEAT_INTERVAL` | 1 s    | Often enough to detect silence well within K4's 10 s, cheap on a local network.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `SILENCE_TIMEOUT`    | 4 s    | A participant from whom nothing arrived, by any route, for 4 heartbeat intervals is silent.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `LINK_SILENCE`       | 2 s    | A direct link to a member not away on which nothing arrived for 2 heartbeat intervals is quiet ([Relays](#relays)), counted by a timer for each link from its last arrival. Worst case: the two ends last heard each other up to `HEARTBEAT_INTERVAL` apart, so the other end's `LinkState`, relayed, reaches a participant about 1 s, less the relay's delay, before `SILENCE_TIMEOUT` would make that end silent; it marks that end heard, and its next heartbeat follows through the relay. A check at each heartbeat instead of a timer would leave no margin. DR-07's tests tune it on real phones.                                                                                                                                                                                                                                 |
| `ELECTION_WAIT`      | 2 s    | How long a participant waits for the first in rank to start its epoch, and how long a new leader waits for the acknowledgements. A new leader starts its epoch `SILENCE_TIMEOUT` (4 s) after the old leader's last message, at once after `Away` or `Leave`, and 2 s later for each candidate skipped. K4's budget at worst, with one candidate skipped, a named member that does not acknowledge and one page of entries unanswered: 4 + 2 + 2 + 1 = 9 s, route changes included, since `ENTRIES_WAIT` counts from the first request for each page, under K4's 10 s (K4, SC-19, SC-27).                                                                                                                                                                                                                                                 |
| `ENTRIES_WAIT`       | 1 s    | How long a new leader waits for each page of entries that it fetches while it catches up, counted from its first request for that page to its source: the route is open, so the answer comes at once. A request sent again on a route change does not count it again ([Catching up](#catching-up)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `LINK_OPEN_TIMEOUT`  | 15 s   | Counted by the session logic on each device from the start of its connectivity checks with the other end (Transport port): past it, the link did not open (SC-09, SC-10, SC-15). A device showing its answer gets no check until the other camera reads it, so it also counts from showing its answer: past it with no check received, the link has not started, and the device keeps the answer on screen beside the offer to swap roles, or after a role swap the explanation of SC-15 (DR-04). A forwarded answerer, which shows nothing, counts from sending `ForwardedAnswer`. In the spike, the links that opened did so 147 to 635 ms after the answer was read ([spike](../00-framing/spike.md), H-02): 15 s leaves a wide margin for slower devices and networks, while a person still waits for an answer within a short time. |
| `JOIN_RETRY`         | 5 s    | A newcomer that has no answer after this time (`Welcome` or `JoinRefused`, or `GroupSummary` for a returning participant) sends its `JoinRequest` again.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `LEAVE_GRACE`        | 1 s    | A leaving device closes its links this long after sending `Leave`, or at once when it creates or joins a session before.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `MAX_MESSAGE_SIZE`   | 64 KiB | One data channel message, encoded; well below the 256 KiB that the rebuilt description declares (`a=max-message-size:262144`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `MAX_ACTION_SIZE`    | 4 KiB  | An app action's payload, encoded.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `MAX_APP_STATE_SIZE` | 32 KiB | An app state, encoded, so that a snapshot fits one message.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `MAX_DISPLAY_NAME`   | 32     | Unicode code points of a display name, after trimming.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `MAX_PARTICIPANTS`   | 8      | IN-02; an app may set a lower maximum.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

The Step 6 tests tune the timing values against real phones (DR-07).

## Identifiers and values

| Value                  | Content                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Encoding in messages                               |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Participant identifier | 128 random bits drawn by the participant when it first joins a session (DR-16), kept in its saved record. Identifiers are compared as unsigned 16-byte numbers, most significant byte first (D-15).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | base64url, 22 characters                           |
| Session identifier     | 128 random bits drawn by the creator (SC-01). A device whose saved record names another session joins as a newcomer, and its record is replaced.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | base64url, 22 characters                           |
| Epoch                  | An integer, 1 for the creator's epoch (SC-01), increased by each new leader (IN-07). Epochs are compared by number.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | integer, 1 to 2^31 − 1                             |
| Entry epoch            | The epoch in which an entry was numbered and the leader that numbered it. Two leaders can start the same epoch number, from views that differed for an instant or in two groups of a network split (SC-27): their entries then have different entry epochs. Two entry epochs are the same when both their numbers and their leaders are; positions in logs compare by epoch number, then sequence number. The empty log's position, sequence number 0, has epoch 1 and the creator ([Choices](#choices-and-the-options-not-taken)).                                                                                                                                                                                                                                                    | `{epoch, leader}`: integer, participant identifier |
| Sequence number        | The position of an entry in the leader's log, from 1, without gaps within a branch.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | integer, 1 to 2^31 − 1                             |
| Proposal counter       | A counter that each participant increases for each action it proposes, kept in its saved record (DR-03).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | integer, 1 to 2^31 − 1                             |
| Message identifier     | A counter that each device increases for each message it sends, to drop copies that arrive twice through relays. Not saved: at each page load the device draws its first identifier at random, from 1 to 2^30, so that a reloaded sender does not repeat the identifiers that receivers still keep. Receivers keep, per sender, the last 256 identifiers they accepted; the reloaded sender's next ones fall among them only if the new draw falls among the identifiers kept, a chance of about one in four million when they follow each other, a few times more when some went to other participants only; then only those messages are lost, as on a link that closes. From 2^30, at least 2^30 messages are left before 2^31 − 1 ([Choices](#choices-and-the-options-not-taken)). | integer, 1 to 2^31 − 1                             |
| Seniority              | The order of the participants in the membership list of the replica: a participant joining or coming back is appended at its end (glossary, SC-21). Earlier in the list means higher seniority.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | given by the list order                            |

## Connection data

A QR handshake shows two codes: the offer, on the participant's device, and the
answer, on the newcomer's device (D-10, SC-07). A forwarded handshake carries
the same data in `ForwardedOffer` and `ForwardedAnswer`. Each carries the
connection data of one end in the compact form of ADR-0016, as base64url text.

### Byte layout

| Bytes   | Field             | Content                                                                                                                                                  |
| ------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1       | Protocol version  | `PROTOCOL_VERSION` of the device that made the data.                                                                                                     |
| 1       | Oldest compatible | `OLDEST_COMPATIBLE` of that device. These two bytes come first in every version, so that any version can check compatibility (SC-13).                    |
| 1       | Kind and setup    | Bits 0–1: kind (1 offer, 2 answer, 3 refusal). Bits 2–3: DTLS setup role (0 `actpass`, 1 `active`, 2 `passive`). Bits 4–7: 0, reserved.                  |
| 1 + n   | ICE user fragment | Its length in bytes, then its UTF-8 bytes (4 to 32 bytes).                                                                                               |
| 1 + n   | ICE password      | Its length, then its UTF-8 bytes (22 to 32 bytes).                                                                                                       |
| 32      | DTLS fingerprint  | The SHA-256 certificate fingerprint.                                                                                                                     |
| 1       | Candidate count   | 1 to 4.                                                                                                                                                  |
| 7 to 19 | Each candidate    | Address family (0 IPv4, 1 IPv6, 2 `.local` name), then the address (4, 16 or 16 bytes: an mDNS name is a UUID), then the UDP port (2 bytes, big-endian). |

A refusal carries only its first three bytes ([Versioning](#versioning)).

**Encoding rules.** The encoder keeps the UDP host candidates of the first
component, in the browser's order, and drops the others (ADR-0016). It encodes
nothing, and the handshake ends with the failure "connection impossible on this
network" (IN-15, SC-15), when the description has no such candidate, a media
identifier other than `0`, a setup role outside the three above, a fingerprint
hash other than SHA-256, or a user fragment or password outside the lengths
above. For a QR code, it then drops candidates from the end, keeping at least
one, until the code needs QR version 10 or less at error correction level M;
if even one candidate does not fit, the same failure ends the handshake.

**Versions first.** A reader checks the frame that every version keeps
before the rest (`readVersions`), and gives no code (DR-05) for text outside
it:

- base64url text;
- the two version bytes, the oldest compatible one from 1 to the version;
- the third byte with a kind from 1 to 3 in bits 0 and 1 and bits 4 to 7 at
  0;
- the size: exactly three bytes for a refusal (third byte 3), otherwise at
  least the smallest link data, 71 bytes (3 + 1 + 4 + 1 + 22 + 32 + 1 + 7,
  one IPv4 candidate).

Connection data in that frame whose versions are incompatible with its own
are refused whatever follows, since a later version may lay out the bytes
after the third differently. Only compatible data are decoded in full; data
that then fail are no code. The frame keeps most foreign codes out (digits, a
word, a short token), not all: a long foreign base64url text passes it about
2 % of the time, and then reads as an incompatible version. Qrew's in-page
scanner takes an offer only with its `#o=` mark ([Offer as a
URL](#offer-as-a-url)); an answer or a refusal is bare text.

**Decoding.** The decoder rebuilds a minimal data-channel description from a
template: one `m=application` section with `a=mid:0`, `a=sctp-port:5000`,
`a=max-message-size:262144`, the decoded fields, each candidate as a host
candidate, and `a=end-of-candidates` (non-trickle ICE, D-14).

### Offer as a URL

The offer is a URL that the phone's camera app can open (D-10, spike H-05):
`<origin>/qrew/#o=<base64url>`. The connection data stay in the fragment,
which the browser never sends to the server. When such a URL is opened, the shell
reads the fragment, removes it from the address with `history.replaceState`,
so that the offer does not stay in the browser's history entry, and passes it
to `joinFromOffer(fragment)`. Qrew's in-page scanner takes a code as an offer
only with its `#o=` mark. The answer is the base64url text alone: only Qrew's
own scanner reads it.

### Size against the QR capacity

The spike measured the reduced form at 95 to 121 bytes with a 6-byte header
([spike](../00-framing/spike.md), H-01). This layout has a 3-byte header, so
the same descriptions take 92 to 118 bytes.

| Code   | Spike measure (H-01)                                           | This layout                     | QR version, level M    |
| ------ | -------------------------------------------------------------- | ------------------------------- | ---------------------- |
| Offer  | 100 to 121 bytes of reduced form; URL of 168 to 201 characters | 97 to 118 bytes; URL under 200  | 10 at most (213 bytes) |
| Answer | 95 to 121 bytes                                                | 92 to 118 bytes; 158 characters | 9 at most (180 bytes)  |

At 118 bytes, base64url gives 158 characters; with an origin of 30 characters
and the `/qrew/#o=` path, the URL takes 197 characters. Byte-mode capacities
at level M are from ISO/IEC 18004:2015, table 7. The spike read every code of
version 10 or less from a screen, which is why the encoder stops at version
10; risk R-02 notes that dense codes scan poorly. lean-qr draws the codes at
level M at least (`minCorrectionLevel`, ADR-0015). A test fails if a recorded
offer URL needs a version above 10 (ADR-0016).

## Data channel messages

### Transport and encoding

- One data channel per link, `ordered: true` and reliable (the WebRTC
  default): within a link, messages arrive once and in order while the link is
  open.
- A message is a UTF-8 JSON text of at most `MAX_MESSAGE_SIZE`. JSON keeps
  messages readable in tests and logs; their sizes are small next to the
  link's capacity.
- `decodeMessage` validates each message against its type's fields and limits
  before the session logic sees it. A message that fails is dropped, and the
  session logic counts it for tests; nothing is shown to the person.

### Envelope

| Field  | Type                           | Content                                                                                                                                                                                                                                                                         |
| ------ | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `v`    | integer                        | `PROTOCOL_VERSION` of the sender.                                                                                                                                                                                                                                               |
| `t`    | string                         | The message type, one of the names below.                                                                                                                                                                                                                                       |
| `id`   | integer                        | The sender's message identifier. A receiver drops a message whose `from` and `id` it saw among the last 256 from that sender; the first identifier is drawn at each page load ([Identifiers and values](#identifiers-and-values)).                                              |
| `from` | participant identifier         | The original sender. A relay does not change it.                                                                                                                                                                                                                                |
| `to`   | participant identifier or none | The final receiver of a message sent to one participant; absent for a message to everyone it reaches (the types that [Relays](#relays) lists), and on a `JoinRequest`, a newcomer's or a returning participant's, until its QR handshake participant forwards it to the leader. |
| `e`    | integer                        | The sender's current epoch, as it knows it. Used only as the [epoch rules](#epochs-and-leaders) say.                                                                                                                                                                            |
| `body` | object                         | The fields of the message type.                                                                                                                                                                                                                                                 |

### Messages

| Type              | Sender → receivers                                                                                                      | When                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Body fields and limits                                                                                                                                                                                                                                                                                | What the receiver does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Scenarios                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `JoinRequest`     | newcomer → its QR handshake participant → leader                                                                        | First message on the new link; again after `JOIN_RETRY` without an answer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `participant`: identifier; `displayName`: string ≤ 32 or none; `realAddress`: boolean (DR-02); `rejoin`: none, or `{session, lastSequence, lastEntryEpoch}`, the last an entry epoch; `group`: none, or the [group summary](#group-summary) of the group it comes from, present whenever `rejoin` is. | The QR handshake participant learns from it which participant is at the other end of the link, and sends its `LinkState`; unless it is the leader, it forwards the request to the leader it follows, with `to` set to the leader and the other envelope fields unchanged. A repeat of an admitted request gets the same answer. A returning participant always carries `group`, a participant returning alone being a group of one, and starts the [merge](#linking-groups-again) (SC-24, SC-25, SC-28). Otherwise the leader checks the place left (SC-12; a disconnected participant keeps its place, SC-26), numbers `participant-joined` and sends `Welcome`, or sends `JoinRefused`. A leader that has not caught up keeps the request aside until it has ([Catching up](#catching-up)).                                                                                                                           | SC-03 to SC-05, SC-07, SC-12, SC-24 to SC-26, SC-28 |
| `JoinRefused`     | leader → newcomer, through its QR handshake participant                                                                 | The session is full, or the leader is busy with another merge.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `reason`: `full` or `busy`; `max`, with `full` only: integer, 1 to `MAX_PARTICIPANTS`, the app's maximum.                                                                                                                                                                                             | `full`: the newcomer shows that the session is full, with `max` as "`max` of `max` participants", and closes the link (SC-12, SC-26). `busy`: it sends its `JoinRequest` again after `JOIN_RETRY`, without showing anything.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | SC-12, SC-26, SC-28                                 |
| `Welcome`         | leader → newcomer, through its QR handshake participant                                                                 | After numbering its `participant-joined` entry.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | A [snapshot](#snapshot).                                                                                                                                                                                                                                                                              | The newcomer replaces its replica with the snapshot, saves it, and starts the forwarded handshakes in which it offers (DR-02) with the participants it has no link with (SC-08).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | SC-03 to SC-05, SC-07, SC-08                        |
| `ForwardedOffer`  | offerer → other participant, through the relays of its route ([Relays](#relays)), at first the QR handshake participant | A member offers to each member it has no link and no forwarded handshake with, once a route reaches it and DR-02 makes it the offerer: a newcomer after `Welcome`; a returning participant, and each participant of a discarded branch, after its `Snapshot` (SC-24, SC-25, SC-28); the other members once they have the entry that makes it a member (`participant-joined`, or `participant-rejoined`), which the leader numbers; a member marked disconnected waits for its `participant-rejoined`. A forwarded handshake that ended relayed or refused still counts, so that a `LinkState` or an `Entry` starts no new offer to that member, until either of them comes back or their groups are linked again (a `participant-rejoined` entry for that member; the device's own `Welcome`, or its own `Snapshot` after a merge, not one that answers a `ResyncRequest`), or that member leaves.              | `data`: connection data, kind offer, base64url ≤ 256 characters.                                                                                                                                                                                                                                      | Checks the versions; if compatible, accepts the offer and replies with `ForwardedAnswer`; if not, replies with refusal data and both treat the pair as not linkable. An offer from a member whose forwarded handshake with the receiver ended relayed or refused replaces that handshake; an offer from a member with which it has a link or a forwarded handshake under way, such as one that crosses its own, is dropped.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | SC-08, SC-13, SC-24, SC-25, SC-28                   |
| `ForwardedAnswer` | other participant → offerer, on the link the offer came by, then along the relays' routes                               | In reply to `ForwardedOffer`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `data`: connection data, kind answer or refusal, base64url ≤ 256 characters.                                                                                                                                                                                                                          | Accepts the answer; the link opens, or after `LINK_OPEN_TIMEOUT` both send `LinkState` without it, and a [relay](#relays) carries their messages (SC-09).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | SC-08, SC-09, SC-24                                 |
| `LinkState`       | every participant → every participant it reaches                                                                        | When one of its links opens, once it knows the participant at the other end, or closes, or becomes quiet or carries a message again ([Relays](#relays)), or one of its forwarded handshakes ends relayed (SC-09): its link did not open within `LINK_OPEN_TIMEOUT`, or no message can carry its connection data.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `links`: list of ≤ 7 participant identifiers it has a direct link with that is not quiet ([Relays](#relays)).                                                                                                                                                                                         | Updates its view of the mesh and its routes ([Relays](#relays)); a new route may start a forwarded handshake (SC-08). A newcomer that does not know yet who is at the other end of its QR handshake's link learns it from the first `LinkState` there that names it, and sends its own.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | SC-08, SC-09, SC-22                                 |
| `Heartbeat`       | every participant → everyone it reaches, directly or through relays                                                     | Every `HEARTBEAT_INTERVAL`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `leader`: identifier of the leader it follows; `lastSequence`: integer; `lastEntryEpoch`: entry epoch.                                                                                                                                                                                                | Marks the sender heard. Compares the sender's leader and epoch with its own ([epoch rules](#epochs-and-leaders)): a different live leader means that two groups meet, but not a `leader` that is the sender of an `EpochStarted` that it keeps aside, in that epoch, whoever sends the `Heartbeat`. From the leader it follows: a `leader` that is another participant, in a newer epoch, means that its leader no longer leads, and its election starts as if that leader were gone, following the `EpochStarted` kept aside from that new leader if it names it; otherwise it ends an election under way if that leader is not away. A last entry beyond its own, or one that it holds with another entry epoch, shows a gap or a diverged log, and one before its own shows that its log went further than the leader's: it sends `ResyncRequest` ([Ordering, duplicates and loss](#ordering-duplicates-and-loss)).  | SC-19 to SC-22, SC-27, SC-28                        |
| `Away`            | participant → everyone it reaches                                                                                       | Its page becomes hidden (DR-07).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | none                                                                                                                                                                                                                                                                                                  | Marks the sender away in its own view: it is not ranked, and it is silent only once no route reaches it, so that a new leader's `EpochStarted` names it (DR-07). If the sender is the leader, starts an [election](#epochs-and-leaders) at once.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | SC-19, SC-22                                        |
| `Back`            | participant → everyone it reaches                                                                                       | Its page becomes visible again.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | none                                                                                                                                                                                                                                                                                                  | Marks the sender present in its own view: it is ranked again. If the sender is the leader it follows, an election under way ends ([Election](#epochs-and-leaders)), and that leader's next `Heartbeat` shows whether it still leads (`Heartbeat`). Away and back change no replica (DR-07).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | SC-20                                               |
| `EpochStarted`    | new leader → everyone it reaches                                                                                        | It wins an election, or its branch is kept after a merge.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `members`: identifiers of the members it heard from within `SILENCE_TIMEOUT`, itself and away ones included, but not those that its election skipped or that sent `Leave`; after a merge, of the participants it merged; ≤ 8. `lastSequence`: integer; `lastEntryEpoch`: entry epoch.                 | Applies the [epoch rules](#epochs-and-leaders): a participant named in `members` follows the new leader and replies `EpochAck`, then resends its pending proposal, its next kept ones following one at a time (DR-03); one that still hears its leader, not away, keeps it aside until its own election starts, unless its own page is hidden. The new leader, once caught up, numbers its own kept proposals in order (DR-03).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | SC-19 to SC-21, SC-24, SC-25, SC-27, SC-28          |
| `EpochAck`        | follower → new leader                                                                                                   | When it follows an `EpochStarted`, the one it kept aside included.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `lastSequence`: integer; `lastEntryEpoch`: entry epoch.                                                                                                                                                                                                                                               | See [Catching up](#catching-up).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | SC-19 to SC-21, SC-24, SC-25, SC-27, SC-28          |
| `EntriesRequest`  | new leader → its source: the participant whose acknowledged log is the longest of the members still heard               | [Catching up](#catching-up).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `lastSequence`: integer; `lastEntryEpoch`: entry epoch: the new leader's last entry.                                                                                                                                                                                                                  | Replies with `Entries`, the next page after that entry, when its log holds it; otherwise with a `Snapshot` (its log starts at a later snapshot point, or the new leader's log diverged).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | SC-19, SC-24                                        |
| `Entries`         | source → new leader, in reply to `EntriesRequest`; leader → one participant, in reply to `ResyncRequest`                | In reply.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `entries`: up to 16 [entries](#entries), in order; the whole message ≤ `MAX_MESSAGE_SIZE`.                                                                                                                                                                                                            | The new leader applies them as if they came in `Entry` messages, sends each as `Entry` to everyone, and asks for the next page until it has the source's last entry. A follower applies those of its leader as entries ([Ordering, duplicates and loss](#ordering-duplicates-and-loss)), then the entries it kept aside; still behind its leader, it sends `ResyncRequest` again.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | SC-19, SC-22, SC-24                                 |
| `ProposeAction`   | participant → leader                                                                                                    | Its app calls `propose(action)` and every earlier proposal of this participant is numbered or refused; otherwise once the one before it is. Its replica keeps its proposals in order and drops none (DR-03). Sent again, with the same counter, to a new leader, or when the route to the leader changes or appears ([Ordering, duplicates and loss](#ordering-duplicates-and-loss)). A leader that has not caught up keeps it aside ([Catching up](#catching-up)). While the app is paused, a proposal stays pending, the leader's own and a follower's alike: the leader numbers its own once the group has its minimum again; a follower refused with `paused` keeps its pending proposal and sends it again, with the same counter, once an entry or a `Snapshot` shows the app no longer paused; after a merge, both follow its `Snapshot` (DR-17, [Linking groups again](#linking-groups-again), step 5). | `counter`: proposal counter; `action`: app JSON, ≤ `MAX_ACTION_SIZE`.                                                                                                                                                                                                                                 | The leader drops a counter not above the proposer's last numbered one (DR-03), and answers the last counter it refused to that proposer with the same `ActionRefused`, without validating it again. It refuses another participant's proposal with `paused` while the app is paused (D-16), and keeps its own pending then; otherwise it asks the app's `validate`, then numbers an `action` entry or refuses with `rules`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | SC-17, SC-18                                        |
| `ActionRefused`   | leader → proposer                                                                                                       | A proposal is refused.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `counter`: proposal counter; `reason`: `rules` or `paused`.                                                                                                                                                                                                                                           | With `rules`, the proposer's replica forgets its pending proposal when `counter` is that proposal's, otherwise drops the message; with `paused`, it keeps that proposal pending and sends it again once an entry or a `Snapshot` shows the app no longer paused, the repeat check making it safe (DR-17); either way no participant applies it, and the app is not told (SC-18). After a refusal with `rules`, the proposer sends its next kept proposal, if any (DR-03).                                                                                                                                                                                                                                                                                                                                                                                                                                               | SC-18                                               |
| `Entry`           | leader → everyone it reaches                                                                                            | The leader numbers an entry; a `participant-joined` entry goes to every participant but its newcomer, whose `Welcome` holds it; a relay may still pass it on to the newcomer, which drops it (no replica before `Welcome`, a duplicate after).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | An [entry](#entries).                                                                                                                                                                                                                                                                                 | See [Ordering, duplicates and loss](#ordering-duplicates-and-loss).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | SC-04, SC-05, SC-08, SC-17, SC-22, SC-29, SC-35     |
| `ResyncRequest`   | participant → leader                                                                                                    | The log of the leader it follows does not extend its own: an entry beyond its next one (a gap), an entry already applied with another entry epoch, the next entry with a `previous` that is not the entry epoch of its last entry, or a `Heartbeat` of its leader that shows either ([Ordering, duplicates and loss](#ordering-duplicates-and-loss)). One request at a time: again after `Entries` that leave it behind or, with no answer, on the next `Heartbeat` of its leader that still shows the gap or the divergence.                                                                                                                                                                                                                                                                                                                                                                                   | `lastSequence`: integer; `lastEntryEpoch`: entry epoch: its last entry.                                                                                                                                                                                                                               | The leader replies with `Entries`, the next page after the participant's last entry, when its log holds that entry; otherwise, the participant's log going further than the leader's ([Catching up](#catching-up)) or having diverged, with a `Snapshot`. It repairs the log of a participant that follows the leader in its epoch, and never replaces a merge ([Former leader](#epochs-and-leaders)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | SC-09, SC-17, SC-19, SC-22                          |
| `Snapshot`        | leader → one participant; source → new leader                                                                           | In reply to `ResyncRequest` or `EntriesRequest`, or to each participant of a discarded branch after a merge.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | A [snapshot](#snapshot).                                                                                                                                                                                                                                                                              | Replaces its replica with it and saves it. Like a participant of a discarded branch ([Linking groups again](#linking-groups-again), step 5), it checks the entries of its log that the snapshot replaces, after the fork point of the two epoch histories: after a resync or a new leader's catching up, if they hold an action of its own, its device tells it that its actions were discarded (SC-28); after a merge, step 5's rule applies: it is told so when they hold an action entry that is its own, or any action entry while it kept a proposal, and its kept proposals are then dropped. Otherwise they follow the snapshot: every one whose counter is not above its own `lastCounter` there is dropped, since the leader numbered it, and the others stay (DR-03). Then it applies the entries it kept aside that come after the snapshot, and starts the forwarded handshakes in which it offers (SC-08). | SC-19, SC-20, SC-22, SC-24, SC-25, SC-28            |
| `GroupSummary`    | each leader → everyone it reaches: its group and the other group                                                        | Two groups are linked again.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | A [group summary](#group-summary).                                                                                                                                                                                                                                                                    | Every device applies `chooseKeptBranch` to both summaries ([merge](#linking-groups-again)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | SC-20, SC-24, SC-25, SC-28                          |
| `Leave`           | participant → everyone it reaches                                                                                       | The person chooses to leave.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | none                                                                                                                                                                                                                                                                                                  | Every receiver keeps that the sender left: it is neither ranked nor named ([Election](#epochs-and-leaders)). The leader numbers `participant-left` at once, or once it has caught up. If the sender is the leader, the others start an election at once, and the new leader, once caught up, numbers `participant-left` for each member that sent `Leave` and is still a member, that leader included, before its kept proposals. The sender closes its open links after `LEAVE_GRACE`, or at once when it creates or joins a session before, and forgets the session (SC-29).                                                                                                                                                                                                                                                                                                                                          | SC-19, SC-29                                        |

### Entries

An entry is a numbered element of the leader's log, sent in `Entry` and
`Entries`.

| Field         | Type                   | Content                                                                                                                                                                                                                                                                                                                               |
| ------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `n`           | integer                | Its sequence number.                                                                                                                                                                                                                                                                                                                  |
| `epoch`       | entry epoch            | Its entry epoch: the epoch in which it was numbered, and the leader that numbered it; it may be older than the envelope's `e` when a new leader resends it.                                                                                                                                                                           |
| `previous`    | entry epoch            | The entry epoch of the entry before it in the leader's log, `n` − 1, or of the log's base when `n` − 1 is the base (for `n` = 1 in a new session, epoch 1 and the creator). Written by the leader that numbers the entry, and kept when a new leader sends it again ([Ordering, duplicates and loss](#ordering-duplicates-and-loss)). |
| `kind`        | string                 | One of the kinds below.                                                                                                                                                                                                                                                                                                               |
| `subject`     | participant identifier | The participant it is about: the proposer of an action, the member who joined, left or was disconnected.                                                                                                                                                                                                                              |
| `counter`     | integer or none        | For an action: the proposer's proposal counter (DR-03).                                                                                                                                                                                                                                                                               |
| `action`      | app JSON or none       | For an action: its payload.                                                                                                                                                                                                                                                                                                           |
| `displayName` | string or none         | For `participant-joined`: the display name, chosen or default (SC-05).                                                                                                                                                                                                                                                                |
| `realAddress` | boolean or none        | For `participant-joined` and `participant-rejoined` (DR-02).                                                                                                                                                                                                                                                                          |

| Kind                       | Numbered when                                                                                                                                                                                        | Applying it                                                                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `action`                   | The app's rules accept a proposal, and the app is not paused (SC-17, D-16).                                                                                                                          | The app's `apply`; the proposer's last numbered counter is updated in the replica (DR-03).                                            |
| `participant-joined`       | A newcomer is admitted (SC-07).                                                                                                                                                                      | Appends the member to the membership list; the app's `participantsChanged`; starts the app when the minimum is first reached (SC-03). |
| `participant-rejoined`     | A known participant comes back (SC-24, SC-25), or joins the kept branch after a merge (SC-28).                                                                                                       | Moves the member to the end of the list, so that its seniority is the lowest (SC-21); status connected.                               |
| `participant-disconnected` | Nothing arrived from the member, by any route, for `SILENCE_TIMEOUT`; a member marked away is silent only once no route reaches it (SC-22, DR-07).                                                   | Status disconnected; the member keeps its place (SC-26).                                                                              |
| `participant-left`         | The leader receives `Leave`; a new leader, once caught up, removes each member that sent `Leave` and is still a member, a leader that left included; or a member left in a discarded branch (SC-29). | Removes the member from the list.                                                                                                     |

Whether the app runs or is paused, and the events that `participantsChanged`
receives (SC-35), follow from the entries alone, so that every replica
computes them in the same order. Once started, the app is paused while fewer
members than its minimum are connected (D-16).

### Snapshot

| Field            | Type                                     | Content                                                                                                                                |
| ---------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `session`        | session identifier                       | The session.                                                                                                                           |
| `app`            | string ≤ 64                              | The app's `id`.                                                                                                                        |
| `members`        | list of ≤ 8 members                      | In seniority order; each: identifier, display name, status (connected or disconnected), last numbered proposal counter, `realAddress`. |
| `epoch`          | integer                                  | The current epoch.                                                                                                                     |
| `leader`         | participant identifier                   | The current leader.                                                                                                                    |
| `lastSequence`   | integer                                  | The sequence number of the last entry applied to `appState`.                                                                           |
| `lastEntryEpoch` | entry epoch                              | The entry epoch of that entry.                                                                                                         |
| `history`        | list of ≤ 16 `{epoch, leader, from}`     | The epoch history of the log: the first sequence number numbered in each entry epoch, oldest first.                                    |
| `started`        | boolean                                  | Whether the app has started (SC-02, SC-03).                                                                                            |
| `appState`       | app JSON ≤ `MAX_APP_STATE_SIZE`, or none | The app state, if the app has started.                                                                                                 |

### Group summary

| Field          | Type                                 | Content                                                                                                                                                                                                      |
| -------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `size`         | integer, 1 to 8                      | The participants that follow the group's leader in its epoch and that it reaches, itself included, counted before the two groups are linked again; a participant that follows another leader is not counted. |
| `epoch`        | integer                              | The group's epoch.                                                                                                                                                                                           |
| `leader`       | participant identifier               | The group's leader.                                                                                                                                                                                          |
| `lastSequence` | integer                              | The group's last sequence number.                                                                                                                                                                            |
| `history`      | list of ≤ 16 `{epoch, leader, from}` | The epoch history of the group's log, as in a snapshot.                                                                                                                                                      |
| `left`         | list of ≤ 8 identifiers              | Members that left in this group since its epoch history diverged.                                                                                                                                            |

## Epochs and leaders

**Election.** A participant starts an election when the leader it follows has
been silent for `SILENCE_TIMEOUT`, has sent `Away`, or has sent `Leave`. It
ranks by seniority the members of its replica that it heard from within
`SILENCE_TIMEOUT`, that are not away and that have not sent `Leave`, itself
included. If it ranks first, it starts an epoch one higher than any epoch it
knows and sends `EpochStarted`, with `members` set to every member it heard
from within `SILENCE_TIMEOUT`, itself and away ones included, but not one
that sent `Leave`: a participant away is not ranked, but it follows the new
leader too (DR-07). Otherwise it waits `ELECTION_WAIT` for the
`EpochStarted` of the first in rank; if none comes, it skips that
participant, which its own `members` would then leave out, and ranks again
(SC-19, SC-21). An election under way ends when the leader it follows is
heard again and not away (its `Back` or `Heartbeat`) before the participant
follows a new epoch: it keeps following that leader. A `Heartbeat` from the
leader it follows that names another leader, in a newer epoch, means that
its leader no longer leads: its election starts as if that leader were gone
(DR-07). A participant whose own page is hidden is away in its own eyes and
ranks nobody: it follows at once an `EpochStarted` that names it, the one it
kept aside included if it heard from its sender within `SILENCE_TIMEOUT`,
and starts its election when its page becomes visible again if the leader
it follows is still silent, away or gone (DR-07). A
participant cut off from every other is a group of one and becomes its
leader, once its page is visible (SC-27).

**Following a new epoch.** A participant follows an `EpochStarted` with a
higher epoch than its own only if `members` names it and the leader it follows
is silent, away or gone, or is the sender, or its own page is hidden, or the
merge kept the sender's branch ([Linking groups again](#linking-groups-again)).
Each participant counts `SILENCE_TIMEOUT` from the last message that it
received from its leader, so the others may find the leader silent before it
does: an `EpochStarted` that names it and arrives while its leader is still
heard and not away is kept aside, the one with the highest epoch, then, for
one epoch number, the one whose sender has the higher seniority. The entries
that its sender numbers meanwhile are kept aside with it, one `Entries` page
at most (16): later ones are dropped, and once it follows that sender, the
gap they leave is filled by resync
([Ordering, duplicates and loss](#ordering-duplicates-and-loss)). A `Heartbeat`
whose `leader` is its sender, in that epoch, is not two groups meeting,
whoever sends it. When its own
election starts, it follows that `EpochStarted` instead of ranking, if it
heard from the sender within `SILENCE_TIMEOUT`, then applies the entries kept
with it. If its leader is still heard `SILENCE_TIMEOUT` after that
`EpochStarted` arrived, two groups meet, as below, and the merge decides on
the kept entries. A participant follows one leader per epoch number: an
`EpochStarted` with the epoch number of the leader it follows, from another
leader, whether it names the participant or not, means that two groups meet,
as below. This is the case of two candidates whose views differed for an
instant, such as one skipped at the `ELECTION_WAIT` boundary that started its
epoch all the same, and of a leader that receives the other's `EpochStarted`:
the merge decides between the two leaders of that number, and its kept leader
starts an epoch higher than both.

**Two groups meet.** In every other case, a message showing a different
leader that is alive (an `EpochStarted` that does not name the receiver, or
that comes from another leader of the epoch number it follows, or a
`Heartbeat` from a participant that follows another live leader, but not one
whose `leader` is the sender of an `EpochStarted` kept aside, in that epoch,
whoever sends it) means that two groups
are linked again, for example over links that stayed open through a split
(spike H-06). The receiver tells its leader, and the two leaders exchange
`GroupSummary` ([merge](#linking-groups-again)). Nobody follows the other
group's epoch before the merge decides.

**Epoch filter.** Messages that only a leader sends (`Entry`, and `Entries`,
`Snapshot` sent by a leader, `EpochStarted`, `Welcome`, `ActionRefused`) are
dropped when their envelope's `e` is lower than the receiver's epoch (SC-20).
Messages from followers are never dropped for their `e`: a proposal sent just
before a failover still reaches the new leader (DR-03).

**Former leader.** A leader that comes back after others elected a new one
leads a group of its own, which counts only itself and the participants that
still follow it: its `Heartbeat` shows a live leader that is not the other
group's, so the two groups meet as above, and the
[merge](#linking-groups-again) decides (D-15). When the group that elected the
new leader is larger, as in SC-20, its branch is kept: the former leader
receives `EpochStarted` and a `Snapshot`, and the entries it numbered after
the fork point are discarded. This rule takes precedence over resync:
`ResyncRequest` repairs the log of a participant that follows the leader in
its epoch, by a `Snapshot` when that log diverged; it never replaces a merge,
so a former leader or a participant of another group goes through
[Linking groups again](#linking-groups-again).

## Catching up

A new leader numbers nothing before it has the longest log of its group:

1. It waits for an `EpochAck` from every participant of its own group named
   in `members`, for at most `ELECTION_WAIT`. An `EpochAck` that arrives
   after that wait changes no source: the longer log of its sender, if any,
   is cut back by resync, as that of a source given up.
2. It picks, among the acknowledgements of the members still heard, the one
   with the highest `(lastEntryEpoch, lastSequence)`, if it comes after its
   own last entry; otherwise it has caught up.
3. It sends that participant, its source, `EntriesRequest` with its own last
   entry. The source answers with `Entries`, the next page after that entry,
   when its log holds it; otherwise, its log starting at a later snapshot
   point or the new leader's last entries having diverged from it, with a
   `Snapshot`, which the new leader adopts. The new leader sends the entries
   it receives as `Entry` to everyone: they were validated by the old leader
   and may already be applied somewhere. It asks for the next page until it
   has the source's last entry. It sends its request again when its route to
   the source changes, a link that opens, closes, becomes quiet or carries
   again ([Relays](#relays)), but `ENTRIES_WAIT` counts from its first request
   for each page, so that route changes do not extend it. A source that no
   route reaches is given up at once, and one that sends no answer within
   `ENTRIES_WAIT` is given up too: the new leader goes back to step 2 without
   it, and goes on with the log it has when no member is left. The entries
   that only a source given up on holds are then lost: at the leader's next
   `Heartbeat`, whose last entry comes before their holder's own, or its next
   entry, their holder finds that its log went further or diverged, and the
   `Snapshot` that answers its `ResyncRequest` replaces them, telling it if
   they held an action of its own ([Ordering, duplicates and
   loss](#ordering-duplicates-and-loss), `Snapshot`).
4. It then numbers new entries in its epoch. After a `Snapshot` it has no
   entries to send: the members whose logs it does not extend resync.

Until it has caught up, a new leader keeps aside, in the order they arrive,
the `ProposeAction` and `JoinRequest` messages that reach it, resends
included, and its own proposals; a `GroupSummary` is not kept aside: the
merge starts at once, and the kept leader catches up again in its higher
epoch. Once caught up, it removes the members that sent `Leave`
(`participant-left`), numbers `participant-disconnected` for each member
already silent, then handles the messages kept aside in their order, its
own kept proposals first: a leader cut off from every other, as the leader
of its group of one, thus finds its app paused before its own kept
proposals (D-16), and keeps them pending (`ProposeAction`). The repeat
check comes first (DR-03): an action that the old leader numbered and that
reached only a participant with a longer log is then in the new leader's
log, and is not numbered twice.

After a merge, the kept leader catches up from its own group only: the
participants of the discarded branch, a former leader among them
([Former leader](#epochs-and-leaders)), receive a `Snapshot`
([Linking groups again](#linking-groups-again)), and their `EpochAck` only
confirms that they follow.

## Relays

- A participant's routes come from the `LinkState` messages it received: it
  sends to a participant through its direct link if it has one that is not
  quiet, otherwise
  through the shortest path of links, at most two relays for eight
  participants; between paths of equal length, through the relay with the
  highest seniority (IN-04, SC-09); a participant that is not in the
  membership list yet, such as a newcomer before its `participant-joined`
  entry, ranks after the members, the smaller identifier first. Every participant computes
  the same route from the same membership list and link states.
- A relay forwards a message whose `to` names another participant, unchanged.
  A message to everyone, one with no `to` whose type the
  [Messages](#messages) table sends to everyone it reaches (`LinkState`,
  `Heartbeat`, `Away`, `Back`, `EpochStarted`, `Entry`, `GroupSummary`,
  `Leave`), is forwarded once to each link whose participant has no direct
  link with the sender; the message identifier drops the copies. A
  `JoinRequest`, a newcomer's or a returning participant's, which has no
  `to` until its QR handshake participant forwards it to the leader, is
  never relayed to everyone.
- A member reached through a relay is connected: `participant-disconnected`
  counts relayed messages.
- A direct link to a member that is not away is quiet once nothing arrived
  on it for `LINK_SILENCE`, until a message arrives on it again. A device
  leaves its quiet links out of its `LinkState`, which it sends again when a
  link becomes quiet or carries a message again, and out of its own routes;
  it keeps them open and still sends on them its messages to everyone. A
  link that stops carrying messages without closing leaves both ends hearing
  nothing on it, so neither tells it: the relays then pass the messages to
  everyone across it, and routes to one go around it, before
  `SILENCE_TIMEOUT` makes either end silent for the other. A link that
  carries messages again, after a short network outage, is told and used
  again, as links that stay open through one are (spike H-06). A link that
  carries messages one way only stays told by the end that still receives:
  the relays then carry nothing to the end that receives nothing, which
  finds the other silent after `SILENCE_TIMEOUT`, as before this rule,
  until the transport closes the link. The count starts again when the
  member at the other end becomes a member or comes back from away, so
  that such a link is not quiet at once. A quiet link is still a link: it
  starts no forwarded handshake.

## Linking groups again

A network split leaves groups that each go on with their own leader (SC-27).
They are linked again when a participant of one group comes back through a
reconnection with a participant of the other, or when their links are found
to have stayed open (SC-28):

1. **Summaries.** Each leader sends the `GroupSummary` of its group, counted
   before the link, to both groups. A returning participant's `JoinRequest`
   carries its group's summary, and its replica stays as it is until the merge
   decides; a participant returning alone is a group of one. A leader handles
   one merge at a time and refuses another `JoinRequest` with `busy` meanwhile.
2. **Decision.** Every device applies `chooseKeptBranch` to the two summaries
   (D-15): the group with more participants, then the higher epoch, then the
   leader with the smaller identifier.
3. **Fork point.** From the two epoch histories, every device finds the fork
   point: the last sequence number numbered in the same entry epoch, number
   and leader, in both logs; when both histories end in the same entry
   epoch, the shorter log's last sequence number.
4. **Kept leader.** The leader of the kept branch starts an epoch higher than
   both and sends `EpochStarted` to both groups. It numbers
   `participant-rejoined` for each participant of the other group, in that
   group's seniority order, and `participant-left` for each member named in
   its `left`. It sends a `Snapshot` to each participant of the other group.
5. **Discarded actions.** Before replacing its replica, each participant of
   the other group checks its own log after the fork point: if it holds an
   action entry, its own or another participant's, its actions were
   discarded when one of them is its own or when it had a proposal not yet
   numbered, and its device tells it so (SC-28); its proposals not yet
   numbered are then dropped, since they were proposed on a state that the
   merge discards. Membership entries after the fork point, such as the
   `participant-disconnected` entries that a participant cut off numbered as
   the leader of its group of one, are discarded without a word: they cost
   the person nothing, and the disconnections they showed (SC-23) stay as
   shown until the `Snapshot`. A participant whose log holds no action
   entry after the fork point, such as one coming back after a disconnection
   or a page reload (SC-24, SC-25), whether or not it waited past
   `SILENCE_TIMEOUT` alone, loses nothing: its kept proposals follow the
   `Snapshot`, as after a resync (those that it shows numbered are dropped),
   and it sends the pending one to the kept leader once it follows it
   (DR-03).
6. **Links.** Forwarded handshakes then open the links between the two groups
   that do not exist yet (SC-08), including those of pairs whose forwarded
   handshake ended relayed before: the `participant-rejoined` entry or the
   merge's `Snapshot` ended it ([`ForwardedOffer`](#messages)).

With D-16, a group below the app's minimum numbered no action during the
split, so in a two-participant session nothing is discarded.

## Ordering, duplicates and loss

| Situation                                                                                                             | What the receiver does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An entry whose `n` is the next one, from the leader it follows, whose `previous` is the entry epoch of its last entry | Applies it and saves the replica.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| An entry whose `n` is the next one, whose `previous` is not the entry epoch of its last entry                         | Its log diverged before that entry, for example its last entry numbered by a former leader that the new leader's log does not hold, and the new leader's entry at that number missed: does not apply it, keeps it aside with the later ones, and sends `ResyncRequest`, which a `Snapshot` answers (Raft's log matching, [Choices](#choices-and-the-options-not-taken)).                                                                                                                                                     |
| An entry whose `n` is already applied, with the same entry epoch                                                      | Drops it: a duplicate, for example after a route change.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| An entry whose `n` is already applied, with another entry epoch                                                       | Its log diverged, for example one that went further than a new leader's ([Catching up](#catching-up)): sends `ResyncRequest`, which a `Snapshot` answers.                                                                                                                                                                                                                                                                                                                                                                    |
| An entry whose `n` is beyond the next one                                                                             | Keeps it aside, with the later ones, and sends `ResyncRequest` to its leader; applies the kept entries once the `Entries` or the `Snapshot` that answer it fill the gap.                                                                                                                                                                                                                                                                                                                                                     |
| A `Heartbeat` of its leader whose last entry comes before its own                                                     | Its log went further than its leader's, for example with entries that only a source given up on held ([Catching up](#catching-up)): sends `ResyncRequest`, which a `Snapshot` answers.                                                                                                                                                                                                                                                                                                                                       |
| An entry sent by a leader of an older epoch                                                                           | Drops it (SC-20).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| An entry sent by a leader of a newer epoch that it does not follow yet                                                | Keeps it aside, with the `EpochStarted` kept aside from that leader ([epoch rules](#epochs-and-leaders)), and applies it once it follows that leader; drops it if the epoch rules decide against that leader.                                                                                                                                                                                                                                                                                                                |
| An `Entry` from another leader of the epoch number of the leader it follows                                           | Drops it: two groups meet ([epoch rules](#epochs-and-leaders)), and the merge decides.                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| A message seen before (same `from` and `id`)                                                                          | Drops it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| A proposal whose counter is not above the proposer's last numbered one                                                | The leader drops it (DR-03).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| A proposal not numbered when the leader changes                                                                       | A follower resends it, with the same counter, to the new leader after `EpochStarted`, then its next kept proposals, one at a time, which keeps their order; the new leader keeps them aside until it has caught up, and a proposer that becomes the leader numbers its own kept proposals in order then ([Catching up](#catching-up), DR-03).                                                                                                                                                                                |
| A link that closes                                                                                                    | Messages in flight on it are lost; the next `Heartbeat` of its leader, on another route, shows any gap, and `ResyncRequest` fills it.                                                                                                                                                                                                                                                                                                                                                                                        |
| A `ProposeAction` or an `ActionRefused` lost on a link that closes, or a `ProposeAction` with no route                | The mesh runner tells the session logic when its route to a member changes or appears: a link of its own opens or closes, or a `LinkState` changes the mesh. If that member is the leader it follows, the proposer resends its pending proposal with the same counter, by the new route. The leader drops it if it numbered it already (its entry reaches the proposer as any entry does), and answers it with the same `ActionRefused` if it refused it last. No retry timer: a link that stays open loses nothing (DR-03). |
| A message that fails validation, or an unknown message type                                                           | Drops it ([Versioning](#versioning)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

## Choices and the options not taken

Four rules above were chosen before slice 5's code, each among options that
the slice plan listed, and a fifth during 5c's code. They change the entries' fields, so slice 5 raises
`PROTOCOL_VERSION` and `OLDEST_COMPATIBLE` to 2: `main` is deployed after
each slice and kept offline, and a slice 4 build that met a slice 5 build
under one version would link with it, then drop each other's messages as
invalid with no word. With version 2 no link opens between them: the slice
5 device refuses and explains it with SC-13's message, and a device kept
offline on the slice 4 build, which has no such check, shows nothing until
it updates at its next start online. A record saved by a slice 4 build,
which holds no entries, epoch history or entry epochs, fails validation
and counts as no saved session: the device does not resume and joins again
as a newcomer, its language and sound choice kept (DR-10).

- **The first message identifier, drawn at random at each page load.** A
  reloaded sender must not repeat the identifiers that receivers still keep,
  or its `JoinRequest` and heartbeats after the reload are dropped as copies
  (SC-25). A random start needs no saved value, no new field and no change
  at the receivers. Not taken: a counter saved in the record, which costs a
  write for each message sent, a heartbeat every second included, and still
  repeats the identifiers sent after the last write if the page closes
  first; receivers that forget a returning sender's identifiers, which must
  first know that the sender came back, before its first messages are
  checked, and would accept again a copy still on its way through a relay;
  a value drawn at each page load and sent in the envelope beside the
  identifier, the copies being checked on the pair, which has the same
  effect for one more field in every message.
- **A returning participant's kept proposals are sent again when the merge
  discards no action entry of its log.** Its record keeps them so that a
  reload loses no action (DR-03); they were proposed on the history that
  the kept branch holds, so the repeat check makes sending them again safe,
  as after a failover. The membership entries that a participant cut off
  numbers alone, as the leader of its group of one, are discarded silently:
  they changed nothing that the person did. Not taken: dropping the
  proposals without telling, which would lose the person's actions without
  a word (G3); dropping them with SC-28's "actions discarded" after a plain
  disconnection or reload, which would tell of actions lost when none were;
  a group of one that numbers no entry at all, which would need a catching
  up of its own for a group of one, whose pause (DR-17) follows from those
  entries. SC-23's screen does not come from them: it follows what the
  device hears (design, `ViewState.disconnected`).
- **A quiet link is left out of the mesh and kept open.** A link that stops
  carrying messages without closing would hide its sender from the
  participant behind it until the transport closes it: WebRTC stops sending
  on a path only 30 s after its last consent check succeeded
  ([RFC 7675](https://www.rfc-editor.org/rfc/rfc7675#section-5.1), section
  5.1), well past K4's 10 s. `LINK_SILENCE` brings the relays in before
  `SILENCE_TIMEOUT`, and a link that recovers is used again. The routes
  that change with it send a pending proposal again, which the repeat check
  makes harmless, and a new leader's request to its source again, within
  the same `ENTRIES_WAIT`. Not taken: closing a link silent for
  `SILENCE_TIMEOUT`, which comes too late, since its sender is silent for
  the participant behind it at the same moment, and which ends for good the
  links that a short outage or a network split leaves open, so that a QR
  handshake becomes the only way back; relays that pass every message to
  everyone, whatever the direct links, which multiplies every message by
  the number of relays and still sends messages to one participant on the
  quiet link; a link counted only when both ends tell it, which would also
  cover a link that carries one way, with no new message, but changes the
  route and relay rules of every device and leaves a new link unused until
  both `LinkState` messages have crossed, for a loss that is rare on one
  network and that the transport ends; the transport's own connection
  state, whose timing is each browser's, differs between engines and is
  not reported by the Transport port.
- **An entry epoch names its leader, and a second leader of an epoch number
  makes two groups meet.** Two leaders of one epoch number happen in a split
  whose two groups both lose the leader, at the return of a participant that
  led a group of one while the others elected a leader, and in an election
  whose views differed for an instant. Entry epochs that hold only the number
  make their entries look alike, so that a log that mixes them is not seen as
  diverged and a merge finds a fork point later than the real one, which hides
  discarded actions (SC-28). With the leader in the entry epoch, the resync
  and merge rules tell the two branches apart, and the merge, rather than a
  participant switching leaders inside one epoch number, settles the case for
  every participant, those that the other leader did not name included. The
  cost falls on the election race, two candidates of one election that both
  start their epoch because one was skipped at the `ELECTION_WAIT` boundary:
  it now goes through a merge. The kept leader starts a higher epoch, numbers
  `participant-rejoined` for each participant of the other group, which is
  announced as back although it never left and moves to the end of the
  seniority order, and sends each of them a `Snapshot`. No action entry is
  discarded: the candidate with the higher seniority names the other, which
  never acknowledges, so it waits the whole `ELECTION_WAIT` before numbering;
  the other numbers early only when every participant but the first candidate
  follows it, and its group, then the larger, is the one that D-15 keeps. D-15
  knows nothing of seniority, so the merge may keep the candidate with the
  lower seniority, and the first in rank ends last in the order: SC-19's
  leader, the remaining participant with the highest seniority (glossary,
  Failover), holds only without a race. A leader that has not caught up
  handles a `GroupSummary` at once, rather than keeping it aside as it does a
  `JoinRequest`, and its catching up starts again in the merge's higher epoch
  ([Catching up](#catching-up)), so that the race takes at most
  `SILENCE_TIMEOUT` + `ELECTION_WAIT` (the boundary), then `ELECTION_WAIT` for
  the kept leader's acknowledgements and one `ENTRIES_WAIT`: 6 + 2 + 1 = 9 s,
  within K4. This is accepted: the race needs two silence timers about
  `ELECTION_WAIT` apart, and its cost is an announcement, an order and which
  candidate leads, never the app state. Not taken: the participants following
  the leader with the higher seniority and the other leader following it too,
  the former rule, which leaves the participants that the other leader did not
  name following a leader that no longer leads; a merge that keeps in place
  the members that the kept branch holds as connected, which would spare the
  race its announcements but changes how a quick reload comes back, whose
  participant would get no `participant-rejoined` to open its forwarded
  handshakes; epoch numbers that carry bits of the leader's identifier, which
  keep the message fields as they are but only make two leaders of one number
  unlikely, and cap the number of elections.
- **Each entry carries the entry epoch of the entry before it
  (`previous`), and a follower applies the next entry only when its own
  entry before it has that entry epoch.** Chosen during 5c's code, before
  any build of slice 5 is deployed, so `PROTOCOL_VERSION` stays 2. Without
  it, a follower whose last entry `n` came from a former leader, and that
  missed the new leader's entry `n`, applies the new leader's entry `n` + 1
  on its diverged log: only `n` = last + 1 is checked, and no `Heartbeat`
  shows the gap, since its last sequence number is the leader's. This is
  Raft's log matching rule
  ([Raft, section 5.3](https://raft.github.io/raft.pdf)): an entry that
  matches the one before it extends a log that matches up to it, by
  induction from the empty log. The cost: one entry epoch per entry, about
  50 bytes, within `MAX_MESSAGE_SIZE` for a page. Not taken: a check on the
  `Heartbeat` only, which comes after the next entry is applied; a hash of
  the whole log carried by each entry, which needs a hash function and
  tells no more here; a resync of every follower at each new epoch, which
  sends a `Snapshot` to every member at each failover; the previous entry's
  epoch number alone, which two leaders of one epoch number share.

## Versioning

- Two devices are compatible when each one's `PROTOCOL_VERSION` is at least
  the other's `OLDEST_COMPATIBLE`. The Protocol component offers
  `isCompatible(own, other)` and `whoMustUpdate(own, other)`, each with both
  values.
- The check happens on the connection data, before any link: their first two
  bytes are their maker's two values (SC-13), read before the rest is decoded
  ([Connection data](#connection-data)).
  - A newcomer that reads an incompatible offer shows the refusal and, as its
    answer, a refusal code: its two values and the kind "refusal", nothing
    more.
  - The participant that reads a refusal code, or an incompatible answer,
    shows the refusal too.
  - Both devices say which one must update: the one whose version is below the
    other's `OLDEST_COMPATIBLE` (SC-13). The update happens at the next start
    of Qrew (DR-09).
  - A forwarded handshake checks the same way; an incompatible pair stays
    unlinked, and a relay carries their messages if both are compatible with
    it.
- A page reload can bring a newer build; the device comes back through a QR
  handshake, which checks it again (SC-25). A saved session that fails
  validation, such as one saved by a build of an older version, counts as
  no saved session: the device does not resume, and keeps its language and
  sound choice (DR-10).
- A later version may add a message type or an optional body field and keep
  `OLDEST_COMPATIBLE`, if older devices can ignore it: receivers drop unknown
  types and ignore unknown fields. Any other change raises
  `OLDEST_COMPATIBLE`.
- A later version may change the connection data only after their third
  byte, and keeps the frame that `readVersions` checks: the two version bytes,
  the third byte's kind bits and zero high bits, and the sizes (exactly three
  bytes for a refusal, at least 71 bytes otherwise).

## Privacy

| Data                                                                                                          | Leaves the device to                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Connection data: local addresses or `.local` names, ports, ICE credentials, certificate fingerprint           | Anyone who can see the screen showing the code. The fragment of the offer URL is never sent to the server, and Qrew removes it from the address once read; the camera app may still keep the URL in its own history. The credentials serve one handshake only. |
| Participant identifier, display name, status, link list, whether its device publishes a local address (DR-02) | Every participant of the session.                                                                                                                                                                                                                              |
| App actions and app state                                                                                     | Every participant of the session.                                                                                                                                                                                                                              |
| Language, sound and vibration choice                                                                          | Nobody: they stay in the device's saved record.                                                                                                                                                                                                                |

- Data channels are encrypted by DTLS, between participants only. No message
  goes to any server: no ICE server is configured (D-14, K2).
- Participants trust each other: being in the same room and reading a code is
  the only trust needed ([OUT-02](../00-framing/scope.md)). A participant could
  claim another's identifier when coming back; this is accepted, as no goal
  asks for protection between participants.
- The saved record stays on the device. `Leave` removes the session from it
  and keeps the language and the sound and vibration choice; when the last
  participant leaves, the session ends (SC-29, SC-30).
