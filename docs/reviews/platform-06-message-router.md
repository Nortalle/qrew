# Review: the message router, step 4 of the to-be order of work (implementation)

- Date: 2026-12-24
- Reviewer: subagent, skill `implementation`, with `class-diagrams` for the
  two design diagrams and `project-conventions`
- Inputs: the uncommitted working tree of branch `slice/platform-error-cases`
  on top of `70cfeab` (`git diff`: 7 files, 80 insertions, 172 deletions, and
  one new file): `packages/core/src/session/message-router.ts` (new),
  `packages/core/src/session/session-logic.ts`,
  `docs/platform/04-design/diagrams/class-design-session.puml` and
  `class-design-session-uses.puml` with their SVGs,
  `docs/platform/04-design/README.md` and `CHANGELOG.md`. Read against
  `docs/platform/04-design/to-be-refactoring.md` (Structure, Order of work).
  The untracked `.devcontainer/devcontainer-lock.json` is not part of the
  deliverable and was not reviewed.
- Verdict: approved with corrections

No behaviour change was found: 101 pairs of corresponding mutants of the old
dispatch and of the router give the same result pair by pair, the fuzz harness
gives the same output on 2400 runs, and the compiler refuses a router with a
missing arm. Every finding is minor and concerns the documents around the
code.

## Findings

| ID  | Checklist item                       | Severity | Location                                                                                                    | Finding                                                                                                                                                                                                                                                                                                                                                                                                                   | Proposed correction                                                                                                                                                                                                             |
| --- | ------------------------------------ | -------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | class-diagrams M5; implementation M8 | minor    | `docs/platform/04-design/diagrams/class-design-session-uses.puml:107-121` (note on `SessionLogic`)          | The note still says that `SessionLogic` "dispatches them to the runners" and that "a returning participant's JoinRequest goes to the leadership runner (joinRequest, slice 5)". Both are now the router's, as the new `MessageRouter ..> LeadershipRunner : joinRequest, ...` line of the same diagram shows; the matching note of `class-design-session` was updated. Lowered from major: the claim affects no decision. | Reword the note as in `class-design-session`: it receives the Transport and Visibility events, and the message router gives each message to its runner; drop the JoinRequest sentence, or move it to a note on `MessageRouter`. |
| F2  | class-diagrams M5                    | minor    | `docs/platform/04-design/diagrams/class-design-session.puml:118-122` (note on `MessageRouter`)              | "A LinkState has no arm of its own: the mesh runner took it." The code has an arm for `LinkState` (`message-router.ts:87-89`), which does nothing; it has to exist, since the compiler checks one arm per type. The same note then lists `LinkState` among the messages after which `reconcile` runs, which reads oddly next to "no arm".                                                                                 | "A LinkState's arm does nothing: the mesh runner took it, and it changes the routes only."                                                                                                                                      |
| F3  | implementation M1                    | minor    | `docs/platform/04-design/diagrams/class-tobe-session-structure.puml:69-71`; `message-router.ts:26-31`, `52` | The to-be diagram gives `route(envelope : Envelope)`. The code has `route(link, envelope) : boolean`, false when the message was dropped as of another session, and a `RouterHost` interface (`replica`, `welcomed`) that the to-be design does not name. Both follow from keeping the behaviour (the link of a `JoinRequest`, a `Welcome` or a forwarded offer; no end of disconnection after a dropped message).        | Either leave the to-be diagram as a sketch and say so when the step is frozen, or align its `route` signature and add `RouterHost`. The maintainer's choice; the as-built diagrams are right.                                   |
| F4  | project-conventions m3 (form)        | minor    | `CHANGELOG.md:523`                                                                                          | The new entry is one line of about 250 characters; every other entry of the section is wrapped near 72 characters. `prettier --check` passes, since it does not wrap prose.                                                                                                                                                                                                                                               | Wrap the entry like its neighbours.                                                                                                                                                                                             |

## Checklist results

Implementation skill, Slice section; the step is a refactoring inside slice 5,
so the items about rows, screens, CI jobs and commits do not apply (nothing is
committed yet).

| Item                         | Result | Note                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1 checks                    | pass   | In the devcontainer image, on the working tree: `prettier --check`, `npm run typecheck`, `npm run lint` (oxlint, dependency-cruiser, dependency rules), `check-traceability`: all pass. `npm run docs:diagrams:check`: 31 diagrams compile, SVGs up to date. Unit and integration: 43 files, 811 tests pass. Build, adapter and end-to-end tests were not run: the step touches none of them. |
| B2 rows                      | n/a    | No row changes.                                                                                                                                                                                                                                                                                                                                                                               |
| B3 no browser API, direction | pass   | `message-router.ts` imports domain, ports and protocol types and the four runners only; dependency-cruiser passes.                                                                                                                                                                                                                                                                            |
| B4 strings                   | pass   | The only string is the message of an `Error` that cannot be reached (see Coverage).                                                                                                                                                                                                                                                                                                           |
| B5 dependencies              | pass   | None added.                                                                                                                                                                                                                                                                                                                                                                                   |
| B6 secrets                   | pass   |                                                                                                                                                                                                                                                                                                                                                                                               |
| M1 names match the design    | pass   | `MessageRouter`, `route`, `RouterHost` are in `class-design-session`, `class-design-session-uses` and the README's class table. See F3 for the to-be sketch.                                                                                                                                                                                                                                  |
| M2, M3 screens, UI           | n/a    |                                                                                                                                                                                                                                                                                                                                                                                               |
| M4 ADR items                 | n/a    |                                                                                                                                                                                                                                                                                                                                                                                               |
| M5 tests fail without code   | pass   | 101 mutants of the router: 82 detected (60 by failing tests, 22 by a run that never ends), 19 survive; the same 19 survive in the old code (see Mutation testing).                                                                                                                                                                                                                            |
| M6 determinism               | pass   | No test changed.                                                                                                                                                                                                                                                                                                                                                                              |
| M7 commits                   | n/a    | Not committed yet. A `refactor(core): ...` subject fits.                                                                                                                                                                                                                                                                                                                                      |
| M8 docs in step              | pass   | Both design diagrams, the README's class table and `CHANGELOG.md` are updated; F1, F2 and F4 are what remains.                                                                                                                                                                                                                                                                                |
| M9 just enough               | pass   | One class, one host interface with two operations; nothing that the step does not need. `SessionLogic` loses 123 lines.                                                                                                                                                                                                                                                                       |
| M10 manual items             | n/a    |                                                                                                                                                                                                                                                                                                                                                                                               |
| m1 TypeScript                | pass   | No `any`, no assertion, named exports, kebab-case file, comments say why. The `default` arm calls `unrouted(envelope: never)`.                                                                                                                                                                                                                                                                |
| m2 names                     | pass   | Guards are named `ofOtherSession`, `returnsThroughOtherSession`, `fromLeader`, `repairs`, `otherSession`.                                                                                                                                                                                                                                                                                     |
| m3 CI time                   | n/a    |                                                                                                                                                                                                                                                                                                                                                                                               |

Class-diagrams skill, for `class-design-session` and
`class-design-session-uses`, both rendered and read as PNG.

| Item                       | Result | Note                                                                                                                                                                                                                                            |
| -------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1 compiles, SVG, real UML | pass   | `docs:diagrams:check` passes. `MessageRouter` is a class with its constructor and `route`; `RouterHost` an interface with two operations.                                                                                                       |
| B2 scenarios               | pass   | The note moved from `SessionLogic` to `MessageRouter` keeps every routing rule and its scenario IDs (SC-08, SC-24, SC-25, SC-28); the `SessionLogic` note gains the end of a disconnection after a routed message (SC-23). Nothing is lost.     |
| B3 dependency direction    | pass   | The router depends on the runners, its host and the codec's `Envelope`.                                                                                                                                                                         |
| M1 names                   | pass   |                                                                                                                                                                                                                                                 |
| M2 multiplicities          | pass   | `SessionLogic "1" *-- "1" MessageRouter`, `MessageRouter --> "1" RouterHost : host`, as for the other runners and hosts.                                                                                                                        |
| M3 composition             | pass   |                                                                                                                                                                                                                                                 |
| M4 attributes              | pass   | As for the other runners, the references to the runners are in the constructor and in the uses diagram, not attributes.                                                                                                                         |
| M5 diagram, README agree   | fail   | F1, F2. The operations on the four `MessageRouter ..>` lines of the uses diagram match the calls in the code one for one (4, 5, 8 and 17 operations).                                                                                           |
| M6, M7                     | n/a    | Design model.                                                                                                                                                                                                                                   |
| M8 invariants in domain    | pass   | The router only routes; no rule of the aggregate moved.                                                                                                                                                                                         |
| m1 notes                   | pass   |                                                                                                                                                                                                                                                 |
| m2 readable                | pass   | `class-design-session` is 8225 by 6563 px, as before; `MessageRouter` and its note sit left of `SessionLogic`, with one long `host` line to `RouterHost`. The uses diagram stays readable; the router's five lines stay in the session package. |

Project conventions: B1 (English), B2 (layout), B3 (SVGs), B8, M1 (file name),
M5 (changelog) and m1 pass; m3 passes (see F4 for the form).

## Evidence

Everything below ran in the devcontainer image, in copies in the scratch
folder: HEAD (`70cfeab`) and the working tree, whose `packages` and `tests`
were compared with `git archive HEAD` and with the working tree before use.

### Reading

The old `received`, `toLeadership`, `entry`, `heartbeat`, `fromLeader`,
`joinRequest` and `otherSession` were compared with the router branch by
branch. Three places changed shape and keep their effect:

- `repairs` was computed once before the chain, and is now a method called
  when the `Entries` or `Snapshot` arm needs it. `catchingUp()` and
  `awaitsMergeFrom()` only read a field, and nothing runs between the old and
  the new place of the call.
- `identify` moved from `received` into `joinRequest`, still first.
- A `LinkState` used to fall through `toLeadership` without a match; its arm
  now does nothing.

An unknown type used to fall through as well and would now throw in
`unrouted`. It cannot reach the router: `decodeEnvelope` refuses it
(`codec.ts:485`), and the mesh runner drops what the codec refuses.

### Mutation testing

101 pairs of corresponding mutants, one in HEAD's `session-logic.ts` and one
in `message-router.ts` (or, for the end of a disconnection, in the new
`received`): dropped arms, removed calls, guards removed, negated or made
always true, swapped branches, and changed orders (reconcile before the arm,
the repair before the merge, identify after the request, the two heartbeat
calls). Each ran the unit and integration suites; a result is "detected" when
tests fail or the run does not end (several mutants make a test loop for
ever under the fake clock; such a run was stopped after 30 s or 90 s, the suites
taking 4 s).

| Result of the pair                              | Pairs |
| ----------------------------------------------- | ----- |
| Tests fail, the same list of tests on each side | 60    |
| The run does not end, on each side              | 22    |
| Survives on each side                           | 19    |
| Differs between the sides                       | 0     |

For the 60, the lists of failing test names are equal, not only their counts.

### Fuzz harness

`zz-fuzz.test.ts`, copied to `tests/integration/zz-fuzz.scratch.test.ts`:

| Seeds                     | Runs | Failures before | Failures after | Output                                                   |
| ------------------------- | ---- | --------------- | -------------- | -------------------------------------------------------- |
| 1 to 200, sizes 3, 4, 5   | 600  | 42              | 42             | Identical: failed seeds, classes and every failure trace |
| 201 to 800, sizes 3, 4, 5 | 1800 | 144             | 144            | Identical, as above                                      |

The failures are those of the harness before this step; the step neither adds
nor removes one.

### Exhaustiveness

With the `GroupSeen` arm removed in a copy, `npx tsc -p packages/core
--noEmit` fails with `message-router.ts(133,18): error TS2345: Argument of
type 'Head & { readonly t: "GroupSeen"; ... }' is not assignable to parameter
of type 'never'`; unchanged, it passes.

### Coverage

Production code of `packages/core/src`, tests and `testing/` excluded, unit
and integration suites:

|            | Before            | After             |
| ---------- | ----------------- | ----------------- |
| Statements | 2910/3002, 96.93% | 2925/3019, 96.88% |
| Branches   | 2004/2119, 94.57% | 1979/2095, 94.46% |
| Functions  | 654/657, 99.54%   | 662/666, 99.39%   |
| Lines      | 2462/2478, 99.35% | 2485/2503, 99.28% |

What is not covered in the two files of the step:

- `message-router.ts:136` and `:225`, the `default` arm and the body of
  `unrouted` (two statements, one function, one branch). New, and
  acceptable: they exist for the compiler and cannot run, as said above.
  They are the whole difference in uncovered statements (92 to 94).
- `message-router.ts:150`, `if (replica === undefined) return;` in
  `joinRequest`: a `JoinRequest` reaching a device without a replica. Not
  covered before either (`session-logic.ts:541` at HEAD).
- `session-logic.ts`: the same statements and branches as before, at their
  new lines (162, 342, 487, 489, and the `else` sides of 187, 336, 416, 458,
  467, 473, 477). Its branch percentage goes from 95.58 to 93.42 only because
  the covered routing branches left the file.

The repository's own threshold (100% of branches in `domain` and `protocol`)
is not affected.

## Notes outside the checklist

- The 19 mutants that survive do so in the old code as well, so they are gaps
  of the tests, not of this step. Some are equivalent (`reconcile` after
  every message; the end of a disconnection also after a dropped message, or
  before the arm). The others name guards that no test needs today, and may
  be worth a look when step 5 or 8 touches them: a `Snapshot` of another
  session is not dropped; `JoinRequest`, `Entries`, `Snapshot` or
  `EpochStarted` removed from the messages after which `reconcile` runs; the
  newer-epoch guard of `entry` always true; the `Back` arm dropped; the
  repair guard of `Snapshot` always true; `repairs` without `catchingUp`, or
  without `fromLeader`; in `heartbeat`, either `fromLeader` check, the
  `body.leader` check and the order of the two calls; `returns` without the
  member check.
- "Named guards": the router names five. Three conditions stay inline and
  read well as they are: the newer-epoch test in `entry`, the `returns`
  local in `joinRequest` and the `leader` local in `heartbeat`.
- The router has no test of its own. This follows the to-be design ("the
  black-box `SessionLogic` tests are the safety net throughout").
- The scratch copies of the mutation run were restored and pass again (811
  tests each). The repository's working tree was not changed by the review,
  apart from this report.

## Corrections after this review

Written by the producer after the review; checked by tool runs, not reviewed again.

| Finding | Correction                                                                                                                                                                              | Evidence                      |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| F1      | The `SessionLogic` note of `class-design-session-uses` says that the message router gives each message to its runner, a returning participant's `JoinRequest` to the leadership runner. | `docs:diagrams:check` passes. |
| F2      | The `MessageRouter` note takes the proposed wording: a `LinkState`'s arm does nothing.                                                                                                  | `docs:diagrams:check` passes. |
| F3      | Aligned: the to-be sketch gives `route(link : LinkId, envelope : Envelope) : boolean`.                                                                                                  | `docs:diagrams:check` passes. |
| F4      | The `CHANGELOG.md` entry wraps like its neighbours.                                                                                                                                     | `prettier --check` passes.    |

The 19 mutants that survive on both sides are test gaps that HEAD already had; they are left for the test-strategy fixes at the end of the slice.
