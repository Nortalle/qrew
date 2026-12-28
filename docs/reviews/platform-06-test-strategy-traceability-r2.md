# Review, round 2: traceability corrections after the end-of-slice review of slice 5 (test-strategy)

- Date: 2026-12-28
- Reviewer: subagent, skill `test-strategy`
- Round: 2 (round 1: `review-r1.md`, findings T1 to T8)
- Inputs: the change `change.diff` (9 files: `traceability.md`, `README.md`,
  `slices.md`, `scripts/check-traceability.mjs`, `CHANGELOG.md`, and the test
  titles of `election.test.ts`, `domain/session.test.ts`,
  `replica-encoding.test.ts`, `tests/integration/disconnection.test.ts`) and
  the frozen copy of the repository with it applied; the round-1 report; the
  findings F4, F5, F7, F10 to F13 of
  `docs/reviews/platform-06-test-strategy-error-cases.md`; the `test-strategy`
  skill and `CLAUDE.md`. The files of HEAD were rebuilt from the copy with
  `patch -R` (the matrix is byte for byte the one of round 1).
- Runs, in the devcontainer image (`qrew-devcontainer:local`, after
  `npm ci --offline`), on a working copy of the frozen copy: `prettier --check .`
  passes; `npm run typecheck` passes; `npm run lint` passes;
  `node scripts/check-traceability.mjs` passes (107 rows, 93 written, 70 IDs
  cited by test titles); `vitest run --coverage --project unit --project
integration` passes (53 files, 1137 tests). The adapter and end-to-end
  levels were not run: no file of theirs is in the change.
- Method: the round-1 scripts (`extract.py`, a scanner of the test titles that
  does not use the project's pattern; `verify2.py`, which takes each file's
  real titles out of the list a section gives for it and classes the rest;
  `lossdiff.py`), run on the matrix of HEAD with HEAD's tests and on the
  delivered matrix with the delivered tests; a list of the changed lines (134)
  to split every count between changed and unchanged lines; a comparison of
  the old and the new title pattern with the scanner, title by title; a token
  diff of every changed line; mutations of the matrix run through the old and
  the new script.
- Verdict: changes requested

## Findings

| ID  | Checklist item              | Severity | Location                                                                                                                                                                                                        | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Proposed correction                                                                                                                                                                                                                                                                                                           |
| --- | --------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| U1  | M2, M3 (a test that exists) | major    | `traceability.md` lines 46 (SC-25 row), 51 (SC-30 row), 428 (K5 row), 481 (DR-10 row), 287, 330, 627 (sections SC-25, SC-30, DR-10); `scripts/check-traceability.mjs`                                           | The matrix names `tests/e2e/shipped/reload.spec.ts` seven times, with a title. The change does not hold that file: it is not in `change.diff`, and the frozen copy has no such file. It exists in the maintainer's working tree, untracked, with an uncommitted change of `playwright.config.ts` that adds it to the `shipped` project; it is the correction of F8 (K5 on the shipped build), another batch. Committed as delivered, four rows marked written name a test that the repository lacks, and neither the CHANGELOG entry, the strategy's "End-to-end, shipped" level nor its K5 item says anything of it. The check passes all the same: it does not look whether a file that a cell names exists. These are also the four pairs beyond round 1's 40: the new pattern adds none (the old and the new script list the same 40 pairs on the matrix of HEAD), so "44, since T3 widened the pattern" is not what happened. The title cited is the one of the untracked file (read there, not run).          | Take the seven mentions out of this batch and deliver them with F8's test, its Playwright project line, the strategy's K5 item and shipped level, and its CHANGELOG line, reviewed as that batch; or deliver both batches as one commit. Add to the check: a test file that a cell or a section names with its folder exists. |
| U2  | M3 (exact titles)           | major    | `traceability.md` line 220 (SC-19, `domain/log-point.test.ts` l. 13), line 282 (SC-25, `replica-encoding.test.ts` l. 222), line 267 (SC-24, `qr-handshake.test.ts` l. 1069, `merge-coordinator.test.ts` l. 116) | Four citations that start with an ID, on lines that the change rewrote, are no title of their file. Two are retitled tests (F4's kind): SC-19 cites "… with a later entry epoch, then with a higher number (Catching up)", the test says "… with a later epoch number, …"; SC-25 cites "SC-25, DR-03: a record with MAX_LOG entries and MAX_HISTORY starts decodes, one more fails (P-LOG-03)", the test is "… decodes; one more entry, or one more start, fails". Two are expanded forms (F12's kind): SC-24 cites the `it.each` title of `qr-handshake.test.ts` with "a follower or the leader" for `%s` and an "SC-24:" that only its `describe` has; and the `merge-coordinator.test.ts` title with "(Read a code, Invite someone, an offer opened)" for `(${way})`. Five changed lines (162, 220, 267, 282, 538) lack 14 titles that cite their section's ID (SC-13: 6; SC-24: 5; SC-19, SC-25, DR-02: 1 each, the retitled and expanded ones counted). The other 124 titles found on changed lines are exact. | Correct the two retitled citations now. The two expanded ones go with F12's general rule (see "Left open"), unless the maintainer wants the changed lines clean in this batch.                                                                                                                                                |
| U3  | M3, m4 (T1, the rest)       | minor    | `packages/core/src/session/leadership/election.test.ts` l. 811 and 1119                                                                                                                                         | Two titles still use a lone backtick as an apostrophe, both `it.each` titles: "… in an epoch above that leader`s (P-RESUME-04, P-ORDER-48)" and "… sent in that leader`s epoch above its own, …". Round 1 named both lines. "Every ID title of the repository now has balanced backticks" is therefore not true: 572 of 574 have. The matrix has no line with an odd number of backticks, because it cites these two in an expanded form with a plain apostrophe; cited as written (F12), they would break their line as in round 1. Nothing guards it.                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Correct the two titles. Add the guard that round 1 proposed: the check fails on an ID title, or a matrix line, with an odd number of backticks (the new pattern reads `it.each` titles, so it can).                                                                                                                           |
| U4  | M3 (exact titles), m4       | minor    | The 15 retitled tests; `traceability.md` line 245 (SC-22, `election.test.ts` l. 702) and line 311 (SC-28, `election.test.ts` l. 995)                                                                            | The titles got a typographic apostrophe (’). 192 ID titles of the repository use the plain one ('), 16 the typographic one (these 15 and one older). Two citations of the matrix, on unchanged lines, give these titles with a plain apostrophe and differ from the test by that character only: with a plain apostrophe in the titles (round 1's proposal: the string in double quotes, as its neighbours) both would be exact. A search copied from the matrix does not find the test, and the next writer has to know which titles take which apostrophe.                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Use the plain apostrophe in the 15 titles (and the two of U3), in double-quoted strings; or change the two citations. The first keeps one convention.                                                                                                                                                                         |
| U5  | M2, M3 (T7, the rest)       | minor    | `traceability.md` rows K5 (line 428) and R-15 (line 932)                                                                                                                                                        | The Level cells are corrected (DR-03, I-14, K5, R-15). K5 and R-15 have no section, so the titles of the files added to them are nowhere: K5 (`fake-network.test.ts`, `tests/integration/disconnection.test.ts`), R-15 (`qr-handshake.test.ts`, `transport.contract.ts`, `fake-network.test.ts`). The author reports it and leaves it. F7 asked for each file "with its titles and level".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Maintainer's choice: a short section for each (the criteria and risks tables then link their ID as the others do), or accept that an unlinked row gives files only, and say so above the two tables.                                                                                                                          |
| U6  | m4                          | minor    | `traceability.md`, scenario rows (lines 33 to 37, 43, 46, 51)                                                                                                                                                   | The added files stand each on its own "<br>Level: `file`" at the end of the cell, after the levels already there: 11 cells give "Unit:" twice or more (SC-12: "Unit: … <br>Adapter: … <br>Unit: … <br>Unit: …"), and SC-16's has "Manual: M-10" before two automated levels. The sections have the same order. Correct, but harder to read than one list per level, from the fastest to the slowest.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Merge each added file into its level's list, in the cell and in the section. May wait for the pass of "Left open".                                                                                                                                                                                                            |

## Left open on purpose, for the maintainer

The author stopped the automatic regeneration and reports two things rather
than half-correct them. The counts, from the same script as round 1, whole
matrix, sections `### <ID>` only:

- Cited text that starts with an ID and is no real title: 49 at HEAD, 43 now
  (4 on changed lines, U2; 39 on unchanged lines, in SC-08, SC-09, SC-22 to
  SC-25, SC-28, DR-02, DR-07, DR-10). Most are parameterised titles given
  expanded (F12's general rule: the title as written, its cases as a note);
  the others are retitled tests.
- Real titles that cite a section's ID and that the section's list for their
  file lacks: 140 at HEAD, 131 now, in 30 sections (SC-25: 22, SC-28: 21,
  SC-24: 15, SC-22: 11, SC-23: 8, DR-15: 7, SC-13: 6).

Both need one rule from the maintainer before a pass: does a section list
every title that cites its ID, or the main ones; and is a parameterised title
cited as written with a note. The round-1 method (whole real titles taken out
of the list, then anything left that starts with an ID is an error) can then
become a check, which would also have caught U2.

## Checklist

Only the items that the change touches.

- Blocking: B1 pass (107 rows before and after, the same first cells). B2
  pass: the strategy now says that the check fails and what a title is (T8).
  B3, B4 n/a.
- Major: M2 fail (U1; U5 for the titles of two rows). M3 fail (U1, U2). M4
  pass: no row or section lost a file; 44 pairs added, 40 of them real in this
  change. Others n/a.
- Minor: m4 pass with U3, U4, U6. m1, m2, m3 n/a.

## Round-1 findings

| Finding | State                                                                                                                                                                                                                                                                                                                                                                     |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1      | Corrected in the matrix: no line has an odd number of backticks (HEAD had none either), no file name is glued to its neighbour, and the eight lines that the regeneration had altered are HEAD's again, with hand edits only. 15 titles corrected, two left (U3); the apostrophe chosen leaves two citations one character off (U4); no guard.                            |
| T2      | No longer applies: the lines of DR-10, SC-23 and SC-09 that cite the four tests are unchanged from HEAD (expanded forms, part of "Left open"). Nothing was dropped: no line of HEAD is removed, and every exact title of HEAD's changed sections is still there.                                                                                                          |
| T3      | Corrected. The new pattern reads 575 strings: the 574 ID titles that the independent scanner finds, and `storageContract('SC-25: IndexedDbStorage', …)`, a contract suite's name, which the strategy now counts as a title. Beyond the old pattern: the 17 `it.each` titles of round 1 and that suite name; no string that is not a title. See Evidence for the mutation. |
| T4      | Corrected, the four: SC-25 and DR-03 cite the `session.test.ts` title as written; SC-19's tail is back in its own title; SC-33's has "(ADR-0017)"; K4's is the template as written, its values in a note. The proposed whole-title comparison was not made a check (U2 shows what it would catch).                                                                        |
| T5      | No longer applies: no title stands twice in one list (0, against 23), no file is given on two lines of a section, and the matrix is 275 KB (HEAD 254 KB, round 1 297 KB).                                                                                                                                                                                                 |
| T6      | No longer applies: the inner titles and notes of SC-01, SC-02, SC-21, SC-25, SC-28 and DR-10 are on lines unchanged from HEAD. The only notes that changed are those that became titles (SC-13, SC-19, SC-25, DR-02's "planned with slice 5:").                                                                                                                           |
| T7      | Level cells corrected (DR-03 "Unit; adapter; integration", I-14 "Unit; adapter; E2E", R-15 "Unit; adapter; E2E; manual", K5's text). The titles of K5's and R-15's files: not done, reported (U5).                                                                                                                                                                        |
| T8      | Corrected: the strategy says that the check fails on an unnamed pair, what it reads as a title, and that titles and notes are read by review.                                                                                                                                                                                                                             |

## Earlier findings (end-of-slice review)

| Finding | State                                                                                                                                                                                                                                                      |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F4      | Corrected: "`summary` counts the followers" is gone; SC-24 (line 267) and SC-28 (line 311) cite the real title.                                                                                                                                            |
| F5      | Corrected: DR-09 cites the `describe`'s title and the ADR-0019 test; ADR-0019's row and section name `update.spec.ts` with its title.                                                                                                                      |
| F7      | Corrected for the 40 pairs of this change: each is in its row with its level; the 35 whose ID has a section are in it, with every title of the file that cites the ID, exact; the check holds them. The 4 other pairs are U1; 5 files have no titles (U5). |
| F10     | Corrected: DR-02 cites its two tests as written, without "planned with slice 5:"; DR-08 and ADR-0016 say "Stays planned until M-14's fixtures are recorded".                                                                                               |
| F11     | Corrected: `slices.md` (section 5's list and the closing table), the risks table's introduction, the strategy's sentence on R-15.                                                                                                                          |
| F12     | Open, on purpose: the general rule is for the maintainer (see "Left open"). K4's title is as written with its note.                                                                                                                                        |
| F13     | Corrected.                                                                                                                                                                                                                                                 |

## Evidence

- Counts of `verify2.py`, sections `### <ID>`, HEAD then the change: exact
  titles found 523, then 583 (124 on changed lines); stale citations 49, then
  43; titles repeated in a list 0, then 0; titles of another ID only 5, then 6
  (the new one is DR-09's ADR-0019 title, F5's); files named that do not
  exist under their path: none at HEAD, `tests/e2e/shipped/reload.spec.ts`
  now (the five others reported are base names written without a folder, as
  at HEAD).
- Changed lines: 134, of which 68 are the rows of the two tables (rules, risks) that Prettier widened.
  No line of HEAD is removed. The token diff of each changed line shows only
  the edits listed above: files added to cells, sections' new lines, the F4,
  F5, F10, F11, F13 and T4 texts.
- The pairs. The old script and the new one, on the matrix of HEAD with the
  delivered tests, list the same 40 pairs; the new one exits 1 on them. The
  delivered matrix adds 44 test files to row cells: those 40 and
  `reload.spec.ts` in SC-25, SC-30, K5 and DR-10.
- The pattern. Old pattern 557 matches, new 575, scanner 574 ID titles; every
  scanner title is matched; the one match that the scanner does not call a
  title is the contract suite's name (`indexed-db-storage.test.ts` l. 34,
  passed to `describe` by `storageContract`). The 18 beyond the old pattern:
  `domain/leadership.test.ts` 71, 96; `codec.test.ts` 910;
  `replica-encoding.test.ts` 175; `connectivity.test.ts` 19, 29;
  `group-meeting.test.ts` 543, 740, 808; `merge-coordinator.test.ts` 866, 933,
  975, 1054, 1164, 1237; `mesh-runner.test.ts` 251; `network-split.test.ts`
  715; `indexed-db-storage.test.ts` 34. Pairs of an ID and a file: 257 with
  the old pattern, 259 with the new one and with the scanner; the two new ones
  are SC-20 and SC-28 with `packages/core/src/domain/leadership.test.ts`. The
  pattern takes the first string argument of any call, not only of `it`,
  `describe`, `test` or a contract: an assertion such as
  `toBe('SC-25: …')` in a test file would count as a title. None exists
  today.
- The check fires on a pair that only the new pattern sees.
  `packages/core/src/domain/leadership.test.ts` taken out of SC-20's row and
  section: the new script exits 1, "a test file cites an ID whose row does
  not name it: SC-20: packages/core/src/domain/leadership.test.ts"; the old
  script passes on the same matrix. Also exit 1 with that message: the same
  file out of SC-28's row; `fake-network.test.ts` out of K5's row, and out of
  SC-30's row.
- The check does not fire on U1: it passes on the frozen copy, where
  `tests/e2e/shipped/reload.spec.ts` is named seven times and does not
  exist.
- Backticks: no line of the matrix has an odd number (HEAD: none). Of the 574
  ID titles, two have an odd number: `election.test.ts` l. 811 and 1119.
- The reviewer's scripts and outputs are in `rtr2/rv/` (`verify2.py`,
  `chg.py`, `pat.py`, `lossdiff.py`, `segdiff.txt`, `new2.json`, `old2.json`,
  `pairs-head-*.txt` under `w2/`).

## Producer's corrections

| ID     | Done                                                                                                         |
| ------ | ------------------------------------------------------------------------------------------------------------ |
| U1     | F8 and F9 delivered in the same batch; the check fails when a row names a test file that does not exist.     |
| U2     | The two retitled citations fixed; the two parameterised titles cited as written, with their cases in a note. |
| U3, U4 | Plain apostrophes in double-quoted titles.                                                                   |
| U5     | The README states that a row without a section names its files only.                                         |
| U6     | Left as is (cosmetic): added files are separate "Level: file" items.                                         |
