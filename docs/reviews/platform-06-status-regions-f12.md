# Review: slice 5, the correction of the end-of-slice mockups finding F12, status regions (implementation, mockups)

- Date: 2026-12-28
- Reviewer: subagent, skills `implementation` and `mockups` (reviewer
  checklists)
- Inputs: the change (`change.diff`): `apps/shell/src/screens/status-slots.ts`
  and `status-slots.test.ts` (new), `apps/shell/src/screens/session-screen.tsx`,
  `apps/shell/src/i18n/localization.test.tsx`,
  `packages/core/src/session/session-logic.ts` (`tell`),
  `packages/core/src/session/resync.test.ts`,
  `docs/platform/03-mockups/README.md` (the "Status messages" rule),
  `docs/platform/05-testing/traceability.md`, `CHANGELOG.md`; read against
  `docs/reviews/platform-06-mockups-error-cases.md` (F12),
  `packages/ui-kit/src/status-message.tsx`, the mockups README (sc-17, sc-23,
  sc-28) and `CLAUDE.md`. Every run was made in the frozen copy, in the
  devcontainer images (`qrew-devcontainer:local`, `:browsers`); the repository
  was not touched; every probe and mutation was removed afterwards (the three
  mutated sources compared equal to their backups)
- Verdict: approved with corrections. No blocking finding. F1 is major, F2 to
  F5 minor

Both cases of F12 are closed, as measured in the three engines: (a) dismissing
a message that stays adds no node to any region, the message below keeps its
text node; (b) a second message that stays is told by nodes added to a region
that was in the page, empty. The four regions stay the same four nodes through
every state change probed. Format, types, lint, traceability, the 1135 unit and
integration tests, the 393 adapter tests and the 43 Chromium scenarios pass.
The new tests fail on the old screen code and on the mutations of the
placement, and the core test fails without the `tell()` change.

The `tell()` change (a message that stays replaces the earlier one of its
code) is judged sound: both codes carry a fixed text without values, so a
second copy adds no information, costs a second Dismiss, and would need an
unbounded number of regions; told again alone it gets a new text node in the
same region and keeps the same Dismiss button. It is, however, what makes F1
reachable, and it is covered more weakly than the rest (F2).

The one defect that matters is new with the change: `placeMessages` can leave
a message that stays in no region at all (F1).

## Findings

| ID  | Checklist item                                                 | Severity | Location                                                                                                   | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Proposed correction                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --- | -------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | implementation M2 (announcements), mockups B2, WCAG 4.1.3      | major    | `status-slots.ts`, the `waiting` loop (`KEPT.slice(last + 1).find(free)`)                                  | A message that stays is shown in no region, is not announced and has no Dismiss button, when no region after the last occupied one is free, although an earlier one is. Connected: `actionsDiscarded`, `actionsLost`, `actionsDiscarded`, `actionsLost`, none dismissed: the fourth is dropped (`status` and `kept1` are empty, `kept2` holds the third). Disconnected: `actionsLost`, `actionsDiscarded`, `actionsLost`: the third is dropped. The person then sees one box where two messages are in the state, and the dropped one never appears until the other is dismissed and something re-renders. Found by a random walk over `placeMessages` (20 000 walks, core's `tell` semantics) and reproduced on the screen in Chromium, Firefox and WebKit: last step `shown=["","","DISCARDED",""]`, nothing added to any region, one Dismiss button. The same drop would hit a third code that stays, which nothing guards. | Never drop: when no region after the last is free, take any free region of the kind (order then differs from the order told), or, simpler and it also removes F4 and F5, give each code its own region (`actionsDiscarded` one, `actionsLost` the other, never `status`), so a message that stays never moves and is never without a region. Add a unit test over the sequences above and a property-style test that every message given is placed; tie the number of regions to the codes that stay. |
| F2  | implementation M5                                              | minor    | `packages/core/src/session/resync.test.ts`; `session-logic.ts` `tell()`                                    | The mutant "a message that stays replaces every earlier message that stays, whatever its code" (`!dismissible` in place of `!(dismissible && message.code === code)`) passes the 1135 unit and integration tests and the adapter tests: no core test shows `actionsDiscarded` and `actionsLost` staying together, which is the reason for two regions.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Add a core test: one code told while the other stays leaves both, in the order told; the same code told again leaves one.                                                                                                                                                                                                                                                                                                                                                                             |
| F3  | implementation M8 (docs in step), B2 (each test under its row) | minor    | `docs/platform/05-testing/traceability.md`, section SC-23 (lines 239 and 240), sections SC-28, I-14, DR-03 | Three defects. The Adapter line of SC-23 ends with `))`, and the new Unit line for `status-slots.test.ts` is never closed. `status-slots.test.ts` cites SC-28, DR-03 and I-14 in five titles and is named only under SC-23 (the script reports the three, "reported, not failed"). The new core test "SC-28, DR-03: a second `actionsLost` replaces the first…" is in no row.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Fix the parentheses; name `status-slots.test.ts` with its titles under SC-28, I-14 and DR-03; add the `resync.test.ts` title under SC-28 or DR-03.                                                                                                                                                                                                                                                                                                                                                    |
| F4  | mockups B2 (rule against behaviour), implementation M2         | minor    | `docs/platform/03-mockups/README.md`, "Status messages"; `status-slots.ts` (`free`, `disconnected`)        | The rule now says "Each message stays in the region that first told it … so that every message is announced and dismissing announces nothing". On disconnection a message that stays in `status` moves to `kept1`: its text is added to another region, so it is told again together with "Disconnected from the others" (probe C2, three engines); with two, their order also swaps (`status: D, kept1: L` becomes `kept1: L, kept2: D`). The unit test "once disconnected, a message in the status region goes below" asserts this move. "Every message is announced" also fails in F1. The dismissal part of the rule holds.                                                                                                                                                                                                                                                                                                | Either state the exception in the rule (a message in the first region moves when sc-23-disconnected takes it, and is told again), or remove it with one region per code as in F1, which makes the sentence true as written.                                                                                                                                                                                                                                                                           |
| F5  | implementation M3, WCAG 2.4.3                                  | minor    | `session-screen.tsx` (regions), `session-logic.ts` `tell()`                                                | When the message whose Dismiss button holds the keyboard focus changes region, the button is removed and the focus falls to `body`: measured for the same code told again while the other stays (`status` to `kept2`, new with the `tell()` change) and for a disconnection (`status` to `kept1`, the old code remounted it too). Told again alone, the button and the focus stay.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | One region per code (F1) removes both cases. Otherwise move the focus to the h1 when a focused Dismiss button goes, as a dismissal does.                                                                                                                                                                                                                                                                                                                                                              |

Not findings:

- The `act(...)` warnings in the adapter output ("An update to
  ForwardRef(Button)…", about 400 lines) come from the older test "`%s` stays
  above a newer message…" that presses Dismiss with `userEvent`; the count is
  400 with the old screen code and 399 to 410 with the new one, so it is not
  from this change. No "Too many re-renders", "Cannot update a component" or
  "Maximum update depth" line in any run; `placeMessages` was idempotent on
  every state of the 20 000 walks, so the update during render settles after
  one render.
- `harness-firefox` `@SC-28` timed out once (60 s, `page.evaluate`) when run
  beside `harness-webkit` with 8 workers, then passed 3 of 3 alone (24 s each).
  The config's own comment names this load effect; not attributed to the
  change.
- `slices.md` lists none of these adapter tests, before or after; left as is.

## Evidence

### Checks (frozen copy, devcontainer image)

| Command                                                                                                                | Result                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `npm ci --offline`, `npm run i18n -w @qrew/shell`                                                                      | exit 0                                                                                                                    |
| `npx prettier --check .`                                                                                               | "All matched files use Prettier code style!"                                                                              |
| `npm run typecheck`                                                                                                    | exit 0                                                                                                                    |
| `npm run lint` (oxlint type-aware, depcruise, dependency rules)                                                        | 0 warnings, 0 errors; no dependency violation                                                                             |
| `node scripts/check-traceability.mjs`                                                                                  | exit 0; "Matrix rows: 107; written: 93"; 40 files reported, among them `status-slots.test.ts` for I-14, SC-28, DR-03 (F3) |
| `npx vitest run --coverage --project unit --project integration`                                                       | 52 files, 1135 tests passed; coverage 100 %                                                                               |
| `npx vitest run --project adapter` (browsers image, three engines)                                                     | 60 files, 393 passed, 12 skipped                                                                                          |
| `npx bddgen`, `npx playwright test --project harness-chromium` (all scenarios, axe-core on each screen)                | 43 passed (58 s)                                                                                                          |
| `… --project harness-firefox --project harness-webkit --grep "@SC-12\|@SC-22\|@SC-23\|@SC-24\|@SC-28\|@SC-36\|@SC-37"` | 21 passed, 1 failed: `@SC-28` on Firefox, test timeout 60 s                                                               |
| `… --project harness-firefox --grep "@SC-28" --repeat-each 3 --workers 1`                                              | 3 passed                                                                                                                  |

Not run: `npm run build`'s check scripts (the harness build ran as the e2e web
server), `docs:diagrams:check` (no diagram changed), the `criteria`, `shipped`,
`rules` and `desktop` projects.

### Announcement probe (temporary adapter test, MutationObserver on the four regions, same output in Chromium, Firefox, WebKit)

Each line: what the regions show after the step, in page order (`status`,
`kept1`, `kept2`, `below`), and the regions that received added nodes, which
is what a live region tells. The four regions were the same nodes after every
step, and `console.error` was never called.

| Scenario                           | Step                      | Shown                            | Regions with added nodes                           |
| ---------------------------------- | ------------------------- | -------------------------------- | -------------------------------------------------- |
| F12 (a): kept, ordinary, dismissal | kept told                 | `[D, -, -, -]`                   | `status`                                           |
|                                    | "Chloe joined" told       | `[D, -, -, joined]`              | `below`                                            |
|                                    | D dismissed               | `[-, -, -, joined]`              | none                                               |
|                                    | "Chloe left" told         | `[left, -, -, -]`                | `status`                                           |
| F12 (b): kept, second kept         | D told                    | `[D, -, -, -]`                   | `status`                                           |
|                                    | L told                    | `[D, L, -, -]`                   | `kept1` (in the page, empty before)                |
|                                    | D dismissed               | `[-, L, -, -]`                   | none                                               |
|                                    | L dismissed               | `[-, -, -, -]`                   | none                                               |
| Disconnected, reconnected          | "Chloe joined"            | `[joined, -, -, -]`              | `status`                                           |
|                                    | cut                       | `[Disconnected…, -, -, -]`       | `status`                                           |
|                                    | "Paused until…"           | `[Disconnected…, -, -, Paused…]` | `below`                                            |
|                                    | "Connected … again"       | `[Connected…, -, -, -]`          | `status`                                           |
| Same ordinary message, new id      | "Paused…" id 2, then id 3 | `below` both times               | `below` again (new text node); same id again: none |
| Kept told again alone              | D id 1, then D id 2       | `[D, -, -, -]`                   | `status` again (new text node), one Dismiss button |
| Kept in `status`, then cut (F4)    | cut                       | `[Disconnected…, D, -, -]`       | `status` and `kept1`: D told again                 |
| D, L, D, L, none dismissed (F1)    | D id 3                    | `[-, L, D, -]`                   | `kept2`                                            |
|                                    | L id 4                    | `[-, -, D, -]`                   | none; one Dismiss button; L id 4 nowhere           |
| Cut: L, D, L (F1)                  | L id 3                    | `[Disconnected…, -, D, -]`       | none; L id 3 nowhere                               |

Page order is `status`, the explanation `p` of sc-23, `kept1`, `kept2`,
`below` (JSX order, one column), which matches the README: status, explanation,
messages that stay, messages below.

Focus probe (F5), `document.activeElement` after the re-render, the Dismiss
button focused before: told again alone, `BUTTON[Dismiss message]`; told again
while the other stays, `BODY`; disconnection, `BODY`. Same in the three engines.

### Random walk over `placeMessages` (temporary unit test)

20 000 walks of 8 steps (tell an ordinary message, tell either code that
stays with core's replacement, dismiss, cut, link again). Shortest trace per
violation:

| Check                                                                     | Result                                                                                                                                                  |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Placing again changes nothing                                             | never violated                                                                                                                                          |
| A message present before and after keeps its region, link state unchanged | never violated                                                                                                                                          |
| An ordinary message is never above one that stays                         | never violated                                                                                                                                          |
| `status` unused while disconnected                                        | never violated                                                                                                                                          |
| Every message given has a region                                          | violated: `cut > tell L > tell D > tell L` (F1)                                                                                                         |
| A message keeps its region when the link state changes                    | violated: `tell L > cut` (`status` to `kept1`), `tell o > cut` (`status` to `below`), `tell D > tell L > cut` (`status` to `kept2`, order swapped) (F4) |

### Mutations

Each applied alone, then the file restored; run: the adapter tests of
`apps/shell/src/i18n` (84 over three engines) and the unit tests of
`apps/shell/src/screens`, `resync.test.ts` and `session-logic.test.ts` (53).

| Mutant                                                                                          | Failing tests                                                                                                                                                                                                                                 |
| ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The old `session-screen.tsx` (that file's hunk reversed)                                        | 4 adapter tests in each engine: the two new ones ("dismissing a message that stays moves no text…", "a second message that stays is told in a region already in the page…") and the two updated I-14, SC-23 ones. Confirms the author's claim |
| `placeMessages`: no message keeps its previous region                                           | 2 unit ("a dismissal moves no message…", "a new message after a dismissal…") and the 2 new adapter tests in each engine                                                                                                                       |
| `placeMessages`: a new ordinary message takes `status` although one that stays shows in `kept1` | 1 unit ("a new message after a dismissal…"); adapter 84 pass                                                                                                                                                                                  |
| `placeMessages`: a new message that stays takes the first free region, not one after the last   | 1 unit (the same); adapter 84 pass                                                                                                                                                                                                            |
| `placeMessages`: an ordinary message already below does not stay below                          | 1 unit ("a dismissal moves no message…") and 1 adapter test in each engine                                                                                                                                                                    |
| `session-screen.tsx`: the placement is never stored (`setPlaced` not called)                    | the 2 new adapter tests in each engine                                                                                                                                                                                                        |
| `tell()`: a message that stays does not replace the earlier one of its code                     | 1: `resync.test.ts` "SC-28, DR-03: a second `actionsLost` replaces the first…". Confirms the author's claim                                                                                                                                   |
| **`tell()`: a message that stays replaces every earlier one that stays**                        | **0, also on the full 1135 unit and integration tests** (F2)                                                                                                                                                                                  |

### Checklist items

| Item                                         | Answer        | Note                                                                                                                                             |
| -------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| implementation B1 checks                     | pass          | Table above; one Firefox timeout under load, passed alone                                                                                        |
| B2 tests of the rows                         | pass          | F12 asked for a component test for each case: both exist, cite I-14, SC-28, and fail on the old code. Matrix placement: F3                       |
| B3 no browser API in core, ports             | pass          | `status-slots.ts` is pure; `tell()` uses none; depcruise clean                                                                                   |
| B4 strings in catalogs                       | pass          | No new string                                                                                                                                    |
| B5 dependencies                              | n/a           | None added                                                                                                                                       |
| B6 secrets                                   | pass          | None                                                                                                                                             |
| M1 names and folders                         | pass          | `status-slots.ts` beside its screen; no design name changed                                                                                      |
| M2 screen matches mockup, announcements      | fail          | F1 (a message with no region), F4. Order, texts, `data-screen` and axe-core pass in the 43 scenarios                                             |
| M3 WCAG of UI components                     | fail          | F5 (focus lost when a focused Dismiss button's message moves); no new component                                                                  |
| M4 ADR items                                 | n/a           |                                                                                                                                                  |
| M5 tests fail without the code               | pass, one gap | Seven of eight mutants killed; F2                                                                                                                |
| M6 determinism                               | pass          | No time, sleep or retry in the new tests                                                                                                         |
| M7 commits                                   | n/a           | A diff, no commit                                                                                                                                |
| M8 docs in step                              | fail          | README rule and CHANGELOG updated; traceability defects F3; rule against behaviour F4                                                            |
| M9 scope                                     | pass          | No feature file changed; the `tell()` change is recorded in the README rule and the CHANGELOG, taken under the maintainer's standing instruction |
| M10 manual items                             | n/a           | A screen-reader check of F12 stays a manual item, as the mockups review said ("to confirm with a screen reader")                                 |
| m1 TypeScript rules                          | pass          | Named exports, `readonly`, comments say why                                                                                                      |
| m2 names                                     | pass          | "message that stays", "region"; "kind" in the README where the code says "code", understandable                                                  |
| m3 CI time                                   | n/a           |                                                                                                                                                  |
| mockups B2 no contradiction                  | fail          | F1, F4: the new rule's "every message is announced" and "stays in the region that first told it"                                                 |
| mockups B4 status messages as announcements  | pass          | Rule states what is announced and that dismissing announces nothing; measured true for dismissal                                                 |
| mockups M6 glossary, README and traces agree | pass          |                                                                                                                                                  |
| mockups B1, B3, M1 to M5, m1, m2             | n/a           | No SVG, palette, control or layout changed                                                                                                       |

## Producer's corrections

| ID  | Done                                                                                                                                                                                                                                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | The second option taken: each kind that stays has its own region (`kept1` for `actionsDiscarded`, `kept2` for `actionsLost`) and never uses the status region, so a message that stays always has a region. Adapter tests for the review's sequences, connected and disconnected (the discarded actions first, and the lost actions first), fail on the reviewed code and pass. |
| F2  | The message rule moved to a pure `withMessage` in `view-state.ts`, with a unit test in which `actionsDiscarded` and `actionsLost` stay together; the mutant "replace every message that stays" fails it.                                                                                                                                                                        |
| F3  | The SC-23 lines closed; `status-slots.test.ts`, `view-state.test.ts` and the new `resync.test.ts` test named under SC-28 too, row and section; the two new adapter tests added to SC-28.                                                                                                                                                                                        |
| F4  | Removed by F1: a message that stays no longer moves at a disconnection. The README rule says what holds: one region per kind, another message keeps its region except that a disconnection moves one from the status region below.                                                                                                                                              |
| F5  | Removed by F1 for the Dismiss buttons: an adapter test keeps the focus on the lost actions' Dismiss button when the discarded actions are told again and when the device is disconnected.                                                                                                                                                                                       |

Checks after the corrections: gate ok; unit and integration 1137 pass; adapter `apps/shell` 330 pass, 12 skipped, three engines; `harness-chromium` 43 pass.
