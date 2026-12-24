# Review: slice 5 refactoring, step 9, the handshake runner split (implementation)

- Date: 2026-12-24
- Reviewer: subagent, skill `implementation`, with `class-diagrams` for the
  two changed diagrams and `project-conventions`
- Inputs: the uncommitted working tree on top of `05b9fcb`:
  `packages/core/src/session/handshake-runner.ts`, the new folder
  `packages/core/src/session/handshake/` (four modules, two moved test
  files); `docs/platform/04-design/diagrams/class-design-session.puml` and
  `class-design-session-uses.puml` and their SVGs,
  `docs/platform/04-design/README.md`, `to-be-refactoring.md`,
  `docs/platform/05-testing/traceability.md` and `slices.md`, `CHANGELOG.md`
- Verdict: approved with corrections

The code is a move. Of the 62 methods and functions of the old runner, 59
have the same body in the part that now holds them, comments aside and the
version check rewritten; the three others are the facade's dispatch
(`linkOpen`, `linkClosed`, `forget`), whose calls on the ports come in the
old order. Over 600 fuzz runs of my own on seeds that the producer did not
run, every frame sent and the final state are the same before and after; the
producer's 1,200 digests are the same too. 70 pairs of mutants placed at the
same spot on both sides give the same kill result, pair by pair, with the
same failed tests and the same digests. The 91 tests of the two moved files
are the same, imports aside. The corrections are small: what the "As built"
paragraph leaves unsaid about the target (F1), two export lines that nothing
imports (F2), and details of the diagrams and of two sentences (F3 to F6).

## Findings

| ID  | Checklist item                            | Severity | Location                                                                                                                                                  | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Proposed correction                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | ----------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | implementation M8 (docs in step)          | minor    | `to-be-refactoring.md` lines 53 to 62; `class-tobe-session-structure.puml` lines 96 to 98, 130 and 131; `handshake/qr-handshake.ts`                       | The target reads "`QrHandshake` (one flow, a state machine over its screens)", and the to-be structure diagram draws `MessageRouter --> QrHandshake` and `--> ForwardedHandshakes` with no `HandshakeRunner`. "As built (step 9)" gives the facts (the facade stays; the flow keeps its `screen` field; no type changes) but not their status: it does not say that these are two differences from the target, nor whether the state machine is put off to a named step or given up. A reader of the order of work would take the handshake part of step 9 as reaching the target. In the code the screen is still a field that 13 assignments set and 18 comparisons read, spread over `QrHandshake`'s operations, as before. The step 8 paragraph has the form that is missing here ("Where it differs from the target above"). | The maintainer's choice of the status; then say it, for example: "Where it differs from the target above: the facade stays, so the router and the session logic keep one handshake object (the structure diagram draws them to the two parts); `QrHandshake` is not yet a state machine over its screens: its transitions are the assignments of `screen` in its operations, unchanged. The state machine is left for step … / is not planned." |
| F2  | implementation m1, producer guide 15      | minor    | `session/handshake-runner.ts` lines 9 and 10                                                                                                              | The two lines `export type { HandshakeHost } …` and `export type { HandshakeScreen, HandshakeState, Newcomer } …` export four types that nothing imports from this module: `session-logic.ts` and `message-router.ts` import `HandshakeRunner` only, as at `05b9fcb`. Probe in a copy: with both lines deleted, `tsc --noEmit` exits 0 on `packages/core`, `apps/shell` and the root project.                                                                                                                                                                                                                                                                                                                                                                                                                                     | Delete the two lines.                                                                                                                                                                                                                                                                                                                                                                                                                           |
| F3  | class-diagrams M5                         | minor    | `class-design-session.puml`, class `VersionCheck`; `handshake/version-check.ts` line 14                                                                   | The diagram draws `+ {static} OWN_VERSIONS : ProtocolVersions`, public. In the code `OWN_VERSIONS` is a constant of the module that is not exported; the three functions are what the module offers.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Draw it `-`, or leave it out and keep it in the note.                                                                                                                                                                                                                                                                                                                                                                                           |
| F4  | implementation M1 (are the parts minimal) | minor    | `handshake/qr-handshake.ts` lines 114 and 400; `session/handshake-runner.ts` lines 85 to 89; `class-design-session.puml`, `QrHandshake` and its host link | Two things in `QrHandshake`'s interface are wider than it needs. (a) `cancelLinger` became public only so that the facade keeps the old order in `linkClosed` (lingering link, forwarded entry, flow). The first two steps touch separate data: one timer and the map of lingering links; one array, with no call on a port. Mutants D08 and D09, the two other orders, give on both sides the same passing tests and the same 120 digests. (b) `QrHandshake` receives the whole `HandshakeHost` and never calls `merging`, while `ForwardedHandshakes` receives `Pick<HandshakeHost, 'replica' \| 'merging'>`; the diagram draws both parts to the whole `HandshakeHost`.                                                                                                                                                        | The maintainer's choice, since (a) is a reordering, though one that reading and the two mutants show neutral: make `cancelLinger` private and call it first in `QrHandshake.linkClosed`; the facade then passes `linkClosed` to both parts and `QrHandshake` shows one operation less. (b) Type the host of `QrHandshake` as `Omit<HandshakeHost, 'merging'>`, and name the operations used on the two host links of the diagram.               |
| F5  | class-diagrams M2, M5                     | minor    | `class-design-session-uses.puml` lines 15, 58, 59, 77 to 89                                                                                               | The uses diagram is half way. `QrHandshake` is drawn, but only for `..\|> CameraListener`; `ForwardedHandshakes` is not drawn; every use (`Transport`, `Camera`, `WakeLock`, `Clock`, `MeshRunner`, `ForwardedHandshake`, `HandshakeHost`) still leaves from `HandshakeRunner`, which calls none of them, with a note "Through its parts". The composition `HandshakeRunner *-- QrHandshake` has no multiplicity. The label of `HandshakeRunner ..> HandshakeHost` ("changed, feedbackOn, replica") lacks `announce`, `returning`, `merging` and `starting`; that predates this step, but the step edits these lines.                                                                                                                                                                                                             | Either draw the two parts with their own arrows (`QrHandshake`: `Transport`, `Camera`, `WakeLock`, `Clock`, `MeshRunner` send, `HandshakeHost` but `merging`; `ForwardedHandshakes`: `Transport`, `Clock`, `MeshRunner` with the six operations, `ForwardedHandshake`, `HandshakeHost` replica and merging), or keep the facade alone here and say in the note that `QrHandshake` hears the camera. Add `"1"` on both ends; complete the label. |
| F6  | implementation M8                         | minor    | `to-be-refactoring.md` lines 57 and 58; `session/handshake-runner.ts` lines 16 and 17 (class comment)                                                     | "A link event goes to the forwarded handshakes first, then to the QR flow" holds for `linkOpen` only, and there the event stops at the forwarded handshakes when the link is theirs. `linkClosed` first ends the lingering link, which `QrHandshake` holds, then goes to the forwarded handshakes, then to the flow; `linkChecking` and `linkFailed` go to the QR flow alone.                                                                                                                                                                                                                                                                                                                                                                                                                                                     | "`linkOpen` goes to the forwarded handshakes, and to the QR flow only when the link is not theirs; `linkClosed` goes to both; `linkChecking` and `linkFailed` to the QR flow alone."                                                                                                                                                                                                                                                            |

## Checklist results

Items that apply to a refactoring step with no row of its own.

| Item                    | Result (pass, fail, n/a) | Note                                                                                                                                                                                                                                   |
| ----------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| implementation B1       | pass                     | For what I ran, see Measurements. Adapter tests, build and end-to-end tests not run: the diff touches `packages/core/src/session` only, and nothing outside it imports the changed modules.                                            |
| implementation B2       | n/a                      | No new row. The rows keep their tests: the same 91 test cases, see Tests.                                                                                                                                                              |
| implementation B3       | pass                     | No browser API in the four modules; depcruise with the repository's rules: no violation (260 modules, 1,067 dependencies); `check-dependency-rules.mjs` passes inside the gate.                                                        |
| implementation B4       | n/a                      |                                                                                                                                                                                                                                        |
| implementation B5, B6   | pass                     | No dependency added; nothing secret in the diff.                                                                                                                                                                                       |
| implementation M1       | pass                     | With F4, minor. The names are the to-be's; the folder is `session/handshake/`, as the to-be structure diagram's package.                                                                                                               |
| implementation M5       | pass                     | 53 of 70 mutants killed, on both sides alike.                                                                                                                                                                                          |
| implementation M6       | pass                     | The moved tests use the fake world and clock only. See Notes for one test of another file that depends on real time under load.                                                                                                        |
| implementation M7       | n/a                      | Nothing committed yet.                                                                                                                                                                                                                 |
| implementation M8       | fail                     | F1, F6. The matrix and the plan change paths only: with `session/handshake/` put back to `session/`, both files equal their `05b9fcb` text (38 and 13 paths); `check-traceability.mjs` passes; `CHANGELOG.md` has its entry.           |
| implementation M9       | pass                     | No feature file changed; no code beyond the move, F2 aside.                                                                                                                                                                            |
| implementation m1       | fail                     | F2. Otherwise: no `any`, no assertion, no non-null assertion, no `TODO`, named exports, kebab-case files.                                                                                                                              |
| implementation m2       | pass                     |                                                                                                                                                                                                                                        |
| class-diagrams B1       | pass                     | `npm run docs:diagrams:check`: all 32 diagrams compile, SVGs up to date. Both SVGs looked at, as images.                                                                                                                               |
| class-diagrams B2, B3   | pass                     | The facade's box has its 3 derived attributes and 23 operations, as the code; `frame` moved to `QrHandshake`, which realizes `CameraListener`; the fields of the two parts are those of the code.                                      |
| class-diagrams M2, M3   | fail                     | F5 (one composition without multiplicities). In `class-design-session` the compositions have theirs: the facade and its two parts, `QrHandshake` and its flow `0..1` and `ScanGuidance`, `ForwardedHandshakes` and `Forwarded` `0..7`. |
| class-diagrams M5       | fail                     | F3, F5. The README row names the four new elements.                                                                                                                                                                                    |
| class-diagrams M7       | pass                     | The fields that moved are drawn once, on the part that holds them.                                                                                                                                                                     |
| class-diagrams m2       | pass                     | The three new boxes sit under the facade, with their notes beside them. The size of `class-design-session` (7,862 by 7,095 px) is not of this step.                                                                                    |
| project-conventions B1  | pass                     | English throughout.                                                                                                                                                                                                                    |
| project-conventions B2  | pass                     | `session/handshake/` is inside the component's folder; the test files next to their modules.                                                                                                                                           |
| project-conventions B3  | pass                     | See class-diagrams B1.                                                                                                                                                                                                                 |
| project-conventions B5b | pass                     | The modules and the tests cite their scenarios as before.                                                                                                                                                                              |
| project-conventions B6  | pass                     |                                                                                                                                                                                                                                        |
| project-conventions M5  | pass                     | `CHANGELOG.md`, "Changed", one entry.                                                                                                                                                                                                  |
| project-conventions m3  | pass                     | `prettier --check .` passes.                                                                                                                                                                                                           |

## Measurements

All in the devcontainer image. `base` is `git archive` of `05b9fcb`, `after`
a copy of the working tree, both made by me; their code equals the
producer's copies, file by file.

| Check                                                     | base                          | after                                         |
| --------------------------------------------------------- | ----------------------------- | --------------------------------------------- |
| Gate: Prettier, `npm run typecheck`, lint, traceability   | n/a                           | pass ("gate ok")                              |
| `npm run docs:diagrams:check`                             | n/a                           | all 32 diagrams compile, SVGs up to date      |
| depcruise, the repository's rules                         | n/a                           | no violation, 260 modules, 1,067 dependencies |
| Unit and integration suites                               | 48 files, 850 tests, all pass | 48 files, 850 tests, all pass                 |
| Frame digests, seeds 3001 to 3200 (600 runs, new seeds)   | reference, 47 failing runs    | identical, run by run                         |
| The producer's digest files, seeds 1 and 1001, 1,200 runs | reference                     | identical (the files compared)                |
| Coverage of the handshake code, lines                     | 408 of 411                    | 445 of 448                                    |
| Coverage, statements                                      | 459 of 483                    | 499 of 523                                    |
| Coverage, branches                                        | 283 of 310                    | 285 of 312                                    |
| Coverage, functions                                       | 84 of 85                      | 118 of 119                                    |
| Uncovered: lines, statements, branches, functions         | 3, 24, 27, 1                  | 3, 24, 27, 1                                  |
| Mutant pairs (70)                                         | 53 killed, 17 survive         | 53 killed, 17 survive, the same ones          |
| Import cycles in `packages/core/src`, type-only included  | 9                             | 9 (none in `session/handshake`)               |
| Import cycles at run time (ad hoc)                        | 0                             | 0                                             |
| jscpd 4.3.0, production code of `session` and `testing`   | 2 clones                      | 2 clones (none in the handshake code)         |
| jscpd, test code of `session` and `testing`               | 36 clones                     | 36 clones                                     |
| Lines: the handshake code; its two test files             | 1,059; 1,880                  | 1,256 in five modules; 1,880                  |
| tplant: types; members of `HandshakeRunner`               | 107; 71 (27 public)           | 125; 28 (26 public)                           |

The fuzz failures are convergence failures of the harness, present before
this step; the harness never fails its test.

**Coverage.** From the producer's two summaries. The facade is covered in
full (34 statements, 2 branches, 28 functions). The counts of uncovered
lines, statements, branches and functions are the same on both sides; the
totals grow by the facade's 34 statements and by the two new functions of
the version check.

**tplant.** `tplant/after9/src` equals the working tree for the session
code. The facade keeps its public operations but one: `frame`, now on
`QrHandshake`, which listens to the camera itself; nothing else called it.
`forgetUnlinked` differs in how its optional parameter is written. Every
member of the old runner is in exactly one part; `cancelLinger` alone
changed from private to public (F4). `QrHandshake` has 24 public and 32
private members, `ForwardedHandshakes` 7 and 15.

**Cycles and clones.** The 18 more types of the tplant count include those
of step 8's correction; this step adds `QrHandshake` and
`ForwardedHandshakes`. The two parts do not import each other: the one link
between them is the function `selfWhileJoining` that the facade gives to
`ForwardedHandshakes`.

## What could change behaviour, and the run that shows it does not

A script compared each method of the old runner with the method of the same
name in the parts: 59 bodies are the same once comments are removed and
`isCompatible(OWN_VERSIONS, …)`, `whoMustUpdate(OWN_VERSIONS, …)` and
`this.newcomer?.self` are read as `compatible(…)`, `mustUpdate(…)` and
`this.selfWhileJoining()`. The three that differ are the facade's.

- **`linkOpen`.** Old: a forwarded handshake on the link takes it and
  returns; otherwise the flow. New: the same, through the boolean that
  `ForwardedHandshakes.linkOpen` returns. Pairs D01 to D04.
- **`linkClosed`.** Old: the lingering link, the forwarded entry, the flow.
  New: `qr.cancelLinger`, `forwarded.linkClosed`, `qr.linkClosed`, the same
  order. Pairs D05 to D09.
- **`forget`.** Old: stop each forwarded handshake (timers cancelled, links
  closed), cancel the lingering timers, reset the members, cancel the flow.
  New: `forwarded.forget` (stop, then the members), `qr.forget` (the
  lingering timers, then the flow). The reset of the members moved before
  the lingering timers; it is one assignment that neither reads. The calls
  on the clock, the transport, the camera and the wake lock come in the old
  order. Pairs D10 to D12, Q21, W16.
- **Construction.** `QrHandshake` builds its `ScanGuidance`, then listens to
  the camera, as the old constructor did; the listener is now `QrHandshake`
  and not the runner. `ForwardedHandshakes`'s constructor calls nothing.
  Pairs Q01 and Q02.
- **`forgetUnlinked` through the facade.** The facade's parameter is
  optional and passed on as it is, so a call without argument reaches the
  part's default. The session logic calls it both ways. Pairs D14, D15, D26.
- **`offered`.** The facade is not `async`: it returns the part's promise,
  so no extra turn of the microtask queue; the router does not await it.
  Pair D27.
- **`selfWhileJoining`.** Reads `qr.newcomerSelf` at the time of the call,
  as `this.newcomer?.self` did. Pair D13.

## Tests

- The 850 tests have the same full names on both sides; the 67 and 24 tests
  of the two moved files are the same, under their new paths.
- The diff of the two files is 22 import lines, `../` become `../../`;
  nothing else.

## Mutant pairs

70 mutants, each written twice, at the same logical spot of the old runner
and of the facade or the part that now holds it: 27 on the facade's dispatch
(4 on `linkOpen`, 5 on `linkClosed`, 3 on `forget`, 1 on `selfWhileJoining`,
3 on `forgetUnlinked`, 11 on operations passed on), 24 on `QrHandshake` and
the version check, 19 on `ForwardedHandshakes`. Each side runs the unit and
integration suites and 120 fuzz runs with the frame digest.

- **No pair differs in its kill result**: 53 killed on both sides, 17
  survive on both.
- The 53 killed pairs fail the same tests on both sides; 9 of them hang on
  both sides after their 120 digests (D02, D03, D16, D22, D23, D27, Q01,
  Q09, W01; stopped at 300 s).
- All 70 pairs have the same 120 digests on both sides. 22 mutants change at
  least one digest.
- Two pairs, D11 and D14, differed in a first run with ten containers at
  once, by one test of another file that ran out of real time (see Notes);
  run again alone, both sides agree. The first outputs are kept in
  `out/mut-first`.

**Pairs that survive on both sides** (test gaps, there before this step;
"digest" is the number of the 120 fuzz runs that the mutant changes):

| Pair | Mutant                                                                                 | Digest |
| ---- | -------------------------------------------------------------------------------------- | ------ |
| D01  | `linkOpen`: a forwarded link goes on to the QR flow too                                | 0      |
| D04  | `linkOpen`: the QR flow first, then the forwarded handshakes (order)                   | 0      |
| D08  | `linkClosed`: the forwarded entry first, then the lingering link (order)               | 0      |
| D09  | `linkClosed`: the QR flow first, then the lingering link and the forwarded entry       | 0      |
| D12  | `forget`: the QR handshake first, then the forwarded handshakes (order)                | 0      |
| D13  | The newcomer answers no forwarded offer before `Welcome` (`selfWhileJoining` is empty) | 0      |
| D14  | `forgetUnlinked` from outside: the filter is ignored, every unlinked entry goes        | 3      |
| Q02  | Constructor: listens to the camera before the scan guidance exists (order)             | 0      |
| Q04  | `linkClosed`, newcomer: the newcomer is kept                                           | 0      |
| Q05  | `linkClosed`, participant: a link that never opened ends the flow too                  | 0      |
| Q16  | `notOpened`: the checks stay marked as started                                         | 0      |
| Q21  | `forget`: the lingering timers are not cancelled                                       | 0      |
| W02  | `reconcile`: offers during a merge too                                                 | 0      |
| W11  | `endUnlinked`: the entry of a participant that is no member stays                      | 0      |
| W14  | `forgetUnlinked`: forgets the handshakes under way and linked too                      | 18     |
| W16  | `forget`: the members at the last reconcile stay                                       | 0      |
| W17  | `answered`: the timer of a refused handshake is not cancelled                          | 0      |

D01, D04, D08 and D09 are likely equivalent: a link belongs to a forwarded
handshake or to the flow, never to both.

## Notes outside the checklist

- D13 survives on both sides: no test has a newcomer answer a forwarded
  offer before its `Welcome`. That path is now the one link between the two
  parts, and nothing pins it; the callback is run (the facade's functions
  are all covered) but its result decides no assertion. A test for it would
  be worth its lines before step 10.
- D12, Q21 and W16 survive: the order inside `forget`, the lingering timers
  and the members at the last reconcile are seen by no test when a device
  leaves (SC-29). It was so before the split.
- D14 and W14 survive the tests and change 3 and 18 digests: the filter of
  `forgetUnlinked` at a `participant-rejoined` entry is held by the fuzz
  digest only.
- "SC-17, K3: Every participant applies the actions in the leader's order,
  with 8 participants" (`tests/integration/leadership.test.ts`) fails with
  "Test timed out in 5000ms" when the machine is loaded: it failed on one
  side of D11 and of D14 in the first run, and on neither in the second. It
  is the test runner's real timeout, not a sleep in the test; not of this
  step.
- The long note under `HandshakeRunner` in `class-design-session` (the
  screen kept on, `LINK_OPEN_TIMEOUT`, the lingering link) now describes
  what the two parts do; it stays readable where it is, as the notes of the
  leadership facade.
- The untracked `.devcontainer/devcontainer-lock.json`, reported at earlier
  steps, is still in the working tree; it is not part of this step.
- jscpd ran from the image's npm cache, offline; nothing was added to the
  repository. The ad hoc dependency-cruiser rules are those of the step 8
  review.
- The mutant list (`mine/mutants.py`), the method comparison
  (`tools/methods.py`), the digest outputs and every result are in the
  review's scratch folder, `rev9a`.

## Corrections after this review

| Finding     | Producer's action                                                                                                                                                                                                                                                                                                           |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1          | "As built (step 9)" now has a "Where it differs from the target above" part: the facade stays and the router and session logic call it, not the parts; `QrHandshake` is not a state machine over its screens, deferred to the end-of-slice fixes, where the maintainer may also drop it.                                    |
| F2          | The four unused type re-exports leave `handshake-runner.ts`.                                                                                                                                                                                                                                                                |
| F3          | `OWN_VERSIONS` is drawn private.                                                                                                                                                                                                                                                                                            |
| F4          | `cancelLinger` is private again, called first in `QrHandshake.linkClosed`; the facade's `linkClosed` calls the forwarded handshakes, then the QR flow (the reorder that mutants D08 and D09 showed neutral). `QrHandshake` takes `Omit<HandshakeHost, 'merging'>`. Gate, 850 tests and 600 digests (seeds 1–200) unchanged. |
| F5          | `class-design-session-uses` draws `QrHandshake` and `ForwardedHandshakes` with their own uses, the composition with multiplicities, and the full `HandshakeHost` labels per part.                                                                                                                                           |
| F6          | The facade's comment and the to-be say that an opened link goes to the forwarded handshakes first, then to the QR flow, and a closed link to both.                                                                                                                                                                          |
| Tests count | 7 changed import lines in `qr-handshake.test.ts` and 15 in `forwarded-handshake.test.ts`, as the reviewer corrected.                                                                                                                                                                                                        |
