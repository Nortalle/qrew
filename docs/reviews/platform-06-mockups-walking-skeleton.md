# Review: mockups, walking skeleton change (mockups)

- Date: 2026-12-20
- Reviewer: subagent, skill `mockups`
- Inputs: `git diff main...slice/platform-walking-skeleton -- docs/platform/03-mockups/README.md`
  (SC-01 added to `sc-04-display-name` in the inventory and in the scenario
  coverage table); `docs/platform/03-mockups/sc-04-display-name.svg`,
  `features/platform/session-creation.feature` (SC-01),
  `features/platform/display-names.feature` (SC-04, SC-05),
  `docs/platform/01-requirements/README.md` (I-03),
  `docs/platform/05-testing/traceability.md` (Scenarios row SC-01, Mockup
  states row `sc-04-display-name`), `CLAUDE.md`, project-conventions. The
  mockup was rendered to PNG with headless Chromium in docker (900 × 730) and
  inspected.
- Verdict: approved with corrections

## Findings

| ID  | Checklist item | Severity | Location                                                                              | Finding                                                                                                                                                                                                                                                                                                                                             | Proposed correction                                                                                                                                                                                                               |
| --- | -------------- | -------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | M6             | major    | `docs/platform/03-mockups/sc-04-display-name.svg:4`; `README.md:101`, `README.md:341` | The README now traces `sc-04-display-name` to SC-01, SC-04 and SC-05, but the `Traces` comment of the SVG still reads `SC-04, SC-05`. The skill requires the `Traces` comments and the README to agree. The SVG caption (`:6`) also names only SC-04.                                                                                               | Change the comment to `<!-- Traces: SC-01, SC-04, SC-05 -->` (and the caption if it lists scenarios).                                                                                                                             |
| F2  | B2             | minor    | `docs/platform/03-mockups/README.md:341`, Note column of the SC-01 row                | SC-01 has three `Then` outcomes (Ana is the only participant, Ana is the leader, the app runs). None is visible or announced on `sc-04-display-name`; they are shown by `sc-17-session-running(-desktop)`. The screen is only the creator's step before them (I-03, annotation Notes), and it is drawn for the newcomer (Ben), not for the creator. | Keep the trace, but fill the empty Note cell, e.g. "sc-04: creator's name step (I-03) before the session; the outcomes are on sc-17". Optionally say in the SVG Notes that the creator's screen is identical with the same field. |

## Checklist results

| Item | Result | Notes                                                                                                                                                                                                                                                 |
| ---- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1   | pass   | SC-01 remains traced by four mockups; the inventory row and the coverage row agree (both list `sc-04-display-name` for SC-01). No scenario lost its trace.                                                                                            |
| B2   | pass   | Adding SC-01 contradicts nothing: I-03 says creating a session counts as joining it, so the creator chooses a name or gets the default; the screen's Notes say so. Outcomes of SC-01 are on sc-17 (F2, minor).                                        |
| M6   | fail   | F1. README, inventory, coverage table and `docs/platform/05-testing/traceability.md` (Scenarios row SC-01 lists `sc-04-display-name`; Mockup states row lists SC-01, SC-04, SC-05) all agree with each other, so only the SVG comment is out of step. |
| m2   | fail   | The SVG has `<title>`, `<desc>` and a `Traces` comment, but the comment is stale (F1). The README diff alone is otherwise well formed (Prettier-aligned tables).                                                                                      |

Items B3, B4, M1 to M5 and m1 do not bear on this README-only change; the
mockup itself was not altered and was rendered only to confirm what it shows.
