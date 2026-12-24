# Review: slice 5 refactoring, step 6, `Role` and the merge phase as unions (implementation)

- Date: 2026-12-24
- Reviewer: subagent, skill `implementation`, with `class-diagrams` for the
  changed diagram and `project-conventions`
- Inputs: the uncommitted working tree on top of `5f57264`:
  `packages/core/src/session/leadership-runner.ts`,
  `docs/platform/04-design/diagrams/class-design-session.puml` and its SVG,
  `docs/platform/04-design/README.md` (one table row), `CHANGELOG.md`; read
  against `docs/platform/04-design/to-be-refactoring.md`,
  `class-tobe-leadership.puml` and `state-tobe-merge-phase.puml`
- Verdict: approved with corrections

The code changes no behaviour that any measurement below can see. Over 2,100
fuzz runs, every frame sent and the final state are the same before and
after. 90 pairs of mutants placed at the same spot on both sides give the
same kill result, pair by pair. The uncovered statements and branches of the
runner are the same. The compiler now refuses the 16 unguarded reads and
writes that I tried. The corrections are on the documents: the step stops
short of the to-be `MergePhase` and no document says so (F1).

## Findings

| ID  | Checklist item                       | Severity | Location                                                                                                                           | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Proposed correction                                                                                                                                                                                                                                                                                                                                                                                 |
| --- | ------------------------------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | implementation M1, M8                | major    | `to-be-refactoring.md`, Order of work, item 6; `class-tobe-leadership.puml`; `state-tobe-merge-phase.puml`; `leadership-runner.ts` | The to-be `MergePhase` has eight variants (`NoMerge`, `LeaderAwaits`, `ReturnerAwaits`, `FollowerPart`, `Keeping`, `KeptByOwnLeader`, `AwaitsSnapshot`, `InBoth`), each with its `summaries`, `partner` and `timer`. The code has five (`undecided`, `keeping`, `keptByOwnLeader`, `awaitsSnapshot`, `inBoth`): the three undecided states are one variant, no merge is still `Merge \| undefined`, and `summaries`, `partner` and `timer` stay on `Merge`, so a timer or a partner on a phase that has none still compiles. `Candidate` carries `awaited`, which the to-be `Role` and the member table of the to-be document do not have. No document says where step 6 stops; step 7 measures the runner against this target. | No code change. In `to-be-refactoring.md` (its skill, the maintainer's go): say under item 6 that the step gives the decided phases and the role data, and that the split of `undecided`, `NoMerge` and the per-phase `summaries`, `partner` and `timer` come with `MergeCoordinator` in step 8; add `awaited` to `Candidate` in `class-tobe-leadership.puml` and a row for it in the member table. |
| F2  | class-diagrams B1, M3, m2            | minor    | `class-design-session.puml`, `Role` and `MergePhase`                                                                               | The two `<<union>>` boxes list variants as lines such as `candidate {skipped : ParticipantId[0..7], awaited : ParticipantId [0..1]}`: neither a UML attribute nor an enumeration literal, and the braces are UML's place for property modifiers. It is the notation that the review of the to-be diagrams accepted (its F10), so it is consistent, but it is the one place of this diagram that is not standard UML. Nothing joins `MergePhase` to `Merge`: in the SVG they sit about 3,900 px apart, and `Role` is as far from `LeadershipRunner`.                                                                                                                                                                             | Keep the notation, or draw each union as an abstract class with one subclass per variant (`{complete, disjoint}`). In both cases add `Merge "1" *-- "1" MergePhase : phase >` and `LeadershipRunner "1" *-- "1" Role : role >`, which also brings the boxes together.                                                                                                                               |
| F3  | implementation M8 (docs in step)     | minor    | `CHANGELOG.md`, the new entry                                                                                                      | "the members field that no rule read goes": the field was `followers`; the to-be document calls it "the unused followers field". A reader who searches the code history for a `members` field of `Merge` finds none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | "the merge's `followers` field, which no rule read, goes".                                                                                                                                                                                                                                                                                                                                          |
| F4  | implementation m2 (names)            | minor    | `leadership-runner.ts`, `interface Candidate`                                                                                      | `packages/core` now has two types named `Candidate`: this role variant and the exported `Candidate` of `protocol/connection-data.ts`, a design class of the README's table (an ICE candidate). Neither file imports the other, so nothing breaks.                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Leave it until the split (the to-be names the variant `Candidate` too), or name the two interfaces `CandidateRole` and `CatchingUpRole`. The maintainer's choice.                                                                                                                                                                                                                                   |
| F5  | class-diagrams M2 (before this step) | minor    | `class-design-session.puml`, `Role`, `catchingUp {named : ParticipantId[0..8]}`                                                    | `named` leaves this device out (`lead` and `keepBranch` both filter `self`), so it holds 7 members at most. The multiplicity was already `[0..8]` on the runner's field before this step.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `named : ParticipantId[0..7]`.                                                                                                                                                                                                                                                                                                                                                                      |

Checklist answers, items that apply to a refactoring step with no row of its
own: B1 pass for what I ran (see Measurements; adapter tests, build and
end-to-end tests not run: the diff touches one module of `packages/core`
that no adapter imports); B3 pass (no import changed; depcruise: no
violation); B5, B6 pass; M1 fail (F1); M5 pass (45 of 90 mutants killed, on
both sides alike); M6 pass; M8 fail (F1, F3); M9 pass; m1 pass (no `any`, no
assertion, no non-null assertion in the diff; the new comments say why);
m2 see F4. Class diagram: B1 pass with F2 (compiles, SVG up to date); B2, B3
pass; M2 F5; M5 pass (README row and diagram agree); M7 pass (the fields
that moved into `Role` left `LeadershipRunner`; `followers` left `Merge`).

## Measurements

All in copies of the repository, in the devcontainer image: `base` is
`5f57264`, `after` the working tree (checked equal to it, file by file, for
the five files of the diff).

| Check                                                    | base                          | after                                     |
| -------------------------------------------------------- | ----------------------------- | ----------------------------------------- |
| `tsc --noEmit -p packages/core`                          | exit 0                        | exit 0 (also `npm run typecheck`, exit 0) |
| Prettier, whole repository; oxlint type-aware; depcruise | n/a                           | pass; 0 warnings, 0 errors; no violation  |
| `npm run docs:diagrams:check`                            | n/a                           | all 31 diagrams compile, SVGs up to date  |
| Unit and integration suites                              | 44 files, 850 tests, all pass | 44 files, 850 tests, all pass             |
| Fuzz, seeds 1 to 200 (600 runs)                          | 42 failures                   | 42 failures, same seeds                   |
| Fuzz, seeds 201 to 500 (900 runs)                        | 68 failures                   | 68 failures, same seeds                   |
| Fuzz, seeds 1001 to 1200 (600 runs)                      | 37 failures                   | 37 failures, same seeds                   |
| Frame digest of each of those 2,100 runs                 | reference                     | identical, run by run                     |
| Coverage of `leadership-runner.ts`, lines                | 602 of 615 (97.88 %)          | 608 of 621 (97.90 %)                      |
| Coverage, statements                                     | 701 of 744 (94.22 %)          | 708 of 751 (94.27 %)                      |
| Coverage, branches                                       | 555 of 608 (91.28 %)          | 561 of 614 (91.36 %)                      |
| Coverage, functions                                      | 103 of 104 (99.03 %)          | 107 of 108 (99.07 %)                      |
| Mutant pairs (90)                                        | 45 killed, 45 survive         | 45 killed, 45 survive, the same ones      |

The fuzz failures are convergence failures of the harness, present before
this step; the harness never fails its test.

**Frame digest.** The harness only compares failing seeds. I added a tap on
every device's `transport.send` (reloaded devices included) that hashes the
clock, the device, the link and the bytes of every frame, then the final
replica, role, merge and view of each device. One hash per run: the 2,100
hashes are the same on both sides. The digest does see a change: 37 of the 90
mutants change it within 120 runs.

**Coverage.** The 43 uncovered statements and 43 uncovered branch arms are
the same on both sides, line for line once the renamed tests on `role` are
matched (`this.role !== 'catchingUp'` against `role.kind !== 'catchingUp'`).
The four new functions (`decidedFor`, `keepingOf`, `catchingUp`,
`fetchesFrom`) are covered.

**Type safety probes.** A method added to a copy of the deliverable, one
line per probe; `npx tsc --noEmit -p packages/core` gives one error per line
(exit 2), and exit 0 without the method:

| Probe                                                 | Error                                                        |
| ----------------------------------------------------- | ------------------------------------------------------------ |
| `this.role.skipped`, `.awaited`                       | TS2339, does not exist on type `Role` (on `CatchingUp`)      |
| `this.role.source`, `.named`, `.acks`, `.givenUp`     | TS2339, does not exist on type `Role` (on `Candidate`)       |
| `merge.phase.keptLeader`, `.above`, `.keeping`        | TS2339, does not exist on type `MergePhase` (on `undecided`) |
| `merge.phase = { kind: 'undecided', keptLeader }`     | TS2353, unknown property                                     |
| `merge.phase = { kind: 'awaitsSnapshot' }`            | TS2322, `keptLeader`, `above` missing                        |
| `this.role = { kind: 'candidate' }`                   | TS2322, `skipped` missing                                    |
| `this.role = { kind: 'follower', source: undefined }` | TS2353, unknown property                                     |
| `source` read once narrowed to `candidate`            | TS2339                                                       |
| `keptLeader` read once narrowed to `keeping`          | TS2339                                                       |
| `merge.phase.above = …` once narrowed to `inBoth`     | TS2540, read-only                                            |

In `base` every one of these reads compiles. The `followers` field: removed
from the interface in a copy of `base`, `tsc` reports only the five object
literals that set it and the one literal whose type it shaped; no read.

## State kept or dropped, and identity

What the request asked to check, each with the run that shows it.

- **A candidate's `skipped` when `elect()` runs again: kept.** The new
  candidate object takes the previous candidate's set, and the timer's
  closure adds to that same set. Mutant C02 (a new set at each `elect`)
  fails the same 5 tests on both sides, C07 and C08 too. A probe in `after`
  checks, when the election timer fires, that the set it adds to is the
  current role's: 71 firings in the fuzz file alone, never another set.
- **`skipped` and `awaited` when an election ends: dropped.** `base` clears
  them in `settle`; `after` drops the candidate object. A probe in `base`,
  called at the start of `heartbeat`, `elect`, `lead`, `settle`, `epochAck`,
  `entries`, `decide`, `epochStarted` and `caughtUp` (944,473 calls in the
  fuzz file, the whole suite besides), never finds `skipped` or `awaited`
  set outside the candidate role. So `lead()`, which now reads `skipped`
  only from a candidate, reads the same set as before.
- **`named`, `acks`, `givenUp` and `source` when a catching up is replaced**
  (a merge's `keepBranch`, or `lead` again, while catching up): **dropped**,
  as `settle` cleared them. The same probe never finds one of them set
  outside the catching-up role in `base`.
- **The role handed to the catching-up operations is the current one.**
  `acksEnded`, `nextSource`, `requestEntries` and `giveUp` now take the
  role, also from timer closures. A probe in `after` compares it with
  `this.role` at each call, and after the loop of `entries`: 8,554 calls in
  the fuzz file, the whole suite besides, never a stale role. By reading:
  the role changes in `settle`, which cancels the timer, and in `elect`,
  whose every path after the assignment cancels or replaces the timer; and
  each of these operations ends on its call to the next one.
- **Merge phases never overlap in `base`.** The same probe never finds two
  of `keptLeader`, `keeping` and `kept` on one merge, `keptLeader` without
  `above`, or `inBoth` without `keptLeader`: each phase of `after` stands
  for one combination that `base` reaches. `decide` is the only writer and
  returns unless the merge is undecided.
- **`this.merge === merge` still holds.** The `Merge` object is still
  changed in place (`merge.phase = …`); the seven assignments to
  `this.merge` are the same seven. P28 and P18 (identity checks dropped)
  give the same result on both sides. `UNDECIDED`, `LEADER` and `FOLLOWER`
  are shared constants with read-only fields.

## Mutant pairs

90 mutants, each written twice, at the same logical spot of `base` and
`after` (19 on role tests and `settle`, 11 on the candidate, 24 on catching
up, 36 on the merge phase and its readers). Each side runs the unit and
integration suites and 120 fuzz runs with the frame digest.

- **No pair differs in its kill result.** 45 pairs are killed on both
  sides, 45 survive on both.
- 38 of the killed pairs fail the same tests on both sides, with the same
  120 digests. Four more hang in `packages/core/src/session/leadership.test.ts`
  on both sides (R08, P09, P21, P22: a loop that never yields), after the
  same failed tests (23, 32, 48, 32); stopped by hand or at 150 s.
- All 45 surviving pairs have the same 120 digests on both sides.
- **Three killed pairs fail different tests, and R08 differs in 3 digests.**
  Each needs the injected fault to reach a state that `base` can hold and
  `after` cannot; the probes above show that the real code never reaches it.

| Pair | Fault                                          | base           | after           | Why they differ                                                                                                                                          |
| ---- | ---------------------------------------------- | -------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R06  | `settle` does not cancel the timer             | 20 tests fail  | 2 fail (subset) | A timer left over acts in `base` on the fields that `settle` emptied, and declares the device caught up; in `after` on the role object that was dropped. |
| P01  | `undecided()` always true                      | 3 tests fail   | 5 fail          | `decide` runs twice: `base` then holds two phases at once, `after` replaces the first.                                                                   |
| P04  | decided against its branch counts as undecided | 1 test fails   | 4 fail          | The same.                                                                                                                                                |
| R08  | `settle` does not assign the role              | 23 fail, hangs | 23 fail, hangs  | The same tests; 3 of 120 digests differ: `base` still clears the fields, `after` has nothing to clear.                                                   |

R06 is a change of test sensitivity, in one direction: a forgotten timer
cancel is caught by 2 tests instead of 20. It is caught on both sides.

**Pairs that survive on both sides** (test gaps, not blocking for this
step; "digest" is the number of the 120 fuzz runs that the mutant changes):

| Pair | Mutant                                                                         | Digest |
| ---- | ------------------------------------------------------------------------------ | ------ |
| R03  | `mergeSnapshot`: no `settle` to follower                                       | 0      |
| R04  | `follow`: no `settle` to follower                                              | 5      |
| R05  | `caughtUp`: settles as follower, not leader                                    | 117    |
| R07  | `settle`: `gone` not cleared                                                   | 0      |
| R10  | `silenceOf`: the leader disconnects silent members while catching up           | 15     |
| R11  | `leaveOf`: removes leaving members while catching up                           | 0      |
| R12  | `backOf`: candidate test dropped                                               | 0      |
| R13  | `visible`: catching-up guard dropped                                           | 0      |
| R14  | `visible`: a candidate does not elect again                                    | 0      |
| R15  | `epochStarted`: a candidate is not free to follow                              | 0      |
| R16  | `joinRequest`: a catching-up leader does not keep the request aside            | 0      |
| R17  | `meets`: candidate guard dropped                                               | 2      |
| R18  | `follows`: candidate guard dropped                                             | 0      |
| R19  | `follows`: catching-up guard dropped                                           | 0      |
| C01  | `skipped` survives the end of an election                                      | 3      |
| C04  | `elect`: `awaited` read though the timer is gone                               | 0      |
| C05  | `elect`: `awaited` read whatever the previous role                             | 0      |
| C10  | `elect`: a hidden page keeps the timer                                         | 0      |
| C11  | `elect`: `awaited` not reset on the paths that return early                    | 0      |
| U03  | `acksEnded`: `named` not emptied                                               | 0      |
| U07  | `snapshot`: accepted from any sender while catching up                         | 0      |
| U08  | `snapshot`: role test dropped, source test kept (equivalent, see the probes)   | 0      |
| U09  | `entries`: a page accepted from any sender while a source is set               | 0      |
| U14  | `routeChanged`: any member's route change counts                               | 0      |
| U15  | `requestEntries`: no `ENTRIES_WAIT` on a repeat without a timer                | 0      |
| U18  | `keepBranch`: names members that it does not hear                              | 0      |
| U19  | `keepBranch`: names the members in both summaries                              | 1      |
| U20  | `nextSource`: the other branch of the last merge may be a source               | 0      |
| U21  | `nextSource`: a source not heard may be picked                                 | 0      |
| U22  | `acksEnded`: timer not cancelled                                               | 0      |
| U23  | `giveUp`: `source` not cleared (equivalent: `nextSource` sets it)              | 0      |
| P02  | `undecided()`: kept by its own leader counts as undecided                      | 0      |
| P05  | `decide`: kept by its own leader not recorded                                  | 0      |
| P06  | `decide`: in both treated as awaiting the merge `Snapshot`                     | 2      |
| P12  | `epochStarted`: refused without the epoch test on `above`                      | 0      |
| P14  | `epochStarted`: decided against its branch, follows any `EpochStarted`         | 0      |
| P15  | `epochStarted`: in both guarded as against its branch                          | 0      |
| P16  | `epochStarted`: its own leader's epoch ends a merge decided against its branch | 0      |
| P17  | `epochStarted`: in both does not end at the kept leader's epoch                | 2      |
| P18  | `epochStarted`: `this.merge === merge` dropped                                 | 0      |
| P24  | `mergeSnapshot`: epoch test on `above` dropped                                 | 0      |
| P27  | `abandon`: the kept leader's held `EpochStarted` not cleared                   | 0      |
| P28  | `askForMergeSnapshot`: `this.merge !== merge` dropped                          | 0      |
| P31  | `elect`: no election while in both either                                      | 0      |
| P35  | `heartbeat`: partner evidence kept for a decided merge too                     | 0      |

## Notes

- R05 survives because nothing reads the difference between `leader` and
  `follower`: every reader tests `candidate` or `catchingUp`, and `leads()`
  asks the replica. The union keeps two variants that no rule tells apart;
  a point for the checkpoint of step 7, not for this step.
- The survivors on the keptByOwnLeader phase (P02, P05) and on the in-both
  phase (P06, P15, P17, P31) show that no test tells these phases from their
  neighbours. Step 5g changes rules on exactly these phases; tests that pin
  them first would make it safer.
- `fetchesFrom` serves `snapshot` only; `entries` and `routeChanged` write
  the same test inline, since they need the narrowed role afterwards. Fine
  as it is.
- `scripts/check-dependency-rules.mjs` could not be judged in the copies
  (its React sample passes there on `base` too, an effect of the linked
  `node_modules`); oxlint and depcruise ran on the repository itself.
- The untracked `.devcontainer/devcontainer-lock.json`, reported at step 5,
  is still in the working tree; it is not part of this step.
- One extra probe of mine fired in `base` (2,428 times): `keeping` set while
  the role is not yet `catchingUp`. It is the two lines of `keepBranch`
  between recording the phase and `settle`, in the same order on both sides.
- The probes, the mutant list (`mutants.py`), the digest harness and every
  output are in the review's scratch folder, `rev6/mine` and `rev6/out`.

## Corrections after this review

| Finding | Producer's action                                                                                                                                                                                                                                                                                      |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F1      | Item 6 of the order of work in `to-be-refactoring.md` now says where step 6 stops: five phases, no merge still `undefined`, the summaries, the partner and the timer still on the merge, the rest with `MergeCoordinator` at step 8. `awaited` added to the to-be `Candidate` and to the member table. |
| F2      | Notation kept, as for the to-be review's F10; `LeadershipRunner "1" *-- "1" Role` and `Merge "1" *-- "1" MergePhase` added.                                                                                                                                                                            |
| F3      | The CHANGELOG names the `followers` field.                                                                                                                                                                                                                                                             |
| F4      | The role variants are renamed `CandidateRole` and `CatchingUpRole`.                                                                                                                                                                                                                                    |
| F5      | `named : ParticipantId[0..7]`.                                                                                                                                                                                                                                                                         |
| R06     | Noted: the union removes the states in which a forgotten timer cancel showed in 20 tests; the timer moves to `CatchUp` and `Election` at step 8, whose tests cover it again. The 45 pairs that survive on both sides join the end-of-slice test gaps.                                                  |
