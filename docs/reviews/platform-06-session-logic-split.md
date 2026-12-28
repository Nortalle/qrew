# Review: slice 5 refactoring, step 9, the session logic's wiring, view and connectivity (implementation)

- Date: 2026-12-24
- Reviewer: subagent, skill `implementation`, with `class-diagrams` for the
  changed diagram and `project-conventions`
- Inputs: the uncommitted working tree on top of `21c8847`:
  `packages/core/src/session/session-logic.ts` and the three new modules
  `wiring.ts`, `view-projection.ts` and `connectivity.ts`;
  `docs/platform/04-design/diagrams/class-design-session.puml` and its SVG,
  `docs/platform/04-design/README.md`, `to-be-refactoring.md`, `CHANGELOG.md`
- Verdict: approved with corrections

The code is a move with no change of behaviour that I could find. Of the 44
methods and functions of the old `session-logic.ts`, 33 have the same body
where they now are, comments aside; the 11 others are the ones that read or
write the disconnected state, the constructor's wiring and `show`, read
line by line below. Over 600 fuzz runs of my own on seeds that the producer
did not run, every frame sent and the final state are the same before and
after; the producer's 1,200 digests are the same too. 104 pairs of mutants
placed at the same spot on both sides give the same kill result, pair by
pair, with the same failed tests and the same digests. The 850 unit and
integration tests have the same names and pass on both sides; 54 end-to-end
tests (harness in Chromium, desktop, shipped build) pass on the working
tree. The corrections are all minor: sentences of the diagrams and of the
README that still give `SessionLogic` what `wire` now does (F1), what "As
built" leaves unsaid about the target (F2), three exported types that the
diagram does not draw (F3), one comment and two names (F4, F5), and two
small unit tests that the split now makes cheap (F6).

## Findings

| ID  | Checklist item                            | Severity | Location                                                                                                                                                | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Proposed correction                                                                                                                                                                                                                                                                                                                                                                                                   |
| --- | ----------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | implementation M8, class-diagrams M5      | minor    | `class-design-session.puml` lines 47 to 49 (note of `SessionLogic`); `class-design-session-uses.puml` lines 130 and 131; `04-design/README.md` line 419 | Three texts still give `SessionLogic` what `wire` now does. The note reads "It gives each runner its host. It passes the mesh runner's routeChanged on to the pipeline's (DR-03) and to the leadership runner's": the hosts are built in `wiring.ts`, and `routeChanged` goes from the mesh runner's host to the two runners inside `wire` (lines 57 to 60) without reaching `SessionLogic`. The uses diagram, not changed by this step, says the same in its note and does not draw `Wiring`. The README row gained the three names and two kinds ("application, utilities"), but its description is the old one: it still says that the session logic "gives each runner its host" and says nothing of what `Connectivity`, `Wiring` and `ViewProjection` are.         | Reword the two notes ("the wiring gives each runner its host, which passes on to the session logic's hooks"; the `routeChanged` sentence moves to `Wiring`'s note). In the README row, give each new element its kind and one clause (connectivity: SC-23, SC-24; wiring; view projection), or a row of their own.                                                                                                    |
| F2  | implementation M8 (docs in step)          | minor    | `to-be-refactoring.md` lines 53 to 60; `class-tobe-session-structure.puml` lines 70 to 79                                                               | "Where it differs from the target above" lists the status messages, `Numbering` and `mergeWait`. Two more differences are in the code and not in the list. (a) The target draws `wire(ports) : SessionParts` and `viewOf(parts) : ViewState`; as built, `wire(ports, offerPrefix, hooks) : Runners` takes a `SessionHooks` record of 12 operations through which the runners call back into `SessionLogic`, and `viewOf` takes a `ViewInput` of 7 fields: the session logic still holds the replica, the app, the record and the status messages, and the hosts still reach it. (b) The target draws `Connectivity <<value>>`; as built it is a mutable object (`cutOff`, `leadsAlone`, `connected`) that asks the mesh runner through a function given at construction. | Add both to the "differs" sentence, in one line each, as F1 of the handshake review did for the facade.                                                                                                                                                                                                                                                                                                               |
| F3  | class-diagrams M2, M5 (design classes)    | minor    | `class-design-session.puml` lines 78 to 115 and 1415 to 1417; `wiring.ts` lines 17 and 26; `view-projection.ts` line 8                                  | `Runners`, `SessionHooks` and `ViewInput` are exported types of the code; the diagram names them only inside signatures and notes. `SessionHooks` is the interface between the wiring and the session logic (12 operations), of the same standing as the five hosts, which are all drawn with their operations. `Wiring` builds the five runners, and no `create` dependency leaves it: the five compositions from `SessionLogic` are still true (it holds them) but nothing in the drawing says who builds them, except the note. `Connectivity` is drawn without its constructor and its `isHeard` function, when `MessageRouter` beside it has its constructor.                                                                                                       | Draw `SessionHooks` as an interface with its operations and `SessionLogic` behind it (it provides them), `Runners` and `ViewInput` as records or in the notes with their fields; add `Wiring ..> MeshRunner : create` and the four others, or one line of the note per runner; add `+ Connectivity(isHeard : (ParticipantId) : boolean)`.                                                                             |
| F4  | implementation m1 (comments say why)      | minor    | `session-logic.ts` lines 313 to 315                                                                                                                     | The old comment was one sentence, "Before the group of one numbers anything: its disconnections then tell nothing (SC-23)". The split put its first half in the doc comment of `silent` and left the second half alone above the `if`: "Its disconnections then tell nothing (SC-23)." No longer says whose, nor when.                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Keep the sentence whole above the `if`, and let the doc comment say what `silent` is: "A member went silent (mesh runner): the device may be cut off; the leadership runner is told."                                                                                                                                                                                                                                 |
| F5  | implementation m2 (names)                 | minor    | `connectivity.ts` lines 44 and 49; `session-logic.ts` lines 215, 374, 400 and 406                                                                       | Two names of `Connectivity` read as something else at the call site. `if (leads) this.connectivity.leadsAlone()` is called whenever this device becomes leader, alone or not; "alone" is the guard inside. `this.connectivity.connected()` is a command (both flags down) that reads as a question, next to the getter `disconnected`.                                                                                                                                                                                                                                                                                                                                                                                                                                   | `leads()` (or `becameLeader()`), with the guard as it is; `reconnect()` or `clear()` for the command. If the names change, the diagram follows.                                                                                                                                                                                                                                                                       |
| F6  | implementation M5, producer guide 4 and 9 | minor    | `view-projection.ts`, `connectivity.ts` (no test file)                                                                                                  | Both new modules are covered in full (16 and 18 statements, 25 and 13 branches) but only through `SessionLogic`'s tests, and five of the mutants that survive on both sides sit in them: V02 (the others are shown connected while this device is disconnected), K07 and K08 (each half of `hearsAgain`'s last line), K12 (`leadsAlone` when not cut off, which the fuzz digest alone sees) and K15 (`connected` leaves `ownEpoch` up). These gaps were there before the step. What the step changes is their price: `viewOf` is a pure function and `Connectivity` a class with one function to fake, so a table of cases for each closes the five without a session.                                                                                                   | The maintainer's call, since the to-be keeps the black-box tests as the net: add `view-projection.test.ts` (the four branches, the participants while disconnected) and `connectivity.test.ts` (`hearsNoMember` and `hearsAgain` over leader heard or not, a member heard or not, own epoch or not; `leadsAlone` before and after `cutOff`; `connected`), citing SC-23, SC-24 and SC-28. Or record the choice not to. |

## Checklist results

Items that apply to a refactoring step with no row of its own.

| Item                    | Result (pass, fail, n/a) | Note                                                                                                                                                                                                                                        |
| ----------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| implementation B1       | pass                     | For what I ran, see Measurements. Adapter tests and the Firefox, WebKit, criteria and rules end-to-end projects not run; the harness in Chromium, the desktop and the shipped projects pass (54 tests).                                     |
| implementation B2       | n/a                      | No new row. The 850 tests have the same full names on both sides.                                                                                                                                                                           |
| implementation B3       | pass                     | No browser API in the three modules; depcruise with the repository's rules: no violation (263 modules, 1,088 dependencies); `check-dependency-rules.mjs` passes inside the gate.                                                            |
| implementation B4       | n/a                      |                                                                                                                                                                                                                                             |
| implementation B5, B6   | pass                     | No dependency added; nothing secret in the diff.                                                                                                                                                                                            |
| implementation M1       | pass                     | The names are the to-be's: `wiring`, `view projection`, `Connectivity`, in the component's folder. `SessionHooks` holds 12 operations, each used by a host (`replica` by five, `app` and `keep` by two, the others by one): none to remove. |
| implementation M5       | pass                     | 91 of 104 mutants killed, on both sides alike. With F6.                                                                                                                                                                                     |
| implementation M6       | pass                     | No test changed. See Notes for the two tests that depend on real time under load.                                                                                                                                                           |
| implementation M7       | n/a                      | Nothing committed yet.                                                                                                                                                                                                                      |
| implementation M8       | fail                     | F1, F2. `CHANGELOG.md` has its entry; the matrix and the plan name no path that moved (`check-traceability.mjs` passes).                                                                                                                    |
| implementation M9       | pass                     | No feature file changed; no code beyond the move.                                                                                                                                                                                           |
| implementation m1       | fail                     | F4. Otherwise: no `any`, no assertion, no non-null assertion, no `TODO`, named exports, kebab-case files, one responsibility per module. `tsc` accepts the readonly fields assigned by destructuring in the constructor (gate).             |
| implementation m2       | fail                     | F5.                                                                                                                                                                                                                                         |
| class-diagrams B1       | pass                     | `npm run docs:diagrams:check`: all 32 diagrams compile, SVGs up to date. The SVG looked at as images: whole, and the region of `SessionLogic` and the three new boxes.                                                                      |
| class-diagrams B2, B3   | pass                     | `Connectivity`'s two fields, derived `disconnected` and five operations, `wire` and `viewOf` are those of the code, with their signatures.                                                                                                  |
| class-diagrams M2, M3   | pass                     | `SessionLogic "1" *-- "1" Connectivity`; the two dependencies are named `wire` and `viewOf`. With F3 for what is not drawn.                                                                                                                 |
| class-diagrams M5       | fail                     | F1, F3.                                                                                                                                                                                                                                     |
| class-diagrams M7       | pass                     | The disconnected state is drawn once, on `Connectivity`; it was on no box before.                                                                                                                                                           |
| class-diagrams m1       | pass                     | The three notes say what the boxes cannot: the order of construction, "no effect", what ends an epoch of its own.                                                                                                                           |
| class-diagrams m2       | pass                     | The three boxes sit in a row under `SessionLogic`, between `StateListener` and `Creating`, no new crossing. The diagram grows from 7,862 to 9,069 px wide.                                                                                  |
| project-conventions B1  | pass                     | English throughout.                                                                                                                                                                                                                         |
| project-conventions B2  | pass                     | The three modules are in `packages/core/src/session/`.                                                                                                                                                                                      |
| project-conventions B3  | pass                     | See class-diagrams B1.                                                                                                                                                                                                                      |
| project-conventions B5b | pass                     | The modules cite SC-23, SC-24, SC-28, SC-29 and DR-05 where the old code did.                                                                                                                                                               |
| project-conventions B6  | pass                     |                                                                                                                                                                                                                                             |
| project-conventions M5  | pass                     | `CHANGELOG.md`, "Changed", one entry.                                                                                                                                                                                                       |
| project-conventions m3  | pass                     | `prettier --check .` passes.                                                                                                                                                                                                                |

## Measurements

All in the devcontainer image. `base` is the producer's copy of `21c8847`,
`after` a copy of the working tree made by me; for `packages/`, `after`
equals the producer's copy `after9c`, file by file, and `base` differs from
the working tree by the four files of the step only.

| Check                                                        | base                          | after                                         |
| ------------------------------------------------------------ | ----------------------------- | --------------------------------------------- |
| Gate: Prettier, `npm run typecheck`, lint, traceability      | n/a                           | pass ("gate ok")                              |
| `npm run docs:diagrams:check`                                | n/a                           | all 32 diagrams compile, SVGs up to date      |
| depcruise, the repository's rules                            | n/a                           | no violation, 263 modules, 1,088 dependencies |
| Unit and integration suites                                  | 48 files, 850 tests, all pass | 48 files, 850 tests, all pass                 |
| End-to-end: `harness-chromium`, `desktop`, `shipped`         | not run                       | 54 passed (43, 8, 3), 100 s                   |
| Frame digests, seeds 5001 to 5200 (600 runs, new seeds)      | reference, 38 failing runs    | identical, run by run                         |
| The producer's digest files, seeds 1 and 1001, 1,200 runs    | reference                     | identical (the files compared)                |
| Coverage of the session logic's code, lines                  | 245 of 245                    | 263 of 263                                    |
| Coverage, statements                                         | 296 of 300                    | 314 of 318                                    |
| Coverage, branches                                           | 142 of 152                    | 142 of 152                                    |
| Coverage, functions                                          | 95 of 96                      | 116 of 117                                    |
| Uncovered, whole run: lines, statements, branches, functions | 19, 94, 117, 4                | 19, 94, 117, 4                                |
| Mutant pairs (104)                                           | 91 killed, 13 survive         | 91 killed, 13 survive, the same ones          |
| Import cycles in `packages/core/src`, type-only included     | 9                             | 9 (none through the three modules)            |
| Import cycles at run time (ad hoc)                           | 0                             | 0                                             |
| jscpd 4.3.0, production code of `session` and `testing`      | 2 clones                      | 2 clones (none in the four modules)           |
| Lines: `session-logic.ts`; with the three new modules        | 602                           | 513; 750 (105, 79 and 53 more)                |
| tplant 3.1.3: types of `session`; members of `SessionLogic`  | 125; 61 (24 public)           | 129; 59 (24 public)                           |

The fuzz failures are convergence failures of the harness, present before
this step; the harness never fails its test.

**Coverage.** From the producer's two summaries. The three new modules are
covered in full: `wiring.ts` 41 statements, 10 branches, 30 functions;
`view-projection.ts` 16, 25, 4; `connectivity.ts` 18, 13, 9. The 4
statements, 10 branches and 1 function not covered stay in
`session-logic.ts`. The totals grow by the 18 statements and 21 functions
of the hooks' double hop and of `Connectivity`'s operations.

**tplant.** Four types more: `Connectivity`, `Runners`, `SessionHooks`,
`ViewInput`. `SessionLogic` keeps its 24 public members, name and signature;
it loses `disconnected`, `ownEpoch`, `hearsNoMember` and `hearsAgain` and
gains `connectivity` and `silent`. It still holds the five runners as
fields, each used (the router 2 times, the pipeline 3, the leadership
runner 5, the mesh runner 13, the handshake runner 24).

## What could change behaviour, and the run that shows it does not

A script compared each method of the old `session-logic.ts` with the method
of the same name in the four modules: 33 bodies are the same once comments
are removed. The 11 that differ, and the constructor:

- **Construction order.** `wire` builds the mesh runner first (its
  constructor draws 4 random bytes for the first message identifier and
  sets the heartbeat timer), then the handshake runner (`QrHandshake` builds
  its `ScanGuidance` and listens to the camera), the pipeline, the
  leadership runner and the router: the old order. `SessionLogic` then
  builds `Connectivity`, whose constructor calls nothing, and listens to the
  transport, then to the visibility, as before. The calls on the ports come
  in the old order. Pairs C01 (a draw before the mesh runner: killed, all
  120 digests change, on both sides) and C03.
- **No hook before `connectivity` exists.** No runner's constructor calls
  its host: the mesh runner's only keeps it and sets a timer; the others
  keep theirs. In the old code a hook run during construction would have
  met `this.handshake` or `this.leadership` still unset, so the property
  held before and holds now; `connectivity` is one more field under it,
  read by `silent`, `received`, `keep`, `merged`, `proposeAction`, `resume`,
  all reached only after `transport.listen`. The hosts in `wire` read the
  `let` variables `handshake`, `pipeline` and `leadership` under the same
  condition.
- **`hearsNoMember`, the replica read.** The old method read
  `this.current`. Now: `silent` and `resume` pass `this.current`; `resume`
  assigns it two lines above. `keep` passes its parameter `replica`, after
  `this.current = replica`: the same object. `hearsAgain(this.current)` in
  `received` is evaluated after `router.route` returned true, `&&` being
  lazy, so it sees the replica that the message left, as before; inside,
  `hearsNoMember(replica)` gets the same one. Pairs K01 to K04, K19 to K24,
  K27.
- **`leadsAlone`.** Old: `if (this.disconnected && leads) this.ownEpoch = true`.
  New: `if (leads) this.connectivity.leadsAlone()`, with
  `if (this.cut) this.ownEpoch = true` inside: the same conjunction. Pairs
  K12 to K14.
- **`connected`.** The three places that put both flags down (`leave`,
  `reconnected`, the admitted newcomer in `keep`) call it; `cutOff` raises
  `cut` and `SessionLogic.cutOff` still drops the messages that cannot be
  dismissed. Pairs K10, K11, K15 to K18.
- **`silent`.** The mesh host's old body, moved to a method: the cut, then
  `leadership.silenceOf`, then `show`. Pairs W11 to W16.
- **`show` and `viewOf`.** The old `show` read `this.handshake.state` after
  computing the base; now it is read while the input is built, before. The
  getter has no effect (`QrHandshake.state` builds an object from the flow),
  nor has `session.isPaused()`. The four branches come in the old order:
  the QR handshake, the refusal by a merge, the display name, the rest.
  Pairs V01 to V33.
- **The hooks' double hop.** A host's operation now calls the hook, which
  calls the method: synchronous both, no promise added. `tell` through the
  hook passes two arguments, as the handshake host's `announce` did.

## Tests

No test file changed. The 850 tests have the same full names on both sides
and pass. Nothing imports the three modules but `session-logic.ts`.

## Mutant pairs

104 mutants, each written twice, at the same logical spot of the old
`session-logic.ts` and of the module that now holds it: 38 on the hosts and
their hooks (17 on the mesh host and `silent`, 7 on the handshake host, 4
on the pipeline's, 8 on the leadership runner's, 2 on the router's), 3 on
the construction, 32 on the connectivity and its call sites (`keep`,
`silent`, `received`, `resume`, `leave`, `merged`, `proposeAction`), 31 on
the view projection and what `show` gives it. Each side runs the unit and
integration suites and 120 fuzz runs with the frame digest.

- **No pair differs in its kill result**: 91 killed on both sides, 13
  survive on both (hooks 36 of 38, construction 2 of 3, connectivity 25 of
  32, view 28 of 31).
- The 91 killed pairs fail the same tests on both sides; 17 of them hang on
  both sides (stopped at 240 s).
- 103 pairs have the same digests on both sides, among them four whose fuzz
  run gives none (W18, V11, V25, V30). The last, W09, was stopped during its
  fuzz run at 62 and 56 digests: the 56 common ones are the same. 62 mutants
  change at least one digest.
- Two pairs, W07 and W35, differed in the first run with eight containers
  at once, each by one test that ran out of real time (see Notes); run
  again alone, both sides agree. The first outputs are kept in
  `out/mut-first`.

**Pairs that survive on both sides** (test gaps, there before this step;
"digest" is the number of the 120 fuzz runs that the mutant changes):

| Pair | Mutant                                                                  | Digest |
| ---- | ----------------------------------------------------------------------- | ------ |
| W07  | `routeChanged`: the leadership runner first, then the pipeline (order)  | 0      |
| W23  | The handshake host's `merging` always answers no                        | 0      |
| C02  | Constructor: listens to the visibility before the transport (order)     | 0      |
| K07  | `hearsAgain`: the leader need not be heard                              | 0      |
| K08  | `hearsAgain`: the leader heard is enough                                | 0      |
| K12  | Leading gives an epoch of its own when not disconnected too             | 3      |
| K15  | The epoch of its own never ends (`connected` leaves it)                 | 0      |
| K18  | `leave`: the disconnected state does not end                            | 0      |
| K20  | `keep`: a newcomer admitted ends the state even when no member is heard | 0      |
| K27  | `received`: `hearsAgain` asked before the message is routed (order)     | 0      |
| V02  | The other participants are shown connected while disconnected           | 0      |
| V28  | A refusal by a merge comes before the QR handshake (order of branches)  | 0      |
| V29  | The display name screen comes before a refusal by a merge (order)       | 0      |

C02 is likely equivalent (two listeners registered, nothing called). V28
and V29 need a QR handshake or a session being created on a device that a
merge just refused, which the session logic may never produce.

## Notes outside the checklist

- V02 survives: no unit or integration test checks that, on a device
  disconnected from the others, the other participants are shown
  disconnected (`connected: false`), which is what SC-23's screen shows. I
  did not run the end-to-end scenarios on the mutants, so a scenario may
  hold it. F6's table for `viewOf` holds it in one line.
- K07 and K08 survive together: in every test where a disconnected device
  hears again, it hears its leader and a member at once. K18: nothing
  checks that a device that left while disconnected is not shown
  disconnected afterwards. W23: no test has a forwarded handshake depend on
  `merging`.
- `this.connectivity` is assigned in the constructor after `wire` returns.
  It holds today (see above). A field initializer,
  `private readonly connectivity = new Connectivity((member) => this.mesh.isHeard(member))`,
  would make it hold by construction, whatever a later constructor does.
- The five runner fields are assigned by one destructuring assignment to
  `this.mesh` and the others. `tsc` and the lint accept it for readonly
  fields in a constructor. It reads less plainly than
  `const runners = wire(…)` and five assignments; a matter of taste.
- `view-projection.ts` imports the type `HandshakeState` from
  `handshake/qr-handshake.ts`, past the facade `handshake-runner.ts`, whose
  re-export of it the handshake review removed (its F2) as unused. Type
  only, no cycle, no rule broken. `HandshakeRunner['state']` would keep the
  facade as the only door.
- `Connectivity` is the to-be's name. The glossary has "connectivity check"
  for ICE; the class is about hearing the session's members, not about
  ICE. The class comment says so; the README row could too (F1).
- "SC-17, K3: Every participant applies the actions in the leader's order,
  with 8 participants" and "SC-28: three groups of one, and three groups of
  which two have two members, meet at once" (`tests/integration`) fail with
  "Test timed out in 5000ms" when the machine is loaded: one failed on one
  side of W35, the other on one side of W07, in the first run, and neither
  in the second. It is the test runner's real timeout, not a sleep in the
  test; not of this step. The first was already reported in the handshake
  review.
- The blank line between the doc comment "Runs one device's part of a
  session through the ports." and `export class SessionLogic` was there at
  `21c8847`.
- The untracked `.devcontainer/devcontainer-lock.json`, reported at earlier
  steps, is still in the working tree; it is not part of this step.
- The end-to-end run used a copy of the working tree and the image
  `qrew-devcontainer:browsers`; jscpd and tplant ran through `npx` in the
  image; nothing was added to the repository. The ad hoc dependency-cruiser
  rules are those of the step 8 review.
- The mutant list (`mine/mutants.py`), the scripts, the digest outputs and
  every result are in the review's scratch folder, `rev9b`.

## Corrections after this review

| Finding | Producer's action                                                                                                                                                                                                                                                                                                         |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1      | The `SessionLogic` note in `class-design-session` and the note of `class-design-session-uses` say that `Wiring` builds the runners and gives each its host; the README row describes `Wiring`, `ViewProjection` and `Connectivity`.                                                                                       |
| F2      | "As built (step 9)" adds the differences: `wire(ports, offerPrefix, hooks) : Runners` with twelve hooks, `viewOf(ViewInput)`, and `Connectivity` as a mutable object asking the mesh runner, not a value.                                                                                                                 |
| F3      | `SessionHooks`, `Runners` and `ViewInput` are drawn; `Wiring` has `<<create>>` dependencies on the five runners; `Connectivity` shows its constructor and `isHeard`.                                                                                                                                                      |
| F4      | The comment of `silent` is one sentence again, in its JSDoc.                                                                                                                                                                                                                                                              |
| F5      | `leadsAlone` becomes `becameLeader`, `connected` becomes `reconnect`.                                                                                                                                                                                                                                                     |
| F6      | `connectivity.test.ts` and `view-projection.test.ts` added (20 tests, a shared `replicaOf` in `testing/replicas.ts`); with them K07, K08, K12, K15 and V02 are killed (run on a copy, one mutant at a time). The matrix names both files for SC-23, SC-24 and SC-28. 870 tests pass; 600 digests (seeds 1–200) unchanged. |
