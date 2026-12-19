---
name: gherkin-scenarios
description: >-
  Writes and reviews the Step 1 requirements of the platform or of an app:
  user stories, Gherkin scenarios with stable IDs (SC-xx, <APP>-SC-xx), and
  their coverage of the framing's scope. Contains a producer guide and a
  reviewer checklist. Use it when starting Step 1 for the platform or an app,
  when a scenario is added, changed or removed, and to review requirements.
  Triggers: "Step 1", "requirements", "user stories", "Gherkin", "scenario",
  "feature file", "acceptance criteria", "SC-", "review the scenarios",
  "étape 1", "exigences", "récits utilisateur", "scénarios", "critères
  d'acceptation".
---

# Gherkin scenarios

Step 1 turns the frozen framing into testable behaviour. User stories say who
needs what and why; Gherkin scenarios say exactly what can be observed. Every
later artifact (diagrams, mockups, tests) traces back to a scenario ID.
Folder layout, naming and ID formats come from the `project-conventions`
skill; what is in scope and which words to use come from the framing
(`framing` skill).

## Producer guide

### 1. Files

| File                                     | Content                                                       |
| ---------------------------------------- | ------------------------------------------------------------- |
| `docs/<scope>/01-requirements/README.md` | User stories, scenario index, scope coverage, interpretations |
| `features/<scope>/<capability>.feature`  | The scenarios, one file per capability, named in kebab-case   |

`<scope>` is `platform` or `apps/<app>` in `docs/`, and `platform` or
`apps/<app>` in `features/`. The README links to every feature file and to the
framing; each feature file names the user stories and scope items it traces
to in its description.

### 2. User stories (in the README)

- IDs: `US-01`, ... for the platform, `<APP>-US-01` for an app. Never reused or
  renumbered, like scenario IDs.
- Form: "As a `<user>`, I want `<capability>`, so that `<benefit>`." The user
  is one of the framing's users or a glossary term for a person (participant,
  creator, newcomer, app developer). The benefit names a goal (`G1`, ...).
- One table: ID, story, scope items (`IN-xx`), goals, scenarios.
- Just enough: one story per need of the scope, no story that no in-scope item
  supports.

### 3. Scenarios (in the feature files)

- One `Feature:` per file; its description holds the user story sentence and a
  `Traces:` line with the `US-xx` and `IN-xx` it covers.
- Each scenario is tagged with exactly one ID: `@SC-01` for the platform,
  `@TTT-SC-01` for an app. IDs are sequential across the whole scope, never
  reused; a removed scenario stays in the index marked "removed".
- Declarative, not imperative: describe what the participant does and sees in
  domain words, never buttons, screens, CSS selectors, function names or
  message formats. "Ben joins under the display name Ben", not "Ben types Ben
  in the name field and taps OK".
- Use glossary terms only, with their exact spelling; no synonyms (session,
  not room; participant, not peer; link, not connection). A needed term that
  the glossary lacks is a finding against the framing, not a new word.
- One behaviour per scenario: one `Given` block (context), one `When` block
  (the event), one `Then` block (observable outcomes). `And` and `But`
  continue a block. A second event means a second scenario.
- `Then` steps are observable by a participant or by a test through the
  platform (what each device shows, which participants have a link, what the
  app is told). No hidden internals.
- Concrete examples: named people (Ana, Ben, Chloe, Dan, Eva), real numbers
  from the framing (8 participants, 10 seconds). Present tense, no "should".
- `Scenario Outline` with `Examples` when only data varies; each example row is
  covered by the scenario's single ID.
- `Background` only for context shared by every scenario of the file, at most
  a few steps.
- An expected failure is a scenario too: the framing's error list, refusals,
  limits.
- Nothing outside the framing's scope; no behaviour the framing leaves to an
  open question. Where the scope is silent or ambiguous, write the
  interpretation down (section 4) instead of inventing silently.

### 4. Coverage and interpretations (in the README)

- **Scenario index:** ID, title, feature file, user story, scope items.
- **Scope coverage:** every in-scope item of the framing, with the scenarios
  that cover it, or the reason it has none here (covered by an app's own
  requirements, checked outside Gherkin, or a design detail for a later step).
- **Success criteria:** every success criterion (`K1`, ...) with the scenarios
  that support it, or "checked outside Gherkin" and how.
- **Interpretations:** `I-01`, ...; each one states what the scope left open,
  the reading the scenarios apply, and the scope item concerned. The
  maintainer validates them with the step; a rejected interpretation changes
  the scenarios.
- **Not covered by scenarios:** requirements that are true but not behaviour
  (for example "adding an app needs no platform change"), with where they are
  checked.

## Reviewer checklist

Read the requirements README, every feature file of the scope, the framing
(`README.md`, `scope.md`, `glossary.md`) and `CLAUDE.md`. Answer each item
pass, fail or n/a.

### Blocking

1. B1 Every scenario has exactly one ID tag in the right format, IDs are
   unique, and every ID in the index matches a tagged scenario and vice versa.
2. B2 Every in-scope item of the framing is covered by at least one scenario,
   or the README gives a valid reason why not.
3. B3 No scenario describes behaviour that the framing puts out of scope,
   contradicts a constraint, assumption or decision, or settles an open
   question of the framing.
4. B4 Every feature file is valid Gherkin (one `Feature`, scenarios with
   `Given`, `When`, `Then`; outlines with `Examples` whose columns match the
   placeholders).

### Major

5. M1 Every scenario tests one behaviour: one `Given`, one `When` and one
   `Then` block, and its title says what it checks.
6. M2 Scenarios are declarative: no UI controls, screens, code identifiers or
   message formats.
7. M3 Every `Then` step is observable by a participant or by a test through
   the platform, and is precise enough to fail.
8. M4 Scenarios use glossary terms only, with no synonyms; any missing term is
   reported.
9. M5 Every user story follows the form, names a framing user or glossary
   person and a goal, and traces to scope items and scenarios that exist.
10. M6 Every place where a scenario goes beyond the literal scope is listed as
    an interpretation, and every interpretation is applied consistently by the
    scenarios.
11. M7 The expected failures listed in the framing (errors, limits, refusals)
    each have a scenario.
12. M8 Every success criterion is either supported by scenarios or marked as
    checked outside Gherkin with how.

### Minor

13. m1 Examples are concrete (named people, framing numbers); no "should".
14. m2 Each feature file description has the story sentence and a `Traces:`
    line; links in the README resolve.
15. m3 Outlines are used where only data varies, and backgrounds hold only
    context shared by every scenario of their file.
