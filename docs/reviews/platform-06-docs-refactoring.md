# Review: documentation refactoring, slim matrix and protocol rule IDs (project-conventions, architecture-and-adr, test-strategy)

- Date: 2026-12-22
- Reviewer: subagent, skills `project-conventions`, `architecture-and-adr`,
  `test-strategy` (reviewer checklists)
- Inputs: commits `fda4402` (`docs/platform/05-testing/traceability.md`,
  `scripts/check-traceability.mjs`, `.claude/skills/test-strategy/SKILL.md`,
  `CHANGELOG.md`) and `35166af` (`docs/platform/04-design/message-protocol.md`,
  `.claude/skills/architecture-and-adr/SKILL.md`, `CHANGELOG.md`), each
  compared with its state at `7b74975`; the producer's rule map (old sentence
  to new rule ID, with its list of overlaps); `CLAUDE.md`, the three skills,
  `docs/platform/05-testing/README.md` (Placement and naming),
  `tests/e2e/selection.ts`, the titles of every test file.
- Verdict: approved with corrections

The refactoring had one promise: no meaning changes. It holds. Both documents
were compared mechanically with their previous version, and nothing was lost,
added or reworded beyond what the commits state. The findings are about what
the new structure does not yet protect (F1), about the quality of the rule
IDs before they are cited anywhere (F4, F6, F10), and about smaller gaps. The
section "Overlaps and wording differences" is input for the later protocol
change; none of it is to fix in this deliverable.

## What was verified, and how

### Message protocol (`35166af`)

- **Word sequence outside Ordering.** A script of the reviewer's own strips
  the rule IDs, link targets, list markers and table rules, marks headings,
  and compares the word sequence of the old and new documents outside the
  Ordering section. The only differences: the new introduction paragraph on
  rule IDs; 22 run-in bold labels turned into headings (`**Election.**` to
  `### Election`, the six numbered steps to `### Step n: <label>`); and the
  D-16 paragraph that followed step 6, now `P-DISCARD-04` at the end of
  step 5. Every table (constants, values, byte layout, envelope, messages,
  entries, snapshot, group summary, privacy), the size measurements, Choices
  and the options not taken, Versioning and Privacy are word for word.
- **Ordering.** The old table had 41 rows. The new table has the same 41
  situations, verbatim, in the same order, each citing `P-ORDER-01` to
  `P-ORDER-41` in sequence. Each `P-ORDER-nn` rule is exactly
  `<situation>: <old response>`, word for word; the only change is the first
  letter of the response (see F11).
- **IDs.** 238 definitions, 238 distinct, 32 topics, each numbered from 01
  without a gap, in reading order. Every ID cited in the Ordering table's
  "See also" column is defined.
- **Links.** 123 links before, 127 after: four new ones in the introduction
  and the "See also" column. 34 link targets were refined, link text
  unchanged; each refined target was read against the words that follow it
  ("step 4", "step 1, pairs", "A leader that resumed") and points to the
  right heading. Every `#anchor` of the document resolves; no heading anchor
  is duplicated; every heading anchor of the old document still exists. No
  other file of the repository links to an anchor of this document.
- **Paragraphs without an ID** outside tables: the two introductions, the
  note under Constants, the two size paragraphs, the definition of an entry,
  the introduction of Ordering, and the frame list that belongs to
  `P-CODE-06`. None is a rule left behind.

### Traceability matrix (`fda4402`)

- **Rows.** 135 table rows before and after, in the same order, in the same
  five tables (37 scenarios, 24 mockup states, 10 criteria, 53 rules, 11
  risks). Every ID, name, source, level, status and every cell that did not
  move is identical, character for character. The Mockup states and Risks
  tables are unchanged.
- **Moved content.** For each of the 94 rows that link to a section, a script
  rebuilds the old cells from the section (top-level bullets joined by
  `<br>`, nested bullets by `; `, the `Diagrams:`, `Mockups:` and
  `What is checked:` bullets giving the removed columns) and compares with
  the old row: 94 of 94 identical, character for character. No section is
  unused; no heading is duplicated; every row link resolves to its section.
- **Slim test cells.** In each of the 111 rows with a test cell, the set of
  backticked test files is the same as before; the 45 cells with no note are
  unchanged. Cells keep non-file references (`M-04`, "Format job", "K4, K5
  rows").
- **Prose.** Outside tables and sections, only the introduction changed, to
  describe the layout.

### Checker (`scripts/check-traceability.mjs`)

Run in the devcontainer image on a scratch copy of the repository:

| Experiment                                            | Result                                                                                   |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Baseline                                              | passes: 107 rows, 93 written, 70 IDs cited, 42 pairs reported                            |
| New checker on the old matrix                         | same output, line for line: the 42 pairs predate the change                              |
| Old checker on the old matrix                         | passes: 107, 93, 70                                                                      |
| Old checker on the new matrix                         | fails (17 rows read): the link handling is needed                                        |
| A named file removed from SC-01's cell                | passes, reports a 43rd pair, `SC-01: packages/core/src/domain/session.test.ts`           |
| The only file of DR-06's cell replaced by plain words | passes, reports a 43rd pair (the row is no longer searched for a citing test, as before) |
| SC-01's status set to planned                         | fails: "SC-01 is selected, but its row is not written"                                   |
| SC-02 removed from `WRITTEN`                          | fails: "written with a feature file, but the end-to-end run does not select it"          |
| SC-08 added to `WRITTEN`                              | fails: "SC-08 is selected, but its row is not written"                                   |
| DR-06's titles no longer cite it                      | fails: "DR-06 is written, but no test cites it"                                          |
| A title cites `DR-98`                                 | fails: "a test cites DR-98, which no matrix row has"                                     |
| DR-06's row deleted                                   | fails: "a test cites DR-06, which no matrix row has"                                     |
| A row's ID written without its link                   | passes, same output: both forms are read                                                 |
| `### DR-06` renamed (the row's link now dangles)      | passes, nothing reported (F1)                                                            |
| SC-01's section names another file than its cell      | passes, nothing reported (F1)                                                            |

The checker still fails where it failed before, and the reverse check does
what its comment says. Its two limits are F1 and F2.

### Gate

In the devcontainer image: `npm run format:check` passes;
`npm run docs:diagrams:check` passes (28 diagrams); `npm run lint` and
`npm run typecheck` pass; unit and integration tests pass (43 files, 795
tests); `node scripts/check-traceability.mjs` passes. In the browsers image:
the adapter project passes (60 files, 387 tests, 12 skipped). The end-to-end
run was not executed: no code or feature file changed, and the part of
`npm run e2e` that this deliverable touches, the checker, was run.

## Findings

| ID  | Checklist item                          | Severity | Location                                                                                          | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Proposed correction                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | --------------------------------------- | -------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | test-strategy M3, m4                    | major    | `scripts/check-traceability.mjs`; `traceability.md`, every `### <ID>` section                     | Each test file is now named twice, in the row's cell and in its section, and nothing keeps the two in step: the checker reads the tables only. A section that is renamed or deleted (dangling row link), or that names other files than its row, passes with no message (two experiments above). The refactoring introduced this duplication; today the two agree (verified).                                                                                                                                                                 | In the checker, fail when a linked ID has no `### <ID>` section, when a section has no row, and when the set of backticked test files of a section differs from its row's cell.                                                                                                                                                                                                                                   |
| F2  | test-strategy M2                        | minor    | `scripts/check-traceability.mjs`, `unnamed`                                                       | The reverse check compares full paths, while some rows name a file by its base name. 6 of the 42 reported pairs are false: ADR-0014, DR-11 and R-07 name `camera-scanner.test.ts`; D-14 and R-15 name `web-rtc-transport.test.ts`; ADR-0016 names `connection-data.test.ts`. 36 pairs are real. The commit message and `CHANGELOG.md` say 42.                                                                                                                                                                                                 | Match a cell's bare file name against the base name of the citing file (or write full paths in those six cells, in a later matrix change), and correct the count in `CHANGELOG.md`.                                                                                                                                                                                                                               |
| F3  | test-strategy M10                       | minor    | `docs/platform/05-testing/README.md`, Placement and naming                                        | The strategy describes what the checker fails on, not the new report, nor that it does not fail. The checker's header comment and the skill are the only places that say it.                                                                                                                                                                                                                                                                                                                                                                  | Add one sentence to the strategy: the checker also reports, without failing, each test file that cites an ID whose row does not name it.                                                                                                                                                                                                                                                                          |
| F4  | architecture-and-adr A6 (rule IDs)      | major    | `message-protocol.md`, 27 rules listed in the notes                                               | Splitting at sentence boundaries left 27 rules that do not stand alone: they open with "It", "Its", "That", "Otherwise", "Then", "Without this rule", or are fragments (`P-ELECT-10` "Whose kept leader falls silent, it abandons…", `P-RESUME-03` "Not with a merge under way on the follower…"). An ID is meant to be cited from code, tests and diagrams: `P-RESUME-02` cited alone misses its exception, which is `P-RESUME-03`; `P-CATCH-10` cited alone has no subject. The new convention would freeze this numbering.                 | Before any ID is cited outside the document (none is today, checked by search), regroup without touching a word: a dependent sentence joins the rule it depends on under one ID (`P-RESUME-02` with 03, `P-ELECT-08` with 09 and 10, `P-CODE-03` with 04 and 05, `P-CATCH-02` to 10 by step, and so on), and the topics are renumbered once. Only then does "never renumbered" start to bind (F10).               |
| F5  | architecture-and-adr A6 (rule IDs)      | minor    | `message-protocol.md`, for example `P-RESUME-04`, `P-NEWQR-02`, `P-RELAY-08`, `P-DECIDE-02`       | The introduction says each normative rule has an ID, and the skill sends reasons to "Choices and the options not taken". About a dozen IDs are reasons, consequences or problem statements, not rules: `P-RESUME-04`, `P-NEWQR-02`, `P-RELAY-08`, `P-RELAY-11`, `P-NEVERLEFT-01`, `P-BOTH-01`, `P-DECIDE-02`, `P-PAIR-09`, `P-SUMMARY-10`, `P-MAX-01`, `P-DISCARD-04`, `P-CODE-09`, most of `P-FORK-04`.                                                                                                                                      | Not now (it would move text). In the protocol change: attach each to the rule it explains, or move it to Choices; with F4's regrouping they stop consuming an ID.                                                                                                                                                                                                                                                 |
| F6  | architecture-and-adr A6 (rule IDs)      | minor    | `message-protocol.md`, topics `P-LINK`, `P-LINKS`, `P-KEPT`, `P-KEPTGROUP`                        | Two topic codes differ by one letter and hold one rule each: `P-LINK-01` (the introduction of Linking groups again) and `P-LINKS-01` (step 6). `P-KEPT` (step 4, the kept leader) is a prefix of `P-KEPTGROUP` (a follower of the kept group). A typo or a prefix search lands on the wrong rule.                                                                                                                                                                                                                                             | Rename while it is free, with F4: for example `P-LINK` to `P-SPLIT`, `P-LINKS` to `P-RELINK`, `P-KEPTGROUP` to `P-KEPTFOLLOWER`.                                                                                                                                                                                                                                                                                  |
| F7  | architecture-and-adr A6; conventions m1 | minor    | `message-protocol.md`, rules listed in the notes                                                  | References by position survived the split and now mislead. `P-ORDER-17` ends "the row above applies": it is no longer a row, and the rule above, `P-ORDER-16`, is not the one meant (`P-ORDER-11`, as `P-SUMMARY-14` says); this was already stale in the old table. `P-MEET-01` opens its section with "In every other case", the cases being in the previous section. `P-LINK-01` ends with a colon, followed by a heading. 23 more rules say "as below", "as above", "(below)", "pairs below", "this rule", "the same rule", "Until then". | Not now. In the protocol change, replace each with the rule ID it means; that is what the IDs are for.                                                                                                                                                                                                                                                                                                            |
| F8  | architecture-and-adr A6; conventions M4 | minor    | `.claude/skills/architecture-and-adr/SKILL.md`, new bullet; `message-protocol.md`, Receiver rules | The skill now asks that "a rule is written once, other places cite its ID" and that the ordering table cites rules "rather than repeating them". The table does cite, but the 41 `P-ORDER` rules under it still restate topic rules in full, as do the Messages table's receiver cells. The document does not meet the skill it introduces. Lowered from major: the commit message and `CHANGELOG.md` say that the text follows the table and restates the topic rules, and a faithful refactoring could not do otherwise.                    | Say in the document's Ordering introduction, or in the slice plan, that the restatements are reduced in the protocol change; do it there, using the list below.                                                                                                                                                                                                                                                   |
| F9  | conventions M4                          | minor    | `.claude/skills/architecture-and-adr/SKILL.md`, reviewer checklist                                | The producer guide gained the rule on IDs; the reviewer checklist has no item for it, so a later reviewer has nothing to fail a document on.                                                                                                                                                                                                                                                                                                                                                                                                  | Add an item to the architecture documents list: every rule outside the tables has a unique ID that stands alone; every cited ID exists; no ID changed or was reused since the previous version; no rule is stated twice with different words.                                                                                                                                                                     |
| F10 | conventions section 5 (stable IDs)      | minor    | `message-protocol.md`, introduction; skill bullet                                                 | "An ID is never renumbered or reused" is sound and matches scenario IDs and ADR numbers. It is incomplete: (a) "a removed rule leaves a gap" is silent, while a removed scenario "keeps its ID marked as removed"; a citation of a removed rule then points at nothing; (b) nothing says whether a rule whose meaning changes keeps its ID, nor what a split or a merge of rules does; (c) nothing checks it: uniqueness and "every cited ID exists" are easy to break by hand; (d) it does not say from when it binds.                       | Keep the convention. Add: a removed rule keeps a one-line entry "removed, see `<ID>`"; a rule whose meaning changes keeps its ID and the change is in `CHANGELOG.md`; a split keeps the ID for the first part and adds new numbers; numbers are identifiers, not reading order. Let it bind from the first citation outside the document, after F4 and F6. A small check script can come with the first citation. |
| F11 | test-strategy m4 (readability)          | minor    | `message-protocol.md`, `P-ORDER-10`, `15`, `16`, `22`, `23`, `34`, `39`                           | The rule map says the response's first letter is lowercased after the colon. Seven rules whose response starts with the article "A" keep the capital ("…before its merge `Snapshot`: A participant of the discarded branch keeps…"). Several rules chain two colons ("…: dropped: it follows…").                                                                                                                                                                                                                                              | Lowercase the seven, or leave them for the protocol change that rewrites these rules.                                                                                                                                                                                                                                                                                                                             |
| F12 | test-strategy m4 (readability)          | minor    | `traceability.md`, sections; `message-protocol.md`, Messages table                                | The tables are now readable (widest row 763 characters, from 15,000). The sections keep each file's titles on one line: four lines exceed 2,000 characters, the longest 12,506 (SC-28), which is fine rendered and poor in a diff. `### K7` is the section of the K7 row of the rules table; the K7 row of the criteria table has no link, so `#k7` is ambiguous to a reader. The protocol's Messages table still has 3,487-character rows, the problem the matrix just solved.                                                               | Later: one nested bullet per test title in the long sections; a word in the K7 criteria row pointing to the rules row; the Messages table's receiver cells shortened to rule IDs in the protocol change.                                                                                                                                                                                                          |

## Checklist results

Items that a documentation refactoring can touch; the others are n/a.

| Item                                     | Result (pass, fail, n/a) | Note                                                                               |
| ---------------------------------------- | ------------------------ | ---------------------------------------------------------------------------------- |
| conventions B1 English                   | pass                     |                                                                                    |
| conventions B2 layout                    | pass                     | No file added or moved                                                             |
| conventions B3 diagrams up to date       | pass                     | `docs:diagrams:check`, 28 diagrams                                                 |
| conventions B5a, B5b scenario IDs        | pass                     | No ID changed; rows and citations as before                                        |
| conventions B8 no personal data          | pass                     |                                                                                    |
| conventions M2 commit subjects           | pass                     | `docs(testing): …` 62 characters, `docs(design): …` 66                             |
| conventions M4 skills                    | pass with F8, F9         | Both skills keep their shape                                                       |
| conventions M5 changelog                 | pass with F2             | Both changes listed; sizes and the 238 rules are right, the 42 holds 6 false pairs |
| conventions m1 links resolve             | pass                     | Protocol and matrix anchors all resolve                                            |
| conventions m3 formatting                | pass                     | `format:check`                                                                     |
| architecture B5 no contradiction         | pass                     | No rule changed                                                                    |
| architecture A3 messages                 | pass                     | Messages table unchanged                                                           |
| architecture A6 protocol specified       | pass with F4 to F8       | Nothing lost; the IDs need the regrouping before they are cited                    |
| test-strategy B1 one row per scenario    | pass                     | 37 rows, unchanged                                                                 |
| test-strategy M2 every test listed       | pass with F2             | Unchanged; 36 real pairs remain from the earlier review's F7                       |
| test-strategy M3 columns of item 14      | pass with F1             | Diagrams, mockups and "what is checked" are in the sections, as item 14 now says   |
| test-strategy M4 rules have rows         | pass                     | 53 rows, unchanged                                                                 |
| test-strategy M10 citations, placement   | pass with F3             |                                                                                    |
| test-strategy m4 readable, links resolve | pass with F12            |                                                                                    |

## Notes outside the checklist

### Is the new structure readable?

Yes, clearly better. The protocol's two hardest sections, Epochs and leaders
and Linking groups again, were walls of text; they now have 7 and 16 headings
that name the cases a reader looks for, and the Ordering table fits on a
screen. The matrix went from 991 KB to 175 KB and its tables can be read in
a diff. The rule formatting is of three kinds (plain paragraphs, bullets,
numbered steps with indented continuation paragraphs such as `P-RELAY-02`
under `P-RELAY-01`'s bullet): it follows the old text and is acceptable.
Rule IDs are plain text, not anchors: from the Ordering table a reader
reaches a rule by searching the page.

### The 27 rules that do not stand alone (F4)

`P-CODE-04`, `P-LOG-02`, `P-LOG-03`, `P-ELECT-03`, `P-ELECT-10`,
`P-FORMER-03`, `P-RESUME-03`, `P-RESUME-04`, `P-CATCH-02`, `P-CATCH-03`,
`P-CATCH-05`, `P-CATCH-07`, `P-CATCH-10`, `P-RELAY-08`, `P-PAIR-03`,
`P-PAIR-07`, `P-UNDECIDED-03`, `P-FORK-04`, `P-KEPT-02`, `P-KEPT-05`,
`P-BOTH-03`, `P-BOTH-04`, `P-KEPTGROUP-04`, `P-VANISH-02`, `P-VANISH-03`,
`P-NEWQR-02`, `P-NEWQR-05`. Also dependent through a demonstrative further
in: `P-FOLLOW-04` ("its sender", the `EpochStarted` of `P-FOLLOW-03`),
`P-FOLLOW-06` and `P-FOLLOW-07` ("that `EpochStarted`"), `P-MEET-02` ("that
receives it"), `P-SUMMARY-14` ("it"), `P-RELAY-14` ("The count", that of
`P-RELAY-09`, five rules earlier), `P-KEPTGROUP-04` ("That `Heartbeat`" is
`P-KEPTGROUP-02`'s, not 03's), `P-VANISH-09` ("Until then").

Rules with a reference by position (F7): `P-ENTRY-01`, `P-FOLLOW-07`,
`P-FOLLOW-08`, `P-MEET-01`, `P-FORMER-01`, `P-RESUME-04`, `P-NEVERLEFT-04`,
`P-RELAY-13`, `P-SUMMARY-01`, `02`, `06`, `09`, `11`, `12`, `13`,
`P-PAIR-11`, `P-KEPT-01`, `04`, `05`, `P-BOTH-04`, `P-MAX-04`,
`P-KEPTGROUP-02`, `P-VANISH-03`, `P-VANISH-09`, `P-ORDER-17`. Three links
could have been refined like the others and stayed general: `P-KEPTGROUP-04`
and `P-ORDER-36` (`#epochs-and-leaders`, for "a leader that resumed" and the
member that never left), `P-ORDER-08` and `P-ORDER-28` ("epoch rules").

### Overlaps and wording differences (input for the protocol change)

The producer's eight items are confirmed:

1. `P-ORDER-18` against `P-MEET-03` and the `GroupSeen` row: the Ordering
   rule keeps the older, narrower test ("latest `Heartbeat` still naming
   itself as leader"), without "or its latest `EpochStarted` or
   `GroupSummary` when no `Heartbeat` of it came after".
2. `P-ORDER-26` omits `P-UNDECIDED-03`'s exception (a `Heartbeat` in an epoch
   above the summaries held). It also omits "offers its forwarded
   handshakes" and adds "if the groups still meet".
3. `P-ORDER-17` omits one case of `P-SUMMARY-09` (the partner's `Heartbeat`
   naming another leader or no partner).
4. "No election while decided against its own branch": `P-ELECT-08` to
   `P-ELECT-10` and `P-VANISH-09` (only the latter has "before the kept
   leader holds its record"); `P-FOLLOW-02` is the matching rule for
   following. The same is said again in `P-VANISH-03` and `P-NEWQR-04`
   ("never an election") and in `P-ORDER-11`, `13` and `14`.
5. `P-CODE-10` and `P-CODE-15`: the `#o=` mark, twice.
6. `P-SUMMARY-07` and `P-RESUME-01`: a resumed device's own higher epoch.
7. The merge `EpochStarted` sent again with `to`: `P-BOTH-04`,
   `P-KEPTGROUP-02` and `03`, `P-MAX-04`. It is restated in more places than
   four: also `P-ELECT-09`, `P-VANISH-09`, `P-RESUME-03`, `P-ORDER-13`, `21`,
   `27` and `31`. One difference: `P-MAX-04` answers "a `ResyncRequest` or a
   `JoinRequest`" with no condition on the epoch; `P-BOTH-04` and
   `P-KEPTGROUP-03` answer a `ResyncRequest` "in an epoch below".
8. The Messages table's receiver cells restate topic rules.

Others found:

9. `P-ELECT-10` against `P-VANISH-04` and `05`: `P-ELECT-10` says "a
   follower that still follows its own leader keeps following it";
   `P-VANISH-04` says "still follows and hears its own leader", and
   `P-VANISH-05` makes a follower whose leader is silent too lead alone. The
   Election wording is the wider one.
10. `P-ORDER-22` and `P-PAIR-10` against `P-MEET-01`, `P-MEET-02` and
    `P-PAIR-06`: a leader "drops" another leader's summary that does not name
    it, yet a `GroupSummary` "shows leading" and counts its leader among the
    live leaders, on which the rule of pairs may start a merge
    (`P-SUMMARY-02`: "another leader's `GroupSummary` included"). "Drops" can
    only mean "starts no part of that merge on it"; the two wordings read as
    opposite.
11. `P-ORDER-23` says a follower decides on the two summaries "when they
    name each other"; `P-PAIR-04` has a second kind of pair, a returner that
    leads its group, whose carried summary names no partner.
12. `P-ORDER-19` omits the condition of `P-PAIR-07` and `P-MEET-02` ("once
    that leader's last `Heartbeat` names no partner in `merging`"). It also
    holds rules that no topic rule has, only the `GroupSeen` row: "at once
    even while it catches up", the drop of one that names the leader itself
    or arrives during another merge, and "a device that does not lead drops
    every `GroupSeen`" (the row adds "a leader whose branch was just
    discarded included").
13. So Ordering is not only an index: `P-ORDER-03`, `05`, `09`, `29`, `30`,
    `32`, `38`, `40` and `41` have no topic rule, and are the single home of
    their rule outside the Messages table. A reduction of the restatements
    must keep these.
14. `P-ORDER-11` against `P-VANISH-03` and `06`: "the members whose latest
    `Heartbeat` names it" without "that it still hears"; "above the merge's"
    without `P-VANISH-06`'s "at least two above the higher epoch of the two
    summaries"; "had followed the merge's epoch" for "the merge's
    `EpochStarted`". Its "See also" does not cite `P-VANISH-06`.
15. `P-ORDER-17`'s "the row above applies" (F7): the rule meant is
    `P-ORDER-11`.
16. `P-SUMMARY-07` says the followers end the leadership "at its first
    message in its new epoch"; `P-RESUME-05` "at the leader's first message
    on the new link"; `P-RESUME-02` lists four messages (`P-RESUME-01`), and
    `P-RESUME-03` excludes an `EpochStarted` that names the follower.
17. `P-CATCH-14` and `15` restate `P-KEPT-02` and `03` (the kept leader
    catches up from its own group first and drops the other group's
    `JoinRequest` and `ResyncRequest`); `P-ORDER-20` is a third statement.
18. "No election compares logs across branches": `P-CATCH-04` and
    `P-VANISH-08`; the rule on sources is in `P-CATCH-04`, `P-BOTH-02` and
    `P-VANISH-07`.
19. `P-NEWQR-04` restates `P-VANISH-02` and `03` ("As at the kept leader's
    silence"); `P-BOTH-05` and `P-NEWQR-04` say "above the merge's" where
    `P-VANISH-06` gives the number.
20. The rule of pairs is stated in `P-MEET-02`, `P-PAIR-07` and `08`,
    `P-SUMMARY-11`, `P-ORDER-19` and `P-ORDER-25`; "a follower keeps the
    other leader's summary aside" in `P-MEET-04`, `P-PAIR-05`,
    `P-UNDECIDED-02`, `P-ORDER-22` and `23`.
21. "An `EpochStarted` of the followed epoch number from another leader
    means two groups meet": `P-FOLLOW-08`, `P-MEET-01`, `P-ORDER-28`; the
    exception for the sender of an `EpochStarted` kept aside is in
    `P-FOLLOW-05` and inside `P-MEET-01`.
22. The `JOIN_RETRY` `ResyncRequest` of a device without its merge
    `Snapshot`: `P-KEPT-07`, `P-BOTH-04`, `P-ELECT-09`, `P-VANISH-09`,
    `P-ORDER-10` and `13`.
23. Smaller pairs: `P-RELAY-07` and `P-ORDER-35`; `P-RELAY-12` and
    `P-ORDER-39`; `P-PAIR-11` and `P-ORDER-24` ("once the groups still meet"
    against "when"); `P-MAX-06` and `P-VANISH-01`; `P-KEPT-01`'s parenthesis
    and `P-BOTH-02`; `P-SUMMARY-14` and the end of `P-ORDER-17`;
    `P-ORDER-08` omits `P-FOLLOW-04`'s limit of one `Entries` page;
    `P-ORDER-36` omits `P-NEVERLEFT-02`'s "Not for a member that sent
    `Leave`".

### The checker beyond this change

The reverse check looks one way. The other way, a row that names a test file
in which no title cites the row's ID, is not looked at: 9 pairs today (SC-14
and SC-16 with `camera-scanner.test.ts`; SC-19, SC-20, K4 and DR-03 with
`fake-network.test.ts`; SC-29 with `adr-0012-test-app-list.spec.ts`; DR-05
with `camera-scanner.test.ts`; DR-15 with `network-split.test.ts`). They
predate this change. A written row whose cell names no test file is not
searched for a citing test (the strategy says so); a status that is neither
"planned" nor "written" is not reported.
