# Review: platform Step 6, slice 3 "QR connection" (implementation)

- Date: 2026-12-21
- Reviewer: subagent, skill `implementation` (slice checklist), report format
  and conventions from `project-conventions`
- Inputs: branch `slice/platform-qr-connection`, commits `fda4db8..5ef67b1`
  (`git log --stat main..5ef67b1`, `git diff main...5ef67b1`, `main` at
  `147a55c`); `docs/platform/05-testing/slices.md` (section 3 and "Mockup
  states by slice"), `traceability.md`, `README.md` (strategy);
  `docs/platform/04-design/README.md`, `message-protocol.md` and the diagrams
  `class-design-ports`, `class-design-session`, `class-design-protocol`,
  `class-design-mesh`; the mockups of the slice (`sc-06-camera-starting`,
  `sc-06-offer-shown`, `sc-06-offer-shown-desktop`, `sc-07-scanning`,
  `sc-07-scanning-desktop`, `sc-07-answer-shown`, `sc-07-linking`,
  `sc-10-swap-offered-newcomer`, `sc-10-swap-offered-participant`,
  `sc-11-fresh-offer-shown`, `sc-04-display-name`), rendered to PNG, and the
  mockups README; ADR-0012 to ADR-0016; `features/platform/`; `CLAUDE.md`;
  the producer's screenshots in the scratch folder `s3/shots/`.
- Verdict: changes required

## How the review was run

Every check ran in a fresh local clone at `5ef67b1` (the main working tree
was not touched except for this report), after `npm ci`, in
`qrew-devcontainer:local` and `qrew-devcontainer:browsers`:

- `npm run format:check` (9 s), `npm run docs:diagrams:check` (28 diagrams
  up to date), `npm run typecheck`, `npm run lint` (Oxlint 0 warnings,
  depcruise no violation), `npm run build`,
  `scripts/check-traceability.mjs` (107 rows, 51 written, 36 IDs cited): all
  pass.
- `npm test`: unit and integration 265 tests pass in 3.3 s, coverage 100 %
  on the domain and the protocol; adapter **1 failed**, 183 passed, 8 skipped
  (the WebRTC skips of the strategy) in 25.4 s. The failure is
  `adapter (firefox) apps/shell/src/adapters/system-clock.test.ts > Clock
contract: SystemClock > fires a timer once, not before its delay`:
  `expected 1037 to be greater than or equal to 1038`
  (`clock.contract.ts:35`). Run alone ten times, it failed once more
  (`expected 1469 to be greater than or equal to 1470`): F1.
- `CI=1 npm run e2e`: 62 tests pass in 4.1 min (254 s), the traceability
  check after them passes. SC-10 and SC-11 take 33 to 35 s each in Firefox,
  under the 60 s scenario timeout.
- M5: eight mutations, seven caught: the offer created before the camera
  starts (SC-06, DR-01, SC-11 unit tests fail); LINK_OPEN_TIMEOUT started
  when the answer is shown (DR-04 fails); the action size limit replaced by
  the message limit (Protocol: Constants fails); the default name computed
  without the members (SC-05 fails); the wake lock never released (DR-06
  fails); the newcomer never sending JoinRequest (SC-07 unit and
  integration, SC-05, SC-03, SC-11 fail); "Code read." removed from the
  display name screen (SC-36 end to end, harness-chromium, fails). Not
  caught: `GUIDANCE_INTERVAL` set to 1000 ms (F6). Every change was
  discarded (`git status` clean).
- M7: `fda4db8` (first) and `7c10301` (middle), each in its own worktree
  after `npm ci`, pass the type check, the lint, and the unit, integration
  and adapter tests (119 and 257 unit and integration tests; 90 and 157
  adapter tests).
- Screens: the end-to-end harness driven with Playwright, 360 × 640 in
  English and French and 1280 × 800, through every state of the slice,
  role swap included; my own screenshots, not committed, are in the scratch
  folder `s3/impl-rev/shots/` (`p01-ana-sc-06-camera-starting.png` to
  `p17-ben-swap-sc-07-scanning-step2.png`, `f01` to `f06` in French,
  `d01-ana-sc-06-offer-shown-desktop.png`,
  `d02-ana-sc-07-scanning-desktop.png`), compared with the mockups rendered
  to PNG. Texts, element order, page titles, the h1 focused on arrival, the
  status texts and the role-swap table of the mockups README all match,
  except as F9 says.
- Review reports of the other corrections, as listed when this review
  finished: `platform-06-mockups-qr-connection.md`,
  `platform-06-sequence-diagrams-qr-connection.md`,
  `platform-06-class-diagrams-qr-connection.md`,
  `platform-06-architecture-and-adr-qr-connection.md` (each "changes
  required") and `platform-06-test-strategy-qr-connection.md` ("approved
  with corrections"), all uncommitted in `docs/reviews/`.

## Findings

| ID  | Checklist item         | Severity | Location                                                                                                                                                                   | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Proposed correction                                                                                                                                                                                                                                                                                                                     |
| --- | ---------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | B1                     | blocking | `apps/shell/src/adapters/system-clock.ts:9-11`; `packages/core/src/testing/contracts/clock.contract.ts:26-36` (from `fda4db8`)                                             | The Clock contract's "fires a timer once, not before its delay" fails in Firefox about one run in ten: Firefox's `setTimeout` fires up to 1 ms early as `performance.now()` measures it (its clock is coarsened). `npm test` failed in the full run and in 1 of 10 isolated runs, so CI, which runs the adapter tests in the three engines, fails at random. The SystemClock really can fire before its delay, which the port promises it never does.                                                                                                                                                                       | Keep the contract strict and fix the adapter: `setTimer` records the due time (`now() + delay`) and, when the timeout fires before it, sets a new timeout for the rest; the timer's identifier stays valid for `cancelTimer`. Run the contract case several times in a loop in the adapter test so that the flake shows locally.        |
| F2  | B2, M8                 | blocking | `docs/platform/05-testing/traceability.md:68-75`, `:84-85`; `slices.md:442-451`                                                                                            | "Mockup states by slice" gives this slice ten states, and says each one's row is marked written in the slice that first reaches it end to end. The end-to-end scenarios reach all ten (`joining.steps.ts`, `handshake.ts`, the DESKTOP selection) and check each with axe-core, but the ten rows are still `planned`. `check-traceability.mjs` does not catch it.                                                                                                                                                                                                                                                           | Mark the ten rows written, each with the scenarios that reach it (as `sc-02-waiting`'s row does), and add them to the slice's "Rows marked written". Consider making `check-traceability.mjs` compare the matrix with "Mockup states by slice" for the slices marked done.                                                              |
| F3  | M8                     | major    | commits `ed4786c`, `1a668c1` (design), `320c210`, `1c68883` (mockups), `79b494f` (strategy); code commits `570c4d2`, `801323b`, `7c10301`, `803b413`, `96004cb`, `32220d1` | Each correction of the design, the mockups and the strategy was committed and relied on by code within minutes (for example `ed4786c` at 01:12:26, `570c4d2` at 01:12:46; `1a668c1` at 01:23:40, `801323b` at 01:23:51), with no review report in the commit; the five reports were written after `5ef67b1` (02:07), and four of them ask for changes. The repository holds no trace of the maintainer's go on any of these corrections. The producer guide (item 5) asks for review, presentation and the maintainer's go before code relies on a correction, then a commit with its report. Same pattern as slice 2's F1. | Before the freeze: show the maintainer the four "changes required" reports and the test strategy's; once they decide, align the code with the corrected documents and commit each correction with its report. For the next slices, stop at the first contradiction and run the correction's loop before writing the code that needs it. |
| F4  | M7                     | major    | commits `7c10301`, `87ab267`, `96004cb`, `32220d1`, `5ef67b1`                                                                                                              | Commits do not always hold a test with its code: `96004cb` adds the handshake screens with no test, their end-to-end tests come in `32220d1`; `7c10301` adds the handshake runner and its integration test `87ab267` follows. `7c10301` is not small (21 files, about 1 260 insertions: handshake runner, admission, mesh glue, shell wiring, harness). No row is marked written in the commit of its test: all of them are in `5ef67b1` (producer guide items 3 and 4). The first and middle commits do pass their checks.                                                                                                 | In the next slices, commit each row's tests with its code and its matrix row, and split runner, admission and wiring into separate commits. For this branch, an interactive history rewrite is not worth it; record the deviation in the slice's notes if the maintainer agrees.                                                        |
| F5  | M8                     | minor    | `docs/platform/05-testing/slices.md:345`, `:261-279`                                                                                                                       | Section 3 says "**Status:** done." before review, merge and a green CI (slice 2 was marked done after its merge, in `147a55c`). `5ef67b1` also adds five rows to the plan's test table without a plan review of their own; the test strategy reviewer has now read them.                                                                                                                                                                                                                                                                                                                                                    | Set "in progress" until the slice is frozen, then "done" with the merge, as for slice 2.                                                                                                                                                                                                                                                |
| F6  | M5, B2 (DR-05)         | minor    | `packages/core/src/session/scan-guidance.test.ts:22-29`; `tests/e2e/steps/accessibility.steps.ts:21`, `:65`                                                                | No test pins DR-05's "at most one message every 2 s": the unit tests advance by `GUIDANCE_INTERVAL` itself, and the end-to-end step passes 2 s and then expects the next message. With `GUIDANCE_INTERVAL = 1000` every test passes.                                                                                                                                                                                                                                                                                                                                                                                        | State the value in the unit test (advance `1999` then `1` ms, or `expect(GUIDANCE_INTERVAL).toBe(2000)`), and in the end-to-end step check that a frame played before 2 s changes no status.                                                                                                                                            |
| F7  | M8, B2                 | minor    | `traceability.md:115`, `:129`; `slices.md:277`; `packages/core/src/session/mesh-runner.test.ts:11`, `:23`                                                                  | The DR-04 row's test cell keeps the placeholder `qr-handshake.test.ts (DR-04: ...)` instead of the test's name ("DR-04: waits without a time limit while a code is shown or read"). The "Protocol: Transport and encoding" row lists only `codec.test.ts`, while the plan gives it the `mesh-runner.test.ts` test "drops and counts a message that fails validation, and gives the others", which does not cite the row.                                                                                                                                                                                                    | Write the real test name in the DR-04 row; add the mesh-runner test to the protocol row and cite "Protocol: Transport and encoding" in its `describe` or title.                                                                                                                                                                         |
| F8  | B4 (French typography) | minor    | `apps/shell/messages/fr.json:48-53`, `:88-89`                                                                                                                              | The eight new French strings with a colon (`step_*`, `swap_newcomer`, `swap_participant`) put a regular space before it, against slice 2's recorded choice of a narrow no-break space (U+202F), which `language_label` and `language_changed` follow (`slices.md:225`).                                                                                                                                                                                                                                                                                                                                                     | Use U+202F before each colon; a catalog check (no plain space before `:` `;` `?` `!` in `fr.json`) would keep it.                                                                                                                                                                                                                       |
| F9  | M2, M3                 | minor    | `packages/ui-kit/src/camera-view.tsx:33`, `:46-56`; `apps/shell/src/screens/handshake-screens.tsx` (scanning, camera starting)                                             | Differences from the mockups: (a) on a computer the camera view is 448 × 410 px (aspect 328/300 everywhere), the desktop mockup gives 448 × 336; (b) the aiming corners are white with a 1 px dark shadow where the mockups draw them dark: on the empty grey view (camera starting, no stream yet) they are barely visible; (c) at 360 × 640, `sc-07-scanning` with "Show my code again" is a few pixels taller than the viewport, so the button is cut and the page scrolls; (d) the camera-starting placeholder is a 232 px square where the mockup draws a full-width box. Texts, order, focus and announcements match. | Give the camera view the desktop proportions at the desktop breakpoint, or correct the mockup through the `mockups` skill; choose corners visible on both the live image and the empty view; fit `sc-07-scanning` in 640 px. Each change of the mockups goes through its skill.                                                         |
| F10 | M8                     | minor    | `slices.md:291-297`; `packages/core/src/session/handshake-runner.ts:333-341`                                                                                               | "Screen elements that come with later slices" does not say that a link that fails again after a role swap brings back the swap offer, with no limit, until slice 5 brings the screen that explains it.                                                                                                                                                                                                                                                                                                                                                                                                                      | Add one sentence there.                                                                                                                                                                                                                                                                                                                 |
| F11 | project-conventions M2 | minor    | commit `63dd287`                                                                                                                                                           | The subject "feat(shell): keep the screen on, follow visibility, give sound and vibration" has 76 characters, above the 72 allowed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Keep subjects at 72 characters at most (for example "feat(shell): add the wake lock, visibility and feedback adapters").                                                                                                                                                                                                                |

## Checklist results

### Implementation skill, slice

| Item | Result (pass, fail, n/a) | Note                                                                                                                                                                                                                                                                                                                                                                               |
| ---- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1   | fail                     | F1: the adapter tests fail at random in Firefox. Every other check passes in the devcontainer. The plan adds no CI job; the workflows and `actions.lock` are unchanged.                                                                                                                                                                                                            |
| B2   | fail                     | F2. The scenario, criterion, rule, protocol and ADR rows that the plan names are marked written with their tests, at their level, citing their IDs; the end-to-end steps check the Then outcomes (screens, statuses, focus, announcements, FakeFeedback calls, "Code read." on the next screen). Details: F6, F7.                                                                  |
| B3   | pass                     | No browser API in the domain, protocol, session logic, ports or fakes (`utf8.ts` only names `TextEncoder` in a comment); only `main.tsx` and the harness's test root create adapters; depcruise passes.                                                                                                                                                                            |
| B4   | pass                     | No literal user text; every new key is in English and French. French typography: F8.                                                                                                                                                                                                                                                                                               |
| B5   | pass                     | `lean-qr` 2.7.4 (ADR-0015, `packages/ui-kit`) and `zxing-wasm` 3.1.9 (ADR-0014, `apps/shell`, and a dev dependency of the UI kit's test), pinned exactly, in the lockfile; both ADRs accepted. No new tool.                                                                                                                                                                        |
| B6   | pass                     | No secret, credential, personal data or custom domain; the test URLs use `qrew.example` and `qrew.example.org`.                                                                                                                                                                                                                                                                    |
| M1   | pass                     | Session API operations (`joinFromOffer`, `inviteSomeone`, `readACode`, `showMyCodeAgain`, `swapRoles`, `cancelHandshake`, `setFeedback`), `HandshakeRunner`, `ScanGuidance`, `MeshRunner`, the ports (Camera, WakeLock, Visibility, Feedback, `TransportListener.linkChecking`) and `encodeConnectionData(..., qrPrefix)` match the design classes, as corrected (F3).             |
| M2   | fail                     | `data-screen` on every state and axe-core with K10's tags after each step, in the three engines and the desktop project. Deviations: F9.                                                                                                                                                                                                                                           |
| M3   | pass                     | ProgressList, ProgressBar, Switch, HeaderMenu (React Aria Menu), StatusMessage, QrCode and the quiet Button: visible labels, 44 px targets, focus rings, contrast of text and controls; the camera view is hidden from assistive technologies. No runtime styling. Corner visibility: F9 (b).                                                                                      |
| M4   | pass                     | ADR-0014: K2 runs while Chromium's fake camera films a code, the scanner reads in a Web Worker and loads its `.wasm` from Qrew's origin, the fixtures README records how often a blurred code is located but not read. ADR-0015: a drawn offer decodes with zxing-wasm. ADR-0012 and ADR-0013 hold for the new components. The plan's settled choices are recorded in `slices.md`. |
| M5   | fail                     | Seven of eight mutations caught (see How the review was run); DR-05's interval is not: F6.                                                                                                                                                                                                                                                                                         |
| M6   | pass                     | Unit and integration tests use the FakeClock, FakeNetwork, FakeCamera and seeded random; no sleep, no retry. Real time only at adapter level (the SystemClock contract, F1).                                                                                                                                                                                                       |
| M7   | fail                     | F4, F11. `fda4db8` and `7c10301` pass the type check, the lint and their tests when checked out.                                                                                                                                                                                                                                                                                   |
| M8   | fail                     | F2, F3, F5, F7, F10. CHANGELOG "Unreleased" and the fixtures READMEs are in step; the design and protocol were corrected (F3 for how).                                                                                                                                                                                                                                             |
| M9   | pass                     | No feature file changed (`git diff main...5ef67b1 -- features/` is empty); nothing outside the framing. See the notes on SC-12 and `realAddress`.                                                                                                                                                                                                                                  |
| M10  | pass                     | M-01 and M-14 after the push, M-04, M-05, M-06, M-08 and M-13 on the release candidate, are listed.                                                                                                                                                                                                                                                                                |
| m1   | pass                     | No `any`, no `TODO`; the one type assertion has its comment; the Oxlint disables in `sound-and-vibration.ts` are justified; value objects `readonly`; named exports; kebab-case files.                                                                                                                                                                                             |
| m2   | pass                     | Offer, answer, newcomer, participant, role swap, scan guidance, link, as in the glossary and the design.                                                                                                                                                                                                                                                                           |
| m3   | pass                     | Unit and integration 3.3 s (budgets 30 s and 1 min), adapter 25.4 s (2 min), end to end 4.2 min, shipped included (8 min and 2 min), measured in the devcontainer images.                                                                                                                                                                                                          |

### Project conventions

| Item | Result (pass, fail, n/a) | Note                                                             |
| ---- | ------------------------ | ---------------------------------------------------------------- |
| B1   | pass                     | Everything committed is English, except the French catalog.      |
| B2   | pass                     | New files sit in the planned folders.                            |
| B3   | pass                     | `docs:diagrams:check`: 28 diagrams up to date.                   |
| B4   | pass                     | No public PlantUML server.                                       |
| B5a  | pass                     | No scenario changed.                                             |
| B5b  | pass                     | Tests cite their IDs, except the mesh-runner test (F7).          |
| B6   | pass                     | depcruise passes; packages import no app.                        |
| B7   | pass                     | `lean-qr` and `zxing-wasm` are covered by ADR-0015 and ADR-0014. |
| B8   | pass                     | No secret or personal data.                                      |
| M1   | pass                     | Names are kebab-case.                                            |
| M2   | fail                     | F11.                                                             |
| M3   | pass                     | No literal text in code.                                         |
| M4   | n/a                      | No skill changed.                                                |
| M5   | pass                     | CHANGELOG "Unreleased" updated ("Added" and "Changed").          |
| M6   | pass                     | Nothing outside the platform framing.                            |
| m1   | pass                     | The changed docs' diagram and mockup embeds resolve.             |
| m2   | n/a                      | No placeholder README.                                           |
| m3   | pass                     | `format:check` passes.                                           |

## Notes outside the checklist

- The main working tree holds uncommitted changes to the design, the mockups,
  the catalogs, the handshake runner, the screens and the harness, made after
  `5ef67b1`. This review covers `5ef67b1` only; those changes need their own
  check once committed.
- `packages/core/src/domain/session.test.ts` already holds "SC-12: refuses a
  newcomer when the session is full", a slice 5 row: the aggregate's `admit`
  returns `'full'` and the coverage threshold needs the branch tested. The
  matrix rightly keeps SC-12 planned; the test's name could say it checks the
  domain rule only, so that slice 5 does not take it for the row's test.
- `HandshakeRunner.requestToJoin` sends `realAddress: false` always, with a
  comment that cites DR-02; forwarded handshakes come with slice 4, which
  must revisit it.
- Once a session has any status message, the session screen shows the latest
  one instead of "N more needed": with an app whose minimum is above two, a
  "Ben joined the session" may hide that more participants are needed. The
  test app's minimum is two, so no scenario of this slice shows it; slice 4
  or the tic-tac-toe app may.
- In the harness, a frame without the page's focus reports `BODY` as its
  active element; the per-frame focus record
  (`tests/e2e/steps/screen-checks.ts`, strategy change `79b494f`) handles it,
  so the focus checks are real.
- The mockups README's French strings table gives, for the `sc-07-scanning`
  switch, scenario IDs in its French column instead of "Son et vibration"
  (already so on `main`; for the mockups reviewer).
