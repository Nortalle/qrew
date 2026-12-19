---
name: framing
description: >-
  Writes and reviews the Step 0 framing of the platform or of an app: vision,
  goals and success criteria, scope (in, out, assumptions, constraints, open
  questions), glossary and risk register. Contains a producer guide and a
  reviewer checklist. Use it when starting Step 0 for the platform or an app,
  when the scope or vocabulary changes, and to review a framing deliverable.
  Triggers: "framing", "Step 0", "vision", "scope", "in scope", "out of scope",
  "glossary", "risk register", "review the framing", "cadrage", "périmètre",
  "glossaire", "registre des risques", "étape 0".
---

# Framing

The framing is the contract for everything that follows: requirements,
analysis, mockups, design and tests may only describe what the framing puts in
scope, with the words its glossary defines. Folder layout, naming and ADR rules
come from the `project-conventions` skill; ADR content comes from the
`architecture-and-adr` skill.

## Producer guide

### 1. Files

In `docs/<scope>/00-framing/` (`<scope>` is `platform` or `apps/<app>`).
`README.md` links to every other file, and every other file links back to
`README.md`; cross-references to IDs in another file are links.

| File          | Content                                                              |
| ------------- | -------------------------------------------------------------------- |
| `README.md`   | Vision, users, goals, success criteria, constraints, links to others |
| `scope.md`    | In scope, out of scope, assumptions, open questions                  |
| `glossary.md` | Domain terms, alphabetical                                           |
| `risks.md`    | Risk register with sources                                           |

An app framing also declares its scenario ID code (for example `TTT`) in its
`README.md`.

### 2. Vision and goals (`README.md`)

- Vision: two to four sentences, written for a newcomer, no technology names
  unless they are a constraint.
- Users: who uses the product and in which situation.
- Goals: numbered `G1`, `G2`, ... Each goal is an outcome, not a feature.
- Success criteria: numbered `K1`, `K2`, ... (not `SC`, which is reserved for
  scenarios), each one measurable or observable (for example "two phones on
  the same home Wi-Fi start a game in under 30 seconds").
- Constraints: numbered `C1`, `C2`, ...; what the maintainer imposes (static
  hosting, no server, HTTPS, languages). Each one names its source (the
  maintainer brief, or a decision `D-xx` with its date). A constraint is not up
  for debate in later steps; a choice is, and goes into an ADR.

### 3. Scope (`scope.md`)

- In scope: numbered `IN-01`, ...; each item a capability, phrased so that a
  later scenario can be traced to it.
- Out of scope: numbered `OUT-01`, ...; each with a one-line reason. Write down
  what a reader would plausibly expect but will not get.
- Assumptions: numbered `AS-01`, ...; each one says what happens if it turns
  out false.
- Decisions taken during framing: numbered `D-01`, ...; each one says what the
  maintainer decided, the date, and where it is recorded (scope item,
  constraint or ADR). An answered open question becomes a decision; its old
  number is never reused.
- Open questions: numbered `Q-01`, ...; columns: question (with a proposal),
  owner (a person or role who decides, not a step), answer by (a moment such
  as "before Step 4"), and "Blocks Step 1" (yes or no). A framing is frozen
  only when no open question blocks Step 1.
- Keep it "just enough": nothing in scope that no goal needs.

### 4. Glossary (`glossary.md`)

- One table, alphabetical: term, definition, notes (synonyms to avoid, related
  terms).
- Define every domain term used in the framing with a specific meaning
  (session, host, guest, offer, answer, ...). Generic words stay out.
- One term per concept, one concept per term. Later documents must use these
  terms and no synonyms.
- Technical terms (SDP, ICE) are included only if the framing relies on them,
  with a plain-language definition.

### 5. Risks (`risks.md`)

- Table: ID (`R-01`, ...), risk, likelihood (low, medium, high), impact (low,
  medium, high), mitigation or next action, step where it is addressed,
  sources.
- Every factual claim about browsers, networks or libraries cites a current
  source that actually supports it: URL plus a date or version (publication
  date, or "checked YYYY-MM-DD"). Bug reports and forum threads need a URL.
  An own measurement is either recorded in the repository with its method or
  labelled "unpublished". Claims that could not be confirmed are marked
  **unconfirmed**. Estimates are labelled as estimates.
- A risk is something that may happen; a known limitation is a constraint or an
  out-of-scope item instead.
- Mark "Spike" in "Addressed in" for every risk that real devices can settle;
  the feasibility spike after the framing (see `CLAUDE.md`) tests them.
- Check the register against the "Topics to evaluate" in `CLAUDE.md`: each
  topic is either a risk or explicitly settled.

## Reviewer checklist

Read the framing files, the skills they refer to, `CLAUDE.md` and the
documents they link to. Check sources on the web. Answer each item pass, fail
or n/a.

### Blocking

1. B1 The four files exist in the right folder; `README.md` links to each of
   them and each links back.
2. B2 Every in-scope item serves at least one goal, every goal is served by at
   least one in-scope item, and every goal has at least one success criterion.
3. B3 Every success criterion is measurable or observable as written.
4. B4 No item appears both in scope and out of scope, no assumption contradicts
   a constraint, and the four files do not contradict each other.
5. B5 No open question has "Blocks Step 1: yes".
6. B6 Every factual claim about browsers, networks or libraries, in any framing
   file, cites a source
   with a date or version that supports the claim (spot-check at least five),
   or is marked unconfirmed or estimated.

### Major

7. M1 Every domain term used with a specific meaning is in the glossary, the
   glossary has no duplicate concepts, no term has two meanings, and the
   documents use no synonyms of glossary terms.
8. M2 Out-of-scope items each have a true reason; assumptions each say what
   happens if false; open questions each name an owner who decides and a
   moment.
9. M3 Every constraint names its source, and no technology or architecture
   choice is presented as a constraint unless that source is the maintainer.
10. M4 Nothing in scope goes beyond what the goals need ("just enough").
11. M5 Each risk has likelihood, impact, mitigation and the step that addresses
    it, and no known limitation is listed as a risk.
12. M6 Capabilities a reader would plausibly expect (for the platform: create,
    join, leave, end, errors, offline, languages) are each either in scope or
    out of scope.

### Minor

13. m1 The vision is readable by a newcomer in under a minute and does not
    contradict the scope.
14. m2 IDs are sequential, unique and in the prescribed formats (`G`, `K`, `C`,
    `IN-`, `OUT-`, `AS-`, `D-`, `Q-`, `R-`), and IDs referenced across files are
    links.
