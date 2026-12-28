# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Tests that the end-of-slice test strategy review asked for: the shipped
  build comes back to a saved session after a page reload, through its own
  composition root, IndexedDB storage and registry, and shows the home
  screen after Leave (F8, `tests/e2e/shipped/reload.spec.ts`); a reloaded
  participant comes back through a follower, not only the leader (F9).

- Tests that the end-of-slice review found missing (F7, F8): the app is
  told the participant as it was before the change, its status asserted;
  it is told when a participant comes back (the contract's fourth kind);
  `dismissMessage` leaves a message that is not dismissible; a kept leader
  never catches up from a member in both summaries.
- The seeded convergence run of step 5g (L8): 200 seeds of 3, 4 and 5
  devices, 120 s of splits, heals, reloads, hidden pages, lost messages,
  proposals and returns through a code, then every device agrees within 60 s
  (`tests/integration/convergence.test.ts`). The 200 seeds are a sample: 12
  of 3600 runs on later seeds never agree, open points of step 5g.
- Integration tests of step 5g on the fake network: departures past the
  log's bound on either side of a split (P-LOG-07), a lost summary between
  two leaders and a returner as kept leader (P-VANISH-11), a kept leader
  that follows another (P-KEPTLEADER-07, P-VANISH-10), a follower's part
  ended at its leader's `Heartbeat` (P-KEPTFOLLOWER-04), two merges in a row
  (L5), a follower that lost its merge `EpochStarted` (L6), a leader known
  only through a member (L1, P-PAIR-12), a member more than `MAX_LOG`
  entries behind (P-LOG-05), a split in which either branch numbers more
  than `MAX_LOG` entries (P-DISCARD-05), a follower still hearing a former
  leader of the other group that now follows its group's new leader (F5), and
  the fork point after a leader
  that adopted a merge `Snapshot`, with three phones (L2, P-FORK-04), also
  as a unit test; and three groups that meet through a follower's link to
  a third leader, carrying both ways or one way only (P-PAIR-14).
- The to-be design of the session logic for the slice 5 refactoring
  (`docs/platform/04-design/to-be-refactoring.md`): the target structure,
  the split of the leadership runner, decided at a checkpoint, and the merge
  phases with the exits that are rule changes.
- The app contract's `participantsChanged`: once the app has started,
  every replica tells the app, in the leader's order, of each participant
  who joins, comes back, is disconnected or leaves, with that participant
  as before the change and the participants after it, a disconnected
  device's own group of one included; the test app records these events
  (SC-35).
- Repository skeleton: folder layout, community files, devcontainer, PlantUML
  rendering script and CI check.
- `CLAUDE.md` recording the project rules.
- `project-conventions` skill (producer guide and reviewer checklist) and its
  first reviewer report.
- Platform framing (Step 0): vision, goals, success criteria, scope, glossary,
  risk register, topology study and its Manim video sources.
- ADRs 0001 to 0010, including the session topology (full mesh with an
  elected leader).
- `framing` and `architecture-and-adr` skills, and their reviewer reports.
- GitHub Actions workflow lockfile and its verification workflow.
- `feasibility-spike` skill, the platform feasibility spike report with its
  raw logs, and its reviewer report.
- Manim sources of a recap video (framing, decisions, spike, next steps);
  `render.sh` renders either module through `MODULE`.
- `gherkin-scenarios` skill, the platform requirements (Step 1: user stories
  US-01 to US-13, scenarios SC-01 to SC-35) and their reviewer report.
- `use-case-diagrams`, `class-diagrams`, `state-diagrams` and
  `activity-diagrams` skills, the platform analysis (Step 2: use cases, domain
  model, state and activity diagrams) and their reviewer reports.
- `mockups` skill (producer guide and reviewer checklist).
- `sequence-diagrams` skill.
- Platform design, part 1: component diagrams, components, ports, design
  rules, the domain-driven design vocabulary and bounded contexts, and the
  design response to each success criterion.
- Platform mockups: failure text for a camera blocked by an in-app browser.
- Framing decision D-16: an app pauses in a group below its minimum.
- Platform design, part 2: the message protocol (QR connection data, data
  channel messages, epochs, relays, merging groups, versioning, privacy).
- Platform design, part 3: eleven sequence diagrams (QR handshake, its
  failures and the role swap, admission, forwarded handshakes, actions,
  failover, leaving, reconnection, network split, merging groups).
- Platform design, part 4: design classes of the session aggregate, the
  domain's value objects and services, the handshakes and the mesh, the
  protocol, the session logic, the ports and the app contract.
- ADRs 0014 to 0021: zxing-wasm, lean-qr, the compact connection
  data, Paraglide JS, Vite, vite-plugin-pwa, GitHub Pages, and domain-driven
  design.
- `test-strategy` skill (producer guide and reviewer checklist).
- ADRs 0022 to 0028: TypeScript 7, Oxlint, dependency-cruiser, Vitest,
  Playwright, playwright-bdd and axe-core.
- Platform test strategy and traceability matrix (Step 5), with the manual
  protocol and its results file.
- `implementation` skill for Step 6 (vertical slices with TDD, producer guide
  and reviewer checklist).
- Platform slice plan for Step 6 (`docs/platform/05-testing/slices.md`).
- ADR-0029: ship the test app until the shared counter arrives.
- Platform walking skeleton (Step 6, slice 1): on the home screen, choose the
  test app, create a session under a display name or the default one, and
  see the session run with its creator as leader; on a phone or a computer,
  and again offline after one visit. The npm workspaces `packages/core`,
  `packages/sdk`, `packages/ui-kit`, `apps/shell` and `apps/test-app`, with
  English and French catalogs.
- The compact connection data codec (ADR-0016), the Transport and Clock
  ports, the WebRTC transport, the FakeNetwork, the FakeClock and the
  Transport contract suite.
- Checks: type check, Oxlint, dependency-cruiser rules and their samples,
  Vitest unit, integration and adapter tests with branch coverage on the
  domain and the protocol, the build with the catalog and precache scripts,
  the end-to-end harness (SC-01 in Chromium, Firefox, WebKit and on a
  computer, with axe-core), the shipped-build tests (K2, the offline reload,
  a real WebRTC link between two browser contexts, the focus indicator
  reached by keyboard) and the traceability script.
- CI jobs for all of them, and the deployment to GitHub Pages from `main`
  followed by the K2 test against the deployed site (ADR-0020).
- A check, after each deployment, that the deployed site is served over
  HTTPS, as a secure context with the camera API and the offline cache (C4).
- ADR-0030: keep npm's hoisted install layout.
- Reviewer reports of the walking skeleton: implementation, test strategy,
  ADR-0030, class diagrams and mockups; and of the HTTPS check: test strategy
  and implementation.
- Platform local session (Step 6, slice 2): an app waits for its minimum
  number of participants (SC-02); Qrew follows the browser's language, and
  the Language select in every screen's header changes it at once, without
  a reload, for the shell and the apps (SC-32, SC-33); the language and the
  session, with the participant's 128-bit identifier, are saved on the
  device, and persistent storage is asked when a session starts (DR-10,
  DR-16). The Storage port, MemoryStorage, the Storage contract suite and
  the IndexedDB adapter, which bounds its open and checks the record it
  loads; the UI kit's Select, the Disclosure's summary, and the first
  adapter tests of UI kit components; React Aria's locales plugin in the
  build, with a check that only English and French strings ship.
- Reviewer reports of slice 2: implementation, test strategy, class
  diagrams, architecture.
- Reviewer reports of slice 5: mockups and test strategy of the error
  cases, and the liveness rules after the end-of-slice code review; their
  findings feed the coming refactoring design.
- Platform QR connection (Step 6, slice 3): a newcomer joins a session
  through one QR handshake with a participant, by the phone's camera app
  (the offer's URL) or the in-page scanner, under a display name or the
  leader's default one, and an app starts once its minimum is reached
  (SC-03 to SC-07); a link that does not open within 15 seconds of its
  checks leads to a role swap (SC-10, SC-11); the camera view guides a scan
  without sight, with announcements, tones and vibration that can be
  switched off (SC-36, DR-05); no code has a time limit (DR-04) and the
  screen stays on while a code is shown or read (DR-06); the texts follow
  the device's language (SC-34); a device showing its answer that no check
  reaches keeps it beside the offer to swap roles (DR-04), and a participant
  whose camera reads an offer where it awaits the answer takes it as the
  other device's role swap. The Camera, WakeLock, Visibility and Feedback
  ports with their fakes, contracts and browser adapters, the camera scanner
  reading in a Web Worker, the SystemClock, the message codec, the QR code
  image, and the UI kit's progress list, progress bar, switch, camera view
  and header menu. The FakeNetwork can hold a device's links in their
  checks or cut it off (`cutOff`), and the handshake runner keeps the
  newcomer until Welcome (`Newcomer`). K2 now runs while Chromium's fake
  camera films a code.
- Platform networked session (Step 6, slice 4), forwarded handshakes:
  - The Transport port's `publishesRealAddress()`, learnt from a throwaway
    offer that opens no link (DR-02), in the WebRTC transport and in the
    FakeNetwork, which sets it for each device; the Transport contract checks
    that it opens no link. When the throwaway offer's ICE gathering does not
    complete within 2 s, as with no network at all, the candidates gathered
    by then decide.
  - The creator learns it when it creates the session, a newcomer when it
    joins, and the session keeps it for each member.
  - The leader sends each participant-joined entry to the other members,
    which apply it, so that every participant sees a newcomer, not only the
    leader.
  - The newcomer links with every other participant through forwarded
    handshakes (`ForwardedOffer`, `ForwardedAnswer`) that go through its QR
    handshake participant, with no other QR handshake (SC-08), and whose
    connection data are carried whole, never trimmed to a QR code's
    capacity: the device that publishes a local address offers, else the
    smaller participant identifier (DR-02).
  - Each end of a forwarded handshake counts `LINK_OPEN_TIMEOUT` from
    sending its offer or its answer: past it, or with connection data that
    no message can carry, the handshake ends relayed, its link closed, and
    the device tells its links, so that a relay carries the pair's messages
    (SC-09); its entry stays, so that the pair is offered once (DR-02). A
    forwarded link that opened and then closes ends its entry, and the pair
    is offered again.
- Platform networked session (Step 6, slice 4), relays:
  - Each device tells the others its links (LinkState) once it knows who is
    at their other end, routes a message to a participant it has no link
    with through the links that the others told, and relays unchanged a
    message that names another participant.
  - A message to everyone (LinkState, the leader's entries) is relayed to
    the participants that its sender has no link with, and each device drops
    the copies that come by another route.
  - A newcomer may join through a QR handshake with any participant: one
    that is not the leader forwards the newcomer's request to the leader,
    the envelope's `to` naming the leader so that the relays on its route
    pass it on, and the leader's Welcome comes back by the same route.
  - A device forgets a link that closes and, if it knew who was at its other
    end, tells the others its links again.
- Platform networked session (Step 6, slice 4), the leader's order:
  - An app's contract gives its rules, `validate(state, action, proposer)`
    and `apply(state, action)`; the test app appends each action it applies
    to its list and refuses the actions it was given (SC-18).
  - The session numbers an action after its last entry, once the app's
    rules accept it, and applies it; it refuses an action whose counter its
    proposer already had numbered (DR-03), and any action while the app does
    not run. Every replica applies the leader's action entries in the order
    of their numbers, and the protocol's `Entry` carries them, their subject
    and counter the proposer's.
  - A replica proposes under its next counter and keeps its proposals in
    order, dropping none: the first is pending until an entry or a snapshot
    shows it numbered (its counter at most the participant's last numbered
    one) or the leader refuses it, which the protocol's `ActionRefused`
    carries with its reason, `rules` or `paused`; the next is then pending.
  - The session logic's action pipeline admits newcomers on the leader, in
    place of the session logic, and carries the leader's order: the screens
    propose an action (`SessionApi.proposeAction`), which a follower sends
    to the leader (`ProposeAction`) and the leader numbers at once if it is
    its own; the leader numbers each action that the app's rules accept and
    sends its entry to everyone, or answers `ActionRefused`; once a
    participant's pending proposal is numbered or refused, its next one
    goes. An `Entry` or an `ActionRefused` counts only from the leader that
    the device follows. A refused action is applied by no participant and
    shows nothing (SC-17, SC-18, DR-03).
  - The mesh runner tells the session logic when its route to a member
    changes or appears (a link opens to a known peer or closes, or a
    `LinkState` changes the mesh); if that member is the leader, a follower
    resends its pending proposal with the same counter, so that one lost on
    a link that closed, or one that found no route, is numbered once; the
    leader answers a resend of the last action it refused to that proposer
    with the same `ActionRefused`, without asking the app's rules again
    (DR-03).
  - An app's view is given the participants, the local participant and
    `propose(action)`; the test app's view proposes an action that names its
    participant ("Add an action") and lists the applied actions with their
    proposers, in English and French.
  - End to end, SC-17 runs in the harness, and K3's criterion test, eight
    devices proposing at once, in Playwright projects of its own on the
    three engines.
- Platform networked session (Step 6, slice 4), failover:
  - Epochs compare by number, and log points by entry epoch, then number,
    so that the longest log of a group is found; among the participants
    present, the leader is the first by seniority (SC-19, SC-21).
  - The session aggregate leads, follows and adopts epochs: a new leader
    starts an epoch one higher than any it knows (`startEpoch`); a
    participant follows a later epoch, or the same epoch from a leader
    ranked first (`follow`), and takes its leader's snapshot (`adopt`); its
    log gives its entries after a number, 16 at most (`entriesAfter`). An
    entry, a refusal, an epoch or a snapshot sent in an older epoch is
    refused (SC-20), and an entry already applied with another entry epoch
    shows a diverged log.
  - The protocol encodes and checks `Heartbeat`, `Away`, `Back`,
    `EpochStarted`, `EpochAck`, `EntriesRequest`, `Entries` (up to 16
    consecutive entries), `ResyncRequest` and `Snapshot`, and gives the
    timing constants of heartbeats, silence and elections. `EntriesRequest`
    carries the new leader's last entry, after which its source gives the
    next page, and each page is awaited `ENTRIES_WAIT` (1 s).
  - A session knows its base, the snapshot point its log starts after, and
    whether it holds a point, so that the entries after it extend its log.
  - Every member sends a `Heartbeat` each second, with the leader it follows
    and its last entry, and `Away` or `Back` when its page is hidden or
    visible again; a member from which nothing arrives, by any route, for
    `SILENCE_TIMEOUT` is silent, and one away only once no route reaches it
    (DR-07).
  - When the leader it follows is silent or away, a participant follows the
    new leader's `EpochStarted` that it kept aside, or ranks by seniority
    the members it hears that are not away: the first starts an epoch one
    higher than any it knows and names every member it hears, away ones
    included; the others wait `ELECTION_WAIT` for it, then skip it.
  - An `EpochStarted` that comes while the leader is still heard is kept
    aside, with the entries of its sender, and an election ends when the
    leader is heard again; a participant whose page is hidden ranks nobody
    and follows at once an epoch that names it (SC-19, DR-07).
  - A new leader numbers nothing before it has caught up: it waits for the
    `EpochAck` of the members it named, fetches the longest log
    acknowledged, page after page, from a source it still hears, giving up a
    source that no route reaches or that does not answer within
    `ENTRIES_WAIT`, then numbers its own kept proposals and what it kept
    aside; each follower resends its pending proposal to the new leader
    (DR-03).
- Platform networked session (Step 6, slice 4), leaving:
  - The leader numbers that a member left in a `participant-left` entry,
    which removes it from the list on every replica (SC-29). The protocol
    encodes and checks `Leave`, which has no body, and gives `LEAVE_GRACE`
    (1 s).
  - A participant leaves at once: it sends `Leave` to everyone it reaches,
    closes its links `LEAVE_GRACE` later and shows the home screen, its
    record keeping only the language and the sound and vibration choice;
    the leader removes it, and the others show that it left.
  - A leader's `Leave` starts an election at once: a member that sent
    `Leave` is neither ranked nor named, and the new leader removes it as
    its first entry once it has caught up; a forwarded handshake with a
    participant that is no longer a member ends (SC-19, SC-29).
  - The "Session" menu gains "Leave", and the status line shows that a
    participant left beside a broken-link icon, in English and French.
  - A device that leaves forgets the session: its leadership runner, action
    pipeline and handshake runner drop what they kept (its role, election
    and catching up, the proposals kept aside, the forwarded handshakes with
    their timers and links under way, a QR flow under way), and
    `LEAVE_GRACE` later its mesh runner closes every link and forgets the
    session's members, so that a session joined next starts afresh.
- Platform error cases (Step 6, slice 5), refusals:
  - The protocol version and the oldest compatible one become 2, since
    slice 5 changes the entries' fields (message protocol, Choices); the
    tests that wrote version 1 write the constants, and the fixtures that
    carried it are made at version 2.
  - The protocol reads and writes a refusal code, its maker's two
    versions and the kind refusal (`encodeRefusal`), and tells whether
    two builds are compatible (`isCompatible`) and which one must update
    (`whoMustUpdate`) (SC-13, DR-09).
  - A forwarded handshake between incompatible versions ends refused:
    the answerer replies with its refusal code and opens no link, the
    offerer closes its link, both tell their links and neither offers
    again; the pair is relayed (SC-13).
  - A full session refuses a newcomer: the leader answers `JoinRefused`
    with the app's maximum, through the newcomer's QR handshake
    participant; the newcomer stops asking, closes its link and goes to
    the explained screen with `sessionFull` (SC-12).
  - A QR handshake checks the versions before any link: a newcomer that
    reads an incompatible offer, with the scanner or as a URL, goes to
    the explained screen with its refusal code, and the participant that
    reads a refusal code or an incompatible answer closes its link; both
    say which device must update (`ownMustUpdate`, `otherMustUpdate`)
    (SC-13). K2's camera films an answer at version 2 and waits for the
    linking screen.
  - The refusal screens, in English and French: the session full
    (`sc-12-refused-newcomer`, the count a plural form), the newcomer's
    incompatible versions with its refusal code (`sc-13-versions-
newcomer`) and the participant's (`sc-13-versions-participant`);
    SC-12 and SC-13 run end to end.
  - Connection data are read on the frame that every version keeps
    before any decoding (`readVersions`): incompatible versions are
    refused whatever follows, text outside the frame is no code, and the
    in-page scanner takes an offer only with its `#o=` mark (SC-13,
    DR-05).
  - The participant whose QR handshake brought a refused newcomer goes
    back to the session screen once the `JoinRefused` full leaves on its
    QR link, whether it leads or routes it, with "The newcomer could not
    join: the session is full, 8 of 8 participants." (a plural form),
    closing the link `LEAVE_GRACE` later if the newcomer has not; a QR
    link that closes before admission ends the flow with "The newcomer
    could not join: the link closed." (SC-12).
  - A code that the QR handshake ignores, such as a foreign code or an
    answer where an offer is awaited, no longer gives "Code read.", a
    tone or a vibration, and counts as no code in view (SC-36, DR-05).
  - The camera view advises "Code in view but not read: move the devices
    closer and hold still." once a code has been in view but not read
    for 6 s (`CODE_NOT_READ_HINT`), even when the detection flickers;
    scanning keeps no time limit and shows no failure screen (SC-14,
    DR-05).
  - A newcomer whose QR link closes before it has joined the session
    stops asking to join and is told why (`linkClosedBeforeJoining`),
    its Try again starting over as "Join a session" (SC-14).
  - A camera that does not start is explained on any device, the
    newcomer's or a participant's, and at a role swap too, as refused,
    missing or blocked by an in-app browser, instead of quietly ending
    the handshake (SC-14, SC-16).
  - A link that does not open because the browser denies local network
    access is explained in place of the offer to swap roles: the
    transport tells why (`whyNotOpen`, from the permission `local-
network`) once `LINK_OPEN_TIMEOUT` passes, or with an earlier ICE
    failure (SC-14, R-15).
  - A link that does not open again after a role swap is explained as a
    network that may not let devices reach each other
    (`linkFailedAfterSwap`); a device still showing its answer keeps it
    beside what to do (`answerExplained`) (SC-15).
  - A camera that fails to start in a known in-app browser (Facebook,
    Instagram, Threads, TikTok, LINE, WeChat, Snapchat, LinkedIn, X,
    WhatsApp, Reddit) is reported as blocked by that browser, recognised
    by user agent tokens at a word boundary (DR-11, R-07).
  - The shell explains every handshake failure on its own screen, word
    for word from the mockups in English and French, with what to do and
    one primary action: Try again where the handshake starts again (a
    newcomer's name kept), Back, Back to the home screen or Back to the
    session; after a role swap, "These devices cannot reach each other"
    with Start again, and the answer kept beside what to do (SC-14,
    SC-15, SC-16).
  - A screen's action reached by the keyboard is scrolled fully into
    view in every engine, so Start again stays reachable on the answer
    after a role swap, taller than 360 × 640 (WCAG 2.4.11, SC-15).
- Platform disconnection and return (Step 6, slice 5c):
  - Each entry epoch names the leader that numbered in it, in entries,
    last entries and epoch histories: two leaders of one epoch number no
    longer make their entries look alike; a new log starts at sequence
    number 0 with epoch 1 and the creator (SC-28, message protocol
    version 2).
  - Branches give the kept branch of two groups (more participants, then
    the higher epoch, then the smaller leader identifier) and the fork
    point of their epoch histories, which stops before an entry epoch
    whose number the two give different leaders (D-15, SC-28).
  - The entries that a device keeps with an EpochStarted that it does
    not follow yet are one page at most, 16, later ones dropped (slice
    4's implementation review, F12).
  - The session numbers participant-disconnected, which keeps the member
    in its place, disconnected, and participant-rejoined, which moves
    the member to the end of the list, connected; once started, the app
    is paused while fewer members than its minimum are connected, and
    the leader refuses actions with paused meanwhile (SC-21, SC-22,
    SC-24, SC-26, DR-17).
  - The leader numbers participant-disconnected for a member silent for
    4 s, and a new leader, once caught up, for the members already
    silent before its own kept proposals; every device says "Chloe is
    disconnected", and the participants list gives each status in words
    with how many are disconnected (SC-22, DR-17).
  - While the app is paused, a pending proposal stays pending: the
    leader numbers its own once the group has its minimum again, and a
    follower refused with paused sends its own again, with the same
    counter, once an entry shows the app running; the session screen
    shows the waiting state meanwhile (DR-17, D-16).
  - A follower repairs its log from its leader's: the entries after a
    gap, or after a diverged entry, are kept aside, and ResyncRequest
    goes one at a time, again on the leader's Heartbeat that still shows
    the gap; the leader answers with the next page of Entries, or with
    its Snapshot when its log does not hold the follower's last entry, as
    a source answers a new leader. A Snapshot that replaces an action of
    the device's own says that its actions were discarded; its kept
    proposals follow the snapshot, the pending one sent again (DR-03,
    SC-22, SC-28).
  - A Snapshot that replaces an action of the device's own after a
    resync says that its last actions were lost in a connection problem
    (actionsLost), in a message of its own rather than SC-28's; the
    French catalog says "joignable" and "injoignable" for a participant's
    status and "{name} est injoignable" for a disconnection (DR-03,
    SC-22).
  - Each entry carries the entry epoch of the entry before it
    (previous), and a follower applies the next entry only when it
    follows its last one, else keeps it aside and resyncs (Raft's log
    matching); Entries that answer clear a divergence and drop a kept
    entry that still does not follow; an Entries page is cut to fit
    MAX_MESSAGE_SIZE (DR-03, SC-22).
  - A member that hears no other member of its session is disconnected
    from the others, whatever the pause says: the session screen shows
    sc-23-disconnected, "Disconnected from the others" with the list
    from the replica, its own entry with no status, the app's view
    readable, an action tried meanwhile not kept but answered with
    "Paused until the connection is back", "Invite someone" kept and
    "Read a code" as the primary action. It ends when the device hears
    its leader and another member again, unless it started an epoch of
    its own meanwhile, with "Connected to the others again", or when a
    newcomer joins its group; "{name} is back" tells a return (SC-23,
    SC-24).
  - D-15 ranks the later last action entry of each group (lastAction
    in the group summary: epoch number, then sequence number, none
    last) between the size and the epoch, so that a group of one that
    numbered no action never discards the other group's actions (SC-25,
    SC-28, DR-15).
  - Replica.adoptAfterMerge adopts a merge's Snapshot: when the entries
    it replaces hold an action of the device's own, or any action while
    it keeps proposals, it tells actionsDiscarded and drops them all;
    otherwise, membership entries discarded silently, its proposals
    follow the snapshot as after a resync (SC-24, SC-25, SC-28, DR-03).
  - A JoinRequest carries a returning participant's rejoin (session and
    last entry) and the summary of its group, lastAction included;
    rejoin without group is refused (SC-24, SC-28).
  - A follower drops a late resync Snapshot, one whose last entry its log
    holds with only the sender's own entries after it, and adopts one
    that cuts back entries numbered by a former leader (DR-03).
  - Welcome and Snapshot carry the sender's last action entry
    (lastAction, or none), which the receiver keeps with its base
    (baseLastAction) and its record saves; Session.summary gives a
    group's summary, its lastAction from the log, else from the base
    (DR-15, SC-28).
  - A disconnected participant comes back through a QR handshake with
    any participant: "Read a code" in a session reads the other's code,
    and its JoinRequest carries rejoin and the summary of its group of
    one. The leader answers with its GroupSummary, one merge at a time
    (busy otherwise), and every device keeps the branch that D-15
    chooses: the kept leader starts a higher epoch, numbers
    participant-rejoined, moving the returner last, and sends the other
    group its merge Snapshot, whose membership entries numbered alone are
    discarded silently and whose kept proposals follow it; until then the
    other group keeps the kept leader's entries aside and sends no
    ResyncRequest but one JOIN_RETRY after the decision. SC-23's state
    and the QR handshake screens end at the merge's outcome, with
    "Connected to the others again" (SC-22, SC-23, SC-24, DR-03).
  - The forwarded handshakes that ended relayed or refused end at a
    return: a participant-rejoined entry ends that member's, the
    device's own merge Snapshot ends them all, and an offer from such a
    member replaces its handshake; a member marked disconnected is
    offered only once its participant-rejoined entry arrives, and a
    device starts none while a merge is under way (SC-13, SC-24, DR-02).

- A return through another session's code is refused: the QR handshake
  participant, or the leader, answers a `JoinRequest` whose `rejoin` names
  another session with `JoinRefused` `otherSession` before it identifies
  the link, and the returner shows "This code is from another session",
  then `sc-23-disconnected` in its own session, in English and French; a
  member drops a `Welcome` or a `Snapshot` of another session, and a
  device with a saved session answers an offer opened with the camera app
  as a returner (SC-24).
- The saved record keeps the whole replica: the snapshot's fields, the
  base and its last action, the log after the base, the next proposal
  counter and the proposals not numbered yet, in order; `decodeReplica`
  reads it back under the limits of the device's own app, and gives
  Invalid for a record of an older build or of an app the device does
  not have (SC-25, DR-03, DR-10, DR-15).
- The first message identifier is drawn at random, from 1 to 2^30, at
  each page load, before any participant or session identifier, so that
  a reloaded sender repeats no identifier that receivers still keep
  against copies (SC-25).
- A page reload resumes the session from the saved record, under the
  same participant identifier: the device hears no member until a
  message arrives from it, so it shows `sc-23-disconnected` at once, its
  list from the saved replica, and it starts an epoch of its own, above
  the saved one, as the leader of its group of one, before it numbers
  anything or sends a summary; it comes back as any disconnected
  participant, through "Read a code" or an offer opened with the camera
  app (SC-25).
- A direct link to a member not away on which nothing arrived for
  `LINK_SILENCE` (2 s, a timer for each link) is quiet: the device leaves
  it out of its `LinkState` and of its own routes, keeps it open and still
  sends on it its messages to everyone, so that the relays carry messages
  across a link that stopped carrying them before `SILENCE_TIMEOUT`; a
  message on it tells it and uses it again (SC-27).
- A new leader's `ENTRIES_WAIT` counts from its first request for each
  page: a request sent again on a route change, a link that becomes quiet
  or carries again included, does not count it again, so that route
  changes keep K4's worst case at 9 s.
- The Session API's `dismissMessage(id)` removes a status message that
  stays until dismissed, by its identifier, the others kept: the actions
  discarded by a merge or lost in a resync (SC-28, DR-03).
- A group summary lists its `members`, each with its display name and
  whether it publishes a local address, and names its merge partner in
  `to`; D-15 counts the `members`, and the kept leader readmits the other
  summary's members (`Session.mergeAdmission`), which replace the guess
  from the members heard. A `Heartbeat` may name a leader's partner in
  `merging`, an `EpochStarted` names the members refused over the app's
  maximum in `refused`, and the new `GroupSeen` message carries a leader
  and its epoch (SC-28).
- Two groups that meet over links still open merge (SC-28): a follower
  that hears another live leader tells its own with `GroupSeen`, again
  `SILENCE_TIMEOUT` later while the groups still meet; the leaders form a
  pair, only the one with the smaller identifier starting, each summary
  naming its partner in `to` and each `Heartbeat` in `merging`; a merge
  lasts only on evidence of its partner. The kept leader catches up from
  its own group before it numbers the merge's entries, numbers
  `participant-joined` for a member admitted in the other group, and
  refuses over the app's maximum the newest of those (`fullAfterMerge`).
  A participant that still follows its leader can read a code: its view
  of its leader's group pairs with nothing. A second leader of one epoch
  number makes two groups meet instead of being followed by seniority.
- A member refused over the app's maximum when the groups are linked
  again shows sc-14-handshake-failure's layout with the texts of
  `fullAfterMerge`, in English and French, and goes back to the home
  screen (SC-28).
- A message that stays until dismissed, the actions discarded by a merge
  or lost in a resync, keeps the session's status region with a warning
  icon and a 44 px "Dismiss message" button after it, which moves the
  focus to the h1; newer messages show below it (SC-28, DR-03). The
  Session menu lists "Read a code" whenever a participant is
  disconnected, this device or another (SC-28).

### Changed

- The traceability matrix after the end-of-slice test strategy review: every
  test file whose titles cite an ID is named in that ID's row and section,
  and the check now fails otherwise, reading also the titles of
  `it.each` tables, and when a row names a test file that does not exist; the cited titles that the review named are the tests'
  titles as written, and test titles no longer use a backtick as an
  apostrophe; DR-02, DR-08 and ADR-0016 say what keeps them
  planned; R-15 is among the rows that slice 5 marks written, the risk
  closing with its manual item; `sc-28-actions-discarded` says that its
  `data-screen` stays `sc-17-session-running`'s.

- End-to-end harness and CI after the end-of-slice test strategy review:
  SC-26's step adds 15 s per device that leaves and joins again; SC-37 runs
  in the `desktop` project, and the traceability check compares that
  project with the desktop mockup states; a frame that opens anew is
  checked as a new page and every text node of a status region counts;
  Firefox's end-to-end job runs in two shards; the strategy records the
  end-of-slice times.

- Screen texts and mockups after the end-of-slice mockups review: French
  strings no longer use a masculine generic for one person ("la personne
  invitée", "un autre appareil de la session") nor an agreeing adjective;
  the disconnected screen says where "Invite someone" is (Session, then
  Invite someone), with the typographic apostrophe; `sc-28-actions-discarded`
  shows the warning icon and no "all connected" summary; `sc-07-linking`,
  `sc-14-handshake-failure` and `sc-23-disconnected` name the outcomes and
  texts that the README and the code give; the README states the French
  rules as applied, narrow no-break spaces included, and traces
  `otherSession` to SC-24.

- Session logic: an undecided merge says whose it is, a leader's awaiting
  its partner, a returning member's, or a follower's part of its leader's
  merge, as the merge phase diagram draws them; no behaviour changes (step
  5g).
- Session logic: the kept leader's `MergeStarted` and a returning member's
  `RejoinAside` are named records in the code, as the leadership class
  diagram draws them (L9; step 5g).
- Session: a leader readmits at once, with `participant-rejoined`, a member
  that it numbered disconnected while that member kept following it, when
  that member's `Heartbeat` names it in its epoch, so a short loss on an open
  link no longer leaves a member disconnected for good (step 5g, F3,
  P-NEVERLEFT-02, P-NEVERLEFT-05).
- Session: a device no longer shows "⟨its own name⟩ is back" when an entry
  readmits it, after a merge too; "Connected again" says it, as its own
  disconnection tells nothing (SC-23, SC-24).
- Session: the log keeps at most `MAX_LOG` (64) entries after its base and
  the epoch history its latest `MAX_HISTORY` (65) starts, so a long session
  stays bounded in memory, in its messages and in the saved record; the
  departures and the last action dropped from the log stay with the base,
  for the group summary's `left` and the merge's discarded actions, and the
  fork point is found on histories that start at different points (step 5g,
  F1, P-LOG-05 to P-LOG-07, P-FORK-04, P-DISCARD-05).
- Merge: when the fork point comes before a device's base, the last action
  kept with its base counts as one of its own discarded actions, so it may be
  told "actions discarded" when another participant's action was replaced
  (P-DISCARD-05, an accepted over-count).
- Saved record: it now holds `baseLeft`; a record saved by an older build is
  refused and counts as no saved session (DR-10).
- Message protocol: the step 5g rules from the review of the liveness rules
  (L1 to L9) and of the to-be design (F5, as-is F06 and F07), before their
  code: a summary taken from a leader that a member names (P-PAIR-12,
  P-MEET-06) and one definition of the live leaders heard (P-PAIR-10,
  P-PAIR-11), the conditions of the argument for merges one pair after
  another; the epoch history bounded by its count (P-LOG-05, P-LOG-06,
  P-FORK-04) and the departures and last action kept with the base
  (P-LOG-07, P-DISCARD-05); the abandons of a device decided against its own
  branch at its kept leader's `Heartbeat` (P-VANISH-10) and, the
  maintainer's choice for a lost summary, `JOIN_RETRY` +
  `HEARTBEAT_INTERVAL` after its decision when that leader has shown no
  decision (P-VANISH-11); a kept leader that follows
  another leader while it catches up (P-KEPTLEADER-07) or reads a code
  (P-KEPTLEADER-08); one `ResyncRequest` before a resumed leader's
  leadership ends (P-RESUME-04, P-KEPTFOLLOWER-03); the claim about a
  readmitted member's log corrected (P-NEVERLEFT-05); each with its Choices
  entry and receiver rules P-ORDER-43 to P-ORDER-51. The 5g test rows of
  the slice plan, the merge records drawn as classes, shorter notes in the
  session design diagram, and the timers that end a merge phase marked on
  the to-be diagram.
- Message protocol, after the two rounds of review of the step 5g rules
  (G1 to G11, H1 to H5):
  `left` holds the latest `MAX_PARTICIPANTS` departures in all, the log's
  first, and the departures lost through an adopted `Snapshot` stated as a
  cost (P-LOG-07); a follower keeps aside a summary that names its own
  leader, whatever its sender (P-MEET-07, P-ORDER-50); a follower's part
  decided for its own leader's branch ends when that leader drops the merge
  undecided (P-KEPTFOLLOWER-04, P-ORDER-51); each source of the live leaders
  heard has its end (P-PAIR-10); the lost-summary abandon counted from
  `JOIN_RETRY` + `HEARTBEAT_INTERVAL` (P-VANISH-11), the merge's
  `EpochStarted` followed counting as the decision shown, its uncovered
  case stated, and the Constants rows of `JOIN_RETRY` and
  `HEARTBEAT_INTERVAL` after it; the stricter source of P-PAIR-10 told
  apart from today's code, with its cost; P-VANISH-10 with an epoch guard and without its second case;
  P-ELECT-07 and P-ORDER-13 naming both abandons. The 5g rows of the slice
  plan: the seeded convergence run made passable, with its derived bound
  and baseline, the F4 rows after P-RESUME-04, rows for G1 to G3 and G6,
  and the end-of-slice findings F7 and F8 placed in step 5g. The note of
  `Branches` and the to-be diagram's open exit corrected.
- Protocol: the message codec splits into the message types, the JSON
  readers, the structures that several messages share and one encode and
  decode pair per message type, with a byte-identical wire format
  (to-be design, order of work, step 9).
- Session logic: the session logic's wiring of its runners, its view
  projection and its connectivity (disconnected from the others, an epoch
  of its own) leave it for modules of their own, the connectivity and the
  view projection with unit tests of their own, with no change of
  behaviour (to-be design, order of work, step 9).
- Session logic: the handshake runner becomes a facade over the QR
  handshake and the forwarded handshakes, in `session/handshake/`, with the
  version check as functions of its own; its two test files move with them;
  with no change of behaviour (to-be design, order of work, step 9).
- Session logic: the leadership runner becomes a facade over five parts in
  `session/leadership/`: the election, the catching up, the meeting of
  groups, the merge coordinator and the kept branch, each with its own
  state, reaching the others only through the operations that its own
  record of links names, which the compiler checks; its unit tests
  split the same way, their shared helpers in the test toolkit; with no
  change of behaviour (to-be design, order of work, step 8).
- Session logic: the leadership runner's role and merge phase become
  unions that carry their own data: a candidate's skipped participants and
  awaited leader, a catching up's named members, acknowledgements, sources
  given up and source; a merge's phase, undecided, keeping, kept by its own
  leader, awaiting the merge Snapshot or in both summaries, with the kept
  leader and the higher epoch; the merge's followers field, which no rule read, goes,
  with no change of behaviour (to-be design, order of work, step 6).
- Domain: the pure leadership and merge rules leave the leadership runner,
  each tested with tables of cases: `Branches.partner` and
  `Branches.decide`, which gives a `MergeOutcome`; `Leadership.rank`,
  which replaces `chooseLeader`, `Leadership.prefers` and
  `Leadership.longestSource`; `Epoch.max`; the group summary's `lists` and
  `sameGroup` (to-be design, order of work, step 5).
- Session logic: a message router gives each message to its runner, one
  arm per message type that the compiler checks, with named guards;
  `SessionLogic` keeps the welcome and the end of a disconnection (to-be
  design, order of work, step 4).
- Tests: one toolkit for the session logic tests in
  `packages/core/src/testing/` (devices, session queries, envelopes,
  scenarios), on which the integration tests' devices now build; the
  helpers that the test files each defined again go, and the messages that
  the tests craft take identifiers above those that devices draw (to-be
  design, order of work, step 3).
- Session logic: participant identity helpers in the domain
  (`ParticipantId.equals` and `key`, `isAmong`, `ParticipantSet`,
  `ParticipantMap`) replace the comparisons to zero, the base64url keys and
  the three local membership helpers of the runners, with no change of
  behaviour (to-be design, order of work, step 2).
- Message protocol: a follower's part of a merge, undecided or decided for
  its own leader's branch, ends as soon as it no longer follows that
  leader, whatever the cause, and nothing is told (P-KEPTFOLLOWER-02,
  P-ORDER-42), so that a part whose leader fell silent first no longer
  stays for good and keeps the two groups apart.
- Message protocol: each normative rule outside the tables is a paragraph
  with a stable ID (`P-ELECT-03`, 198 rules), under a heading of its topic
  (the election, the steps of linking groups again and their cases), word
  for word; a sentence that does not stand alone ("It…", "Otherwise…")
  stays in the rule it depends on, and no topic code is a prefix or a
  one-letter variant of another. The ordering table cites its rules, whose
  text follows it, and the topic rules they restate, a debt that its
  introduction states for the coming protocol change. The IDs are fixed
  from this version on: a removed rule keeps its ID marked "Removed.", a
  rule whose meaning changes takes a new ID, a split keeps the ID on one
  part; `scripts/check-traceability.mjs` fails on an ID defined twice, on
  close topic codes and on a cited ID that no rule has. The
  `architecture-and-adr` skill asks for rule IDs and its reviewer checks
  them (A10).
- Traceability matrix: each table names a row's test files by level only,
  and the row's ID links to a section under it with the test titles and
  notes, a scenario's diagrams and mockups and what a rule checks, word
  for word (991 KB down to about 175 KB). `scripts/check-traceability.mjs`
  reads the linked IDs and reports, without failing, each test file whose
  titles cite an ID that the ID's row does not name, by path or by base
  name (36 today), and fails when a row's linked ID has no section, a
  section has no row, or a section names other test files than its row;
  the `test-strategy` skill describes the layout.
- Slice plan: step 5g, liveness after the end-of-slice code review, with
  the unit and integration tests of the rules for findings F1 to F6, the
  latter built from the reviewer's experiments: eight devices meeting at
  once at several heartbeat phases within a stated bound, twenty returns
  past the old history limit, a member numbered disconnected that still
  follows, a leader that reloads and reads a code at once, a stale
  `GroupSeen` and a lost merge `EpochStarted`.
- Design: the session class diagram follows the code: the handshake
  runner's `summaryReceived` removed, the leadership runner's
  `groupSummary` and `resyncRequest` with their parameters, its
  `partnerShown` and its attributes, the merge's fields, and the mesh
  runner without the link events that the handshake runner handles.
- Message protocol and design: a follower of a merge's kept group whose
  merge `EpochStarted` was lost ends its part at its leader's `Heartbeat`
  in the higher epoch and sends `ResyncRequest`, which the kept leader
  answers with that `EpochStarted` again, so that it no longer stays in
  the older epoch for good.
- Message protocol and design: a follower repeats `GroupSeen` only while
  the named device's latest message shows that it leads, and a leader
  drops a `GroupSeen` naming a device whose last `Heartbeat` names another
  leader, so that a stale one no longer holds a merge with a partner that
  leads nothing.
- Message protocol and design: a follower that hears the leader it
  follows leading an epoch above its own, with no merge under way, counts
  that leader as resumed after a reload and its leadership as ended at
  once, as at its silence, so that a leader that reloads and reads a code
  at once comes back (SC-25); a leader drops a `JoinRequest` whose `group`
  names it in an older epoch.
- Message protocol and design: a leader that hears a member it lists
  disconnected, whose `Heartbeat` names this leader in its epoch, numbers
  `participant-rejoined` for it with no merge, so that a member numbered
  disconnected while it never stopped following its leader is no longer
  left disconnected for good.
- Message protocol and design: groups that meet at once merge one pair
  after another, a leader starting a merge only when its identifier is
  smaller than that of every live leader it hears, and only with the
  smallest of them, and a merge's epoch is one above the highest epoch
  known, so that four groups or more converge, eight groups of one within
  33 s, rather than merge pairwise without end.
- Message protocol and design: a device keeps at most `MAX_LOG` (64)
  entries after its log's base, and its epoch history only from the base's
  entry epoch on, at most `MAX_HISTORY` (65) starts, so that a long session
  no longer outgrows the history limit of 16 and leaves a device apart for
  good; the fork point is read where both histories cover the same
  sequence numbers, 0 when they share none there.
- Message protocol, design and slice plan: a device in both summaries of
  a decided merge, still without the kept leader's `EpochStarted`
  `JOIN_RETRY` after the decision, sends it `ResyncRequest`, which the
  kept leader answers with that `EpochStarted` again, so that a lost one
  no longer leaves two leaders for good.
- Message protocol, design and slice plan: a device decided against its
  own branch whose kept leader vanishes before its merge `Snapshot` now
  leads an epoch of its own, naming itself alone, rather than start an
  election, and follows no member of the kept group meanwhile; a new
  leader of the kept group takes no source among the other branch's
  members until the kept leader shows it caught up. The groups then
  merge by D-15, so no election keeps the longer log of another branch
  over the kept one.
- Message protocol, design and slice plan: once that merge is abandoned,
  a follower that never followed the merge's `EpochStarted` and still
  hears its own leader keeps following it. Only a leader, a device that
  had followed the merge's `EpochStarted`, or a follower whose leader is
  silent too leads an epoch of its own, naming itself and the members
  whose latest `Heartbeat` names it as their leader. The discarded group
  thus stays one group rather than re-merge pair by pair.
- Message protocol, design and slice plan: a device decided against its
  own branch starts no election until its merge's outcome or abandon; its
  own leader's `Heartbeat` naming the kept leader shows the merge's
  `EpochStarted` lost, which its `JOIN_RETRY` `ResyncRequest` gets again.
  The app contract's `participantsChanged` gets the participant as before
  the change, one who left included, and the participants after it; the
  join that starts the app gives `initialState` only (SC-35).
- Message protocol, design and slice plan: a device that finds a member
  silent forgets the links that member told until its next `LinkState`,
  so that the relays pass its messages to everyone; after a split whose
  only link that carries again joins two followers, the other leader's
  `GroupSummary` then reaches the whole group.
- Message protocol, design and slice plan, settling gaps left by 5e's
  code: a quiet link that carries messages again is a link change, both
  its ends sending their `LinkState` again; the kept leader numbers the
  other summary's `participant-left` entries before its
  `participant-joined` ones, so that admitting counts the places as
  `Session.mergeAdmission` does; the session logic itself shows
  `fullAfterMerge` once the refused device has left; `GroupSeen` follows
  the rule of pairs as if its leader had been heard, and a merge started
  by a returner's view has the drop timer of any undecided merge.
- Framing and message protocol: D-15's precision of 2026-12-22 is worded as
  decided during slice 5 under the maintainer's standing go for Step 6,
  and Choices states the accepted cost of a refused device that leaves
  before a kept leader vanishes (second design review of 5e, G7).
- `sequence-network-split` and the message protocol's ordering table: with
  links that stayed open, only the leader with the smaller identifier
  starts the merge, the other on the summary that names it (second design
  review of 5e, G5).
- Message protocol and design: `merging` names the partner until the merge
  ends or is dropped, the decision included; the "nothing to merge" answer
  to a returner carries no `to`, and a summary of its leader with a `to`
  makes it a follower of a real merge (second design review of 5e, G4,
  G6).
- Message protocol, design and slice plan: a leader's undecided merge
  lasts only on evidence of its partner, its summary or its `Heartbeat`
  naming this leader in `merging`, and ends `SILENCE_TIMEOUT` after its
  own summary without it; a merge started by a returner's view follows
  that rule, the returner's `JOIN_RETRY` going on until the merge's
  outcome (second design review of 5e, G1 to G3).
- Slice plan: an integration test of a merge whose kept leader catches up
  from a follower with a longer log, or vanishes while it does (design
  review of 5e, F16).
- Design diagrams: `sequence-reconnection`'s `JoinRequest` shows a
  summary's `members`, `GroupSummary` composes its `GroupMember` parts,
  `sequence-merge` notes the members joined or refused in step 4, and the
  design README's tables follow (design review of 5e, F12 to F14).
- Message protocol: the known cost of a summary sent while catching up,
  the source of `GroupSeen`'s `leader` and `epoch` for each message, a
  follower's `GroupSeen` on another leader's summary, the merge in K4's
  budget and the lost `GroupSeen` accepted, and a group summary in the
  Privacy table (design review of 5e, F9 to F11, F15).
- Message protocol, design and slice plan: over the app's maximum after a
  merge, counted once the other group's departures apply, the kept leader
  names the refused members in its `EpochStarted` (`refused`), sent again
  on their next request, instead of one `JoinRefused`; a device accepts it
  only from the kept leader of its decided merge, sends `Leave`, forgets
  the session and shows `fullAfterMerge`. The domain chooses who is over
  the maximum (`Session.mergeAdmission`) and gives a new default to a
  default name already used (design review of 5e, F6 to F8).
- Platform mockups: the failure texts of `fullAfterMerge`, in English and
  French, for a member refused when the groups are linked again over the
  app's maximum, on `sc-14-handshake-failure`'s layout (design review of
  5e, F7).
- Framing: D-15 made precise on 2026-12-22: when groups linked again would
  exceed the app's maximum, the newest participants that the other group
  admitted during the split are refused and told why; this needs both
  groups to have admitted newcomers (design review of 5e, F7).
- Message protocol, design and slice plan: a participant in both summaries
  of a decided merge counts in the kept leader's own list only, and one in
  neither treats itself as disconnected and comes back by the return path
  (design review of 5e, F5).
- Message protocol, design and slice plan: a follower's undecided merge
  ends when its leader's `Heartbeat` shows no merge, or `SILENCE_TIMEOUT`
  after its leader's latest summary without the partner's; it keeps the
  latest summary of each leader (design review of 5e, F4).
- Message protocol, design and slice plan: an undecided merge that
  `GroupSeen` or another leader's message started is dropped
  `SILENCE_TIMEOUT` after the last evidence of another live leader, not
  while a participant is merely heard; a leader drops a `GroupSeen` about a
  leader that follows it by now, and a device that does not lead drops
  every `GroupSeen` (design review of 5e, F3).
- Message protocol, design and slice plan: a merge joins a pair of groups.
  A group summary names its partner (`to`), a leader's `Heartbeat` names
  it while the merge is undecided (`merging`), only the leader with the
  smaller identifier starts a merge without a `JoinRequest`, a third
  leader's summary is dropped during a merge, and an unpaired leader drops
  its merge and starts again; three groups or more merge pair by pair
  (design review of 5e, F2).
- Message protocol, design and slice plan: a returning participant that
  still follows a leader sends as its `group` its view of that leader's
  group, that leader among its members, so that the summary passes
  validation; the leader it names sees its own group and answers with its
  own summary (design review of 5e, F1).
- Message protocol, design and slice plan: a group summary's members carry
  their display name and `realAddress`; the kept leader of a merge numbers
  `participant-joined` for a member admitted in the other group during the
  split, after the `participant-rejoined` entries, and refuses with `full`
  the newest such members that the app's maximum leaves out, which forget
  the session (SC-28, SC-12).
- Platform mockups: the French name of the Dismiss button, « Fermer le
  message », and "Read a code" in the Session menu whenever a participant
  is disconnected, this device or another (SC-28).
- Message protocol, design and slice plan: a participant that still
  follows a leader and reads a code, its summary of one naming that
  leader, starts no merge: the leader answers with its own summary, and
  the participant ends its merge at it, nothing to merge (SC-24, SC-28).
- Message protocol, design and slice plan: the kept leader of a merge
  catches up from its own group first; its `participant-rejoined` and
  `participant-left` entries, its merge `Snapshot` messages and its records
  of the merge wait until it has, and it drops the other group's
  `JoinRequest` and `ResyncRequest` meanwhile, which their timers send
  again (SC-28).
- Message protocol, design and slice plan: a follower that hears two
  groups meet tells its leader with a new message, `GroupSeen {leader,
epoch}`, again after `SILENCE_TIMEOUT` until a merge starts; the leader
  starts the merge as if it had heard that leader; another leader's
  `GroupSummary` makes two groups meet too, a follower keeping it aside
  until its own leader's summary comes; `PROTOCOL_VERSION` stays 2 (SC-28).
- Message protocol, design and slice plan: a group summary lists its
  `members`, the participants that follow its leader, in seniority order,
  and no longer carries a `size`, D-15 counting the members; the kept
  leader numbers `participant-rejoined` for the other summary's members,
  names both summaries' members in `EpochStarted` and sends each of the
  other's members its merge `Snapshot`, replacing 5c's guess of the other
  group (SC-28, DR-15).
- Design classes and test strategy brought in line with the page reload's
  code: `Codec.decodeReplica` takes the limits of the device's own apps,
  `Replica.resume` and `Session.restore` rebuild the saved replica,
  `MeshRunner.resumed` and `LeadershipRunner.resume` start the resumed
  session, and `FakeWorld.reload` and the harness's `reload` give a
  reloaded page new fakes on the same storage (SC-25).
- Message protocol, design and slice plan: a device decided against its
  own branch that starts a new QR handshake before its merge `Snapshot`
  ("Read a code", "Invite someone", an offer opened) abandons the merge
  first, without a word, then starts an epoch of its own above the
  merge's; `ResyncRequest` never replacing a merge is left to 5e (step
  5c's second code review, G1 and G2).
- SC-26 says that Dan's device "says that the session is full", where it said "tells him": the scenarios give their personas no gendered pronoun.
- Slice plan: three notes for 5c's producer from the third review of its
  design (the returner left out of the kept leader's size and named once
  in `EpochStarted`, `isHeard` for a kept leader that joined later).
- `class-design-session`: the merge's behaviour in a note of its own on
  `LeadershipRunner`, `MergedIn` and `RejoinAside` said to be records, and
  `epochStarted` following the kept leader of a merge.
- Message protocol, design and slice plan: a follower of a merge's kept
  group whose `EpochStarted` is lost ends its part of the merge at its
  leader's `Heartbeat` in the merge's epoch or a later one.
- Message protocol, design and slice plan: the QR handshake participant
  refuses another session's returner itself, before it identifies the
  link or relays anything; only a member of the receiver's replica can
  make two groups meet.
- Mockups, design and slice plan: a merge abandoned ends the linking screen
  on `sc-23-disconnected` with "Could not link again. Read a code to try
  again." ("Impossible de vous relier de nouveau. Lisez un code pour
  réessayer."), announced, the focus on the h1.
- Message protocol, design, mockups and slice plan: a device with a saved
  session is a returner whichever way it reads a code, the camera app's
  link included; another session refuses it, and its record is replaced
  only after it leaves. The `otherSession` texts say so, in English and
  French, with no masculine generic in French; sc-23's French explanation
  speaks of another device.
- `sequence-merge`: D-15 decided by the later last action, `lastAction` in
  the summaries, and traced to SC-24 for the abandoned merge.
- Message protocol, design and slice plan: one rule for a merge's kept
  leader that vanishes: a device decided against its own branch abandons
  the merge at the kept leader's silence, before any election and with no
  `ResyncRequest` needed, then starts an epoch above the merge's; a
  leader's own drop of a merge holds only before it decides.
- Message protocol, design and slice plan, after the third review of 5c's
  design: a merge's repeat compares the epoch, leader and `lastSequence` of
  the summary merged, and the kept leader drops its record of a merge only
  once the participant's last entry is in the merge's entry epoch.
- Message protocol, design and slice plan: a follower of a merge's kept
  group ends its part of the merge at the `EpochStarted` it follows, even
  with one summary of the two.
- Slice plan, after step 5c's code review: a relay passes `GroupSummary` on
  to everyone (planned in 5c); 5c's three merge approximations recorded as
  5e's work; the replica decoding test moved to 5d; no test claims the
  kept leader's owed-`Snapshot` window.
- Message protocol, design, mockups and slice plan, after step 5c's code
  review: a leader refuses a returning participant's `JoinRequest` whose
  `rejoin.session` is not its own with `JoinRefused` `otherSession`, which
  the returner explains ("This code is from another session", in English
  and French) before going back to its own session; a member drops a
  `Welcome` or a `Snapshot` of another session.
- Message protocol, design and slice plan, after step 5c's code review: a
  `JoinRequest` repeats a merge only when its `group` has the epoch and
  leader of the summary merged, and the kept leader forgets a merge once
  its participant follows it or is numbered disconnected; a device decided
  against its own branch abandons the merge when the kept leader stays
  silent, back in SC-23's state, and a leader drops a merge whose returner
  and other group stay silent (`sequence-merge` draws the first).
- Design classes of the session logic, after step 5c's code review: the
  merge operations and attributes of `LeadershipRunner`, `ActionPipeline`
  and `HandshakeRunner` and their hosts as the code has them, a `Merge`
  record, and no `merging` role.
- Traceability matrix, after step 5c's code review: DR-03, DR-10 and DR-17
  stay planned until their last test, in 5d or 5e, is written, as DR-02
  does; DR-15 checks D-15's order with the last action.
- Message protocol, design and slice plan: `Welcome` and `Snapshot` carry
  the sender's `lastAction` for the base they send, which the receiver
  keeps with its base (`Session.baseLastAction`) and its record saves, so
  that a log starting at a snapshot base still gives D-15's last action;
  `PROTOCOL_VERSION` stays 2.
- Design and slice plan, SC-23: a device that started no epoch of its own
  while disconnected (a leader, or a hidden page) leaves `sc-23` once it
  hears its leader and another member again; one that started an epoch
  leaves it only at the merge's outcome; a device is never told its own
  disconnection.
- Design and slice plan: `Session.entriesAfter(n, fits)` cuts a page where
  the caller's `fits` says, the leader and a source passing the codec's
  `fitsInMessage`, since the domain cannot know the encoded size.
- Message protocol, design and slice plan: a resync `Snapshot` whose last
  entry the follower holds is dropped only when every entry after it was
  numbered in the sender's own entry epoch (a late answer); otherwise, some
  numbered by a former leader, it is adopted and cuts the log back (DR-03).
- Platform design, mockups and slice plan, after the second review of step
  5c's design: a disconnected device that admits a newcomer leaves
  `sc-23` with the newcomer's "joined" status; the disconnections its group
  of one numbers are not announced; a session resumed from the record hears
  no member until one speaks; French says "Toutes les places sont gardées"
  and "Chloe est injoignable".
- Platform framing D-15, message protocol and design: between the size and
  the epoch, the branch with the later last action is kept (`lastAction` in
  the group summary), so that a reload's or a group of one's own epoch never
  discards actions numbered since the fork; a participant whose merge
  `Snapshot` is lost asks for it with `ResyncRequest` after `JOIN_RETRY`.
- Platform design, mockups and slice plan, after the review of step 5c's
  design: `sc-23-disconnected` says "Disconnected from the others", lists
  the device with no status and the others disconnected, keeps "Invite
  someone" (a full session included) so that a session of two can link
  again, keeps the app's view readable and answers an action with "Paused
  until the connection is back"; the state holds at once after a reload
  and ends at the merge's outcome with "Connected to the others again";
  French status words become "joignable" and "injoignable", and "Chloe est
  de retour" is given.
- Platform message protocol, after the review of step 5c's design: a
  participant of a merge's discarded branch keeps the kept leader's entries
  aside and sends no `ResyncRequest` until its merge `Snapshot`, which the
  leader does not replace by a resync; a device resumed after a reload
  starts an epoch of its own before it numbers or sends a summary; a
  follower applies `Entries` that answer a foreign entry and drops a resync
  `Snapshot` it no longer needs; an `Entries` page is cut to fit
  `MAX_MESSAGE_SIZE`.
- Platform requirements: SC-23 says that the device is disconnected from
  the others, not that the participant is, since a device cannot tell which
  side lost the network.
- Platform mockups: the French strings of a disconnection, a return and
  `sc-23-disconnected`, with invariable status words ("en ligne", "hors
  ligne"), since a display name tells no gender to agree with.
- Platform design, mockups and slice plan, during step 5c's code: actions
  of a device's own that a resync's `Snapshot` replaces are told with a
  message of their own, "Your last actions were lost in a connection
  problem. Do them again if needed." (`actionsLost`), in English and
  French, dismissible like SC-28's, whose Dismiss comes in 5e.
- Platform message protocol and design, after step 5c's code: a follower
  sends its pending proposal again after adopting a resync's `Snapshot`;
  the leader keeps only a refusal by the app's rules to answer a repeat,
  never one with `paused`; `Replica.record` drops no proposal for
  `actionsDiscarded`, and `adoptAfterMerge` gives the replica with its
  proposals dropped itself (`Adopted`).
- Platform message protocol and design, during step 5c's code: each entry
  carries the entry epoch of the entry before it (`previous`), and a
  follower applies the next entry only when its own last entry has that
  entry epoch, else it resyncs (Raft's log matching), so that a follower
  that missed a new leader's entry no longer applies the next one on its
  diverged log; `ResyncRequest`'s body is given as its fields.
- Platform design, mockups and slice plan, during step 5c's code: SC-23's
  screen follows what the device hears, not its replica's entries: a
  member that hears no other member shows `sc-23-disconnected`, the others
  as last heard, the app's view inert, whatever the pause says, and says
  "You are back" once another member is heard (`ViewState.disconnected`).
- Platform design, mockups and test plan, after step 5b's code: a screen
  taller than 360 × 640 scrolls vertically, the primary action reachable by
  scrolling and the keyboard; a camera that fails at a role swap leaves the
  other device on its swap screen, the links being already closed; the
  newcomer's name kept for Try again is the shell's UI state; R-15's
  `localNetworkDenied` is tested by the adapter and end to end; the French
  texts of `sc-15-network-failure` and the shared labels are listed.
- Platform requirements, design, mockups and slice plan, before step 5b's
  screens: every failure of the handshake failure screen has its h1,
  status, page title and where its primary action leads, in English and
  French; a refused camera is explained on any device, a participant's Try
  again starting a new invitation; a camera that fails at a role swap ends
  that device's handshake and the other device sees its link close; a code
  in view but not read has no failure screen, the scan guidance advising
  after 6 s (`CODE_NOT_READ_HINT`, `codeInViewMoveCloser`), even when the
  detection flickers, and SC-14's two rows say so; the newcomer whose QR
  link closes before `Welcome` gets `linkClosedBeforeJoining`, its Try again
  back to the join step; DR-11 lists the in-app browsers recognised, their
  sources and limits; the transport's new `whyNotOpen` tells at
  `LINK_OPEN_TIMEOUT` whether the permission `local-network` is denied, so
  that `localNetworkDenied` shows in place of the role swap (R-15).
- Platform design, mockups and slice plan, after step 5a's first code: the
  participant whose QR handshake brought a newcomer refused as the session
  is full goes back to the session screen, whose status says so with the
  count, once the refusal leaves on its QR link, whether it leads or routes
  it; a QR link that closes before admission ends the flow with its own
  status (SC-12); connection data are refused on their first two bytes,
  read before the rest is decoded (`readVersions`), so that a later layout
  is refused rather than ignored (SC-13). After its review: every later
  version keeps the frame that `readVersions` checks (versions, third byte,
  size: three bytes for a refusal, at least 71 otherwise), so that most
  foreign codes stay no code, and the in-page scanner takes an offer only
  with its `#o=` mark; the participant's flow leaves the link to the
  newcomer, closing it `LEAVE_GRACE` later if still open; SC-12 gains the
  participant's side, and the newcomer whose QR link closes before
  `Welcome` is planned in 5b.
- Platform design, mockups and slice plan, for slice 5's refusals:
  `JoinRefused` carries the app's maximum (`max`) with `full`, shown as "8 of
  8 participants", a plural form (SC-12), which `HandshakeRunner.refused`
  brings to the flow; a newcomer that reads an incompatible offer shows the
  refusal code on the `explained` screen, its status asking to show it to
  the other camera, in a mockup of its own (`sc-13-versions-newcomer`,
  SC-13); both SC-13 screens say how to update (close Qrew in every tab,
  open it again) and to try again; `HandshakeView` carries the failure its
  explained screen tells and the maximum, and `HandshakeFailure` gains
  `sessionFull`; K2's camera fixture is made at version 2 in step 5a, with
  the version check that would refuse its former code.
- Platform design, glossary and slice plan, before slice 5's code: the first
  message identifier is drawn at random at each page load; a participant that
  comes back with no action entry after the merge's fork point keeps its
  proposals and sends the pending one again, the membership entries it
  numbered alone discarded silently, a new leader numbering
  `participant-disconnected` for the members already silent before its own
  kept proposals, which a paused leader keeps pending; a direct link silent
  for `LINK_SILENCE` (2 s) is quiet, left out of `LinkState` and routes and
  kept open, and `ENTRIES_WAIT` counts from the first request for each page;
  an entry epoch (`EntryEpoch`) names its leader, a second leader of one epoch
  number makes two groups meet, and `PROTOCOL_VERSION` and `OLDEST_COMPATIBLE`
  become 2, a record saved by slice 4 counting as no saved session; the
  entries held with a kept `EpochStarted` are bounded at one page; a code that
  the handshake ignores gives no "Code read."; the glossary terms Entry epoch
  and Quiet link; slice 5 is ordered into steps 5a to 5f.
- Design, after the second implementation review of slice 4: the message
  protocol's `LEAVE_GRACE` and `Leave` rows and the leave sequence say that
  a device that creates or joins a session within `LEAVE_GRACE` closes its
  old links at once; the session logic cancels the grace's timer; the
  handshake runner's `members` hold at most 8; `reconcile` runs after
  `Entries` and `EpochStarted` too, and drops the forwarded entry of a
  participant that is not a member and that no reconcile saw as one once
  its handshake ends relayed (SC-08, SC-29).
- Design, from the code of slice 4's leaving step (SC-29): a device that
  leaves sends `Leave`, then its leadership runner, action pipeline and
  handshake runner forget what they kept of the session (`forget`: the role,
  election and catching up, the proposals and refusals kept, the forwarded
  handshakes with their timers and links under way, and a QR flow under way);
  `LEAVE_GRACE` later, the mesh runner closes every open link and forgets the
  session's members (`closeLinks`: told links, last heard, silence timers,
  away, copies), so that a session joined next, the same one included, starts
  afresh. Every receiver of `Leave` keeps that the sender left, neither ranked
  nor named; the leader numbers `participant-left` at once, or once caught up,
  and a new leader, once caught up, numbers it for each member that sent
  `Leave`, a leader that left included, before its kept proposals.
  `Forwarded.timer`, `HandshakeRunner.forget`, `MeshRunner.closeLinks`,
  `LeadershipRunner.forget` and `timer`, `ActionPipeline.forget` and the
  session logic's use of the Clock for `LEAVE_GRACE` are in the design
  classes; the unit tests of `forget` are planned under SC-29.
- Design, message protocol and test plan of slice 4's failover step (SC-19,
  SC-20, K4, DR-07), after the producer's proposal and three reviews. Each
  participant counts `SILENCE_TIMEOUT` from its own last message from the
  leader: an `EpochStarted` that names it while its leader is still heard is
  kept aside (the highest epoch, then the sender ranked first), with the
  entries that its sender numbers meanwhile, and followed when its own
  election starts if its sender is heard; no `Heartbeat` whose `leader` is
  that sender makes two groups meet, whoever sends it, and only the leader
  still heard `SILENCE_TIMEOUT` later does (slice 5). `EpochStarted` names
  every member heard, away ones included, but not those skipped or leaving;
  the ranking leaves away and leaving members out. A device whose page is
  hidden ranks nobody: it follows at once an `EpochStarted` that names it, and
  starts its election when its page is visible again only if its leader is
  still silent, away or gone; an election under way ends when its leader is
  heard again and not away, and starts when its leader's `Heartbeat` names
  another leader. A member away is silent only once no route reaches it.
  Catching up: `EntriesRequest` carries the new leader's last entry
  (`lastSequence`, `lastEntryEpoch`, instead of a range `from`, `to`: the
  codec and its tests change in the failover step), and its source answers
  with the next page of `Entries` when its log holds that entry, otherwise
  with a `Snapshot` (slice 5); the request is sent again when the route to the
  source changes, a source that does not answer within `ENTRIES_WAIT` (1 s, a
  new constant) is given up for the next longest acknowledged log, and K4's
  budget is 9 s at worst. One rule repairs a follower's log (slice 5): a gap,
  an entry already applied with another entry epoch, or a leader's `Heartbeat`
  that shows either or whose last entry comes before the follower's own sends
  `ResyncRequest`, one at a time, which the leader answers with `Entries` when
  its log holds the follower's last entry, otherwise with a `Snapshot`; a
  `Snapshot` that cuts off an action of the participant's own tells it that
  its actions were discarded, as a merge does, and its kept proposals follow
  the snapshot (DR-03). The design classes gain `LeadershipHost`,
  `MeshHost.heartbeat` and `silent`, `MeshRunner.isHeard` and `isAway`, the
  leadership runner's state and operations (`Leave` with the leaving step),
  `ActionPipeline.leaderHeartbeat`, `resyncRequest` and `afterGap`,
  `Session.holds` and `Replica.adoptAfterResync`; the FakeNetwork can drop
  chosen messages on one link (`drop`). `sequence-failover` and the analysis
  `state-leadership` follow. SC-19 and K4 are marked written with the leaving
  step (SC-29).
- Design, message protocol and test strategy, from the code of slice 4's
  leader's order (SC-17, SC-18): the action pipeline admits a newcomer on
  the leader (`admit`), which moves out of `SessionLogic` into the action
  pipeline, and asks the session logic for what it needs through a new
  `PipelineHost` (this device's replica, the session's app, and `keep`,
  which makes a command's replica this device's, saves it, tells on screen
  the domain events that the mockups show and shows the state). On the
  leader, a `JoinRequest` without `group` goes to `admit`, one with `group`
  to the leadership runner's `joinRequest` (slice 5); the session logic
  passes an `Entry` or an `ActionRefused` to the pipeline only from the
  leader it follows. A participant's replica keeps its proposals in order
  and drops none: only the first is under way, and the next is proposed
  once it is numbered (its counter at most the participant's `lastCounter`,
  by an entry or a snapshot) or refused (DR-03, `ProposeAction`,
  `Snapshot`, `class-design-domain`'s `Replica`). The pipeline resends the
  pending proposal, with the same counter, when the mesh runner tells that
  the route to the leader changed or appeared (`MeshHost.routeChanged`, no
  retry timer) and, with failover, to a new leader (`leaderChanged`, called
  by the leadership runner). A new leader keeps aside the proposals and join
  requests that reach it, and its own proposals, until it has caught up,
  then handles them in arrival order, the repeat check first (Catching up,
  `EpochStarted`, Ordering, `sequence-failover`). The leader keeps in memory
  the last counter it refused to each proposer and answers its resend with
  the same `ActionRefused`; DR-03 states that a new leader validates a
  resent refused proposal afresh. A refused action is forgotten by its
  proposer's replica when the refusal names its counter, and applied by no
  participant; the app is not told, so
  the app contract gains no operation, and an app's view that wants to
  avoid refused actions checks its own rules before proposing
  (`sequence-action`, the message protocol's `ActionRefused`, the design
  overview's domain events, the app contract's `propose`). The uses diagram
  shows who uses the replica. The slice plan and the matrix plan the tests
  of all this, record the criterion tests' own Playwright projects and
  K3's 240 s, how the harness proposes and reads actions through the test
  app, and run ADR-0017's test on the harness in Chromium. DR-03 is written
  in slice 5, with the test of the record that encodes `nextCounter` and the
  kept proposals, and what a reloaded participant does with its kept
  proposals is left to settle before SC-25's code.
- Design, message protocol and test strategy, from the code of slice 4's
  relays (SC-09): a forwarded handshake that ends relayed or refused keeps
  its entry, which forgets its link before the runner closes it, so that
  the pair is offered once (DR-02), until either participant comes back or
  their groups are linked again (a `participant-rejoined` entry for that
  member, the device's own `Welcome`, or its own `Snapshot` after a merge),
  or that member leaves; an offer from such a member replaces the ended
  handshake, one that crosses an offer under way is dropped, a returning
  device offers only once its merge decides, and a disconnected member is
  offered only after its `participant-rejoined` arrives. Any other entry
  ends when its link closes, which the handshake runner now hears
  (`linkClosed`); the mesh runner tells its links to everyone it reaches
  (`tellLinks`), also when a handshake ends relayed. The protocol lists the
  messages sent to everyone, `Heartbeat` and `GroupSummary` among them,
  never relays to everyone a `JoinRequest`, a newcomer's or a returning
  participant's, and says that a relay may pass a `participant-joined`
  entry on to its newcomer, which drops it. It records that the message
  identifier after a page reload is open until SC-25's code: a sender that
  had sent at most 256 messages before its reload would have its first ones
  after it dropped as copies. DR-02 says that a pair is offered once. The
  analysis activity diagram's loop ends once each other participant has a
  link or a forwarded handshake with the newcomer. The test strategy says
  which tests hold a link in its checks (`holdInChecks`: SC-10 on both
  devices, SC-11, DR-04, SC-36 to keep the linking screen; SC-09 and SC-15
  planned), plans that neither device offers again after a relayed end,
  unit tests of a closed forwarded link, a refused handshake, a replacing
  offer and a returning member, the comeback and merge checks of slice 5
  (SC-24, SC-28) and an SC-25 test of the message identifier after a page
  reload, and lists slice 4's relay tests of the mesh runner; slice 5
  records its choices with where each is recorded.
- Design, message protocol and test strategy, after the code of slice 4's
  forwarded handshakes (SC-08, DR-02): a device sends `LinkState` once it
  knows the participant at the other end of a link, which the QR handshake
  participant learns from the newcomer's `JoinRequest` and the newcomer from
  the first `LinkState` that names it, and when a forwarded handshake's link
  does not open in time; the QR handshake participant forwards a
  `JoinRequest` with `to` set to the leader; a `participant-joined` entry
  goes to every participant but its newcomer; a member offers a forwarded
  handshake to each member it has no link with once a route reaches it,
  after `Welcome`, a `Snapshot` or the entry that makes it a member, and the
  offer goes through the relays of its route; a participant that is not a
  member yet ranks last among the relays, the smaller identifier first;
  whether a device publishes a local address goes to every participant. The
  creator learns whether it publishes a local address when it creates the
  session, which waits for it, a returning participant when it answers the
  offer, and the WebRTC transport reads the throwaway offer after at most
  2 s of ICE gathering, once, possibly before the camera has run (DR-02,
  R-17); the browser adapters depend on the protocol for it. The design
  classes follow the code: `ForwardedHandshake.between` and `answered`, the
  domain `Mesh` with `EMPTY` and without `reaches`, the mesh runner's routes
  and its `Link` in place of the domain `Link`, the handshake runner's
  forwarded handshakes and when each ends, the session logic's `Creating`,
  and the runners' hosts. The forwarded handshake diagram draws the
  `LinkState` exchange that follows the `JoinRequest`, and the handshakes
  side by side; the admission diagram draws that exchange too. The test
  strategy measures the throwaway offer without the camera (M-14) and says
  which adapter tests wait in real time. The matrix and the slice plan list
  the new tests; DR-02 stays planned until the adapter test reads M-14's
  offers; slice 4 is in progress, and its plan records that `LinkState`
  between direct peers comes with SC-08, that SC-09 brings the end of a
  forwarded handshake and the leader as the forwarded request's `to`, that
  a follower drops a duplicate or a gap in the leader's entries until
  SC-19, and that these changes came after the code.
- Platform slice plan: M-01 and M-14 run after the five slices, in the
  first release candidate's manual run, so the networked session slice no
  longer waits for M-14; a section after the slices holds the test of the
  descriptions that M-14 records, and DR-08 and ADR-0016 stay open until
  then; slice 4 tests `publishesRealAddress()` on hand-shaped offers.
- Platform test strategy, from slice 3's third review: slice 3's known
  issue covers an answer read where an offer is awaited; slice 5 takes the
  newcomer's new start after a role swap; a third French screen scrolls at
  360 × 640; the matrix no longer traces SC-06, SC-07, SC-10 and SC-11 to
  `class-design-mesh`.
- Platform mockups, from slice 3's third review: the answer kept after a
  role swap says what to do if the other device says that the devices
  cannot reach each other; `sc-15-network-failure` and `sc-07-linking`
  follow SC-15's path; DR-04 to DR-06 reach the offer screens and the
  desktop camera view; the answer states' titles match their headings.
- Design, from slice 3's third review: DR-04 says why the count from the
  answer shown reuses `LINK_OPEN_TIMEOUT`, and settles the mirror cases: an
  answer read where an offer is awaited is ignored, and after a role swap
  an offer that the newcomer reads is the participant's new start; the role
  swap diagram draws each reader's case apart, and the QR handshake diagram
  the camera view that reads the answer; the design classes list the QR
  handshake flow's fields as the handshake runner keeps them; the analysis
  state diagram's `AnswerKept` and `FreshAnswerKept`, from the second
  review, name the other device.
- Platform test strategy, from slice 3's second review: the matrix's mockup
  cells follow the mockups, and its notes quote the test titles; the harness
  and determinism sections list the FakeNetwork's `cutOff` and
  `stopHolding`; the slice plan states both answer timers, the implicit role
  swap, the new mockup states by slice, and French screens that scroll at
  360 × 640; M-11 checks them.
- Platform mockups, from slice 3's second review: the new state
  `sc-15-network-failure-answer-shown`; a clearer status beside the offer to
  swap roles; the camera view drawn at real sizes, its 40 % rule worded by
  window; DR-04 to DR-06 in the camera view's notes; screens that may
  scroll at 360 × 640 with longer translations (Short windows).
- Design, from slice 3's second review: after a role swap, the device
  showing its answer keeps it beside SC-15's explanation; a participant
  whose camera reads an offer where it awaits the answer takes it as the
  other device's role swap (DR-04); the handshake runner keeps the QR
  handshake's states in its own flow, and the domain's unused QR handshake
  class is removed; the link-open time rests on the spike's success times;
  the role swap, QR and forwarded handshake diagrams follow.
- Platform test strategy, from slice 3's review: the slice plan records the
  answerer's swap offer, what waits for slice 5 and the slice's exceptions to
  the working loop; M-14 checks a late-read answerer; the harness section
  follows the steps; WebKit's Transport contract stays Chromium only; the
  matrix marks the QR mockup states written, widens DR-04 with its tests,
  completes DR-05, DR-06, DR-16 and the protocol row, and quotes the test
  titles.
- Design, from slice 3's review: a device showing its answer that no check
  reaches keeps it, and is offered to swap roles beside it
  `LINK_OPEN_TIMEOUT` after showing it (DR-04); the handshake runner counts
  that time with the Clock port, and a forwarded answerer from sending
  ForwardedAnswer; the view state names the handshake's side; DR-05 and
  DR-06 follow the scan guidance and the wake lock as built.
- Platform mockups, from slice 3's review: the new state
  `sc-10-swap-offered-answer-shown` (the answer kept beside the offer to swap
  roles); "Code read." on the display name and answer screens that follow a
  camera view; page titles end in " – Qrew"; on a phone the camera view takes
  at most 40 % of the height.
- Design and mockups, from slice 3: the link-open time counts from
  connectivity checks with the other end; the view state carries the
  handshake's role, the role swap and the sound and vibration choice; DR-06
  covers the camera view; both devices number the steps alike after a role
  swap; the newcomer's display name screen says "Code read." after the
  in-page scanner. The compact connection data and its prefix fit one QR code.
- Platform test strategy, from slice 3: each end-to-end device's own focus;
  the matrix marks slice 3's rows written; the slice plan records its
  settled choices.
- Design: the app contract's view part gains `followLanguage` and the SDK's
  own `CatalogLanguage`, through which an app's own message runtime reads the
  shell's language (ADR-0017); the app registry requires Localization; DR-13
  lets Localization and the composition roots import React; DR-10 counts a
  record that cannot be saved or loaded, or an unexpected one, as vanished.
- Platform test strategy: slice 2's plan corrected before its code; the
  harness gives each device frame its own browser languages; the Storage
  contract's Firefox preferences; the matrix marks SC-02, SC-32, SC-33 and
  DR-14 written.
- The devcontainer installs Playwright's browsers when it is created, and apt
  accepts the dated snapshot's expired index.
- Platform test strategy: the walking skeleton's findings (the Transport
  contract and the real link run in Chromium only, with the reasons, from
  the devcontainer, the laptop and one trial on the CI runner; where
  the browsers are installed; TypeScript 7 on a missing message; React's
  size; the deployment's base path). The matrix marks slice 1's rows written,
  and SC-01 reaches `sc-04-display-name` in the matrix and the mockups.
- Design classes: `DisplayNames.defaultDisplayName` takes 0 to 8 members,
  and its note states the numbering rule.
- The inlang plugins come from the lockfile, not from a CDN.
- `project-conventions` skill: Step 6 slice branches, a rule for the suffixes
  of review reports, and a rule for commit scopes (`decisions` for ADRs).
- `CLAUDE.md`: the planned skills include `use-case-diagrams` and
  `implementation`.
- Platform manual results list the items M-01 to M-14.
- Platform test strategy: its TDD section points to the slice plan; the test
  app moves to `apps/test-app`; the real link runs on a test page beside the
  shipped build; the traceability script searches citing tests only for rows
  that name a test file; each slice brings the unit tests of its domain and
  protocol code. The matrix adds the ADR-0029 row.
- Design: the test app is an app of its own, `apps/test-app`, held by the
  shell's app registry until the shared counter arrives (ADR-0029); its
  limits and refused actions are given when it is created; no file under
  `packages/` imports an app.
- `CLAUDE.md`'s repository map, the `project-conventions` commit scopes and
  the `implementation` skill's walking skeleton name `apps/test-app`.
- Design: the test fakes add a FakeNetwork (silence and restore, links held in
  connectivity checks, reloads, delivery with the fake clock) and a test app,
  and serve end-to-end tests; the K3 row matches the framing (an end-to-end
  test with a fake transport); DR-13 names dependency-cruiser as its check.
- Test folders' READMEs describe their content.
- Ports: the Transport port returns the link handle with the description
  and reports when connectivity checks start; the Camera port takes its
  listener through `listen`, like the others; the Storage port loses
  `clear()` and saves plain values; the Clock port gains `cancelTimer`.
- Domain interface: the session aggregate's commands number the entries and
  refuse what breaks an invariant, in place of the queries `canJoin`,
  `isRepeat` and `nextSequenceNumber`; the sequence diagrams `action`,
  `admission`, `forwarded-handshake`, `leave` and `reconnection` call them.
- Protocol interface: `encodeConnectionData` takes the offer URL's start;
  `encodeRefusal`, `whoMustUpdate`, `encodeReplica` and `decodeReplica` are
  added. The shell, not the session logic, removes an offer's fragment from
  the address (message protocol, sequence diagram `qr-handshake`).
- Message protocol: a former leader that comes back leads a group of its own
  and goes through the merge of groups, never through resync; a group's size
  counts only the participants that follow its leader; a returning
  participant always carries its group summary; after a merge, participants
  follow the kept branch's epoch, and the kept leader catches up from its own
  group only; leaving removes the session from the saved record and keeps the
  preferences.
- Design rule DR-07: an away leader that comes back follows the kept branch
  after the merge.
- Glossary: a group can be a participant alone or a former leader and those
  still following it; a branch can come from any group apart.
- Glossary: every participant sends heartbeats, not only the leader; new
  terms away, entry, group summary, paused, proposal counter and snapshot.
- `CLAUDE.md`: QR scanning with zxing-wasm instead of qr-scanner (ADR-0014).
- `class-diagrams` skill: reviewer item M8 on the aggregate's invariants.
- `architecture-and-adr` skill: the Step 4 architecture documents
  (components and message protocol) and their reviewer items.
- CI actions are locked by `actions.lock` instead of SHA pins in workflows.
- The devcontainer installs Java, Graphviz and fonts from a dated Debian
  snapshot; diagram rendering through Docker always uses `linux/amd64`.
- Order of work: a feasibility spike after each framing, before Step 1.
- Platform risk register and scope updated with the spike results; new risk
  R-17 (devices that publish only `.local` addresses).
- Decision D-10 settles the first QR handshake flow (former question Q-08);
  assumption AS-04 now requires a usable camera on both devices, and
  OUT-16 puts devices without one out of scope.
- Platform glossary: new terms "Display name", "In-page scanner", "Qrew
  version" and "Role swap".
- Platform glossary: new term "Follower"; "Qrew version" now says that
  incompatible versions cannot take part in the same session.
- Accessibility baseline: goal G9, success criterion K10, constraint C9,
  scope item IN-19, decision D-11 (WCAG 2.2 AA, former question Q-05), risk
  R-18 and decision D-13 (a QR handshake must be possible without help).
  The Step 1 requirements are amended next to cover IN-19 and K10.
- Decision D-12 and ADRs 0011 to 0013: React, React Aria Components
  and Tailwind CSS v4 for the user interface.
- `CLAUDE.md` proposed stack: React, React Aria Components, Tailwind CSS v4
  and axe-core.
- Platform requirements: user story US-14, scenarios SC-36 and SC-37
  (accessibility, D-13), interpretations I-14 and I-15, coverage of IN-19 and
  K10.
- Platform glossary: new term "Announcement".
- Platform mockups (Step 3, first delivery): conventions, palette, screen
  inventory, scenario coverage, and the home, offer shown and session
  running mockups.
- Platform analysis: SC-36 and SC-37 noted as traced by the mockups.
- Platform mockups: the 15 remaining screen states of the inventory, and
  the failure texts of SC-14 and SC-16.
- Platform mockups: the wide screen rule and three desktop mockups, texts
  that never depend on the device, and a close button for persistent
  messages; the mockups skill covers wide screens.
- Platform framing: decisions D-14 (no third-party STUN or TURN server)
  and D-15 (the branch kept after a network split), which close the open
  questions before Step 4, and the glossary terms Group and Participant
  identifier.

### Fixed

- The session screen's status messages are told in four regions that stay
  in the page: the status, one for each kind of message that stays until
  dismissed, and one below. Dismissing a message that stays no longer
  announces an older message again, nor moves the focus off the other
  Dismiss button, and a second message that stays is announced reliably. A
  message that stays, told again, replaces the earlier one of its kind
  (end-of-slice mockups review F12).

- The status message's Dismiss button, the disclosure's label, the test
  app's list of actions and the switch's thumb follow the writing direction
  (`end-0`, `text-start`, `ps-6`, an `rtl:` translation), so a right-to-left
  locale would not put the button over the text nor the thumb outside its
  track (end-of-slice review F10).
- The dependency rules check no longer breaks other checks run beside it:
  each run names its samples with a random tag, and the tree-wide
  `depcruise`, oxlint and type check leave the samples out, a sample left
  by a killed run included (end-of-slice review F11).

- A device that missed another's `Back` (a split, a closed link, or no
  link yet) no longer holds it away for good: a `Heartbeat` now says `away`
  while its page is hidden, and one from a visible page marks its sender
  present (P-ELECT-08). Two groups whose leaders heard each other never
  merged in 6 of the 600 runs of the convergence run before it.

- Session logic: a device decided on an older summary of its kept leader,
  which has since led another merge and started a new one with it, abandons
  its merge at its second `JOIN_RETRY` (P-VANISH-12). Before, in a chain of
  leaders that hear each other only through relays, the two waited for each
  other for good: five groups of one did not become one session in 4 of 240
  orders and phases.
- Session logic: a leader with no merge under way starts no merge on a
  summary of a leader whose merge it kept on that leader's other summary of
  the same epoch (P-PAIR-13). Before, in a chain of six groups of one, two
  leaders that each kept their own branch of one merge merged again and again
  without end in 4 of 1440 orders and phases.

- Session logic: a leader's group summary lists a member that has just
  acknowledged its epoch (`EpochAck`) even while that member's last
  `Heartbeat` still names the leader of its former group (P-SUMMARY-17).
  Before, N groups that met at once after an outage cost one more merge
  for each group gained this way: the epoch rose by 21, not 7, for eight
  devices, and they took 23 s to be one session, now 10 s.

- Session logic: a device decided against its own branch, or in both
  summaries of a merge, whose QR handshake, started before the decision, comes to send its `JoinRequest` keeps its
  merge and sends it once the merge has ended (P-SUMMARY-16); before, the
  `JoinRequest` ended the merge with no abandon, and the device kept its
  kept leader's entries aside, its proposals unsent, for good. The message
  protocol now also writes that a returner's `JoinRequest` replaces an
  undecided merge, or a part decided for its own leader's branch
  (P-SUMMARY-15).
- Session logic: a follower that `Entries` leave behind the last entry of its leader's
  latest `Heartbeat` asks for the next page at once, as the message protocol
  says, not at the leader's next `Heartbeat`: a member `MAX_LOG` entries
  behind catches up within one `HEARTBEAT_INTERVAL`, not four.
- Session logic: a kept leader still catching up that follows another
  participant's `EpochStarted` abandons its merge, told nothing: it forgets
  the merge's `EpochStarted` and the members it refused, and follows that
  participant as any follower, where it held the merge until it led again
  (P-KEPTLEADER-07; step 5g).
- Session logic: a kept leader still catching up that reads a code as a
  returner keeps its merge, where the handshake replaced it; its first
  `JoinRequest`, at `JOIN_RETRY` after that merge has ended, carries its
  group's summary as it stands then (P-KEPTLEADER-08; step 5g).
- Session logic: a device that adopts a merge `Snapshot` no longer keeps an
  earlier merge's members excluded as its sources: elected later, its former
  leader gone, it asks the member with the longest log among them for its
  entries (P-CATCH-03; step 5g).
- Session logic: a leader that reads the code of a participant that follows
  it ends its QR handshake at that follower's answer, a summary of its own
  group, with nothing announced and no merge, where the follower forwarded
  its `JoinRequest` back and the handshake stayed on its screens
  (P-SUMMARY-14; step 5g).
- Session logic: a follower decided for its own leader's branch takes part
  in its leader's next merge: that leader's later `GroupSummary` naming
  another leader replaces its part, where it was dropped; the new part
  decides once the other leader's summary reaches it (P-KEPTFOLLOWER-05;
  step 5g).
- Session logic: a follower decided for its own leader's branch no longer
  waits for good when that leader dropped the merge before deciding it. At
  its leader's `Heartbeat` naming no partner in `merging`, or another than
  its summary names, in an epoch not above the summaries', it ends its part
  as an undecided part does, told nothing, sends `GroupSeen` again while
  the groups still meet and offers its forwarded handshakes
  (P-KEPTFOLLOWER-04; step 5g).
- Session logic: a device decided for the other leader's branch no longer
  waits for good on a kept leader that will never send the merge. It
  abandons the merge, as at the kept leader's silence, when that leader's
  `Heartbeat` names another leader in an epoch not below its summary's
  (P-VANISH-10, L5), or when `JOIN_RETRY` + `HEARTBEAT_INTERVAL` after the
  decision the kept leader has shown no decision of the merge, neither a
  `Heartbeat` above both summaries' epochs nor its `EpochStarted` followed;
  at `JOIN_RETRY` it then sends no `ResyncRequest` yet (P-VANISH-11; step
  5g).
- Session logic: a leader admitted in the other group during a network split
  can now start the merge. A leader with no merge under way starts its part
  on a summary naming it from a sender that its replica does not hold when a
  member heard within `SILENCE_TIMEOUT` names that sender as its leader in
  its latest `Heartbeat`, and drops it otherwise (P-PAIR-12, P-MEET-06). A
  follower keeps aside such a summary naming its own leader, the latest one
  per leader, a later one of that leader naming another taking it out,
  sends no `GroupSeen` on it, and decides on it with its own leader's
  summary, so that its actions discarded are told as `actionsDiscarded`
  (P-MEET-07; step 5g, L1).
- Session logic: groups that meet at once now merge one pair after another.
  A leader starts a merge only when its identifier is smaller than that of
  every live leader that it hears, and then with the smallest of them, once
  that leader's last `Heartbeat` names no other partner, heard or not;
  before, it started with any larger leader that it heard, so a third
  leader's summary met a merge under way and went again `SILENCE_TIMEOUT`
  later. The live leaders have one definition with its ends: a member's
  `Heartbeat`, its own or naming it, while a message of its own was heard
  within `SILENCE_TIMEOUT` (never for a device never heard, as before for a
  leader that the replica does not hold), its `EpochStarted` or summary, a
  summary naming a third leader included, and a follower's `GroupSeen` for
  `SILENCE_TIMEOUT` + `HEARTBEAT_INTERVAL`, one received during another merge
  included; never a device away or that sent `Leave`, one whose
  later `Heartbeat` names another leader, or the leader of a summary in a
  record of a merge. Unit tests in `group-meeting.test.ts`; the integration
  test of three groups meeting at once now finds no summary sent again
  (P-PAIR-10, P-PAIR-11; SC-28, step 5g, F2).

- Session logic: a follower of a merge's kept group whose merge
  `EpochStarted` was lost asks its leader for it again with `ResyncRequest`
  at each `Heartbeat` of that leader in the higher epoch, for `JOIN_RETRY`
  from the one that ended its part, even when its log already matches the
  leader's; before, it asked only while its log differed from the leader's,
  so its request waited for the kept leader's first merge entry. Unit tests
  cover the request with equal logs and none in its own epoch; three
  integration cases cover the lost `EpochStarted`, either group kept, and
  the lost resends (P-KEPTFOLLOWER-01, P-KEPTFOLLOWER-03; SC-28, step 5g,
  F6).

- Session logic: a `GroupSeen` out of date no longer holds a leader in a
  merge with a device that no longer leads. A follower names, and repeats
  every `SILENCE_TIMEOUT`, only a device whose latest `Heartbeat` names no
  other leader in an epoch not below the latest in which a message showed it
  leading, and the repeat names that epoch; a leader drops a `GroupSeen`
  naming a device whose last `Heartbeat` names another leader in an epoch not
  below the `GroupSeen`'s, and no message that shows it such a device leading
  makes two groups meet (P-MEET-01, P-MEET-02, P-ORDER-19; SC-28, step 5g,
  F5).

- Session logic: a leader whose own replica lists it disconnected no longer
  stays so in its group for good: a member numbered disconnected while it
  kept following that then leads or resumes after a reload, or a new leader,
  a merge's kept leader included, that caught up from a log listing it
  disconnected. Once caught up, it numbers `participant-rejoined` for
  itself, first in its upkeep and after a merge's own entries, and takes the
  lowest seniority (P-NEVERLEFT-06, P-CATCH-07; SC-22, step 5g, rule A).

- Session logic: a proposal refused by a leader that resumed after a reload,
  in an epoch above the proposer's, is no longer lost on every device: the
  refusal is dropped and the proposal stays pending for the leader that the
  proposer follows next (P-FILTER-03; SC-25, step 5g, F4 review F3).

- Session logic: a leader that reloads its page and comes back through a
  code before its followers' `SILENCE_TIMEOUT` no longer leaves the session
  apart for good. A follower that sees the leader it follows lead an epoch
  above its own, by its `Heartbeat` naming itself, its summary, its
  `JoinRequest`'s group or an `EpochStarted` not naming it, with no merge
  under way, sends it one `ResyncRequest`; with no `EpochStarted` of it
  naming the follower within `HEARTBEAT_INTERVAL`, its election starts
  without ranking it, and the groups merge as for any return. The resumed
  leader drops a `JoinRequest` whose group names it in an older epoch and
  answers a `ResyncRequest` from an older epoch with nothing; a follower
  applies no entry of its leader sent in an epoch above its own, and a QR
  handshake participant in that election forwards a `JoinRequest` to no one
  (P-RESUME-03, P-RESUME-04, P-ORDER-08, P-ORDER-48; SC-25, step 5g, F4).

- Session logic: a follower's part of a merge, undecided or decided for its
  own leader's branch, ends with nothing told as soon as it no longer
  follows that leader, by an election or another leader's `EpochStarted`
  (P-KEPTFOLLOWER-02), so that a follower whose kept leader fell silent
  before its merge `EpochStarted` reached it no longer keeps the merge for
  good and the groups merge.
- Session logic: a candidate no longer restarts its `ELECTION_WAIT` when a
  `Heartbeat` from its former leader naming another leader starts its
  election again, so that it skips a first in rank that sends no
  `EpochStarted` (P-ELECT-02) instead of staying a candidate for good.
- A status message told again with the same text, "Paused until the
  connection is back" at each action tried while disconnected, puts a new
  text in its status region, keyed by its message identifier, so that a
  live region announces it again, where the unchanged text was announced
  once only (SC-23, I-14).
- A quiet link that carries messages again is told by both its ends, its
  peer sending its `LinkState` again once the other end names it again,
  as for a new link (SC-27).
- The kept leader of a merge numbers the other group's departures before
  its newcomers, so that a newcomer that fits only once they left is
  admitted, where it was dropped as over the app's maximum (SC-28).
- Keyboard focus on a header menu item ("Invite someone", "Leave") shows the mockups' 3 px indicator inside the item, which the menu's scrolling box would clip outside; only a grey background showed it before (1.12:1, WCAG 1.4.11), and the ADR-0012 rule test now arrows through the Session menu.
- The test app names the proposer of an action whose proposer left by the display name that the action carries, taken when it was proposed, and an action that carries none by a catalog text, where it showed the action's JSON with a participant identifier (SC-29).
- The test app's French action text reads "Action proposée par {name}", which needs no elision before a name that starts with a vowel ("Action de Ana" before).
- The test app's list of applied actions sits in a polite live region (`role="log"`), so that each action applied, its own or another participant's, is announced without moving the focus (WCAG 4.1.3).
- The test app's ordered list shows its numbers (`list-decimal`), each action's place in the leader's order; Tailwind's preflight had removed them, and WebKit drops the list semantics of a list without markers (WCAG 1.3.1).
- A 32-character display name without spaces wraps anywhere at 320 CSS px (`wrap-anywhere`) in a status message, the participants list and the test app's list, where it ran past its box and made the page scroll sideways (WCAG 1.4.10).
- The end-to-end harness opens a device's frame again as a new frame when a step gives it other app limits, where it reloaded the frame and once waited without end in WebKit (SC-02), and it fails within 15 s, naming the device, if the frame does not register.
- A device that creates or joins a session within `LEAVE_GRACE` of leaving one closes the old session's links at once, where the grace's timer then closed the new session's links and forgot its members (SC-29).
- A member that receives a newcomer's `ForwardedOffer` before the entry that admits the newcomer keeps that forwarded handshake, which its next reconcile dropped, closing the link under way, so that the pair stayed relayed; only the handshake of a participant that is no longer a member is dropped (SC-08, SC-29).
- The forwarded entry of a participant that is not a member, and that no reconcile saw as one, goes once its handshake ends relayed, where it stayed for good and kept that participant's later offers unanswered (SC-08).
- The test app's log announces additions only (`aria-relevant="additions"`), so that a language change, which rewrites every listed action, is not read as new actions; the ADR-0012 rule test presses "Add an action" with a real click and checks that the focus stays on it, and where it was on the other device.
- A participant that comes back a second time to the same kept leader starts a new merge: the kept leader's record of a merge (the summary merged, its own sent and the merge's epoch) makes a `JoinRequest` a repeat only when its `group` has the epoch, leader and `lastSequence` of the summary merged, and goes once the participant's `Heartbeat` shows its merge `Snapshot` adopted or once it is numbered disconnected; both ends hung on the linking screen, or a session of two ended with two leaders (SC-24).
- A device decided against its own branch abandons the merge when the kept leader stays silent for `SILENCE_TIMEOUT` before its merge `Snapshot`, before any election: its own log kept, the entries kept aside dropped, a returner back on `sc-23-disconnected` with "Could not link again. Read a code to try again.", then an epoch above the merge's; a leader drops a merge not decided yet whose returner and other group stay silent, and a follower of the kept group ends its part of the merge at its leader's `EpochStarted`, or at its `Heartbeat` above the summaries' epochs; the merge's screens and `busy` answers had no exit (SC-23, SC-24).
- A relay passes a `GroupSummary` on to everyone it reaches, as the message protocol lists it among the messages to everyone, so that a member with no direct link to its leader gets both summaries of a merge (SC-28).
- `sc-23-disconnected` keeps the session status region of the screen and changes its text, and a second region, empty until its first message, holds the messages told since the state began, so that "Disconnected from the others", a message below it and "Connected to the others again" are each announced; the message from before the state no longer shows below its status, and the French explanation reads "le code d’un autre appareil" (SC-23, I-14).
- A device decided against its own branch that starts a new QR handshake before its merge `Snapshot` ("Read a code", "Invite someone", an offer opened) abandons the merge first, without a word, then starts an epoch of its own above the merge's; the new `JoinRequest` reused the decided merge's summary, and the device that read it ended following a leader whose list showed it disconnected (SC-23, SC-24).
- A leader no longer answers with a `Snapshot` the `ResyncRequest` of a member that its replica lists as disconnected and of which it has no record of a merge: a device waiting for its merge `Snapshot` from that leader would take it as the merge's; such a member comes back through a merge (SC-28).
