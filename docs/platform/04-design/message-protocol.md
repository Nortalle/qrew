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

Each normative rule has a stable identifier, `P-<TOPIC>-<nn>` (for example
`P-ELECT-02`), that code comments, tests and diagrams can cite. A rule
stands alone: a sentence that depends on another stays in that rule's
paragraph. The rules are grouped by topic in the sections below; their
numbers are identifiers, not reading order. The identifiers are fixed as
this version gives them, and from it on, one is never renumbered or reused:

- a new rule takes the next number of its topic;
- a removed rule keeps its identifier, followed by "Removed." and the
  identifier of the rule that replaces it, if any, so that a citation never
  points at nothing;
- a rule whose meaning changes takes a new identifier, and the old one is
  marked removed;
- a rule split in two keeps its identifier on one part, and the other part
  takes a new one; rules merged into one keep the identifier of the first,
  and the others are marked removed.

`scripts/check-traceability.mjs` fails if an identifier is defined twice,
if a topic code is a prefix or a one-letter variant of another, or if a
file of the repository cites an identifier that no rule has (reviewer
reports aside, which keep the identifiers of their time). The tables (constants, values, fields and
messages) are normative too, cited by their row, for example the
`JoinRequest` row; the [Ordering table](#ordering-duplicates-and-loss)
indexes the receiver's rules by situation. [Choices and the options not
taken](#choices-and-the-options-not-taken) gives the reasons.

## Principles

- **P-PRIN-01.** Every link starts from connection data that carry both
  ends' protocol versions, so versions are checked before any data channel
  opens, for QR and forwarded handshakes alike (SC-13).
- **P-PRIN-02.** Messages carry codes and values, never user-facing text:
  each participant shows the texts of its own language (SC-34).
- **P-PRIN-03.** The leader's log is the only source of order: app actions
  and membership changes are numbered entries of one log, applied in order
  by every replica (SC-17, ADR-0010).
- **P-PRIN-04.** An app pauses in a group whose connected participants are
  fewer than its minimum (D-16): the leader numbers no action until the
  group has enough again.
- **P-PRIN-05.** Names follow the [glossary](../00-framing/glossary.md) and
  the domain events of the [domain-driven design
  section](README.md#domain-driven-design).

## Constants

| Name                 | Value  | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PROTOCOL_VERSION`   | 2      | 1 until slice 4; 2 from slice 5, whose entry epochs name their leader ([Choices](#choices-and-the-options-not-taken)); see [Versioning](#versioning).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `OLDEST_COMPATIBLE`  | 2      | The oldest protocol version this build can talk to: a slice 5 build refuses the connection data of a slice 4 build, at version 1, and explains it with SC-13's message; the slice 4 build has no such check and goes on scanning or showing its answer, until it updates at its next start online; no link opens either way.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `HEARTBEAT_INTERVAL` | 1 s    | Often enough to detect silence well within K4's 10 s, cheap on a local network. Also how long a follower waits for an `EpochStarted` naming it after the one `ResyncRequest` that it sends to a leader that seems to have resumed (P-RESUME-04): the kept leader's answer comes at once, and its next `Heartbeat` follows within that time. Also the wait beyond `JOIN_RETRY` before a device decided against its own branch abandons a merge that its kept leader has not decided (P-VANISH-11), and the margin over `SILENCE_TIMEOUT` for which a leader that only a `GroupSeen` names still counts among the live leaders heard, a follower repeating it every `SILENCE_TIMEOUT` (P-PAIR-10).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `SILENCE_TIMEOUT`    | 4 s    | A participant from whom nothing arrived, by any route, for 4 heartbeat intervals is silent.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `LINK_SILENCE`       | 2 s    | A direct link to a member not away on which nothing arrived for 2 heartbeat intervals is quiet ([Relays](#relays)), counted by a timer for each link from its last arrival. Worst case: the two ends last heard each other up to `HEARTBEAT_INTERVAL` apart, so the other end's `LinkState`, relayed, reaches a participant about 1 s, less the relay's delay, before `SILENCE_TIMEOUT` would make that end silent; it marks that end heard, and its next heartbeat follows through the relay. A check at each heartbeat instead of a timer would leave no margin. DR-07's tests tune it on real phones.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `ELECTION_WAIT`      | 2 s    | How long a participant waits for the first in rank to start its epoch, and how long a new leader waits for the acknowledgements. A new leader starts its epoch `SILENCE_TIMEOUT` (4 s) after the old leader's last message, at once after `Away` or `Leave`, and 2 s later for each candidate skipped. K4's budget at worst, with one candidate skipped, a named member that does not acknowledge and one page of entries unanswered: 4 + 2 + 2 + 1 = 9 s, route changes included, since `ENTRIES_WAIT` counts from the first request for each page, under K4's 10 s (K4, SC-19, SC-27). The election race at the `ELECTION_WAIT` boundary adds a merge instead of the skip's wait: 4 + 2 for the boundary, then 2 for the merge's acknowledgements and 1 for a page, 9 s too ([Choices](#choices-and-the-options-not-taken)). A lost `GroupSeen` goes again only `SILENCE_TIMEOUT` later, which can pass 10 s when neither leader hears the other itself; this is accepted, as the leaders' own `Heartbeat` and `EpochStarted` messages, relayed, usually start the merge first, and DR-07's tests tune it.                                                                                                               |
| `ENTRIES_WAIT`       | 1 s    | How long a new leader waits for each page of entries that it fetches while it catches up, counted from its first request for that page to its source: the route is open, so the answer comes at once. A request sent again on a route change does not count it again ([Catching up](#catching-up)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `LINK_OPEN_TIMEOUT`  | 15 s   | Counted by the session logic on each device from the start of its connectivity checks with the other end (Transport port): past it, the link did not open (SC-09, SC-10, SC-15). A device showing its answer gets no check until the other camera reads it, so it also counts from showing its answer: past it with no check received, the link has not started, and the device keeps the answer on screen beside the offer to swap roles, or after a role swap the explanation of SC-15 (DR-04). A forwarded answerer, which shows nothing, counts from sending `ForwardedAnswer`. In the spike, the links that opened did so 147 to 635 ms after the answer was read ([spike](../00-framing/spike.md), H-02): 15 s leaves a wide margin for slower devices and networks, while a person still waits for an answer within a short time.                                                                                                                                                                                                                                                                                                                                                                                   |
| `JOIN_RETRY`         | 5 s    | A newcomer that has no answer after this time (`Welcome` or `JoinRefused`, or `GroupSummary` for a returning participant) sends its `JoinRequest` again. A participant of a merge's discarded branch still without its merge `Snapshot` this long after the decision sends `ResyncRequest` ([Linking groups again](#step-4-kept-leader), step 4); such a device whose kept leader has shown no decision by then, its latest `Heartbeat` still in an epoch not above both summaries' and no merge `EpochStarted` of it followed, sends none, and abandons the merge `HEARTBEAT_INTERVAL` later if it still has shown none, or sends it then, and again after each `JOIN_RETRY`, if it has (P-VANISH-11); at each `JOIN_RETRY` after that first `ResyncRequest`, it abandons the merge instead if its kept leader's latest `Heartbeat` names it in `merging` (P-VANISH-12). A follower of the kept group asks for the merge's `EpochStarted` again for this long at most, counted from the `Heartbeat` that ended its part of the merge (P-KEPTFOLLOWER-03). A kept leader that started a QR handshake as a returner while it catches up sends its `JoinRequest` after this wait once its merge has ended (P-KEPTLEADER-08). |
| `LEAVE_GRACE`        | 1 s    | A leaving device closes its links this long after sending `Leave`, or at once when it creates or joins a session before.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `MAX_MESSAGE_SIZE`   | 64 KiB | One data channel message, encoded; well below the 256 KiB that the rebuilt description declares (`a=max-message-size:262144`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `MAX_ACTION_SIZE`    | 4 KiB  | An app action's payload, encoded.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `MAX_APP_STATE_SIZE` | 32 KiB | An app state, encoded, so that a snapshot fits one message.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `MAX_DISPLAY_NAME`   | 32     | Unicode code points of a display name, after trimming.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `MAX_PARTICIPANTS`   | 8      | IN-02; an app may set a lower maximum.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `MAX_LOG`            | 64     | The entries that a device keeps after its log's base ([Log and history bounds](#log-and-history-bounds)): four `Entries` pages, so that a member behind by a short outage catches up by pages rather than by a `Snapshot`, and a member behind by more gets a `Snapshot`; the saved record then holds at most 64 entries, each with an action of at most `MAX_ACTION_SIZE`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `MAX_HISTORY`        | 65     | `MAX_LOG` + 1: the starts that an epoch history keeps, the latest ones, those of an adopted `Snapshot` included, the oldest dropped only past that number (P-LOG-05); the history thus reaches further back than the log, and a merge finds the exact fork point of two branches unless one of them started `MAX_HISTORY` entry epochs or more since it. About 4.6 KiB at most in a `Snapshot` or a group summary.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

The Step 6 tests tune the timing values against real phones (DR-07).

## Identifiers and values

| Value                  | Content                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Encoding in messages                               |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Participant identifier | 128 random bits drawn by the participant when it first joins a session (DR-16), kept in its saved record. Identifiers are compared as unsigned 16-byte numbers, most significant byte first (D-15).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | base64url, 22 characters                           |
| Session identifier     | 128 random bits drawn by the creator (SC-01). An offer carries none, so a device cannot tell whose session a code belongs to before it is answered: a device that has a saved session is a returner whichever way it reads a code, the offer's link opened with the camera app or Qrew's in-page scanner ("Read a code"), and its `JoinRequest` carries `rejoin`. Another session refuses it (`JoinRefused` `otherSession`), and it stays in its own session; its saved record is replaced only after it leaves that session (SC-29), when it joins as a newcomer. A member drops a `Welcome` or a `Snapshot` of another session.                                                                                                                                                      | base64url, 22 characters                           |
| Epoch                  | An integer, 1 for the creator's epoch (SC-01), increased by each new leader (IN-07). Epochs are compared by number.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | integer, 1 to 2^31 − 1                             |
| Entry epoch            | The epoch in which an entry was numbered and the leader that numbered it. Two leaders can start the same epoch number, from views that differed for an instant or in two groups of a network split (SC-27): their entries then have different entry epochs. Two entry epochs are the same when both their numbers and their leaders are; positions in logs compare by epoch number, then sequence number. The empty log's position, sequence number 0, has epoch 1 and the creator ([Choices](#choices-and-the-options-not-taken)).                                                                                                                                                                                                                                                    | `{epoch, leader}`: integer, participant identifier |
| Sequence number        | The position of an entry in the leader's log, from 1, without gaps within a branch.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | integer, 1 to 2^31 − 1                             |
| Proposal counter       | A counter that each participant increases for each action it proposes, kept in its saved record (DR-03).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | integer, 1 to 2^31 − 1                             |
| Message identifier     | A counter that each device increases for each message it sends, to drop copies that arrive twice through relays. Not saved: at each page load the device draws its first identifier at random, from 1 to 2^30, so that a reloaded sender does not repeat the identifiers that receivers still keep. Receivers keep, per sender, the last 256 identifiers they accepted; the reloaded sender's next ones fall among them only if the new draw falls among the identifiers kept, a chance of about one in four million when they follow each other, a few times more when some went to other participants only; then only those messages are lost, as on a link that closes. From 2^30, at least 2^30 messages are left before 2^31 − 1 ([Choices](#choices-and-the-options-not-taken)). | integer, 1 to 2^31 − 1                             |
| Seniority              | The order of the participants in the membership list of the replica: a participant joining or coming back is appended at its end (glossary, SC-21). Earlier in the list means higher seniority.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | given by the list order                            |

## Connection data

**P-CODE-01.** A QR handshake shows two codes: the offer, on the
participant's device, and the answer, on the newcomer's device (D-10,
SC-07). A forwarded handshake carries the same data in `ForwardedOffer` and
`ForwardedAnswer`. Each carries the connection data of one end in the
compact form of ADR-0016, as base64url text.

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

**P-CODE-02.** A refusal carries only its first three bytes
([Versioning](#versioning)).

#### Encoding rules

**P-CODE-03.** The encoder keeps the UDP host candidates of the first component,
in the browser's order, and drops the others (ADR-0016). It encodes nothing, and
the handshake ends with the failure "connection impossible on this network"
(IN-15, SC-15), when the description has no such candidate, a media identifier
other than `0`, a setup role outside the three above, a fingerprint hash other
than SHA-256, or a user fragment or password outside the lengths above. For a QR
code, it then drops candidates from the end, keeping at least one, until the
code needs QR version 10 or less at error correction level M; if even one
candidate does not fit, the same failure ends the handshake.

#### Versions first

**P-CODE-04.** A reader checks the frame that every version keeps before the
rest (`readVersions`), and gives no code (DR-05) for text outside it:

- base64url text;
- the two version bytes, the oldest compatible one from 1 to the version;
- the third byte with a kind from 1 to 3 in bits 0 and 1 and bits 4 to 7 at
  0;
- the size: exactly three bytes for a refusal (third byte 3), otherwise at
  least the smallest link data, 71 bytes (3 + 1 + 4 + 1 + 22 + 32 + 1 + 7,
  one IPv4 candidate).

**P-CODE-05.** Connection data in that frame whose versions are incompatible
with its own are refused whatever follows, since a later version may lay out
the bytes after the third differently.

**P-CODE-06.** Only compatible data are decoded in full; data that then fail
are no code.

**P-CODE-07.** The frame keeps most foreign codes out (digits, a word, a
short token), not all: a long foreign base64url text passes it about 2 % of
the time, and then reads as an incompatible version.

**P-CODE-08.** Qrew's in-page scanner takes an offer only with its `#o=`
mark ([Offer as a URL](#offer-as-a-url)); an answer or a refusal is bare
text.

#### Decoding

**P-CODE-09.** The decoder rebuilds a minimal data-channel description from
a template: one `m=application` section with `a=mid:0`, `a=sctp-port:5000`,
`a=max-message-size:262144`, the decoded fields, each candidate as a host
candidate, and `a=end-of-candidates` (non-trickle ICE, D-14).

### Offer as a URL

**P-CODE-10.** The offer is a URL that the phone's camera app can open
(D-10, spike H-05): `<origin>/qrew/#o=<base64url>`.

**P-CODE-11.** The connection data stay in the fragment, which the browser
never sends to the server.

**P-CODE-12.** When such a URL is opened, the shell reads the fragment,
removes it from the address with `history.replaceState`, so that the offer
does not stay in the browser's history entry, and passes it to
`joinFromOffer(fragment)`, which a device with a saved session answers as a
returner ([Session identifier](#identifiers-and-values)).

**P-CODE-13.** Qrew's in-page scanner takes a code as an offer only with its
`#o=` mark.

**P-CODE-14.** The answer is the base64url text alone: only Qrew's own
scanner reads it.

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

- **P-TRANS-01.** One data channel per link, `ordered: true` and reliable
  (the WebRTC default): within a link, messages arrive once and in order
  while the link is open.
- **P-TRANS-02.** A message is a UTF-8 JSON text of at most
  `MAX_MESSAGE_SIZE`. JSON keeps messages readable in tests and logs; their
  sizes are small next to the link's capacity.
- **P-TRANS-03.** `decodeMessage` validates each message against its type's
  fields and limits before the session logic sees it. A message that fails
  is dropped, and the session logic counts it for tests; nothing is shown to
  the person.

### Envelope

| Field  | Type                           | Content                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------ | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `v`    | integer                        | `PROTOCOL_VERSION` of the sender.                                                                                                                                                                                                                                                                                                                                                                                                           |
| `t`    | string                         | The message type, one of the names below.                                                                                                                                                                                                                                                                                                                                                                                                   |
| `id`   | integer                        | The sender's message identifier. A receiver drops a message whose `from` and `id` it saw among the last 256 from that sender; the first identifier is drawn at each page load ([Identifiers and values](#identifiers-and-values)).                                                                                                                                                                                                          |
| `from` | participant identifier         | The original sender. A relay does not change it.                                                                                                                                                                                                                                                                                                                                                                                            |
| `to`   | participant identifier or none | The final receiver of a message sent to one participant; absent for a message to everyone it reaches (the types that [Relays](#relays) lists), and on a `JoinRequest`, a newcomer's or a returning participant's, until its QR handshake participant forwards it to the leader. An `EpochStarted` that a merge's kept leader sends again to a participant that it refused carries it ([Linking groups again](#step-4-kept-leader), step 4). |
| `e`    | integer                        | The sender's current epoch, as it knows it. Used only as the [epoch rules](#epochs-and-leaders) say.                                                                                                                                                                                                                                                                                                                                        |
| `body` | object                         | The fields of the message type.                                                                                                                                                                                                                                                                                                                                                                                                             |

### Messages

| Type              | Sender → receivers                                                                                                      | When                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Body fields and limits                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | What the receiver does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Scenarios                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `JoinRequest`     | newcomer → its QR handshake participant → leader                                                                        | First message on the new link; again after `JOIN_RETRY` without an answer. A follower answers its own leader's instead of forwarding it (P-SUMMARY-14).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `participant`: identifier; `displayName`: string ≤ 32 or none; `realAddress`: boolean (DR-02); `rejoin`: none, or `{session, lastSequence, lastEntryEpoch}`, the last an entry epoch; `group`: none, or the [group summary](#group-summary) of the group it comes from, present whenever `rejoin` is.                                                                                                                                                                                                                                       | The QR handshake participant, leader or not, first compares `rejoin.session`, when present, with its own session, which every member knows: another session's request gets `JoinRefused` with `otherSession` at once, before the participant identifies the link's peer, sends its `LinkState` or relays anything on that link, and nothing else. Otherwise it learns from it which participant is at the other end of the link, and sends its `LinkState`; unless it is the leader, it forwards the request to the leader it follows, with `to` set to the leader and the other envelope fields unchanged. A repeat of an admitted request gets the same answer. The leader makes the same check, catching up or a merge under way included. A returning participant always carries `group`, a participant returning alone being a group of one, and starts the [merge](#linking-groups-again) (SC-24, SC-25, SC-28), unless its `group` names this leader in its own epoch: a participant that still follows it, which starts no merge and gets this leader's `GroupSummary` (step 1). A `group` that names this leader in an older epoch is dropped: its returner still follows the epoch that this leader led before a reload, ends that leadership at this leader's messages, and its `JOIN_RETRY` sends its group as it stands then ([Epochs and leaders](#a-leader-that-resumed), A leader that resumed). A QR handshake participant whose leader is the requester, in an epoch above its own, ends that leadership the same way, and forwards the request to no one until it follows a leader again; the next `JoinRequest` goes to that leader. Otherwise the leader checks the place left (SC-12; a disconnected participant keeps its place, SC-26), numbers `participant-joined` and sends `Welcome`, or sends `JoinRefused`. A leader that has not caught up keeps the request aside until it has ([Catching up](#catching-up)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | SC-03 to SC-05, SC-07, SC-12, SC-24 to SC-26, SC-28 |
| `JoinRefused`     | leader → newcomer, through its QR handshake participant; for `otherSession`, the QR handshake participant itself        | The session is full, the leader is busy with another merge, or a returning participant's `rejoin` names another session.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `reason`: `full`, `busy` or `otherSession`; `max`, with `full` only: integer, 1 to `MAX_PARTICIPANTS`, the app's maximum.                                                                                                                                                                                                                                                                                                                                                                                                                   | `full`: the newcomer shows that the session is full, with `max` as "`max` of `max` participants", and closes the link (SC-12, SC-26). A member drops a `JoinRefused` outside a QR handshake: a merge refuses over the maximum through `EpochStarted`'s `refused` (step 4). `busy`: it sends its `JoinRequest` again after `JOIN_RETRY`, without showing anything. `otherSession`: the returner shows that the code belongs to another session (failure `otherSession`), stops `JOIN_RETRY`, closes the link and stays a member of its own session, disconnected (SC-23's state); the participant whose code it read sees its QR link close before admission (`newcomerLinkClosed`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | SC-12, SC-24, SC-26, SC-28                          |
| `Welcome`         | leader → newcomer, through its QR handshake participant                                                                 | After numbering its `participant-joined` entry.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | A [snapshot](#snapshot).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | A device that is a member of a session drops a `Welcome` whose `session` is not its own. The newcomer replaces its replica with the snapshot, saves it, and starts the forwarded handshakes in which it offers (DR-02) with the participants it has no link with (SC-08).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | SC-03 to SC-05, SC-07, SC-08                        |
| `ForwardedOffer`  | offerer → other participant, through the relays of its route ([Relays](#relays)), at first the QR handshake participant | A member offers to each member it has no link and no forwarded handshake with, once a route reaches it and DR-02 makes it the offerer: a newcomer after `Welcome`; a returning participant, and each participant of a discarded branch, after its `Snapshot` (SC-24, SC-25, SC-28); the other members once they have the entry that makes it a member (`participant-joined`, or `participant-rejoined`), which the leader numbers; a member marked disconnected waits for its `participant-rejoined`. A forwarded handshake that ended relayed or refused still counts, so that a `LinkState` or an `Entry` starts no new offer to that member, until either of them comes back or their groups are linked again (a `participant-rejoined` entry for that member; the device's own `Welcome`, or its own `Snapshot` after a merge, not one that answers a `ResyncRequest`), or that member leaves.                  | `data`: connection data, kind offer, base64url ≤ 256 characters.                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Checks the versions; if compatible, accepts the offer and replies with `ForwardedAnswer`; if not, replies with refusal data and both treat the pair as not linkable. An offer from a member whose forwarded handshake with the receiver ended relayed or refused replaces that handshake; an offer from a member with which it has a link or a forwarded handshake under way, such as one that crosses its own, is dropped.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | SC-08, SC-13, SC-24, SC-25, SC-28                   |
| `ForwardedAnswer` | other participant → offerer, on the link the offer came by, then along the relays' routes                               | In reply to `ForwardedOffer`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `data`: connection data, kind answer or refusal, base64url ≤ 256 characters.                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Accepts the answer; the link opens, or after `LINK_OPEN_TIMEOUT` both send `LinkState` without it, and a [relay](#relays) carries their messages (SC-09).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | SC-08, SC-09, SC-24                                 |
| `LinkState`       | every participant → every participant it reaches                                                                        | When one of its links opens, once it knows the participant at the other end, or closes, or becomes quiet or carries a message again, or a peer's `LinkState` on that link names it again ([Relays](#relays)), or one of its forwarded handshakes ends relayed (SC-09): its link did not open within `LINK_OPEN_TIMEOUT`, or no message can carry its connection data.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `links`: list of ≤ 7 participant identifiers it has a direct link with that is not quiet ([Relays](#relays)).                                                                                                                                                                                                                                                                                                                                                                                                                               | Updates its view of the mesh and its routes ([Relays](#relays)), until its sender is silent, which forgets the links it told; a new route may start a forwarded handshake (SC-08). A newcomer that does not know yet who is at the other end of its QR handshake's link learns it from the first `LinkState` there that names it, and sends its own.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | SC-08, SC-09, SC-22                                 |
| `Heartbeat`       | every participant → everyone it reaches, directly or through relays                                                     | Every `HEARTBEAT_INTERVAL`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `leader`: identifier of the leader it follows; `lastSequence`: integer; `lastEntryEpoch`: entry epoch; `merging`: none, or, from a leader with a merge under way, the participant identifier of its partner, until that merge ends or is dropped, the decision and a kept leader's catching up included ([Linking groups again](#pairs), step 1, pairs); `away`: `true` while its page is hidden, none while it is visible (P-ELECT-08).                                                                                                    | Marks the sender heard; with no `away`, marks a sender that it holds away present, as its lost `Back` would have (P-ELECT-08). Compares the sender's leader and epoch with its own ([epoch rules](#epochs-and-leaders)): a different live leader means that two groups meet (a follower tells its leader with `GroupSeen`), but not a `leader` that is the sender of an `EpochStarted` that it keeps aside, in that epoch, whoever sends the `Heartbeat`. From the leader it follows: a `leader` that is that leader itself, in an epoch above its own, with no merge under way on the receiver and none whose `EpochStarted` it asks that leader for again (step 4), shows that leader may have resumed after a reload: the receiver sends it one `ResyncRequest`, and ends its leadership of the receiver's epoch when no `EpochStarted` of it naming the receiver answers within `HEARTBEAT_INTERVAL` ([Epochs and leaders](#a-leader-that-resumed), A leader that resumed, P-RESUME-04); a `leader` that is another participant, in a newer epoch, means that its leader no longer leads, and its election starts as if that leader were gone, following the `EpochStarted` kept aside from that new leader if it names it; otherwise it ends an election under way if that leader is not away. A last entry beyond its own, or one that it holds with another entry epoch, shows a gap or a diverged log, and one before its own shows that its log went further than the leader's: it sends `ResyncRequest` ([Ordering, duplicates and loss](#ordering-duplicates-and-loss)). A leader that has caught up, with no merge under way, and hears a member that its replica lists disconnected, whose `Heartbeat` names this leader in its epoch, numbers `participant-rejoined` for it, with no merge ([Epochs and leaders](#a-member-numbered-disconnected-that-never-left), A member numbered disconnected that never left). A device decided against its own branch, still without its merge `Snapshot`, abandons the merge at its kept leader's `Heartbeat` naming another leader, in an epoch not below that of its kept leader's summary (P-VANISH-10), and at a `Heartbeat` of it still in an epoch not above both summaries', no merge `EpochStarted` of it followed, `JOIN_RETRY` + `HEARTBEAT_INTERVAL` after its decision (P-VANISH-11), and at a `JOIN_RETRY` after its first `ResyncRequest` when the latest `Heartbeat` of it names the device in `merging` (P-VANISH-12). | SC-19 to SC-22, SC-27, SC-28                        |
| `Away`            | participant → everyone it reaches                                                                                       | Its page becomes hidden (DR-07).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | none                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Marks the sender away in its own view: it is not ranked, and it is silent only once no route reaches it, so that a new leader's `EpochStarted` names it (DR-07). If the sender is the leader, starts an [election](#epochs-and-leaders) at once.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | SC-19, SC-22                                        |
| `Back`            | participant → everyone it reaches                                                                                       | Its page becomes visible again.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | none                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Marks the sender present in its own view: it is ranked again. If the sender is the leader it follows, an election under way ends ([Election](#election)), and that leader's next `Heartbeat` shows whether it still leads (`Heartbeat`). A `Heartbeat` from its visible page does the same when the `Back` was lost (P-ELECT-08). Away and back change no replica (DR-07).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | SC-20                                               |
| `EpochStarted`    | new leader → everyone it reaches                                                                                        | It wins an election, or its branch is kept after a merge.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `members`: identifiers of the members it heard from within `SILENCE_TIMEOUT`, itself and away ones included, but not those that its election skipped or that sent `Leave`; after a merge, the `members` of both summaries, each once, the kept group's first, without those refused; ≤ 8. `refused`: list of ≤ 7 identifiers, after a merge the members of the other summary refused over the app's maximum ([Linking groups again](#step-4-kept-leader), step 4), empty otherwise. `lastSequence`: integer; `lastEntryEpoch`: entry epoch. | Applies the [epoch rules](#epochs-and-leaders); a participant in `refused`, from the kept leader of the merge that it decided, in an epoch above both summaries', sends `Leave`, forgets the session and shows `fullAfterMerge` (step 4); a participant named in `members` follows the new leader and replies `EpochAck`, then resends its pending proposal, its next kept ones following one at a time (DR-03); one that still hears its leader, not away, keeps it aside until its own election starts, unless its own page is hidden. The new leader, once caught up, numbers its own kept proposals in order (DR-03).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | SC-19 to SC-21, SC-24, SC-25, SC-27, SC-28          |
| `EpochAck`        | follower → new leader                                                                                                   | When it follows an `EpochStarted`, the one it kept aside included.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `lastSequence`: integer; `lastEntryEpoch`: entry epoch.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | See [Catching up](#catching-up); in linking groups again, it counts as a `Heartbeat` of its sender (P-SUMMARY-17).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | SC-19 to SC-21, SC-24, SC-25, SC-27, SC-28          |
| `EntriesRequest`  | new leader → its source: the participant whose acknowledged log is the longest of the members still heard               | [Catching up](#catching-up).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `lastSequence`: integer; `lastEntryEpoch`: entry epoch: the new leader's last entry.                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Replies with `Entries`, the next page after that entry, when its log holds it; otherwise with a `Snapshot` (its log starts at a later snapshot point, or the new leader's log diverged).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | SC-19, SC-24                                        |
| `Entries`         | source → new leader, in reply to `EntriesRequest`; leader → one participant, in reply to `ResyncRequest`                | In reply.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `entries`: up to 16 [entries](#entries), in order, fewer when needed so that the whole message stays ≤ `MAX_MESSAGE_SIZE`.                                                                                                                                                                                                                                                                                                                                                                                                                  | The new leader applies them as if they came in `Entry` messages, sends each as `Entry` to everyone, and asks for the next page until it has the source's last entry. A follower applies those of its leader as entries ([Ordering, duplicates and loss](#ordering-duplicates-and-loss)), then the entries it kept aside; still behind its leader, it sends `ResyncRequest` again.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | SC-19, SC-22, SC-24                                 |
| `ProposeAction`   | participant → leader                                                                                                    | Its app calls `propose(action)` and every earlier proposal of this participant is numbered or refused; otherwise once the one before it is. Its replica keeps its proposals in order and drops none (DR-03). Sent again, with the same counter, to a new leader, or when the route to the leader changes or appears ([Ordering, duplicates and loss](#ordering-duplicates-and-loss)). A leader that has not caught up keeps it aside ([Catching up](#catching-up)). While the app is paused, a proposal stays pending, the leader's own and a follower's alike: the leader numbers its own once the group has its minimum again; a follower refused with `paused` keeps its pending proposal and sends it again, with the same counter, once an entry or a `Snapshot` shows the app no longer paused; after a merge, both follow its `Snapshot` (DR-17, [Linking groups again](#step-5-discarded-actions), step 5). | `counter`: proposal counter; `action`: app JSON, ≤ `MAX_ACTION_SIZE`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | The leader drops a counter not above the proposer's last numbered one (DR-03), and answers the last counter it refused with `rules` to that proposer with the same `ActionRefused`, without validating it again; a refusal with `paused` is not kept for that answer, so that the proposal sent again once the app runs is validated then (DR-17). It refuses another participant's proposal with `paused` while the app is paused (D-16), and keeps its own pending then; otherwise it asks the app's `validate`, then numbers an `action` entry or refuses with `rules`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | SC-17, SC-18                                        |
| `ActionRefused`   | leader → proposer                                                                                                       | A proposal is refused.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `counter`: proposal counter; `reason`: `rules` or `paused`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | With `rules`, the proposer's replica forgets its pending proposal when `counter` is that proposal's, otherwise drops the message; with `paused`, it keeps that proposal pending and sends it again once an entry or a `Snapshot` shows the app no longer paused, the repeat check making it safe (DR-17); either way no participant applies it, and the app is not told (SC-18). After a refusal with `rules`, the proposer sends its next kept proposal, if any (DR-03). A refusal from an epoch above the proposer's is dropped, the proposal kept pending (P-FILTER-03).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | SC-18                                               |
| `Entry`           | leader → everyone it reaches                                                                                            | The leader numbers an entry; a `participant-joined` entry goes to every participant but its newcomer, whose `Welcome` holds it; a relay may still pass it on to the newcomer, which drops it (no replica before `Welcome`, a duplicate after).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | An [entry](#entries).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | See [Ordering, duplicates and loss](#ordering-duplicates-and-loss).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | SC-04, SC-05, SC-08, SC-17, SC-22, SC-29, SC-35     |
| `ResyncRequest`   | participant → leader                                                                                                    | The log of the leader it follows does not extend its own: an entry beyond its next one (a gap), an entry already applied with another entry epoch, the next entry with a `previous` that is not the entry epoch of its last entry, or a `Heartbeat` of its leader that shows either ([Ordering, duplicates and loss](#ordering-duplicates-and-loss)). Also a follower of a merge's kept group whose merge `EpochStarted` was lost, at its leader's `Heartbeat` in an epoch above its own ([Linking groups again](#step-4-kept-leader), step 4). Also a follower once, at a message of its leader that shows it leading an epoch above its own, with no merge under way (P-RESUME-04). One request at a time: again after `Entries` that leave it behind or, with no answer, on the next `Heartbeat` of its leader that still shows the gap, the divergence or the higher epoch.                                     | `lastSequence`: integer; `lastEntryEpoch`: entry epoch: its last entry.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | The leader replies with `Entries`, the next page after the participant's last entry, when its log holds that entry; otherwise, the participant's log going further than the leader's ([Catching up](#catching-up)) or having diverged, with a `Snapshot`. It repairs the log of a participant that follows the leader in its epoch, and never replaces a merge ([Former leader](#former-leader)). From a member that its merge `EpochStarted` names, in an epoch below that one, the kept leader first sends that `EpochStarted` again, `to` set to it, a follower of its own group included (step 4).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | SC-09, SC-17, SC-19, SC-22                          |
| `Snapshot`        | leader → one participant; source → new leader                                                                           | In reply to `ResyncRequest` or `EntriesRequest`, or to each participant of a discarded branch after a merge.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | A [snapshot](#snapshot).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Drops a `Snapshot` whose `session` is not its own. Replaces its replica with it and saves it, but drops a late answer to its resync: one from its leader whose last entry its log holds, when every entry of its log after it was numbered in the sender's own entry epoch; when a former leader numbered some of them, it adopts it, which cuts its log back ([Ordering, duplicates and loss](#ordering-duplicates-and-loss)). Like a participant of a discarded branch ([Linking groups again](#step-5-discarded-actions), step 5), it checks the entries of its log that the snapshot replaces, after the fork point of the two epoch histories: after a resync or a new leader's catching up, if they hold an action of its own, its device tells it that its last actions were lost, in a message of its own (`actionsLost`), not SC-28's, which speaks of a network split; after a merge, step 5's rule applies: it is told so when they hold an action entry that is its own, or any action entry while it kept a proposal, and its kept proposals are then dropped. Otherwise they follow the snapshot: every one whose counter is not above its own `lastCounter` there is dropped, since the leader numbered it, and the others stay (DR-03). A follower that adopts a `Snapshot` answering its `ResyncRequest` then sends its pending proposal, if still kept, to its leader again, with the same counter: messages were lost, perhaps that proposal, and the repeat check makes it safe (DR-03). Then it applies the entries it kept aside that come after the snapshot, and starts the forwarded handshakes in which it offers (SC-08).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | SC-19, SC-20, SC-22, SC-24, SC-25, SC-28            |
| `GroupSummary`    | each leader → everyone it reaches: its group and the other group                                                        | Two groups meet: a returning participant's `JoinRequest`, a follower's `GroupSeen`, or a message that shows the leader another live leader ([Two groups meet](#two-groups-meet)). A follower answers its own leader's `JoinRequest` with one on that link (P-SUMMARY-14). A leader drops one that P-PAIR-13 sets aside.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | A [group summary](#group-summary).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Every device applies `chooseKeptBranch` to the two summaries of a pair, which name each other in `to` ([merge](#pairs), step 1, pairs). With no merge under way, another leader's summary, from a member of its replica, or naming the receiving leader in `to` from a leader that the latest `Heartbeat` of a member it hears names (P-PAIR-12), makes two groups meet: a leader starts step 1 of the merge on it when it names this leader in `to`, its sender as partner, and drops it otherwise; a follower keeps it aside for `SILENCE_TIMEOUT`, so that the merge that its own leader's summary starts finds it, and tells its leader with `GroupSeen`, as for any message that makes two groups meet. A follower keeps aside too, without `GroupSeen`, a summary that names its own leader in `to` from a sender that is no member (P-MEET-07). During a merge, a leader drops a third leader's summary, and drops its merge when its partner's summary names another partner. A follower keeps the latest summary of each leader until the decision, and ends its merge undecided when its leader's `Heartbeat` names no partner in `merging`, or `SILENCE_TIMEOUT` after its leader's latest summary without the partner's (step 1).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | SC-20, SC-24, SC-25, SC-28                          |
| `GroupSeen`       | follower → its leader                                                                                                   | It hears two groups meet ([Two groups meet](#two-groups-meet)) while it follows its leader with no merge under way; again `SILENCE_TIMEOUT` later while it still hears that other group, the named device's latest `Heartbeat` naming no other leader in an epoch not below the latest in which a message showed it leading (its own `Heartbeat`, a member's naming it, its `EpochStarted` or its `GroupSummary`), and no merge has started; the repeat names that latest epoch.                                                                                                                                                                                                                                                                                                                                                                                                                                    | `leader`: participant identifier, the other group's leader; `epoch`: integer, that leader's epoch. From a `Heartbeat`, `leader` is its body's `leader` and `epoch` its envelope's `e`; from an `EpochStarted`, its sender (`from`) and its `e`; from another leader's `GroupSummary`, the summary's own `leader` and `epoch`.                                                                                                                                                                                                               | The leader handles it as if it had heard that leader itself: that leader counts among the live leaders that it hears, and with no merge under way it starts step 1 of the [merge](#linking-groups-again) under the rule of pairs, at once even while it catches up, as for a `GroupSummary`. It drops one that names itself; during another merge it starts nothing on it, the named leader still counting among the live leaders (P-PAIR-10); it drops one that names the leader and epoch of a summary that it merged and still keeps a record of (step 4), and one whose named device's last `Heartbeat` that it heard names another leader than that device, this leader or any other, in an epoch not below the `GroupSeen`'s: a device that does not lead in that epoch, or no longer, while a `Heartbeat` of an older epoch, heard before a split, does not count; the follower sends it again if the groups still meet and that device leads. A device that does not lead, a leader whose branch was just discarded included, drops a `GroupSeen`. A merge that it starts lasts while evidence of another live leader comes (step 1).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | SC-28                                               |
| `Leave`           | participant → everyone it reaches                                                                                       | The person chooses to leave.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | none                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Every receiver keeps that the sender left: it is neither ranked nor named ([Election](#election)). The leader numbers `participant-left` at once, or once it has caught up. If the sender is the leader, the others start an election at once, and the new leader, once caught up, numbers `participant-left` for each member that sent `Leave` and is still a member, that leader included, before its kept proposals. The sender closes its open links after `LEAVE_GRACE`, or at once when it creates or joins a session before, and forgets the session (SC-29).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | SC-19, SC-29                                        |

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

| Kind                       | Numbered when                                                                                                                                                                                                                                                                            | Applying it                                                                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `action`                   | The app's rules accept a proposal, and the app is not paused (SC-17, D-16).                                                                                                                                                                                                              | The app's `apply`; the proposer's last numbered counter is updated in the replica (DR-03).                                            |
| `participant-joined`       | A newcomer is admitted (SC-07).                                                                                                                                                                                                                                                          | Appends the member to the membership list; the app's `participantsChanged`; starts the app when the minimum is first reached (SC-03). |
| `participant-rejoined`     | A known participant comes back (SC-24, SC-25), joins the kept branch after a merge (SC-28), or, listed disconnected, is heard following the leader in its epoch ([Epochs and leaders](#a-member-numbered-disconnected-that-never-left), A member numbered disconnected that never left). | Moves the member to the end of the list, so that its seniority is the lowest (SC-21); status connected.                               |
| `participant-disconnected` | Nothing arrived from the member, by any route, for `SILENCE_TIMEOUT`; a member marked away is silent only once no route reaches it (SC-22, DR-07).                                                                                                                                       | Status disconnected; the member keeps its place (SC-26).                                                                              |
| `participant-left`         | The leader receives `Leave`; a new leader, once caught up, removes each member that sent `Leave` and is still a member, a leader that left included; or a member left in a discarded branch (SC-29).                                                                                     | Removes the member from the list.                                                                                                     |

**P-ENTRY-01.** Whether the app runs or is paused, and the events that
`participantsChanged` receives (SC-35), follow from the entries alone, so
that every replica computes them in the same order: once the app has
started, each `participant-joined`, `participant-rejoined`,
`participant-disconnected` and `participant-left` entry calls it with the
participant as it was before the entry (a newcomer as admitted) and the
participants after it; the `participant-joined` entry that starts the app
calls `initialState` only.

**P-ENTRY-02.** Once started, the app is paused while fewer members than its
minimum are connected (D-16).

### Snapshot

| Field            | Type                                            | Content                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `session`        | session identifier                              | The session.                                                                                                                                                                                                                                                                                                                                                               |
| `app`            | string ≤ 64                                     | The app's `id`.                                                                                                                                                                                                                                                                                                                                                            |
| `members`        | list of ≤ 8 members                             | In seniority order; each: identifier, display name, status (connected or disconnected), last numbered proposal counter, `realAddress`.                                                                                                                                                                                                                                     |
| `epoch`          | integer                                         | The current epoch.                                                                                                                                                                                                                                                                                                                                                         |
| `leader`         | participant identifier                          | The current leader.                                                                                                                                                                                                                                                                                                                                                        |
| `lastSequence`   | integer                                         | The sequence number of the last entry applied to `appState`.                                                                                                                                                                                                                                                                                                               |
| `lastEntryEpoch` | entry epoch                                     | The entry epoch of that entry.                                                                                                                                                                                                                                                                                                                                             |
| `lastAction`     | `{n, epoch}` or none                            | The sequence number and entry epoch of the sender's last action entry up to `lastSequence`: the last action entry of its log, else the `lastAction` kept with its own base; none if it knows of none. The receiver keeps it with its base, so that its [group summary](#group-summary) still gives D-15's `lastAction` when its log holds no action entry after that base. |
| `history`        | list of ≤ `MAX_HISTORY` `{epoch, leader, from}` | The epoch history of the log, its latest `MAX_HISTORY` starts at most ([Log and history bounds](#log-and-history-bounds)): the first sequence number numbered in each entry epoch, oldest first.                                                                                                                                                                           |
| `started`        | boolean                                         | Whether the app has started (SC-02, SC-03).                                                                                                                                                                                                                                                                                                                                |
| `appState`       | app JSON ≤ `MAX_APP_STATE_SIZE`, or none        | The app state, if the app has started.                                                                                                                                                                                                                                                                                                                                     |

### Log and history bounds

**P-LOG-01.** Removed. Replaced by P-LOG-05, which bounds the epoch history
by its count rather than by the log's base.

**P-LOG-02.** Removed. Replaced by P-LOG-06.

**P-LOG-03.** The saved record holds the same log, base and history, so it
is bounded the same way (DR-03).

**P-LOG-04.** A position before the base is no longer in the log: an
`EntriesRequest` or a `ResyncRequest` whose last entry comes before the base
gets a `Snapshot`, as for a log that starts at a later snapshot point; the
base itself is still held, so that the next entry's `previous` is checked
against it.

**P-LOG-05.** A device keeps at most `MAX_LOG` entries after its log's base.
When an entry that it applies, one that it numbers as leader or one that it
receives, makes its log longer than that, it drops the oldest entry, whose
sequence number and entry epoch become its base; an action entry dropped
becomes the `lastAction` kept with the base ([Snapshot](#snapshot)), and the
subject of a `participant-left` entry dropped is kept with the base too
(P-LOG-07). Its app state does not change. The log serves to send entries
again (`Entries`), to check that a log extends another, to find the entries
that a `Snapshot` replaces, and, with what is kept with its base, to give its
group summary its `lastAction` and its `left`. Its epoch history is bounded by
its count, not by the base: it keeps its latest `MAX_HISTORY` starts, those of
an adopted `Snapshot` included, and drops the oldest only when a new start
would make more than that. The history thus reaches back before the base, over
`MAX_HISTORY` entry epochs, however long the session lasts and however many
entries it numbers.

**P-LOG-06.** A device that adopts a `Snapshot` first finds the fork point
with the history that the `Snapshot` carries ([Linking groups
again](#step-3-fork-point), steps 3 and 5), then takes that history as its
own, at most `MAX_HISTORY` starts, the `Snapshot`'s `lastAction` as the one
kept with its new base, and no identifier of a member that left: what its
old base kept goes with it.

**P-LOG-07.** Kept with the base, besides its `lastAction`: the identifiers
of the members whose `participant-left` entry was dropped from the log since
the device last adopted a `Snapshot` or a `Welcome`, the latest
`MAX_PARTICIPANTS` at most, the oldest dropped first. The saved record holds
them with the base (P-LOG-03, DR-03). Its group summary's `left` holds the
latest `MAX_PARTICIPANTS` departures in all ([Group summary](#group-summary)):
first the subjects of its log's own `participant-left` entries, the latest
of them when there are more, then, while the list is not full, the
identifiers kept with its base, the latest first; the oldest departures are
cut, so that `left` never fails validation and a member that left more than
`MAX_LOG` entries before two groups meet still leaves the kept branch
(P-KEPTLEADER-03). A departure is not in `left` in two cases, and its member
then stays a member of the kept branch, listed disconnected and keeping its
place, as before this rule: it is cut, more than `MAX_PARTICIPANTS`
departures in one group since its last `Snapshot`; or the device that sends
the summary adopted a `Snapshot` after it, which carries no departure
(P-LOG-06), such as a phone that locked, came back through a merge
`Snapshot`, then leads its group against a group that split off before the
departure ([Choices](#choices-and-the-options-not-taken)).

### Group summary

| Field          | Type                                                                                       | Content                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `members`      | list of 1 to 8 `{participant, displayName, realAddress}`: identifier, string ≤ 32, boolean | The participants that follow the group's leader in its epoch and that it reaches, itself included, in the seniority order of the leader's replica, as they stand before the two groups are linked again, each with its display name and whether its device publishes a local address (DR-02), from that replica; a participant that follows another leader, such as the returner whose `JoinRequest` starts the merge or a member whose `Heartbeat` names another leader, is left out; a member's `EpochAck` of the leader's epoch counts as its `Heartbeat` naming that leader (P-SUMMARY-17). Their number is the group's size for D-15, a member admitted in that group during the split included. The display name and address let the kept leader number `participant-joined` for a member that its own replica does not hold ([Linking groups again](#step-4-kept-leader), step 4). A summary whose `members` do not hold its `leader`, or hold an identifier twice, fails validation. A returning participant that still follows a leader sends as its `group` its view of that leader's group: the members of its replica that it hears following that leader in its epoch, that leader and itself included, with that leader's `leader` and `epoch` and its own log's other fields; that view is valid, and only the leader it names reads it as its own group ([Linking groups again](#step-1-summaries), step 1). |
| `epoch`        | integer                                                                                    | The group's epoch.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `to`           | participant identifier or none                                                             | The other leader of the merge that the summary is sent for, its partner ([Linking groups again](#pairs), step 1, pairs); none in the summary that a `JoinRequest` carries. A summary whose `to` is its own `leader` fails validation.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `leader`       | participant identifier                                                                     | The group's leader.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `lastSequence` | integer                                                                                    | The group's last sequence number.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `history`      | list of ≤ `MAX_HISTORY` `{epoch, leader, from}`                                            | The epoch history of the group's log, as in a snapshot, its latest `MAX_HISTORY` starts at most.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `lastAction`   | `{n, epoch}` or none                                                                       | The sequence number and entry epoch of the last action entry of the group's log, else the `lastAction` kept with the leader's base ([Snapshot](#snapshot)), none if neither gives one: D-15's second criterion ([Linking groups again](#step-2-decision), step 2).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `left`         | list of ≤ 8 identifiers                                                                    | Members that left in this group, the latest `MAX_PARTICIPANTS` departures in all: the subjects of the `participant-left` entries of the leader's log first, the latest of them when there are more, then the identifiers kept with its base of those whose entry was dropped from the log, the latest first, while the list is not full; the oldest are cut (P-LOG-07).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

## Epochs and leaders

### Election

**P-ELECT-01.** A participant starts an election when the leader it follows
has been silent for `SILENCE_TIMEOUT`, has sent `Away`, or has sent `Leave`.
It ranks by seniority the members of its replica that it heard from within
`SILENCE_TIMEOUT`, that are not away and that have not sent `Leave`, itself
included.

**P-ELECT-02.** If it ranks first, it starts an epoch one higher than any epoch
it knows and sends `EpochStarted`, with `members` set to every member it heard
from within `SILENCE_TIMEOUT`, itself and away ones included, but not one that
sent `Leave`: a participant away is not ranked, but it follows the new leader
too (DR-07). Otherwise it waits `ELECTION_WAIT` for the `EpochStarted` of the
first in rank; if none comes, it skips that participant, which its own `members`
would then leave out, and ranks again (SC-19, SC-21).

**P-ELECT-03.** An election under way ends when the leader it follows is
heard again and not away (its `Back` or `Heartbeat`) before the participant
follows a new epoch: it keeps following that leader.

**P-ELECT-04.** A `Heartbeat` from the leader it follows that names another
leader, in a newer epoch, means that its leader no longer leads: its
election starts as if that leader were gone (DR-07).

**P-ELECT-05.** A participant whose own page is hidden is away in its own
eyes and ranks nobody: it follows at once an `EpochStarted` that names it,
the one it kept aside included if it heard from its sender within
`SILENCE_TIMEOUT`, and starts its election when its page becomes visible
again if the leader it follows is still silent, away or gone (DR-07).

**P-ELECT-06.** A participant cut off from every other is a group of one and
becomes its leader, once its page is visible (SC-27).

**P-ELECT-07.** A device decided against its own branch in a merge, and still
without its merge `Snapshot`, never starts an election: neither its leader's
silence, absence or departure nor a `Heartbeat` of its leader naming another
leader starts one. A `Heartbeat` of its own leader that names the kept leader,
in the merge's epoch or a later one, shows that the merge's `EpochStarted` was
lost on the way to it: its `JOIN_RETRY` `ResyncRequest` to the kept leader gets
its merge `Snapshot`, or that `EpochStarted` again. Whose kept leader falls
silent, or its kept leader's `Heartbeat` names another leader (P-VANISH-10),
or that `Heartbeat` is still in an epoch not above both summaries', with no
merge `EpochStarted` of it followed, `JOIN_RETRY` + `HEARTBEAT_INTERVAL`
after its decision (P-VANISH-11), or that `Heartbeat` still names it in
`merging` at a `JOIN_RETRY` after its first `ResyncRequest` (P-VANISH-12), it
abandons the merge first, then starts no election: a leader, or a
device that had followed the merge's `EpochStarted`, leads an epoch of its own
at once; a follower that still follows its own leader keeps following it
([Linking groups again](#step-4-kept-leader), step 4).

**P-ELECT-08.** `Away` and `Back` are sent once. A participant whose page is
hidden says so in each `Heartbeat` (`away`), and one whose page is visible
does not. A `Heartbeat` with no `away` from a member that the receiver holds
away, its `Back` lost (a split, a link that closed, or the receiver not yet
linked when it was sent), marks that member present as its `Back` would
have, with the same effects (P-ELECT-03, Relays), before the `Heartbeat` is
handled. A `Heartbeat` with `away` changes nothing: only `Away` marks a
member away. So a hidden leader whose `Away` was lost goes on leading while
its page sends `Heartbeat`s, and is replaced only once it is silent; and a
hidden follower whose `Away` was lost is ranked, skipped after
`ELECTION_WAIT` (P-ELECT-02) and left out of the new epoch, which then
meets it as another group once its page is visible again. A `Heartbeat`
from the visible page that a longer route brings after the sender's `Away`
marks it present, and nothing sends that `Away` again: the mark then stays
wrong in the same direction, a hidden page ranked, which starts no epoch
while hidden (P-ELECT-05) and is skipped.

### Following a new epoch

**P-FOLLOW-01.** A participant follows an `EpochStarted` with a higher epoch
than its own only if `members` names it and the leader it follows is silent,
away or gone, or is the sender, or its own page is hidden, or the merge kept
the sender's branch ([Linking groups again](#linking-groups-again)).

**P-FOLLOW-02.** A device decided against its own branch and still without
its merge `Snapshot` follows no `EpochStarted` but its kept leader's and,
while it still follows its own leader, that leader's, at which it abandons
the merge first: it drops that of any other participant, a member of the
kept group starting an election included (step 4).

**P-FOLLOW-03.** Each participant counts `SILENCE_TIMEOUT` from the last message
that it received from its leader, so the others may find the leader silent
before it does: an `EpochStarted` that names it and arrives while its leader is
still heard and not away is kept aside, the one with the highest epoch, then,
for one epoch number, the one whose sender has the higher seniority. The entries
that its sender numbers meanwhile are kept aside with it, one `Entries` page at
most (16): later ones are dropped, and once it follows that sender, the gap they
leave is filled by resync ([Ordering, duplicates and
loss](#ordering-duplicates-and-loss)). A `Heartbeat` whose `leader` is its
sender, in that epoch, is not two groups meeting, whoever sends it. When its own
election starts, it follows that `EpochStarted` instead of ranking, if it heard
from the sender within `SILENCE_TIMEOUT`, then applies the entries kept with it.
If its leader is still heard `SILENCE_TIMEOUT` after that `EpochStarted`
arrived, two groups meet, as below, and the merge decides on the kept entries.

**P-FOLLOW-04.** A participant follows one leader per epoch number: an
`EpochStarted` with the epoch number of the leader it follows, from another
leader, whether it names the participant or not, means that two groups meet,
as below. This is the case of two candidates whose views differed for an
instant, such as one skipped at the `ELECTION_WAIT` boundary that started
its epoch all the same, and of a leader that receives the other's
`EpochStarted`: the merge decides between the two leaders of that number,
and its kept leader starts an epoch higher than both.

### Two groups meet

**P-MEET-01.** In every other case, a message showing a different leader that is
alive (an `EpochStarted` that does not name the receiver, or that comes from
another leader of the epoch number it follows, or a `Heartbeat` from a
participant that follows another live leader, but not one whose `leader` is the
sender of an `EpochStarted` kept aside, in that epoch, whoever sends it, or
another leader's `GroupSummary`), from a member of the receiver's replica, means
that two groups are linked again, unless the other leader's own last
`Heartbeat` that the receiver heard names another leader in an epoch not below
that message's: that device no longer leads, as for `GroupSeen` (P-MEET-02), for example over links that stayed open
through a split (spike H-06). A leader that receives it counts that leader among the
live leaders that it hears, as Pairs defines them (P-PAIR-10), and starts step
1 of the [merge](#linking-groups-again) only with the partner that the rule of
pairs names (P-PAIR-11); otherwise it starts nothing and waits for a summary
that names it (P-PAIR-06, P-PAIR-12).

**P-MEET-02.** A follower tells its leader with `GroupSeen`, which names the
other leader and its epoch, and sends it again `SILENCE_TIMEOUT` later while
it still hears that group and no merge has started, its leader being busy
with another merge or the message lost, naming the latest epoch in which a
message showed that leader leading: its own `Heartbeat`, a member's naming
it, its `EpochStarted` or its `GroupSummary`. It names no device whose
latest `Heartbeat` names another leader in an epoch not below that one, and
repeats it for such a device no more, so that a `GroupSeen` out of date
does not hold its leader in a merge with a partner that will never answer;
a `Heartbeat` of an older epoch, heard before a split, does not stop it.
The leader then runs step 1 as if it had heard that leader itself.

**P-MEET-03.** A follower keeps aside another leader's `GroupSummary` that
comes before its own leader's, for `SILENCE_TIMEOUT`, so that its merge has
both.

**P-MEET-04.** The two leaders exchange `GroupSummary`. Nobody follows the
other group's epoch before the merge decides.

**P-MEET-05.** Removed. Replaced by P-MEET-06, which adds the summary of a
leader that a member names (P-PAIR-12).

**P-MEET-06.** Only a member of the receiver's own replica can make two
groups meet, with one exception: a summary that names the receiving leader in
`to`, from a leader that the latest `Heartbeat` of a member that it hears
names as its leader (P-PAIR-12). A message from a sender that it does not
know as a member and that no such `Heartbeat` names, such as another
session's on a QR link before its refusal, never does.

**P-MEET-07.** A follower with no merge under way keeps aside, for
`SILENCE_TIMEOUT`, a `GroupSummary` that names its own leader in `to`,
whatever its sender, a member of its replica or not, the latest one per
leader, as P-MEET-03 does for a member's summary: a later summary of that
leader that names another leader in `to`, or none, takes it out. During a
part of a merge it keeps none aside, a part decided for its own leader's
branch included (P-KEPTFOLLOWER-05). It decides
on it only as a pair with its own leader's latest summary, which names that summary's
leader in `to` (P-PAIR-04), so a summary from a device that its leader did
not take as partner gains nothing. Keeping it aside makes no two groups
meet: from a sender that is no member, the follower sends no `GroupSeen` on
it (P-MEET-06), its leader having received the same summary (P-SUMMARY-01,
P-PAIR-12). So a follower of the leader with the larger identifier, whose
leader takes the summary of a leader admitted in the other group during the
split, decides with it, and is told SC-28's `actionsDiscarded` for its
actions discarded, rather than reaching the kept leader by an election and
a resync ([Choices](#choices-and-the-options-not-taken)).

### Epoch filter

**P-FILTER-01.** Messages that only a leader sends (`Entry`, and `Entries`,
`Snapshot` sent by a leader, `EpochStarted`, `Welcome`, `ActionRefused`) are
dropped when their envelope's `e` is lower than the receiver's epoch
(SC-20).

**P-FILTER-02.** Messages from followers are never dropped for their `e`: a
proposal sent just before a failover still reaches the new leader (DR-03).

**P-FILTER-03.** An `ActionRefused` from the leader it follows whose
envelope's `e` is above the receiver's epoch is dropped too: a leader that
resumed after a reload refuses in an epoch that the receiver does not
follow, for example with `paused`, alone under the app's minimum
([A leader that resumed](#a-leader-that-resumed)). The receiver's proposal
stays pending, and goes to the leader it follows next, as at any change of
leader (DR-03); otherwise it would be forgotten, on no device. Entries of
that epoch wait in the same way (P-ORDER-08).

### Former leader

**P-FORMER-01.** A leader that comes back after others elected a new one leads a
group of its own, which counts only itself and the participants that still
follow it: its `Heartbeat` shows a live leader that is not the other group's, so
the two groups meet as above, and the [merge](#linking-groups-again) decides
(D-15). When the group that elected the new leader is larger, as in SC-20, its
branch is kept: the former leader receives `EpochStarted` and a `Snapshot`, and
the entries it numbered after the fork point are discarded. This rule takes
precedence over resync: `ResyncRequest` repairs the log of a participant that
follows the leader in its epoch, by a `Snapshot` when that log diverged; it
never replaces a merge, so a former leader or a participant of another group
goes through [Linking groups again](#linking-groups-again).

### A leader that resumed

**P-RESUME-01.** A device that resumes after a page reload leads an epoch of
its own, above its saved one ([Linking groups again](#step-1-summaries),
step 1), and its messages say so: its `Heartbeat`, whose `leader` is itself,
its `EpochStarted`, its `GroupSummary` and its `JoinRequest`'s `group`, all
in that higher epoch. Its followers may still follow it in its saved epoch,
when it comes back through a code within their `SILENCE_TIMEOUT`.

**P-RESUME-02.** Removed. Replaced by P-RESUME-04, which ends the
leadership only after one unanswered `ResyncRequest`.

**P-RESUME-03.** A leader drops a `JoinRequest` whose `group` names it in an
older epoch, a follower of its saved epoch that read its code: that follower
ends the leadership at the leader's first message on the new link, and its next `JoinRequest` carries its group as it stands then.

**P-RESUME-04.** A follower that receives such a message from the leader it
follows, in an epoch above its own, with no merge under way on it, first
sends that leader one `ResyncRequest`. If an `EpochStarted` of that leader
that names it answers within `HEARTBEAT_INTERVAL`, as the kept leader of a
merge answers a member that its merge `EpochStarted` names (step 4,
P-KEPTFOLLOWER-01), it follows it, with its `EpochAck`. Otherwise it counts
that leader's leadership of its epoch as ended, as if its silence had timed
out: its election starts, that leader not ranked, as a leader gone, and it
follows no `EpochStarted` of it that does not name it. A resumed device holds
no such `EpochStarted`, and sends the request neither `Entries` nor a
`Snapshot`, since a leader repairs only the log of a participant that
follows it in its epoch ([Former leader](#former-leader)). The request and
its wait cover a follower that ends a live leadership otherwise: its leader's
summary and merge `EpochStarted` both lost, or its undecided part ended by
its timer just before the decision; they do not cover a follower whose
leader's `EpochStarted` after an abandon was lost, which no answer brings:
it elects, leads a group apart and comes back by a merge
([Choices](#choices-and-the-options-not-taken)). Neither the request nor the
wait applies with a merge under way on the follower, where that leader's
higher epoch is the merge's, nor once that merge ended at that leader's
`Heartbeat` in the higher epoch, while the follower asks it for the merge's
`EpochStarted` again (P-KEPTFOLLOWER-01, P-KEPTFOLLOWER-03), nor for an
`EpochStarted` of it that names the follower, which it follows. Without this
rule the follower would read the device as another live leader and tell it
of itself with `GroupSeen`, which the device drops, and the two would stay
apart for good. The election gives the followers a leader of their own, one
of them or each alone, in an epoch above the device's; then the device's
`JoinRequest`, its summary or its `Heartbeat` make the two groups meet, as
for any return (SC-25), and the merge decides by D-15: the group that stayed
keeps the actions that it numbered meanwhile, and the device gets a merge
`Snapshot` unless its branch is kept.

### A member numbered disconnected that never left

**P-NEVERLEFT-01.** Each device counts `SILENCE_TIMEOUT` on its own, so a
leader can number `participant-disconnected` for a member silent a little
longer than `SILENCE_TIMEOUT`, its messages lost on a link that stopped
carrying for a while, while that member never found the leader silent and
kept following it: it starts no epoch of its own, so no merge, and no
`participant-rejoined` would bring it back.

**P-NEVERLEFT-02.** A leader that has caught up, with no merge under way,
and hears a `Heartbeat` from a member that its replica lists disconnected,
whose `leader` is this leader and whose `e` is this leader's epoch, numbers
`participant-rejoined` for it at once, with no summary and no merge, as for
any member that comes back: the others announce it connected again (SC-24),
and it takes the lowest seniority (SC-21). Not for a member that sent
`Leave`.

**P-NEVERLEFT-03.** Removed. Replaced by P-NEVERLEFT-05, which no longer
claims that the member's log holds no branch of its own.

**P-NEVERLEFT-04.** A member that follows another leader, or this leader in
an older epoch, comes back by a merge, as before.

**P-NEVERLEFT-05.** The member applies that entry in order, as any follower:
if its log does not reach the entry before it, a gap or a log that diverged,
it sends `ResyncRequest`, which the leader answers as any member's, its
replica now listing it connected, then applies the entry after the `Entries`
or the `Snapshot` that answer it. A log that diverged is repaired by its
resync. This covers the members that follow this leader in its epoch with
entries of another branch: a device in both summaries of a merge, which
awaits no merge `Snapshot` and is told `actionsLost` when the resync
replaces an action of its own; and a hidden device that followed an
`EpochStarted` at once, its merge `Snapshot` lost, which still awaits that
`Snapshot`: it keeps the entry aside, and its `JOIN_RETRY` `ResyncRequest`
gets a `Snapshot` of the kept leader that it adopts as that merge's, which
tells `actionsDiscarded` (SC-28) when it replaces an action of its own. When
the kept leader dropped that device's merge record as it numbered it
disconnected (P-REPEAT-03), this rule is the only way back.

**P-NEVERLEFT-06.** A leader that has caught up can find its own replica
listing it disconnected: a member numbered disconnected while it kept
following becomes the leader before its leader hears it again (its leader
falls silent, or it is the only one left to lead), or resumes after a page
reload ([A leader that resumed](#a-leader-that-resumed)); or a new leader
catches up from a member's log that holds such an entry for it, the kept
leader of a merge included. No other member's `Heartbeat` repairs that, and
its group would never show it connected. Once caught up, it numbers
`participant-rejoined` for itself, with its kept `realAddress`, as for any
member that never left (P-NEVERLEFT-02): the first entry of its upkeep,
before its `participant-left` and `participant-disconnected` entries
(P-CATCH-07); a merge's kept leader numbers it after the merge's own entries
and `Snapshot`s ([Linking groups again](#step-4-kept-leader), step 4). As
for any member that comes back, it moves to the end of the member list, so
it takes the lowest seniority (SC-21).

## Catching up

**P-CATCH-01.** A new leader numbers nothing before it has the longest log
of its group:

1. **P-CATCH-02.** It waits for an `EpochAck` from every participant of its
   own group named in `members`, for at most `ELECTION_WAIT`. An `EpochAck`
   that arrives after that wait changes no source: the longer log of its
   sender, if any, is cut back by resync, as that of a source given up.
2. **P-CATCH-03.** It picks, among the acknowledgements of the members still
   heard, the one with the highest `(lastEntryEpoch, lastSequence)`, if it comes
   after its own last entry; otherwise it has caught up. A source is only a
   member that followed this device's own branch before the last merge it
   followed: while that merge's kept leader has not shown that it caught up in
   the merge's epoch, by a `Heartbeat` whose last entry is in that epoch, the
   members that the merge's `EpochStarted` names and that its own leader's
   summary does not list hold another branch, and their acknowledgements are
   never a source. A device that adopts a later merge's `Snapshot` holds that
   merge's kept branch: no member stays excluded from then on, its former
   leader's `Heartbeat` heard or not. A device that joins a later merge's
   kept branch without its `Snapshot` (in both summaries, or repaired by a
   resync) keeps the earlier exclusion until that `Heartbeat`, as before. No election thus compares logs across
   branches: only a merge decides between them, by D-15.
3. **P-CATCH-04.** It sends that participant, its source, `EntriesRequest` with
   its own last entry. The source answers with `Entries`, the next page after
   that entry, when its log holds it; otherwise, its log starting at a later
   snapshot point or the new leader's last entries having diverged from it, with
   a `Snapshot`, which the new leader adopts. The new leader sends the entries
   it receives as `Entry` to everyone: they were validated by the old leader and
   may already be applied somewhere. It asks for the next page until it has the
   source's last entry. It sends its request again when its route to the source
   changes, a link that opens, closes, becomes quiet or carries again
   ([Relays](#relays)), but `ENTRIES_WAIT` counts from its first request for
   each page, so that route changes do not extend it. A source that no route
   reaches is given up at once, and one that sends no answer within
   `ENTRIES_WAIT` is given up too: the new leader goes back to step 2 without
   it, and goes on with the log it has when no member is left. The entries that
   only a source given up on holds are then lost: at the leader's next
   `Heartbeat`, whose last entry comes before their holder's own, or its next
   entry, their holder finds that its log went further or diverged, and the
   `Snapshot` that answers its `ResyncRequest` replaces them, telling it if they
   held an action of its own ([Ordering, duplicates and
   loss](#ordering-duplicates-and-loss), `Snapshot`).
4. **P-CATCH-05.** It then numbers new entries in its epoch. After a
   `Snapshot` it has no entries to send: the members whose logs it does not
   extend resync.

**P-CATCH-06.** Until it has caught up, a new leader keeps aside, in the
order they arrive, the `ProposeAction` and `JoinRequest` messages that reach
it, resends included, and its own proposals; a `GroupSummary` is not kept
aside: the merge starts at once, and the kept leader catches up again in its
higher epoch.

**P-CATCH-07.** Once caught up, it numbers `participant-rejoined` for itself
if its replica lists it disconnected (P-NEVERLEFT-06), removes the members
that sent `Leave` (`participant-left`), numbers `participant-disconnected`
for each member already silent, then handles the messages kept aside in
their order, its own kept proposals first: a leader cut off from every
other, as the leader of its group of one, thus finds its app paused before
its own kept proposals (D-16), and keeps them pending (`ProposeAction`).

**P-CATCH-08.** The repeat check comes first (DR-03): an action that the old
leader numbered and that reached only a participant with a longer log is
then in the new leader's log, and is not numbered twice.

**P-CATCH-09.** After a merge, the kept leader catches up from its own group
only, the members of its own summary, before it numbers the merge's entries: the
participants of the discarded branch, a former leader among them ([Former
leader](#former-leader)), receive a `Snapshot` once it has caught up ([Linking
groups again](#step-4-kept-leader), step 4), and their `EpochAck` only confirms
that they follow. Meanwhile it drops their `JoinRequest` and `ResyncRequest`
messages, which their timers send again, rather than keep them aside.

## Relays

- **P-RELAY-01.** A participant's routes come from the `LinkState` messages
  it received: it sends to a participant through its direct link if it has
  one that is not quiet, otherwise through the shortest path of links, at
  most two relays for eight participants; between paths of equal length,
  through the relay with the highest seniority (IN-04, SC-09); a participant
  that is not in the membership list yet, such as a newcomer before its
  `participant-joined` entry, ranks after the members, the smaller
  identifier first.

  **P-RELAY-02.** Every participant computes the same route from the same
  membership list and link states.

- **P-RELAY-03.** A relay forwards a message whose `to` names another
  participant, unchanged: a `ProposeAction` or a `GroupSeen` to the leader,
  for example.

  **P-RELAY-04.** A message to everyone, one with no `to` whose type the
  [Messages](#messages) table sends to everyone it reaches (`LinkState`,
  `Heartbeat`, `Away`, `Back`, `EpochStarted`, `Entry`, `GroupSummary`,
  `Leave`), is forwarded once to each link whose participant has no direct
  link with the sender; the message identifier drops the copies.

  **P-RELAY-05.** A `JoinRequest`, a newcomer's or a returning
  participant's, which has no `to` until its QR handshake participant
  forwards it to the leader, is never relayed to everyone.

- **P-RELAY-06.** A member reached through a relay is connected:
  `participant-disconnected` counts relayed messages.
- **P-RELAY-07.** A device that finds a member silent, nothing from it by any
  route for `SILENCE_TIMEOUT`, forgets the links that member told, as if its
  `LinkState` listed none, until a new `LinkState` from it arrives: the relays
  then pass that member's messages to everyone on to each participant they have
  a link with, and no route goes through it. Its `LinkState` from before still
  names the links that stopped carrying messages: after a split, a follower
  whose link to the other group carries messages again, while its leader's do
  not, would take that leader's direct links for open and pass none of its
  messages, its `GroupSummary` included, to its own group, so that the two
  groups never merge ([Choices](#choices-and-the-options-not-taken)).

- **P-RELAY-08.** A direct link to a member that is not away is quiet once
  nothing arrived on it for `LINK_SILENCE`, until a message arrives on it
  again.

  **P-RELAY-09.** A device leaves its quiet links out of its `LinkState`,
  which it sends again when a link becomes quiet or carries a message again,
  and out of its own routes; it keeps them open and still sends on them its
  messages to everyone.

  **P-RELAY-10.** A link that stops carrying messages without closing leaves
  both ends hearing nothing on it, so neither tells it: the relays then pass
  the messages to everyone across it, and routes to one go around it, before
  `SILENCE_TIMEOUT` makes either end silent for the other.

  **P-RELAY-11.** A link that carries messages again, after a short network
  outage, is told and used again, as links that stay open through one are
  (spike H-06). It is a link change, as a new link is: both its ends send
  their `LinkState` again, the end on which it was quiet when a message
  arrives on it, and the other end when that `LinkState`, arriving on the
  link, names it again while the peer's previous one did not; the routes
  over it change as for a new link, with what a route change does (resending
  a pending proposal, a new leader's request to its source). So each group
  of a split learns the other end's links, relayed to everyone it reaches,
  whichever end found the link carrying first.

  **P-RELAY-12.** A link that carries messages one way only stays told by
  the end that still receives: the relays then carry nothing to the end that
  receives nothing, which finds the other silent after `SILENCE_TIMEOUT`, as
  before this rule, until the transport closes the link.

  **P-RELAY-13.** The count starts again when the member at the other end
  becomes a member or comes back from away, so that such a link is not quiet
  at once.

  **P-RELAY-14.** A quiet link is still a link: it starts no forwarded
  handshake.

## Linking groups again

**P-SPLIT-01.** A network split leaves groups that each go on with their own
leader (SC-27). They are linked again when a participant of one group comes
back through a reconnection with a participant of the other, or when their
links are found to have stayed open (SC-28):

### Step 1: Summaries

**P-SUMMARY-01.** Each leader sends the `GroupSummary` of its group, counted
before the link, to both groups, naming in `to` the other leader, its
partner in this merge (pairs below).

**P-SUMMARY-02.** A leader starts this step on a returning participant's
`JoinRequest`, on a follower's `GroupSeen`, or on a message that shows it
another live leader, another leader's `GroupSummary` included ([Two groups
meet](#two-groups-meet)), under the rules of pairs below.

**P-SUMMARY-03.** A returning participant's `JoinRequest` carries its
group's summary, and its replica stays as it is until the merge decides; a
participant returning alone is a group of one.

**P-SUMMARY-04.** A participant that still follows a leader can read a code
too, "Read a code" being in the Session menu whenever a participant is
disconnected: its summary is its view of that leader's group, whose
`members` hold that leader ([Group summary](#group-summary)).

**P-SUMMARY-05.** A leader that receives a `JoinRequest` whose `group` names
itself in its own epoch sees its own group in it: it starts no merge,
refuses nothing, and answers with its own summary, which names no partner in
`to`; the returner ends its merge on that answer only, a summary of the
leader it follows, in its epoch, with no `to`: nothing to merge. Its
`JOIN_RETRY` stops and its QR handshake screens end, with nothing to
announce, since it was never disconnected.

**P-SUMMARY-06.** A returner that read the other group's code receives its
own leader's summary too, with a `to` naming the other leader: a real merge,
in which it takes its part as any follower does (pairs below); its
`JOIN_RETRY` and QR handshake screens end at that merge's outcome.

**P-SUMMARY-07.** A device that resumes after a page reload starts an epoch
of its own, higher than its saved one, as the leader of its group of one,
before it numbers anything or sends a summary, and its followers that still
follow it in its saved epoch end that leadership at its first message in its
new epoch ([Epochs and leaders](#a-leader-that-resumed), A leader that
resumed): each leader then numbers a sequence number once per entry epoch,
even when the last save before the reload was lost, and its summary never
names the leader and epoch of the group it returns to, which would tie on
every criterion of D-15. Its epoch, higher than that of the device that
stayed, does not by itself keep its branch: D-15 ranks the last action entry
before the epoch (step 2), so the actions that the device that stayed
numbered meanwhile are kept.

**P-SUMMARY-08.** A leader handles one merge at a time and refuses another
`JoinRequest` with `busy` meanwhile; while it has not decided yet, it drops
that merge when its partner shows no progress, so that it refuses no later
returner for good and no summary waits for good: `SILENCE_TIMEOUT` after it
sent its own summary, unless evidence of its partner has come, then
`SILENCE_TIMEOUT` after the last such evidence.

**P-SUMMARY-09.** Only the partner counts (pairs below): its summary naming
this leader in `to`, or its `Heartbeat` naming this leader in `merging`.
Neither the presence of a participant, which may follow this leader by now,
nor another leader's `Heartbeat`, nor a `Heartbeat` of the partner that
names another leader or no partner keeps the merge. So a partner that
vanishes, stops leading, merges with another group, or never takes this
summary (lost on a relay's link that closes, or dropped while the partner's
own merge ran, its catching up as kept leader included) frees the leader,
which starts again while the groups still meet, with a new summary.

**P-SUMMARY-10.** A `GroupSeen` that comes out of date, about a leader that
follows this one meanwhile or a summary already merged, thus starts no merge
that lasts.

**P-SUMMARY-11.** A `GroupSeen` counts as hearing the leader that it names,
so the rule of pairs for groups that meet without a `JoinRequest` applies to
it: that leader counts among the live leaders that the receiver hears, and
the receiver starts a merge only as that rule says.

**P-SUMMARY-12.** A merge that a returner's view of another leader's group
started follows the same rule, its drop timer started with its own summary:
`SILENCE_TIMEOUT` later without evidence of the leader that the view names,
it is dropped, since the returner's presence is no evidence. Such a returner
keeps its `JOIN_RETRY` until the merge's outcome, so that, the merge
dropped, its next `JoinRequest` carries its group as it stands then, its own
summary if it leads by then.

**P-SUMMARY-13.** A merge that a returner leading its group started has its pair
at once (pairs below) and decides. Once decided against its own branch, it
follows step 4's rule for a kept leader that vanishes instead.

**P-SUMMARY-14.** A leader can read the code of a participant that follows
it: its `JoinRequest`'s `group` then names that leader itself in its own
epoch. The follower, receiving a `JoinRequest` from the leader it follows
whose `group` names that leader in that leader's epoch, does not forward it
to that leader: it answers on the link with a `GroupSummary` in that
leader's epoch whose `members` are that leader and itself, with no `to`.
The leader ends the merge that its read started, still undecided and with
no partner, on that answer only: a summary from a member that it lists,
connected or not, naming the leader itself in its own epoch, with no `to`,
whose `members` hold the sender: nothing to merge. Its `JOIN_RETRY` stops and its
QR handshake screens end, with nothing to announce, as P-SUMMARY-05 says for
the opposite roles. A kept leader that read the code of a member of its
merge's other group sends its `JoinRequest` once that merge has ended
(P-KEPTLEADER-08), when that member follows it: the same answer ends its
handshake. Without this rule the follower forwarded the `JoinRequest` back
to its leader, and the leader's handshake stayed on its screens, its
`JoinRequest` sent again after each `JOIN_RETRY`.

**P-SUMMARY-15.** A device whose QR handshake, started as a returner, comes to
send its `JoinRequest`, at the link's opening or again at `JOIN_RETRY`, while
it has a merge under way that is not its own return and that is undecided, its
own as a leader or its part as a follower or its part decided for its own
leader's branch, drops that merge, told nothing, and starts its return: the
`JoinRequest` carries the summary of its group as it stands. The partner's
merge ends on its own (P-SUMMARY-08, P-KEPTFOLLOWER-04), and the groups meet
again as any once the return has reached its outcome. A kept leader's merge
(P-KEPTLEADER-08), and a part decided against its own branch or one in which
it is in both summaries (P-SUMMARY-16), are not dropped so. Waiting for such a
merge would hold the returner's `JoinRequest` for up to `SILENCE_TIMEOUT` for
a merge that its own return may replace anyway.

**P-SUMMARY-16.** A device decided against its own branch, still without its
merge `Snapshot`, or in both summaries, still without its kept leader's
`EpochStarted` naming it (P-BOTH-02), in a merge that is not its own return,
whose QR handshake started before the decision comes to send its
`JoinRequest`, at the link's opening or again at `JOIN_RETRY`, keeps its
merge: the `JoinRequest` waits, sent at the first `JOIN_RETRY` after the merge
has ended, by its merge `Snapshot`, by that `EpochStarted`, or by an abandon
(P-VANISH-01, P-VANISH-10 to P-VANISH-12), with the summary of its group as it
stands then. An abandon meanwhile tells what it tells without a handshake
(`notLinkedAgain` at its kept leader's silence, for instance), and the
handshake's screens stay until that `JoinRequest`'s outcome; the kept leader's
`EpochStarted` naming it in `refused` makes it leave, as always. A returner
whose own return is decided against its branch sends the same summary again
(P-SUMMARY-06, P-SUMMARY-12). A new QR handshake still abandons the merge
(P-NEWQR-01): only a step of a handshake already under way waits. Without this
rule the `JoinRequest` ended the merge with no abandon, and the device kept
its kept leader's entries aside, its proposals unsent, for good.

**P-SUMMARY-17.** A leader counts an `EpochAck` that a member of its replica
sends in the leader's own epoch as that member's `Heartbeat` naming it in that
epoch, for what a member's latest `Heartbeat` tells in linking groups again
(the members of its summary, P-PAIR-10 to P-PAIR-12, P-MEET-02 and
P-VANISH-11), not as the `Heartbeat` that readmits a member (P-NEVERLEFT-02),
until the member's next `Heartbeat`, unless it already holds one from that
member of that epoch or a later one. So a follower that has just followed a
merge's `EpochStarted`, its last `Heartbeat` still naming the leader of its
former group, itself included when it led a group of one, is in its new
leader's next summary: it is not left out as a member whose `Heartbeat` names
another leader, which would put it in neither summary of the next merge
(P-BOTH-03), leading a group of one, at the cost of one more merge.

#### Pairs

**P-PAIR-01.** A merge joins two groups, never more: links that stay open
through a Wi-Fi outage can bring back three groups or more at once, groups
of one included, and they merge pair by pair.

**P-PAIR-02.** A leader that starts this step takes as its partner the other
leader that started it: the leader that the returner's `group` names (the
returner itself when it leads its group of one), the leader that `GroupSeen`
names, the `leader` of the `Heartbeat`, the sender of the `EpochStarted`, or the
`leader` of the `GroupSummary` that named it. Its summary names that partner in
`to`, and its `Heartbeat` names it in `merging` until the merge ends or is
dropped, the decision and its catching up as kept leader included, so that its
followers never read a decided merge as a dropped one.

**P-PAIR-03.** Two summaries form a pair when each names the other's leader
in `to`, or, for a returner that leads its group, when one is the summary
that its `JoinRequest` carries, which names no partner, and the other names
the returner in `to`; a summary that a returner sends of the group of a
leader that it still follows is only its view, and pairs with nothing: the
leader that it reached names that leader in `to`, which answers with its own
summary.

**P-PAIR-04.** Every device decides only on a pair: a leader on its own
summary and its partner's, a follower on its own leader's latest summary and
the summary of the leader that it names, kept aside for that.

**P-PAIR-05.** Removed. Replaced by P-PAIR-10, the one definition of the
live leaders that a leader hears, and P-PAIR-11, the rule of who starts.

**P-PAIR-06.** Every other leader starts nothing: it waits for a summary
that names it in `to`, and, with no merge under way, starts its part of the
merge on it, that summary's leader as its partner.

**P-PAIR-07.** A merge thus starts only from a smaller identifier toward a
larger one, so that no leaders can wait on each other in a ring, and once
every leader hears the same live leaders, only the two smallest merge, and
the kept one of them, the smallest left, starts the next merge
([Choices](#choices-and-the-options-not-taken)).

**P-PAIR-08.** A leader drops a summary that names another leader in `to`.
During a merge, a leader drops the summary of a third leader.

**P-PAIR-09.** A leader whose partner's summary, or `Heartbeat`, names
another partner is unpaired: it drops its merge, and starts one again once
the groups still meet, under the same rules.

**P-PAIR-10.** The live leaders that a leader hears are the devices other
than itself, not away in its view and that have not sent `Leave`, that what
it heard shows leading, each for as long as something of it, or naming it,
was heard within `SILENCE_TIMEOUT`: each member of its replica whose latest
`Heartbeat`, heard within `SILENCE_TIMEOUT`, names itself as its leader;
each leader that the latest `Heartbeat` of a member that it hears, heard
within `SILENCE_TIMEOUT`, names as that member's leader, a member of its
replica or not (the case of two groups that meet through a follower), while
a message of that leader itself, by any route, its summary included, was
also heard within `SILENCE_TIMEOUT`, since a member's `Heartbeat` goes on naming a leader that
vanished until that member follows another; each member that an
`EpochStarted` or a `GroupSummary` heard within `SILENCE_TIMEOUT` shows
leading; and each leader that a `GroupSeen` names, for `SILENCE_TIMEOUT` +
`HEARTBEAT_INTERVAL` after the latest `GroupSeen` naming it, a little over
`SILENCE_TIMEOUT` since a follower repeats it every `SILENCE_TIMEOUT`
(P-MEET-02), unless a source above keeps it longer. So a leader named by a
`GroupSeen` once and never again, gone or never heard directly, leaves the
list. A device also leaves the list when a later `Heartbeat` of it names
another leader, and the leader of a summary still in the receiver's records of a merge (step 4) is not in it,
since it follows the kept leader by now. Two groups meet (P-MEET-01), the
rule of pairs (P-PAIR-11), `GroupSeen` (P-SUMMARY-11) and the summaries that
a leader takes from a sender that is no member (P-PAIR-12) use this one
list.

**P-PAIR-11.** When groups meet without a `JoinRequest`, their merges run one
after another toward one group: a leader starts a merge only when its own
identifier is smaller than that of every live leader that it hears
(P-PAIR-10), and then only with the smallest of them, its partner, once that
leader's last `Heartbeat` that it heard, if any, names no partner in
`merging`: while that leader is in another merge, it waits for that merge to
end, and takes no other partner meanwhile. P-PAIR-14 says when these waits
end.

**P-PAIR-12.** A leader with no merge under way starts its part of the merge
on a summary that names it in `to` (P-PAIR-06) when the summary's sender is a
member of its replica, or is named as their leader by the latest `Heartbeat`
of a member that it hears, the same evidence that makes it count that leader
among the live leaders that it hears (P-PAIR-10), the summary itself being
a message of that leader. So a leader admitted in the
other group during the split, which the receiver's replica does not hold,
can start a merge toward a larger identifier: the leader that knows of it
only through a follower's `Heartbeat` has the larger identifier and waits to
be named ([Choices](#choices-and-the-options-not-taken)). A summary that
names it, from a sender that is neither, is dropped (P-MEET-06), and so is
one that P-PAIR-13 sets aside. Its followers keep that summary aside for their
own part (P-MEET-07).

**P-PAIR-13.** A leader with no merge under way starts no merge on a summary
that names it in `to` when its records of a merge that it kept (A repeat or a
new return) hold a summary of the same leader in the same epoch that lists
other members, unless a `Heartbeat` of that leader, naming itself, heard since
the record was made, is in that epoch. Without that `Heartbeat`, that leader
has probably decided the merge on another pair of summaries, its own of that
epoch with other members, and may have kept its own branch too: starting a
merge on its summary would compare the receiver's summary of its new epoch
with that leader's older one and keep the receiver's branch again, and so
would that leader on its side, so that two leaders that each kept their own
branch of one merge merge again at once, again and again, without end. A
leader's summaries of one epoch list different members when a member is
readmitted, falls silent or has its `EpochAck` counted between two of them
(P-NEVERLEFT-02, P-SUMMARY-17). With that `Heartbeat`, that leader has not
left the epoch, so decided no merge of its own on it: the merge's messages to
it were lost, and its summary starts a merge as P-PAIR-12 says. The record
goes as A repeat or a new return says; a summary of that leader in a later
epoch starts a merge as any (P-PAIR-10 to P-PAIR-12), and so does one of that
leader and epoch that lists the same members as the one merged.

**P-PAIR-14.** The waits of P-PAIR-11 end when the smallest leader starts a
merge that reaches its partner, or leaves the list (P-PAIR-10). A link that
carries only one way can withhold both: a smallest leader that hears nothing
of the waiting leader's group, while a follower of that group hears it, starts
no merge with it, and the waiting leader, with every leader whose smallest it
is too, merges with nobody; a smallest leader that keeps a partner on its list
by a `GroupSeen` alone waits on that partner's last `Heartbeat` that it heard,
which may name a merge long over, or sends its summary over that one-way link,
where it is lost. These waits last as long as that link carries. The transport
ends such a link, WebRTC stopping sending on it 30 s after its last consent
check succeeded (see Choices, A quiet link is left out of the mesh and kept
open); the leader it told of then leaves the list, or the summary takes
another route, and the merges go on.

#### A follower's undecided merge

**P-UNDECIDED-01.** A follower starts its part of a merge on its own leader's
summary. Until the decision it keeps the latest summary of each leader, a later
one replacing the earlier, so that it decides on the summary that its leader
last sent, with the same `members` as its leader. It ends its part undecided
when its leader's `Heartbeat` names no partner in `merging`, its leader having
dropped the merge, unless that `Heartbeat` is in an epoch above those of the
summaries it holds, a merge that kept its leader's branch (step 4, A follower
of the kept group), or `SILENCE_TIMEOUT` after its leader's latest summary
without the partner's: it then sends `GroupSeen` again and offers its forwarded
handshakes as with no merge under way. It also ends when the follower no longer
follows its leader, with nothing told (P-KEPTFOLLOWER-02). A part decided for
its own leader's branch ends at its leader's dropping of the merge too
(P-KEPTFOLLOWER-04), and is replaced by its leader's later summary naming
another leader (P-KEPTFOLLOWER-05).

### Step 2: Decision

**P-DECIDE-01.** Every device applies `chooseKeptBranch` to the two
summaries of a pair (D-15): the group with more participants (more
`members`), then the later last action entry (`lastAction`: higher epoch
number, then higher sequence number; a group with none comes last), then the
higher epoch, then the leader with the smaller identifier.

**P-DECIDE-02.** The last action ranks before the epoch, so that an epoch in
which only a group of one's membership entries were numbered, a reload's own
among them, never discards the actions that the other group numbered since
the fork.

### Step 3: Fork point

**P-FORK-01.** From the two epoch histories, every device finds the fork
point: the last sequence number, at most each log's last, that both
histories cover and give the same entry epoch, number and leader; a history
covers the sequence numbers from its first start's `from` to its log's last,
and gives each the entry epoch of the last start at or before it. When both
histories end in the same entry epoch, it is the shorter log's last sequence
number.

**P-FORK-02.** Two logs that give one sequence number the same entry epoch
hold the same entries up to it (log matching,
[Choices](#choices-and-the-options-not-taken)).

**P-FORK-03.** Removed. Replaced by P-FORK-04, histories being bounded by
their count (P-LOG-05).

**P-FORK-04.** Histories keep their latest `MAX_HISTORY` starts ([Log and
history bounds](#log-and-history-bounds), P-LOG-05), so the fork can come
before what one of them covers: when no sequence number that both cover has
the same entry epoch, the fork point is 0, and every entry of the receiving
device's log counts as replaced (step 5). That is exact when the device's own
history starts after the fork, so that its whole log comes after it. It
over-counts only when the kept branch's history no longer reaches the fork,
that branch having started `MAX_HISTORY` entry epochs or more since it, while
the device's log still reaches before it: the device may then be told that its
actions were discarded, and drop its proposals not yet numbered, when the
action entries that it counts before the fork are in the kept branch too
([Choices](#choices-and-the-options-not-taken)). A `Snapshot` that the kept
leader adopted after the fork does not cause it, since the history that it
took with that `Snapshot` keeps the starts before it (P-LOG-06).

### Step 4: Kept leader

**P-KEPTLEADER-01.** The leader of the kept branch starts an epoch one above the
highest epoch that it knows, those of both summaries and any that a message
showed it, not more, so that merges one after another raise the epoch by one
each, and sends `EpochStarted` to both groups; it names the `members` of both
summaries, each once (a participant in both lists counts in its own only,
below), but not those over the app's maximum (below). It then catches up from
its own group first, as any new leader ([Catching up](#catching-up)): a follower
of its own group may hold entries that it does not, when the merge came while it
was catching up.

**P-KEPTLEADER-02.** The merge stays under way until it has caught up: it numbers
nothing for the merge and sends no merge `Snapshot` before; it drops a
`JoinRequest` or a `ResyncRequest` from a participant of the other group,
whose `JOIN_RETRY` or resync timer sends it again, and refuses another
returner with `busy`.

**P-KEPTLEADER-03.** Once caught up, it numbers `participant-rejoined` for each
participant that the other summary's `members` lists and that its replica holds,
in that order, the other group's seniority; then `participant-left` for each
member named in the other summary's `left`, so that the places that the
newcomers take are counted after those departures, as at the decision (Over the
maximum, below); then `participant-joined` for each one that its replica does
not hold, a member admitted in the other group during the split, in the same
order, with the display name and `realAddress` that the summary gives, so that
it comes last in seniority; a display name of the default form, "Participant n",
that a member of the merged group already uses gets a new default, as a newcomer
without a name does (SC-05), so that two members never show the same default
name; a chosen name stays as chosen, as two newcomers may choose the same one.
It sends a `Snapshot` to each of those participants and keeps its record of each
(below); then it does what any leader does once caught up.

**P-KEPTLEADER-04.** From the decision to that `Snapshot`, a participant of the
other group keeps the kept leader's entries aside and sends no
`ResyncRequest`: the first `Snapshot` from the kept leader in the merge's
epoch is the merge's (`adoptAfterMerge`), and the kept leader answers no
`ResyncRequest` from a participant that it still owes a merge `Snapshot`.

**P-KEPTLEADER-05.** A participant still without its merge `Snapshot` `JOIN_RETRY`
after the decision, one lost on a link that closed for example, sends
`ResyncRequest`, again after each such wait unless its kept leader's latest
`Heartbeat` then names it in `merging`, which abandons the merge (P-VANISH-12),
and adopts the `Snapshot` that answers it as the merge's; the kept leader answers once its first merge
`Snapshot` to that participant has gone.

**P-KEPTLEADER-06.** A returner's QR handshake screens end at the merge's outcome:
that `Snapshot`, or its own `EpochStarted` when its branch is kept.

**P-KEPTLEADER-07.** A kept leader whose merge is still under way, while it
catches up (P-KEPTLEADER-02), that follows the `EpochStarted` of another
participant, its own page hidden for example (P-ELECT-05), abandons the
merge: it forgets the summaries, the decision and the participants that its
`EpochStarted` refused, keeps no record of the merge, numbers nothing for it,
and is told nothing, no outcome having been shown to it; then it follows that
leader as any follower. Its `Heartbeat`, which names that leader from then
on, makes the participants of the other group abandon the merge
(P-VANISH-10), and starts the election of the followers of its own group that
followed its merge `EpochStarted`, as any `Heartbeat` of their leader naming
another leader in a newer epoch does (P-ELECT-04).

**P-KEPTLEADER-08.** A kept leader whose merge is still under way that starts
a QR handshake as a returner (P-SUMMARY-04) keeps its merge: the handshake
neither ends it nor starts another. Its `JoinRequest` waits for the end of the
merge: its QR handshake sends it at `JOIN_RETRY`, again after each such wait,
and the first one sent once the merge has ended carries the summary of the
device's group as it stands then. The end of that merge ends none of the
handshake's screens, the merge not being the handshake's: they end at that
`JoinRequest`'s outcome, a merge's or P-SUMMARY-14's answer.

#### Members in both summaries or in neither

**P-BOTH-01.** Each summary is what its leader knows at one instant, so a
participant that changed leader just before, in the election race of an
epoch number for example, can be in both lists, and one that its leader did
not reach can be in neither. D-15 counts each list as given, which every
device reads the same.

**P-BOTH-02.** After the decision, a participant in both counts in the kept
leader's own list only: the kept leader takes it out of the other summary's
`members` before it numbers, sends and records, so that it gets no
`participant-rejoined`, no merge `Snapshot` and no record, and it names it once
in `EpochStarted`; it takes no such participant as its source while it catches
up, since its log may hold the other branch. That device applies the decision as
a member of the kept group, whatever leader it followed: it follows the
`EpochStarted`, awaits no merge `Snapshot`, and resync repairs its log if it
diverged. Still without that `EpochStarted` `JOIN_RETRY` after the decision,
lost while the kept leader stays heard for example, it sends `ResyncRequest` to
the kept leader, again after each such wait, as a participant of the other group
does; the kept leader answers a member that its merge `EpochStarted` names,
whose `ResyncRequest` comes in an epoch below that one, with that `EpochStarted`
again, `to` set to that member, as for a member refused (Over the maximum,
below), so that no single message must arrive. A participant of the other group
with a record gets its merge `Snapshot` first, which brings the epoch too.

**P-BOTH-03.** A device in neither list of a decided merge treats itself as
disconnected: it awaits no merge `Snapshot`, drops the summaries, and starts
an epoch of its own at once, above the merge's, as the leader of its group
of one; it comes back by the return path, a new merge, which Two groups meet
starts while it hears the kept group, or a QR handshake.

#### Over the maximum

**P-MAX-01.** A disconnected participant keeps its place (SC-12, SC-26), so
the merged group can exceed the app's maximum only when both groups admitted
newcomers during the split (D-15, made precise on 2026-12-22).

**P-MAX-02.** At the decision, before its `EpochStarted`, the kept leader
counts the places once the other summary's `left` is applied: the members of
its replica, less those that the other summary's `left` names, plus the
members to be joined.

**P-MAX-03.** When they exceed the app's maximum, the newest members to be
joined that do not fit, the last ones in the other summary's `members`
first, are refused; the domain says which (`Session.mergeAdmission`).

**P-MAX-04.** The kept leader names them in its `EpochStarted`'s `refused`,
neither in its `members` nor in any entry, and keeps them with its records
of the merge (below): a `ResyncRequest` or a `JoinRequest` from one of them
gets that `EpochStarted` again, with `to` set to that participant, so that
no single message must arrive.

**P-MAX-05.** A device accepts `refused` only from the kept leader of the
merge that it decided, in an `EpochStarted` whose epoch is above both
summaries'.

**P-MAX-06.** Until it sees itself refused there, a refused device waits as
any participant of the other group, and abandons the merge with them if the
kept leader vanishes, keeping its own log.

**P-MAX-07.** Once it sees itself refused, it sends `Leave` to everyone it
reaches, so that the others of its group remove it even if they abandon the
merge later, forgets the session as after a `Leave`, closes its links
`LEAVE_GRACE` later (SC-29), and shows the failure `fullAfterMerge`: the
session became full when the groups were linked again, and what it did there
was discarded (SC-28).

#### A repeat or a new return

**P-REPEAT-01.** The kept leader keeps a record of each participant of the
other group that it merged in: the other group's summary that it merged, and
its own that it sent; and of each participant that it refused over the
maximum, until its `Leave` arrives or it is silent.

**P-REPEAT-02.** A later `JoinRequest` of that participant is a repeat of
the merge, its `GroupSummary` or its merge `Snapshot` lost, only when its
`group` has the epoch, the leader and the last sequence number
(`lastSequence`) of the summary merged: the kept leader then sends its own
summary and its `Snapshot` again. Any other `JoinRequest` of it, a new
return after a new disconnection for example, starts a new merge.

**P-REPEAT-03.** The kept leader drops that record once the participant has
adopted its merge `Snapshot`: a `Heartbeat` of that participant whose last
entry is in the merge's entry epoch or a later one of the kept leader's log,
which only that `Snapshot` and the entries after it can give; or once the
participant is numbered disconnected. A `Heartbeat` that only names the kept
leader is not enough, since a participant of the other group follows the
merge's `EpochStarted` before its `Snapshot` arrives.

**P-REPEAT-04.** Until the record goes, the participant's `ResyncRequest`
gets its merge `Snapshot` again; from then on the kept leader answers it as
any follower's.

#### A follower of the kept group

**P-KEPTFOLLOWER-01.** A follower whose own leader's branch is kept ends its part
of the merge at the `EpochStarted` of that leader that it follows, whether or
not it received both summaries, so that it offers its forwarded handshakes again
(step 6). If that `EpochStarted` is lost, on a relay's link that closes for
example, it ends its part of the merge when it hears that leader's `Heartbeat`
in the merge's epoch or a later one, an epoch above those of the summaries it
holds, decided or not, and, still in its older epoch, sends that leader
`ResyncRequest`, as a device in both summaries does (above), again on each later
`Heartbeat` of that leader that still shows it in an epoch above its own, one
request at a time. The leader answers a member that its merge `EpochStarted`
names, from an epoch below it, with that `EpochStarted` again, `to` set to it,
which the follower follows, as from the sender, with its `EpochAck`; its log is
then repaired as any follower's. That `Heartbeat` ends its part this way even
when it names no partner in `merging`, and the rules of a follower's undecided
merge (step 1) and of a leader that resumed ([Epochs and
leaders](#epochs-and-leaders)) do not apply to it, nor to that leader's later
messages until the follower follows that `EpochStarted`, for `JOIN_RETRY` at
most: with none by then, that leader having moved to another epoch that does not
name it, the rule of a leader that resumed applies, and the follower elects, a
group apart that meets that leader's as any.

**P-KEPTFOLLOWER-02.** A follower's part of a merge, undecided or decided
for its own leader's branch, ends as soon as the follower no longer follows
that leader, whatever the cause: when that leader falls silent, is away, is
gone or leaves, its own page hidden or not (a hidden page ranks nobody yet,
P-ELECT-05); when its page becomes visible again with that leader unable to
lead; and when it follows the `EpochStarted` of another leader. A part
decided for its own leader's branch also ends when that leader drops the
merge before deciding it (P-KEPTFOLLOWER-04, P-KEPTFOLLOWER-05). This rule does not cover a part decided for the other leader's branch, against its own
or in both summaries: that part ends at the merge's `EpochStarted`, its
merge `Snapshot` or its abandon (step 4, A kept leader that vanishes,
Members in both summaries or in neither), and an election there would cross
branches (P-ELECT-07). That end says nothing and ends no screen: the device
forgets the summaries and the decision, offers its forwarded handshakes
again as with no merge under way, and is told neither that it is linked
again nor that it could not link again, since the merge reached no outcome
on it. A returner that follows its leader (step 1), whether or not its
leader's summary has come, keeps its QR handshake: its next `JoinRequest`,
at `JOIN_RETRY`, carries the summary of the group it then belongs to, a new
merge. Then the election, or the epoch that it follows, goes on as for any
follower: the members of the kept group start their election and catch up
only from their own branch (P-VANISH-05), and the groups left apart meet
again as any groups (P-VANISH-06). If its election ends by following its
own leader again (P-ELECT-03), an undecided part is taken up again only on
a later summary of its leader (P-UNDECIDED-01); a decided part whose merge
`EpochStarted` was lost is no longer there to send `ResyncRequest`
(P-KEPTFOLLOWER-01): the rule of a leader that resumed applies (P-RESUME-04), its election gives a group apart, and a second merge joins
the groups.

**P-KEPTFOLLOWER-03.** The `JOIN_RETRY` during which a follower of the kept
group asks for the merge's `EpochStarted` again (P-KEPTFOLLOWER-01), and
during which the rule of a leader that resumed does not apply to it
(P-RESUME-04), counts from the leader's `Heartbeat` that ended its part of
the merge.

**P-KEPTFOLLOWER-04.** A part decided for its own leader's branch ends as
the first exit of a follower's undecided part does (P-UNDECIDED-01), with
one case more, a partner other than its own summary's named: when
its leader's `Heartbeat` names no partner in `merging`, or another partner
than the one its leader's summary names, in an epoch not above those of the
summaries it holds, its leader dropped the merge before deciding it, since
a leader that decided to keep its branch is in the merge's epoch at once
(P-KEPTLEADER-01) and names its partner in `merging` until it has caught up
(P-PAIR-02). The follower then ends its part, told nothing, forgets the
summaries and the decision, though the other group's members stay out of
its sources for catching up as after any decision for its own leader's
branch (Catching up), sends
`GroupSeen` again if the groups still
meet and offers its forwarded handshakes as with no merge under way, as an
undecided part does. A `Heartbeat` of that leader in an epoch above the
summaries' ends the part as P-KEPTFOLLOWER-01 says. Without this exit the
part waits for good when its leader's merge ends undecided, which is how a
lost summary ends on the followers of the leader that waited for it
(P-VANISH-11): they would send no `GroupSeen` and offer no forwarded
handshake until their leader's next merge or election.

**P-KEPTFOLLOWER-05.** A part decided for its own leader's branch is
replaced by that leader's later `GroupSummary` naming another leader in
`to`, in an epoch not above the highest of the summaries it holds: its
leader dropped the merge before deciding it, for a merge with that other
leader. The follower forgets the summaries and the decision, told nothing,
and starts its part of the new merge on that summary, as P-UNDECIDED-01
says: it decides once the other leader's summary reaches it. A summary of
that other leader that reached it before, during the decided part, was
dropped and is not kept aside (P-MEET-07 holds with no merge under way
only), so the new part then waits for that leader's next summary or ends
undecided `SILENCE_TIMEOUT` later. With that summary in an epoch above the
follower's own, the rule of a leader that resumed applies to it once the
part has ended (P-RESUME-04), as with no merge under way. A late copy of an
earlier summary of its leader, in the same epoch, cannot be told from a
later one: naming an earlier partner, it replaces the part too, and that
undecided part ends `SILENCE_TIMEOUT` later. Without this rule the summary
is dropped and the part ends only at its leader's next `Heartbeat`
(P-KEPTFOLLOWER-04), so the follower has no part in the new merge until its
leader's next summary.

#### A kept leader that vanishes

**P-VANISH-01.** One rule: a device decided against its own branch, a returner
included, that still has no merge `Snapshot` and has heard nothing from the kept
leader, by any route, for `SILENCE_TIMEOUT` abandons the merge, whether or not
it sent a `ResyncRequest`. This is the moment at which its election would start
if it followed the merge's `EpochStarted`, and the abandon comes first. It
forgets the kept leader and the decision, drops the entries that it kept aside
from that leader, and keeps its own log. Then a leader, or a device that had
followed the merge's `EpochStarted`, leads an epoch of its own at once: never an
election, and never following a member of the kept group, whose `EpochStarted`
it dropped until then ([Following a new epoch](#following-a-new-epoch)). Its
`EpochStarted` names itself and the members that it still hears whose latest
`Heartbeat` names it as their leader: the followers of its own group that never
followed the merge's `EpochStarted`, its own leader's or its kept leader's, or
none for a device that followed another leader before the merge, a group of one.
So no member of the kept group, nor a device that had followed the merge's
`EpochStarted`, follows it.

**P-VANISH-02.** A follower that never followed the merge's `EpochStarted`,
and still follows and hears its own leader, keeps following it and starts
nothing: that leader abandons the merge too and leads an epoch of its own,
whose `EpochStarted` the follower follows; should that `EpochStarted` come
before the follower's own abandon, the follower abandons the merge at it, as
at the kept leader's silence.

**P-VANISH-03.** A follower whose own leader is silent too leads alone, as a
device that had followed the merge's `EpochStarted` does. So a group decided
against its own branch stays one group, and meets the kept group as one.

**P-VANISH-04.** A new epoch is above the merge's: one higher than any epoch
the device knows, and at least two above the higher epoch of the two
summaries, since the merge's epoch is at least one above it and its
`EpochStarted` may never have arrived.

**P-VANISH-05.** The members of the kept group, whose leader fell silent, start
their election as after any silent leader, and catch up only from their own
branch ([Catching up](#catching-up)): their parts of the merge end as their
leader falls silent (P-KEPTFOLLOWER-02).

**P-VANISH-06.** The groups that this leaves then meet, over their open
links, and a merge decides between their branches by D-15, as for any
groups; no election compares logs across branches, which would keep the
longer log rather than the branch that D-15 keeps.

**P-VANISH-07.** Until then the device starts no election at all
([Election](#election)): its own leader silent, it waits for its
merge `Snapshot`, the kept leader's silence, or the kept leader's `Heartbeat`
that ends the merge (P-VANISH-10 to P-VANISH-12); its own leader's `Heartbeat`
naming the kept leader in the merge's epoch or a later one tells it that the
merge's `EpochStarted` was lost; its `JOIN_RETRY` `ResyncRequest` gets its
merge `Snapshot` from the kept leader, or that `EpochStarted` again before
the kept leader holds its record.

**P-VANISH-08.** A kept leader met again later that started a higher epoch
still is another group, and a merge decides too.

**P-VANISH-09.** A returner is then back in SC-23's state, from which it can
come back through any participant, a new merge.

**P-VANISH-10.** A device decided against its own branch, a returner
included, that still has no merge `Snapshot`, or a device in both summaries
of a merge that kept the other leader's branch that has not followed the
merge's `EpochStarted` (Members in both summaries or in neither), abandons
the merge, as at its kept leader's silence (P-VANISH-01 to P-VANISH-03,
P-VANISH-09), when a `Heartbeat` of its kept leader, in an epoch not below
that of its kept leader's summary, names another leader. The epoch guard,
as in P-ELECT-04, leaves out an older `Heartbeat` that arrives late by
another route. Merges follow one another at once (P-PAIR-11), so the kept
leader of one can be the discarded leader of the next, and stop leading
without falling silent: decided against its branch, it follows the next
merge's `EpochStarted` before its `Snapshot` (P-FOLLOW-02, P-REPEAT-03), so
its next `Heartbeat` names the new kept leader. Without this rule the
device would drop the new kept leader's `EpochStarted` (P-FOLLOW-02), start
no election (P-ELECT-07), send its `ResyncRequest` to a device that no
longer leads, and never abandon while that device is still heard. Its
group then meets the new kept group as any (P-VANISH-06).

**P-VANISH-11.** A device decided against its own branch, a returner
included, that still has no merge `Snapshot`, or a device in both summaries
of a merge that kept the other leader's branch that has not followed the
merge's `EpochStarted` (Members in both summaries or in neither), abandons
the merge, as at its kept leader's silence (P-VANISH-01 to P-VANISH-03,
P-VANISH-09), when, `JOIN_RETRY` + `HEARTBEAT_INTERVAL` after its decision,
its kept leader has shown no decision of this merge: the latest `Heartbeat`
of its kept leader that it heard is still in an epoch not above the higher
epoch of the two summaries, and the device has not followed the merge's
`EpochStarted` of its kept leader (P-FOLLOW-02). Either shows the decision:
the kept leader starts the merge's epoch at once when it decides
(P-KEPTLEADER-01) and sends that `EpochStarted`, so that its first
`Heartbeat` in that epoch falling on the timer's own instant does not make
the device abandon a merge that it already follows. Neither shown, the
kept leader has not decided this merge: the summary of the
device's own leader was lost on its way to it, and it waits in its undecided
merge, its evidence timer re-armed by each `Heartbeat` of the device's
leader that names it in `merging` (P-SUMMARY-08, P-SUMMARY-09). At
`JOIN_RETRY` after its decision, with no decision shown yet, the device
sends no `ResyncRequest` and waits the `HEARTBEAT_INTERVAL` more; with the
decision shown by then, it sends its `ResyncRequest` as before. With the
decision shown only within that `HEARTBEAT_INTERVAL`, it sends its
`ResyncRequest` at its end, then again after each `JOIN_RETRY`. The extra
`HEARTBEAT_INTERVAL` covers a kept leader that is a returner leading its
group: its second `JoinRequest`, `JOIN_RETRY` after its first, brings the
lost summary again, and its first `Heartbeat` in the merge's epoch reaches
the device within that interval, so the abandon does not pre-empt that
repair, which fell at the same instant without it. A leader that abandons
leads an epoch of its own at once (P-VANISH-01), so its `Heartbeat` no longer names the partner in
`merging`, and that partner's undecided merge ends on its own timer,
`SILENCE_TIMEOUT` after the last evidence (P-SUMMARY-08); the groups then
meet again as any (P-VANISH-06). No message or field is added
([Choices](#choices-and-the-options-not-taken)).

**P-VANISH-12.** A device decided against its own branch that still has no
merge `Snapshot`, or in both summaries without the merge's `EpochStarted`,
abandons the merge, as at its kept leader's silence (P-VANISH-01 to
P-VANISH-03, P-VANISH-09), at each `JOIN_RETRY` after its first
`ResyncRequest` (P-KEPTLEADER-05) when the latest `Heartbeat` that it holds of
its kept leader names it in `merging`: the kept leader is still in a merge
with it, undecided, or decided and still catching up (P-KEPTLEADER-02). The
evidence is P-SUMMARY-09's: a leader names its partner in `merging` until its
merge ends. The undecided case happens where the device decided on an older
summary of its kept leader, which has since led another merge and starts a new
one with the device, and waits for a summary that the device, decided, no
longer sends, while each `Heartbeat` of the device, naming it in `merging`,
keeps its evidence timer going (P-SUMMARY-08): neither ends, and P-VANISH-11
does not end it either, since that leader's `Heartbeat` is in an epoch above
the summaries'. Leaders that hear each other only through relays, in a chain,
reach it (F2's row of leaders that do not all hear each other). A kept leader
that has decided and is still catching up at that time is abandoned too: its
catching up takes `ELECTION_WAIT` when an `EpochAck` is late, then
`ENTRIES_WAIT` for each source and page (P-CATCH-01, P-CATCH-09), so it
is past `JOIN_RETRY` after the first `ResyncRequest`, 10 s or 11 s after the
decision, only with many sources that do not answer; the groups then meet
again (P-VANISH-06). Not at the first `JOIN_RETRY`: the kept leader is then
usually still catching up, and the case of a lost summary is P-VANISH-11's,
`HEARTBEAT_INTERVAL` later. A silent kept leader is P-VANISH-01's. A leader
that abandons leads an epoch of its own at once (P-VANISH-01), its followers
following it (P-VANISH-02), so the kept leader's undecided merge ends on its
own timer, and the groups meet again as any (P-VANISH-06).

#### A new QR handshake

**P-NEWQR-01.** A device decided against its own branch that still has no merge
`Snapshot` abandons the merge when it starts a new QR handshake, however it
starts it: "Read a code", "Invite someone", or an offer opened with the camera
app. A later step of a handshake already on screen, such as the participant
reading the answer, or the swap after a link that did not open, starts none.
Otherwise the new handshake would reuse the decided merge: its `JoinRequest`
would carry the old summary, the device that reads it would decide on that
summary and wait for a device that ignores its own, still waiting for the other
kept leader.

**P-NEWQR-02.** The abandon comes before the summary of the new
`JoinRequest` is taken, so that it is that of the device's group as it
stands.

**P-NEWQR-03.** As at the kept leader's silence, the device forgets the kept
leader and the decision, drops the entries kept aside from it and keeps its own
log; then it starts an epoch of its own at once, above the merge's, whether or
not it still hears the kept leader: never an election, which could go back to
following the kept leader with no merge under way and a log that the kept
leader's does not extend. That abandon says nothing and ends no screen: "Could
not link again" and the end of the QR handshake screens stay for the abandon at
the kept leader's silence, with no new handshake under way.

### Step 5: Discarded actions

**P-DISCARD-01.** Before replacing its replica, each participant of the
other group checks its own log after the fork point: if it holds an action
entry, its own or another participant's, its actions were discarded when one
of them is its own or when it had a proposal not yet numbered, and its
device tells it so (SC-28); its proposals not yet numbered are then dropped,
since they were proposed on a state that the merge discards.

**P-DISCARD-02.** Membership entries after the fork point, such as the
`participant-disconnected` entries that a participant cut off numbered as
the leader of its group of one, are discarded without a word: they cost the
person nothing: SC-23's list showed them, and the `Snapshot` replaces it.

**P-DISCARD-03.** A participant whose log holds no action entry after the
fork point, such as one coming back after a disconnection or a page reload
(SC-24, SC-25), whether or not it waited past `SILENCE_TIMEOUT` alone, loses
nothing: its kept proposals follow the `Snapshot`, as after a resync (those
that it shows numbered are dropped), and it sends the pending one to the
kept leader once it follows it (DR-03).

**P-DISCARD-04.** With D-16, a group below the app's minimum numbered no
action during the split, so in a two-participant session of an app whose
minimum is 2 nothing is discarded.

**P-DISCARD-05.** When the fork point comes before the device's base, a fork
point of 0 included, the entries between them are no longer in its log: if
the `lastAction` kept with its base has a sequence number above the fork
point, the device counts it in P-DISCARD-01's check as a discarded action
entry of its own, since it cannot tell whose it was. This over-counts when
that action was another participant's and the device had no proposal not
yet numbered: it is then told that its actions were discarded when another
participant's were. The other action
entries dropped from its log after the fork are not counted, and need not
be: one counted action already tells it.

### Step 6: Links

**P-RELINK-01.** Forwarded handshakes then open the links between the two
groups that do not exist yet (SC-08), including those of pairs whose
forwarded handshake ended relayed before: the `participant-rejoined` entry
or the merge's `Snapshot` ended it ([`ForwardedOffer`](#messages)).

## Ordering, duplicates and loss

Each situation below has its rule, the situation and what the receiver does; the
table indexes them, with the rules of the topics above that they restate
or rely on.

The receiver rules below still restate many topic rules in full, and so do
the Messages table's "What the receiver does" cells, sometimes in other
words. This is a known debt, kept so that this document's restructuring
changed no meaning: the coming protocol change reduces each restatement to
a citation of the topic rule, and keeps the receiver rules that no topic
rule states.

| Situation                                                                                                                                                                                                                                    | Rule       | See also                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------- |
| An entry whose `n` is the next one, from the leader it follows, whose `previous` is the entry epoch of its last entry                                                                                                                        | P-ORDER-01 |                                                                                  |
| An entry whose `n` is the next one, whose `previous` is not the entry epoch of its last entry                                                                                                                                                | P-ORDER-02 | P-FORK-02                                                                        |
| An entry whose `n` is already applied, with the same entry epoch                                                                                                                                                                             | P-ORDER-03 |                                                                                  |
| An entry whose `n` is already applied, with another entry epoch                                                                                                                                                                              | P-ORDER-04 | P-CATCH-04                                                                       |
| An entry whose `n` is beyond the next one                                                                                                                                                                                                    | P-ORDER-05 |                                                                                  |
| A `Heartbeat` of its leader whose last entry comes before its own                                                                                                                                                                            | P-ORDER-06 | P-CATCH-04; `Heartbeat`                                                          |
| An entry sent by a leader of an older epoch                                                                                                                                                                                                  | P-ORDER-07 | P-FILTER-01                                                                      |
| An entry sent by a leader of a newer epoch that it does not follow yet                                                                                                                                                                       | P-ORDER-08 | P-FOLLOW-03                                                                      |
| A `Snapshot` from its leader, answering a resync, whose last entry its log holds                                                                                                                                                             | P-ORDER-09 | P-CATCH-04; `Snapshot`                                                           |
| An entry, or a `Snapshot`, from the kept leader of a merge, before its merge `Snapshot`                                                                                                                                                      | P-ORDER-10 | P-KEPTLEADER-04, P-KEPTLEADER-05                                                 |
| No merge `Snapshot`, and nothing from the kept leader, by any route, for `SILENCE_TIMEOUT`                                                                                                                                                   | P-ORDER-11 | P-VANISH-01, P-VANISH-02, P-VANISH-03, P-VANISH-09                               |
| An `EpochStarted` that names the device, from another participant than its kept leader, while it is decided against its own branch and has no merge `Snapshot`                                                                               | P-ORDER-12 | P-FOLLOW-02, P-VANISH-01, P-VANISH-02                                            |
| A `Heartbeat` of its own leader naming another leader, or its own leader silent, away or gone, while the device is decided against its own branch and has no merge `Snapshot`                                                                | P-ORDER-13 | P-ELECT-07, P-VANISH-07, P-VANISH-10 to P-VANISH-12                              |
| A new QR handshake that the device starts, decided against its own branch and still without its merge `Snapshot`                                                                                                                             | P-ORDER-14 | P-NEWQR-01, P-NEWQR-02, P-NEWQR-03                                               |
| A `JoinRequest` with `group` from a participant that the kept leader merged in                                                                                                                                                               | P-ORDER-15 | P-REPEAT-02, P-REPEAT-03                                                         |
| A `JoinRequest` whose `group` names the receiving leader in its own epoch                                                                                                                                                                    | P-ORDER-16 | P-SUMMARY-05, P-SUMMARY-06                                                       |
| A `JoinRequest` from the leader it follows whose `group` names that leader in that leader's epoch, on a follower                                                                                                                             | P-ORDER-53 | P-SUMMARY-14                                                                     |
| A merge under way, not decided yet, on a leader, with no evidence of its partner                                                                                                                                                             | P-ORDER-17 | P-SUMMARY-08, P-SUMMARY-09, P-SUMMARY-12, P-SUMMARY-13                           |
| Two groups meeting, heard by a follower with no merge under way                                                                                                                                                                              | P-ORDER-18 | P-MEET-02                                                                        |
| A `GroupSeen` on the leader                                                                                                                                                                                                                  | P-ORDER-19 | P-MEET-01, P-MEET-02, P-SUMMARY-11, P-PAIR-10, P-PAIR-11, P-PAIR-06; `GroupSeen` |
| A `JoinRequest` or a `ResyncRequest` from a participant of the other group, while the kept leader of the merge catches up                                                                                                                    | P-ORDER-20 | P-KEPTLEADER-02, P-CATCH-09                                                      |
| A member of the other summary that the kept leader's replica does not hold                                                                                                                                                                   | P-ORDER-21 | P-KEPTLEADER-03, P-MAX-02, P-MAX-03, P-MAX-04, P-MAX-05, P-MAX-06, P-MAX-07      |
| Another leader's `GroupSummary`, from a member, with no merge under way                                                                                                                                                                      | P-ORDER-22 | P-MEET-03, P-PAIR-06, P-PAIR-08; `GroupSummary`                                  |
| Another leader's `GroupSummary` during a merge, or one that names another leader in `to`                                                                                                                                                     | P-ORDER-23 | P-PAIR-04, P-PAIR-08, P-UNDECIDED-01                                             |
| A leader's partner whose summary or `Heartbeat` (`merging`) names another partner                                                                                                                                                            | P-ORDER-24 | P-PAIR-01, P-PAIR-09                                                             |
| Leaders that meet without a `JoinRequest`                                                                                                                                                                                                    | P-ORDER-25 | P-PAIR-10, P-PAIR-11, P-PAIR-14, P-PAIR-06, P-PAIR-07, P-KEPTLEADER-01           |
| A follower's merge under way, not decided yet                                                                                                                                                                                                | P-ORDER-26 | P-UNDECIDED-01                                                                   |
| A participant in both summaries of a decided merge, or in neither                                                                                                                                                                            | P-ORDER-27 | P-BOTH-02, P-BOTH-03                                                             |
| An `Entry` from another leader of the epoch number of the leader it follows                                                                                                                                                                  | P-ORDER-28 | P-FOLLOW-04                                                                      |
| A `Welcome` or a `Snapshot` whose `session` is not the receiving member's own                                                                                                                                                                | P-ORDER-29 | [Session identifier](#identifiers-and-values)                                    |
| A returning participant's `JoinRequest` whose `rejoin.session` is not the receiver's session                                                                                                                                                 | P-ORDER-30 | `JoinRequest`                                                                    |
| The `EpochStarted` of its own leader, kept in a merge, while a merge is under way on a follower of the kept group                                                                                                                            | P-ORDER-31 | P-KEPTFOLLOWER-01                                                                |
| A message seen before (same `from` and `id`)                                                                                                                                                                                                 | P-ORDER-32 | [Envelope](#envelope) `id`                                                       |
| A proposal whose counter is not above the proposer's last numbered one                                                                                                                                                                       | P-ORDER-33 | P-CATCH-08; `ProposeAction`                                                      |
| A proposal not numbered when the leader changes                                                                                                                                                                                              | P-ORDER-34 | P-CATCH-06, P-CATCH-07; `EpochStarted`                                           |
| A member silent for `SILENCE_TIMEOUT`, whose last `LinkState` names links                                                                                                                                                                    | P-ORDER-35 | P-RELAY-07                                                                       |
| A `Heartbeat` from a member that the leader's replica lists disconnected, naming this leader in its epoch                                                                                                                                    | P-ORDER-36 | P-NEVERLEFT-02, P-NEVERLEFT-05                                                   |
| A message from the leader it follows that shows it leading an epoch above its own: its `Heartbeat` naming itself, its `GroupSummary`, its `JoinRequest`'s `group`, or its `EpochStarted` that does not name the receiver                     | P-ORDER-48 | P-RESUME-01, P-RESUME-03, P-RESUME-04, P-KEPTFOLLOWER-01, P-KEPTFOLLOWER-03      |
| A link that closes                                                                                                                                                                                                                           | P-ORDER-38 |                                                                                  |
| A quiet link that carries messages again                                                                                                                                                                                                     | P-ORDER-39 | P-RELAY-11                                                                       |
| A `ProposeAction` or an `ActionRefused` lost on a link that closes, or a `ProposeAction` with no route                                                                                                                                       | P-ORDER-40 | `ProposeAction`, `ActionRefused`                                                 |
| A message that fails validation, or an unknown message type                                                                                                                                                                                  | P-ORDER-41 | P-TRANS-03, P-VERSION-09                                                         |
| A follower that no longer follows its leader, during its part of a merge, undecided or decided for its own leader's branch                                                                                                                   | P-ORDER-42 | P-KEPTFOLLOWER-02                                                                |
| A `GroupSummary` naming the receiving leader in `to`, with no merge under way, from a sender that is not a member of its replica                                                                                                             | P-ORDER-43 | P-PAIR-10, P-PAIR-12, P-MEET-06                                                  |
| A `GroupSummary` naming the receiving leader in `to`, with no merge under way, from a leader whose summary of the same epoch listing other members is in its records of a merge that it kept, that leader not heard leading that epoch since | P-ORDER-57 | P-PAIR-13                                                                        |
| A `Heartbeat` with no `away` from a member that the receiver holds away                                                                                                                                                                      | P-ORDER-58 | P-ELECT-08, `Back`                                                               |
| A `Heartbeat` of its kept leader naming another leader, in an epoch not below its kept leader's summary's, while the device is decided against its own branch and has no merge `Snapshot`                                                    | P-ORDER-44 | P-VANISH-10                                                                      |
| `JOIN_RETRY` + `HEARTBEAT_INTERVAL` after the decision, the kept leader's latest `Heartbeat` still in an epoch not above both summaries', no merge `EpochStarted` of it followed                                                             | P-ORDER-45 | P-VANISH-11, P-SUMMARY-08                                                        |
| An `EpochStarted` of another participant that a kept leader follows while its merge is still under way                                                                                                                                       | P-ORDER-46 | P-KEPTLEADER-07, P-ELECT-05                                                      |
| A returner's `JoinRequest` due while the device has a merge under way, not its own return, undecided or decided for its own leader's branch                                                                                                  | P-ORDER-54 | P-SUMMARY-15                                                                     |
| A returner's `JoinRequest` due while the device is decided against its own branch, without its merge `Snapshot`, or in both summaries, in a merge that is not its own return, its QR handshake started before the decision                   | P-ORDER-55 | P-SUMMARY-16, P-NEWQR-01                                                         |
| A `JOIN_RETRY` after its first `ResyncRequest`, decided against its own branch without its merge `Snapshot`, or in both summaries, the kept leader's latest `Heartbeat` naming it in `merging`                                               | P-ORDER-56 | P-VANISH-12, P-SUMMARY-09                                                        |
| A QR handshake that a kept leader starts as a returner while its merge is still under way                                                                                                                                                    | P-ORDER-47 | P-KEPTLEADER-08                                                                  |
| A merge `Snapshot` whose fork point comes before the device's base                                                                                                                                                                           | P-ORDER-49 | P-DISCARD-05, P-FORK-04, P-LOG-07                                                |
| A `GroupSummary` naming the follower's own leader in `to`, from a sender that is not a member of its replica, with no merge under way                                                                                                        | P-ORDER-50 | P-MEET-07, P-PAIR-04, P-MEET-06                                                  |
| A `Heartbeat` of its own leader naming no partner, or another partner, in `merging`, in an epoch not above the summaries', on a follower decided for that leader's branch                                                                    | P-ORDER-51 | P-KEPTFOLLOWER-04, P-UNDECIDED-01                                                |
| A `GroupSummary` of its own leader naming another leader in `to` than its summary named, in an epoch not above the summaries', on a follower decided for that leader's branch                                                                | P-ORDER-52 | P-KEPTFOLLOWER-05, P-UNDECIDED-01                                                |

### Receiver rules

**P-ORDER-01.** An entry whose `n` is the next one, from the leader it
follows, whose `previous` is the entry epoch of its last entry: applies it
and saves the replica.

**P-ORDER-02.** An entry whose `n` is the next one, whose `previous` is not
the entry epoch of its last entry: its log diverged before that entry, for
example its last entry numbered by a former leader that the new leader's log
does not hold, and the new leader's entry at that number missed; or the
entry is the foreign one: does not apply it, keeps it aside with the later
ones, and sends `ResyncRequest` (Raft's log matching,
[Choices](#choices-and-the-options-not-taken)). A `Snapshot` answers when
its log diverged; `Entries` answer when the leader's log holds its last
entry: it applies them, and drops a kept entry that still does not follow.

**P-ORDER-03.** An entry whose `n` is already applied, with the same entry
epoch: drops it: a duplicate, for example after a route change.

**P-ORDER-04.** An entry whose `n` is already applied, with another entry
epoch: its log diverged, for example one that went further than a new
leader's ([Catching up](#catching-up)): sends `ResyncRequest`, which a
`Snapshot` answers.

**P-ORDER-05.** An entry whose `n` is beyond the next one: keeps it aside,
with the later ones, and sends `ResyncRequest` to its leader; applies the
kept entries once the `Entries` or the `Snapshot` that answer it fill the
gap.

**P-ORDER-06.** A `Heartbeat` of its leader whose last entry comes before
its own: its log went further than its leader's, for example with entries
that only a source given up on held ([Catching up](#catching-up)): sends
`ResyncRequest`, which a `Snapshot` answers.

**P-ORDER-07.** An entry sent by a leader of an older epoch: drops it
(SC-20).

**P-ORDER-08.** An entry sent by a leader of a newer epoch that it does not
follow yet: keeps it aside, with the `EpochStarted` kept aside from that
leader ([epoch rules](#epochs-and-leaders)), and applies it once it follows
that leader; drops it if the epoch rules decide against that leader.

**P-ORDER-09.** A `Snapshot` from its leader, answering a resync, whose last
entry its log holds: drops it when every entry of its log after that one was
numbered in the sender's own entry epoch: a late answer, or one crossing a
second request, that the entries since made needless, and that would cut its
log back and tell of lost actions that the next `Entries` bring back.
Otherwise, some of those entries numbered by a former leader, such as
entries that only a source given up on held ([Catching up](#catching-up)),
it adopts it, which cuts its log back.

**P-ORDER-10.** An entry, or a `Snapshot`, from the kept leader of a merge,
before its merge `Snapshot`: a participant of the discarded branch keeps the
entries aside and sends no `ResyncRequest`; the first `Snapshot` in the
merge's epoch is the merge's ([Linking groups again](#step-4-kept-leader),
step 4); without it `JOIN_RETRY` after the decision, it sends
`ResyncRequest`, again after each such wait, and the `Snapshot` that answers
is the merge's.

**P-ORDER-11.** No merge `Snapshot`, and nothing from the kept leader, by
any route, for `SILENCE_TIMEOUT`: the device decided against its own branch
abandons the merge, whether or not it sent a `ResyncRequest`, before any
election: it forgets the kept leader and the decision, drops what it kept
aside from it, keeps its own log. A leader, or a device that had followed
the merge's epoch, then leads an epoch of its own at once, never an
election, above the merge's: naming itself and the members whose latest
`Heartbeat` names it as their leader, none for a device that followed
another leader before the merge. A follower that still follows and hears its
own leader keeps following it, starts nothing, and follows that leader's new
epoch; one whose leader is silent too leads alone. A returner is back in
SC-23's state (step 4).

**P-ORDER-12.** An `EpochStarted` that names the device, from another
participant than its kept leader, while it is decided against its own branch
and has no merge `Snapshot`: dropped: it follows no member of the kept
group, whose branch it does not hold yet; once it abandons the merge, its
group meets the kept group as another group (step 4). From its own leader,
which it still follows, it abandons the merge first, as at the kept leader's
silence, then follows it.

**P-ORDER-13.** A `Heartbeat` of its own leader naming another leader, or
its own leader silent, away or gone, while the device is decided against its
own branch and has no merge `Snapshot`: no election (step 4). A `Heartbeat`
naming the kept leader, in the merge's epoch or a later one, means the
merge's `EpochStarted` was lost: the `JOIN_RETRY` `ResyncRequest` gets its
merge `Snapshot`, or that `EpochStarted` again; the kept leader silent, its
`Heartbeat` naming another leader (P-VANISH-10, P-ORDER-44), or still not
above both summaries' epochs, with no merge `EpochStarted` of it followed,
`JOIN_RETRY` + `HEARTBEAT_INTERVAL` after the decision (P-VANISH-11,
P-ORDER-45), or naming it in `merging` at a `JOIN_RETRY` after its first
`ResyncRequest` (P-VANISH-12, P-ORDER-56), the device abandons the merge.

**P-ORDER-14.** A new QR handshake that the device starts, decided against
its own branch and still without its merge `Snapshot`: "Read a code",
"Invite someone" or an offer opened, not a later step of a handshake on
screen: it abandons the merge before its new `JoinRequest`'s summary is
taken, as at the kept leader's silence, then starts an epoch of its own at
once, above the merge's, never an election, whether or not it hears the kept
leader. It says nothing and ends no screen (step 4).

**P-ORDER-15.** A `JoinRequest` with `group` from a participant that the
kept leader merged in: a repeat only when its `group` has the epoch, leader
and `lastSequence` of the summary merged: its own summary and its `Snapshot`
go again. Otherwise a new merge starts (step 4). The record goes once a
`Heartbeat` of that participant shows a last entry in the merge's entry
epoch or a later one, or once it is numbered disconnected.

**P-ORDER-16.** A `JoinRequest` whose `group` names the receiving leader in
its own epoch: a participant that still follows it read a code: no merge;
the leader answers with its own `GroupSummary`, with no `to`, and the
returner ends its merge on that answer only (step 1). A summary of its
leader with a `to` is a real merge, in which it takes its part as a
follower.

**P-ORDER-17.** A merge under way, not decided yet, on a leader, with no
evidence of its partner: the leader drops the merge `SILENCE_TIMEOUT` after
its own summary without its partner's summary naming it in `to` or its
partner's `Heartbeat` naming it in `merging`, then `SILENCE_TIMEOUT` after
the last of them, and starts again while the groups still meet. This covers
a summary lost on a link that closes, one that the partner dropped during
its own merge or its catching up as kept leader, and a partner that vanished
or stopped leading; neither a participant's presence nor another leader's
`Heartbeat` keeps the merge, nor a returner's presence for a merge that its
view started (step 1). Once decided against its own branch, the row above
applies.

**P-ORDER-18.** Two groups meeting, heard by a follower with no merge under
way: it sends `GroupSeen` to its leader, naming the other leader and its
epoch, and again `SILENCE_TIMEOUT` later while it still hears that group and
no merge has started ([Two groups meet](#two-groups-meet)), naming the latest
epoch in which a message showed that leader leading; never for a device
whose latest `Heartbeat` names another leader in an epoch not below that one
(P-MEET-02). The leader drops a `GroupSeen` naming a device whose last
`Heartbeat` names another leader in an epoch not below the `GroupSeen`'s.

**P-ORDER-19.** A `GroupSeen` on the leader: with no merge under way, step
1, as if it had heard that leader itself, at once even while it catches up:
the named leader counts among the live leaders that it hears, and the rule
of pairs applies, so that it starts only when its own identifier is smaller
than that of every live leader it hears, with the smallest of them, and
otherwise waits for a summary that names it. During another merge it starts
nothing, the named leader still counting among the live leaders (P-PAIR-10).
Dropped when it names the leader itself, when it names the leader and epoch
of a summary still in its records of a merge (step 4), or when the named device's
last `Heartbeat` that it heard names another leader than that device, this
leader or any other, in an epoch not below the `GroupSeen`'s: it does not
lead in that epoch, or no longer. A device that does not lead drops every
`GroupSeen`.

**P-ORDER-20.** A `JoinRequest` or a `ResyncRequest` from a participant of
the other group, while the kept leader of the merge catches up: dropped: its
`JOIN_RETRY` or resync timer sends it again, and once caught up, the kept
leader numbers the merge's entries and sends the merge `Snapshot` (step 4).

**P-ORDER-21.** A member of the other summary that the kept leader's replica
does not hold: admitted in the other group during the split: numbered
`participant-joined`, with the summary's display name, a new default for a
default name already used, and its `realAddress`, after the
`participant-rejoined` entries and the `participant-left` entries of the
other summary's `left`, last in seniority. Over the app's maximum, counted
after the other summary's `left`, the newest first, it is neither named nor
numbered but listed in the kept leader's `EpochStarted`'s `refused`, sent
again to it on its `ResyncRequest` or `JoinRequest`; accepted only from the
kept leader of the merge decided, above both summaries' epochs, it makes the
device send `Leave`, forget the session and show `fullAfterMerge` (step 4).

**P-ORDER-22.** Another leader's `GroupSummary`, from a member, with no
merge under way: a leader starts step 1 on it when it names this leader in
`to`, its sender as partner, and drops it otherwise; a follower keeps it
aside for `SILENCE_TIMEOUT`, for the merge that its own leader's summary
starts, and tells its leader with `GroupSeen` (step 1, pairs).

**P-ORDER-23.** Another leader's `GroupSummary` during a merge, or one that
names another leader in `to`: a leader drops a third leader's summary, and
one naming another leader with no merge under way; a follower keeps aside
the latest summary of each leader and decides only on its own leader's
latest summary and the summary of the partner it names, when they name each
other (step 1, pairs).

**P-ORDER-24.** A leader's partner whose summary or `Heartbeat` (`merging`)
names another partner: the leader is unpaired: it drops its merge, and
starts one again when the groups still meet, under the rule of pairs; three
groups or more merge one pair after another (step 1, pairs).

**P-ORDER-25.** Leaders that meet without a `JoinRequest`: only a leader
whose identifier is smaller than that of every live leader it hears starts a
merge, with the smallest of them, once that leader's `Heartbeat` names no
partner in `merging`; every other leader waits for a summary that names it
in `to` (step 1, pairs). The kept leader starts an epoch one above the
highest it knows.

**P-ORDER-26.** A follower's merge under way, not decided yet: it keeps the
latest summary of each leader, and ends its part undecided when its leader's
`Heartbeat` names no partner in `merging`, or `SILENCE_TIMEOUT` after its
leader's latest summary without the partner's; then it sends `GroupSeen` again
if the groups still meet (step 1); its part also ends when it no longer follows
its leader, with nothing told (P-KEPTFOLLOWER-02).

**P-ORDER-27.** A participant in both summaries of a decided merge, or in
neither: in both: it counts in the kept leader's own list only, which gives
it no `participant-rejoined`, no merge `Snapshot`, no record and no role as
source; it follows the `EpochStarted` and resyncs if its log diverged;
without that `EpochStarted` `JOIN_RETRY` after the decision, it sends
`ResyncRequest` to the kept leader, again after each such wait, and the kept
leader answers a member that its merge `EpochStarted` names, in an epoch
below it, with that `EpochStarted` again, with `to` (step 4). In neither: it
treats itself as disconnected, starts an epoch of its own above the merge's
as a group of one, and comes back by the return path (step 4).

**P-ORDER-28.** An `Entry` from another leader of the epoch number of the
leader it follows: drops it: two groups meet ([epoch
rules](#epochs-and-leaders)), and the merge decides.

**P-ORDER-29.** A `Welcome` or a `Snapshot` whose `session` is not the
receiving member's own: drops it.

**P-ORDER-30.** A returning participant's `JoinRequest` whose
`rejoin.session` is not the receiver's session: its QR handshake
participant, leader or not, answers `JoinRefused` with `otherSession` at
once, before it identifies the link's peer or relays anything on it; a
leader that receives one makes the same check first
([`JoinRequest`](#messages)).

**P-ORDER-31.** The `EpochStarted` of its own leader, kept in a merge, while
a merge is under way on a follower of the kept group: it follows it and ends
its part of the merge, even with one summary of the two (step 4). Without
that `EpochStarted`, lost, its leader's `Heartbeat` in an epoch above the
summaries' ends it too, and it sends `ResyncRequest`, again at each such
`Heartbeat`, which the leader answers with that `EpochStarted` again, `to`
set to it (step 4).

**P-ORDER-32.** A message seen before (same `from` and `id`): drops it.

**P-ORDER-33.** A proposal whose counter is not above the proposer's last
numbered one: the leader drops it (DR-03).

**P-ORDER-34.** A proposal not numbered when the leader changes: a follower
resends it, with the same counter, to the new leader after `EpochStarted`,
then its next kept proposals, one at a time, which keeps their order; the
new leader keeps them aside until it has caught up, and a proposer that
becomes the leader numbers its own kept proposals in order then ([Catching
up](#catching-up), DR-03).

**P-ORDER-35.** A member silent for `SILENCE_TIMEOUT`, whose last
`LinkState` names links: forgets the links that it told, as if that
`LinkState` listed none, until its next `LinkState`: the relays pass its
messages to everyone on to each participant they have a link with, and no
route goes through it ([Relays](#relays)).

**P-ORDER-36.** A `Heartbeat` from a member that the leader's replica lists
disconnected, naming this leader in its epoch: the member never stopped
following it: once caught up and with no merge under way, the leader numbers
`participant-rejoined` for it, with no merge; the member applies it in
order, after the resync that its own gap or divergence asks for ([Epochs and
leaders](#epochs-and-leaders)).

**P-ORDER-37.** Removed. Replaced by P-ORDER-48, after P-RESUME-04.

**P-ORDER-38.** A link that closes: messages in flight on it are lost; the
next `Heartbeat` of its leader, on another route, shows any gap, and
`ResyncRequest` fills it.

**P-ORDER-39.** A quiet link that carries messages again: a link change, as
a new link: the end on which it was quiet sends its `LinkState` again, and
the other end, whose peer's `LinkState` names it again on that link, sends
its own again; the routes change, so a pending proposal goes again and a new
leader asks its source again ([Relays](#relays)).

**P-ORDER-40.** A `ProposeAction` or an `ActionRefused` lost on a link that
closes, or a `ProposeAction` with no route: the mesh runner tells the
session logic when its route to a member changes or appears: a link of its
own opens or closes, or a `LinkState` changes the mesh. If that member is
the leader it follows, the proposer resends its pending proposal with the
same counter, by the new route. The leader drops it if it numbered it
already (its entry reaches the proposer as any entry does), and answers it
with the same `ActionRefused` if it refused it last. No retry timer: a link
that stays open loses nothing (DR-03).

**P-ORDER-41.** A message that fails validation, or an unknown message type:
drops it ([Versioning](#versioning)).

**P-ORDER-42.** A follower that no longer follows its leader, during its
part of a merge, undecided or decided for its own leader's branch: the part
ends, and nothing is told (P-KEPTFOLLOWER-02).

**P-ORDER-43.** A `GroupSummary` naming the receiving leader in `to`, with no
merge under way, from a sender that is not a member of its replica: the
leader starts its part of the merge on it when the latest `Heartbeat` of a
member that it hears names that sender as its leader, and drops it otherwise
(P-PAIR-12, P-MEET-06), unless P-PAIR-13 drops it.

**P-ORDER-44.** A `Heartbeat` of its kept leader naming another leader, in
an epoch not below that of its kept leader's summary, while the device
is decided against its own branch and has no merge `Snapshot`, or is in both
summaries without the merge's `EpochStarted`: it abandons the merge, as at
the kept leader's silence (P-VANISH-10).

**P-ORDER-45.** `JOIN_RETRY` + `HEARTBEAT_INTERVAL` after the decision, the
kept leader's latest `Heartbeat` still in an epoch not above both
summaries' and no merge `EpochStarted` of it followed, on a device decided
against its own branch without its merge `Snapshot`, or in both summaries
without the merge's `EpochStarted`: it abandons the merge, as at the kept
leader's silence; at `JOIN_RETRY`, with neither shown yet, it sent no
`ResyncRequest`; with one shown by then, it sends its `ResyncRequest` now,
then again after each `JOIN_RETRY` (P-VANISH-11), unless P-ORDER-56 abandons
the merge first.

**P-ORDER-46.** An `EpochStarted` of another participant that a kept leader
follows while its merge is still under way: it abandons the merge, told
nothing, and follows that participant (P-KEPTLEADER-07).

**P-ORDER-47.** A QR handshake that a kept leader starts as a returner while
its merge is still under way: the merge goes on; its `JoinRequest` goes at
`JOIN_RETRY` once the merge has ended, with the summary of its group as it
stands then (P-KEPTLEADER-08).

**P-ORDER-48.** A message from the leader it follows that shows it leading an
epoch above its own: its `Heartbeat` naming itself, its `GroupSummary`, its
`JoinRequest`'s `group`, or its `EpochStarted` that does not name the
receiver: with no merge under way on the receiver, it sends that leader one
`ResyncRequest` and follows an `EpochStarted` of it that names it within
`HEARTBEAT_INTERVAL`; with none, that leader resumed after a reload: the
receiver counts its leadership as ended, as at its silence, starts its
election without ranking it, and the groups then meet as for any return
(SC-25). With a merge under way, or one ended at that leader's `Heartbeat` in
the higher epoch while it asks for the merge's `EpochStarted` again,
`JOIN_RETRY` at most from that `Heartbeat`, the follower of the kept group's
rule applies (step 4). A leader drops a `JoinRequest` whose `group` names it
in an older epoch, whose returner ends that leadership at its messages and
sends its group again at `JOIN_RETRY` ([Epochs and
leaders](#a-leader-that-resumed), A leader that resumed, P-RESUME-04).

**P-ORDER-49.** A merge `Snapshot` whose fork point comes before the device's
base: the `lastAction` kept with its base, when its sequence number is above
the fork point, counts as a discarded action entry of its own in step 5's
check (P-DISCARD-05).

**P-ORDER-50.** A `GroupSummary` naming the follower's own leader in `to`,
from a sender that is not a member of its replica, with no merge under way:
the follower keeps it aside for `SILENCE_TIMEOUT`, the latest one per
leader, sends no `GroupSeen` on it, and decides on it only as a pair with
its own leader's latest summary; a later summary of that leader, from such
a sender, that names another leader in `to`, or none, takes it out
(P-MEET-07).

**P-ORDER-51.** A `Heartbeat` of its own leader naming no partner in
`merging`, or another partner than the one its summary names, in an epoch
not above the summaries', on a follower decided for that leader's branch:
its leader dropped the merge before deciding; the follower ends its part,
told nothing, sends `GroupSeen` again if the groups still meet and offers
its forwarded handshakes again (P-KEPTFOLLOWER-04).

**P-ORDER-52.** A `GroupSummary` of its own leader naming another leader
in `to` than the one its summary named, in an epoch not above the highest
of the summaries', on a follower decided for that leader's branch: its leader
dropped that merge for one with the other leader; the follower's part is
replaced, told nothing, by its part of the new merge, started on that
summary (P-KEPTFOLLOWER-05).

**P-ORDER-53.** A `JoinRequest` from the leader it follows whose `group`
names that leader in that leader's epoch, on a follower: that leader read
its code; the follower answers on the link with a `GroupSummary` in that
leader's epoch listing that leader and itself, with no `to`, and forwards
nothing; the
leader ends its merge on that answer, its QR handshake screens ending with
nothing to announce (P-SUMMARY-14).

**P-ORDER-54.** A returner's `JoinRequest` due, at the link's opening or at
`JOIN_RETRY`, while the device has a merge under way that is not its own
return, undecided or its part decided for its own leader's branch: the merge
is dropped, told nothing, and the `JoinRequest` goes with the summary of its
group as it stands (P-SUMMARY-15).

**P-ORDER-55.** A returner's `JoinRequest` due while the device is decided
against its own branch, without its merge `Snapshot`, or in both summaries,
without its kept leader's `EpochStarted`, in a merge that is not its own
return, its QR handshake started before the decision: the merge goes on; the
`JoinRequest` goes at the first `JOIN_RETRY` after the merge has ended, by its
`Snapshot`, that `EpochStarted`, or an abandon (P-SUMMARY-16).

**P-ORDER-56.** A `JOIN_RETRY` after its first `ResyncRequest`, on a device
decided against its own branch without its merge `Snapshot`, or in both
summaries without the merge's `EpochStarted`, while the latest `Heartbeat`
that it holds of its kept leader names it in `merging`: it abandons the merge,
as at the kept leader's silence, and sends no `ResyncRequest` (P-VANISH-12).

**P-ORDER-57.** A `GroupSummary` naming the receiving leader in `to`, with no
merge under way, from a leader whose summary of the same epoch listing other
members is in its records of a merge that it kept, with no `Heartbeat` of that
leader naming itself in that epoch heard since the record was made: dropped
(P-PAIR-13).

**P-ORDER-58.** A `Heartbeat` with no `away` from a member that the receiver
holds away, its `Back` lost: the member is marked present, with the effects
of its `Back`, before the `Heartbeat` is handled (P-ELECT-08).

## Choices and the options not taken

Four rules above were chosen before slice 5's code, each among options that
the slice plan listed, and two more during 5c's code. They change the entries' fields, so slice 5 raises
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
  `SILENCE_TIMEOUT`, and a link that recovers is used again, both its ends
  telling it, as for a new link. The routes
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
- **A silent member's links are forgotten.** Chosen during 5e's code,
  before any build of slice 5 is deployed; it changes no message, so
  `PROTOCOL_VERSION` stays 2. A relay passes a message to everyone on to
  the participants that its sender told no link with, and a member that a
  device no longer hears cannot tell it that its links stopped carrying
  messages: after a split whose only link that carries again joins two
  followers, the follower takes the other leader's links from before the
  split for open and passes its summary to nobody. A member silent for
  `SILENCE_TIMEOUT` has its links forgotten until its next `LinkState`,
  which a link that carries again brings (Relays), so the relays carry its
  messages to everyone meanwhile; the copies that this makes are dropped
  by their identifier. Not taken: relaying to each participant whose own
  `LinkState` does not name the sender, which changes the relay rule for
  every message and every device and doubles messages whenever two ends
  tell a link at different moments; asking the silent member for its
  links, which no route reaches.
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
  within K4. A known cost: a leader that has not caught up sends its
  summary from the log it has, so its `lastAction`, D-15's second
  criterion, can come before its group's real last action, and on equal
  sizes the group whose action is the later one can be discarded. Every
  device still decides the same way, and step 5 tells the participants
  whose actions were discarded; waiting for the acknowledgements before
  the summary would add up to `ELECTION_WAIT` to every merge that meets a
  new epoch, for a case that needs a merge in the first seconds of one. This is accepted: the race needs two silence timers about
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
  on its diverged log: only `n` = last + 1 is checked, the next entry
  usually comes before the next `Heartbeat`, and once it is applied no
  `Heartbeat` shows the divergence. This is
  Raft's log matching rule
  ([Raft, section 5.3](https://raft.github.io/raft.pdf)): an entry that
  matches the one before it extends a log that matches up to it, by
  induction from the empty log. The cost: one entry epoch per entry, about
  50 bytes; an `Entries` page is cut to fit `MAX_MESSAGE_SIZE`, which 16
  actions of `MAX_ACTION_SIZE` already reach. Not taken: a check on the
  `Heartbeat` only, which comes after the next entry is applied; a hash of
  the whole log carried by each entry, which needs a hash function and
  tells no more here; a resync of every follower at each new epoch, which
  sends a `Snapshot` to every member at each failover; the previous entry's
  epoch number alone, which two leaders of one epoch number share.
- **A snapshot carries its sender's last action, which the receiver keeps
  with its base.** Chosen during 5c's code, before any build of slice 5 is
  deployed, so `PROTOCOL_VERSION` stays 2. A device whose log starts at a
  snapshot base, after its `Welcome`, a resync or a merge, holds no entry
  before that base, so it cannot find a last action there, and its group
  summary would give none where the group numbered actions: D-15 would then
  rank its branch last on that criterion and could discard the actions of
  the group that stayed. `Welcome` and `Snapshot` carry `lastAction`, the
  sender's own for the base it sends, at the cost of one field.
  Not taken: sending the whole log, which `MAX_MESSAGE_SIZE` does not
  allow; a summary that gives none after a snapshot base, which ranks a
  group that numbered actions as one that numbered none.
- **A follower tells its leader that two groups meet with a message of its
  own, `GroupSeen`.** Chosen during 5e's code, before any build of slice 5
  is deployed, so `PROTOCOL_VERSION` stays 2. When links come back after a
  split, the first device to hear the other group is often a follower, the
  one whose link to it carries messages again, and only a leader can start
  the merge for its group. `GroupSeen` names the other leader and its
  epoch, which is all the leader needs to start step 1, and goes again
  after `SILENCE_TIMEOUT` until a merge starts, since the leader may be busy
  with another merge. Not taken: waiting until the relays bring the other
  group's `Heartbeat` to the leader, which they do only when their view of
  the mesh says the leader has no direct link with its sender, and which a
  quiet link or a view from before the split prevents; a follower's
  `GroupSummary`, whose summary of one would read as a returner's group; a
  follower that starts the merge itself, where its leader alone can count
  its group.
- **A group summary lists its members, and its size is their number.**
  Chosen during 5e's code, before any build of slice 5 is deployed, so
  `PROTOCOL_VERSION` stays 2. The kept leader numbers `participant-rejoined`
  for the participants of the other group, names them in `EpochStarted` and
  sends each a merge `Snapshot`: only that group knows who follows its
  leader. `members` gives them, in that group's seniority order, and D-15
  counts them, so the summary carries no `size` beside them. Not taken: a
  `size` alone, the other group being guessed as the members heard that
  are not of the kept leader's own group (5c's approximation), which goes
  wrong when a member of either group is not heard for an instant or
  follows neither leader; a `size` beside `members`, a second field that
  could disagree with the list and would need a check of its own.

- **A merge joins a pair of groups, which its two summaries name.**
  Chosen during 5e's design review, before any build of slice 5 is
  deployed, so `PROTOCOL_VERSION` stays 2. Links that stay open through a
  Wi-Fi outage bring back three groups or more at once, groups of one
  included: with summaries that name no partner, each leader took the
  first other summary that came, and A could decide with B, B with C, C
  with A, one of them then waiting for a merge `Snapshot` that never comes.
  A summary now names its partner (`to`), a leader's `Heartbeat` its
  partner while undecided (`merging`), and only the leader with the
  smaller identifier starts a merge without a `JoinRequest`, so that no
  ring of leaders waits on itself; the groups merge pair by pair. Not
  taken: one merge of every group heard, whose decision needs every device
  to hold the same set of summaries, which a mesh that is still forming
  does not give; summaries that name no partner, the leaders choosing the
  live leader with the smallest identifier, which agree only when every
  leader hears the same leaders; a random wait before a new start, which
  breaks rings only most of the time.

- **Groups that meet at once merge one pair after another, each merge
  started by the smallest live leader toward the next smallest.** Decided
  on 2026-12-22 after slice 5's end-of-slice code review (F2), before any
  build of slice 5 is deployed; it changes no message, so
  `PROTOCOL_VERSION` stays 2. Four groups or more that met at once, after a
  Wi-Fi outage with every link open (spike H-06), did not converge: each
  leader started a merge with any leader with a larger identifier, the
  smallest merged with each in turn, each merge a new epoch, while the
  others' summaries of their old epochs kept coming, and the epochs ran
  away. Now a leader starts a merge only when its identifier is smaller
  than that of every live leader that it hears, and only with the
  smallest of them; the others wait to be named; a merge's epoch is one
  above the highest epoch known. Why it ends, for N groups and any phase
  of their heartbeats, on a network that stays up, under three conditions:
  every leader is a member of the others' replicas or is named by the
  `Heartbeat` of a member that they hear, which P-PAIR-12 needs to hold
  (without it a leader admitted in the other group during the split, whose
  identifier is the smaller, never starts the merge and the other waits to
  be named); no message is lost; and no device is in neither summary of a
  merge. (1) A decided merge leaves one group fewer, and a merge that does
  not decide is dropped within `SILENCE_TIMEOUT` of its partner's last
  evidence, starting no epoch; so N − 1 merges decide, and the epoch rises
  by N − 1. That is the count without loss, not a maximum: a device in
  neither summary leads a group of one at once (P-BOTH-03), a member
  refused leaves (P-MAX-07), and the rule of a leader that resumed or the
  fallback of a follower of the kept group makes a follower elect
  (P-RESUME-04, P-KEPTFOLLOWER-01); outside the conditions the same rules
  apply to the groups that are left, each such event costing one more
  merge. (2) A merge goes from a smaller identifier to a larger, and a
  leader in a merge takes no other, so no leaders wait in a ring. (3)
  Within `HEARTBEAT_INTERVAL` of the links carrying again every leader
  hears every live leader as Pairs defines them (P-PAIR-10: the leader
  that a follower's `Heartbeat` names counts, while the leader itself is
  heard by any route; a device away or leaving does
  not, since it would otherwise hold every merge while its identifier is
  the smallest), a leader that stopped leading being shown by its next
  `Heartbeat`, and within `SILENCE_TIMEOUT` more every merge
  started on views that differed has decided or been dropped. From then
  on only the smallest leader L starts a merge, only with the second
  smallest M, which nobody else names: L's summary pairs with M's and the
  merge decides. Its kept leader, L or M, is the smallest leader left, so
  it starts the next merge as soon as its catching up ends. (4) Each merge
  then takes at most `HEARTBEAT_INTERVAL` before the next starts, for the
  `merging` field to clear, then `ELECTION_WAIT` and one `ENTRIES_WAIT` for
  the kept leader's catching up: 4 s. N groups meeting at once are thus
  one group within `HEARTBEAT_INTERVAL` + `SILENCE_TIMEOUT` + (N − 1) × 4 s,
  33 s for eight groups of one. That is the bound without loss: it counts
  one page unanswered and no source given up for each catching up, and
  merges started by a `JoinRequest` follow no order. It is outside K4,
  which counts from one leader's silence: two groups still merge in one step. Not taken: pairing each
  leader with the heard leader that D-15 would keep, which needs the sizes
  and last actions that only summaries carry, before any summary is sent;
  pairing all leaders at once in a tournament (first with second, third
  with fourth), about log2 N rounds rather than N − 1 merges, but whose
  pairs depend on each leader's rank among the live leaders, which changes
  as soon as one merge ends, so that a round's pairs no longer agree and
  the argument above no longer holds; one merge at a time per leader with
  a wait after each, which still lets every leader start merges with
  several others and only slows the runaway; dropping a summary from an
  epoch that the receiver's log already contains, which drops some stale
  summaries but leaves the order of merges to chance.

- **A member numbered disconnected that still follows its leader is
  readmitted at its `Heartbeat`, with no merge.** Decided on 2026-12-22
  after slice 5's end-of-slice code review (F3), before any build of slice
  5 is deployed; it changes no message, so `PROTOCOL_VERSION` stays 2. A
  member silent a little longer than `SILENCE_TIMEOUT` on open links, its
  heartbeats out of phase with the leader's, was numbered disconnected
  while its own timer never fired: it started no epoch, so no merge came,
  and `participant-rejoined` came only from a merge; reading a code did
  not help either, the two being one group. It stayed listed disconnected
  for good, the app paused with two participants. The leader now readmits
  it when it hears it follow in its epoch; the member's own resync, now
  answered, repairs a gap first. Not taken: the member acting as cut off
  when it applies its own disconnection, starting an epoch of its own and
  then a merge, which costs an epoch, a merge `Snapshot` and SC-28's
  checks for a member that lost nothing; readmitting on any message from
  the member, such as a relayed copy sent before its disconnection; the
  leader resyncing it before it numbers the entry, which the rule that
  sends no `Snapshot` to a member listed disconnected forbids, so that a
  device of another branch never takes a resync for its merge `Snapshot`
  (step 5c's second code review, G2).

- **A resumed leader's higher epoch ends its followers' wait at once.**
  Decided on 2026-12-22 after slice 5's end-of-slice code review (F4),
  before any build of slice 5 is deployed; it changes no message, so
  `PROTOCOL_VERSION` stays 2. A leader that reloads its page and comes
  back through a code before its followers' `SILENCE_TIMEOUT` passes,
  which a person who reloads and scans at once does, found them still
  following it in its saved epoch: they read its new epoch as another
  live leader and told it so with `GroupSeen`, which it drops as naming
  itself, its `JoinRequest` went back to it through its own follower, and
  the session never came back. Its epoch above the saved one, which it
  starts anyway at its resumption, is the signal: no new field is needed.
  Checked against SC-25 and the return path: the followers' election
  runs as after a silent leader, so SC-23's screens and the announcements
  of a return are the same as when the code is read after
  `SILENCE_TIMEOUT`; the merge's decision by D-15 keeps the actions that
  the followers' group numbered since the reload, so the device shows the
  current app state (SC-25's Then step). Not taken: the resumed device
  waiting `SILENCE_TIMEOUT` before its summary or its `JoinRequest`, which
  delays every return by 4 s and still fails when a follower missed the
  leader's last messages for a shorter time; a flag in the envelope or in
  `JoinRequest` saying that the sender resumed, a new field that tells no
  more than its epoch; the follower answering the resumed device's
  summary as a group of its own without an election, which leaves the
  other followers of that epoch with no leader.

- **`GroupSeen` names only a device that still leads.** Decided on
  2026-12-22 after slice 5's end-of-slice code review (F5), before any
  build of slice 5 is deployed; it changes no message, so
  `PROTOCOL_VERSION` stays 2. A follower repeated `GroupSeen` while it
  still heard the named device, whose `Heartbeat` named another leader by
  then: its leader started a merge with a partner that leads nothing,
  dropped it `SILENCE_TIMEOUT` later, and the true `GroupSeen` and the
  other group's heartbeats always found that merge under way, without
  end in the fake clock. The follower now names and repeats it only while
  the named device's last `Heartbeat` names no other leader in an epoch
  not below the latest in which a message showed it leading, the repeat
  naming that epoch; a leader drops one naming a device whose last
  `Heartbeat` it heard names another leader in an epoch not below the
  `GroupSeen`'s, and no message that shows it that device leading in such
  an epoch makes two groups meet. The epoch condition keeps a `Heartbeat`
  heard before a split, when that device still followed the receiver's
  leader, from stopping the `GroupSeen` that links the groups again. Not
  taken: a shorter drop timer for a merge started on a `GroupSeen`, which
  only shortens each stale round; the follower checking nothing and the
  leader alone dropping, which still lets a follower that hears the device
  while its leader does not start such merges.

- **A follower's part of a merge ends when it stops following its
  leader.** Decided on 2026-12-22, before any build of slice 5 is
  deployed; it changes no message, so `PROTOCOL_VERSION` stays 2. A scratch
  test confirmed the bug during the review of the as-is diagrams of the
  session logic (on the `docs/as-is-diagrams` branch), and the review of
  the to-be design (`docs/reviews/platform-06-to-be-refactoring.md`, F4)
  widened it. Before this rule, a part decided for its own leader's branch
  ended only at that leader's `EpochStarted` or at its `Heartbeat` above
  both summaries: when that leader fell silent first, the part stayed for
  good; the device, elected, still showed a merge under way, answered every
  returner busy, and its `Heartbeat` named the other leader as its partner,
  which kept that leader's undecided merge alive, so the two groups never
  merged. An undecided part had the same state, until its own timer, after
  its leader's `Away`, `Leave` or `Heartbeat` naming a newer leader. The
  parts decided for the other leader's branch are left out: they end at the
  merge's `EpochStarted`, its merge `Snapshot` or its abandon, and an
  election there would cross branches. Costs: a device whose branch the
  merge kept may then lose its actions in the next merge, its group now
  smaller than the other (D-15), and be told `actionsDiscarded`, which is
  right for that merge though unexpected after the first; a follower whose
  undecided part ends because its leader decided against its own branch and
  follows the partner loses its way into that merge and comes back by an
  election and a second merge. That election relies on P-ELECT-02: a later
  `Heartbeat` of the former leader does not start again an election under
  way, which the code did not keep until a review of this rule found it
  (`docs/reviews/platform-06-protocol-kept-follower-r2.md`, F1). Options
  not taken: a timer of its own on the part, which would end it
  `SILENCE_TIMEOUT` late and add a wait that no message ends; ending it at
  the leader's silence alone, which leaves the same state after its `Away`,
  its `Leave` or a `Heartbeat` naming a newer leader; ending it as at the
  leader's `EpochStarted`, which tells a device cut off from the others that
  it is connected again; abandoning it as a device decided against its own
  branch does, which tells it that it could not link again while no outcome
  was reached; covering only a decided part, which avoids the second merge
  above but leaves an undecided part in that state until its timer.

- **A follower of the kept group whose merge `EpochStarted` was lost asks
  for it again.** Decided on 2026-12-22 after slice 5's end-of-slice code
  review (F6), before any build of slice 5 is deployed; it changes no
  message, so `PROTOCOL_VERSION` stays 2. Such a follower ended its part of
  the merge at its leader's `Heartbeat` in the higher epoch, and its log
  was repaired, but it stayed in the older epoch for good, and took part in
  a later election one epoch behind. The `ResyncRequest` that a device in
  both summaries already sends, which the kept leader answers with its
  merge `EpochStarted` again, now covers it too, at each such `Heartbeat`.
  Not taken: the follower adopting the epoch of its leader's `Heartbeat`
  without an `EpochStarted`, which would follow a leader that never named
  it, and send no `EpochAck`, so that the leader's catching up would not
  count it; the leader resending its `EpochStarted` to every member whose
  `Heartbeat` shows an older epoch, unasked, which also reaches devices of
  the other group that wait for their merge `Snapshot`.

- **Logs and epoch histories are bounded, each history cut at its log's
  base.** Decided on 2026-12-22 after slice 5's end-of-slice code review
  (F1), before any build of slice 5 is deployed, so `PROTOCOL_VERSION`
  stays 2. The epoch history grew by one start for each epoch that numbered
  an entry, for the life of the session, each merge and each return after
  a reload costing one or two epochs, while `Snapshot`, the group summary
  and the saved record refused more than 16 starts: an evening of games
  with phones that lock reaches that, and the device then stayed apart for
  good, its messages dropped as invalid. The log grew without bound too, in
  the saved record. A device now keeps `MAX_LOG` entries and the history
  from its base's entry epoch on, at most `MAX_LOG` + 1 starts
  (`MAX_HISTORY`), a bound that follows from the log's rather than from a
  guess at the number of epochs. The fork point is read where both
  histories cover the same sequence numbers; one that comes before is
  taken as 0, so that every entry of the device's log counts as replaced:
  exact when its own history starts after the fork, an over-count only
  when the kept branch numbered more than `MAX_LOG` entries since the fork,
  a long split, where SC-28's message may then tell of discarded actions
  that the kept branch also holds. Not taken: sending in each summary or
  snapshot only the starts after the receiver's fork point, which needs
  each receiver's history before sending, while a summary goes to
  everyone; cutting the history at a point that every member
  acknowledged, which a disconnected member never acknowledges, so that
  the history still grows during a long absence; a larger `MAX_HISTORY`
  alone, which only moves the limit; keeping the whole log, which lets the
  saved record grow without bound too. The cut of the history at the base
  was replaced by a bound on its count (the entry below).

- **The epoch history is bounded by its count, not by the log's base.**
  Decided after the review of the liveness rules
  (`docs/reviews/platform-06-architecture-and-adr-liveness.md`, L2), placed
  by the to-be design and written here on 2026-12-24, before any build of
  slice 5 is deployed; it changes no message, so `PROTOCOL_VERSION` stays 2.
  A history cut at the base has one start after any `Snapshot` adopted, and
  every return is a merge `Snapshot` in a new epoch: with three phones, Dan's
  phone locks (the fork), Chloe reloads and returns, the leader locks and
  Chloe leads, Dan returns; no number that both histories covered had the
  same entry epoch, the fork point fell to 0, and Dan was told that its
  actions were discarded when none was. The same fallback reached a member
  more than `MAX_LOG` behind, which may be told `actionsLost` for actions
  that the leader holds. Keeping the latest `MAX_HISTORY` starts, those of
  an adopted `Snapshot` included, is the same size bound and reaches further
  back than the log: the three-phone case gives the exact fork. The cases
  that still over-count: a branch that started `MAX_HISTORY` entry epochs or
  more since the fork, whose history no longer reaches it (P-FORK-04), and a
  fork point before the device's base, where the base's `lastAction` counts
  as its own (P-DISCARD-05). Not taken: the cut at the base, the former
  rule, for the case above; a larger `MAX_HISTORY` with the cut, which
  changes nothing, the cut coming from the base; the whole history, which
  grows with the session.

- **What dropped entries said that a merge needs is kept with the base.**
  Decided after the review of the liveness rules (L3), written here on
  2026-12-24, before any build of slice 5 is deployed; it changes no
  message, so `PROTOCOL_VERSION` stays 2. Two more things than those that
  the log was said to serve were read from it: the summary's `left`, the
  `participant-left` entries of the log, and step 5's action entries after
  the fork. A member that left more than `MAX_LOG` entries before the groups
  met stayed a member of the kept branch for good, listed disconnected and
  keeping its place (SC-26); a device whose own actions were dropped from
  its log was not told that they were discarded. The identifiers of the
  members whose `participant-left` was dropped are now kept with the base,
  the latest `MAX_PARTICIPANTS`, the bound of `left`, since the last
  `Snapshot` adopted, and the saved record holds them (P-LOG-07); the base's
  `lastAction` after the fork counts as an action of its own, an over-count
  when it was another participant's (P-DISCARD-05). Not taken: a larger
  `MAX_LOG`, which only moves the limit and grows the saved record; sending
  the dropped entries in the summary, which `MAX_MESSAGE_SIZE` does not
  allow with a full app state; saying nothing, which leaves a member that
  left in the session for good, and tells nothing of discarded actions.
  The bound of `left` is on the whole list, those of the log counted first
  (review of the 5g rules, `docs/reviews/platform-06-protocol-5g-rules.md`,
  G1): with the log's departures and the base's added up, a leader that
  never adopts a `Snapshot` can reach nine departures over an evening, and
  a summary with nine fails validation, dropped by every receiver, so the two
  groups never merged (two devices whose leader's log held 9 or 10
  departures stayed apart, run on the code of slice 5). The latest
  `MAX_PARTICIPANTS` are sent, the oldest cut: a member whose departure is
  cut stays a member of the kept branch, listed disconnected and keeping
  its place, which needs more than eight departures in one group since its
  last `Snapshot`. A departure is lost too when the device that later leads
  adopted a `Snapshot` after it (G9): a `Snapshot` carries no departure, and
  every return is a merge `Snapshot`, so a phone that locked, came back,
  then leads its group against a group that split off before the departure
  sends an empty `left`, with the same cost; it was so before the log was
  bounded. Not taken for the bound: a larger `left`, which only moves the
  limit and needs a new version of the summary; the base's part bounded
  alone, which still exceeds the decoder's bound. Not taken for the
  `Snapshot`: a field carrying the departures, possible while no build of
  slice 5 is deployed, for a case that needs a departure, a split before it
  and a return after it on the device that then leads.

- **A leader takes a summary that names it from a leader that one of its
  members names.** Decided after the review of the liveness rules (L1),
  written here on 2026-12-24, before any build of slice 5 is deployed; it
  changes no message, so `PROTOCOL_VERSION` stays 2. A leader admitted in
  the other group during the split, which step 4 supports, is no member of
  the other leader's replica: when its identifier was the smaller, its
  summary was dropped, and the other leader, which knew of it through a
  follower's `Heartbeat`, waited to be named; the groups stayed apart for
  good (reproduced on the code of slice 5, 4 of 4 seeds). The evidence that
  already makes a leader count that leader as alive, a member's latest
  `Heartbeat` naming it, now also lets its summary start the merge
  (P-PAIR-12), which the argument for merges one pair after another needs
  (above). Not taken: any summary that names the leader, whatever its
  sender, which lets a sender unknown to every member, such as another
  session's device on a QR link before its refusal, start a merge; the
  larger leader starting the merge when it hears the smaller only through a
  follower, which breaks the order from the smaller identifier to the
  larger that keeps leaders out of a ring.

- **A device decided against its own branch abandons the merge when its
  kept leader stops leading or loses its own next merge.** Decided after the
  review of the liveness rules (L5), written here on 2026-12-24, before any
  build of slice 5 is deployed; it changes no message, so
  `PROTOCOL_VERSION` stays 2. Merges that follow one another at once make
  the kept leader of one the discarded leader of the next, a larger group or
  a tie lost; a device still without its first merge `Snapshot` then dropped
  the new kept leader's `EpochStarted`, started no election, and never
  abandoned, since its kept leader was still heard. It now abandons at its
  kept leader's `Heartbeat` naming another leader, in an epoch not below
  that of its kept leader's summary (P-VANISH-10); its group meets the new
  kept group as any. A kept leader decided against its branch in the next
  merge follows that merge's `EpochStarted` before its `Snapshot`, so its
  next `Heartbeat` names the new kept leader: the review of the 5g rules
  (G8) found that a second case, the kept leader's `Heartbeat` naming itself
  in a later merge that the device decides against it from the two
  summaries, came one second before that `Heartbeat` only, cost two more
  summaries kept on each device and could fire on a pair dropped undecided;
  it was removed, with its state. Not taken: an election at that
  `Heartbeat`, which would cross branches (P-ELECT-07); following the new
  kept leader's `EpochStarted`, whose branch the device does not hold;
  waiting for the kept leader's silence, which does not come; the second
  case above, for its cost.

- **A device decided against its own branch abandons the merge when its kept
  leader has not decided it `JOIN_RETRY` + `HEARTBEAT_INTERVAL` later.**
  Chosen by the maintainer
  on 2026-12-24 among the two rules that the review of the to-be design
  proposed (`docs/reviews/platform-06-to-be-refactoring.md`, F5), before any
  build of slice 5 is deployed; it changes no message, so
  `PROTOCOL_VERSION` stays 2. With one summary lost, leaders A, the smaller
  identifier, and B meet; B decides that A's branch is kept, but its summary
  never reaches A: A waits in its undecided merge, its evidence timer
  re-armed by each `Heartbeat` of B that names it in `merging`, and B waits
  for a merge `Snapshot` that A never sends, A still heard; the groups
  stayed apart for good. The kept leader starts the merge's epoch at once
  when it decides, so its `Heartbeat` still in an epoch not above the
  summaries', `JOIN_RETRY` + `HEARTBEAT_INTERVAL` after the decision, shows
  that it never decided: the device abandons (P-VANISH-11), B's `Heartbeat`
  no longer names A in `merging`, A's merge ends on its own timer, and the
  groups meet again as any. The `HEARTBEAT_INTERVAL` beyond `JOIN_RETRY`
  was added after the review of the 5g rules (G7): when the kept leader is
  a returner that leads its group, its second `JoinRequest`, which brings
  the lost summary again, fell at the same instant as the abandon, which
  could pre-empt a repair that was arriving. The merge's `EpochStarted`
  that the device followed counts as showing the decision too, beside the
  `Heartbeat` (round 2 of that review, H2): when the kept leader's catching
  up lasts, its first `Heartbeat` in the merge's epoch can fall on the
  timer's own instant (3 of 60 runs of a prototype, at heartbeat phase 0),
  and the device, which already follows that epoch, would abandon for one
  merge more; not taken there: stating that tie as a cost. It costs `JOIN_RETRY` +
  `HEARTBEAT_INTERVAL` + `SILENCE_TIMEOUT` before the next merge, and
  covers any cause of the kept leader not deciding, not only this one, but
  one: a kept leader whose epoch rose for another reason without deciding
  this merge, its own merge dropped because the partner's `Heartbeat` did
  not reach it, then a merge with a third group, is above both summaries,
  so the rule does not fire, its `ResyncRequest` is not answered, and both
  groups wait until a page is reloaded or a code read (P-NEWQR-01); it
  needs loss one way for `SILENCE_TIMEOUT`, and is accepted. Not taken: a
  leader that counts as evidence only a partner's `Heartbeat` in an
  undecided merge, the partner sending its summary again on that evidence,
  which is faster but needs a field saying whether the merge is decided, and
  covers only this case; leaving out a merge whose kept leader is its
  returner, in place of the extra `HEARTBEAT_INTERVAL`, which leaves that
  merge's lost summary uncovered; a general end, two `JOIN_RETRY` requests
  unanswered while the kept leader's `Heartbeat` names no partner or
  another one in `merging`, for the narrow case above, one more rule and
  test for a case that needs loss one way for `SILENCE_TIMEOUT`.

- **A follower keeps aside a summary that names its own leader, whatever
  its sender.** Decided after the review of the 5g rules
  (`docs/reviews/platform-06-protocol-5g-rules.md`, G2), written here on
  2026-12-24, before any build of slice 5 is deployed; it changes no
  message, so `PROTOCOL_VERSION` stays 2. P-PAIR-12 let a leader take the
  summary of a leader admitted in the other group during the split, but
  that leader's followers still dropped it, the sender being no member of
  their replica: they held one summary, never decided, and reached the kept
  leader by an election and a resync, a follower with an action of its own
  told `actionsLost` where SC-28 says `actionsDiscarded` (35 of 35 runs of
  a prototype on the code of slice 5; with the follower keeping that
  summary aside, `actionsDiscarded` in 29 of 29). The follower now keeps
  aside a summary that names its own leader in `to`, one per leader
  (P-MEET-07); it decides on it only as a pair with its own leader's
  summary, so a foreign device gains nothing. Not taken: keeping only a
  summary whose sender a member's `Heartbeat` names, as the leader does,
  which a follower that does not hear that member never meets; keeping any
  summary, whatever its `to`, which lets a foreign device fill the
  follower's records; leaving the follower to its election, for the wrong
  message.

- **A follower's part decided for its own leader's branch ends when that
  leader drops the merge undecided.** Decided after the review of the 5g
  rules (G3), written here on 2026-12-24, before any build of slice 5 is
  deployed; it changes no message, so `PROTOCOL_VERSION` stays 2. A
  follower that decided for its own leader's branch had no exit when its
  leader's merge ended undecided, which is how a lost summary ends on the
  followers of the leader that waited for it (P-VANISH-11): it held its
  decision, sent no `GroupSeen` and offered no forwarded handshake for good
  if the other group was gone (57 s later in 17 of 17 runs on the code of
  slice 5). A leader that decides to keep its branch starts the merge's
  epoch at once and names its partner in `merging` until it has caught up,
  so its `Heartbeat` naming no partner, or another one, in an epoch not
  above the summaries' shows a merge dropped undecided: the follower's
  part ends there, as an undecided part does (P-KEPTFOLLOWER-04). Not
  taken: a timer of its own on that part, which could end a decided
  merge before its `EpochStarted` comes late, where the leader's
  `Heartbeat` tells the two cases apart at once; waiting for the leader's next merge or election,
  which may never come. A later summary of that leader naming another
  leader replaces the part (P-KEPTFOLLOWER-05), chosen by the
  maintainer; not taken: dropping that summary, which left the follower
  out of the new merge until its leader's next summary. The other leader's
  summary that came first is not kept aside during the decided part, also
  the maintainer's choice; not taken: keeping it aside, which would let the
  new part decide at once whatever the order of the two summaries.

- **Each source of the live leaders heard has its end.** Decided after the
  review of the 5g rules (G6), written here on 2026-12-24, before any build
  of slice 5 is deployed; it changes no message, so `PROTOCOL_VERSION`
  stays 2. The list of live leaders that a leader hears had no end for a
  leader that only a `GroupSeen` named, which stayed for good: a ghost with
  a smaller identifier held every merge that the receiver could start
  (P-PAIR-11). A leader now counts while something of it, or naming it,
  was heard within `SILENCE_TIMEOUT`; one named by `GroupSeen` for
  `SILENCE_TIMEOUT` + `HEARTBEAT_INTERVAL` after the latest, since a
  follower repeats it every `SILENCE_TIMEOUT`; one named by a member's
  `Heartbeat` also needs a message of its own heard within
  `SILENCE_TIMEOUT`, by any route, its summary included, since a member's
  `Heartbeat` goes on naming a leader that vanished until that member
  follows another (P-PAIR-10). This differs from the code of slice 5,
  whose `canLead` and `isHeard` count a device never heard as heard (round
  2 of that review, H5): there the leader with the smaller identifier
  starts toward a leader admitted in the other group having heard nothing
  of it; under the rule it waits until that leader's own messages arrive,
  through a relay, which costs up to `HEARTBEAT_INTERVAL` (one session at
  2 s in place of 1 s in the L1 case, 24 of 24 runs of a prototype), and
  the code changes. Not taken: a `GroupSeen` source
  bounded by `SILENCE_TIMEOUT` exactly, which drops a leader between two
  repeats of a follower; the member's `Heartbeat` alone for the leader it
  names, which keeps a vanished leader for as long as its members take to
  elect.

- **A kept leader still catching up keeps its merge through a QR handshake,
  and abandons it when it follows another leader.** Decided with the
  maintainer on 2026-12-22 during the to-be design (as-is findings F06 and
  F07, `docs/reviews/platform-06-to-be-refactoring.md`), written here on
  2026-12-24, before any build of slice 5 is deployed; it changes no
  message, so `PROTOCOL_VERSION` stays 2. A kept leader that read a code
  while it caught up dropped its merge to start a return, so it never sent
  the merge's `Snapshot`, and the other group's participants waited for it
  while it stayed heard; one whose page was hidden followed another leader's
  `EpochStarted` and kept its merge until its next election, sending no
  `GroupSeen` meanwhile, and the records of the members its `EpochStarted`
  refused stayed: leading again, it answered such a member's
  `ResyncRequest` with that old `EpochStarted`, which made it leave. Now the QR handshake waits for the end of the merge, its
  `JoinRequest` sent at `JOIN_RETRY` (P-KEPTLEADER-08), and following
  another leader abandons the merge, which the other group's participants
  then abandon too (P-KEPTLEADER-07, P-VANISH-10). Not taken: ending the
  merge at the QR handshake, the former behaviour, for the wait above;
  keeping the merge after following another leader, a merge that no longer
  has a leader to finish it. A leader that reads the code of a participant that
  follows it, which a kept leader's wait makes more likely, ends its
  handshake at that follower's answer (P-SUMMARY-14), chosen by the
  maintainer; not taken: ending the handshake at the merge's end only when
  the link's peer then follows this leader, which left the same case
  without a merge open.

- **A returner's `JoinRequest` during another merge.** Decided by the
  maintainer on 2026-12-26, before any build of slice 5 is deployed; it
  changes no message, so `PROTOCOL_VERSION` stays 2. A QR handshake started
  as a returner asks for its group's summary each time its `JoinRequest`
  is due. During an undecided merge, or a part decided for its own leader's
  branch, the return replaces that merge (P-SUMMARY-15), the behaviour of
  the code before, now written; not taken: waiting for the end of that
  merge, up to `SILENCE_TIMEOUT`, for a merge that the return may replace
  anyway. Decided against its own branch, or in both summaries, the device
  keeps its merge and its `JoinRequest` waits for its end (P-SUMMARY-16),
  as P-NEWQR-01 already treats the two alike; before, the
  `JoinRequest` ended the merge with no abandon, and the device kept its
  kept leader's entries aside for good. Not taken: abandoning the merge as
  a new QR handshake does (P-NEWQR-01), which would drop a decision that
  its merge `Snapshot` may still complete.

- **The wait for a smallest leader that hears nothing of the waiting leader
  lasts as long as the link that tells of it.** Decided on 2026-12-26 by the
  maintainer. F2's row asked whether P-PAIR-11's waits end when the smallest
  live leader never answers. Measured: Ana alone, Chloe leading Dan, Ben
  alone, the link between Dan and Ana carrying only from Ana for
  `SILENCE_TIMEOUT` before Chloe and Ben hear each other: Chloe and Ben wait
  for Ana and stay two groups, for the 200 s measured at one heartbeat phase
  and the 30 s measured at five; once that link closes, they are one session
  within 4.1 to 5 s. When the one-way link and the link between Chloe and Ben
  carry again at once, Chloe and Ben merge before Ana is on their lists. The
  same three groups with that link carrying both ways are one session within 5
  s. Its review built the two waits of a list kept by `GroupSeen` alone, each
  120 s without a merge and one session 1 s after the one-way link closed:
  Ana, leading Dan, waiting on Chloe's last `Heartbeat` heard, which named
  another partner, the link between them carrying only from Ana; and Ana
  alone, the smallest, whose summary to Chloe went over the link between them
  that carried only toward her (P-PAIR-14). With that link dead both ways, the
  merge was done within 6 s. Nothing that a device does changes, since a link
  that carries one way is one that the transport ends. Not taken: a leader
  that passes over a smallest leader, free, that has sent it no summary within
  `JOIN_RETRY`, which changes P-PAIR-11's order of merges in every
  arrangement, chains included, for a case that the transport ends.
- **A leader starts no merge on a summary of a leader whose merge it kept on
  another summary of that epoch.** Decided on 2026-12-26 by the author on the
  maintainer's standing instruction to take the recommended option; it changes
  no message, so `PROTOCOL_VERSION` stays 2. The review of P-VANISH-12 found,
  in a chain of six groups of one, each leader hearing only its neighbours, 4
  of 1440 orders and phases that never end: two leaders, each having kept its
  own branch of one merge decided on a summary of the other of one epoch
  listing other members than the other's own, merged again on the other's
  summary of that epoch, each keeping its branch again, at one instant of the
  clock, the epoch rising without bound (P-PAIR-13). Present since
  P-SUMMARY-17, which lets a leader's summaries of one epoch list different
  members more often. Measured over every order and two phases: six groups,
  1440 of 1440 one session with the rule, at most 16 s; five groups, 240 of
  240; seven groups, without the rule 10008 of 10080 one session, 64 never
  ending and 8 never one session, with it 10072 and the same 8, at most 17 s,
  an open point of F2's row. Every other test passes; the seeded fuzz never
  reaches the rule, its digests identical to the code without it. Its review
  found that the first form, without the `Heartbeat` exception, blocked for
  good two groups whose kept leader's merge messages to the other leader were
  lost for over 3 s, that leader readmitting a member in its epoch; with the
  exception they are one session within 1 s. Not taken: dropping any summary
  of that leader and epoch, whatever its members, which loses a summary with
  the same members that a merge still needs (one fuzz seed, five devices, then
  never one session); the kept leader keeping both of the other leader's
  summaries of one epoch and deciding on the latest, which needs a merge to
  decide twice; reverting P-SUMMARY-17, whose epoch rise of N − 1 the
  maintainer chose. Its cost: a `Heartbeat` of that leader sent before its own
  decision and arriving after the record lifts the block, and the two leaders
  merge once more.

- **A `Heartbeat` says whether its sender's page is hidden.** Decided on
  2026-12-27 by the author on the maintainer's standing instruction to take
  the recommended option, before any build of slice 5 is deployed; `away` is
  an optional field, absent from a visible page's `Heartbeat`, whose bytes do
  not change, so `PROTOCOL_VERSION` stays 2 (P-VERSION-09). L8's seeded
  convergence run found that `Away` and `Back` are sent once: a device that
  missed a `Back`, because a split dropped it, a link had closed or it had no
  link yet, held the sender away for good, did not count it among the live
  leaders (P-PAIR-10) nor rank it, and two groups whose leaders heard each
  other never merged: 6 of L8's 600 runs, all of this one class, each a
  leader holding the other group's leader away; with P-ELECT-08 the 600
  agree. A hidden page keeps sending its `Heartbeat`, so the field is what
  tells a visible page's `Heartbeat` from a hidden one's. Its cost, as
  before this rule: a lost `Away` is not repaired. Measured: three devices,
  a hidden follower's `Away` lost on the way to the third, the leader
  silent: the third ranks the hidden follower, skips it and leads a new
  epoch without it, which stays two groups for as long as that page is
  hidden, and one session 15 s after it is shown. Not taken: a `Heartbeat`
  with `away` also marking its sender away, which repairs a lost `Away` too
  (in the same case, the third leads the hidden follower at once; L8 stays
  at 600 of 600), but lets a device follow, in a merge, a leader that it
  already holds away, and a member away is silent only once no route
  reaches it: with that leader silent and its links open, no election
  starts until the transport closes the link, and one test, two hidden
  pages and a silent leader, fails on it; that the hidden page's group
  merges again once it is shown was preferred to a wait that only the
  transport ends; forgetting the mark when the sender falls silent, which
  needs no field but never applies while the link stays open, whatever the
  split's length (the three tests of this rule fail with it, L8 stays at
  600 of 600); a hidden page that sends no `Heartbeat`, a `Heartbeat` then
  meaning a visible page, which leaves a hidden follower's leader and last
  entry unknown to its group (P-SUMMARY-17, catching up) and fails four
  tests.

- **A decided device abandons a merge that its kept leader still shows
  undecided with it.** Decided on 2026-12-26 by the author on the maintainer's
  standing instruction to take the recommended option, before any build of
  slice 5 is deployed; it changes no message, so `PROTOCOL_VERSION` stays 2.
  F2's row of leaders that do not all hear each other found a deadlock: in a
  chain of groups of one, each leader hearing only its neighbours, two leaders
  stay each in a merge with the other, one decided on an older summary and
  awaiting a merge `Snapshot`, the other undecided and awaiting a summary
  (P-VANISH-12). Measured over every order and two heartbeat phases: five
  groups, 4 of 240 runs never one session with P-SUMMARY-17, none before it,
  and 240 of 240 with the abandon, at most 15 s; six groups, 12 of 1440 runs
  deadlocked before P-SUMMARY-17 and 36 with it, none with the abandon. Six
  groups also show a loop that this rule does not end: in 4 of 1440 runs two
  leaders decide one merge on summaries of one epoch listing different
  members, each keeps its own branch, and they merge again at once without
  end; it is not this rule's case: P-PAIR-13 ends it. Five groups with one
  of two devices, 1200 runs: the rule ends 4, its leader's follower following
  the abandoning leader; 4 others, a chain with Chloe's group of two at an end,
  never become one session with or without it, an open point of F2's row. The
  seeded fuzz never reaches the rule: 588 of 600 with and without it, the
  digests identical. Its cost: a kept leader still catching up at the second
  `JOIN_RETRY`, past 10 s after the decision, is abandoned too, and the groups
  meet again; none was seen in the fake world, where catching up took 7 s at
  most with eight devices. Not taken: the abandon at the first `JOIN_RETRY`,
  which ends a merge whose summary was lost one `HEARTBEAT_INTERVAL` before
  P-VANISH-11 does, and abandons a kept leader that is catching up as usual;
  the device deciding again on a newer summary of the same leader, which needs
  it to keep summaries aside while decided, against P-KEPTFOLLOWER-05's and
  P-MEET-07's choice; the kept leader resending its summary on a decided
  partner's `ResyncRequest`, which needs the leader to tell a summary already
  used from a lost one.

- **A member's `EpochAck` counts as its `Heartbeat` in linking groups again.**
  Decided by the maintainer on 2026-12-26 after the measurement of F2's bound,
  before any build of slice 5 is deployed; it changes no message, so
  `PROTOCOL_VERSION` stays 2. N groups of one meeting at once after an outage
  (75 runs: 3, 4, 5, 6 and 8 devices, outages of 6, 10 and 30 s, five
  heartbeat phases) converged within F2's time bound, but the epoch rose by 2,
  5, 9, 13 and 21 above its value at the outage's end, not by N − 1: the kept
  leader of a merge starts the next one as soon as its catching up ends,
  before the followers that it has just gained have sent a `Heartbeat` in its
  epoch, so each such follower, its last `Heartbeat` naming itself as the
  leader of its group of one, was left out of the summary, in neither summary
  of the next merge, and cost one more. With the `EpochAck` counted
  (P-SUMMARY-17) the epoch rises by exactly N − 1 in every run, eight devices
  are one session within 10 s instead of 23 s, and the seeded fuzz gives the
  same 588 of 600 runs as before. Not taken: leaving out a member only for a
  `Heartbeat` in an epoch not below the leader's, which also gives N − 1 but
  fails two convergence tests: a device in neither list of a merge that meets
  the kept group again, and a kept group's follower whose leader went away;
  documenting the higher count and keeping the rule, which kept the time bound
  but left the extra merges.

- **A follower sends one `ResyncRequest` before it ends a leadership that
  seems resumed.** Decided after the review of the liveness rules (L6),
  written here on 2026-12-24, before any build of slice 5 is deployed; it
  changes no message, so `PROTOCOL_VERSION` stays 2. The rule of a leader
  that resumed ended live leaderships too, on a follower with no merge under
  way that saw its leader in a higher epoch: its leader's summary and merge
  `EpochStarted` both lost, or its undecided part ended by its timer just
  before the decision. It elected, led a group of one, and came back by a
  merge: a member that never lost contact showed SC-23's state, lost its
  seniority, and what it numbered alone was discarded. One `ResyncRequest`,
  which the kept leader already answers with its merge `EpochStarted`, and
  a wait of `HEARTBEAT_INTERVAL`, now tell the two apart (P-RESUME-04); a
  resumed leader's return costs that second more. A follower whose leader's
  `EpochStarted` after an abandon was lost is not covered, no answer
  bringing it, and still comes back by a merge. The window of a follower of
  the kept group counts from the `Heartbeat` that ended its part
  (P-KEPTFOLLOWER-03). Not taken: stating the three cases and their cost
  only, which leaves them; a wait of `SILENCE_TIMEOUT`, which delays every
  real return by 4 s.

- **Over the app's maximum, the other group's newest are refused, named
  in the kept leader's `EpochStarted`.** Decided on 2026-12-22 during slice
  5's design review, under the maintainer's standing go for Step 6, and
  recorded under D-15 (made precise on 2026-12-22),
  before any build of slice 5 is deployed, so `PROTOCOL_VERSION` stays 2.
  A disconnected participant keeps its place, so only newcomers admitted
  in both groups during the split can exceed the maximum, which makes the
  case rare; the places are counted once the other group's departures are
  applied. The newest of the other group go: the kept group's app goes on
  with every participant it holds, and the refused device is told that the
  session became full and that what it did was discarded. `refused` in
  `EpochStarted`, sent again to each on its next request, replaces one
  `JoinRefused`, which, lost, left the device waiting for good, and which
  any member could send; the device forgets the session only once the kept
  leader of its own decided merge names it, and sends `Leave` first, so
  that its group never keeps it as a member that does not come back. Not
  taken: refusing by join order across both groups, which needs join
  times that both groups agree on and could remove a participant of the
  kept group whose app is running; keeping everyone over the maximum, which
  an app whose rules fix the number of participants cannot take; refusing
  the merge, which leaves two groups of one session that never link again.
  A known cost, accepted: the kept leader sends `EpochStarted` before it
  catches up, so a refused device may leave and the kept leader vanish
  afterwards; the others of its group then abandon the merge and go on
  with their own log, a place free, and the device has left a session
  that would have kept it. Leaving only once an entry or a `Heartbeat`
  shows the kept leader caught up in the merge's epoch would keep it, at
  the cost of one more condition for a case that needs both groups to
  have admitted newcomers and the kept leader to vanish within seconds.

## Versioning

- **P-VERSION-01.** Two devices are compatible when each one's
  `PROTOCOL_VERSION` is at least the other's `OLDEST_COMPATIBLE`. The
  Protocol component offers `isCompatible(own, other)` and
  `whoMustUpdate(own, other)`, each with both values.
- **P-VERSION-02.** The check happens on the connection data, before any
  link: their first two bytes are their maker's two values (SC-13), read
  before the rest is decoded ([Connection data](#connection-data)).
  - **P-VERSION-03.** A newcomer that reads an incompatible offer shows the
    refusal and, as its answer, a refusal code: its two values and the kind
    "refusal", nothing more.
  - **P-VERSION-04.** The participant that reads a refusal code, or an
    incompatible answer, shows the refusal too.
  - **P-VERSION-05.** Both devices say which one must update: the one whose
    version is below the other's `OLDEST_COMPATIBLE` (SC-13). The update
    happens at the next start of Qrew (DR-09).
  - **P-VERSION-06.** A forwarded handshake checks the same way; an
    incompatible pair stays unlinked, and a relay carries their messages if
    both are compatible with it.
- **P-VERSION-07.** A page reload can bring a newer build; the device comes
  back through a QR handshake, which checks it again (SC-25).

  **P-VERSION-08.** A saved session that fails validation, such as one saved
  by a build of an older version, counts as no saved session: the device
  does not resume, and keeps its language and sound choice (DR-10).

- **P-VERSION-09.** A later version may add a message type or an optional
  body field and keep `OLDEST_COMPATIBLE`, if older devices can ignore it:
  receivers drop unknown types and ignore unknown fields. Any other change
  raises `OLDEST_COMPATIBLE`.
- **P-VERSION-10.** A later version may change the connection data only
  after their third byte, and keeps the frame that `readVersions` checks:
  the two version bytes, the third byte's kind bits and zero high bits, and
  the sizes (exactly three bytes for a refusal, at least 71 bytes
  otherwise).

## Privacy

| Data                                                                                                                | Leaves the device to                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Connection data: local addresses or `.local` names, ports, ICE credentials, certificate fingerprint                 | Anyone who can see the screen showing the code. The fragment of the offer URL is never sent to the server, and Qrew removes it from the address once read; the camera app may still keep the URL in its own history. The credentials serve one handshake only.                                                                                                |
| Participant identifier, display name, status, link list, whether its device publishes a local address (DR-02)       | Every participant of the session.                                                                                                                                                                                                                                                                                                                             |
| A group summary: the identifiers and display names of a group's members, and whether each publishes a local address | Every participant of both groups of a merge, and the device whose code a returning participant reads, before that device checks `rejoin.session`: a device of another session may receive them, and drops them with the request, answering `otherSession` ([`JoinRequest`](#messages)). Accepted, as participants in the same room trust each other (OUT-02). |
| App actions and app state                                                                                           | Every participant of the session.                                                                                                                                                                                                                                                                                                                             |
| Language, sound and vibration choice                                                                                | Nobody: they stay in the device's saved record.                                                                                                                                                                                                                                                                                                               |

- **P-PRIVACY-01.** Data channels are encrypted by DTLS, between
  participants only. No message goes to any server: no ICE server is
  configured (D-14, K2).
- **P-PRIVACY-02.** Participants trust each other: being in the same room
  and reading a code is the only trust needed
  ([OUT-02](../00-framing/scope.md)). A participant could claim another's
  identifier when coming back; this is accepted, as no goal asks for
  protection between participants.
- **P-PRIVACY-03.** The saved record stays on the device. `Leave` removes
  the session from it and keeps the language and the sound and vibration
  choice; when the last participant leaves, the session ends (SC-29, SC-30).
