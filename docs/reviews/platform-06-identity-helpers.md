# Review: participant identity helpers, step 2 of the to-be order of work (implementation)

- Date: 2026-12-24
- Reviewer: subagent, skill `implementation`, with `project-conventions`
- Inputs: the uncommitted working tree of branch `slice/platform-error-cases`
  on top of `a39d416` (`git diff`: 23 files, 352 insertions, 236 deletions):
  `packages/core/src/domain/participant-id.ts` and its test, the 20 other
  source and test files that the codemod or the collections touched, and the
  new line of `CHANGELOG.md`. Read against
  `docs/platform/04-design/to-be-refactoring.md` (Structure, Order of work)
  and section 1 of the refactoring inventory.
- Verdict: approved with corrections

No behaviour change was found. Every finding is minor and concerns comments,
a leftover name and what the step leaves for later.

## Findings

| ID  | Checklist item                             | Severity | Location                                                                                                                                         | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Proposed correction                                                                                                                                                                                               |
| --- | ------------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | m1 (comments)                              | minor    | `packages/core/src/session/mesh-runner.ts:97`, `:99`, `:101`, `:103`                                                                             | The doc comments of `seen`, `lastHeard`, `silences` and `away` still say "by its base64url identifier" although the four fields are now a `ParticipantMap` or a `ParticipantSet`, keyed by the identifier itself (hex inside the helper). `action-pipeline.ts` had the same wording and was corrected ("by proposer").                                                                                                                                                                                                                                                                                                                                                                                                                                 | Drop "by its base64url identifier" from the four comments, as in the action pipeline.                                                                                                                             |
| F2  | m1, m2                                     | minor    | `packages/core/src/session/leadership-runner.ts:1298`                                                                                            | `const known = member;` is what remains of `const known = key(member);`: an alias that only renames the parameter, used twice on the next lines.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Remove the alias and write `!this.gone.has(member) && !this.leaving.has(member)`.                                                                                                                                 |
| F3  | M9 (just enough, one helper for one thing) | minor    | `packages/core/src/session/mesh-runner.ts:292`, `:347`, `:424`; `packages/core/src/domain/session.ts:127`; `packages/core/src/domain/mesh.ts:50` | Five membership tests on a plain list of identifiers still spell `list.some((one) => one.equals(id))`, which is exactly `isAmong(list, id)`. The three local helpers became `isAmong` (13 uses), these five inline copies did not. The eleven other `.some(... equals ...)` of the production code go through a field (`{ id }`, `{ participant }`, `forwarded.peer`) or belong to `LogPoint` and `EntryEpoch`, and are rightly left.                                                                                                                                                                                                                                                                                                                  | Replace the five with `isAmong`, or say in the step's commit message that inline tests are left as they are.                                                                                                      |
| F4  | M8 (docs in step)                          | minor    | `packages/core/src/session/leadership-runner.ts:116-127`; `docs/platform/04-design/to-be-refactoring.md`                                         | Section 1 of the inventory also lists `GroupSummary` helpers `lists` and `sameGroup` and `Epoch.max` in place of `higher`. The three are still module functions of the leadership runner. Leaving them is right for this step: the to-be document gives step 2 only `equals`, `key`, `ParticipantSet` and `ParticipantMap`, and maps `higher` to `Epoch.max` in its table of today's methods; `GroupSummary` is an interface, so `lists` and `sameGroup` need a home that step 5 (the pure rules in the domain) decides. But the to-be document names no home for `lists` and `sameGroup`, and the inventory's reason stands: the split of step 8 would copy them into each new class. Lowered from major: stated here, no decision depends on it yet. | Add `lists` and `sameGroup` to the to-be document's table of today's methods with their target (a domain function next to `GroupSummary`), through the design skills, before step 5. No code change in this step. |

## Checklist results

Implementation skill, Slice section; the step is a refactoring inside slice 5,
so the items about rows, screens and CI jobs do not apply.

| Item   | Result (pass, fail, n/a) | Note                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------ | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1     | pass, in part            | Run in the devcontainer image on the working tree: gate (Prettier, type check, Oxlint, dependency-cruiser, dependency rules, traceability) "gate ok", exit 0; unit 36 files, 738 tests passed; integration 7 files, 73 tests passed; both with coverage 43 files, 811 tests, domain and protocol at 100 % of statements, branches, functions and lines (threshold: branches 100). Not run: build, adapter tests, end-to-end tests, diagram check (no diagram changed). |
| B2     | n/a                      | No row changes status.                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| B3     | pass                     | `participant-id.ts` has no `import`; dependency-cruiser's `domain-imports-nothing` passes in the gate; the runners no longer import `toBase64Url` where they only used it as a key (leadership runner, action pipeline).                                                                                                                                                                                                                                               |
| B4     | n/a                      | No string.                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| B5     | pass                     | No dependency added.                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| B6     | pass                     | Nothing of the kind in the diff.                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| M1     | pass                     | `ParticipantId.equals`, `key`, `ParticipantSet`, `ParticipantMap<V>` are the names of the to-be structure diagram; `isAmong` is the name the inventory gives.                                                                                                                                                                                                                                                                                                          |
| M2, M3 | n/a                      | No screen.                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| M4     | n/a                      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| M5     | pass                     | Five mutations of the helpers in a copy, unit and integration suites each time: `key` on the first byte only, 1 test fails (the helper's own); `ParticipantSet.delete` doing nothing, 4 fail (3 runner tests); `isAmong` negated, 48 fail; `ParticipantSet.clear` doing nothing, 2 fail (SC-29 in the mesh runner tests); `ParticipantMap.get` ignoring its key, the run never ended and was stopped after four minutes (a suite of 2 s), which counts as caught.      |
| M6     | pass                     | No time, randomness or sleep in the new tests.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| M7     | n/a                      | Not committed yet.                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| M8     | pass with F4             | `CHANGELOG.md` has the line under Changed; nothing else to update.                                                                                                                                                                                                                                                                                                                                                                                                     |
| M9     | pass with F3             | Every helper is used by production code; no feature file changed.                                                                                                                                                                                                                                                                                                                                                                                                      |
| M10    | n/a                      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| m1     | pass with F1, F2         | No `any`, no assertion; the classes' fields are `private readonly`; exported names only.                                                                                                                                                                                                                                                                                                                                                                               |
| m2     | pass                     |                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| m3     | n/a                      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

Project conventions: B1 (English), B2 (layout), B6 (dependency direction), B8
pass; M5 (`CHANGELOG.md`) pass; m3 (format) pass in the gate; the others n/a.

## Tool results

### The codemod preserved every comparison

Method: a Babel script (parser, traverse, generator, already in
`node_modules`) rewrote every source file of `packages`, `apps` and `tests`,
at `HEAD` and in the working tree, to one canonical spelling:
`x.compare(y) === 0` and `x.equals(y)` both print `__EQ(x, y)`;
`x.compare(y) !== 0` prints `!__EQ(x, y)`, which is what `!x.equals(y)`
gives; `x?.compare(y) === 0` and `x?.equals(y) === true` both print
`__OEQ(x, y)`; `x?.compare(y) !== 0` and `x?.equals(y) !== true` both print
`!__OEQ(x, y)`. The generator prints from the syntax tree, so a change of
grouping or of operator precedence would show as a difference.

- Comparisons to zero found at `HEAD`: 140 (76 `=== 0`, 25 `!== 0`, 28
  optional `=== 0`, 11 optional `!== 0`). In the working tree: 1, the body of
  `equals` itself.
- Canonical markers, `HEAD` then working tree: `__EQ` 119 then 120, `__OEQ` 40
  then 40, `!__EQ` 30 then 30, `!__OEQ` 11 then 11. The difference of one is
  three local helpers removed, `isAmong` and `equals` added, and two lines of
  the new test.
- Of the 23 files changed, 16 are identical after canonicalisation. The 7
  others differ only by the new helpers and their test, the three local
  helpers replaced by `isAmong`, the `key(...)` and `toBase64Url(x.bytes)`
  arguments replaced by the identifier, the collection types, imports and
  comments. No changed line holds a comparison whose receiver, argument,
  negation or grouping differs.
- The four forms evaluated on an undefined, an equal, a lower and a higher
  receiver, old against new: 16 rows, 0 different (the two forms without `?.`
  both throw on undefined; the optional forms give `false` for `=== 0` and
  `true` for `!== 0` on undefined, as before).
- `compare` exists on `ParticipantId` only (`LogPoint` and `EntryEpoch` have
  `equals` and no `compare`), so every converted call is
  `ParticipantId.equals`; the type check passes.

### The collections behave as the string-keyed ones

`ParticipantSet` and `ParticipantMap` against a `Set` and a `Map` keyed by
`toBase64Url(bytes)`, 20,000 seeded random operations on 40 identifiers
(add, set, delete, has, get, clear; then size, iteration order of the set,
of the map's entries, keys and values, and `isAmong` against the old
`some`): 132,343 comparisons, 0 mismatches. Insertion order, which
`nextSource` relies on when it reads `acks.values()`, is kept, a second `set`
of an equal identifier included.

### Fuzz

`zz-fuzz.test.ts` copied as `tests/integration/zz-fuzz.scratch.test.ts` into
an extract of `HEAD` and into a copy of the working tree, default settings
(seeds 1 to 200, sizes 3, 4 and 5), every failure printed
(`FUZZ_SHOW=100000`). Both: `FUZZ: 42 failures, 0 slow, of 600`. The output up
to and including the `FAILED SEEDS` line is 1,151 lines and 54,775 bytes in
both and `diff` finds no difference: the same 42 seeds (from `seed 4 n 4` to
`seed 197 n 5`), the same reason and the same trace for each.

### Counts, `HEAD` then working tree

| Measure (grep)                                                                       | `HEAD` | Working tree                                                      |
| ------------------------------------------------------------------------------------ | ------ | ----------------------------------------------------------------- |
| `.compare(` in `packages`, `apps`, `tests`                                           | 184    | 48                                                                |
| `.compare(` in production code of `packages/core/src`                                | 131    | 5 (three orderings, one `>= 0`, the body of `equals`)             |
| `.equals(` everywhere                                                                | 26     | 162                                                               |
| `toBase64Url(` everywhere                                                            | 74     | 62                                                                |
| `toBase64Url(` in production code of `packages/core/src`                             | 44     | 32                                                                |
| `new Set<string>` and `new Map<string, …>` in production code of `packages/core/src` | 17     | 7 (five in the fake network, by link; two inside the new helpers) |
| `isAmong(`                                                                           | 1      | 13                                                                |
| Lines of `leadership-runner.ts`                                                      | 1591   | 1583                                                              |

The 32 remaining lines with `toBase64Url(` are the codec's wire encoding (24 lines, of which
two local membership sets of validation at `codec.ts:520` and `:606`), the
connection data (2), the replica encoding (1), the participant identifiers
given to the app (`app-adapter.ts:20`, `session-logic.ts:719`), a session
identifier comparison (`session-logic.ts:411`, not a participant), the text of
a route (`mesh-runner.ts:454`) and the function itself.

### Hex keys and base64url keys never meet

`.key` is read nowhere outside `participant-id.ts` (grep: no use in
`packages`, `apps` or `tests`); the two inner maps are private, and every
method of the two collections takes and gives a `ParticipantId`, never a
string. The strings that stay base64url (wire, app identifiers, route text)
are compared only with strings of the same making. The type check would refuse
a string given to a converted collection, and it passes.

### Duplication

`jscpd` 4.3.0 on `packages/core/src`, tests ignored: 1 clone, 7 lines (0.11 %)
at `HEAD` and in the working tree. With tests: 17 clones, 153 lines (1.18 %
then 1.17 %). Unchanged: the helpers removed were one-line functions, under
the tool's threshold of 5 lines and 50 tokens. The step's gain is in the
counts above, not in this measure.

## Notes outside the checklist

- `ParticipantId.compare` looks only at the receiver's bytes, so an identifier
  that is a prefix of a longer one compares equal to it, while their keys
  differ. This was already so with base64url keys, the codec only lets 16-byte
  identifiers in, and the step does not change it.
- `codec.ts:520` and `:606` build a local `Set` of base64url strings to check
  that a leader is a member; a `ParticipantSet` or `isAmong` would do. The
  protocol may depend on the domain, so this is possible, and reasonable to
  leave to step 9 (the codec).
- The helpers' unit test does not assert `ParticipantMap.entries()` on its
  own, nor a `delete` of an absent identifier; coverage is 100 % and the
  random comparison above covers both.
- `.devcontainer/devcontainer-lock.json` is untracked in the working tree and
  is not part of this deliverable.
- In the copy used for the mutations, `apps/shell/src/i18n/language.test.ts`
  fails to load because the generated catalogs are not tracked; it passes in
  the repository itself and has nothing to do with this step.
