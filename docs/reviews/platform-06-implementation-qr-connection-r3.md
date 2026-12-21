# Review: platform Step 6, slice 3 "QR connection" (implementation, third round)

- Date: 2026-12-21
- Reviewer: subagent, skill `implementation` (slice checklist), report format
  and conventions from `project-conventions`
- Inputs: branch `slice/platform-qr-connection` at `5b813be`; the three code
  commits after the second round, `fb014cc` (DR-04's timers and DR-05's tone
  pinned, two titles), `899c34d` (a fresh offer read where the answer is
  awaited taken as the role swap) and `5b813be` (the answer's swap status
  worded as the mockup), read in full; the documents they implement, as
  corrected in `5479c48` (design: `README.md` DR-04 and the Transport row,
  `class-design-session`, `class-design-ports`, `class-design-mesh`,
  `sequence-role-swap`, `sequence-qr-handshake`, the analysis
  `state-qr-handshake`), `644897e` (the mockups README, `sc-07-answer-shown`,
  `sc-07-scanning`, `sc-10-swap-offered-answer-shown`,
  `sc-15-network-failure-answer-shown`) and `4499247` (strategy `README.md`,
  `slices.md` section 3 and "Mockup states by slice", `traceability.md`);
  the second-round report `platform-06-implementation-qr-connection-r2.md`
  and the second-round reports committed with the corrections; the whole
  slice at `5b813be` for the checks; `CHANGELOG.md`; `CLAUDE.md`.
- Verdict: approved with corrections (no blocking or major finding; six
  minor ones)

## How the review was run

Every check ran in a fresh local clone at `5b813be`, after `npm ci`, in
`qrew-devcontainer:local` and `qrew-devcontainer:browsers` (one heavy command
at a time, browser runs with `ulimit -c 0`, no core file left); the clone was
deleted afterwards. The main working tree was not touched except for this
report.

- `npm run format:check`, `npm run docs:diagrams:check` (28 diagrams compile
  and are up to date), `npm run typecheck`, `npm run lint` (Oxlint 0
  warnings, depcruise no violation in 197 modules, the three dependency
  samples caught), `npm run i18n -w @qrew/shell` and `npm run build`
  (catalogs, 34 React Aria locales checked with `en-US` and `fr-FR` kept, 10
  files precached): all pass.
- Unit and integration: 274 tests pass in 1.4 s, coverage 100 % on the domain
  and the protocol. Adapter: 190 pass, 8 skipped (the strategy's WebRTC
  skips), in 14.0 s.
- End to end: `npx bddgen && npx playwright test --workers=1`: 62 tests pass
  in 4.9 min; `node scripts/check-traceability.mjs` then passes (107 rows, 51
  written, 36 IDs cited).
- M5, unit level, each change discarded: ten mutations, nine caught. Caught:
  the participant's own offer no longer excluded ("goes back to the offer
  from the camera view, and ignores its own offer and what is not a code"
  fails); the implicit swap switched off, its flow not marked
  `rolesSwapped`, its "Code read." guidance or `offerJustRead` not set, or
  its old link left open ("DR-04, SC-11: takes the other device's fresh
  offer, read where its answer is awaited, as its role swap" fails each
  time); `linkChecking` no longer cancelling the answer timer, and
  `linkChecking` ignored beside the offer to swap roles (one of the two new
  DR-04 tests fails each time, G1); `TONE_INTERVAL = 250` (the tone test
  fails, G2). Not caught: the new branch without its `side === 'participant'`
  check (H3).
- M7: `fb014cc` and `899c34d`, checked out in the clone, pass the type check,
  the lint and the unit and integration tests (273 and 274). The lint's only
  errors there came from this review's own throwaway script, untracked and
  outside the commits.
- Screens: a throwaway Playwright script drove the end-to-end harness at
  360 × 640, in English and French in Chromium and in English in Firefox:
  Ana's offer, Ben's answer, Ben's answer beside the offer to swap roles,
  Ana's camera view (empty, then with the "no code" guidance), Ben's fresh
  offer after he swaps alone, Ana's camera reading it, Ana's answer after
  that implicit swap, the same 15 s later, and both devices in the session.
  For each, the `data-screen`, the page title, the h1, the status texts, the
  focused element, the boxes of the buttons, the QR code and the camera view,
  and the page height were recorded; a `MutationObserver` recorded every
  heading and status that Ana's frame committed during the implicit swap. A
  probe unit test, deleted afterwards, recorded the states that the screens
  are told during the implicit swap. Screenshots, not committed, are in the
  scratch folder `r3-shots/` (`chromium-en-01-ana-offer.png` to
  `-08-ben-session.png`, the same for `chromium-fr` and `firefox-en`).
  Ana's answer after the implicit swap matches `sc-07-answer-shown` reached
  from a camera view: "Roles swapped: step 2 of 2", "Code read. Waiting for
  their camera to read it.", focus on the h1; 15 s later its status becomes
  the swap offer's, as section 3 records until slice 5. Exceptions: H2, H4.

## Second-round findings

| ID  | Status                       | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | settled                      | `fb014cc`: "DR-04: counts LINK_OPEN_TIMEOUT from the checks once they start, not from the answer shown" and "DR-04: shows the linking screen when a check reaches the answer after the offer to swap roles", both in the DR-04 row; each fails on its mutant.                                                                                                                                                                            |
| G2  | settled                      | The tone test now expects one tone after the 499 ms frame; `TONE_INTERVAL = 250` fails it.                                                                                                                                                                                                                                                                                                                                               |
| G3  | settled by a recorded rule   | `644897e` adds the mockups' "Short windows" rule (a longer translation may scroll, the code and the camera view whole in the first view); section 3 records the two French screens and M-11 checks French at 360 × 640. Measured: French `sc-06-offer-shown` 672 px with the QR code at 277 to 509 px, French `sc-07-scanning` with "Aucun code en vue…" 661 px with the camera view at 167 to 423 px. A third screen now overflows: H4. |
| G4  | settled                      | "Mockup states by slice" lists `sc-10-swap-offered-answer-shown` under the QR connection, and `sc-15-network-failure-answer-shown` under the error cases.                                                                                                                                                                                                                                                                                |
| G5  | settled                      | A script compared the Mockups column of all 37 scenario rows with the mockups README's "Scenario coverage": the sets are equal.                                                                                                                                                                                                                                                                                                          |
| G6  | open as agreed (slices 4, 5) | No history rewrite, as proposed. The new commits are small, but `fb014cc` holds the test pins, G7's renames, the matrix and the second-round report under the `core` scope, and `899c34d`'s CHANGELOG paragraph adds lines outside its change (H5).                                                                                                                                                                                      |
| G7  | settled                      | "Protocol: Transport and encoding: drops and counts …" and "DR-04: keeps the screen on while the answer stays beside the offer to swap roles"; the matrix rows quote them.                                                                                                                                                                                                                                                               |

Notes of the second round:

- The design, mockup and strategy corrections awaiting their second-round
  decisions: answered in `5479c48`, `644897e` and `4499247`, each committed
  with its second-round report; the code was checked against them here (see
  M8 for their own review).
- Ana's camera view ignoring Ben's fresh offer when he swaps alone: settled by
  `899c34d`, as DR-04, `sequence-role-swap` and `state-qr-handshake` now say.
- After a role swap, the answer beside the offer to swap roles still leads to
  the camera view again, where the corrected documents give
  `sc-15-network-failure-answer-shown`; section 3 records it for slice 5.
- `state-qr-handshake` without the answer kept beside the offer: settled in
  `5479c48` (`AnswerKept`, `FreshAnswerKept`).
- CHANGELOG's short line: settled in `899c34d`, which adds an inaccurate
  clause (H5).
- SC-36's examples still take no role swap; two unit tests check the
  participant's "Code read." after a chosen swap and after an implicit one.

## Findings

| ID  | Checklist item                                   | Severity | Location                                                                                                                                                     | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Proposed correction                                                                                                                                                                                                                                                                                                                                                                           |
| --- | ------------------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| H1  | M1                                               | minor    | `packages/core/src/session/handshake-runner.ts:57-74`, `:89`; `docs/platform/04-design/diagrams/class-design-session.puml:105-122`, `:284`                   | `5479c48` names the runner's record of one device's side of a QR handshake `QrHandshakeFlow`, held as `HandshakeRunner "1" *-- "0..1" QrHandshakeFlow : qr`, and the design classes table lists it. The code keeps it as `interface Flow` in the field `flow`. The class lists `screen`, `side`, `rolesSwapped`, `link`, `code`, `checking`, `timer` and `failure` (slice 5); the code adds `offerJustRead`, `preview`, `guidance` and `offer`, which the design does not mention.                                                                                                                                                                                                                                                                                                                                                                                                      | Rename `Flow` to `QrHandshakeFlow` and the field to `qr`; add the four fields to the class, or say in its note that the runner keeps the camera preview, the guidance, the offer read and whether it was just read with the flow. Or correct the design to the code's names through `class-diagrams`.                                                                                         |
| H2  | M2                                               | minor    | `packages/core/src/session/handshake-runner.ts:319-325` (`takeTheirSwap`), `:236-243` (`begin`); `apps/shell/src/screens/handshake-screens.tsx:137-172`      | On the implicit swap, `begin()` tells the screens about the new flow before `takeTheirSwap` sets its guidance and `offerJustRead`. The probe recorded the states told: the camera view with "Code read.", then `scanning` with `rolesSwapped: true`, no guidance and no preview, then `answerShown`. That third state lasts as long as `acceptOffer` (ICE gathering in a browser): Ana's screen turns from "Step 2 of 2" back to "Roles swapped: step 1 of 2", its h1 from "Read their answer" to "Read their code", and its page title with it, "Show my code again" goes, the status empties and the camera view is blank, while the camera is already off. When the person chooses the swap, the same wait keeps "Code read." on screen. The harness never shows it, since the FakeTransport answers at once (the `MutationObserver` saw the camera view go straight to the answer). | Give the swapped flow its "Code read." guidance and `offerJustRead` before the screens are told (for example let `begin` take them, or build the flow and call `changed()` once), so that the camera view keeps "Code read." while the answer is prepared. A unit test that reads `ana.shown()` after the frame and before `settle` would expect `scanGuidance: 'codeRead'`.                  |
| H3  | M5                                               | minor    | `packages/core/src/session/handshake-runner.ts:301`; `packages/core/src/session/qr-handshake.test.ts:357-368`                                                | The new branch takes a fresh offer as the role swap on the participant's side only, as DR-04 says. Without its `flow.side === 'participant'` check every test still passes: after a role swap, a newcomer whose camera view, awaiting the participant's answer, read another device's offer would become a participant and answer it, though it is in no session.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Add a unit test: after a role swap, the newcomer's camera view ignores an offer that is not its own (for example a third device's), and stays on `scanning` with its link.                                                                                                                                                                                                                    |
| H4  | M2, M8                                           | minor    | `apps/shell/messages/en.json:72`, `fr.json:72` (`5b813be`); `docs/platform/05-testing/slices.md:368-372`; `docs/platform/03-mockups/README.md:60-64`, `:382` | The longer status of `5b813be` makes `sc-10-swap-offered-answer-shown` taller at 360 × 640. In English the screen is 640.5 px high in Chromium (a 641 px document there and in Firefox), so the page scrolls by a pixel, where the mockups' "Short windows" says that every screen fits with its English texts; the mockup ends "Swap roles" at 630 px. In French it is 663 px and "Échanger les rôles" is cut by 7 px, which "Short windows" allows (the QR code, at 223 to 455 px, is whole), but section 3 says that two French screens are taller than the window, and the mockups' French strings row for this status says only "the box grows".                                                                                                                                                                                                                                   | Win the half pixel in English (for example the status box's padding or the gap before the action, as the mockup's 10 px to spare shows). Add `sc-10-swap-offered-answer-shown` to section 3's French screens that scroll, and to the mockups' French strings row as for `sc-15-network-failure-answer-shown`. A harness check of the page height at 360 × 640 in English would keep the rule. |
| H5  | M8, M7; project-conventions M5                   | minor    | `CHANGELOG.md:112-115`; commit `899c34d`                                                                                                                     | `899c34d`'s CHANGELOG paragraph says, for slice 3, that "the Transport reports a link failed with `checksFailed`". Nothing is built for it: `TransportListener` has no `linkFailed`, the code has no `LinkFailure`, and section 3 gives `linkFailed` to slice 5. The same lines (the FakeNetwork's `cutOff`, the Transport, `Newcomer`) describe earlier changes, not the commit's own.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Drop the `checksFailed` clause, which slice 5 will add with `linkFailed`; keep each CHANGELOG line in the commit of the change it describes.                                                                                                                                                                                                                                                  |
| H6  | M8; project-conventions section 5 (traceability) | minor    | `docs/platform/05-testing/traceability.md:24`, `:25`, `:28`, `:29` (Diagrams column)                                                                         | `5479c48` removes SC-06, SC-07, SC-10 and SC-11 from the `' Traces:` comment of `class-design-mesh`, whose QR handshake classes it deletes. The matrix, whose diagrams "come from their `' Traces:` comments", still lists `class-design-mesh` in those four rows. A script compared every scenario row with the comments: these are the only differences.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Remove `class-design-mesh` from the four cells. A comparison of the Diagrams cells with the `' Traces:` comments in `check-traceability.mjs` would keep them aligned, as one would for the mockups (G5).                                                                                                                                                                                      |

## Checklist results

### Implementation skill, slice

| Item | Result (pass, fail, n/a) | Note                                                                                                                                                                                                                                                                                                                                                                  |
| ---- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1   | pass                     | Every check of producer guide item 12 passes in the devcontainer. The plan adds no CI job; the workflows and `actions.lock` are unchanged.                                                                                                                                                                                                                            |
| B2   | pass                     | Every row of section 3 stays written; the implicit swap has its unit test, citing DR-04 and SC-11, listed in both rows, and asserting the link closed, the camera off, the answer screen with "Code read." and the roles swapped, then the session on both devices. SC-10's end-to-end step checks the new status text.                                               |
| B3   | pass                     | `takeTheirSwap` uses no browser API; depcruise passes.                                                                                                                                                                                                                                                                                                                |
| B4   | pass                     | `answer_not_linked` changed in English and French together; no literal text added.                                                                                                                                                                                                                                                                                    |
| B5   | pass                     | No dependency or tool added; the lockfile and the `package.json` files are unchanged.                                                                                                                                                                                                                                                                                 |
| B6   | pass                     | No secret, credential, personal data or domain in the diff.                                                                                                                                                                                                                                                                                                           |
| M1   | fail                     | H1. The implicit swap follows DR-04 as corrected: the participant's camera, reading the answer, takes an offer that is not its own as the role swap, closes its link through `begin`, and answers it with the roles swapped; its own offer is ignored. The domain's removed `QrHandshake`, `HandshakeRole` and `QrHandshakeState` were never in the code.             |
| M2   | fail                     | `5b813be`'s English and French texts are the mockup's, word for word; Ana's answer after the implicit swap matches `sc-07-answer-shown` reached from a camera view; axe-core passes in the end-to-end run. H2, H4.                                                                                                                                                    |
| M3   | n/a                      | No UI component added or changed.                                                                                                                                                                                                                                                                                                                                     |
| M4   | pass                     | No ADR item changes; the implicit swap and the French screens that scroll are recorded in section 3.                                                                                                                                                                                                                                                                  |
| M5   | fail                     | Nine of ten mutations caught; H3.                                                                                                                                                                                                                                                                                                                                     |
| M6   | pass                     | The new tests use the FakeClock, the FakeNetwork and the FakeCamera; no sleep, no retry.                                                                                                                                                                                                                                                                              |
| M7   | fail                     | H5 (and G6, agreed for slices 4 and 5). `fb014cc` and `899c34d` pass their checks when checked out; each holds its tests with its code; subjects of 56 to 67 characters.                                                                                                                                                                                              |
| M8   | fail                     | H5, H6. The matrix's DR-04 and SC-11 rows name the new tests; section 3 states the implicit swap. The corrections in `5479c48`, `644897e` and `4499247` answer the second-round document reviews, each committed with that report, 24 to 75 s before the code commits that rely on them; their own reviews and the maintainer's go are still to come (see the notes). |
| M9   | pass                     | No feature file changed; the implicit swap is DR-04's, nothing outside the framing.                                                                                                                                                                                                                                                                                   |
| M10  | pass                     | Unchanged.                                                                                                                                                                                                                                                                                                                                                            |
| m1   | pass                     | No `any`, no non-null or type assertion, no `TODO`; `takeTheirSwap` says why in its comments.                                                                                                                                                                                                                                                                         |
| m2   | pass                     | "Role swap", "offer", "answer" as in the glossary; the class name is H1.                                                                                                                                                                                                                                                                                              |
| m3   | pass                     | Unit and integration 1.4 s (budget 30 s and 1 min), adapter 14.0 s (2 min), end to end 4.9 min with one worker (8 min).                                                                                                                                                                                                                                               |

### Project conventions

| Item | Result (pass, fail, n/a) | Note                                                                                            |
| ---- | ------------------------ | ----------------------------------------------------------------------------------------------- |
| B1   | pass                     | Everything committed is English, except the French catalog.                                     |
| B2   | pass                     | The second-round report sits in `docs/reviews/`; no new file elsewhere.                         |
| B3   | pass                     | `docs:diagrams:check`: 28 diagrams up to date.                                                  |
| B4   | pass                     | No public PlantUML server.                                                                      |
| B5a  | pass                     | No scenario changed.                                                                            |
| B5b  | pass                     | The new test cites DR-04 and SC-11; G7's two titles corrected; the matrix's Diagrams cells: H6. |
| B6   | pass                     | depcruise passes.                                                                               |
| B7   | n/a                      | No dependency added.                                                                            |
| B8   | pass                     | No secret or personal data.                                                                     |
| M1   | pass                     | No new file name in the code commits.                                                           |
| M2   | pass                     | The three subjects match `type(scope): subject`, 56 to 67 characters; G6 for the scopes.        |
| M3   | pass                     | No literal text in code.                                                                        |
| M4   | n/a                      | No skill changed.                                                                               |
| M5   | fail                     | "Unreleased" names the implicit swap; one clause states something not built: H5.                |
| M6   | pass                     | Nothing outside the platform framing.                                                           |
| m1   | n/a                      | No Markdown embed added by the code commits.                                                    |
| m2   | n/a                      | No placeholder README.                                                                          |
| m3   | pass                     | `format:check` passes.                                                                          |

## Notes outside the checklist

- The corrections `5479c48`, `644897e` and `4499247` answer the second-round
  reviews of the design, the mockups and the strategy, but have not been
  reviewed themselves at `5b813be`. During this review, two uncommitted
  third-round reports (mockups and sequence diagrams) and uncommitted changes
  to the design and the analysis state diagram appeared in the main working
  tree; this review assessed `5b813be` only, not them. If they change DR-04,
  the role swap or the answer's screens, the code is to be checked again.
- The implicit swap takes any offer that the participant's camera reads while
  it awaits the answer, its own excepted, as DR-04 says. An offer of another
  device in view, for example a third device inviting someone in the same
  room, would end the handshake with the newcomer and answer that offer
  instead. DR-04 accepts it; M-14 or the error cases of slice 5 (SC-16) may
  show whether it matters.
- After the implicit swap, the participant shows its answer with the roles
  swapped; with no check in time, it offers the swap again and the next swap
  keeps the same direction (the newcomer offers again). Section 3 records
  this until slice 5 gives `sc-15-network-failure-answer-shown`.
- In the Firefox run, the English screens' boxes and heights match Chromium's
  to the pixel, the 641 px document of the swap screen included.
