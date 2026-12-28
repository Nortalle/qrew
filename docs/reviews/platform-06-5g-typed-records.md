# Review: step 5g, rule L9, the merge records typed (class-diagrams)

- Date: 2026-12-25
- Reviewer: subagent, skill `class-diagrams`, with `project-conventions`
- Inputs: the uncommitted working tree of `slice/platform-error-cases` on
  top of `1a1dca6` (`git diff`):
  `packages/core/src/session/leadership/kept-branch.ts`,
  `packages/core/src/session/leadership/merge-coordinator.ts`,
  `docs/platform/04-design/to-be-refactoring.md` (the L9 row), `CHANGELOG.md`
  (one line under "Changed"). Read with them:
  `docs/platform/04-design/diagrams/class-design-leadership.puml`,
  `class-design-domain-values.puml`, `class-design-session.puml`, the rest
  of `packages/core/src/session/`, `.dependency-cruiser.cjs`, and the rows L9
  of `platform-06-architecture-and-adr-liveness.md` and G11 of
  `platform-06-protocol-5g-rules.md`
- Verdict: approved with corrections

The change does what L9 asks and changes no behaviour: the JavaScript
emitted for the two files is the same, character for character, before and
after. Every record that the leadership diagram draws now exists in the code
under the same name with the same fields. The remainder of G11 was already
fixed. The corrections are minor: two attributes of the same diagram still
name a type that the code does not hold (F1), and the doc comments can say a
little more (F2, F3).

## Findings

| ID  | Checklist item                    | Severity | Location                                                                                                                    | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Proposed correction                                                                                                                                                                                                                                                                                                 |
| --- | --------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | class-diagrams M4, M5 (before L9) | minor    | `class-design-leadership.puml:59` and `:110`; `leadership/election.ts:105`; `leadership/group-meeting.ts:66`                | Two attributes of the diagram still have the defect that L9 named for `mergeStarted : Envelope`. `Election.heldEntries : Envelope[0..16] {ordered}` is in the code `{ readonly entry: Entry; readonly e: Epoch }[]`: an entry with the epoch of its envelope, not an envelope. `GroupMeeting.seen : GroupSeen [0..1]` is in the code `{ readonly leader: ParticipantId; readonly timer: TimerId } \| undefined`: the leader named and a timer; no type `GroupSeen` exists (only `GroupSeenBody`, a message body, which has no timer). Neither is drawn as a record, so neither is an inline type that L9's change left. | Not in this change. When `Election` or `GroupMeeting` is next touched: either name the two records in the code and draw them (for example `HeldEntry`: entry, e; `SeenLeader`: leader, timer), or type the two attributes in the diagram as what the code holds. `ActionPipeline.afterGap` has the first shape too. |
| F2  | project-conventions (comments)    | minor    | `leadership/kept-branch.ts:42` and `:57`                                                                                    | The doc comment of `MergeStarted` is, word for word, the comment of the field `mergeStarted` fifteen lines below. It is accurate (`epoch` is `started.session.epoch`, the merge's epoch, line 98), but it says nothing of what the record is for: `resyncRequest` reads `epoch` to tell a sender still below the merge's epoch and `body.members` to tell that it is named, then sends `body` again (lines 173 to 181). The diagram's note says it ("sent again to a member that it names").                                                                                                                            | Keep one of the two as it is and let the other say the use, for example on the type: "The merge's EpochStarted that the kept leader sent, with the merge's epoch: sent again to a member that it names and that is still below that epoch (step 4)."                                                                |
| F3  | project-conventions (names)       | minor    | `leadership/merge-coordinator.ts:15` to `:19`, `:38`                                                                        | `RejoinAside` types two fields: `rejoinsAside`, requests kept aside while the leader catches up (line 258), and `Merge.returner`, the request that started a merge and that nothing keeps aside (lines 280 and 292). The name fits the first only; the comment covers both ("kept aside or answered as a merge's returner"), so it is accurate, and "returning" holds, since `joinRequest` drops a request with no `group`. The diagram already draws both uses with this name, so the code follows it.                                                                                                                 | None needed. If the name is felt to mislead, rename in the code and the diagram together (for example `Rejoin`), in another change.                                                                                                                                                                                 |
| F4  | class-diagrams M2 (before L9)     | minor    | `class-design-leadership.puml`, `Merge --> "0..1" RejoinAside : returner`, `LeadershipRunner --> "1" LeadershipHost : host` | These two associations have a multiplicity on one end only; every composition of the diagram has both.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Not in this change: `Merge "1" --> "0..1" RejoinAside : returner` when the diagram is next rendered.                                                                                                                                                                                                                |
| F5  | project-conventions M5            | minor    | `docs/platform/04-design/to-be-refactoring.md:273`                                                                          | The row is accurate: `MergeStarted` and `MergedIn` are in `kept-branch.ts`, `RejoinAside` and `MergePhase` in `merge-coordinator.ts`. It lists four of the records; L9 also named `Keeping`, `Beat` and `Outsiders`, which are typed and drawn too (`kept-branch.ts:20`, `group-meeting.ts:11`, `catch-up.ts:21`). A reader checks L9 against this row.                                                                                                                                                                                                                                                                 | Optional: "`MergeStarted`, `MergedIn`, `Keeping` in `KeptBranch`; `RejoinAside`, `MergePhase`; `Beat`, `Outsiders`".                                                                                                                                                                                                |

No finding on the CHANGELOG line: it is under `[Unreleased]`, "Changed", and
says what the change does ("named records in the code, as the leadership
class diagram draws them").

## Records of the diagram against the code

| Record in `class-design-leadership.puml`                                                                          | Code                                                                            | Result |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------ |
| `Keeping`: own, other : GroupSummary; admission : MergeAdmission; epoch : Epoch                                   | `kept-branch.ts:20`, exported interface, the same four readonly fields          | same   |
| `MergedIn`: other, own : GroupSummary; epoch : Epoch; refused : EpochStartedBody [0..1]                           | `kept-branch.ts:35`, the same, `refused?`                                       | same   |
| `MergeStarted`: body : EpochStartedBody; epoch : Epoch                                                            | `kept-branch.ts:43` (new), the same two readonly fields                         | same   |
| `RejoinAside`: link : LinkId; body : JoinRequestBody                                                              | `merge-coordinator.ts:16` (new, exported), the same two readonly fields         | same   |
| `Beat`: leader : ParticipantId; merging : ParticipantId [0..1]; e : Epoch                                         | `group-meeting.ts:11`, `merging: ParticipantId \| undefined`                    | same   |
| `Outsiders`: leader : ParticipantId; above : Epoch; members : ParticipantId[0..8]                                 | `catch-up.ts:21`, `members: readonly ParticipantId[]`                           | same   |
| `Merge`: summaries [0..2], partner [0..1], returner : RejoinAside [0..1], view, returned, phase, timer            | `merge-coordinator.ts:35`, `returner?: RejoinAside`, the other fields unchanged | same   |
| `MergePhase <<union>>`: undecided, keeping {keeping}, keptByOwnLeader, awaitsSnapshot, inBoth {keptLeader, above} | `merge-coordinator.ts:58` to `:63`, five variants with these fields             | same   |
| `KeptBranch.mergeStarted : MergeStarted [0..1]`; `*-- "0..1" MergeStarted`                                        | `kept-branch.ts:58`, `MergeStarted \| undefined`                                | same   |
| `MergeCoordinator.rejoinsAside : RejoinAside[*] {ordered}`; `*-- "0..*" RejoinAside`                              | `merge-coordinator.ts:85`, `RejoinAside[]`                                      | same   |

Inline object types left in `packages/core/src/session/leadership/`
(`grep -rn "{ readonly" packages/core/src/session/ | grep -v test`):
`election.ts:21` and `merge-coordinator.ts:59` to `:63` (variants of `Role`
and `MergePhase`, drawn as unions, not records), `merge-coordinator.ts:508`
(a parameter), `election.ts:105` and `group-meeting.ts:66` (F1). None is
drawn as a record.

`packages/core/src/session/action-pipeline.ts:29`, the second variant of
`KeptAside` (`{ readonly link: LinkId; readonly body: JoinRequestBody }`),
has the shape of `RejoinAside` and should not use it, for two reasons.
The dependency goes the other way: `leadership/parts.ts:7` imports
`ActionPipeline` from `../action-pipeline.ts`, and `action-pipeline.ts`
imports nothing from `leadership/` (its imports: domain, ports, protocol,
`app-adapter.ts`, `mesh-runner.ts`); importing `RejoinAside` would make the
pipeline depend on a part of the leadership, a cycle. No rule of
`.dependency-cruiser.cjs` would refuse it (it has no rule on cycles and none
between `session/` and `session/leadership/`), so the direction is held by
the design only. And the meaning differs: `KeptAside` keeps any join
request that reached a new leader, which `leaderChanged` hands to `admit`
(lines 420 to 423), not a returning member's request for a merge. It is a
union variant, told by `'link' in kept`, and `class-design-session.puml:899`
draws `keptAside : Envelope[*] {ordered}`, not a record.

Remainder of G11: fixed, before this change. `grep -n "histor\|P-FORK"
docs/platform/04-design/diagrams/class-design-domain-values.puml` gives, in
the note of `Branches`, lines 168 and 169: "the histories keeping their
latest MAX_HISTORY starts (P-FORK-04)."; the old text ("the histories being
cut at their base") is gone. `git status --short docs` shows only
`to-be-refactoring.md` modified, so that note is committed (last commit on
the file: `e63056f`), and the SVG is up to date (diagram check below).

## Checks

All run in the devcontainer image through the `dr` helper, on the working
tree.

| Command                                                                                                                                       | Result                                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dr npx tsc -p packages/core --noEmit`                                                                                                        | exit 0, no output                                                                                                                                         |
| `dr npx oxlint --type-aware packages/core/src`                                                                                                | "Found 0 warnings and 0 errors." on 126 files, 265 rules; exit 0                                                                                          |
| `dr npx vitest run --project unit --project integration`                                                                                      | "Test Files 50 passed (50)", "Tests 1039 passed (1039)"; exit 0                                                                                           |
| `gate` (Prettier on the whole repository, `npm run typecheck`, `npm run lint`, `node scripts/check-traceability.mjs`)                         | "gate ok"; exit 0                                                                                                                                         |
| `dr npx depcruise packages apps tests`                                                                                                        | "no dependency violations found (269 modules, 1150 dependencies cruised)"; exit 0                                                                         |
| `dr npm run docs:diagrams:check` (the gate script does not run it)                                                                            | "All 32 diagram(s) compile and their SVGs are up to date."; exit 0                                                                                        |
| `dr npx prettier --check CHANGELOG.md docs/platform/04-design/to-be-refactoring.md packages/core/src/session/leadership`                      | "All matched files use Prettier code style!"                                                                                                              |
| Emitted JavaScript of `kept-branch.ts` and `merge-coordinator.ts`, `git show HEAD:` against the working tree, each through Vite's transformer | identical for both files (8,979 and 31,551 characters): the change is types only                                                                          |
| `git diff --stat`                                                                                                                             | 4 files, 29 insertions, 14 deletions; in the two `.ts` files only two interface declarations and three type annotations; no `.puml` or `.svg` in the diff |

## Checklist results

| Item                             | Result (pass, fail, n/a) | Note                                                                               |
| -------------------------------- | ------------------------ | ---------------------------------------------------------------------------------- |
| class-diagrams B1                | pass                     | No diagram in the change; all 32 compile and their SVGs are up to date.            |
| class-diagrams B2, B3            | pass                     | No dependency added; depcruise finds no violation.                                 |
| class-diagrams M1, M3, M7, M8    | pass                     | The records of the diagram are the types of the code, each once.                   |
| class-diagrams M2                | pass with F4             | Before this change.                                                                |
| class-diagrams M4, M5            | pass with F1             | For the records, the code and the diagram agree; two attributes outside L9 do not. |
| class-diagrams M6                | n/a                      | Design model.                                                                      |
| class-diagrams m1, m2            | pass                     | Not changed.                                                                       |
| project-conventions B1, B2, B8   | pass                     | English; no new file; no secret or personal data.                                  |
| project-conventions B3, B4       | pass                     | Diagram check above.                                                               |
| project-conventions B5a, B5b     | n/a                      | No scenario, diagram or test added; the traceability check passes.                 |
| project-conventions B6, B7       | pass                     | No import added; no choice that needs an ADR.                                      |
| project-conventions M1 to M4, M6 | n/a                      | No file named, no commit yet, no user-facing string, no skill, no feature.         |
| project-conventions M5           | pass                     | The CHANGELOG line is under `[Unreleased]`, "Changed"; F5 for the to-be row.       |
| project-conventions m1, m2       | n/a                      |                                                                                    |
| project-conventions m3           | pass                     | Prettier passes on the whole repository (gate).                                    |

## Notes outside the checklist

- `.devcontainer/devcontainer-lock.json` is untracked in the working tree
  and is not part of this change; it should not go into its commit.
- `MergeStarted` and `MergedIn` are not exported, `Keeping` and
  `RejoinAside` are: each matches its use (`Keeping` is read by
  `merge-coordinator.ts`, `RejoinAside` types the exported `Merge`).
- The helper `gate` does not check diagram freshness; it was run apart.

## Corrections after this review

| Finding | Status                                                                                                                                |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| F1      | Deferred: predates L9; the attributes `heldEntries` and `seen` are corrected when `Election` and `GroupMeeting` are next touched.     |
| F2      | Fixed: the comment of `MergeStarted` says its use, the EpochStarted sent again to a member whose `ResyncRequest` is below that epoch. |
| F3      | No change, as recommended.                                                                                                            |
| F4      | Deferred with F1: predates L9.                                                                                                        |
| F5      | Fixed: the to-be row lists the seven records.                                                                                         |
