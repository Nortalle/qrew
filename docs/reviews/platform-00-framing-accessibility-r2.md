# Review: platform framing, accessibility amendment, second review (framing)

- Date: 2026-12-20
- Reviewer: subagent, skill `framing`
- Inputs: working-tree diff against `HEAD` of `docs/platform/00-framing/` and
  `CHANGELOG.md` (G9, K10, C9, IN-19, D-11, D-12, R-18, Q-10, Q-05 removed);
  context: the whole framing (`README.md`, `scope.md`, `glossary.md`,
  `risks.md` in `docs/platform/00-framing/`), `CLAUDE.md`,
  `.claude/skills/framing/SKILL.md`, `.claude/skills/project-conventions/SKILL.md`,
  the first report `docs/reviews/platform-00-framing-accessibility.md`.
  ADRs 0011 to 0013 were only checked for resolving links (reviewed
  separately).
- Verdict: approved with corrections

## Status of the first report's findings

| First finding | Status                   | Evidence                                                                                                                                                                                                                                                                                                                                              |
| ------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1            | deferred with a plan     | Planned as a separate Step 1 amendment (produce, review with `gherkin-scenarios`, show, freeze) after this framing change is frozen. The plan is acceptable and does not block this change: Step 1 is the next consumer, D-11 affects Step 3 first, and Q-10 is answered "before Step 3". The plan is not written in the deliverable itself (see N3). |
| F2            | fixed (deferred to Q-10) | R-18 (high, high) names the barrier, its sources and its mitigations; G9 is bounded "within the limits of the QR handshake"; Q-10 asks the maintainer whether help aiming the camera counts, with a proposal, owner and moment, and does not block Step 1. K10 is not yet bounded the same way (see N1).                                              |
| F3            | fixed, one gap left      | K10 now checks 200% zoom, reflow at 320 CSS pixels and Windows forced colors mode. High contrast on mobile and the browser used for forced colors are not stated (see N2).                                                                                                                                                                            |
| F4            | fixed                    | K10 lists the five axe-core tags, names three screen reader and browser pairings that all fall within C5 (VoiceOver with iOS Safari, TalkBack with Android Chrome, NVDA with Windows Chrome), and says "every state reached by a scenario".                                                                                                           |
| F5            | fixed                    | D-12 now says the ADRs are proposed and become accepted when this framing change is frozen.                                                                                                                                                                                                                                                           |
| F6            | fixed                    | C9 carries the "accessibility first" rule with its source (D-11, 2026-12-20); IN-19 now adds a traceable capability ("every message that tells a participant something can also be perceived without sight").                                                                                                                                         |
| F7            | fixed                    | K10 and R-18 link the W3C WCAG 2.2 Recommendation and the axe-core tag list, each checked 2026-12-20.                                                                                                                                                                                                                                                 |

## Findings

| ID  | Checklist item | Severity | Location                             | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                         | Proposed correction                                                                                                                                                                                                                                                   |
| --- | -------------- | -------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N1  | B4             | minor    | `README.md` K10; G9; `risks.md` R-18 | G9 accepts limits at the QR handshake (R-18, Q-10), but K10 still requires that the manual check of every scenario "finds no barrier" with each screen reader, including the joining and reconnection scenarios. Read literally, K10 can fail by design where G9 already accepts a limit. Lowered from major: G9 and R-18 state the gap openly, and Q-10 will settle it before Step 3.                                                          | Bound K10 like G9, for example "... finds no barrier, apart from the help with aiming the camera that [Q-10](scope.md#open-questions) accepts"; update the wording when Q-10 is answered.                                                                             |
| N2  | B3             | minor    | `README.md` K10, G9                  | G9 promises that people using "a high contrast mode" can take part, but K10 checks only Windows forced colors mode, without naming the browser (forced colors applies to Chrome and Firefox on Windows in C5). The mobile browsers of C5, which a mobile-first platform relies on most, have no contrast check (iOS "Increase Contrast", Android "High contrast text"). WCAG 2.2 AA does not require these modes, so this is a G9 promise only. | Name the browser for the forced colors check (for example "Windows Chrome in forced colors mode"), and either add the iOS and Android contrast settings to the manual check of K10 or restrict "high contrast mode" in G9 to "Windows high contrast (forced colors)". |
| N3  | Outside        | minor    | `CHANGELOG.md`; framing              | The planned Step 1 amendment (former F1) is recorded nowhere in the deliverable: the frozen Step 1 README will not list IN-19, G9 or K10 until it is done, and a reader of the framing alone cannot tell that the gap is known.                                                                                                                                                                                                                 | State the follow-up in the framing commit message body (for example "Step 1 to be amended for IN-19, G9 and K10"), or add one line under `CHANGELOG.md` "Unreleased" if the maintainer prefers a durable trace.                                                       |

## Checklist results

| Item | Result (pass, fail, n/a) | Note                                                                                                                                                                                                                           |
| ---- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| B1   | pass                     | No file moved; links between the four files intact.                                                                                                                                                                            |
| B2   | pass                     | G9 is served by IN-19 and checked by K10; IN-19 serves G9.                                                                                                                                                                     |
| B3   | pass                     | K10 is observable (axe-core tags, named pairings, zoom, reflow, forced colors); N2 on the high contrast part.                                                                                                                  |
| B4   | pass                     | No contradiction that blocks: C9, D-11, IN-19 and K10 agree on WCAG 2.2 AA; N1 on the K10 wording versus G9 and R-18.                                                                                                          |
| B5   | pass                     | Q-07, Q-09 and Q-10 do not block Step 1. Q-10 decides a mockup and design matter (Step 3); IN-19 already gives the Step 1 amendment enough to write against.                                                                   |
| B6   | pass                     | WCAG 2.2 and axe-core tags cited with a check date; R-18 marks the screen-reader aiming claim **unconfirmed**; no new browser claim without a source.                                                                          |
| M1   | pass                     | R-18 and Q-10 use glossary terms (QR handshake, in-page scanner, connection data); "screen reader", "forced colors", "zoom" are generic terms.                                                                                 |
| M2   | pass                     | Q-10 has a proposal, an owner (maintainer) and a moment (before Step 3); the renumbering note "Q-05 is now D-11" is correct.                                                                                                   |
| M3   | pass                     | C9 names its source (D-11, 2026-12-20); React, React Aria and Tailwind CSS are a decision with ADRs (D-12), not a constraint.                                                                                                  |
| M4   | pass                     | IN-19 adds no feature beyond G9.                                                                                                                                                                                               |
| M5   | pass                     | R-18 has likelihood, impact, mitigation, step and source; it is a risk (whether people can join without help is unconfirmed), while the camera requirement itself stays a limitation (AS-04, OUT-16).                          |
| M6   | pass                     | How a participant who cannot see or aim the camera joins is now covered by R-18 and Q-10.                                                                                                                                      |
| m1   | pass                     | Vision unchanged and consistent with G9.                                                                                                                                                                                       |
| m2   | pass                     | G9, K10, C9, IN-19, D-11, D-12, R-18, Q-10 are sequential and unique; Q-05 is not reused. Cross-file links resolve, including the three ADR links of D-12 and `scope.md#decisions-taken-during-framing` and `#open-questions`. |

## Notes outside the checklist

- **R-18 and the spike:** the producer guide asks to mark "Spike" for every
  risk that real devices can settle. The platform spike has already run, so
  R-18 is rightly settled by the Step 6 manual tests of K10; a short check
  with a screen reader user during Step 3 (mockups) would give Q-10 evidence
  earlier.
- **Scan time limit:** R-18 asks for an adjustable "scan time limit"
  (WCAG 2.2.1), but no time limit is defined in the framing yet; Step 4 should
  say whether connectivity checks or offers expire, as already noted in the
  first report.
- **`CLAUDE.md`:** its "Proposed stack" still does not list React, React Aria
  Components, Tailwind CSS or axe-core. Only the maintainer changes
  `CLAUDE.md`; updating the list when ADRs 0011 to 0013 are accepted keeps it
  consistent with D-12. The `framing` skill's reviewer does not judge the
  ADRs.
- **CHANGELOG:** the entries match the diff. "Tailwind CSS v4" appears only in
  `CHANGELOG.md`, not in D-12; harmless if ADR-0013 states the version.
- **Tic-tac-toe framing** inherits D-11 and C9 through "the shell and every
  app"; it should say so when next amended (target size, WCAG 2.5.8, for the
  grid).
