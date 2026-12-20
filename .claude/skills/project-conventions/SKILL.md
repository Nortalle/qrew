---
name: project-conventions
description: >-
  Repository-wide conventions for Qrew: language, folder layout, file naming,
  diagrams, ADRs, scenario IDs and traceability, reviewer reports, commits,
  i18n, dependency direction, and the shape of project skills. Contains a
  producer guide and a reviewer checklist. Use it before creating, moving or
  renaming any file, before writing a commit, when creating a new project
  skill, and to review any deliverable or change for convention compliance.
  Triggers: "project conventions", "where does this file go", "how do I name",
  "commit message", "check conventions", "review the skeleton", "review this
  change against the conventions", "create a new skill", "reviewer report",
  "conventions du projet", "où mettre ce fichier", "comment nommer",
  "message de commit", "vérifie les conventions", "nouveau skill".
---

# Project conventions

This skill is the single reference for how the Qrew repository is organized.
Other skills (Gherkin, diagrams, mockups, tests, ADRs) cover the content of
their artifacts; this one covers where things go, how they are named and how
they link together. `CLAUDE.md` holds the process rules; this skill makes them
concrete and checkable.

## Producer guide

### 1. Language

- Everything committed is English: docs, code, comments, identifiers, commit
  messages, Gherkin, skills, reviewer reports. Only exception: translation
  message catalogs for non-English locales (for example the French catalog).
- User-facing strings never appear in code. They live in message catalogs:
  English is the source locale, French the first translation. One catalog for
  the platform, one per app.

### 2. Layout

```text
.claude/skills/<skill-name>/SKILL.md
.devcontainer/                 pinned toolchain (Node, Java, Graphviz, PlantUML)
.github/                       workflows, templates, CODEOWNERS, dependabot
docs/platform/<step>/          platform step documents
docs/apps/<app>/<step>/        app step documents
docs/decisions/                ADRs (MADR)
docs/reviews/                  reviewer reports
features/platform/             platform Gherkin
features/apps/<app>/           app Gherkin
packages/core|sdk|ui-kit/      shared packages
apps/shell|<app>/              runnable apps
tests/unit|integration|e2e/    cross-package tests
scripts/                       tooling scripts
public/                        static assets
```

Step folders are exactly: `00-framing`, `01-requirements`, `02-analysis`,
`03-mockups`, `04-design`, `05-testing`. Do not invent other top-level folders;
propose them in an ADR first.

### 3. File naming

- Folders and files: `kebab-case`, lowercase, ASCII. Exceptions: the standard
  community files (`README.md`, `CLAUDE.md`, `CHANGELOG.md`, ...) and
  `SKILL.md`.
- Step documents: one main `README.md` per step folder; extra documents use
  descriptive kebab-case names (`glossary.md`, `message-protocol.md`).
- Diagrams: `<step-folder>/diagrams/<kind>-<subject>.puml`, where `<kind>` is
  `usecase`, `class`, `sequence`, `state`, `activity` or `component`
  (`state-session.puml`, `sequence-qr-handshake.puml`). The rendered
  `<same-name>.svg` sits next to it.
- Mockups: `03-mockups/<scenario-id-lowercase>-<state>.<ext>` so the scenario
  is in the name (`sc-03-scanning.svg`, `ttt-sc-02-board-full.svg`).
- ADRs: `docs/decisions/NNNN-short-title.md`, four digits, never renumbered.
- Feature files: `features/<scope>/<capability>.feature`.
- Feasibility spikes: code on a branch `spike/<scope>-<topic>` (for example
  `spike/platform-qr-handshake`), never merged into `main`; results in
  `docs/<scope>/00-framing/spike.md`.
- Step 6 slices: code on a local branch `slice/<scope>-<slice>` (for example
  `slice/platform-walking-skeleton`), merged into `main` with `--ff-only` once
  the maintainer validates the slice; the plan in
  `docs/<scope>/05-testing/slices.md` (`implementation` skill).
- Reviewer reports: `docs/reviews/<scope>-<NN>-<skill>.md`, where `<scope>` is
  `platform`, `repo` or the app name and `<NN>` the step number (`00` for the
  `repo` scope), for example `platform-01-gherkin-scenarios.md`. One report per
  step and skill; a step reviewed by several skills has several reports.
  When a step and skill have several reports, a kebab-case suffix names the
  part reviewed (`platform-01-gherkin-scenarios-accessibility.md`,
  `repo-00-project-conventions-step5-skills.md`); in Step 6 the suffix is the
  slice name, or `plan` for the slice plan
  (`platform-06-implementation-walking-skeleton.md`). Re-reviews append
  `-r2`, `-r3`.

### 4. Diagrams

- PlantUML only, real UML: use case, class, sequence, state, activity,
  component. No
  flowchart approximation of a state or activity diagram.
- `@startuml` without a name. One diagram per file.
- First line after `@startuml`: a `title`. Add a comment line
  `' Traces: SC-01, SC-04` (or `TTT-SC-02`) listing the scenarios the diagram covers.
- Render with `npm run docs:diagrams` (local, pinned PlantUML; never a public
  server, never an online editor). Commit the `.puml` and `.svg` together.
- Embed in Markdown with a relative link: `![Session states](diagrams/state-session.svg)`.
- Never edit an SVG by hand. Never commit an SVG without its `.puml`.

### 5. Scenario IDs and traceability

- Platform scenarios: `SC-01`, `SC-02`, ...
- App scenarios: `<APP>-SC-01`, where `<APP>` is a short uppercase code
  declared in the app's `00-framing/` (tic-tac-toe: `TTT`, so `TTT-SC-01`).
- IDs are never reused or renumbered; a removed scenario keeps its ID marked as
  removed.
- In Gherkin, tag each scenario with its ID: `@SC-01`, `@TTT-SC-01`.
- Every diagram, mockup and test that covers a scenario cites its ID.
- The traceability matrix (scenario → diagrams, mockups, tests) lives in the
  `05-testing/` folder of its scope and is updated whenever an artifact is
  added.

### 6. Decisions

- An ADR, created from `docs/decisions/adr-template.md`, is needed for: any
  stack choice, any new runtime dependency, any new build, test or CI tool, any
  new top-level folder, and any deviation from this skill. Dev-only helper
  libraries within an already chosen tool (for example a Vitest plugin) do not
  need one.
- Choices made before Step 0 (the repository skeleton) count as covered while
  they are listed as provisional in `docs/decisions/README.md`; each one gets
  its ADR during Step 0 of the platform.
- Status lifecycle: `proposed` → `accepted` | `rejected`; later `deprecated` or
  `superseded by NNNN`. Update the index in `docs/decisions/README.md`.

### 7. Architecture rules

- Dependencies point one way: domain → nothing; app logic → domain, protocol,
  transport port; UI → app logic. Packages never import from `apps/`.
- The transport is a port (interface); WebRTC is one adapter, a fake transport
  is another for tests.
- The SDK stays minimal; it is frozen only after a second tiny app proves it.
- No feature outside the scope written in the `00-framing/` of the same scope
  (platform or app).

### 8. Commits and changes

- Conventional Commits: `type(scope): subject` or `type: subject`, imperative,
  lowercase subject, no final period, at most 72 characters. The scope is
  optional; use it when the change belongs to one area.
- Types: `feat`, `fix`, `docs`, `test`, `refactor`, `build`, `ci`, `chore`,
  `perf`, `style`.
- Scopes name a package or an app (`core`, `sdk`, `ui-kit`, `shell`,
  `test-app`, `tictactoe`), the documents of one step (`framing`, `requirements`,
  `analysis`, `mockups`, `design`, `testing`), or an area of the repository
  (`repo`, `devcontainer`, `tests`, `skills`, `decisions`, `diagrams`,
  `reviews`). `platform` covers platform documents of several steps. ADRs
  use `decisions`; `adr` remains in early history only.
- One logical change per commit. A step is frozen by committing the
  deliverable together with its reviewer report.
- Update `CHANGELOG.md` (Keep a Changelog, "Unreleased") for user-visible or
  process-visible changes.
- Never push, create remote resources or open pull requests without the
  maintainer's explicit go.

### 9. Project skills

- Location: `.claude/skills/<name>/SKILL.md`, `<name>` in kebab-case and equal
  to the frontmatter `name`.
- Frontmatter `description`: what the skill does AND when to use it, with an
  explicit `Triggers:` list of phrases.
- Body: a **Producer guide** section and a **Reviewer checklist** section. The
  checklist items are numbered, each one verifiable by reading the
  deliverable (yes/no), and grouped by severity.
- Diagram skills require the reviewer to render every `.puml` first and to
  check each diagram against the scenarios it traces to.
- A skill is created just before its first use and refined after maintainer
  feedback. Refinements are committed as `docs(skills): ...`.

### 10. Reviews

- The reviewer is a separate subagent that receives only the deliverable (file
  paths) and the skill, never the producer's reasoning.
- The report uses the format in "Reviewer report format" below and is saved in
  `docs/reviews/`.

## Reviewer checklist

Read the deliverable (files or diff) and this skill only. Answer each item that
applies; mark the others "n/a".

### Blocking

1. B1 All committed text is English (no French in docs, code, comments,
   commits, Gherkin), except non-English translation catalogs.
2. B2 Every new file sits in the folder the layout prescribes; no unplanned
   top-level folder.
3. B3 Every `.puml` has an up-to-date `.svg` next to it and vice versa
   (run `npm run docs:diagrams:check` when diagrams changed).
4. B4 No diagram is rendered through, or links to, a public PlantUML server.
5. B5a Every scenario has a unique, stable ID in the right format (`SC-xx`
   or `<APP>-SC-xx`), tagged on the Gherkin scenario.
6. B5b Every diagram, mockup and test that covers a scenario cites its ID.
7. B6 No dependency points the wrong way (domain, app logic, UI; packages never
   import `apps/`).
8. B7 Every choice that section 6 says needs an ADR has one, or is listed as
   provisional in `docs/decisions/README.md` (skeleton choices only, until the
   end of platform Step 0).
9. B8 No secret, credential or personal data is committed.

### Major

10. M1 File and folder names follow the naming rules (kebab-case, diagram
    `<kind>-<subject>`, mockup names, ADR numbering, review report naming).
11. M2 Every commit subject matches `<type>(<scope>)?: <subject>` with a type
    and, if present, a scope from section 8, and is at most 72 characters.
12. M3 User-facing strings are in message catalogs, not in code.
13. M4 Each skill: folder name equals the frontmatter `name`; the description
    says what, when and has a `Triggers:` list; the body has a producer guide
    and a numbered reviewer checklist grouped by severity; a diagram skill
    makes its reviewer render the `.puml` files and check them against the
    scenarios they trace to.
14. M5 `CHANGELOG.md` is updated when the change is visible.
15. M6 Nothing in the deliverable describes a feature that the `00-framing/` of
    the same scope leaves out of scope (n/a before that framing exists).

### Minor

16. m1 Markdown embeds diagrams by relative path and every link resolves.
17. m2 Placeholder READMEs say what the folder will contain.
18. m3 Formatting passes `npm run format:check`.

## Reviewer report format

```markdown
# Review: <deliverable> (<skill>)

- Date: YYYY-MM-DD
- Reviewer: subagent, skill `<skill>`
- Inputs: <files reviewed>
- Verdict: approved | approved with corrections | changes required

## Findings

| ID  | Checklist item | Severity | Location  | Finding | Proposed correction |
| --- | -------------- | -------- | --------- | ------- | ------------------- |
| F1  | B3             | blocking | path:line | ...     | ...                 |

## Checklist results

| Item | Result (pass, fail, n/a) | Note |
| ---- | ------------------------ | ---- |

## Notes outside the checklist

Anything worth raising that no checklist item covers.
```

Verdict rules: any blocking failure means "changes required"; only major or
minor findings mean "approved with corrections"; no finding means "approved".
A reviewer may lower a finding by one severity level when the deliverable
already states the gap openly, or when the claim at fault does not affect any
decision, and says so in the finding.
