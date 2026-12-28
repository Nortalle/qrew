# Review: slice 5 refactoring, step 9, the codec split (implementation)

- Date: 2026-12-24
- Reviewer: subagent, skill `implementation`, with `class-diagrams` for the
  changed diagram and `project-conventions`
- Inputs: the uncommitted working tree on top of `d934461`:
  `packages/core/src/protocol/codec.ts` and the three new modules
  `messages.ts`, `json-read.ts` and `structures.ts`; `replica-encoding.ts`;
  the 22 files whose imports changed;
  `docs/platform/04-design/diagrams/class-design-protocol.puml` and its SVG,
  `docs/platform/04-design/README.md`, `to-be-refactoring.md`, `CHANGELOG.md`
- Verdict: approved with corrections

The code is a move with no change of behaviour that I could find. The 45
declarations of `messages.ts`, `json-read.ts` and `structures.ts` are those of
the old `codec.ts`, word for word once `export` and the comments are set
aside, and every comment of the old file but one is kept. What is rewritten is
in `codec.ts`: the 16 `BodyCodec` pairs and the two switches, read case by
case against the old switch below. A differential test of my own, stronger
than the producer's (see Notes), compared the old and the new code on 300,000
mutated messages, 75,087 damaged byte strings and 150,000 mutated saved
records over three seeds: the same `Invalid` reason each time, the same
decoded values, class by class and key by key, and the same bytes from both
encoders on both decoders' results. 89 pairs of mutants placed at the same
spot on both sides give the same result, pair by pair, with the same failed
tests and the same frame digests. The 870 unit and integration tests have the
same names and pass on both sides; 600 fuzz runs on seeds that the producer
did not run give the same digests; 54 end-to-end tests pass on the working
tree. The corrections are all minor: one sentence of the diagram that is not
true (F1), two exports that nothing uses (F2), an interface that three of its
16 pairs do not declare and a type alias written out in full beside it (F3),
and the order of a few imports (F4).

## Findings

| ID  | Checklist item                                  | Severity | Location                                                                                                          | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Proposed correction                                                                                                                                                                 |
| --- | ----------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | class-diagrams M5, m1                           | minor    | `class-design-protocol.puml` lines 75 and 76 (note of `BodyCodec`)                                                | The note says that `decode` checks every field and limit "in the order that the message protocol gives them". The message protocol gives no order of checks, and the code does not follow the order of its tables: `ActionRefused` checks `reason` before `counter`; a group summary reads `lastAction`, `members`, `leader`, the two membership checks and `to` before `epoch`, when the table lists `members`, `epoch`, `to`, `leader`; `JoinRequest` checks "rejoin without group" first. The order that matters is the one the code had before the step, since it decides the reason given for a message wrong in two places; the step keeps it (differential test, and mutant C03, which swaps two checks: 122 differences in 20,000 messages). | "decode checks every field and limit and throws Refused at the first one that fails; the order of the checks decides the reason given."                                             |
| F2  | implementation producer guide 15 (just enough)  | minor    | `structures.ts` lines 167 and 270                                                                                 | `readGroupMember` and `readEpochStart` were private in the old `codec.ts` and are now exported; only `structures.ts` uses them, and the diagram's `Structures` box, rightly, does not list them. The other nine names newly exported (`MAX_INTEGER`, `readBoolean`, `readIdentifier`, `readEpoch`, `readDisplayName`, `readGroupSummary`, `readLastEntry`, `encodeGroupSummary`, `encodeLastEntry`) each have a user in another module of the folder: the split needs them.                                                                                                                                                                                                                                                                          | Remove `export` from the two functions.                                                                                                                                             |
| F3  | implementation m1; class-diagrams M5            | minor    | `codec.ts` lines 84, 114, 136, 208, 331 and 353; `structures.ts` lines 105, 176, 214, 263; `json-read.ts` line 16 | Two loose ends of the new types. (a) 13 of the 16 pairs are declared `BodyCodec<…>`; `snapshot`, `entry` and `groupSummary` are bare object literals, so nothing checks that they are `BodyCodec`s, when the diagram draws 16 of them. With `BodyCodec<Snapshot>`, `BodyCodec<Entry>` and `BodyCodec<GroupSummary>` the package still type-checks (tried in a copy). (b) `JsonObject` is a private alias of `codec.ts`, used by `BodyCodec` only; `readJoinRequest` and `readJoinRefused` in the same file, four functions of `structures.ts` and `readRecord` still write `Readonly<Record<string, unknown>>`, while the diagram gives `JsonObject` in the signatures of `Structures` and `JsonRead`.                                               | Declare the three pairs. Export `JsonObject` from `json-read.ts`, as the type that `readRecord` returns, and use it in the seven signatures (and in `replica-encoding.ts` line 73). |
| F4  | implementation m1 (the code's own import order) | minor    | `structures.ts` line 24; `replica-encoding.ts` lines 8 to 27; `codec.test.ts` lines 12 to 14                      | Every other module of the folder lists its imports by path, `../domain/` first. Three files no longer do: in `structures.ts` the import of `SessionId` comes last, after `./messages.ts`; in `replica-encoding.ts`, `./json-read.ts` and `./structures.ts` come before `./connection-data.ts` and `./constants.ts`; in `codec.test.ts`, `./messages.ts` comes before `./connection-data.ts`. No tool checks it (the gate passes).                                                                                                                                                                                                                                                                                                                    | Move the four imports to their place.                                                                                                                                               |

## Checklist results

Items that apply to a refactoring step with no row of its own.

| Item                    | Result (pass, fail, n/a) | Note                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| implementation B1       | pass                     | For what I ran, see Measurements. Adapter tests, the build's own scripts and the Firefox, WebKit, criteria and rules end-to-end projects not run; the harness in Chromium, the desktop and the shipped projects pass (54 tests).                                                                                                                                        |
| implementation B2       | n/a                      | No new row. The 870 tests have the same full names on both sides; `codec.test.ts` changes one import.                                                                                                                                                                                                                                                                   |
| implementation B3       | pass                     | No browser API in the four modules; depcruise with the repository's rules: no violation (269 modules, 1,135 dependencies); `check-dependency-rules.mjs` passes inside the gate. `messages.ts` imports types only; `json-read.ts` imports the domain, `base64url.ts` and `utf8.ts`; `structures.ts` does not import `codec.ts`, nor does `replica-encoding.ts` any more. |
| implementation B4       | n/a                      |                                                                                                                                                                                                                                                                                                                                                                         |
| implementation B5, B6   | pass                     | No dependency added; nothing secret in the diff.                                                                                                                                                                                                                                                                                                                        |
| implementation M1       | pass                     | The to-be names `messages`, `json-read` and `codec`; the fourth module and the shared pairs are recorded in "As built (step 9)". See Notes on the fourth module.                                                                                                                                                                                                        |
| implementation M5       | pass                     | 76 of 89 mutants killed, on both sides alike. The 13 survivors are gaps of the tests that were there before the step (Notes).                                                                                                                                                                                                                                           |
| implementation M6       | pass                     | No test changed but one import.                                                                                                                                                                                                                                                                                                                                         |
| implementation M7       | n/a                      | Nothing committed yet.                                                                                                                                                                                                                                                                                                                                                  |
| implementation M8       | pass                     | `CHANGELOG.md` has its entry; "As built (step 9)" names the three differences from the target; the README row gains the four names and their kinds. No text of `docs/platform` names a place that moved: `codec.test.ts` keeps its path and its tests (`check-traceability.mjs` passes). With F1.                                                                       |
| implementation M9       | pass                     | No feature file changed; no code beyond the move, with F2.                                                                                                                                                                                                                                                                                                              |
| implementation m1       | fail                     | F3, F4. Otherwise: no `any`; the one type assertion (`readAppJson`) is the old one with its comment; no non-null assertion, no `TODO`, named exports, kebab-case files. The 37 comments of the old file are kept but "JoinRequest, the only type left", which became "GroupSeen, the only type left".                                                                   |
| implementation m2       | pass                     | `BodyCodec`, `asIs`, `noBody`, `lastEntry`, `forwarded`: the pairs carry the names of their bodies.                                                                                                                                                                                                                                                                     |
| class-diagrams B1       | pass                     | `npm run docs:diagrams:check`: all 32 diagrams compile, SVGs up to date. The SVG looked at as images: whole, and the region of the four new boxes.                                                                                                                                                                                                                      |
| class-diagrams B2, B3   | pass                     | `BodyCodec`'s two operations, the 10 operations of `Structures` and the constant and 10 readers of `JsonRead` are those of the code, with their signatures (`JsonObject` aside, F3); "16" is the number of pairs in `codec.ts`, and the three groups that the note names are the three shared cases.                                                                    |
| class-diagrams M2, M3   | pass                     | `Codec "1" *-- "16" BodyCodec`; the five dependencies follow the imports (`Codec` stands for `codec.ts`, `connection-data.ts` and `replica-encoding.ts`, as the new note says).                                                                                                                                                                                         |
| class-diagrams M5       | fail                     | F1.                                                                                                                                                                                                                                                                                                                                                                     |
| class-diagrams M7       | pass                     | `MAX_INTEGER` is drawn once, on `JsonRead`; the code had two copies and now has one.                                                                                                                                                                                                                                                                                    |
| class-diagrams m1       | fail                     | F1; the three other notes say what the boxes cannot (which files `Codec` gathers, what `structures.ts` shares, who turns `Refused` into `Invalid`).                                                                                                                                                                                                                     |
| class-diagrams m2       | pass                     | The four boxes sit in a column under `Codec`, no crossing with the rest. The diagram grows from 2,999 by 1,220 to 3,396 by 2,033.                                                                                                                                                                                                                                       |
| project-conventions B1  | pass                     | English throughout.                                                                                                                                                                                                                                                                                                                                                     |
| project-conventions B2  | pass                     | The three modules are in `packages/core/src/protocol/`.                                                                                                                                                                                                                                                                                                                 |
| project-conventions B3  | pass                     | See class-diagrams B1.                                                                                                                                                                                                                                                                                                                                                  |
| project-conventions B5b | pass                     | The modules cite SC-05, SC-12, SC-18, SC-19, SC-24, SC-25, SC-28, DR-02, DR-15 and D-16 where the old file did.                                                                                                                                                                                                                                                         |
| project-conventions B6  | pass                     |                                                                                                                                                                                                                                                                                                                                                                         |
| project-conventions M5  | pass                     | `CHANGELOG.md`, "Changed", one entry.                                                                                                                                                                                                                                                                                                                                   |
| project-conventions m3  | pass                     | `prettier --check .` passes.                                                                                                                                                                                                                                                                                                                                            |

## Measurements

All in the devcontainer image. `base` is `git archive` of `d934461`, `after` a
copy of the working tree, both made by me; for `packages/`, `after` equals the
producer's copy `after9e`, file by file. `codec.ts` and `replica-encoding.ts`
are the same at `21c8847` and `d934461`.

| Check                                                               | base                          | after                                         |
| ------------------------------------------------------------------- | ----------------------------- | --------------------------------------------- |
| Gate: Prettier, `npm run typecheck`, lint, traceability             | n/a                           | pass ("gate ok")                              |
| `npm run docs:diagrams:check`                                       | n/a                           | all 32 diagrams compile, SVGs up to date      |
| depcruise, the repository's rules                                   | n/a                           | no violation, 269 modules, 1,135 dependencies |
| Unit and integration suites                                         | 50 files, 870 tests, all pass | 50 files, 870 tests, all pass, the same names |
| End-to-end: `harness-chromium`, `desktop`, `shipped`                | not run                       | 54 passed, 100 s                              |
| Frame digests, seeds from 9001 (600 runs, new seeds)                | reference                     | identical, run by run                         |
| The producer's digest files, seeds 1 and 1001, 1,200 runs           | reference                     | identical (the files compared)                |
| Coverage, the repository's scope (domain and protocol): lines       | 725 of 725                    | 758 of 758                                    |
| Coverage, statements                                                | 869 of 869                    | 906 of 906                                    |
| Coverage, functions                                                 | 274 of 274                    | 291 of 291                                    |
| Coverage, branches (threshold 100 %)                                | 612 of 612                    | 612 of 612                                    |
| Coverage of all of `packages/core/src`, not covered: lines          | 25 of 3,200                   | 25 of 3,233                                   |
| the same: statements, functions, branches not covered               | 105, 9, 141                   | 105, 9, 141                                   |
| jscpd, `protocol/` without tests, 50 tokens                         | 6 files, 1,350 lines, 0 clone | 9 files, 1,484 lines, 0 clone                 |
| jscpd, `packages/core/src` without tests and `testing/`             | 2 clones, 31 lines            | the same 2 clones, 31 lines                   |
| tplant, `protocol/` with the domain it uses: classes and interfaces | 50                            | 51 (`BodyCodec<Body>`)                        |
| `codec.ts`, lines                                                   | 749                           | 372 (with 147, 84 and 279 in the new modules) |

The branch count is the same on both sides, 200 for the files of the step:
no check was added or lost. The 33 more lines and 37 more statements are the
16 pairs and the second module's imports.

**The move, by text.** A script splits the old `codec.ts` and the three new
modules into their top-level declarations, removes `export` and the doc
comments, and compares: 45 of 45 declarations of the new modules are in the
old file. The changes to the 22 importers are import lines only.

**`codec.ts`, case by case.** Each case of the old `decodeEnvelope` is now a
pair's `decode` with the same expressions in the same order, the head being
read before the body as before; `Welcome` and `Snapshot` were two cases with
one body, now one case. Each case of the old `encodeBody` is now a pair's
`encode`; the eight types whose body the old switch returned as it was go
through `asIs`, which returns the same object. The old `default` encoded a
`JoinRequest` and the new one a `GroupSeen`: for an envelope of a type that
does not exist, which no typed caller can build, both throw a `TypeError` on
a missing field.

**Differential test** (`diff2.scratch.test.ts` in my scratch directory; the
old `codec.ts` and the old `replica-encoding.ts` beside the new ones). 38
valid messages as bases, covering the 21 types, each `JoinRefused` and
`ActionRefused` reason, the five kinds of entry, a `JoinRequest` with
`rejoin` and `group`, with `group` alone and without a name, a group summary
with and without `to`, `lastAction`, `left` and `history`, a `Heartbeat` with
`merging`, an `EpochStarted` with `refused`, a snapshot not started with a
`lastAction`, a refusal as forwarded answer. Zero to three mutations each:
another type; a value from a pool of 70; a value near the old one (one more,
one less, a fraction, a letter less, another alphabet); a key added or
replaced from a list of 44, `__proto__` included; a part of another message
grafted; another message's body; a list cut, reversed, or brought to 1, 7, 8,
9, 16, 17 or 33 elements, distinct or not; an app value at the three size
limits. Compared for each message: the `Invalid` reason; the decoded values
with their classes, key order and absent keys; the bytes of the old and the
new encoder on the old and the new decoder's result; a second round trip;
`fitsInMessage` for `Entries`. Then byte strings cut, with a byte changed,
removed or inserted, with invalid UTF-8, at `MAX_MESSAGE_SIZE` and one above,
each limit one below, at and one above; envelopes built from domain values,
`asIs` bodies with fields that the type does not name included;
`fitsInMessage` byte by byte across the size where a page stops fitting; and
`encodeReplica` and `decodeReplica`, old against new, on five replicas and
their mutated records.

| Run (seeds 11, 222, 3333)        | Compared | Valid for the old code | Distinct reasons | Differences |
| -------------------------------- | -------- | ---------------------- | ---------------- | ----------- |
| Mutated messages                 | 300,000  | 116,630                | 98 in each run   | 0           |
| Damaged bytes and the limits     | 75,087   | n/a                    | n/a              | 0           |
| Mutated saved records            | 150,000  | 56,202                 | 81 to 87         | 0           |
| Envelopes built from values      | 22       | n/a                    | n/a              | 0           |
| `fitsInMessage` across its limit | 811      | n/a                    | n/a              | 0           |

The 98 reasons are every reason that the old `codec.ts` can give for a
message that is valid JSON within the size: each label of its 96 checks
appears in the list.

**Mutant pairs.** 89 mutants, each placed in the old code and at the same
spot of the new one: 16 in the readers of `json-read.ts`, 26 in
`structures.ts` (10 of them in encoders) and 47 in `codec.ts` (the envelope,
each pair's decoder, 12 encoders, the shared cases split so that only
`Snapshot`, only `Welcome`, only `EntriesRequest`, only `Back` or only
`ResyncRequest` is touched, three `asIs` bodies). `MAX_INTEGER` is changed in
both copies of the old code and in the one of the new. Each ran the 870 tests
and 120 fuzz runs.

| Result                             | Pairs |
| ---------------------------------- | ----- |
| Killed on both sides               | 76    |
| Survive on both sides              | 13    |
| Killed on one side only            | 0     |
| Killed, with the same failed tests | 76    |
| The same 120 digests on both sides | 89    |

13 of the killed pairs stop at the 300 s limit on both sides (a fuzz run
that no longer ends), so their failed tests are compared as "none reported"
on both. Two pairs were run again: C02, whose first run differed by one test
that timed out under the load of eight containers and failed the same four
tests when run again; C45, whose first version was wrong on the old side (my
edit let three other types fall into the changed case).

## Notes outside the checklist

- **The producer's differential test is weaker than its numbers say.** Its
  generator is `seed = (seed * 1103515245 + 12345) % 2147483648` on
  JavaScript numbers: the product passes 2^53, the low bits are lost, and
  from seed 1 the sequence enters a cycle of 10,466 values after 689 draws.
  The "5 × 40,000 messages" are a few thousand distinct messages, repeated.
  Its operators only replace or remove what a base already has, so it never
  adds `max` to a `busy` refusal, `rejoin` without `group`, or a second
  member with the same identifier; 6.7 % of its messages are valid, so the
  encoders run on little; and it has no saved record. Measured on my 89
  mutants placed in the new code only: it sees 59 at 20,000 messages, and
  none of the 29 others that I ran again at 200,000 (the membership checks of
  a snapshot and of a group summary, both limits of `readList`, "entries
  that do not follow", "rejoin without group", the kinds of connection data,
  the encoders of `JoinRequest`'s `group` and `rejoin`, the `asIs` bodies of
  `JoinRefused` and `ForwardedOffer`). Mine sees 88 of 89; the last, C47, is
  an equivalent mutant (`readParticipant(…).bytes` for `readIdentifier`).
  The conclusion of the producer stands, on stronger evidence; the test file
  is in the scratch directory if the maintainer wants it kept for step 10.
- **The fourth module is justified.** The target has three modules;
  `replica-encoding.ts` would then go on importing six functions of entries
  and snapshots from the message codec, as it did (13 names from `codec.ts`
  before). With `structures.ts`, `codec.ts` holds the messages only (372
  lines) and the saved record depends on the readers and the structures, not
  on the messages' dispatch. "As built" says so. `MAX_INTEGER` had two
  copies with the same value and now has one: a saved record and a message
  can no longer differ on it, which "As built" could say in half a line.
- **What the suite does not guard, before and after alike** (the 13
  survivors). Three change only a reason's text (J10, J15, and C03, the
  order of two checks): no test reads a reason beyond eight assertions, so
  "the same reasons" rests on the differential test, not on the suite. S01
  changes the order of two keys: the bytes of the wire rest on the fuzz
  digests (120 of 120 change), not on a unit test. The others: `readRecord`
  takes a list (J01); a missing app value passes `readAppJson` and is
  refused one line later by a `TypeError` (J12); a group summary with 17
  history starts decodes (S09), when `slices.md` (5g, F1) plans "one more
  fails" for a group summary as for a snapshot; `Away`, `Back` and `Leave`
  keep unknown fields (C10); a `GroupSeen` without its epoch (C16), which
  `slices.md` (5e) also plans; connection data of exactly 256 characters
  (C23); `fitsInMessage` at its exact size and without `HEAD_ROOM` (C36,
  C37). C47 is equivalent. None comes from this step; S09 and C16 are two
  planned tests that do not fail when their check is removed, worth a look
  in the end-of-slice fixes.
- **No test file for the two new modules.** `json-read.ts` and
  `structures.ts` are covered in full through `codec.test.ts` (963 lines)
  and `replica-encoding.test.ts`. A table of cases per reader would close
  J01 and J12 in a few lines; the to-be keeps the black-box tests as the net,
  so this is the maintainer's call, as for the session logic's modules.
- **The two switches.** `encodeBody` and `decodeEnvelope` each list the 21
  types; a type added to one and forgotten in the other fails the type check
  in `decodeEnvelope` (the union) but falls into `default` in `encodeBody`,
  as before the step. A table from type to pair would need the assertion
  that "As built" names as the reason to keep the switches; nothing to
  change now.
- **Before this step:** the README row under the one that changed still says
  "the 20 message types"; the diagram's `MessageType` and the code have 21.
- End-to-end projects in Firefox and WebKit, the criteria and rules
  projects, the adapter tests and `npm run build`'s scripts were not run.

## Corrections after this review

| Finding | Producer's action                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1      | The `BodyCodec` note says that decode throws `Refused` at the first check that fails, and that the order of its checks decides the reason.                                                                                                                                                                                                                                                                                        |
| F2      | `readGroupMember` and `readEpochStart` are no longer exported.                                                                                                                                                                                                                                                                                                                                                                    |
| F3      | `snapshot`, `entry` and `groupSummary` are declared `BodyCodec<…>`; `JsonObject` is exported from `json-read.ts` and used in every signature of `codec.ts`, `structures.ts` and `json-read.ts`.                                                                                                                                                                                                                                   |
| F4      | The `./` imports of `codec.ts`, `codec.test.ts`, `replica-encoding.ts` and `structures.ts` follow their paths.                                                                                                                                                                                                                                                                                                                    |
| Notes   | The README row says 21 message types; "As built" records the single `MAX_INTEGER`. The producer's weak differential test is replaced, as evidence, by the reviewer's: rerun after the corrections (seeds 1 and 2, 60,000 messages, 15,029 byte strings and 30,000 saved records each), 0 differences. 870 tests pass; 600 digests unchanged. The 13 surviving mutants, S09 and C16 among them, go to the end-of-slice test fixes. |
