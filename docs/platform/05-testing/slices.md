# Slice plan — platform

Step 6 builds the platform in five vertical slices, in this order: the walking
skeleton, the local session (one device), the QR connection, the networked
session and the error cases. The test app is the app of every slice: the
shell's app registry holds it until the shared counter arrives
([ADR-0029](../../decisions/0029-ship-the-test-app-until-the-shared-counter-arrives.md)).
Each slice is built, reviewed, shown, validated and frozen with the
`implementation` skill; it is done when CI is green on `main`.

Every automated test that the [traceability matrix](traceability.md) plans is
written in exactly one slice, listed below, or, for the descriptions that M-14
records, in the commit that follows the slices
([After the slices](#after-the-slices-recorded-descriptions)). A test file may grow over several
slices; each listed test is the part that cites the row. A row is marked
written in the slice that writes its last automated test, even when a manual
item also checks it; manual results go to
[manual-results.md](manual-results.md). Each mockup state's row is marked
written in the slice that first reaches it end to end
([Mockup states by slice](#mockup-states-by-slice)). The rows and ADR items
that only another scope, a manual item or an earlier step checks are listed in
[Rows and ADR items checked elsewhere or by hand only](#rows-and-adr-items-checked-elsewhere-or-by-hand-only).
Test names follow the strategy: `<ID>: <scenario name>`, or
`<ID>: <what the row checks>`.

The strategy's coverage threshold on the domain and the protocol holds from
slice 1. Beyond the listed tests, each slice brings unit tests for every branch
of the domain and protocol code it adds: for example, the connection data
codec's round trip on descriptions created in Playwright's Chromium in slice 1
(Firefox's carry no candidate there, strategy, Browser adapters), and the codec of the messages of a QR handshake in slice 3.

## How phones and other devices reach a slice

- The laptop runs the slice on `localhost`, a secure context (ADR-0018).
- Phones and other computers use the site that GitHub Pages deploys from
  `main` after CI succeeds (ADR-0020). That is the "preview deployment" of
  ADR-0018: there is no deployment per branch, so a slice reaches phones once
  it is frozen and pushed.
- For M-11, the states that real devices cannot produce on demand are reached
  in the end-to-end harness, served from the laptop on the local network and
  opened on each device, as the strategy says.
- The manual protocol runs on the release candidate, as the strategy says.
  The first release candidate is `main` after the error cases slice. M-01
  and M-14 (R-01, R-09, D-10, DR-04) could run on the deployed site from the
  QR connection slice on. The maintainer runs them after the five slices,
  in the first release candidate's run, so the networked session slice does
  not wait for M-14's fixtures
  ([After the slices](#after-the-slices-recorded-descriptions)). The cost:
  a defect of the QR handshake or of the codec on real devices shows only
  after slices 4 and 5. The release tag goes on the candidate; the fixture
  commit follows it. A change to shipped code that M-01, M-14 or the fixture
  test calls for goes through the working loop and makes a new release
  candidate, on which the manual items it touches run again.

## 1. Walking skeleton

**Goal:** Ana opens the deployed Qrew, creates a session with the test app
under a display name, and is its leader; a real WebRTC link opens between two
browser contexts; every CI job of the strategy runs.

It creates the workspaces `packages/core`, `packages/sdk`, `packages/ui-kit`,
`apps/shell` and `apps/test-app`; the screens of its mockup states and the
test app's view come with their English and French catalogs; the shell's app
registry holds the test app, with 1 to 8 participants and no refused action. The real link runs on a test page,
`tests/e2e/shipped/real-link.html`, built beside the shipped build from the
shell's `WebRtcTransport` and the connection data codec, and never deployed.

| Test                                                                                                                                                                          | Level                        | Rows                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------ |
| `session-creation.feature`, `@SC-01`                                                                                                                                          | E2E                          | SC-01                                                        |
| `tests/integration/session-creation.test.ts`, SC-01                                                                                                                           | Integration                  | SC-01                                                        |
| `packages/core/src/domain/session.test.ts`, creating a session makes its creator the leader                                                                                   | Unit                         | SC-01                                                        |
| `packages/core/src/domain/display-name.test.ts`, trimming, at most 32 code points (the creator's name, I-03)                                                                  | Unit                         | SC-04 (unit part)                                            |
| `packages/core/src/session/session-logic.test.ts` and `packages/core/src/domain/display-names.test.ts`, the creator's name or "Participant 1"                                 | Unit                         | I-03                                                         |
| `tests/e2e/shipped/k2-own-origin.spec.ts`, every request of opening Qrew and creating a session goes to Qrew's origin, locally and deployed                                   | E2E, shipped                 | K2 (requests), ADR-0020                                      |
| `tests/e2e/shipped/deployed-https.spec.ts`, on the deployed site: an `https://` address, HTTP redirected to it, a secure context with the camera API and the offline cache    | E2E, shipped (deployed site) | C4                                                           |
| `apps/shell/src/adapters/web-rtc-transport.test.ts`, no ICE server in the configuration                                                                                       | Adapter                      | D-14 (adapter part)                                          |
| `packages/core/src/testing/contracts/transport.contract.ts`, against the FakeTransport and the WebRtcTransport                                                                | Unit, adapter                | Strategy: contract suites                                    |
| `tests/e2e/shipped/real-link.spec.ts`, on the test page: a link between two contexts from rebuilt connection data, in Chromium (see below)                                    | E2E, shipped                 | ADR-0016 (real link)                                         |
| `apps/shell/src/adapters/crypto-random.test.ts`, the bytes asked come from `crypto.getRandomValues`                                                                           | Adapter                      | Strategy: adapter tests                                      |
| `tests/e2e/shipped/offline.spec.ts`, load, go offline, reload, create a session with the first registered app                                                                 | E2E, shipped                 | SC-31, K6, ADR-0019, ADR-0029                                |
| `scripts/check-precache.mjs`                                                                                                                                                  | Static                       | SC-31, ADR-0019                                              |
| `scripts/check-catalogs.mjs`; Oxlint's `react/jsx-no-literals`; `tsc` on a missing message function                                                                           | Static                       | K9 (static part), ADR-0017 (static part), ADR-0022           |
| `depcruise` rules, `no-non-package-json` included; `scripts/check-dependency-rules.mjs`                                                                                       | Static                       | DR-13, ADR-0003 (consequences), ADR-0021, ADR-0024, ADR-0029 |
| `scripts/check-traceability.mjs`                                                                                                                                              | Static                       | ADR-0027 (mechanism)                                         |
| `tests/e2e/steps/screen-checks.ts`, run by the step hook and by a step that reaches a screen within it: axe-core with K10's tags, status regions announced, focus on the `h1` | E2E                          | K10, I-14, ADR-0028 (hook; every state by slice 5)           |
| `tests/e2e/rules/adr-0012-focus-visible.spec.ts`, every control focused by keyboard shows the 3 px focus indicator, on the shipped build                                      | E2E                          | ADR-0012 (focus visible)                                     |

**Rows marked written:** SC-01, SC-31, K6, C4, DR-13, I-03, ADR-0003
(consequences), ADR-0013 (with the implementation review), ADR-0018, ADR-0019, ADR-0020, ADR-0021, ADR-0022, ADR-0023, ADR-0024,
ADR-0025, ADR-0026, ADR-0029, ADR-0030. SC-31 and K6 keep their manual item, M-04.

**CI jobs added:** every job of the strategy's CI table: Type check, Lint,
Unit and integration tests, Build, End-to-end tests, and the deployment
followed by the K2 and C4 tests against the deployed site. Each new action is
recorded in `actions.lock` (ADR-0009).

**ADR items met:** ADR-0011 (React only in the UI layer, checked by
dependency-cruiser), ADR-0012 (each new UI component checked against WCAG 2.2
AA; the focus indicator checked by keyboard), ADR-0013 (Tailwind CSS v4 with its plugin, no runtime styling), ADR-0018
(CI builds the shell; the skeleton is deployed from a second build of the same
commit), ADR-0019 (the
precache manifest and the offline reload), ADR-0020 (deployment from `main`
after CI; K2 and C4 on the deployed site), ADR-0022 to ADR-0026 (their CI jobs),
ADR-0027 (the mechanism: `bddgen`, the tag expression, the traceability
script), ADR-0028 (the axe-core step), ADR-0029 (the shell's registry holds
the test app).

**Choices settled, and where each is recorded:**

- npm's `install-strategy=linked` (ADR-0003): kept in `.npmrc`, or refused in a
  new ADR.
- React's size against the offline cache (ADR-0011): measured in the build and
  recorded in the strategy's Tools section, with a new ADR if React must
  change.
- Where the browsers are installed, in the devcontainer image or by the CI job
  (ADR-0026); whether `.local` names resolve on the CI runner, and the switch
  if not; whether WebKit on Linux opens data channels for the Transport
  contract: recorded in the strategy's Browser adapters section.
- The missing message case of ADR-0017 under TypeScript 7 (ADR-0022): recorded
  in the strategy's K9 line.

Strategy records go through the `test-strategy` skill, new ADRs through
`architecture-and-adr`.

**Settled by the walking skeleton:**

- `install-strategy=linked` refused:
  [ADR-0030](../../decisions/0030-keep-npm-hoisted-install-layout.md) keeps
  npm's hoisted layout, and dependency-cruiser's `no-non-package-json` rule
  catches an undeclared import.
- React stays: the shell precaches 8 files, 323.5 KiB, its script 94.5 kB
  compressed ([Tools](README.md#tools)).
- The browsers are installed by the CI jobs and when the devcontainer is
  created; `.local` names resolve between two Chromium contexts, on the CI
  runner too; Firefox gathers no ICE candidate in the container or on the
  runner, and WebKit on Linux resolves its `.local` names between two
  contexts nowhere, and within one page on the runner only, so the Transport
  contract and the real link run in Chromium only, and a link in Firefox and
  WebKit is checked by hand
  ([Browser adapters](README.md#browser-adapters)).
- TypeScript 7.1.2 reports TS2339 on a missing message function
  ([K9](README.md#success-criteria)).

**Screen elements that come with later slices:** the three states reached
here follow their mockups except for elements that no row of this slice needs
(producer guide item 15 of the `implementation` skill): the "Language" select
comes with SC-33 (slice 2); the "Join a session" button and the "Session"
menu, whose first item is "Invite someone", with SC-07 (slice 3); the menu's
"Leave" with SC-29 (slice 4). Likewise, `encodeConnectionData` takes no
`qrPrefix` yet: the QR connection slice, which first encodes an offer URL,
adds it.

**Disagreement recorded:** SC-01 reaches `sc-04-display-name`, since the
creator chooses a display name (I-03), but the matrix and the mockups'
scenario coverage table list only SC-04 and SC-05 for that state. Slice 1
adds SC-01 to both, through the `test-strategy` and `mockups` skills (done).

**Before the push:** the maintainer enables GitHub Pages for the repository,
with "GitHub Actions" as its source and "Enforce HTTPS" ticked (ADR-0020, C4).

**Manual items made possible:** M-12 for creating a session, on the next
release candidate.

**Status:** done.

## 2. Local session

**Goal:** on one device, a participant waits for the app's minimum number of
participants, uses Qrew in English or French, and finds their language and
identity saved.

The build adds `@react-aria/optimize-locales-plugin`, so that only React
Aria's English and French strings ship (DR-14, ADR-0012).

| Test                                                                                                                                                                            | Level       | Rows                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ------------------------- |
| `session-creation.feature`, `@SC-02`                                                                                                                                            | E2E         | SC-02                     |
| `tests/integration/session-creation.test.ts`, SC-02                                                                                                                             | Integration | SC-02                     |
| `packages/core/src/domain/session.test.ts`, `Session.create` below the minimum leaves the app not started                                                                       | Unit        | SC-02                     |
| `languages.feature`, `@SC-32` and `@SC-33`                                                                                                                                      | E2E         | SC-32, SC-33              |
| `apps/shell/src/i18n/language.test.ts`, I-04                                                                                                                                    | Unit        | SC-32                     |
| `apps/shell/src/i18n/localization.test.tsx`, React Aria's locale follows the catalogs                                                                                           | Adapter     | DR-14                     |
| `apps/shell/src/i18n/localization.test.tsx`, a registered app's view in the shell's language (ADR-0017)                                                                         | Adapter     | SC-33 (adapter part)      |
| `packages/core/src/session/session-logic.test.ts`, the chosen language saved, and given again by the Session API after a reload (the same MemoryStorage)                        | Unit        | SC-33 (unit part)         |
| `packages/core/src/session/storage.test.ts`, persistent storage asked when a session starts; a record that cannot be saved                                                      | Unit        | DR-10 (unit part)         |
| `apps/shell/src/adapters/indexed-db-storage.test.ts`, an unexpected value, a database that does not open in time                                                                | Adapter     | DR-10 (adapter part)      |
| `apps/shell/src/adapters/indexed-db-storage.test.ts`, the Storage contract                                                                                                      | Adapter     | SC-25 (adapter part)      |
| `packages/core/src/testing/contracts/storage.contract.ts`, against MemoryStorage                                                                                                | Unit        | Strategy: contract suites |
| `packages/core/src/session/identity.test.ts`, 128 random bits saved with the replica                                                                                            | Unit        | DR-16 (identity part)     |
| `packages/ui-kit/src/select.test.tsx`, `disclosure.test.tsx`, `status-message.test.tsx` and `screen-layout.test.tsx`, rendered alone: roles, names, keyboard, the label's press | Adapter     | Strategy: UI components   |
| `scripts/check-react-aria-locales.mjs`, React Aria's strings for English and French only                                                                                        | Static      | DR-14                     |
| `packages/core/src/protocol/replica-encoding.test.ts`, the replica as the Storage port saves it, with base64url identifiers                                                     | Unit        | DR-16 (encoding part)     |

**Rows marked written:** SC-02, SC-32, SC-33, DR-14.

SC-02's unit test checks that a new session below its app's minimum has not
started its app. `isPaused` holds only once the app has started (design
classes, `Session`), and a started app can fall below its minimum only when a
participant disconnects or leaves (`disconnect`, `remove`): its unit test comes with DR-17's other tests, in
slice 5. SC-33 is written here: the language choice is this slice's, and the
test that a language change keeps the links open belongs to ADR-0017's row,
in slice 4.

**Screen elements that come with later slices:** the "Language" select that
slice 1 left out comes here, in the header of `sc-32-home`,
`sc-04-display-name`, `sc-17-session-running` (and its desktop state) and
`sc-02-waiting`. `sc-02-waiting` follows its mockup except for the "Session"
menu, whose first item is "Invite someone", and the "Invite someone" button,
which come with SC-07 (slice 3), and the menu's "Leave", with SC-29 (slice 4),
as on `sc-17-session-running`.

**CI jobs added:** none.

**ADR items met:** ADR-0012 (the locales plugin; WCAG 2.2 AA for the new
components) and ADR-0013 for the new components.

**Choices settled:**

- The app's view follows the shell's language through
  `AppView.followLanguage`, which the shell's app registry calls once; the
  app's own Paraglide runtime then reads the shell's language
  (`overwriteGetLocale`, ADR-0017). The design classes had left it out; the
  app contract diagram adds it. Found when the test app's view stayed in
  English after a change to French.
- Localization imports React for React Aria's `I18nProvider`: DR-13 names
  it. The shell's build configuration imports React Aria's locales plugin, a
  build step: DR-13 says so, and the dependency-cruiser rule exempts that
  plugin only.
- The Select's label is visible beside its trigger, inside the same box, so
  that the trigger's accessible name holds its visible text (WCAG 2.5.3,
  axe-core's `label-content-name-mismatch`); a press on the label opens the
  list. With 200 % text, the box wraps its label and value onto two rows.
  The French catalogs put a narrow no-break space (U+202F) before a colon and
  inside guillemets.
- The saved replica is JSON with base64url identifiers (`encodeReplica`). A
  record that cannot be saved or loaded, or that holds an unexpected value,
  counts as one that vanished, and the first screen waits for it at most
  2 seconds (DR-10, design).
- The participants disclosure shows its summary "you" when the local
  participant is alone (`sc-02-waiting`, `sc-17-session-running`); the
  summary of statuses comes with disconnections (slice 5).
- Until slice 5, the session screen works out from the app's limits how many
  participants are still needed; slice 5 moves it to the session logic with
  DR-17's status messages and `paused`, as the design's `ViewState` has them.
- The UI kit's components get their adapter tests, rendered alone, when a
  slice adds or changes them: here the Select, the Disclosure (its summary),
  the status message (its icon) and the screen layout (its header's end
  slot). Those that slice 1 added and this slice left as they were (button,
  radio group, text field, heading) get theirs with the slice that next
  changes them.

**Manual items made possible:** M-11 and M-12 for the screens of this slice,
on the next release candidate. In Firefox, M-12 meets the persistent storage
prompt when it creates a session.

**Status:** done.

## 3. QR connection

**Goal:** a newcomer joins a session through one QR handshake with a
participant, by the in-page scanner or the phone's camera app, with a role
swap when the link does not open, guided without sight.

| Test                                                                                                                                                                                                                 | Level         | Rows                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ---------------------------------------------------------------------------- |
| `session-creation.feature`, `@SC-03`                                                                                                                                                                                 | E2E           | SC-03                                                                        |
| `tests/integration/session-creation.test.ts`, SC-03                                                                                                                                                                  | Integration   | SC-03                                                                        |
| `display-names.feature`, `@SC-04` and `@SC-05`                                                                                                                                                                       | E2E           | SC-04, SC-05                                                                 |
| `packages/core/src/domain/display-names.test.ts`, each default number is unique, I-10                                                                                                                                | Unit          | SC-05                                                                        |
| `joining.feature`, `@SC-06`, `@SC-07`, `@SC-10`, `@SC-11`                                                                                                                                                            | E2E           | SC-06, SC-07, SC-10, SC-11, DR-01                                            |
| `tests/integration/joining.test.ts`, SC-07                                                                                                                                                                           | Integration   | SC-07                                                                        |
| `packages/core/src/session/qr-handshake.test.ts`, the offer after the camera starts, `LINK_OPEN_TIMEOUT`, the role swap, no scan time limit, the answer kept beside the offer to swap roles when no check reaches it | Unit          | SC-06, SC-10, SC-11, DR-01, DR-04                                            |
| `languages.feature`, `@SC-34`                                                                                                                                                                                        | E2E           | SC-34, K9                                                                    |
| `accessibility.feature`, `@SC-36`                                                                                                                                                                                    | E2E           | SC-36, R-18 (automated part)                                                 |
| `packages/core/src/session/scan-guidance.test.ts`, DR-05                                                                                                                                                             | Unit          | SC-36, DR-05                                                                 |
| `apps/shell/src/adapters/camera-scanner.test.ts`, recorded frames: a sharp code read, a blurred code located, no code                                                                                                | Adapter       | SC-36, DR-05, DR-12, ADR-0014                                                |
| `packages/core/src/testing/contracts/camera.contract.ts`, against the FakeCamera and the CameraScanner                                                                                                               | Unit, adapter | Strategy: contract suites                                                    |
| `packages/ui-kit/src/qr-code.test.tsx`, a drawn offer decodes with zxing-wasm                                                                                                                                        | Adapter       | ADR-0015                                                                     |
| `packages/core/src/session/wake-lock.test.ts`, DR-06, the screen kept on beside the offer to swap roles                                                                                                              | Unit          | DR-04, DR-06                                                                 |
| `apps/shell/src/adapters/screen-wake-lock.test.ts`, `page-visibility.test.ts`, `sound-and-vibration.test.ts`, each over its browser API                                                                              | Adapter       | Strategy: adapter tests                                                      |
| `packages/core/src/testing/contracts/clock.contract.ts`, against the FakeClock and the SystemClock                                                                                                                   | Unit, adapter | Strategy: contract suites                                                    |
| `apps/shell/src/adapters/system-clock.test.ts`, a timeout that fires early waits for the time left                                                                                                                   | Adapter       | Strategy: contract suites                                                    |
| `packages/core/src/testing/fake-network.test.ts`, links held in their checks, a device cut off                                                                                                                       | Unit          | Strategy: contract suites                                                    |
| `packages/core/src/testing/contracts/transport.contract.ts`, against the FakeTransport and the WebRtcTransport (DR-04: reports no checks on the answerer before the offerer accepts its answer)                      | Unit, adapter | DR-04, SC-10, Strategy: contract suites                                      |
| `packages/core/src/protocol/codec.test.ts`, validation, limits, identifiers                                                                                                                                          | Unit          | Protocol: Transport and encoding, Protocol: Constants, DR-16 (encoding part) |
| `tests/e2e/shipped/k2-own-origin.spec.ts`, while the camera scans a recorded video of a code: every `RTCPeerConnection`, at least one, has no ICE server                                                             | E2E, shipped  | K2 (ICE servers), D-14, ADR-0014                                             |
| `packages/core/src/session/qr-handshake.test.ts`, both readers of SC-07, the default name, the app's start, the scan guidance on the screens                                                                         | Unit          | SC-03, SC-05, SC-07, SC-36, DR-05                                            |
| `packages/core/src/session/mesh-runner.test.ts`, a message that fails validation dropped and counted                                                                                                                 | Unit          | Protocol: Transport and encoding                                             |
| `packages/core/src/protocol/connection-data.test.ts`, the connection data and its prefix fit one QR code, IPv6 candidates dropped first                                                                              | Unit          | DR-08 and ADR-0016 (a part; the rows wait for M-14)                          |
| `apps/shell/src/adapters/offer-link.test.ts`, an offer's URL start, the offer taken from the address once                                                                                                            | Adapter       | Strategy: adapter tests                                                      |
| `packages/ui-kit/src/progress-list.test.tsx`, `progress-bar.test.tsx`, `switch.test.tsx`, `camera-view.test.tsx`, `header-menu.test.tsx`, `status-message.test.tsx`, rendered alone                                  | Adapter       | Strategy: UI components                                                      |

**Rows marked written:** SC-03, SC-04, SC-05, SC-06, SC-07, SC-10, SC-11,
SC-34, SC-36, K2, K9, D-14, DR-01, DR-04, DR-05, DR-06, DR-12, DR-16, R-18,
ADR-0014, ADR-0015, Protocol: Transport and encoding, Protocol: Constants.
R-18 keeps its manual item, M-11.

**CI jobs added:** none. The camera video of a code is committed in
`tests/e2e/shipped/fixtures/`.

**ADR items met:** ADR-0014 (K2 while the camera scans; the adapter measures
how often a blurred code comes back located but not decoded), ADR-0015,
ADR-0012 and ADR-0013 for the new components.

**Screen elements that come with later slices:** the "Session" menu's
"Leave" (SC-29, slice 4), as slice 2 said. Until slice 5, a camera that does
not start, connection data that no QR code can carry (SC-15) and a code that
is neither an offer nor an answer end the handshake, or are ignored, without
the screens that explain them (SC-14 to SC-16); a full session (SC-12) and
incompatible versions (SC-13) come with slice 5 too. Until slice 5 also, a
link that does not open after a role swap offers to swap roles again, with
no limit, instead of `sc-15-network-failure` or, on the device showing its
answer, `sc-15-network-failure-answer-shown` (SC-15); a newcomer whose
camera reads an offer where it awaits the answer after a role swap ignores
it, instead of answering it as the participant's new start (DR-04); and the
handshake runner does not yet hear a link that failed (`linkFailed`, SC-14, SC-15): it
waits for `LINK_OPEN_TIMEOUT`.

**Choices settled:**

- WebKit's Transport contract, tried again once the QR handshake uses the
  transport: in the devcontainer, the three contract tests that need an open
  link still time out after 15 seconds (the DR-04 test passes), so the
  contract stays in Chromium only
  ([Browser adapters](README.md#browser-adapters)).
- A browser's answerer enters the ICE state "checking" as soon as it
  answers, while its answer is still on screen, so `LINK_OPEN_TIMEOUT` now
  counts from checks with the other end: the answerer reports them at the
  first check it receives (`getStats`' `requestsReceived`, or the ICE state
  "connected" where the browser counts none), the offerer once it has the
  answer (design, Transport port). Chromium shows it; whether Firefox and
  Safari count received checks is for M-01 and M-14 to see.
- The connection data and the text drawn before it fit one QR code of
  version 10 at level M (213 bytes): `encodeConnectionData` takes that
  prefix, as the design's `Codec` says, and drops candidates, IPv6 ones
  first. Slice 1 had left the prefix out until an offer URL was drawn; it
  came in when the slice's code was checked against the design.
- When the in-page scanner reads the offer, the newcomer's device goes
  straight to the display name screen, which now says "Code read." under its
  introduction, read after the h1 (mockups, SC-36). After a role swap both
  devices show "step 1 of 2", then "step 2 of 2" (mockup table).
- The end-to-end harness's devices are frames of one page, which only one of
  them can focus: each frame records the element it last focused, and the
  screen checks read it ([End-to-end harness](README.md#end-to-end-harness)). A harness
  scenario gets 60 seconds, since SC-11 crosses a dozen screens on two
  devices and took about 12 seconds alone in Firefox, more in parallel.
- On the shipped build, Chromium's fake camera plays
  `tests/e2e/shipped/fixtures/code.mjpeg`: K2 reads a real code through the
  Web Worker and the `.wasm` file served by Qrew.
- Known issue, for SC-16 in slice 5: the guidance says "Code read.", with
  its tone and vibration, for any code read, even one that the handshake
  then ignores: a code that is not an offer or an answer, or an answer read
  where an offer is awaited, such as the other device's answer still shown
  after this device swapped roles (DR-04, DR-05).
- A device showing its answer cannot tell whether the other device has read
  it: none of its checks start until then, and on a network that carries
  nothing between them (R-03) none ever do. So the answerer also counts
  `LINK_OPEN_TIMEOUT` from showing its answer: past it, with no check
  received, the answer stays on screen and the offer to swap roles appears
  beside it, its status announced without moving the focus
  (`sc-10-swap-offered-answer-shown`, keeping the `data-screen` of
  `sc-07-answer-shown`); the first check received starts the count from the
  checks instead, as above, and a check that comes later still leads to
  linking. A failure it detects on its own changes nothing (design, DR-04).
  The FakeNetwork's `cutOff` gives that network to the tests: SC-10's
  scenario uses it, SC-11's holds the link in its checks.
- If the device showing its answer swaps roles alone, while the other
  device's camera still reads that answer, the camera reads a fresh offer:
  the participant takes it as the role swap, closes its link and answers
  that offer (design, DR-04), so that a swap chosen on one device is never
  lost.
- After a role swap, the participant's answer screen, reached straight from
  the camera view, says "Code read." too (SC-36).
- The SystemClock waits again when a browser fires a timeout before
  `performance.now()` reaches its delay, which Firefox does by about a
  millisecond, one run in ten; the Clock contract stays strict, and its
  SystemClock run lets time pass by `performance.now()`.
- The camera view takes at most 40 % of the height of a window taller than
  wide, so that "Show my code again" stays in view at 360 × 640 with the
  screens' 16 px spacing, and is 4:3 otherwise (mockups, sc-07-scanning). At
  360 × 640, three French screens are taller than the window
  (`sc-06-offer-shown`, `sc-07-scanning` with its longest guidance, and
  `sc-10-swap-offered-answer-shown`): the page scrolls vertically and the code and the camera view stay whole in
  the first view (mockups, Short windows). M-11 checks it by hand; SC-10's
  end-to-end steps check that both devices' screens fit in English.
- Exceptions to the working loop in this slice, recorded at the review: the
  design, mockup and strategy corrections that the code needed (`ed4786c`,
  `1a668c1`, `320c210`, `1c68883`, `79b494f`) were committed ahead of it and
  reviewed with the slice, not one by one; `96004cb` added screens whose
  tests came in `32220d1`, and `7c10301`'s integration tests came in
  `87ab267`; the matrix rows were marked written in one commit after the
  tests (`5ef67b1`). The review's corrections are committed with their
  reports. Slices 4 and 5 commit each correction with its review report
  before the code that needs it, keep each commit's tests in it, and mark a
  row written in the commit of its last test.

**Manual items made possible:**

- From the push, on the deployed site, run after the five slices (section
  0): M-01 and M-14 (R-01, R-09, D-10, DR-04, and the fixtures of DR-08). M-14 takes each local description from the
  browser's own WebRTC tools: `chrome://webrtc-internals` on the laptop's
  Chrome, remote debugging for Chrome on Android, `about:webrtc` in Firefox,
  and Safari's Web Inspector from the borrowed Mac for the iPhone.
- On the next release candidate: M-04, M-05, M-06, M-08, M-13.

**Status:** done.

## 4. Networked session

**Goal:** three to eight participants share one app state: forwarded
handshakes, the leader's order, the rules of the app, failover and leaving.

It does not wait for M-14, which needs the maintainer and real devices: the
fixture test of DR-08 and ADR-0016, and DR-02's adapter test on the offers
that M-14 records, come after the five slices
([After the slices](#after-the-slices-recorded-descriptions)), and DR-02
stays planned until then.

| Test                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Level         | Rows                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ------------------------------------------------------------ |
| `tests/integration/joining.test.ts`, SC-08 and SC-09; DR-02: neither publishes one, the link fails, a relay carries their messages, and neither offers again                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Integration   | SC-08, SC-09, DR-02                                          |
| `packages/core/src/session/forwarded-handshake.test.ts`, how each device learns whether it publishes a local address, a newcomer joining through a participant that is not the leader, which device offers; SC-09: each end's `LINK_OPEN_TIMEOUT`, and connection data that no message can carry, ending the handshake relayed; DR-02: offers once only to a member whose forwarded handshake ended relayed, its link closed leaving the entry; DR-02: a forwarded link that opened and then closes ends its entry, and the offerer offers again while a route reaches the member                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Unit          | SC-08, SC-09, DR-02                                          |
| `packages/core/src/session/mesh-runner.test.ts`, SC-09: a message to everyone relayed to each participant with no direct link with its sender, a newcomer's `JoinRequest` not relayed, copies dropped among each sender's last 256 identifiers, its links told again when asked and when a link closes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Unit          | SC-09                                                        |
| `packages/core/src/session/mesh-runner.test.ts`, DR-07: a member away from which nothing arrives for `SILENCE_TIMEOUT` is silent only once no route reaches it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Unit          | DR-07                                                        |
| `packages/core/src/domain/forwarded-handshake.test.ts`, DR-02's choice of the offerer; SC-09: a handshake that ends relayed when its link fails                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Unit          | SC-09, DR-02                                                 |
| `packages/core/src/session/followers.test.ts`, SC-04 on every participant                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Unit          | SC-04 (written in slice 3)                                   |
| `packages/core/src/domain/session.test.ts`, `admit`: the newcomer appended under its display name, the app started at its minimum, whether it publishes a local address kept (written in slice 3, recorded now); `applyEntry` of a participant-joined entry: the member appended, the app started at its minimum                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Unit          | SC-03, SC-04 (written in slice 3), DR-02                     |
| `packages/core/src/session/session-logic.test.ts`, DR-02: no session when the creator cancels before its throwaway offer is read                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Unit          | DR-02                                                        |
| `packages/core/src/testing/contracts/transport.contract.ts`, DR-02: the throwaway offer opens no link; `packages/core/src/testing/fake-network.test.ts`, each device's `publishesRealAddress()`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Unit, adapter | DR-02, Strategy: contract suites                             |
| `tests/integration/leadership.test.ts`, leader's order step: SC-17 (3 and 8 devices); SC-17, DR-03: actions proposed in a row by a participant are all applied, in their order (Ben, a follower, and Ana, the leader); SC-18, DR-03: a participant proposes in a row an action that the app's rules refuse and another one: no participant applies the first, every participant applies the second, and the proposer's view state gains no status message for the refusal; DR-03: a pending proposal lost on a link that closes is resent by another route and applied once, a `ProposeAction` that found no route to the leader is sent once a route through a relay appears, and a resend of a refused proposal gets the same `ActionRefused`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Integration   | SC-17, SC-18, K3, DR-03                                      |
| `tests/integration/leadership.test.ts`, failover step: SC-19: the participant with the highest seniority replaces a leader who goes silent, and the others go on without any QR handshake; a participant that still hears the leader (`drop`) keeps the new leader's `EpochStarted` aside, with the entries that its sender numbers meanwhile, and follows it when its own election starts, without a merge; K4: a new leader within 10 s of the leader going silent, and not before `SILENCE_TIMEOUT` after the leader's last message; a candidate that does not start its epoch skipped after `ELECTION_WAIT`, the new leader within 10 s; a new leader whose `EntriesRequest` gets no answer within `ENTRIES_WAIT`, its source silent, goes on with its own log, numbers the next action within 10 s, and the participants still heard apply it; K4: a skipped candidate and an unanswered `EntriesRequest`: the new leader numbers within 10 s; a new leader that catches up more than 16 entries, page after page, then numbers; SC-20: messages from an older epoch are refused; DR-07: a hidden leader sends `Away`, the others replace it at once, and it follows the new leader; a hidden follower stays a participant, is not ranked, is named in the new leader's `EpochStarted` and follows it; DR-03: a follower's kept proposals, the first not numbered when the leader goes silent, resent to the new leader after `EpochStarted` in their order, each applied once, and the new leader's own kept proposals numbered once it has caught up; with four devices, an action that the old leader numbered and that reached only a third device (`drop`) is applied once, its resend reaching the new leader before it has caught up                                                                                                                                                                                                                                                      | Integration   | SC-19, SC-20, K4, DR-03, DR-07                               |
| `tests/integration/leadership.test.ts`, leaving step: SC-19: The participant with the highest seniority replaces a leader who leaves (an election at once, the leaving member neither ranked nor named in `EpochStarted`, `participant-left` as epoch 2's first entry, no QR handshake)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Integration   | SC-19                                                        |
| `leadership.feature`, `@SC-17` and `@SC-19`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | E2E           | SC-17, SC-19, K4, ADR-0010 (K4)                              |
| `tests/e2e/criteria/k3-eight-participants.spec.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | E2E           | K3                                                           |
| `packages/core/src/protocol/codec.test.ts`, failover step: `EntriesRequest` carries the new leader's last entry (`lastSequence`, `lastEntryEpoch`): the round trip "EntriesRequest" with that body; "EntriesRequest with a negative lastSequence", "EntriesRequest with no lastEntryEpoch" and "EntriesRequest with a lastSequence that is not an integer", replacing the tests of a range `from`, `to`; "refuses an EntriesRequest for more than 16 entries" goes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Unit          | Protocol: Transport and encoding, Protocol: Constants, SC-19 |
| `packages/core/src/domain/session.test.ts`, `number` and `applyEntry` keep the order, refuse an action the rules refuse, refuse an older epoch; repeats; failover step: `startEpoch` leads an epoch one higher than any it knows, tells that the leader changed, and starts a new part of the epoch history; `follow` follows the leader of a higher epoch and refuses an older epoch and its sender; `adopt` refuses a snapshot from a sender of an older epoch; `holds` a point that is its base, or one of its entries with the same number and entry epoch                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Unit          | SC-17, SC-18, SC-19, SC-20, DR-03                            |
| `packages/core/src/domain/epoch.test.ts`, SC-19: the epoch one higher, which a new leader starts; SC-20: older than an epoch of a higher number only                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Unit          | SC-19, SC-20                                                 |
| `packages/core/src/domain/log-point.test.ts`, SC-19: a longer log ends with a later entry epoch, then with a higher number (Catching up)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Unit          | SC-19                                                        |
| `packages/core/src/domain/leadership.test.ts`, SC-19, SC-21: `chooseLeader` chooses the present participant with the highest seniority, the first in the members' order                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Unit          | SC-19, SC-21 (marked written in slice 5)                     |
| `packages/core/src/testing/fake-network.test.ts`, a silenced device's messages dropped both ways, those in flight included, while its links stay open, until `restore`; `drop`: the chosen messages that one device sends another lost on their link while it stays open, until `restore`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Unit          | SC-19, SC-20                                                 |
| `packages/core/src/domain/replica.test.ts`, SC-17, DR-03: proposals under the next counter, kept in order, the next pending once the one before is numbered or refused; SC-18: the pending proposal forgotten when the leader refuses it, kept when the refusal names another counter; failover step: SC-20: a refusal from an older epoch dropped; DR-03: a snapshot (`adopt`) that shows a kept proposal numbered drops it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Unit          | SC-17, SC-18, SC-20, DR-03                                   |
| `packages/core/src/session/followers.test.ts`, SC-17, SC-18: an `Entry` or an `ActionRefused` from a member that is not the leader this device follows is dropped                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Unit          | SC-17, SC-18                                                 |
| `packages/core/src/session/leadership.test.ts`, DR-07: a member sends a `Heartbeat` every `HEARTBEAT_INTERVAL`, with the leader it follows and its last entry, and a device in no session sends none; a leader's `Away` starts an election at once, a follower's does not; a device whose page is hidden ranks nobody, follows at once a new leader's `EpochStarted` that names it, and the one it kept aside if its sender is heard, and starts its election when its page becomes visible only if its leader is still silent, away or gone, following the kept `EpochStarted` first; a member back after `Away` is ranked again; a `Heartbeat` from the leader it follows that names another leader starts its election, and it follows the kept `EpochStarted` that names it; SC-19: no election before the leader has been silent for `SILENCE_TIMEOUT`, one then; SC-19, DR-07: an election under way ends when its leader is heard again and not away (`Back`, `Heartbeat`); SC-19: a follower that does not rank first waits `ELECTION_WAIT` for the first in rank, then ranks again without it; the new leader's `EpochStarted` leaves out a skipped candidate; a kept `EpochStarted` whose sender is no longer heard is not followed: the device ranks; the kept `EpochStarted` is the one with the highest epoch, then the sender with the higher seniority; the entries that its sender numbers meanwhile are applied once the device follows it; a source answers `EntriesRequest` with the `Entries` after the new leader's last entry when its log holds that entry; a new leader sends `EntriesRequest` again when its route to the source changes, and gives up a source that does not answer within `ENTRIES_WAIT` for the next longest log acknowledged by a member still heard; gives up at once a source that no route reaches, as it chooses its source or once the route to it is gone; gives up a source whose page brings no new entry, for the next longest log acknowledged | Unit          | SC-19, DR-07                                                 |
| `leaving.feature`, `@SC-29`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | E2E           | SC-29                                                        |
| `tests/integration/leaving.test.ts`, SC-29                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Integration   | SC-29                                                        |
| `tests/e2e/rules/harness/adr-0017-language-keeps-links.spec.ts`, on the harness in Chromium (two devices linked through the fake network)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | E2E           | ADR-0017                                                     |
| `apps/shell/src/adapters/web-rtc-transport.test.ts`, `publishesRealAddress()` on hand-shaped offers: a local address, a `.local` name only, no candidate, and an ICE gathering that does not complete in time                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Adapter       | DR-02                                                        |

**Rows marked written:** SC-08, SC-09, SC-17, SC-18, SC-19, SC-20, SC-29, K3,
K4, DR-07, ADR-0017. SC-19 and K4 are marked written with the leaving step
(SC-29): SC-19's "leaves" example, which K4's end-to-end test runs, needs
SC-29's `Leave`. The leaving step writes the integration test "SC-19: The
participant with the highest seniority replaces a leader who leaves" and adds
SC-19 to `WRITTEN`, which runs `leadership.feature`'s `@SC-19` outline and
with it K4's end-to-end check. The failover step writes their other tests and
marks SC-20 and DR-07 written. DR-03 is written in slice 5, with its encoding
test.

**CI jobs added:** none.

**ADR items met:** ADR-0017 (a language change during a session keeps the
links), ADR-0012 and ADR-0013 for the new components.

**Choices settled:**

- `LinkState` between direct peers comes with SC-08: a device sends it once
  it knows the participant at the other end of a link, the QR handshake
  participant at the newcomer's `JoinRequest`, the newcomer at the first
  `LinkState` that names it on that link, and both ends of a forwarded
  handshake's link when it opens. Until SC-09, it goes only to the
  participants that the device has a link with, since no message to
  everyone is relayed yet (message protocol, `LinkState`).
- Until SC-09, a forwarded link that does not open leaves the pair without a
  link, where the protocol relays their messages (Relays). SC-09 brings the
  design's end of a forwarded handshake: the offerer counts
  `LINK_OPEN_TIMEOUT` from sending `ForwardedOffer`, the answerer from
  sending `ForwardedAnswer`; past it, or with an offer or an answer that no
  message can carry, the handshake ends relayed (`offerSent` or `linking`,
  `linkFailed`, then `relayed`). Its entry forgets its link, which the
  handshake runner then closes, so that a `linkClosed` that the transport
  may report ends nothing, and stays, so that a `LinkState` or an `Entry`
  starts no new offer to that member (DR-02); the runner tells its links
  (`tellLinks`). Any other entry ends when its link closes (`linkClosed`),
  and the offerer offers again while a route reaches the member. With
  SC-29, `reconcile` drops the entry of a participant that is no longer a
  member, closing its link and cancelling its timer if its handshake was
  under way (`class-design-session`); no test observes it, since a
  participant that leaves never comes back under its identifier. Slice 5
  brings the rest of the design's rule: a refused entry stays as a relayed
  one (SC-13); a relayed or refused entry ends when either participant
  comes back or their groups are linked again; an offer from such a member
  replaces the ended handshake, and one that crosses an offer under way is
  dropped; a returning device offers only once its merge decides; and a
  disconnected member is offered only after its `participant-rejoined`
  arrives (`class-design-mesh`, `class-design-session`,
  `class-design-session-uses`, message protocol, `ForwardedOffer`).
- Until SC-09, the QR handshake participant forwards a newcomer's
  `JoinRequest` to the leader with no `to`, and each participant on its
  route forwards it again to the leader; SC-09 sets `to` to the leader, as
  the message protocol says (`JoinRequest`).
- A follower applies the leader's entries in order and drops an entry
  already applied, one that comes after a gap, and one already applied with
  another entry epoch. Slice 5 repairs its log (message protocol,
  `ResyncRequest`, Ordering, duplicates and loss; `ActionPipeline`): the
  entries after a gap kept aside, `ResyncRequest`, and the `Entries` or
  `Snapshot` that answer it, since no test of this slice leaves a follower
  with a gap or a diverged log that only a resync repairs: the new leader's
  catch-up fills what the old leader's entries missed, and the source of a
  log that the new leader could not fetch stays silent. `EntriesRequest`
  and `Entries` serve a new leader catching up (failover step).
- The failover step (SC-19, SC-20, K4, DR-07) builds the election as the
  message protocol gives it (Epochs and leaders, Catching up;
  `LeadershipRunner`, `LeadershipHost`, `MeshRunner.isHeard` and `isAway`):
  each participant counts `SILENCE_TIMEOUT` from its own last message from the
  leader; while its leader is still heard and not away, it keeps aside the
  `EpochStarted` that names it with the highest epoch, then from the sender
  with the higher seniority, with the entries that its sender numbers
  meanwhile, and follows it when its own election starts if its sender is
  heard; an election under way ends when its leader is heard again and not
  away; the new leader names every member heard, away ones included, but not
  those skipped or leaving, and ranks no away member; a device whose page is
  hidden ranks nobody, follows at once an `EpochStarted` that names it, and
  ranks when its page becomes visible only if its leader is still silent, away
  or gone; a member away is silent only once no route reaches it; a new leader
  sends its source `EntriesRequest` with its own last entry, again when its
  route to the source changes, and gives up a source that does not answer
  within `ENTRIES_WAIT` for the next longest log acknowledged by a member
  still heard, or goes on with its own log. The leaving step routes `Leave` to
  the leadership runner: an election at once when the leader leaves, the
  leaving member neither ranked nor named. The tests that need a device to
  lose chosen messages while its links stay open use the FakeNetwork's `drop`
  (strategy, Determinism). A `Heartbeat` from the leader a participant follows
  that names another leader, in a newer epoch, starts its election, which
  follows the kept `EpochStarted` if one names it (DR-07). Slice 5 brings the
  rest: two groups meet when the leader is still heard `SILENCE_TIMEOUT` after
  a kept `EpochStarted` arrived, which no `Heartbeat` whose `leader` is its
  sender causes, whoever sends it; a source whose log does not hold the new
  leader's last entry answers with a `Snapshot`, which the new leader adopts;
  and the member whose log went further than the new leader's resyncs from a
  `Snapshot`, which tells it when its own actions were discarded (DR-03).
- A participant keeps its proposals in order and drops none: only the
  first is under way, sent to the leader or numbered at once on the leader,
  and the next is proposed once it is numbered (its counter at most the
  participant's `lastCounter`, by an entry or a snapshot) or refused (DR-03,
  message protocol, `ProposeAction`). A refused action is forgotten and the
  app is not told (SC-18); the leader keeps in memory the last counter it
  refused to each proposer and answers a resend of it with the same
  `ActionRefused`. `keep` saves the replica from this slice on; its record
  holds `nextCounter` and the kept proposals from slice 5, with SC-25,
  which first reads them back.
- The session logic passes the action pipeline an `Entry` or an
  `ActionRefused` only from the leader that the device follows. The
  design's `entry` and `refused` take the envelope's epoch, which the
  domain uses to drop older epochs (SC-20); it comes with failover, this
  slice's step of SC-19 and SC-20.
- A pending proposal is resent, with the same counter, when the route to
  the leader changes or appears: the mesh runner, which keeps the mesh,
  tells its host (`MeshHost.routeChanged(member)`) when a link of its own
  opens or closes or a `LinkState` changes the mesh, and the session logic
  passes it to `ActionPipeline.routeChanged`. This comes with the leader's
  order step (SC-17, SC-18), since `linkClosed` and the `LinkState` handling
  exist from the relays' step; the leader's repeat check makes the resend
  safe, and there is no retry timer. The failover step (SC-19, SC-20) brings
  `leaderChanged`: a follower resends its pending proposal to the new leader
  after `EpochStarted`; a new leader keeps aside the proposals and join
  requests that reach it, and its own proposals, until it has caught up,
  then handles them in arrival order, the repeat check first (DR-03,
  message protocol, Catching up); with `Replica.refused`'s older epoch and
  `record` after `adopt`.
- Criterion tests run in Playwright projects of their own,
  `criteria-chromium`, `criteria-firefox` and `criteria-webkit`, on the
  harness with phone frames: they run `tests/e2e/criteria/`, which feature
  files do not hold. K3's test has 240 s, an exception to a scenario's 60 s:
  eight devices join one by one before their actions, in real time, and
  Firefox and WebKit take the longest.
- The harness proposes and reads actions through the screen: the test app's
  view proposes an action that names its participant ("Add an action") and
  lists the applied actions with their proposers (design, Test app; SC-17,
  K3). The shipped build shows them too until the shared counter arrives
  (ADR-0029).
- ADR-0017's test, a language change that keeps the links, needs two linked
  devices, which only the harness's fake network gives: it runs on the
  harness in Chromium, from `tests/e2e/rules/harness/`, in a project of its
  own (`rules-harness-chromium`); `rules-chromium` keeps the rule tests of
  the shipped build and leaves that folder out. DR-17's test (slice 5), a
  group below the app's minimum, needs linked devices too and goes in the
  same folder.
- The creator learns whether it publishes a local address when it creates
  the session, which waits for it, and the WebRTC transport reads the
  throwaway offer once its ICE gathering completes or after 2 s, with the
  candidates gathered by then, since Chromium with no network never
  completes it (design, DR-02 and the Transport port).
- Exceptions to the working loop in this slice: the design, protocol and
  strategy changes that the code of SC-08 and DR-02 needed were found while
  coding it and written into the documents only after that code (`5a5f986`
  to `b0ffb34`), against slice 3's rule; the commit after `b0ffb34`, reviewed,
  brings them and puts the design classes, the forwarded handshake diagram,
  the message protocol, DR-02 and this plan in step with the code.

**Manual items made possible:** M-02, M-07, M-09 on the next release
candidate.

**Status:** in progress.

## 5. Error cases

**Goal:** every expected failure is explained with a next action: refusals,
handshake failures, disconnection and resumption, network splits, and their
announcements; the app is told of every participant change.

| Test                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Level        | Rows                                                 |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ---------------------------------------------------- |
| `joining.feature`, `@SC-12` and `@SC-13`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | E2E          | SC-12, SC-13, DR-09                                  |
| `tests/integration/joining.test.ts`, SC-12                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Integration  | SC-12                                                |
| `packages/core/src/domain/session.test.ts`, `admit` refuses a newcomer when the session is full; a disconnected participant still counts                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Unit         | SC-12, SC-26                                         |
| `packages/core/src/protocol/connection-data.test.ts`, `isCompatible`, `whoMustUpdate`, `encodeRefusal`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Unit         | SC-13, DR-09                                         |
| `tests/e2e/shipped/update.spec.ts`, a new version activates at the next start                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | E2E, shipped | DR-09                                                |
| `handshake-errors.feature`, `@SC-14`, `@SC-15`, `@SC-16`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | E2E          | SC-14, SC-15, SC-16                                  |
| `apps/shell/src/adapters/camera-scanner.test.ts`, camera refused or missing; in-app browsers by user agent                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Adapter      | SC-14, SC-16, DR-11, R-07 (automated part)           |
| `disconnection.feature`, `@SC-22` to `@SC-26`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | E2E          | SC-22, SC-23, SC-24, SC-25, SC-26, K5, ADR-0010 (K5) |
| `tests/integration/disconnection.test.ts`, SC-22, SC-24, SC-25, DR-10                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Integration  | SC-22, SC-24, SC-25, DR-10                           |
| `tests/integration/disconnection.test.ts`, SC-24: after the comeback the returner has a link with every other member, a pair whose forwarded handshake ended relayed before included                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Integration  | SC-24                                                |
| `tests/integration/disconnection.test.ts`, SC-25: the messages a participant sends after its page reload reach the others, whether it had sent at most 256 or more before (the FakeClock moved past 256 `HEARTBEAT_INTERVAL` for the second case, which passes today: its `JoinRequest`, an action, and nobody marks it disconnected)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Integration  | SC-25                                                |
| `packages/core/src/protocol/replica-encoding.test.ts`, DR-03: the record keeps `nextCounter` and the kept proposals in order                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Unit         | DR-03                                                |
| `packages/core/src/session/resync.test.ts`, SC-22: a follower that misses entries keeps the later ones aside and sends `ResyncRequest`, one at a time: again after `Entries` that leave it behind or, with no answer, on the next leader's `Heartbeat` that still shows the gap; the leader answers with `Entries`, the next page, when its log holds the follower's last entry, and the follower applies them, then the entries kept aside; SC-22: `Entries` that leave the follower behind lead to another `ResyncRequest`, until the gap is filled; a leader's `Heartbeat` beyond the follower's last entry sends `ResyncRequest`; DR-03: an entry already applied with another entry epoch, or a leader's `Heartbeat` whose last entry the follower holds with another entry epoch, sends `ResyncRequest`, which the leader answers with a `Snapshot`; the follower adopts it, dropping the kept proposals that it shows numbered, then applies the entries kept aside that follow it; DR-03: a leader's `Heartbeat` whose last entry comes before the follower's own sends `ResyncRequest`, and the leader's `Snapshot` cuts the follower's log back; SC-28, DR-03: a `Snapshot` that replaces entries holding an action of the follower's own tells it that its actions were discarded, and one that replaces none does not | Unit         | SC-22, SC-28, DR-03                                  |
| `tests/integration/leadership.test.ts`, DR-03: after a failover whose new leader got no answer to its `EntriesRequest`, the source of the longer log, heard again, resyncs from the leader's `Snapshot` once the leader numbers its next action: its own action in the entries replaced shows `actionsDiscarded`, its kept proposals that the `Snapshot` shows numbered are dropped, and the next one is numbered once                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Integration  | DR-03                                                |
| `packages/core/src/session/leadership.test.ts`, DR-03: a source whose log does not hold the new leader's last entry answers its `EntriesRequest` with a `Snapshot`, which the new leader adopts, its kept proposals following the snapshot; SC-28: it tells the new leader that its actions were discarded when the entries it replaces hold one of them                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Unit         | SC-28, DR-03                                         |
| `packages/core/src/session/forwarded-handshake.test.ts`, SC-13: a forwarded handshake that a member refuses keeps its entry, and neither offers again until a return or a merge; DR-02: an offer from a member whose forwarded handshake ended relayed or refused replaces that handshake; SC-24: offers to a returning member only once its participant-rejoined entry arrives; DR-02: a `Snapshot` that answers a `ResyncRequest` leaves a relayed or refused handshake as it is                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Unit         | SC-13, SC-24, DR-02                                  |
| `tests/integration/leadership.test.ts`, SC-21                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Integration  | SC-21                                                |
| `packages/core/src/domain/leadership.test.ts`, `chooseLeader` after a reconnection: the member that comes back is last in the members' order (the members'-order test was written in slice 4); a leader per group                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Unit         | SC-21, SC-27                                         |
| `tests/integration/network-split.test.ts`, SC-27, SC-28, DR-15, DR-17; SC-28: a pair whose forwarded handshake ended relayed before the split links once the groups are linked again; SC-28: a participant that still hears its leader `SILENCE_TIMEOUT` after an `EpochStarted` that names it, kept aside, starts the merge of the two groups (`drop`), and before then, with four devices, no `Heartbeat` whose `leader` is that `EpochStarted`'s sender does, neither its own nor those of Dan, who already follows it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Integration  | SC-27, SC-28, DR-15, DR-17                           |
| `packages/core/src/domain/session.test.ts`, `isPaused`: false before the app starts; true once a participant disconnects or leaves below the minimum                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Unit         | DR-17 (unit part)                                    |
| `network-split.feature`, `@SC-28`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | E2E          | SC-28, DR-15                                         |
| `packages/core/src/domain/branches.test.ts`, one test per tie-break of D-15                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Unit         | SC-28, DR-15                                         |
| `packages/core/src/domain/replica.test.ts`, SC-28: a merge that discards this device's actions drops every kept proposal and gives `actionsDiscarded`, also when only proposals are kept; SC-22, DR-03: `adoptAfterResync` gives `actionsDiscarded` only when the log holds an action of this device's own after the fork point, and keeps the proposals as `record` does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Unit         | SC-22, SC-28, DR-03                                  |
| `tests/e2e/rules/harness/dr-17-paused-group.spec.ts`, a group below the minimum shows `sc-02-waiting`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | E2E          | DR-17                                                |
| `tests/integration/app-contract.test.ts`, SC-35                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Integration  | SC-35                                                |
| `packages/core/src/session/app-adapter.test.ts`, with a minimal app defined in the test                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Unit         | SC-35                                                |
| `leaving.feature`, `@SC-30`, its reload step failing first while leaving keeps the session in the record                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | E2E          | SC-30                                                |
| `accessibility.feature`, `@SC-37`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | E2E          | SC-37, I-14                                          |

SC-30 comes here rather than with leaving in slice 4: its step "reloading
Ana's page does not resume the session" can fail only once SC-25 resumes a
saved session. SC-35 comes here because its example "Ben is disconnected"
needs SC-22.

**Rows marked written:** SC-12 to SC-16, SC-21 to SC-28, SC-30, SC-35, SC-37,
K5, K10, DR-03, DR-09, DR-10, DR-11, DR-15, DR-17, R-07, ADR-0010, ADR-0012,
ADR-0027, ADR-0028, I-14. K10, ADR-0012, ADR-0027, ADR-0028 and I-14 are
written once every end-to-end scenario runs and every mockup state is reached,
which this slice completes. R-07 keeps its manual item, M-10.

**CI jobs added:** none.

**ADR items met:** ADR-0010 (K4 and K5 end to end with a fake transport),
ADR-0012 and ADR-0013 for the new components, ADR-0027 (each end-to-end row
has a generated test), ADR-0028 (every state).

**Choices settled, and where each is recorded:**

- The message identifier after a page reload, before SC-25's code: recorded
  in the message protocol (Identifiers and values, Envelope) through
  `architecture-and-adr`. Receivers keep, per sender, the last 256
  identifiers they accepted, and each new one pushes out the oldest. So a
  sender that had sent at most 256 messages before its reload (roughly a
  session's first four minutes) has its first ones after it dropped as
  copies, as many as it sent before: its `JoinRequest`, resent ones
  included, and its heartbeats, so that the others also mark it
  disconnected again. A sender that had sent more loses none. The options
  stay open, for example a saved counter, receivers that forget a returning
  sender's identifiers, or a random start. SC-25's test of
  `disconnection.test.ts` checks both cases: the first fails until the rule
  is chosen; the second passes today and keeps that rule from breaking long
  sessions.
- A reloaded participant's kept proposals, before SC-25's code: they are
  saved in its record from this slice, but it comes back through the merge
  (`joinRequest`, then `Snapshot` and `adoptAfterMerge`), which discards
  them and shows SC-28's "actions discarded" after a plain reload. To settle
  through `architecture-and-adr` before SC-25's code: resend them to the
  leader after the return, or drop them without that message.
- The end of a relayed or refused forwarded handshake at a return or a
  merge, already recorded in the design (`class-design-session`,
  `Forwarded`) and the message protocol (`ForwardedOffer`, and step 6 of
  Linking groups again) through `class-diagrams` and
  `architecture-and-adr`: this slice builds what slice 4 leaves out (a
  `participant-rejoined` entry for that member ends it, the device's own
  `Welcome`, or its own `Snapshot` after a merge, not one that answers a
  `ResyncRequest`, ends them all; an offer from that member replaces it; a
  returning device offers only once its merge decides; a refused entry
  stays as a relayed one, SC-13; a disconnected member is offered only
  after its `participant-rejoined` arrives). The unit tests of
  `forwarded-handshake.test.ts` (SC-13: a refused handshake keeps its
  entry; DR-02: an offer from such a member replaces the ended handshake;
  SC-24: a returning member offered only after its `participant-rejoined`),
  SC-24's test of `disconnection.test.ts` and SC-28's of
  `network-split.test.ts` check it.
- A follower's log repaired from its leader's, and two groups that meet when
  the leader is still heard `SILENCE_TIMEOUT` after a kept `EpochStarted`,
  already recorded in the message protocol (`Heartbeat`, `ResyncRequest`,
  `Entries`, `Snapshot`, Epochs and leaders, Catching up, Ordering, duplicates
  and loss) and the design (`ActionPipeline`, `LeadershipRunner`) through
  `architecture-and-adr` and `class-diagrams`: this slice builds what slice 4
  leaves out. The entries after a gap are kept aside; `ResyncRequest` goes,
  one at a time, on a gap, on an entry already applied with another entry
  epoch, or on a leader's `Heartbeat` that shows either or whose last entry
  comes before the participant's own; the leader answers with `Entries` when
  its log holds the participant's last entry, otherwise with a `Snapshot`,
  which reaches the member whose log went further than a new leader's that
  could not fetch it; a source answers a new leader's `EntriesRequest` the
  same way; a `Snapshot` that replaces entries holding an action of the
  participant's own tells it that its actions were discarded, and its kept
  proposals follow the snapshot (DR-03); two groups meet when the leader is
  still heard `SILENCE_TIMEOUT` after a kept `EpochStarted` arrived, and no
  `Heartbeat` whose `leader` is its sender makes them meet, whoever sends it.
  The unit tests of `resync.test.ts`, `session/leadership.test.ts` and
  `replica.test.ts`, DR-03's resync test of `leadership.test.ts` and SC-28's
  test of `network-split.test.ts` check it.
- Two cases of a partial loss of links, before SC-27's code (network
  split), to settle through `architecture-and-adr` in the message protocol:
  a direct link that stops carrying messages without closing is not
  bypassed, since a relay passes a message to everyone only to participants
  with no direct link with its sender, so the participant behind it hears
  nothing from that sender until the transport closes the link; and two
  leaders that start the same epoch number number entries whose entry
  epochs look alike, so that a participant moving from one to the other
  takes the other's entries for ones it already applied; and an
  `EpochStarted` of the same epoch number that does not name the receiver,
  as from a candidate skipped at the `ELECTION_WAIT` boundary, which Two
  groups meet takes for two groups meeting, while Following a new epoch has
  the other leader follow the one with the higher seniority. Options, for
  example: the mesh runner closes a link to a member that is not away from
  which nothing arrives for `SILENCE_TIMEOUT`; an entry epoch that names
  its leader. SC-28's test of `network-split.test.ts` checks the outcome.
- When "Code read." is kept for codes that are an offer or an answer
  (SC-16, slice 3's known issue), the K2 test of
  `tests/e2e/shipped/k2-own-origin.spec.ts`, which waits for "Code read."
  from a filmed code that is neither, changes with it, and so may
  `tests/e2e/shipped/fixtures/code.mjpeg`.

Design and protocol records go through `architecture-and-adr` and
`class-diagrams`, strategy records through `test-strategy`.

**Manual items made possible:** the whole protocol, M-01 to M-14, on the first
release candidate. M-03 runs there, both halves (failover, then the device
that comes back), with R-05 and R-06; if the timing values must change, the
message protocol changes first through `architecture-and-adr`, then the code,
before the release.

**Status:** planned.

## After the slices: recorded descriptions

**Goal:** the connection data codec is tested on the descriptions that M-14
records on real devices. One commit, after the first release candidate's
manual run, adds M-14's fixtures in `packages/core/src/protocol/fixtures/`
and their test, reviewed and frozen as a slice is.

| Test                                                                                                                                        | Level   | Rows                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ------- | --------------------------------------- |
| `packages/core/src/protocol/connection-data.test.ts`, every fixture recorded by M-14 encodes and decodes field by field, version 10 at most | Unit    | DR-08, ADR-0016 (recorded descriptions) |
| `apps/shell/src/adapters/web-rtc-transport.test.ts`, `publishesRealAddress()` on the offers that M-14 records                               | Adapter | DR-02                                   |

**Rows marked written:** ADR-0016 in the fixture commit; DR-02 in the fixture
commit, once M-14's offers are read; DR-08 once M-14 has
recorded Safari's descriptions and Firefox descriptions with candidates.
Until then the test runs on the descriptions recorded, and DR-08 stays open,
as the matrix says.

**ADR items met:** ADR-0016 (recorded descriptions).

**Status:** planned.

## Mockup states by slice

Each state gets its axe-core check, and its row in the matrix is marked
written, in the slice that first reaches it end to end.

| Slice             | Mockup states                                                                                                                                                                                                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Walking skeleton  | `sc-32-home`, `sc-04-display-name` (through SC-01, I-03), `sc-17-session-running`, `sc-17-session-running-desktop`                                                                                                                                                                          |
| Local session     | `sc-02-waiting`                                                                                                                                                                                                                                                                             |
| QR connection     | `sc-06-camera-starting`, `sc-06-offer-shown`, `sc-06-offer-shown-desktop`, `sc-07-scanning`, `sc-07-scanning-desktop`, `sc-07-answer-shown`, `sc-07-linking`, `sc-10-swap-offered-newcomer`, `sc-10-swap-offered-participant`, `sc-10-swap-offered-answer-shown`, `sc-11-fresh-offer-shown` |
| Networked session | none new                                                                                                                                                                                                                                                                                    |
| Error cases       | `sc-12-refused-newcomer`, `sc-13-versions-participant`, `sc-14-handshake-failure`, `sc-15-network-failure`, `sc-15-network-failure-answer-shown`, `sc-23-disconnected`, `sc-28-actions-discarded`                                                                                           |

## Rows and ADR items checked elsewhere or by hand only

No slice marks these written.

| Row or ADR item                                      | Checked by                                                           |
| ---------------------------------------------------- | -------------------------------------------------------------------- |
| K1                                                   | Manual, M-01                                                         |
| K7                                                   | Review of the second tiny app's pull request                         |
| K8                                                   | The tic-tac-toe app's strategy                                       |
| D-10                                                 | Manual, M-14 and M-01, after the five slices                         |
| ADR-0002 to ADR-0007, ADR-0009                       | Already written: CI checks them today                                |
| ADR-0004's Biome option (not a matrix row)           | Moot: Oxlint was chosen (ADR-0023)                                   |
| ADR-0012's MCP server (not a matrix row)             | Installed at the start of Step 6, in the maintainer's local settings |
| R-01, R-02, R-03, R-05, R-06, R-09, R-13, R-15, R-17 | Manual, as the matrix's risks table says                             |
