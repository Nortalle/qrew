# Review: slice 5 refactoring, step 5, the pure leadership and merge rules in the domain (implementation)

- Date: 2026-12-24
- Reviewer: subagent, skill `implementation`, with `test-strategy`,
  `class-diagrams`, `sequence-diagrams` and `project-conventions`
- Inputs: the uncommitted working tree on top of `336f13e`:
  `packages/core/src/domain/{branches,leadership,epoch,group-summary}.ts` and
  their tests (`group-summary.test.ts` is new),
  `packages/core/src/session/leadership-runner.ts`, the diagrams
  `class-design-domain-values`, `class-tobe-session-structure`,
  `sequence-failover` and `sequence-network-split`,
  `docs/platform/04-design/README.md`, `to-be-refactoring.md`,
  `docs/platform/05-testing/traceability.md`, `CHANGELOG.md`
- Verdict: approved with corrections

The step does what the order of work asks and changes no behaviour that any
of the measurements below can see: 87 pairs of corresponding mutants give the
same result on both sides, test by test; the fuzz harness fails on the same
seeds; the uncovered statements and branches of the leadership runner are
the same. The corrections concern the new tables, which leave four real
cases of the moved rules unpinned, and a few places where the documents
lag.

## Findings

| ID  | Checklist item                      | Severity | Location                                                                                                                      | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Proposed correction                                                                                                                                                                                                                                                    |
| --- | ----------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | implementation M5; to-be "tables"   | major    | `packages/core/src/domain/branches.test.ts`, `SC-28: Branches.decide`                                                         | The table has no row for two cases of `decide`, and the domain tests pass with the rule broken in each. (a) The leader of the branch decided against: with `kept.leader.equals(self)` replaced by `own.leader.equals(self)` (mutant M21), every domain test passes; only the session tests catch it, by hanging. (b) A device that its own leader's summary does not list but the other's does: with the lead-alone test reduced to `!lists(own, self)` (M13), every test of the repository passes. | Add the rows: Dan, leader of the group decided against, gives `decidedAgainst` with Ana as kept leader; a device absent from its own leader's summary and listed in the other's gives `inBoth` when the other is kept, and `followKeptOwnLeader` when its own is kept. |
| F2  | implementation M5                   | minor    | `packages/core/src/domain/group-summary.test.ts`, the `sameGroup` table                                                       | "another last sequence number" is only a higher one (4 against 5): with `===` replaced by `>=` on `lastSequence` (M50), every test of the repository passes.                                                                                                                                                                                                                                                                                                                                        | Add a row with a lower last sequence number (4 against 3).                                                                                                                                                                                                             |
| F3  | implementation M5, B2 (asserts)     | minor    | `packages/core/src/domain/branches.test.ts`, `SC-28: Branches.partner`                                                        | (a) No row gives two summaries that both pair: `find` replaced by `findLast` (M09) passes every test. (b) The row "never its own" passes without the `one !== own` guard (M01 passes every test): a summary that names no partner never pairs with itself anyway, so the title claims what the row does not show. The guard only matters for a summary whose `to` is its own leader, which the class diagram forbids (`{not leader}`).                                                              | (a) Add a row with two summaries naming the leader, the first expected. (b) Make the row real (own summary naming its own leader, if the codec lets one through) or drop the row and say in the doc comment why the guard stays.                                       |
| F4  | implementation M1, M8               | minor    | `docs/platform/04-design/to-be-refactoring.md`, Structure; `class-tobe-session-structure.puml`; `state-tobe-merge-phase.puml` | The Structure paragraph still says that `Branches` "gains `decide`, the pairing and outcome of today's `decide`", and the member table says "pairing and outcome move to Branches.decide"; the code and both class diagrams now have `partner` for the pairing and `decide` for the outcome. The to-be diagrams name the `MergeOutcome` variants `LeadAlone`, `KeepOwnBranch`, ..., the code and `class-design-domain-values` name the kinds `leadAlone`, `keepOwnBranch`, ...                      | Name `partner` in the Structure paragraph and in the `decide` row of the member table; use one spelling of the kinds in the to-be diagrams and the code.                                                                                                               |
| F5  | implementation M8 (maintainer's go) | minor    | `docs/platform/04-design/to-be-refactoring.md`, Order of work, item 5                                                         | The deliverable changes the agreed order of work: `History` leaves step 5 for step 5g. The reason holds (see the notes), and the change is stated openly in the document, hence minor; but it is a change to a design agreed with the maintainer, made inside a refactoring step.                                                                                                                                                                                                                   | Show the maintainer this sentence as a design change of its own when presenting the step, and commit it only with their go.                                                                                                                                            |
| F6  | class-diagrams M2                   | minor    | `docs/platform/04-design/diagrams/class-design-domain-values.puml`, `Leadership.prefers`                                      | `prefers(..., members : Participant[1..8])`: `LeadershipRunner.hold` passes an empty list when the device has no replica (`this.host.replica()?.session.members ?? []`), and the function accepts it.                                                                                                                                                                                                                                                                                               | `members : Participant[0..8]`.                                                                                                                                                                                                                                         |
| F7  | implementation M8 (docs in step)    | minor    | `docs/platform/05-testing/slices.md`, lines 441 and 926                                                                       | Both lines still give the tests of `leadership.test.ts` under `chooseLeader`, which no longer exists; the matrix handles it ("written in slice 4 as `chooseLeader`"), the slice plan does not.                                                                                                                                                                                                                                                                                                      | Add the same words to the two lines, or name `rank`.                                                                                                                                                                                                                   |
| F8  | project-conventions section 8       | minor    | working tree, `.devcontainer/devcontainer-lock.json` (untracked)                                                              | An untracked file that is not part of this step sits in the working tree.                                                                                                                                                                                                                                                                                                                                                                                                                           | Keep it out of this step's commit.                                                                                                                                                                                                                                     |

## Measurements

All in copies of the repository, in the devcontainer image; `base` is
`336f13e` (checked equal to `git archive HEAD` for `packages`, `tests` and
`docs`), `after` the working tree.

| Check                                                                    | base                                           | after                                           |
| ------------------------------------------------------------------------ | ---------------------------------------------- | ----------------------------------------------- |
| Format, type check, lint, `check-traceability.mjs`                       | n/a                                            | pass                                            |
| `docs:diagrams:check`                                                    | n/a                                            | pass, 31 diagrams                               |
| Unit and integration suites                                              | 811 tests in 43 files, all pass                | 845 tests in 44 files, all pass                 |
| Repository coverage threshold (domain and protocol, branches 100 %)      | pass, 100 %                                    | pass, 100 %                                     |
| Production coverage of `packages/core/src`, statements                   | 2925/3019, 96.88 %                             | 2935/3029, 96.89 %                              |
| branches                                                                 | 1979/2095, 94.46 %                             | 1985/2101, 94.47 %                              |
| functions                                                                | 662/666, 99.39 %                               | 669/673, 99.40 %                                |
| lines                                                                    | 2485/2503, 99.28 %                             | 2494/2512, 99.28 %                              |
| `leadership-runner.ts`, uncovered statements, branches, functions, lines | 43, 53, 1, 13                                  | 43, 53, 1, 13                                   |
| Fuzz, seeds 1 to 200, sizes 3, 4, 5                                      | 42 failures of 600                             | 42 failures of 600, the same seeds and classes  |
| Fuzz, seeds 201 to 600, sizes 3, 4, 5                                    | 94 failures of 1200                            | 94 failures of 1200, the same seeds and classes |
| 87 mutant pairs, whole suites (tests common to both sides)               | 39 detected, 22 hang, 26 survive (the control) | the same for each pair, the same failing tests  |

The lint was run with the repository's `node_modules` mounted read-only at
its usual place: with the linked `node_modules` of the shared `runin.sh`,
`check-dependency-rules.mjs` misses its `core-not-react` sample, in the copy
only.

### Mutant pairs

Each pair is the same fault on both sides: in HEAD's `leadership-runner.ts`
(the old `decide` and its pairing, `hold`, `elect`, `nextSource`, `higher`,
`lists`, `sameGroup`; `chooseLeader` in the domain), and in the moved code
(`Branches.partner`, `Branches.decide`, `Leadership.prefers`,
`Leadership.rank`, `Leadership.longestSource`, `Epoch.max`, `lists`,
`sameGroup`). Eight more pairs break what stays in the runner around the
calls: the three terms of the source's eligibility, now one predicate, and
the two terms of the ranking's. A run that does not end within its limit
(120 s, then 45 s; the suites take under 10 s) counts as a hang, on both
sides alike.

- Pairing (M01 to M09), outcome (M10 to M34), higher epoch (M35 to M38),
  `lists` (M39 to M43), `sameGroup` (M44 to M52), held epoch (M53 to M65),
  ranking (M66 to M70), source (M71 to M78), runner call sites (M79 to M86),
  and a control with no change (M00).
- On the tests that exist on both sides, all 87 pairs agree: the same
  status, and for the 39 detected pairs the same list of failing tests.
- 17 mutants that every test survived at HEAD are now detected by the new
  domain tests: M02, M04, M05 (pairing), M26 to M29 (outsiders), M32 (never
  in both), M38 (the tie of the higher epoch), M44, M45 (`sameGroup`), M55,
  M57, M58, M59, M62, M64 (held epoch).
- Survivors of every test after the step, the control aside: M01, M09, M13,
  M17, M50 (see below), and M80, M81, M82, which are in the runner and
  survive at HEAD too (see the notes).

### The domain tests on their own

The 78 mutants of the moved domain functions, run against
`packages/core/src/domain` only: 72 detected, 6 survive.

| Mutant | Fault                                                                | Verdict                                                       |
| ------ | -------------------------------------------------------------------- | ------------------------------------------------------------- |
| M01    | `partner`: its own summary no longer excluded                        | equivalent while `to` is never the leader; F3 (b)             |
| M09    | `partner`: the last match instead of the first                       | F3 (a)                                                        |
| M13    | `decide`: leads alone when its own summary does not list it          | F1 (b)                                                        |
| M17    | `decide`: `chooseKeptBranch` with its arguments swapped              | equivalent: the choice is symmetric but for two equal leaders |
| M21    | `decide`: keeps as leader when it leads its own summary, kept or not | F1 (a)                                                        |
| M50    | `sameGroup`: last sequence number at least, for equal                | F2                                                            |

## Checklist results

| Item                         | Result (pass, fail, n/a) | Note                                                                                                                                               |
| ---------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| implementation B1            | pass                     | Format, diagrams, type check, lint, unit and integration; adapter, build and end-to-end not run, the step touching neither the UI nor an adapter   |
| implementation B2            | pass                     | New tests cite SC-19, SC-20, SC-21, SC-28; the matrix lists them and `check-traceability.mjs` passes                                               |
| implementation B3            | pass                     | The domain imports the domain only (dependency-cruiser); the new functions take no time and no randomness                                          |
| implementation B4, B5, B6    | pass                     | No string, no dependency, no personal data                                                                                                         |
| implementation M1            | fail                     | F4                                                                                                                                                 |
| implementation M2, M3, M4    | n/a                      |                                                                                                                                                    |
| implementation M5            | fail                     | F1, F2, F3; 72 of 78 domain mutants detected by the domain tests alone                                                                             |
| implementation M6            | pass                     |                                                                                                                                                    |
| implementation M7            | n/a                      | Not committed yet                                                                                                                                  |
| implementation M8            | fail                     | F5, F7; README, matrix and `CHANGELOG.md` are in step                                                                                              |
| implementation M9            | pass                     | No feature file changed; no code beyond the step: the runner loses 20 statements and 28 branches, the domain gains them                            |
| implementation M10           | n/a                      |                                                                                                                                                    |
| implementation m1            | pass                     | No `any`, no assertion; the new types are `readonly`                                                                                               |
| implementation m2            | pass                     |                                                                                                                                                    |
| implementation m3            | pass                     | Suites under 10 s                                                                                                                                  |
| test-strategy B3             | pass                     | The new tests are pure: no port, no fake, no clock                                                                                                 |
| test-strategy M3, M10        | pass                     | Unit tests beside their modules; IDs at the start of the titles                                                                                    |
| test-strategy M9 (coverage)  | pass                     | Domain branches at 100 %                                                                                                                           |
| class-diagrams B1            | pass                     | Both class diagrams rendered and read                                                                                                              |
| class-diagrams B2, B3        | pass                     |                                                                                                                                                    |
| class-diagrams M2            | fail                     | F6                                                                                                                                                 |
| class-diagrams M5            | fail                     | F4, for the to-be diagram and its document                                                                                                         |
| class-diagrams M8            | pass                     | `StartedEpoch`, `Acknowledgement` and `MergeOutcome` are immutable; the rules are in domain services                                               |
| class-diagrams m1, m2        | pass                     | The notes give each rule; `lists` and `sameGroup` drawn as operations of `GroupSummary`, with a note that they are functions beside the type       |
| sequence-diagrams B1 to B4   | pass                     | Both rendered and read; only the call to the domain changes, `rank(members, eligible)` with its ranked reply, from the session logic to the domain |
| sequence-diagrams M1 to M5   | pass                     | Unchanged but for the call's name                                                                                                                  |
| sequence-diagrams m1, m2     | pass                     |                                                                                                                                                    |
| project-conventions B1 to B8 | pass                     | B3 by `docs:diagrams:check`                                                                                                                        |
| project-conventions M1, M5   | pass                     | `CHANGELOG.md` updated under "Changed"                                                                                                             |
| project-conventions M2       | n/a                      | Not committed yet                                                                                                                                  |
| project-conventions m1, m3   | pass                     |                                                                                                                                                    |

## Notes outside the checklist

- **Scope against the order of work and the Structure section.** Delivered:
  `Branches.decide` returning a `MergeOutcome` union, with the pairing as
  `Branches.partner`; `Leadership.rank` in place of `chooseLeader`,
  `Leadership.prefers` and `Leadership.longestSource`; `higher` as
  `Epoch.max`, as the member table asks; `lists` and `sameGroup` beside
  `GroupSummary`; a table of cases for each. Nothing else moved: the
  effects of each outcome, the eligibility predicates (heard, given up,
  outsiders, can lead, skipped) and `keepBranch` stay in the runner, which
  is right for a step that moves pure rules only. Splitting the pairing from
  the outcome is a sound reading of "the pairing and outcome of today's
  `decide`": the runner cancels the merge timer between the two.
- **`History` left for step 5g.** `Session` holds today the epoch history
  and the base's last action as two fields, and computes the members that
  left from its log. A `History` value that holds the three would either
  store the members that left, which is rule L3 (kept when entries are cut),
  or wrap two fields with no rule of its own to test. Its content is decided
  by L2 and L3, so building it with them avoids shaping it twice, and step 5
  stays free of any rule change. The deferral is sound; F5 only asks that
  the maintainer see it as the design change it is.
- **Runner gaps that this step neither creates nor closes.** Three pairs in
  the source's eligibility survive every test on both sides: unheard
  members not excluded (M80), outsiders not excluded (M81), only outsiders
  as sources (M82). No test shows that the other branch of the last merge
  followed is never a source (Catching up). With the predicate now passed to
  `Leadership.longestSource`, a runner test of that rule is a candidate for
  the test split of step 8 or for step 5g.
- **`Leadership.prefers` and a sender that is no member.** The moved rule
  keeps the as-is quirk that a sender absent from the members ranks before
  every member (`findIndex` gives -1), and now says so in its comment, in
  the class diagram's note and in two rows of its table. It is pinned, not
  changed, which is right for this step; whether it is the rule wanted is a
  question for the protocol in step 5g.
- **Hangs.** 22 pairs end in a run that never finishes, on both sides: a
  wrong merge decision or ranking makes a session test loop for ever. They
  count as detected, but they give no failing-test list to compare; the
  domain tests now catch all of them but M21 in under a second.
- Scratch material: `/tmp/claude-1000/s/198089657497/scratchpad/rev5r`
  (`tools/gen.py` for the mutants, `out/compare.txt` for the table of
  pairs, `out/base` and `out/after` for the suites, coverage and fuzz logs,
  `png` for the rendered diagrams).

## Corrections after this review

Written by the producer after the review; checked by tool runs, not reviewed again.

| Finding | Correction                                                                                                                                                                                                                                   | Evidence                                                          |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| F1      | The `Branches.decide` table gains the leader decided against, and a device absent from its own summary, listed in the kept one (`inBoth`) and in the other while its own is kept (`followKeptOwnLeader`).                                    | Against the domain tests alone, M21 fails 1 test and M13 fails 2. |
| F2      | The `sameGroup` table tries a lower last sequence number too.                                                                                                                                                                                | M50 fails 1 test.                                                 |
| F3      | (a) A row with two summaries that name the leader: the first pairs. (b) The row is renamed "none from its own summary alone": the guard `one !== own` stays as today's code has it, and M01 stays equivalent while `to` is never the leader. | M09 fails 1 test.                                                 |
| F4      | `to-be-refactoring.md` names `partner` then `decide`, in the Structure paragraph and the member table; the to-be diagrams spell the `MergeOutcome` kinds in camelCase (the merge phases keep their state names).                             | `docs:diagrams:check` passes.                                     |
| F5      | Left for the maintainer: the deferral of `History` to step 5g is shown with the step.                                                                                                                                                        | —                                                                 |
| F6      | `prefers`' members are `Participant[0..8]`.                                                                                                                                                                                                  | `docs:diagrams:check` passes.                                     |
| F7      | `slices.md` names `chooseLeader` "(now `Leadership.rank`)" in both rows.                                                                                                                                                                     | `prettier --check` passes.                                        |
| F8      | The untracked `.devcontainer/devcontainer-lock.json` stays out of the commit.                                                                                                                                                                | `git status` after the commit.                                    |

After the corrections: `gate ok`; 850 unit and integration tests pass.
