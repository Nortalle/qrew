# Review: platform design classes, walking skeleton change (class-diagrams)

- Date: 2026-12-20
- Reviewer: subagent, skill `class-diagrams`
- Inputs: commit "docs(design): let defaultDisplayName take 0 to 8 members"
  (`git diff main...slice/platform-walking-skeleton` on
  `class-design-domain-values.puml` and `.svg`). References read: the diagram's
  `' Traces:` comment (SC-01, SC-04, SC-05, and others), the design README
  (components table, line for `DisplayNames`), interpretation I-03 in
  `docs/platform/01-requirements/README.md`, `features/platform/display-names.feature`
  and `session-creation.feature`, `sequence-admission.puml`,
  `packages/core/src/domain/display-names.ts` and its test, `CHANGELOG.md`.
- Rendering: `bash scripts/diagrams.sh check --docker`: "All 28 diagram(s)
  compile and their SVGs are up to date." The `.puml` was rendered to PNG in
  the devcontainer image (outside the repository) and inspected: the new note
  is attached to `DisplayNames`, nothing overlaps.
- Verdict: approved (two minor remarks)

## Findings

| ID  | Checklist item | Severity | Location                                                                                           | Finding                                                                                                                                                                                                                                                                                                                                                     | Proposed correction                                                                                                                      |
| --- | -------------- | -------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | m1             | minor    | `class-design-domain-values.puml:74-77`                                                            | The note only says what happens with no members ("Participant 1"). The rule that SC-05 and the code state (the lowest "Participant n" that no member's name has) is not on the diagram, so the `0..8` operation reads as the creator's case only. The code also accepts any number of members, while a newcomer is admitted with at most 7 members present. | Word the note as the rule: "Participant n, n the lowest number no member's name uses; no members for the creator (I-03): Participant 1." |
| F2  | M5             | minor    | `docs/platform/04-design/README.md` components table, row `Leadership`, `Branches`, `DisplayNames` | The row says "default display name (SC-05)" and does not mention the creator's case (I-03, SC-04 and SC-01 in the Traces) that the change adds to the diagram. `sequence-admission` shows the newcomer's call only; no sequence shows the creator's.                                                                                                        | Write "default display name (SC-05; the creator's, I-03)" in the row.                                                                    |

## Checklist results

| Item                                                                                                       | Result (pass, fail, n/a) | Note                                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1 compiles, SVG up to date, real UML class diagram                                                        | pass                     | `diagrams.sh check --docker` passes; the SVG changed with the `.puml`; still a real class diagram.                                                                                 |
| B2 traced concepts present, nothing contradicts a scenario, the scope or a decision                        | pass                     | `0..8` agrees with I-03 (the creator joins with no member) and with the code (`defaultDisplayName([])` gives "Participant 1", tested). SC-05 is unchanged. The limit of 8 is kept. |
| B3 dependency direction                                                                                    | pass                     | `DisplayNames ..> Participant` stays inside the domain package.                                                                                                                    |
| M1 glossary names, absences explained                                                                      | pass                     | No class added or renamed.                                                                                                                                                         |
| M2 multiplicities and meaning                                                                              | pass                     | The parameter multiplicity `[0..8]` matches the scope; see F1 for the sharper bound.                                                                                               |
| M3 composition, aggregation, generalization                                                                | pass                     | Unchanged.                                                                                                                                                                         |
| M4 attributes needed, domain types                                                                         | pass                     | Unchanged.                                                                                                                                                                         |
| M5 Traces, README and diagram agree                                                                        | pass (with F2)           | The Traces comment already lists SC-01, SC-04 and SC-05; the README row does not mention I-03 (F2). The CHANGELOG records the change.                                              |
| M6 first three normal forms                                                                                | n/a                      | Design model.                                                                                                                                                                      |
| M7 no redundancy                                                                                           | pass                     | The new note repeats no other fact.                                                                                                                                                |
| M8 invariants in domain classes, entities and value objects match the DDD section, value objects immutable | pass                     | The service stays static and pure, and returns a new `DisplayName`.                                                                                                                |
| m1 notes hold the constraints                                                                              | pass (minor, F1)         | A note was added for the I-03 case; the numbering rule is missing.                                                                                                                 |
| m2 readable                                                                                                | pass                     | The note sits under `DisplayNames`, with no crossing connector. The diagram is still very wide (2833 px), as noted in the earlier review.                                          |

## Notes outside the checklist

- `display-names.test.ts` covers only the empty case (I-03); the numbering with
  taken names (SC-05) has no unit test yet.
