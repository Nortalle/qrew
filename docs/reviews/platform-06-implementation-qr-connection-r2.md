# Review: platform Step 6, slice 3 "QR connection" (implementation, second round)

- Date: 2026-12-21
- Reviewer: subagent, skill `implementation` (slice checklist), report format
  and conventions from `project-conventions`
- Inputs: branch `slice/platform-qr-connection` at `f52972f`; the seven
  commits after the first round, `5ef67b1..f52972f` (`77eb938` mockups,
  `ed5501d` design, `29c3f12` strategy, `6dc118f` SystemClock, `54f86ca`
  camera view, `5e36bf6` scan guidance tests, `f52972f` the answer kept beside
  the offer to swap roles), read in full; the whole slice `main..f52972f`
  (`main` at `147a55c`) for the checks; the first-round report
  `platform-06-implementation-qr-connection.md`; `slices.md` (section 3,
  "Mockup states by slice"), `traceability.md`, the strategy `README.md`;
  `docs/platform/04-design/README.md` (Transport port, DR-04 to DR-06, the
  session classes), `class-design-session.puml`, `message-protocol.md`; the
  mockups `sc-06-camera-starting`, `sc-07-scanning`, `sc-07-scanning-desktop`,
  `sc-04-display-name`, `sc-07-answer-shown`,
  `sc-10-swap-offered-answer-shown`, `sc-10-swap-offered-participant`,
  rendered to PNG, and the mockups README; `features/platform/joining.feature`
  and `accessibility.feature`; the step diagram `state-qr-handshake`; the
  review reports committed with `77eb938`, `ed5501d` and `29c3f12`;
  `CLAUDE.md`.
- Verdict: approved with corrections (no blocking or major finding; seven
  minor ones)

## How the review was run

Every check ran in a fresh local clone at `f52972f`, after `npm ci`, in
`qrew-devcontainer:local` and `qrew-devcontainer:browsers` (one heavy command
at a time, browser runs with `ulimit -c 0`); the clone and its worktree were
deleted afterwards. The main working tree was not touched except for this
report.

- `npm run format:check`, `npm run docs:diagrams:check` (28 diagrams compile
  and are up to date), `npm run typecheck`, `npm run lint` (Oxlint 0 warnings,
  depcruise no violation, the dependency samples caught), `npm run build`
  (catalogs, React Aria locales and precache checks pass): all pass.
- Unit and integration: 271 tests pass in 1.5 s, coverage 100 % on the domain
  and the protocol. Adapter: 190 pass, 8 skipped (the strategy's WebRTC
  skips), in 16.4 s. The SystemClock test file, run alone twelve times in the
  three engines: 12 × 18 tests pass (first-round F1).
- End to end: `npx bddgen && npx playwright test --workers=1`: 62 tests pass
  in 5.0 min; `node scripts/check-traceability.mjs` then passes (107 rows, 51
  written, 36 IDs cited).
- M5, in a temporary worktree, every change discarded: ten mutations, eight
  caught. Caught: no `LINK_OPEN_TIMEOUT` timer from the answer shown (four
  unit tests fail); `offerJustRead` never set (the two "Code read." tests
  fail); `GUIDANCE_INTERVAL = 1000` (DR-05 fails, first-round F6 settled);
  the screen not kept on beside the offer to swap roles (the DR-06 test
  fails); the FakeNetwork ignoring `cutOff` (SC-10's unit test and the
  FakeNetwork test fail); the SystemClock's second wait removed (its two new
  tests fail in the three engines, and the contract's "fires a timer once,
  not before its delay" failed once in Firefox, the first-round flake); the
  answer's swap status replaced by "Waiting for their camera to read it."
  (`@SC-10` end to end, harness-chromium, fails). Not caught:
  `TONE_INTERVAL = 250` (G2); `linkChecking` no longer cancelling the answer
  timer, and `linkChecking` ignored after the offer to swap roles (G1). For
  G1, two probe tests written in the worktree pass on `f52972f` and each
  fails on its mutant, so the code is right and only the tests are missing.
- M7: `5e36bf6`, checked out in the worktree, passes the type check, the lint,
  the unit and integration tests (265) and the adapter tests (190, 8
  skipped). The docs commits pass the format and diagram checks at
  `f52972f`.
- Screens: the end-to-end harness driven with a Playwright script through
  every state that the new commits change, at 360 × 640 in English and
  French (Chromium), in English in Firefox, and at 1280 × 800: camera
  starting, offer shown, both camera views, the display name and answer
  screens with "Code read.", linking, the answer beside the offer to swap
  roles, the participant's swap offer, and the role swap up to the
  participant's answer and its own offer to swap roles. For each, the
  `data-screen`, the page title, the status texts, the focused element, the
  camera view's size and the page height were recorded. Screenshots, not
  committed, are in the scratch folder `r2-impl/shots/`
  (`chromium-phone-en-01-ana-camera-starting.png` to
  `-12-ana-swapped-answer-swap-offered.png`, the same for `chromium-phone-fr`,
  `chromium-desktop-en` and `firefox-phone-en`, and `mockup-*.png`).
  `sc-10-swap-offered-answer-shown` matches its mockup (elements, order,
  texts, warning icon, "Swap roles" as the one primary action, the
  `data-screen` of `sc-07-answer-shown` kept, focus kept); the camera view is
  328 × 256 on a phone and 448 × 336 on a computer with dark corners edged in
  white; the camera-starting placeholder spans the column; "Code read." comes
  on the display name screen and on the participant's answer screen after a
  role swap. Exceptions: G3.

## First-round findings

| ID  | Status                     | Evidence                                                                                                                                                                                                                                                                                          |
| --- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | settled                    | `6dc118f`: the SystemClock waits again for the time left, with its own cancellable timer identifiers; two adapter tests mock an early timeout; the contract stays strict. 12 isolated runs and the full adapter run pass in the three engines; the mutant without the second wait fails.          |
| F2  | settled, one gap left      | The ten mockup-state rows and the new `sc-10-swap-offered-answer-shown` row are written, each with the scenarios that reach it. Slices 1 and 2 list no mockup state under "Rows marked written" either, so that half of the correction is moot; "Mockup states by slice" lacks the new state: G4. |
| F3  | recorded as an exception   | `slices.md` section 3, "Exceptions to the working loop": the corrections reviewed with the slice, not one by one. The five first-round reports are committed with their corrections (`77eb938`, `ed5501d`, `29c3f12`). The maintainer's acceptance of the exception is for the presentation.      |
| F4  | recorded as an exception   | Same paragraph: `96004cb` and `32220d1`, `7c10301` and `87ab267`, the rows marked in `5ef67b1`; slices 4 and 5 commit each row's tests with it.                                                                                                                                                   |
| F5  | settled                    | Section 3's status: "in progress: the review's corrections, then the freeze".                                                                                                                                                                                                                     |
| F6  | settled for the messages   | `5e36bf6` writes 2 000 ms out and makes the constants private; the 1 000 ms mutant fails. The end-to-end half was not taken, which the unit test makes unnecessary. The tone interval is still not pinned: G2.                                                                                    |
| F7  | settled, title format left | The DR-04 row names its real tests; the protocol row lists the mesh-runner test, whose title now cites the row, with a comma instead of the row ID's colon: G7.                                                                                                                                   |
| F8  | settled                    | Every French string with `:` `;` `?` `!` has U+202F before it; English and French keys match in both apps.                                                                                                                                                                                        |
| F9  | settled in English         | (a) 448 × 336 on a computer; (b) dark corners edged in white, visible on the empty view; (c) English `sc-07-scanning` is 640 px with "Show my code again" in view, French is not: G3; (d) the placeholder spans the column, 232 px high as in the mockup.                                         |
| F10 | settled                    | "Screen elements that come with later slices" says that a link that does not open after a role swap offers to swap roles again, with no limit, and that `linkFailed` waits for slice 5.                                                                                                           |
| F11 | settled going forward      | The seven new subjects have 47 to 67 characters; `63dd287` stays as it is (no history rewrite).                                                                                                                                                                                                   |

## Findings

| ID  | Checklist item                         | Severity | Location                                                                                                                       | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Proposed correction                                                                                                                                                                                                                                                                             |
| --- | -------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | M5, B2 (DR-04)                         | minor    | `packages/core/src/session/handshake-runner.ts:199-205`; `packages/core/src/session/qr-handshake.test.ts:168-215`              | Two DR-04 behaviours of `f52972f` pass every test with their code removed. (a) Without `this.cancelTimer(flow)` in `linkChecking`, the timer started when the answer was shown keeps running once the checks start: an answer read 7.5 s after it was shown, whose link is still in its checks, turns from `linking` to `answerSwapOffered` 7.5 s later, while the design counts `LINK_OPEN_TIMEOUT` from the checks. (b) With `linkChecking` ignored on `answerSwapOffered`, "DR-04: goes on to link when a check reaches the answer after the offer to swap roles" still passes: it checks the end state only, not the `linking` screen that DR-04 and the mockup give a late check. The code is right (probe tests pass on `f52972f`). | Add two unit tests: with the link held in its checks, the answer read at `LINK_OPEN_TIMEOUT / 2` gives `['linking', 'linking']` and still does `LINK_OPEN_TIMEOUT / 2 + 1` ms later; after the offer to swap roles, the answer read with the link held gives `['linking', 'linking']`.          |
| G2  | M5, B2 (DR-05)                         | minor    | `packages/core/src/session/scan-guidance.test.ts:54-63`                                                                        | "gives a tone while a code is in view, at most every half second" passes with `TONE_INTERVAL = 250`: its frames at 0, 499 and 500 ms give two tones for any interval up to 499 ms too (at 0 and 499 ms instead of 0 and 500 ms). `5e36bf6` writes DR-05's values out "so that a change of the code's constants fails here", which holds for the 2 s message interval only.                                                                                                                                                                                                                                                                                                                                                                | Expect one tone after the 499 ms frame, then two after the 500 ms frame.                                                                                                                                                                                                                        |
| G3  | M2                                     | minor    | `apps/shell/src/screens/handshake-screens.tsx:60-112`; `packages/ui-kit/src/camera-view.tsx:39`; `apps/shell/messages/fr.json` | In French at 360 × 640, two screens are taller than the window and cut their last button: `sc-06-offer-shown` is 672 px (h1 and status on two lines each; "Lire sa réponse" cut by 32 px; unchanged since `5ef67b1`), and the participant's `sc-07-scanning` with the three-line guidance "Aucun code en vue pour l’instant. Déplacez lentement le code ou la caméra." is 661 px ("Montrer à nouveau mon code" cut by 21 px). The 40 % cap of `54f86ca` fits the English texts exactly (640 px). The French `sc-10-swap-offered-answer-shown` is 641 px. The mockups' French strings section says status boxes and headings wrap, and F9 (c) asked for the action to stay in view at 360 × 640.                                           | Fit both French layouts in 640 px (for example a lower camera cap or a smaller QR code on short windows, or less spacing), or record through the `mockups` skill that a French screen may scroll at 360 × 640. A harness check of the page height at 360 × 640 in both languages would keep it. |
| G4  | M8                                     | minor    | `docs/platform/05-testing/slices.md:492`                                                                                       | "Mockup states by slice" does not list `sc-10-swap-offered-answer-shown`, which this slice reaches end to end (SC-10) and whose matrix row it marks written. Its rule says each state's row is written in the slice that first reaches it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Add the state to the QR connection row.                                                                                                                                                                                                                                                         |
| G5  | M8, project-conventions traceability   | minor    | `docs/platform/05-testing/traceability.md:29`, `:33`, `:54` (Mockups column)                                                   | The matrix's Mockups column no longer matches the mockups README's "Scenario coverage", which `77eb938` changed: SC-11 lacks `sc-07-answer-shown` and `sc-10-swap-offered-answer-shown`, SC-15 lacks `sc-10-swap-offered-answer-shown`, SC-36 lacks `sc-04-display-name` and `sc-07-answer-shown` (the last one already noted by the first mockups review).                                                                                                                                                                                                                                                                                                                                                                               | Copy the README's coverage into the three cells. A comparison of the two tables in `check-traceability.mjs` would keep them aligned.                                                                                                                                                            |
| G6  | M7, project-conventions section 8      | minor    | commit `f52972f`                                                                                                               | One commit, scoped `core`, holds several logical changes across core, shell, the harness, the end-to-end steps and the docs: the answer kept beside the offer to swap roles; the rename of `HandshakeRole` to `HandshakeSide`; the French typography fix (F8); the camera-starting placeholder's width (F9 d); the test renames of F7 and DR-16; the matrix's re-flowed table; and the first-round report. The conventions ask for one logical change per commit and a scope only when the change belongs to one area. Its tests do come with its code.                                                                                                                                                                                   | In slices 4 and 5, one commit per correction (for example `fix(shell): put a narrow no-break space before French colons`, `refactor(core): name the handshake's side`), with no scope when a change spans areas. No history rewrite.                                                            |
| G7  | project-conventions B5b; strategy (ID) | minor    | `packages/core/src/session/mesh-runner.test.ts:23`; `packages/core/src/session/wake-lock.test.ts:45`                           | Two titles do not start with their row's ID as the strategy asks (`<ID>: ...`): "Protocol, Transport and encoding: ..." puts a comma where the row ID, and `codec.test.ts`, have "Protocol: Transport and encoding"; "keeps the screen on while the answer stays beside the offer to swap roles (DR-04)" cites DR-04, whose row lists it, in parentheses at its end.                                                                                                                                                                                                                                                                                                                                                                      | "Protocol: Transport and encoding: drops and counts ..." and "DR-04: keeps the screen on while the answer stays beside the offer to swap roles".                                                                                                                                                |

## Checklist results

### Implementation skill, slice

| Item | Result (pass, fail, n/a) | Note                                                                                                                                                                                                                                                                                                                                                                              |
| ---- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1   | pass                     | Every check of producer guide item 12 passes in the devcontainer, the Firefox flake included (F1). The plan adds no CI job; the workflows and `actions.lock` are unchanged in the slice.                                                                                                                                                                                          |
| B2   | pass                     | Every row of section 3 is written with its tests, at their level, citing their IDs; the eleven mockup-state rows are written. SC-10's end-to-end steps check both devices' statuses, the newcomer's answer still drawn, "Swap roles" on both, and the focus kept on the device whose status changed (`checkChangedFrames`). Test gaps: G1, G2.                                    |
| B3   | pass                     | `cutOff` and `answerSwapOffered` use no browser API; the SystemClock is an adapter of `apps/shell`; depcruise passes.                                                                                                                                                                                                                                                             |
| B4   | pass                     | `answer_waiting_code_read` and `answer_not_linked` are in English and French; no literal text in the new code.                                                                                                                                                                                                                                                                    |
| B5   | pass                     | No dependency or tool added after the first round; the lockfile is unchanged since then.                                                                                                                                                                                                                                                                                          |
| B6   | pass                     | No secret, credential, personal data or domain in the diff.                                                                                                                                                                                                                                                                                                                       |
| M1   | pass                     | `HandshakeSide`, the `answerSwapOffered` screen, `HandshakeView.side`, `HandshakeRunner`'s operations (`answerAs`, `swapRoles`, `cancel`, `linkChecking`, `linkOpen`, `welcomed`, `admitted`, `visible`) and `Newcomer` match `class-design-session` as corrected in `ed5501d`; the runner counts `LINK_OPEN_TIMEOUT` from the answer shown, then from the checks, as DR-04 says. |
| M2   | fail                     | The new and changed states match their mockups, keep their `data-screen` and pass axe-core with K10's tags in the three engines; French layouts at 360 × 640: G3.                                                                                                                                                                                                                 |
| M3   | pass                     | The camera view's corners are decorative and hidden from assistive technologies; the warning icon is `aria-hidden` and the status text carries the message; no runtime styling (Tailwind's `portrait:` and `landscape:` variants).                                                                                                                                                |
| M4   | pass                     | No ADR item changes in the new commits; the choices settled by the review (the answerer's swap offer, `cutOff`, the early timeouts, the camera view's height, the exceptions) are recorded in section 3.                                                                                                                                                                          |
| M5   | fail                     | Eight of ten mutations caught; G1, G2.                                                                                                                                                                                                                                                                                                                                            |
| M6   | pass                     | The new unit tests use the FakeClock and FakeNetwork; real time only at adapter level (the SystemClock tests, with `performance.now()` mocked for the early timeout); no sleep, no retry.                                                                                                                                                                                         |
| M7   | fail                     | G6. Each new commit holds its tests with its code; `5e36bf6` passes its checks when checked out.                                                                                                                                                                                                                                                                                  |
| M8   | fail                     | G4, G5. The design, mockup and strategy corrections went through their skills, each committed with its first-round report; the corrections themselves await their second-round decisions and the maintainer's go (see the notes). The CHANGELOG, the strategy's harness section (`cutOff`) and the matrix's DR-04 row follow the code.                                            |
| M9   | pass                     | No feature file changed; nothing outside the framing; `cutOff` serves SC-10's scenario and its unit test.                                                                                                                                                                                                                                                                         |
| M10  | pass                     | Unchanged; M-14 now also checks a late-read answerer (`29c3f12`).                                                                                                                                                                                                                                                                                                                 |
| m1   | pass                     | No `any`, no non-null or type assertion added, no `TODO`; `Flow.offerJustRead` is mutable state inside the runner, not a value object.                                                                                                                                                                                                                                            |
| m2   | pass                     | "Side" for the handshake's participant or newcomer avoids the glossary's "role swap" clash; offer, answer, check and link as in the glossary.                                                                                                                                                                                                                                     |
| m3   | pass                     | Unit and integration 1.5 s (budget 30 s and 1 min), adapter 16.4 s (2 min), end to end 5.0 min with one worker (8 min).                                                                                                                                                                                                                                                           |

### Project conventions

| Item | Result (pass, fail, n/a) | Note                                                                                                     |
| ---- | ------------------------ | -------------------------------------------------------------------------------------------------------- |
| B1   | pass                     | Everything committed is English, except the French catalog.                                              |
| B2   | pass                     | The new mockup and review reports sit in their folders.                                                  |
| B3   | pass                     | `docs:diagrams:check`: 28 diagrams up to date, the five changed ones included.                           |
| B4   | pass                     | No public PlantUML server.                                                                               |
| B5a  | pass                     | No scenario changed.                                                                                     |
| B5b  | pass                     | New tests cite their IDs; two titles in the wrong form: G7.                                              |
| B6   | pass                     | depcruise passes.                                                                                        |
| B7   | n/a                      | No dependency added after the first round.                                                               |
| B8   | pass                     | No secret or personal data.                                                                              |
| M1   | pass                     | New names are kebab-case (`sc-10-swap-offered-answer-shown.svg`).                                        |
| M2   | pass                     | The seven subjects match `type(scope): subject`, 47 to 67 characters; the `core` scope of `f52972f`: G6. |
| M3   | pass                     | No literal text in code.                                                                                 |
| M4   | n/a                      | No skill changed.                                                                                        |
| M5   | pass                     | CHANGELOG "Unreleased" updated ("Added" and "Changed").                                                  |
| M6   | pass                     | Nothing outside the platform framing.                                                                    |
| m1   | pass                     | The new mockup's embed in the mockups README resolves.                                                   |
| m2   | n/a                      | No placeholder README.                                                                                   |
| m3   | pass                     | `format:check` passes.                                                                                   |

## Notes outside the checklist

- The design, mockup and strategy corrections (`77eb938`, `ed5501d`,
  `29c3f12`) were committed with their first-round reports, and `f52972f`
  relies on them 18 to 25 minutes later (03:34 to 03:41, then 03:59). Their
  second-round reports appeared, uncommitted, in `docs/reviews/` as this
  review ended; this review did not assess them. Those of the mockups and the
  sequence diagrams ask for changes ("changes required") that touch this
  slice's new behaviour: the answer beside the offer to swap roles after a
  role swap (SC-15), the status text, and the device whose answer is read
  late. Once the maintainer decides, the code (`handshake-runner.ts`,
  `handshake-screens.tsx`, the catalogs, SC-10's steps) is to be checked
  again against the corrected documents. The maintainer's go on the
  corrections and on the exception paragraph of section 3 is for the
  presentation.
- The answerer's offer to swap roles comes `LINK_OPEN_TIMEOUT` (15 s) after
  the answer is shown, also when the participant is only slow to aim its
  camera; the status text tells the person to wait for the other device's
  offer. If Ben swaps roles before Ana reads his answer, Ana's camera view
  then sees an offer where it expects an answer and ignores it until slice 5
  explains it (SC-16). This follows DR-04 as corrected; M-14 is where real
  timings will show whether 15 s is enough.
- After a role swap, the participant's answer beside the offer to swap roles
  leads to its camera view again (`swapRoles` on the participant's side),
  where the mockup gives `sc-15-network-failure`; section 3 records it for
  slice 5.
- At `f52972f`, `state-qr-handshake` (Step 2) shows the handshake going from
  `AnswerShown` only to `Linking`; the device that shows its answer and is
  offered to swap roles while the handshake is still in `AnswerShown` is in
  the design and the mockups only. For the `state-diagrams` skill to judge
  whether the analysis needs it.
- `CHANGELOG.md` "Added": the slice 3 paragraph has a short line ("WakeLock,
  Visibility and") left from the insertion; cosmetic.
- The SC-36 scenario's examples do not take a role swap; the participant's
  "Code read." on its answer screen after a swap is checked by the unit test
  "tells the participant that the fresh offer was read, on the answer screen
  that follows" and seen in the harness screenshots.
