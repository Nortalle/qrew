# Testing — platform

Step 5: how every scenario, success criterion, design rule, decision and risk
of the platform is checked, at which level, with which tools, and where the
tests live. The [traceability matrix](traceability.md) lists each of them with
its tests; the manual runs record their results in
[manual-results.md](manual-results.md).

Sources: the [scenarios](../../../features/platform/README.md) and the
[requirements](../01-requirements/README.md), the
[framing](../00-framing/README.md) (success criteria, constraints) and its
[risks](../00-framing/risks.md), the [design](../04-design/README.md)
(components, ports, fakes, design rules) and the
[message protocol](../04-design/message-protocol.md), the
[mockups](../03-mockups/README.md), and the Confirmation sections of the
[ADRs](../../decisions/README.md).

## Levels

From the fastest to the slowest. A CI run happens on every push to `main` and
every pull request (ADR-0005). The time budgets are targets for the whole
level in CI; Step 6 revises them once tests exist.

| Level               | What it tests                                                                                                                                                                                                                                                                                                                                                                                                                                        | Runs against                                                                                                                                                                                                                                                                                                                             | Tools                                                                                                                           | Doubles                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Files                                                                                                                                                                                                                 | When                                                  | CI budget                                                                                                                                                       |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Static and build    | Types, lint rules (text written outside the catalogs included, K9), the dependency direction, formatting, diagrams, the message catalogs (a missing French string fails, K9), the offline cache's precache manifest (a file of `dist/` left out fails), the matrix against the tests.                                                                                                                                                                | The source, and the built `dist/` for the manifest.                                                                                                                                                                                                                                                                                      | `tsc` (ADR-0022), Oxlint (ADR-0023), dependency-cruiser (ADR-0024), Prettier (ADR-0004), the diagram check (ADR-0007), scripts. | None.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Configuration files at the root; `scripts/check-catalogs.mjs`, `scripts/check-precache.mjs`, `scripts/check-dependency-rules.mjs`, `scripts/check-traceability.mjs`.                                                  | Each CI run.                                          | 2 min                                                                                                                                                           |
| Unit                | The domain, the protocol and app logic as pure functions; the session logic of the device under test through its ports, the devices it talks to played on the same FakeNetwork, with a minimal app defined in the test; Localization's choice of language.                                                                                                                                                                                           | Node, no browser, no real time.                                                                                                                                                                                                                                                                                                          | Vitest (ADR-0025).                                                                                                              | The fakes of `packages/core/src/testing`: FakeNetwork and its FakeTransports, FakeCamera, MemoryStorage, FakeWakeLock, FakeVisibility, FakeFeedback, FakeClock, SeededRandom; and the session logic's test toolkit that builds on them in the same folder: devices running the session logic on the fakes (`test-device.ts`), queries of what a device shows and holds (`session-queries.ts`), crafted envelopes (`envelopes.ts`), and the scenarios that several tests share (`scenarios.ts`). Under `packages/`, a minimal app defined in the test; in `tests/unit/`, the test app. | Next to the module, `<module>.test.ts`; `tests/unit/` for tests that span packages.                                                                                                                                   | Each CI run.                                          | 30 s                                                                                                                                                            |
| Adapter             | Each browser adapter against the real browser API, with the recorded inputs the ADRs name; the contract suites shared by an adapter and its fake; the UI kit's components rendered alone; Localization's React Aria locale (DR-14) and an app's view in the shell's language (SC-33).                                                                                                                                                                | Chromium, Firefox and WebKit, except where the [browser adapters](#browser-adapters) section says otherwise.                                                                                                                                                                                                                             | Vitest browser mode with its Playwright provider (ADRs 0025, 0026).                                                             | Recorded connection data descriptions (ADR-0016); recorded camera frames played by an init script in place of `getUserMedia` (ADR-0014).                                                                                                                                                                                                                                                                                                                                                                                                                                              | `apps/shell/src/adapters/<adapter>.test.ts`; contract suites in `packages/core/src/testing/contracts/`; `packages/ui-kit/src/<component>.test.tsx`; Localization's test, `apps/shell/src/i18n/localization.test.tsx`. | Each CI run.                                          | 2 min                                                                                                                                                           |
| Integration         | Two to nine devices' session logic in one process, from the Session API down: joining, ordering, failover, disconnection, network split, leaving, app events.                                                                                                                                                                                                                                                                                        | Node.                                                                                                                                                                                                                                                                                                                                    | Vitest.                                                                                                                         | One FakeNetwork that owns the devices' FakeTransports, one FakeClock, SeededRandom, MemoryStorage and FakeCamera per device, the test app; the session logic's test toolkit of `packages/core/src/testing`, whose devices `tests/integration/devices.ts` gives the test app.                                                                                                                                                                                                                                                                                                          | `tests/integration/<area>.test.ts`.                                                                                                                                                                                   | Each CI run.                                          | 1 min 15 s, of which the seeded convergence run (L8) takes 45 s                                                                                                 |
| End-to-end, harness | The scenarios through the real screens, session logic, domain and protocol, on two to nine devices in one page, with the accessibility checks.                                                                                                                                                                                                                                                                                                       | The end-to-end harness (below), built with Vite, in Chromium, Firefox and WebKit.                                                                                                                                                                                                                                                        | Playwright (ADR-0026), playwright-bdd (ADR-0027), axe-core through @axe-core/playwright (ADR-0028).                             | The harness's test composition root wires every port to its fake, and its app registry sets the test app's limits and refusals for each scenario: the build differs from the shipped one in these two parts only.                                                                                                                                                                                                                                                                                                                                                                     | Features in `features/platform/`; steps in `tests/e2e/steps/`; the harness in `tests/e2e/harness/`; criterion tests in `tests/e2e/criteria/`, rule tests that need linked devices in `tests/e2e/rules/harness/`.      | Each CI run.                                          | 8 min in CI for each engine's End-to-end job: its `playwright test` step, with 2 workers, Playwright's default on `ubuntu-24.04`, set in `playwright.config.ts` |
| End-to-end, shipped | What only the shipped build shows: the requests of a session and its ICE configuration (K2), the offline cache (K6, ADR-0019), a new version waiting for the next start (DR-09), a saved session resumed after a reload through IndexedDB and the shell's registry (K5, DR-10, SC-30), a real WebRTC link between two browser contexts from rebuilt connection data (ADR-0016), a code read by the camera, the deployed site served over HTTPS (C4). | The shipped build, served locally by `vite preview`, the real link's test page, and the deployed site for K2 and C4 (ADR-0020); Chromium only: the only engine where Playwright records service-worker requests (K2, ADR-0019), and the only one where the real link opens on the test machines ([browser adapters](#browser-adapters)). | Playwright, axe-core.                                                                                                           | No port is replaced. The real link runs on a test page with a Vite build of its own (root `tests/e2e/shipped/`, output outside `dist/`), from the shell's WebRTC transport and the connection data codec, served for the test only: `dist/`, its precache manifest and the deployment never contain it. Chromium's fake camera plays a recorded video of a code (`--use-file-for-fake-video-capture`, a Y4M or MJPEG file); an init script records each `RTCPeerConnection` configuration.                                                                                            | `tests/e2e/shipped/`; the camera video in `tests/e2e/shipped/fixtures/`; the rule tests of the shipped screens in `tests/e2e/rules/`.                                                                                 | Each CI run; after each deployment, K2 again, and C4. | 2 min                                                                                                                                                           |
| Manual              | What only real devices, cameras, networks and assistive technologies show.                                                                                                                                                                                                                                                                                                                                                                           | Real phones and computers, on a home Wi-Fi network and the networks the protocol names.                                                                                                                                                                                                                                                  | The [manual protocol](#manual-protocol).                                                                                        | None.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Results in [manual-results.md](manual-results.md).                                                                                                                                                                    | Before each release; when a risk asks.                | —                                                                                                                                                               |

### Where each component is tested

| Component                   | Levels                                                                                                                                                                                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Domain, Protocol            | Unit (every branch); integration and end-to-end through the session logic.                                                                                                                                                                             |
| Session logic               | Unit (one device, fakes), integration (several devices), end-to-end harness.                                                                                                                                                                           |
| Ports                       | Contract suites for Transport, Camera, Storage and Clock, run against each fake (unit) and each browser adapter (adapter).                                                                                                                             |
| Test fakes                  | The contract suites: a fake that a level relies on behaves as its adapter does.                                                                                                                                                                        |
| App contract                | Through the test app (unit, integration) and the harness; the second tiny app proves it (K7).                                                                                                                                                          |
| UI components               | Adapter level, rendered alone (roles, names, keyboard; the QR code, ADR-0015); end-to-end harness, in the scenarios with axe-core.                                                                                                                     |
| Screens                     | End-to-end harness, in the scenarios with axe-core.                                                                                                                                                                                                    |
| Localization                | Unit (language choice, I-04); adapter (React Aria's locale, DR-14; an app's view in the shell's language, SC-33); static (catalogs, K9; React Aria's strings for English and French only, DR-14); end-to-end (SC-32 to SC-34, the ADR-0017 rule test). |
| App registry                | End-to-end, shipped build (the registered apps load); K7 review. Until the shared counter arrives, the shell's registry holds the test app (ADR-0029). The harness has its own registry with the test app.                                             |
| Browser adapters            | Adapter level; end-to-end, shipped build.                                                                                                                                                                                                              |
| Offline cache               | Static (precache manifest); end-to-end, shipped build (offline reload, update at the next start); manual (K6).                                                                                                                                         |
| Composition root            | End-to-end, shipped build: with the registry, it is what the harness replaces.                                                                                                                                                                         |
| Test app                    | Unit (its rules); integration and end-to-end, as the app of every scenario; shipped build, as an app of the shell's registry until the shared counter arrives (ADR-0029).                                                                              |
| Tic-tac-toe, Shared counter | In each app's own strategy (`docs/apps/<app>/05-testing/`).                                                                                                                                                                                            |

Only four ports get a contract suite: Transport, Camera, Storage and Clock,
whose fakes stand in for behaviour that the tests rely on (links and their
events, frames and failures, saved records, timers). The fakes of the wake
lock, the visibility, the feedback and the random source only record calls or
return what a test sets; their adapter tests check the browser API directly.

The test app is an app behind the app contract, in `apps/test-app`
(ADR-0029): a minimum and a maximum number of participants and the actions it
refuses, given when it is created; actions that append to a list; a rule that
refuses the given actions (SC-18); and a record of the participant events it
is told (SC-35). Its logic imports the app contract's logic part only, its
view the view part (DR-13). The integration tests and the harness create it
with the limits and refusals that each test sets; the shell's registry holds
it, with 1 to 8 participants and no refused action, until the shared counter
arrives, so that the shipped build can create a session for up to eight
participants. The shipped-build tests create their session with the first
registered app that accepts their participants, not with the test app by
name. No file under `packages/` imports it, tests included: a unit test of
the session logic that needs an app defines a minimal one in the test.

### Browser adapters

ADR-0026 leaves these choices to the strategy:

- **Camera.** The camera scanner adapter is tested in the three engines
  through an init script that replaces `getUserMedia` with a canvas stream
  playing the recorded frames (a sharp code, a blurred code, no code), or
  rejects with `NotAllowedError` or `NotFoundError` for the failures. In-app
  browsers (DR-11) are set through the context's user agent. The real
  `getUserMedia` path runs only in Chromium, in the shipped build, with
  Chromium's fake camera.
- **Transport.** The Transport contract runs against the WebRTC transport in
  Chromium only; the transport's own adapter test (no ICE server, D-14) runs
  in the three engines. The walking skeleton also opens the real link of
  ADR-0016 between two browser contexts, on the test page
  `tests/e2e/shipped/real-link.html`: each context builds its side of a link,
  and the test carries the encoded connection data between them as plain
  text. It runs in Chromium only (project `real-link-chromium`). The walking
  skeleton found, in the devcontainer and on the laptop's own network
  (Playwright 1.66.1), then once on GitHub's `ubuntu-24.04` runner, where a
  temporary commit ran the Transport contract and the real link in the three
  engines (CI run 50680316065, 2026-12-20):
  - Chromium publishes `.local` names, and two contexts of one Chromium
    resolve each other's on every machine: the link opens with `.local`
    candidates on both sides, recorded in the test's attachment. No switch is
    needed.
  - Firefox gathers no ICE candidate on the container's network or on the
    runner, whatever its ICE preferences (local addresses shown, loopback, one
    interface): its offers carry no candidate, so no link can open. On the
    laptop's own network it gathered candidates in one run, and none in the
    runs after.
  - WebKit on Linux gathers `.local` names. Between two contexts, nothing
    resolves them on any machine: the connection never leaves the `new`
    state. Within one page, the Transport contract's two ends link on the
    runner, but not in the devcontainer.

  An engine joins the WebRTC checks in CI once it links both on the runner
  and in the devcontainer, so that a failure in CI can be reproduced
  locally. WebKit's Transport contract, tried again in the QR connection
  slice, still times out on its three link tests in the devcontainer, so it
  stays Chromium only. So a WebRTC link in Firefox and WebKit is checked by hand, on real
  devices (M-12, M-14), and the Firefox descriptions recorded in Playwright
  carry no candidate: the codec's round trip on a Firefox description with
  candidates comes from a hand-shaped description until M-14 records real
  ones.

- **Storage.** The Storage contract runs against IndexedDbStorage in the
  three engines, each test on a database of its own. Headless Firefox would
  wait for a person to allow persistent storage, which stops the contract's
  persistence test: the Firefox instance in `vitest.config.ts` sets the
  testing preferences
  `dom.storageManager.prompt.testing` and
  `dom.storageManager.prompt.testing.allow`. Real Firefox asks the person
  when a session starts (DR-10); M-12 meets that prompt when it creates a
  session in Firefox.
- **Installation.** The End-to-end jobs run in Playwright's official image
  at the version of the lockfile (`mcr.microsoft.com/playwright:v<version>-noble`),
  which holds the three engines and their system libraries, so they install
  nothing. The other CI jobs that need browsers install them with
  `npx playwright install --with-deps`, at the same version; the
  devcontainer installs them when it is created. The image stays as it is, so
  the Diagrams job does not download them.
- **Gaps.** A refused local network permission cannot be produced on demand
  in a real browser under Playwright. The transport's mapping is tested by the
  adapter with a stubbed `navigator.permissions` (`whyNotOpen`, an ICE
  failure), and the screens end to end through the fake network
  (`localNetworkDenied`); a real browser's refusal is checked by hand only
  (M-08): R-15's row is written, and the risk itself stays open until M-08.
- Objects never cross frames or contexts: the harness and the tests exchange
  plain data only, since `instanceof` fails across JavaScript realms.

## End-to-end harness

The framing asks for "end-to-end tests with a fake transport" for K3 and K4,
and ADR-0010 for K4 and K5. The harness is how:

- One page, `tests/e2e/harness/index.html`, holds one frame per device, two to
  nine (SC-12 needs nine). A frame is 360 × 640 CSS pixels, the mockups' phone
  size, or 1280 × 800 in the Playwright project `desktop`, which runs, in
  Chromium, the scenarios that reach a desktop mockup state (SC-01, SC-06,
  SC-07, SC-17, SC-34, SC-36, SC-37).
- Each frame loads `device.html`, whose test composition root mounts the
  shell's screens with the session logic, the domain and the protocol, wires
  every port to its fake, and registers the test app in the harness's own app
  registry, with the limits and refusals that the scenario sets: a step that
  sets other limits reloads the device's frame on the home screen
  (`setApp`): it opens the frame anew at its URL, and fails within 15 s,
  naming the device, if the device does not register. The fakes come from the parent page, so all devices share one
  FakeNetwork and one FakeClock, as in an integration test.
- The parent keeps each device's MemoryStorage. Reloading a frame
  (`reload(name)`) is a real page reload of that device: the parent's
  `FakeWorld.reload` closes its links, stops its old page's timers and saves,
  and gives the new frame new fakes on the same record, with a new seed;
  `reload` resolves once the frame registers, as `setApp` does (K5, SC-25,
  SC-30).
- A device's browser language is its frame's preferred languages: an init
  script gives the frame named after the device its own `navigator.languages`
  before the frame opens (SC-32), so that devices of one page can differ
  (SC-34). A device with no such step has the context's languages,
  Playwright's default `en-US`.
- When a device shows a code, the step reads the encoded connection data from
  that device and gives them to the reading device's FakeCamera as frames: no
  code, a code in view, the code read. The camera's image path is tested at
  the adapter level (ADRs 0014 and 0015) and in the shipped build. A step can
  make a device's FakeCamera take some FakeClock time to start
  (`slowCameraStart`), so that the screen shown while the camera starts is
  seen and checked (SC-06, SC-11).
- A step can keep a device's links in their connectivity checks
  (`holdInChecks`: both ends check and the link never opens; SC-11, SC-15,
  and SC-36 to keep the linking screen), or cut the device off so that no
  check reaches it as an answerer (`cutOff`, SC-10, R-03, DR-04).
- A step can silence a device (`silence`: its links stay open, nothing
  passes; SC-19 "goes silent").
- Opening the offer URL in a device's frame stands for the phone's camera app
  (SC-07); the real camera apps are manual (R-09).
- Steps move the FakeClock explicitly ("10 seconds pass"); the screens still
  render in real time, and Playwright waits on what a device shows.
- Some Then steps name what no screen shows: the leader, the links, a
  participant's identifier. The parent page exposes to the step definitions
  only, as plain data, each device's Session API state (leader, the epoch
  it follows, participants with their identifiers, the code it shows), the FakeNetwork's open links,
  whether each FakeCamera runs, and the tones and vibrations each
  FakeFeedback gave (DR-05); those steps read them, and keep the codes they
  gave to each camera; "a new epoch" reads the epoch. Every other Then step
  reads the screen.
- A scenario has 60 seconds, in every engine: two to nine frames render in
  real time, and Firefox and WebKit take the longest. A criterion or rule
  test on the harness has 60 seconds too, unless it sets its own limit:
  K3's criterion test, eight devices joining before their actions, has 240
  seconds. A step that has N devices join, or leave and join again, adds
  15 seconds for each: "the session has {int} participants" (SC-12, 180
  seconds with eight) and "the session runs an app that accepts at most
  {int} participants" (SC-26, which ends the Background's session of three
  and starts one again).
- Time. The budget is measured in CI, not in a local run. Measured: slice
  3, 2.0 min in CI (62 tests); slice 4, 9.7 min locally with one worker. Of
  that, the harness level took 9.3 min (Chromium 2.3 min with the
  `desktop`, K3 and ADR-0017 tests, Firefox 4.1 min, WebKit 2.9 min); K3
  took 25 s in Chromium, 63 s in Firefox and 44 s in WebKit. CI time is
  read on the slice's first CI run. K3's 240 s is a time limit, about four
  times its slowest engine, not a share of the budget. When the job's CI
  time passes 8 min, or the next slice's scenarios would make it pass, the
  job is split into one CI job per engine before the budget is raised.
  Slice 5, step 5a, made that split: 17.2 min locally with one worker
  (93 tests). Each engine's job now has the 8 min budget, in parallel
  (Chromium with the `desktop`, criteria, rule, shipped and real-link
  projects; Firefox and WebKit with their harness and criteria projects);
  their CI times are read on the slice's first CI run: CI runs on `main`
  and on pull requests, not on a pushed branch. Slice 4's run on
  `main` took 5.3 min in CI for the step (83 tests, 9.7 min locally). At
  the end of slice 5, locally with one worker: Chromium 4.3 min (66 tests),
  Firefox 8.0 min (44), WebKit 4.6 min (44), 16.9 min in all; an earlier
  local run of the same suites read 23.0 min, so a local time varies by
  a third from one run to another. `@SC-26` took 46 s in Firefox, within
  its limit of 105 s. Firefox's job had no margin left in its 8 min, so it
  runs in two shards (Playwright's `--shard=1/2` and `--shard=2/2`), which
  cover every test by construction. Playwright shards by file, so they are
  unequal: 29 and 15 tests, 3.6 and 1.6 min locally with CI's two workers.
  Firefox's first shard, or WebKit's job, is split again once its CI time
  passes 6 min.
- End-to-end steps propose and read actions through the test app's view:
  its "Add an action" button proposes an action that names its participant,
  and its list shows the applied actions with their proposers (SC-17, K3).
  Proposals "at the same time" are clicks on each device's "Add an action",
  dispatched by the parent page in one task once each button is visible, so
  that no delivery of the shared clock falls between them (SC-17, SC-19,
  SC-29, K3).
- Each screen's root element names its mockup state (`data-screen`, for
  example `sc-17-session-running`). A frame changes when its `data-screen` or
  the text of its status regions changes. After each step, axe-core runs on
  each changed frame, with exactly K10's tags; the step fails on any
  violation. The same hook checks that a message appearing on the current
  screen is in a `role="status"` region and that focus does not move, and
  that on a new screen the focus is on its `h1` (I-14, the mockups' rules).
  A new screen is a new `Screen` of the design: moving into or out of
  `sc-23-disconnected` from or to the session screen's other states
  (`sc-17-session-running`, `sc-02-waiting`) changes the `data-screen` but
  not the `Screen`, so the hook checks that the focus stays where it was;
  coming back to `sc-23-disconnected` from the QR handshake screens, a merge
  abandoned, is a new screen, the focus on its `h1`. A message told again,
  a new text node with the same text, counts as a change, whichever of the
  region's text nodes it is. A frame that opens anew (a reload, or the
  test app's limits set on the home screen, `useApp`) is checked as a new
  page.
  A step whose own action moves the focus and changes the status at once
  (choosing a language) checks itself that the focus stays on the control it
  used, then runs the same checks without the focus comparison for that
  device only. Only one frame of the page holds the focus, while each real
  device has its own: in every engine, a frame that has lost the focus to
  another frame reports its body as focused. Each frame therefore records
  the element it last focused, and the checks read it for a frame that does
  not hold the focus, as long as it is still in the page.
  axe-core's "incomplete" results are attached to the Playwright report, kept
  as an artifact of the CI run.

## Placement and naming

- A unit test of one module sits next to it as `<module>.test.ts`;
  `tests/unit/` holds unit tests that span packages; integration tests sit in
  `tests/integration/`, end-to-end tests in `tests/e2e/`, whatever packages
  they use.
- playwright-bdd's step definitions sit in `tests/e2e/steps/`. Its generated
  specs go to `tests/e2e/.features-gen/`, a folder of their own, ignored by
  git (bddgen deletes every spec in it, ADR-0027).
- The end-to-end run selects scenarios by a tag expression in
  `playwright.config.ts`, built from `tests/e2e/selection.ts` (`WRITTEN`, the
  IDs whose matrix row has an end-to-end test marked written, and `DESKTOP`
  for the `desktop` project), which `scripts/check-traceability.mjs` checks
  against the matrix: the selection equals the written rows that name a
  feature file, and the desktop list is part of it. It grows with each Step 6
  slice. A criterion that scenarios check end to end (K4, K5, K9) names
  their rows rather than their feature file: the run selects scenarios by
  their tags, and a criterion has no tag of its own.
  `scripts/check-traceability.mjs` fails if a written row whose matrix cell
  names a test file has no test that cites its ID, or if a test cites an ID
  that the matrix lacks. A row checked by a CI job, a review or another row's
  test is not searched for a citing test. It also fails if a row's linked ID
  has no section, if a section has no row, or if a section names other test
  files than its row's cell, or if a test file whose titles cite an ID is
  not named in that ID's row. A title is the first argument of a call
  (`it(`, `describe(`, the second call of `it.each([...])(`, a contract
  suite's name) that starts with one or more IDs and a colon. It fails too
  if a row names a test file by a path that does not exist. The section's
  titles and notes are read by review, not by the script; a row without a
  section (some criteria, the risks) names its files only.
- A test that realizes a scenario cites its ID: the Gherkin tag (`@SC-17`) for
  an executed feature, its title `<ID>: <scenario name>` otherwise (for
  example `SC-17: Every action is applied in the leader's order`). A test of a
  criterion, a rule or an ADR starts its title the same way (`K2: ...`,
  `DR-05: ...`, `ADR-0017: ...`), followed by what the row checks, so that a
  search finds every test of a matrix row.

## Scenario levels

Each scenario's main level is the lowest that can show every outcome of its
Then steps, read this way:

- What a device shows, tells, explains, proposes or announces, the app running
  on a device, and the language shown are outcomes on screen: end-to-end.
- Links, participants, leaders, epochs, numbering, applied actions and the
  app's events are the session's state: integration. "Show the same app state"
  is checked there by comparing the app states that the Session API gives each
  device's view; an end-to-end test compares the screens too where the
  scenario's other outcomes are on screen or a criterion asks (K3).

So 27 scenarios run end to end in the harness as their main level, 9 have
integration as their main level, and SC-31 is manual. Two choices need a
reason:

- SC-07's Then steps are session state (a link, a participant), but its
  example "phone camera app" opens the offer URL, which only the shell reads:
  end-to-end.
- SC-31 is manual: it checks AS-03 and AS-06 on real devices without Internet,
  and joining needs each camera to read the other's live code, which neither
  the harness (no network to cut) nor the shipped build (a recorded camera)
  can do. The shipped build's offline test covers loading and creating a
  session (ADR-0019).

Unit tests sit under each scenario for its rules. The
[matrix](traceability.md#scenarios) lists every test of each scenario with its
level.

## Success criteria

Each criterion is checked the way the framing states; the
[matrix](traceability.md#success-criteria) gives the tests.

- **K1** Manual, timed (M-01).
- **K2** End-to-end, shipped build: a session's requests all go to Qrew's
  origin, and every `RTCPeerConnection` is created without an ICE server,
  while the camera scans (ADR-0014). It runs locally in each CI run and
  against the deployed site after each deployment (ADR-0020), in Chromium,
  the only engine where Playwright records service-worker requests.

- **K3** End-to-end with a fake transport: SC-17 with 8 participants in the
  harness; integration tests too. Manual: 4 real devices on 3 supported
  browsers (M-02).
- **K4** End-to-end with a fake transport (SC-19 in the harness, FakeClock),
  integration, and manual (M-03).
- **K5** End-to-end: SC-25 in the harness, with a real reload of the device's
  frame; and the shipped build reloaded with a session saved, its own
  composition root, IndexedDB storage and registry together
  (`tests/e2e/shipped/reload.spec.ts`).
- **K6** Manual (M-04); the shipped build's offline test covers the cache.
- **K7** Review of the second tiny app's pull request: only the app's folder
  and the app registry change.
- **K8** The tic-tac-toe app's strategy.
- **K9** Static: the catalog script, `tsc` on a missing message function
  (ADR-0017; TypeScript 7.1.2 reports TS2339: in the walking skeleton, a call
  to a message function that the catalog lacks, in `apps/shell`, made
  `npm run typecheck` fail with TS2339; repeated at each major upgrade of
  TypeScript or Paraglide), and Oxlint's `react/jsx-no-literals` rule on the shell, the UI
  kit and the apps, so that no text is written outside the catalogs;
  end-to-end: SC-32 to SC-34.
- **K10** axe-core, with the tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`
  and `wcag22aa` and no others, at every screen state a scenario reaches (at
  least one check per mockup state, [listed](traceability.md#mockup-states));
  the manual checks of K10 (M-11) before each release. M-11's reviewer reads
  the "incomplete" results attached to the release candidate's CI run and
  records each in `manual-results.md`. K10 "in each app" is in each app's
  strategy.

## Framing constraints

The framing's constraints that a test or a check can show:

- **C2** (serverless signaling, no STUN or TURN server): K2 and D-14.
- **C4** (served over HTTPS, as a camera needs a secure context): after each
  deployment, with K2, against the deployed site. The address that the
  deployment gives is `https://`, an HTTP request is redirected to it, and the
  deployed page is a secure context that offers the camera API and registers
  the offline cache. A repository setting decides it (GitHub Pages' "Enforce
  HTTPS"), so only the deployed site shows it.
- **C5** (supported browsers): the [browsers](#browsers) section and the
  manual protocol.
- **C6** (internationalized): K9.
- **C9** (accessibility first, WCAG 2.2 AA): K10, ADR-0012 and ADR-0028.

C1 (a static application), C3 (one local network), C7 (the MIT license) and
C8 (the step-by-step process) ask for no test.

## Determinism

- Unit and integration tests use no real network, camera, browser API or
  time: the FakeClock and SeededRandom, and nothing sleeps. Adapter tests
  wait in real time only where a browser API's own timing is tested: the
  system clock, whose test replaces `performance.now()` where it needs a
  timeout that fires early; the Transport contract's checks on the
  WebRtcTransport (`CHECKS_WAIT`, DR-04 and DR-02); and the throwaway
  offer's 2 s gathering limit (DR-02).
- Devices share one FakeNetwork, which delivers the messages of each link in
  order when the FakeClock moves. A test can, as the design gives the fake:
  cut a link (both ends see it close); fail a link before it opens (with a
  reason); hold a link in connectivity checks so that it never opens
  (`LINK_OPEN_TIMEOUT`; SC-10 on both devices, SC-11, DR-04, SC-36 to keep
  the linking screen; SC-09 and DR-02, SC-09's integration test holding
  Ben's links after Ben joins and before Chloe joins, so that the
  forwarded link between them stays in its checks while Chloe's QR link
  with Ana opens, and DR-02's holding Ana's links after Ben joins; DR-03's
  test of a proposal with no route, holding Ana's and Ben's links so that
  Dan's forwarded links stay in their checks; SC-15 planned); cut a device off, so that its links
  never open and no check reaches their answerer while their offerer checks
  (R-03, DR-04, SC-10); let the held or cut-off links that complete
  afterwards open (`stopHolding`); silence a device, whose messages are
  dropped both ways while its links stay open, and restore it ("goes silent"
  and "back from silence", SC-19, SC-20); drop chosen messages, by type,
  that one device sends another on their link while it stays open, until
  `restore` (`drop`); close every link of a device whose page reloads
  (SC-25, SC-30), through `FakeWorld.reload(device, seed)`, which also ends
  the old page's own views of the shared FakeClock and of the device's
  storage (its timers no longer fire, its saves stop) and gives the new page
  new fakes on the same storage, with a SeededRandom of a new seed; cut every link between two groups (SC-27, SC-28); and set
  whether each device publishes local addresses (DR-02).
- A relay passes a message to everyone only to the participants that have no
  direct link with its sender, and a message with a `to` goes along its
  route, the direct link when there is one: a message dropped on a direct
  link reaches that receiver by no other route; when a relay carries it, the
  test drops it on the relay's link to the receiver. `drop` serves the
  failover tests of slice 4 (SC-19: a follower that still hears the leader
  keeps the new leader's `EpochStarted` aside; K4: a page of entries
  unanswered, alone and with a candidate skipped, and a catch-up of more
  than 16 entries; DR-03: the old leader's entry that reaches only one
  device) and of slice 5 (SC-22: a follower's gap filled through
  `ResyncRequest`; DR-03: a resync from a `Snapshot` after a source given
  up; SC-28: two groups that meet when the leader is still heard after a
  kept `EpochStarted`; SC-27: a direct link that stops carrying messages,
  every type dropped both ways). From step 5e of slice 5, a direct link on
  which every message is dropped for `LINK_SILENCE` is quiet, and the
  relays carry its messages (message protocol, Relays): a test that needs
  messages lost for longer on a link drops chosen types, which keeps the
  heartbeats on it, or silences the device; the slice 4 tests that drop
  every type, and those that silence a device, whose links to it become
  quiet and send `LinkState`, are checked against this in that step
  ([slice plan](slices.md), 5e).
- A test can act at the moment a chosen message arrives, or record what
  arrives, by wrapping the receiving device's `SessionLogic.message`,
  without changing the message: it closes a link or silences a device
  there, as the capabilities above allow (DR-03's refused resend, K4's
  unanswered `EntriesRequest` and the leader's last message).
- End-to-end tests wait on what the page shows, never on a fixed delay; the
  harness moves time with the FakeClock.
- Flaky tests: CI retries nothing (Vitest and Playwright retries at 0). A test
  that fails and then passes with no change is fixed, or removed with an
  issue, in the slice where it shows; it is never retried silently.

## Browsers

| Supported browser (C5) | Automated                                                                                 | Manual           |
| ---------------------- | ----------------------------------------------------------------------------------------- | ---------------- |
| Chrome, desktop        | Playwright's Chromium: adapter, harness, shipped build, real link.                        | M-12, M-14       |
| Firefox, desktop       | Playwright's Firefox: adapter (no Transport contract), harness.                           | M-12, M-14       |
| Safari, desktop        | Playwright's WebKit on Linux, an approximation: adapter (no Transport contract), harness. | M-11, M-12, M-14 |
| Chrome on Android      | Chromium with phone-sized frames (harness).                                               | M-01 to M-14     |
| Safari on iOS          | WebKit with phone-sized frames (harness).                                                 | M-01 to M-14     |

Playwright cannot drive the real Safari, and `safaridriver` allows one session
at a time (ADR-0026), so real Safari and every real phone are manual.

C5 asks for the two latest major versions. The automated levels run
Playwright's own engines, one version each. M-12 runs on the latest version of
each browser, and on the previous one: on the laptop, the previous Chrome (a
Chrome for Testing build) and the previous Firefox are installed beside the
current ones; on phones, only where a device still has it (see
[disagreements](#disagreements-found)).

## Manual protocol

Run before each release on the release candidate, and when a risk asks.
Devices at hand: a laptop on Debian 13 with Chrome and Firefox, an Android
phone with Chrome, and a Fairphone 3 with Firefox for Android (outside C5, an
extra device). To borrow: an iPhone (Safari, VoiceOver, the camera app), a Mac
(Safari), and a Windows computer (Chrome, NVDA, forced colors). Each run
records in [manual-results.md](manual-results.md), in a dated section: the
devices, the operating system and browser versions, the installed app where
an item asks, each item's result and notes. An item whose device is missing is
recorded as not run, and its criterion or risk stays open.

| ID   | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Covers                                    | Pass when                                                                                                                                                                                                                                                                                                                                                       |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M-01 | A first-time user on each of two phones (the Android phone and the iPhone), home Wi-Fi, from opening Qrew to a connected session, timed; once with the in-page scanner, once with the phone's camera app (iOS, and Android with the reader noted).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | K1, SC-07, R-01, R-09                     | Under 60 s; the camera app opens the offer with its fragment in a browser.                                                                                                                                                                                                                                                                                      |
| M-02 | Four real devices on three supported browsers in one session; actions from each.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | K3, SC-17                                 | Every device shows the same app state.                                                                                                                                                                                                                                                                                                                          |
| M-03 | The leader's device goes silent (screen locked, page in the background, Wi-Fi off); background held 30 s, 2 min and 5 min on Safari on iOS and Chrome on Android; then the backgrounded device comes back to the foreground. The timing values are tuned.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | K4, SC-19, DR-07, R-05, R-06              | The others go on within 10 s with no scan; the device that comes back is still linked, or shows `sc-23-disconnected` and resumes through a reconnection, recorded per duration; the tuned values are written in the message protocol's constants.                                                                                                               |
| M-04 | After one online visit, each device in airplane mode with Wi-Fi on, on a network without Internet, in the browser and as an installed app, creates and joins a session.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | K6, SC-31, AS-03, AS-06                   | The session links in both modes.                                                                                                                                                                                                                                                                                                                                |
| M-05 | Reading each code from a screen without aiming help, per phone; the read time, from the first frame reported "in view" to "code read"; the share of camera frames reported "in view" before the code is read.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | R-02, DR-05, ADR-0014                     | Times and shares recorded; R-02 closes if every phone reads a version 10 code.                                                                                                                                                                                                                                                                                  |
| M-06 | A session over the Android phone's hotspot, with the laptop and the iPhone.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | R-03                                      | The link opens, or the failure is explained with a next action (SC-15).                                                                                                                                                                                                                                                                                         |
| M-07 | Eight real devices, each linked to all the others, for 10 minutes of actions: the six devices above and two more borrowed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | R-13                                      | No link drops and the app state stays the same; with fewer than eight devices, R-13 stays open.                                                                                                                                                                                                                                                                 |
| M-08 | A first link on the latest Chrome, desktop and Android, watching for a local network permission prompt; once allowed, once refused.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | R-15, SC-14                               | No prompt, or the prompt is explained before it appears and a refusal shows SC-14's explanation.                                                                                                                                                                                                                                                                |
| M-09 | A forwarded handshake where the participant that would offer publishes only `.local` names, with a Firefox for Android newcomer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | R-17, DR-02, SC-08                        | The device that publishes a local address offers, and the link opens.                                                                                                                                                                                                                                                                                           |
| M-10 | Qrew in an in-app browser on iOS and Android, and as the installed app.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | R-07, DR-11, SC-16                        | The in-app browser case is explained with its next action; the installed app scans.                                                                                                                                                                                                                                                                             |
| M-11 | Every scenario: keyboard only; VoiceOver on iOS Safari, TalkBack on Android Chrome, NVDA on Windows Chrome; 200% zoom; 320 CSS pixels wide; French at 360 × 640, the code and the camera view whole in the first view (mockups, Short windows); Windows forced colors with Chrome; iOS Increase Contrast and Android high contrast text; with screen reader users where possible. Real conditions reach most states. The states that real devices cannot produce on demand (SC-09, SC-13, SC-15, SC-27, SC-28, the SC-14 examples other than a refused camera, and SC-02 and SC-03 while no registered app has a minimum above 1) are reached in the harness, served on the local network and opened on each device; a state reached in neither way is recorded as not run, with the reason. A language change during a session, with a status shown (a participant joined or left): the status is rewritten in the new language and may be announced again after the language, and is heard as the same status, not a new event (mockups, Status messages); the test app's list of actions, rewritten in place, is not read again as new actions. | K10, SC-36, SC-37, I-14, R-18             | No barrier; the result names which states were checked on which device; axe-core's incomplete results reviewed.                                                                                                                                                                                                                                                 |
| M-12 | On each supported browser, latest and previous version: create, join (SC-07), propose an action (SC-17), reload (SC-25) and leave (SC-29). In Firefox, answer the persistent storage prompt once with each choice.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | C5                                        | Each step behaves as its scenario says; either answer to Firefox's prompt leaves the session running (DR-10).                                                                                                                                                                                                                                                   |
| M-13 | An offer kept on screen for 10 minutes on the laptop, then read by the Android phone.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | DR-04                                     | The link opens; if not, DR-04's limit with a way to extend it is added.                                                                                                                                                                                                                                                                                         |
| M-14 | On each supported browser and Firefox for Android, camera running: record the kind of each candidate of its offer and of its answer (local address or `.local` name), and save the offer and the answer as fixtures in `packages/core/src/protocol/fixtures/`. For each ordered pair of devices at hand (offerer, answerer): whether the link opens at the first attempt or after a role swap, and the time. With each browser as the answerer: its answer read at once, then read 20 s after it was shown (DR-04). On each browser, camera never started since the page loaded: whether its throwaway offer (`publishesRealAddress()`) holds a local address, against its offer with the camera running (DR-02, R-17).                                                                                                                                                                                                                                                                                                                                                                                                                            | D-10, R-01, DR-02, DR-04, DR-08, ADR-0016 | Kinds, outcomes and times recorded; the fixtures are committed; a browser whose throwaway offer without the camera differs from its offer with the camera running is reported against DR-02. As the answerer, each browser moves to `sc-07-linking` once its answer is read, and, read late, shows the offer to swap roles beside its answer, then still links. |

## TDD, CI and releases

The [slice plan](slices.md) names the Step 6 slices (walking skeleton, local
session, QR connection, networked session, error cases) and gives each one its
rows and tests from the matrix. For each row: write the failing test of the
main level first (the scenario's steps, or the integration test), then unit
tests, red then green, then refactor; the row's status goes from planned to
written in the commit of its last test. The walking skeleton brings the static
checks, the harness with SC-01, the real link between two browser contexts
(ADR-0016), and the K2 and C4 tests against the deployed site.

| CI job (from Step 6)                        | Runs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | When                         |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Format, Diagrams                            | Prettier; the diagram check (already in CI).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Each CI run.                 |
| Verify actions lockfile                     | The lockfile of the actions (ADR-0009, already in CI).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Each CI run.                 |
| Type check                                  | `tsc --noEmit` on every workspace.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Each CI run.                 |
| Lint                                        | `oxlint --type-aware`; `depcruise` on `packages/`, `apps/` and `tests/`; `scripts/check-dependency-rules.mjs`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Each CI run.                 |
| Unit and integration tests                  | `vitest run`: the Node projects (unit, integration, with coverage) and the browser projects (adapter level) in Chromium, Firefox and WebKit (ADR-0025).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Each CI run.                 |
| Build                                       | `vite build`, the catalog and precache scripts.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Each CI run.                 |
| End-to-end tests, one job per engine        | A matrix of four jobs in parallel, in Playwright's official image at the lockfile's version: in each, `bddgen`, then Playwright on that engine's projects. Chromium: the harness and the `desktop` project; the criterion tests of `tests/e2e/criteria/` on the harness (`criteria-chromium`, phone frames; K3's test has 240 s for its eight devices, an exception to a scenario's 60 s); the rule tests that need linked devices, on the harness (`rules-harness-chromium`); the shipped build, the other rule tests of `tests/e2e/rules/` on it (`rules-chromium`), and the real link; then `scripts/check-traceability.mjs`. Firefox and WebKit: the harness and `criteria-<engine>`, Firefox's in two jobs, one per shard. Each job keeps its own report (`playwright-report-<engine>`, Firefox's `playwright-report-firefox-1` and `-2`), so M-11 reads axe-core's incomplete results in all four. | Each CI run.                 |
| Deployment, then the deployed site's checks | The deployment of ADR-0020, a second build of the same commit and lockfile with the base path that `actions/configure-pages` gives (`/qrew/` for a project site, empty with a custom domain), so that no domain is written in the repository: the same as the tested build for a project site, and different only in its base path with a custom domain, where only K2 and C4 check it; then the K2 and C4 tests against the deployed site (project `deployed`).                                                                                                                                                                                                                                                                                                                                                                                                                                         | After CI succeeds on `main`. |

Coverage target: every branch of the domain and the protocol, measured by
Vitest's `v8` coverage in Node, enforced as a threshold. They are pure, and
their invariants and encodings are where a bug costs the most (D-15, DR-03,
DR-08). Each Step 6 slice writes the unit tests of the domain and protocol
code it adds, so that the threshold holds at every slice. Other code has no
coverage target: the matrix tracks its scenarios.

A release is a version tag `vX.Y.Z` on `main`, with its section in
`CHANGELOG.md`; GitHub Pages deploys every green `main` (ADR-0020), so a
deployment is not a release. Before a release: CI is green on the tagged
commit, and the manual protocol has run on it, with every result recorded.

## Disagreements found

Corrected with this strategy:

- The design's K3 row said "integration tests run 8 devices", where the
  framing and the requirements ask for an end-to-end test with a fake
  transport. The design now says both.
- The design's test fakes said "for unit and integration tests", named no test
  app, and gave the fake transport only "can fail or cut links". The design
  now adds the FakeNetwork with the capabilities the tests need (silence and
  restore, links held in connectivity checks, reloads, `publishesRealAddress`,
  delivery when the FakeClock moves), the test app, and end-to-end use
  (component and class diagrams updated). Since ADR-0029, the test app is an
  app of its own, in `apps/test-app`, and no longer one of the test fakes.
- DR-13 and ADRs 0011 and 0021 speak of a lint rule; the check is
  dependency-cruiser's (ADR-0024). DR-13 now says so. Its rules encode the
  "Never depends on" column of the design's components table, adapters never
  importing React included.

Kept as they are, the accepted ADRs keeping their wording:

- ADR-0014 calls the camera scanner's test with recorded frames an
  integration test; it is this strategy's adapter level (the adapter against
  the browser API).
- ADR-0015 calls the QR code component's test a unit test; it runs at the
  adapter level, since drawing and decoding the image need a browser. It
  imports zxing-wasm directly, as the UI kit cannot import the shell's
  adapter.
- ADR-0016's "two browsers" is two contexts of Chromium (ADR-0026); the
  WebRTC transport's contract and the real link run in Chromium only, and
  Firefox and Safari are checked by hand (M-12, M-14), for the reasons given
  under [browser adapters](#browser-adapters).
- ADR-0017's Confirmation ties its end-to-end test, a language change that
  keeps the links open, to SC-33; the matrix lists that test in ADR-0017's
  row only, since SC-33's scenario names no session and no link.

To decide in another step:

- C5 asks for the two latest versions of each browser; on phones, the
  previous version is tested only where a device still has it. The framing
  decides whether that is enough (`framing` skill, Step 7).
- I-01 says that an app told it is below its minimum "decides what to do",
  where D-16 and DR-17 pause the session's proposals on the platform's side.
  The tests follow D-16; I-01 is to correct in the requirements
  (`gherkin-scenarios` skill, Step 7).

## Tools

Every test and check tool has an accepted ADR: TypeScript 7
([ADR-0022](../../decisions/0022-use-typescript-7-for-all-code.md)), Oxlint
([ADR-0023](../../decisions/0023-use-oxlint-to-lint-the-code.md)),
dependency-cruiser
([ADR-0024](../../decisions/0024-use-dependency-cruiser-to-check-the-dependency-direction.md)),
Vitest
([ADR-0025](../../decisions/0025-use-vitest-for-unit-adapter-and-integration-tests.md)),
Playwright
([ADR-0026](../../decisions/0026-use-playwright-to-drive-browsers-in-end-to-end-tests.md)),
playwright-bdd
([ADR-0027](../../decisions/0027-use-playwright-bdd-to-run-the-gherkin-features.md)),
axe-core
([ADR-0028](../../decisions/0028-use-axe-core-for-automated-accessibility-checks.md)),
Prettier ([ADR-0004](../../decisions/0004-use-prettier-for-formatting.md)) and
the PlantUML check
([ADR-0007](../../decisions/0007-render-plantuml-in-devcontainer-image.md)).

React's size against the offline cache (ADR-0011), measured on the walking
skeleton's build (Vite 8.4.4, React 19.3.1, React Aria Components 1.23.0): the
shell's script is 301.5 kB (Vite's report, 1000-byte units), 94.5 kB
compressed with gzip; with its style sheet, the Workbox window script, the
page, the manifest and the icons, the service worker precaches 8 files,
323.5 KiB (Workbox's report, 1024-byte units; 9 entries: the plugin lists the
manifest twice, with the same revision). That is far below Workbox's limit of
2 MiB for one precached file, and one download on the first visit; React
stays. Later slices keep the build's report in view.
