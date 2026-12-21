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
| `PROTOCOL_VERSION`   | 1      | First version; see [Versioning](#versioning).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `OLDEST_COMPATIBLE`  | 1      | The oldest protocol version this build can talk to.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `HEARTBEAT_INTERVAL` | 1 s    | Often enough to detect silence well within K4's 10 s, cheap on a local network.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `SILENCE_TIMEOUT`    | 4 s    | A participant from whom nothing arrived, by any route, for 4 heartbeat intervals is silent.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `ELECTION_WAIT`      | 2 s    | How long a participant waits for the first in rank to start its epoch, and how long a new leader waits for the acknowledgements. A new leader takes over 4 to 6 s after the old leader's last message, 8 s if one candidate is skipped (K4, SC-19, SC-27).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `LINK_OPEN_TIMEOUT`  | 15 s   | Counted by the session logic on each device from the start of its connectivity checks with the other end (Transport port): past it, the link did not open (SC-09, SC-10, SC-15). A device showing its answer gets no check until the other camera reads it, so it also counts from showing its answer: past it with no check received, the link has not started, and the device keeps the answer on screen beside the offer to swap roles, or after a role swap the explanation of SC-15 (DR-04). A forwarded answerer, which shows nothing, counts from sending `ForwardedAnswer`. In the spike, the links that opened did so 147 to 635 ms after the answer was read ([spike](../00-framing/spike.md), H-02): 15 s leaves a wide margin for slower devices and networks, while a person still waits for an answer within a short time. |
| `JOIN_RETRY`         | 5 s    | A newcomer that has no answer after this time (`Welcome` or `JoinRefused`, or `GroupSummary` for a returning participant) sends its `JoinRequest` again.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `LEAVE_GRACE`        | 1 s    | A leaving device closes its links this long after sending `Leave`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `MAX_MESSAGE_SIZE`   | 64 KiB | One data channel message, encoded; well below the 256 KiB that the rebuilt description declares (`a=max-message-size:262144`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `MAX_ACTION_SIZE`    | 4 KiB  | An app action's payload, encoded.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `MAX_APP_STATE_SIZE` | 32 KiB | An app state, encoded, so that a snapshot fits one message.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `MAX_DISPLAY_NAME`   | 32     | Unicode code points of a display name, after trimming.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `MAX_PARTICIPANTS`   | 8      | IN-02; an app may set a lower maximum.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

The Step 6 tests tune the timing values against real phones (DR-07).

## Identifiers and values

| Value                  | Content                                                                                                                                                                                             | Encoding in messages     |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| Participant identifier | 128 random bits drawn by the participant when it first joins a session (DR-16), kept in its saved record. Identifiers are compared as unsigned 16-byte numbers, most significant byte first (D-15). | base64url, 22 characters |
| Session identifier     | 128 random bits drawn by the creator (SC-01). A device whose saved record names another session joins as a newcomer, and its record is replaced.                                                    | base64url, 22 characters |
| Epoch                  | An integer, 1 for the creator's epoch (SC-01), increased by each new leader (IN-07). Epochs are compared by number.                                                                                 | integer, 1 to 2^31 − 1   |
| Sequence number        | The position of an entry in the leader's log, from 1, without gaps within a branch.                                                                                                                 | integer, 1 to 2^31 − 1   |
| Proposal counter       | A counter that each participant increases for each action it proposes, kept in its saved record (DR-03).                                                                                            | integer, 1 to 2^31 − 1   |
| Message identifier     | A counter that each device increases for each message it sends, to drop copies that arrive twice through relays.                                                                                    | integer, 1 to 2^31 − 1   |
| Seniority              | The order of the participants in the membership list of the replica: a participant joining or coming back is appended at its end (glossary, SC-21). Earlier in the list means higher seniority.     | given by the list order  |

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
to `joinFromOffer(fragment)`. The answer is the base64url text alone: only Qrew's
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

| Field  | Type                           | Content                                                                                                      |
| ------ | ------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `v`    | integer                        | `PROTOCOL_VERSION` of the sender.                                                                            |
| `t`    | string                         | The message type, one of the names below.                                                                    |
| `id`   | integer                        | The sender's message identifier. A receiver drops a message whose `from` and `id` it saw among its last 256. |
| `from` | participant identifier         | The original sender. A relay does not change it.                                                             |
| `to`   | participant identifier or none | The final receiver of a message sent to one participant; absent for a message to everyone it reaches.        |
| `e`    | integer                        | The sender's current epoch, as it knows it. Used only as the [epoch rules](#epochs-and-leaders) say.         |
| `body` | object                         | The fields of the message type.                                                                              |

### Messages

| Type              | Sender → receivers                                                                                                      | When                                                                                                                                                                                                                                                                                                                                                                                                                               | Body fields and limits                                                                                                                                                                                                                                                       | What the receiver does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Scenarios                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `JoinRequest`     | newcomer → its QR handshake participant → leader                                                                        | First message on the new link; again after `JOIN_RETRY` without an answer.                                                                                                                                                                                                                                                                                                                                                         | `participant`: identifier; `displayName`: string ≤ 32 or none; `realAddress`: boolean (DR-02); `rejoin`: none, or `{session, lastSequence, lastEntryEpoch}`; `group`: none, or the [group summary](#group-summary) of the group it comes from, present whenever `rejoin` is. | The QR handshake participant learns from it which participant is at the other end of the link, and sends its `LinkState`; unless it is the leader, it forwards the request to the leader it follows, with `to` set to the leader and the other envelope fields unchanged. A repeat of an admitted request gets the same answer. A returning participant always carries `group`, a participant returning alone being a group of one, and starts the [merge](#linking-groups-again) (SC-24, SC-25, SC-28). Otherwise the leader checks the place left (SC-12; a disconnected participant keeps its place, SC-26), numbers `participant-joined` and sends `Welcome`, or sends `JoinRefused`. | SC-03 to SC-05, SC-07, SC-12, SC-24 to SC-26, SC-28 |
| `JoinRefused`     | leader → newcomer, through its QR handshake participant                                                                 | The session is full, or the leader is busy with another merge.                                                                                                                                                                                                                                                                                                                                                                     | `reason`: `full` or `busy`.                                                                                                                                                                                                                                                  | `full`: the newcomer shows that the session is full and closes the link (SC-12, SC-26). `busy`: it sends its `JoinRequest` again after `JOIN_RETRY`, without showing anything.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | SC-12, SC-26, SC-28                                 |
| `Welcome`         | leader → newcomer, through its QR handshake participant                                                                 | After numbering its `participant-joined` entry.                                                                                                                                                                                                                                                                                                                                                                                    | A [snapshot](#snapshot).                                                                                                                                                                                                                                                     | The newcomer replaces its replica with the snapshot, saves it, and starts the forwarded handshakes in which it offers (DR-02) with the participants it has no link with (SC-08).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | SC-03 to SC-05, SC-07, SC-08                        |
| `ForwardedOffer`  | offerer → other participant, through the relays of its route ([Relays](#relays)), at first the QR handshake participant | A member offers to each member it has no link and no forwarded handshake with, once a route reaches it and DR-02 makes it the offerer: a newcomer after `Welcome`; a returning participant, and each participant of a discarded branch, after its `Snapshot` (SC-24, SC-25, SC-28); the other members once they have the entry that makes it a member (`participant-joined`, or `participant-rejoined`), which the leader numbers. | `data`: connection data, kind offer, base64url ≤ 256 characters.                                                                                                                                                                                                             | Checks the versions; if compatible, accepts the offer and replies with `ForwardedAnswer`; if not, replies with refusal data and both treat the pair as not linkable.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | SC-08, SC-13, SC-24, SC-25, SC-28                   |
| `ForwardedAnswer` | other participant → offerer, on the link the offer came by, then along the relays' routes                               | In reply to `ForwardedOffer`.                                                                                                                                                                                                                                                                                                                                                                                                      | `data`: connection data, kind answer or refusal, base64url ≤ 256 characters.                                                                                                                                                                                                 | Accepts the answer; the link opens, or after `LINK_OPEN_TIMEOUT` both send `LinkState` without it, and a [relay](#relays) carries their messages (SC-09).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | SC-08, SC-09, SC-24                                 |
| `LinkState`       | every participant → every participant it reaches                                                                        | When one of its links opens, once it knows the participant at the other end, or closes, or one of its forwarded handshakes' links did not open within `LINK_OPEN_TIMEOUT` (SC-09).                                                                                                                                                                                                                                                 | `links`: list of ≤ 7 participant identifiers it has a direct link with.                                                                                                                                                                                                      | Updates its view of the mesh and its routes ([Relays](#relays)); a new route may start a forwarded handshake (SC-08). A newcomer that does not know yet who is at the other end of its QR handshake's link learns it from the first `LinkState` there that names it, and sends its own.                                                                                                                                                                                                                                                                                                                                                                                                   | SC-08, SC-09, SC-22                                 |
| `Heartbeat`       | every participant → every other participant, directly or through relays                                                 | Every `HEARTBEAT_INTERVAL`.                                                                                                                                                                                                                                                                                                                                                                                                        | `leader`: identifier of the leader it follows; `lastSequence`: integer; `lastEntryEpoch`: integer.                                                                                                                                                                           | Marks the sender heard. Compares the sender's leader and epoch with its own ([epoch rules](#epochs-and-leaders)): a different live leader means that two groups meet; for a sender that follows the same leader in the same epoch, a last entry that differs from its own at the same number leads to `ResyncRequest`.                                                                                                                                                                                                                                                                                                                                                                    | SC-19 to SC-22, SC-27, SC-28                        |
| `Away`            | participant → everyone it reaches                                                                                       | Its page becomes hidden (DR-07).                                                                                                                                                                                                                                                                                                                                                                                                   | none                                                                                                                                                                                                                                                                         | Marks the sender away in its own view. If the sender is the leader, starts an [election](#epochs-and-leaders) at once.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | SC-19, SC-22                                        |
| `Back`            | participant → everyone it reaches                                                                                       | Its page becomes visible again.                                                                                                                                                                                                                                                                                                                                                                                                    | none                                                                                                                                                                                                                                                                         | Marks the sender present in its own view. Away and back change no replica (DR-07).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | SC-20                                               |
| `EpochStarted`    | new leader → everyone it reaches                                                                                        | It wins an election, or its branch is kept after a merge.                                                                                                                                                                                                                                                                                                                                                                          | `members`: identifiers of the participants it ranked or merged, ≤ 8; `lastSequence`: integer; `lastEntryEpoch`: integer.                                                                                                                                                     | Applies the [epoch rules](#epochs-and-leaders): a follower named in `members` follows the new leader and replies `EpochAck`, then resends its proposal not yet numbered (DR-03).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | SC-19 to SC-21, SC-24, SC-25, SC-27, SC-28          |
| `EpochAck`        | follower → new leader                                                                                                   | In reply to `EpochStarted`.                                                                                                                                                                                                                                                                                                                                                                                                        | `lastSequence`: integer; `lastEntryEpoch`: integer.                                                                                                                                                                                                                          | See [Catching up](#catching-up).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | SC-19 to SC-21, SC-24, SC-25, SC-27, SC-28          |
| `EntriesRequest`  | leader or participant → the participant that holds the entries                                                          | Catching up, or a gap in a log.                                                                                                                                                                                                                                                                                                                                                                                                    | `from`: sequence number; `to`: sequence number, at most 15 after `from`.                                                                                                                                                                                                     | Replies with `Entries`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | SC-19, SC-24                                        |
| `Entries`         | reply to `EntriesRequest`                                                                                               | In reply.                                                                                                                                                                                                                                                                                                                                                                                                                          | `entries`: up to 16 [entries](#entries), in order; the whole message ≤ `MAX_MESSAGE_SIZE`.                                                                                                                                                                                   | Applies them as if they came in `Entry` messages; asks for the next page if needed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | SC-19, SC-24                                        |
| `ProposeAction`   | participant → leader                                                                                                    | Its app calls `propose(action)`, and it has no other proposal waiting.                                                                                                                                                                                                                                                                                                                                                             | `counter`: proposal counter; `action`: app JSON, ≤ `MAX_ACTION_SIZE`.                                                                                                                                                                                                        | The leader drops a counter not above the proposer's last numbered one (DR-03). It refuses with `paused` while the app is paused (D-16); otherwise it asks the app's `validate`, then numbers an `action` entry or refuses with `rules`.                                                                                                                                                                                                                                                                                                                                                                                                                                                   | SC-17, SC-18                                        |
| `ActionRefused`   | leader → proposer                                                                                                       | A proposal is refused.                                                                                                                                                                                                                                                                                                                                                                                                             | `counter`: proposal counter; `reason`: `rules` or `paused`.                                                                                                                                                                                                                  | The proposer forgets the proposal; its app is told (SC-18).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | SC-18                                               |
| `Entry`           | leader → everyone it reaches                                                                                            | The leader numbers an entry; a `participant-joined` entry goes to every participant but its newcomer, whose `Welcome` holds it.                                                                                                                                                                                                                                                                                                    | An [entry](#entries).                                                                                                                                                                                                                                                        | See [Ordering, duplicates and loss](#ordering-duplicates-and-loss).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | SC-04, SC-05, SC-08, SC-17, SC-22, SC-29, SC-35     |
| `ResyncRequest`   | participant → leader                                                                                                    | A gap in its log, or a last entry that differs from its leader's within one branch.                                                                                                                                                                                                                                                                                                                                                | `lastSequence`: integer; `lastEntryEpoch`: integer.                                                                                                                                                                                                                          | The leader replies with `Entries` from the next number when the participant's last entry matches its own log, otherwise with a `Snapshot`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | SC-09, SC-17                                        |
| `Snapshot`        | leader → one participant                                                                                                | In reply to `ResyncRequest`, or to each participant of a discarded branch after a merge.                                                                                                                                                                                                                                                                                                                                           | A [snapshot](#snapshot).                                                                                                                                                                                                                                                     | Replaces its replica with it and saves it; after a merge, first works out whether its own actions were discarded ([merge](#linking-groups-again), SC-28); then starts the forwarded handshakes in which it offers (SC-08).                                                                                                                                                                                                                                                                                                                                                                                                                                                                | SC-20, SC-24, SC-25, SC-28                          |
| `GroupSummary`    | each leader → its group and the other group                                                                             | Two groups are linked again.                                                                                                                                                                                                                                                                                                                                                                                                       | A [group summary](#group-summary).                                                                                                                                                                                                                                           | Every device applies `chooseKeptBranch` to both summaries ([merge](#linking-groups-again)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | SC-20, SC-24, SC-25, SC-28                          |
| `Leave`           | participant → everyone it reaches                                                                                       | The person chooses to leave.                                                                                                                                                                                                                                                                                                                                                                                                       | none                                                                                                                                                                                                                                                                         | The leader numbers `participant-left`. If the sender is the leader, the others start an election at once, and the new leader numbers `participant-left` for it as its first entry. The sender closes its links after `LEAVE_GRACE` (SC-29).                                                                                                                                                                                                                                                                                                                                                                                                                                               | SC-19, SC-29                                        |

### Entries

An entry is a numbered element of the leader's log, sent in `Entry` and
`Entries`.

| Field         | Type                   | Content                                                                                                   |
| ------------- | ---------------------- | --------------------------------------------------------------------------------------------------------- |
| `n`           | integer                | Its sequence number.                                                                                      |
| `epoch`       | integer                | The epoch in which it was numbered; it may be older than the envelope's `e` when a new leader resends it. |
| `kind`        | string                 | One of the kinds below.                                                                                   |
| `subject`     | participant identifier | The participant it is about: the proposer of an action, the member who joined, left or was disconnected.  |
| `counter`     | integer or none        | For an action: the proposer's proposal counter (DR-03).                                                   |
| `action`      | app JSON or none       | For an action: its payload.                                                                               |
| `displayName` | string or none         | For `participant-joined`: the display name, chosen or default (SC-05).                                    |
| `realAddress` | boolean or none        | For `participant-joined` and `participant-rejoined` (DR-02).                                              |

| Kind                       | Numbered when                                                                                                                                       | Applying it                                                                                                                           |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `action`                   | The app's rules accept a proposal, and the app is not paused (SC-17, D-16).                                                                         | The app's `apply`; the proposer's last numbered counter is updated in the replica (DR-03).                                            |
| `participant-joined`       | A newcomer is admitted (SC-07).                                                                                                                     | Appends the member to the membership list; the app's `participantsChanged`; starts the app when the minimum is first reached (SC-03). |
| `participant-rejoined`     | A known participant comes back (SC-24, SC-25), or joins the kept branch after a merge (SC-28).                                                      | Moves the member to the end of the list, so that its seniority is the lowest (SC-21); status connected.                               |
| `participant-disconnected` | Nothing arrived from the member, by any route, for `SILENCE_TIMEOUT`; for a member marked away, only once all its links have closed (SC-22, DR-07). | Status disconnected; the member keeps its place (SC-26).                                                                              |
| `participant-left`         | The leader receives `Leave`, a new leader replaces a leader that left, or a member left in a discarded branch (SC-29).                              | Removes the member from the list.                                                                                                     |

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
| `lastEntryEpoch` | integer                                  | The epoch of that entry.                                                                                                               |
| `history`        | list of ≤ 16 `{epoch, from}`             | The epoch history of the log: the first sequence number numbered in each epoch, oldest first.                                          |
| `started`        | boolean                                  | Whether the app has started (SC-02, SC-03).                                                                                            |
| `appState`       | app JSON ≤ `MAX_APP_STATE_SIZE`, or none | The app state, if the app has started.                                                                                                 |

### Group summary

| Field          | Type                         | Content                                                                                                                                                                                                      |
| -------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `size`         | integer, 1 to 8              | The participants that follow the group's leader in its epoch and that it reaches, itself included, counted before the two groups are linked again; a participant that follows another leader is not counted. |
| `epoch`        | integer                      | The group's epoch.                                                                                                                                                                                           |
| `leader`       | participant identifier       | The group's leader.                                                                                                                                                                                          |
| `lastSequence` | integer                      | The group's last sequence number.                                                                                                                                                                            |
| `history`      | list of ≤ 16 `{epoch, from}` | The epoch history of the group's log, as in a snapshot.                                                                                                                                                      |
| `left`         | list of ≤ 8 identifiers      | Members that left in this group since its epoch history diverged.                                                                                                                                            |

## Epochs and leaders

**Election.** A participant starts an election when the leader it follows has
been silent for `SILENCE_TIMEOUT`, has sent `Away`, or has sent `Leave`. It
ranks by seniority the members of its replica that it heard from within
`SILENCE_TIMEOUT` and that are not away, itself included. If it ranks first,
it starts an epoch one higher than any epoch it knows and sends
`EpochStarted`, with `members` set to the participants it ranked. Otherwise it
waits `ELECTION_WAIT` for the `EpochStarted` of the first in rank; if none
comes, it removes that participant and ranks again (SC-19, SC-21). A
participant cut off from every other is a group of one and becomes its leader
(SC-27).

**Following a new epoch.** A participant follows an `EpochStarted` with a
higher epoch than its own only if `members` names it and the leader it follows
is silent, away or gone, or is the sender, or the merge kept the sender's branch ([Linking groups again](#linking-groups-again)). Two `EpochStarted` with the same
epoch number come from views that differed for an instant: a participant
follows the leader with the higher seniority, and the other leader follows it
too.

**Two groups meet.** In every other case, a message showing a different
leader that is alive (an `EpochStarted` that does not name the receiver, or a
`Heartbeat` from a participant that follows another live leader) means that
two groups are linked again, for example over links that stayed open through
a split (spike H-06). The receiver tells its leader, and the two leaders
exchange `GroupSummary` ([merge](#linking-groups-again)). Nobody follows the
other group's epoch before the merge decides.

**Epoch filter.** Messages that only a leader sends (`Entry`, `Entries` sent
by a leader, `EpochStarted`, `Welcome`, `Snapshot`, `ActionRefused`) are
dropped when their envelope's `e` is lower than the receiver's epoch (SC-20).
Messages from followers are never dropped for their `e`: a proposal sent just
before a failover still reaches the new leader (DR-03).

**Former leader.** A leader that comes back after others elected a new one
leads a group of its own, which counts only itself and the participants that still follow it: its `Heartbeat` shows a
live leader that is not the other group's, so the two groups meet as above,
and the [merge](#linking-groups-again) decides (D-15). When the group that
elected the new leader is larger, as in SC-20, its branch is kept: the former
leader receives `EpochStarted` and a `Snapshot`, and the entries it numbered
after the fork point are discarded. This rule takes precedence over resync:
`ResyncRequest` repairs a log only within one branch, never across a fork.

## Catching up

A new leader numbers nothing before it has the longest log of its group:

1. It waits for an `EpochAck` from every participant of its own group named
   in `members`, for at most `ELECTION_WAIT`.
2. Logs in one group grow from the same leaders in order, so they agree up to
   the shorter one. The leader picks the acknowledgement with the highest
   `(lastEntryEpoch, lastSequence)`.
3. If that log is longer than its own, it fetches the missing entries with
   `EntriesRequest`, page by page, and sends them as `Entry` to everyone. They
   were validated by the old leader and may already be applied somewhere.
4. It then numbers new entries in its epoch.

After a merge, the kept leader catches up from its own group only: the
participants of the discarded branch, a former leader among them
([Former leader](#epochs-and-leaders)), receive a `Snapshot`
([Linking groups again](#linking-groups-again)), and their `EpochAck` only
confirms that they follow.

## Relays

- A participant's routes come from the `LinkState` messages it received: it
  sends to a participant through its direct link if it has one, otherwise
  through the shortest path of links, at most two relays for eight
  participants; between paths of equal length, through the relay with the
  highest seniority (IN-04, SC-09); a participant that is not in the
  membership list yet, such as a newcomer before its `participant-joined`
  entry, ranks after the members, the smaller identifier first. Every participant computes
  the same route from the same membership list and link states.
- A relay forwards a message whose `to` names another participant, unchanged.
  A message to everyone is forwarded once to each link whose participant has
  no direct link with the sender; the message identifier drops the copies.
- A member reached through a relay is connected: `participant-disconnected`
  counts relayed messages.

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
   point: the last sequence number numbered in the same epoch in both logs.
4. **Kept leader.** The leader of the kept branch starts an epoch higher than
   both and sends `EpochStarted` to both groups. It numbers
   `participant-rejoined` for each participant of the other group, in that
   group's seniority order, and `participant-left` for each member named in
   its `left`. It sends a `Snapshot` to each participant of the other group.
5. **Discarded actions.** Before replacing its replica, each participant of
   the other group checks its own log after the fork point: if it holds an
   action that it proposed, or if it had a proposal not yet numbered, its
   actions were discarded, and its device tells it so (SC-28). Proposals not
   yet numbered are dropped.
6. **Links.** Forwarded handshakes then open the links between the two groups
   that do not exist yet (SC-08).

With D-16, a group below the app's minimum numbered no action during the
split, so in a two-participant session nothing is discarded.

## Ordering, duplicates and loss

| Situation                                                              | What the receiver does                                                                                                          |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| An entry whose `n` is the next one, from the leader it follows         | Applies it and saves the replica.                                                                                               |
| An entry whose `n` is already applied, with the same entry epoch       | Drops it: a duplicate, for example after a route change.                                                                        |
| An entry whose `n` is already applied, with another entry epoch        | Its log diverged: sends `ResyncRequest`.                                                                                        |
| An entry whose `n` is beyond the next one                              | Keeps it aside and fetches the gap with `EntriesRequest`; applies the kept entries once the gap is filled.                      |
| An entry sent by a leader of an older epoch                            | Drops it (SC-20).                                                                                                               |
| An entry sent by a leader of a newer epoch that it does not follow yet | Keeps it aside until the [epoch rules](#epochs-and-leaders) decide; drops it if they decide against that leader.                |
| A message seen before (same `from` and `id`)                           | Drops it.                                                                                                                       |
| A proposal whose counter is not above the proposer's last numbered one | The leader drops it (DR-03).                                                                                                    |
| A proposal not numbered when the leader changes                        | The proposer resends it to the new leader after `EpochStarted` (DR-03). One proposal at a time per participant keeps the order. |
| A link that closes                                                     | Messages in flight on it are lost; the next `Heartbeat` on another route shows any gap, and `ResyncRequest` fills it.           |
| A message that fails validation, or an unknown message type            | Drops it ([Versioning](#versioning)).                                                                                           |

## Versioning

- Two devices are compatible when each one's `PROTOCOL_VERSION` is at least
  the other's `OLDEST_COMPATIBLE`. The Protocol component offers
  `isCompatible(own, other)` and `whoMustUpdate(own, other)`, each with both
  values.
- The check happens on the connection data, before any link: their first two
  bytes are their maker's two values (SC-13).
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
  handshake, which checks it again (SC-25).
- A later version may add a message type or an optional body field and keep
  `OLDEST_COMPATIBLE`, if older devices can ignore it: receivers drop unknown
  types and ignore unknown fields. Any other change raises
  `OLDEST_COMPATIBLE`.
- A later version may change the connection data only after their first two
  bytes.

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
