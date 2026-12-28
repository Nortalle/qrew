# Review, round 3: traceability corrections after the end-of-slice review of slice 5, with the F8 and F9 tests (test-strategy, implementation)

- Date: 2026-12-28
- Reviewer: subagent, skills `test-strategy` and `implementation`
- Round: 3 (round 1: findings T1 to T8; round 2: findings U1 to U6)
- Inputs: the change `change.diff` (12 files: `traceability.md`, `README.md`,
  `slices.md`, `CHANGELOG.md`, `scripts/check-traceability.mjs`,
  `playwright.config.ts`, the new `tests/e2e/shipped/reload.spec.ts`, a new
  test in `tests/integration/disconnection.test.ts`, and the test titles of
  `election.test.ts`, `domain/session.test.ts`, `replica-encoding.test.ts`,
  `disconnection.test.ts`) and the frozen copy of the repository with it
  applied; the reports of rounds 1 and 2; the findings F4, F5 and F7 to F13
  of `docs/reviews/platform-06-test-strategy-error-cases.md`; the
  `test-strategy`, `implementation` and `project-conventions` skills and
  `CLAUDE.md`. The files of HEAD were rebuilt from the copy with `patch -R`.
- Runs, on a working copy of the frozen copy, in the devcontainer image
  (`qrew-devcontainer:local`, after `npm ci --offline`): `prettier --check .`
  passes; `npm run typecheck` passes; `npm run lint` passes;
  `node scripts/check-traceability.mjs` passes (107 rows, 93 written, 70 IDs
  cited by test titles); `vitest run --coverage --project unit --project
integration` passes (53 files, 1138 tests, one more than round 2). In the
  browsers image (`qrew-devcontainer:browsers`, `--ipc=host`, after `bddgen`):
  `playwright test --project shipped` passes three times in a row (4 tests,
  8 s each run), then with `--repeat-each 8` (32 passed); the F8 test alone
  passes 60 times with `--repeat-each 60`. The harness, criteria, rule and
  real-link projects and the adapter level were not run: no file of theirs
  is in the change. Every mutation below was made in the working copy and
  discarded; the working copy ends identical to the frozen copy.
- Method: the scripts of rounds 1 and 2 (`extract.py`, `verify2.py`,
  `chg.py`, `pat.py`) on the delivered matrix and tests, the counts split
  between changed and unchanged lines; mutations of the matrix for the new
  existence check; mutations of the code for the two new tests; the F8 test
  run without its waits, and with probes, to judge the waits and the race.
- Verdict: approved with corrections (4 minor; no blocking or major finding)

## Findings

| ID  | Checklist item                                           | Severity | Location                                                                                                                                                                      | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Proposed correction                                                                                                                                                                                                                                                                                                                                         |
| --- | -------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V1  | test-strategy M1, M2; implementation M8 (docs in step)   | minor    | `docs/platform/05-testing/README.md` line 31 (level "End-to-end, shipped"), lines 352 and 353 (K5); `traceability.md` line 428 (K5, Level cell), line 481 (DR-10, Level cell) | The strategy does not know F8's test. Its K5 item still reads "End-to-end: SC-25 in the harness, with a real reload of the device's frame", and the shipped level's list of "what only the shipped build shows" (K2, K6, DR-09, ADR-0016, the camera, C4) has no saved session resumed after a reload. Round 2 (U1) asked for both with the test. In the matrix, K5's Level cell names the harness, unit and integration only, and DR-10's says "Unit; adapter; integration", while both rows now name `tests/e2e/shipped/reload.spec.ts` (T7's kind). SC-25's and SC-30's cells say "E2E, shipped", which is right.                                                                                                                                                                                                                                                                                                                                                                                                         | K5 item: add "and on the shipped build, a session saved alone resumed after a page reload (composition root, IndexedDB storage, registry)". Shipped level: add "a saved session resumed after a reload (K5, SC-25, DR-10, SC-30)". K5's Level cell: add "E2E, shipped: a reload of the shipped build"; DR-10's: "Unit; adapter; integration; E2E, shipped". |
| V2  | implementation M6 (no flaky test), producer guide item 9 | minor    | `tests/e2e/shipped/reload.spec.ts` lines 32, 37, 48, 52                                                                                                                       | The two waits compare the record with an earlier read ("it changed"), not with what it must hold. `created` is read as soon as the session screen shows, when the save of the creation may still be under way, and `kept` right after the resumed screen shows: if either read comes before its save, the wait passes on that save, not on the action's or on Leave's, and the reload that follows meets the race the waits are there for. It did not happen in 60 probed runs (`created` held the session 60 times, the record after the first wait held the action 60 times, `kept` was unchanged 300 ms later 60 times), so this is a residual risk, not an observed flake; the strategy's policy is to fix a flaky test, never retry it. The waits do keep the test honest: see Evidence.                                                                                                                                                                                                                                | Wait for the content: after the action, until the saved record's session holds one action (for example the record's text contains the action's payload); after Leave, until the record has no `session`. The two earlier reads (`created`, `kept`) then go.                                                                                                 |
| V3  | test-strategy M3 (exact titles)                          | minor    | `traceability.md` line 276 (SC-25, `tests/integration/disconnection.test.ts`)                                                                                                 | The line that received F9's title holds four citations that are no title of the file, unchanged from HEAD. One is a retitled test (F4's kind): "SC-25, K5: two devices, minimum 2, the one that does not lead reloads its page and comes back through a code 40 times, the log and history within their bounds, both reached (P-LOG-05, P-LOG-03)"; the test (l. 498) says "... 40 times, MAX_LOG + 6 actions numbered in one round: each return ends with one session, both connected, the app running, the history at most MAX_HISTORY and the log at most MAX_LOG on both, both bounds reached, the saved record resumable (P-LOG-05, P-LOG-03)". Three are expanded `it.each` titles (F12's kind: l. 443 with "two and three devices ... 500, 2000 or 3500 ms", l. 559 twice with "at most 256" and "more than 256"). Lowered to minor: the author reports the stale citations as open, and these four were among them; the line is now a changed one, which round 2's rule (U2) asked to leave clean of retitled tests. | Cite the title of l. 498 as written now. The three expanded ones go with F12's general rule, as the others of "Left open".                                                                                                                                                                                                                                  |
| V4  | test-strategy B2 (strategy and script agree), m4         | minor    | `docs/platform/05-testing/README.md` lines 296 and 297; `CHANGELOG.md` line 553; `scripts/check-traceability.mjs`                                                             | Three small things. (a) The strategy says "a row without a section (the criteria and the risks) names its files only": K2, K3, K4 and K6 have a section; the rows without one are K1, K5, K7 to K10 and the risks. (b) The CHANGELOG entry of the check does not say that it now fails on a test file named by a path that does not exist. (c) The guard that rounds 1 and 2 proposed is not there: nothing fails on an ID title, or a matrix line, with an odd number of backticks. None exists today (0 of 577 titles, no matrix line), so this is a proposal, not a defect.                                                                                                                                                                                                                                                                                                                                                                                                                                               | (a) "a row without a section (K5 and the other criteria without one, the risks)". (b) Add "and on a test file that a row names by a path that does not exist". (c) Maintainer's choice; three lines in the script.                                                                                                                                          |

## The race that F8's test waits for: worth reporting, not a defect of this batch

`SessionLogic.save` starts the write and does not wait for it
(`this.ports.storage.save(record).catch(ignore)`), and `IndexedDbStorage.save`
opens the database, then writes in a transaction: the screen shows the new
state before the record holds it. Measured in the shipped build, in the
page itself (Chromium, the test machine, 30 actions): the record changes 3
to 10 ms after the click. The test without its two waits, 20 runs: 17 pass,
2 lose the action after the reload, 1 comes back to the session after
Leave.

- What it means for a user. A reload by hand cannot come within 10 ms of a
  tap, so K5 and SC-30 hold as a person lives them. A page that dies within
  that window (a tab discarded or closed, a crash, a phone that is slower
  than the test machine) resumes one save behind: alone, the last action is
  lost with no message; after Leave, the session comes back, alone and
  disconnected. With other participants, the return repairs the log from
  them.
- Why no test saw it before. The harness and the integration tests use
  `MemoryStorage`, whose save is immediate: only the shipped build has the
  window, which is what F8 was about.
- Judgement. A limit of the design that nothing states, not a wrong
  behaviour of this change: DR-10 already accepts that a record "that
  cannot be saved" counts as one that vanished, and says nothing of a save
  that had no time to end. Worth one line to the maintainer, who decides
  between stating it under DR-10 (a reload within the save resumes from the
  save before) and a correction through `architecture-and-adr` (for example
  Leave shown once its record is written). Not to be settled in this batch.

## Left open on purpose, for the maintainer

As in round 2, with this round's counts (same script, sections `### <ID>`):

- Cited text that starts with an ID and is no real title: 49 at HEAD, 43 in
  round 2, 36 now, in 10 sections (SC-24: 7, SC-28: 7, SC-25: 5, SC-08: 4,
  SC-23: 4, DR-10: 3, SC-09: 2, SC-22: 2, DR-02: 1, DR-07: 1); 32 on lines
  unchanged from HEAD and the 4 of V3.
- Real titles that cite a section's ID and that the section's list for
  their file lacks: 140 at HEAD, 131 in round 2, 124 now, in 30 sections
  (SC-25: 21, SC-28: 19, SC-24: 13, SC-22: 10, SC-23: 8, DR-15: 7, SC-13:
  6); 111 on unchanged lines, 13 on changed ones (SC-13: 6, SC-24: 3,
  SC-25: 3, the unexpanded forms of V3's; DR-02: 1).

The author's figures ("about 43 stale, about 131 unlisted") are round 2's;
the batch lowered both. The rule to decide is the same: does a section list
every title that cites its ID; and is a parameterised title cited as
written with its cases in a note (F12). U6 (one list per level in the
scenario cells) waits for the same pass, as the author says.

## Checklist

Only the items that the change touches.

### test-strategy

- Blocking: B1 pass (107 rows, the same first cells). B2 pass with V4 (a).
  B3 pass: the new integration test uses the fake world and its clock; the
  new end-to-end test runs on the shipped build, no port replaced. B4 n/a
  (no new tool).
- Major: M1 pass with V1. M2 pass with V1 (two Level cells). M3 pass with
  V3: every title on a changed line is exact but the four of V3. M4 pass:
  F8's test is in K5's, SC-25's, SC-30's and DR-10's rows, F9's in SC-25's
  and K5's. M6 pass with V2. M10 pass: both tests cite their IDs at the
  start of their titles; `reload.spec.ts` is in `tests/e2e/shipped/`.
- Minor: m4 pass with V4.

### implementation (the two tests)

- Blocking: B1 pass for the checks run (format, types, lint, unit,
  integration, the `shipped` project, the traceability script); the
  `shipped` project is already in CI's Chromium job, so no job is added.
  B2 pass: the two tests assert what their titles say. B3, B4, B5 n/a (no
  production code, string or dependency). B6 pass.
- Major: M5 pass (four mutations, see Evidence). M6 pass with V2: no sleep,
  no retry; the waits poll a condition. M8 pass with V1: `slices.md` has
  the two rows, the CHANGELOG its entry; the strategy lacks its two
  sentences. M9 pass: no feature file changed, no production code.
- Minor: m1 pass (no `any`, no assertion; the comment of `savedRecord` says
  why it names the database and its store).

## Round-2 findings

| Finding | State                                                                                                                                                                                                                                                                                                                                                                                      |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| U1      | Corrected. `tests/e2e/shipped/reload.spec.ts` is in the change, in the `shipped` project, and passes; the seven mentions of the matrix cite its title as written; `slices.md` and the CHANGELOG have it. The check now fails on a row that names a test file by a path that does not exist (see Evidence). Left of it: the strategy's K5 item and shipped level, and two Level cells (V1). |
| U2      | Corrected. SC-19 cites "... with a later epoch number, ..." and SC-25 "... decodes; one more entry, or one more start, fails (P-LOG-03)", as the tests say; the two parameterised titles of SC-24 are as written (`%s`, `(${way})`), each with its cases in a note. No stale citation on the lines that round 2 named. Line 276, changed by this round, brings four older ones (V3).       |
| U3      | Corrected. `election.test.ts` l. 811 and 1119 use a plain apostrophe in a double-quoted string. 0 of the 577 ID titles has an odd number of backticks; no matrix line has. The guard was not added (V4 c).                                                                                                                                                                                 |
| U4      | Corrected. The titles that the change touches use the plain apostrophe; the two citations of lines 245 and 311 are now exact. One title has a typographic apostrophe, older than this batch (`qr-handshake.test.ts` l. 1067), and the matrix cites it with the same character.                                                                                                             |
| U5      | Settled the second way: the strategy says that a row without a section names its files only. Its parenthesis is not exact (V4 a).                                                                                                                                                                                                                                                          |
| U6      | Left as is by the author, cosmetic, to be said in the corrections; agreed, with the pass of "Left open".                                                                                                                                                                                                                                                                                   |

## Earlier findings (end-of-slice review)

| Finding | State                                                                                                                                                                                 |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F4      | Corrected (round 2).                                                                                                                                                                  |
| F5      | Corrected (round 2).                                                                                                                                                                  |
| F7      | Corrected: the 40 pairs of round 2 and the 4 of `reload.spec.ts`; the check holds them. Five files of K5's and R-15's rows have no titles, which the strategy now says (U5).          |
| F8      | Corrected: the test exists, runs in CI's Chromium job with the `shipped` project, and fails when the shipped build does not resume the record or when Leave keeps it. With V1 and V2. |
| F9      | Corrected: an integration test of a reloaded participant that comes back through a follower; it fails when a follower does not pass a returner's request on to its leader.            |
| F10     | Corrected (round 2).                                                                                                                                                                  |
| F11     | Corrected (round 2).                                                                                                                                                                  |
| F12     | Open, on purpose: the general rule is for the maintainer. Done so far: K4, and the two titles of SC-24 (U2), as written with their cases in a note.                                   |
| F13     | Corrected (round 2).                                                                                                                                                                  |

## Evidence

- Counts of `verify2.py`, sections `### <ID>`, round 2 then now: exact
  titles found 583, then 595 (134 on changed lines); stale citations 43,
  then 36; titles repeated in a list 0, then 0; titles of another ID only
  6, then 6; files named by a path that does not exist: 1, then 0. Changed
  lines: 135.
- The title pattern: 578 matches, the 577 ID titles of the independent
  scanner and the contract suite's name (`indexed-db-storage.test.ts`
  l. 34), as in round 2 with the three new titles. Pairs of an ID and a
  file: 263 with the pattern and with the scanner.
- The existence check fires. (e1) `reload.spec.ts` renamed `reloadx.spec.ts`
  in SC-25's row cell: exit 1, "SC-25 names
  tests/e2e/shipped/reloadx.spec.ts, which does not exist", with the two
  messages of the section and of the unnamed pair. (e2) The file itself
  moved away, the matrix as delivered (round 2's U1): exit 1, that message
  for SC-25, SC-30, K5 and DR-10. Restored: exit 0. The check reads the row
  cells, and a file written without its folder is not looked for, as its
  comment says; a section that names another file than its row already
  failed.
- F8's test fails without the code it covers. (A) `main.tsx` without
  `await logic.resumeAfterReload()`, the shipped build rebuilt: the test
  fails at line 41, after the first reload, `data-screen` expected
  "sc-17-session-running", received "sc-32-home". The waits before the
  reload pass in that run, since the record is saved: they do not hide the
  missing resume. (B) `SessionLogic.leave` keeping the session in the
  record: the test fails at line 52, the record unchanged after Leave. (D)
  The test without its two waits, `--repeat-each 20`: 3 fail (2 at line 42,
  the action missing after the reload; 1 at the last line, the session back
  after Leave), 17 pass. So the waits are needed, and they wait for the
  save, not for the behaviour under test: what K5, SC-25 and SC-30 assert
  comes after each reload, on the screen.
- F9's test fails without the code it covers. `MessageRouter.joinRequest`
  no longer forwarding a returner's `JoinRequest` to the leader it follows:
  the new test fails (the list of participants), with six others of the
  unit and integration levels (1131 of 1138 pass). So the return does go
  through Chloe, the follower. The test uses `FakeWorld`, its clock and a
  seed; nothing sleeps.
- The save window: a probe in the page clicks "Add an action" and reads the
  record until it changes, 10 times in each of 3 runs: 3.1 to 9.9 ms
  (median about 5 ms), the probe's own read included.
- The probes of V2, 60 runs: `created` holds a session (60); the record
  after the first wait holds the action (60); `kept` equals the record read
  300 ms later (60); the record after the second wait is
  `{"feedback":true}` (60).
- Apostrophes and backticks: 0 ID title with an odd number of backticks; 1
  ID title with a typographic apostrophe (`qr-handshake.test.ts` l. 1067,
  unchanged); no matrix line with an odd number of backticks.
- The reviewer's scripts and outputs are in `rtr3/rv/` (`verify2.py`,
  `chg.py`, `pat.py`, `new2.json`, `changed.json`, `mut-f8.sh`; the working
  copy `w/`).

## Producer's corrections

| ID                       | Done                                                                                                                                                                                                                                                                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| V1                       | The strategy names F8's test: the K5 item, the "End-to-end, shipped" level, and the Level cells of K5 and DR-10.                                                                                                                                                                                                                                 |
| V2                       | The waits read the record's content: until the saved session names Ana once more than before the action, then until no session is saved after Leave. 10 repeated runs pass.                                                                                                                                                                      |
| V3                       | The retitled SC-25 citation of line 276 is the test's title; its three expanded `it.each` citations stay with F12's rule.                                                                                                                                                                                                                        |
| V4                       | (a) "some criteria, the risks"; (b) the CHANGELOG names the existence check; (c) the odd-backtick guard not added (no title has one today), a proposal for the tools ADR.                                                                                                                                                                        |
| Open, for the maintainer | F12's general rule (every citing title listed, parameterised titles as written with their cases): 36 stale and 124 unlisted citations remain, on lines unchanged from HEAD. The save and clearing of the record are asynchronous: a page that dies within 3 to 10 ms of an action or of Leave resumes one save behind (DR-10 does not state it). |
