---
name: architecture-and-adr
description: >-
  Writes and reviews architecture decision records (MADR) in docs/decisions/,
  and, from Step 4, the architecture and component documents. Contains a
  producer guide and a reviewer checklist. Use it whenever a stack choice,
  dependency, tool, hosting option, protocol or structural decision is made or
  challenged, when an ADR is superseded, and to review ADRs.
  Triggers: "ADR", "decision record", "MADR", "record this decision", "why did
  we choose", "supersede", "architecture", "components", "review the ADRs",
  "décision d'architecture", "enregistrer cette décision", "pourquoi ce choix".
---

# Architecture and ADRs

File naming, numbering and the rule for when an ADR is required come from the
`project-conventions` skill (section 6). This skill covers the content.

## Producer guide

### 1. One decision per ADR

- Copy `docs/decisions/adr-template.md` to `NNNN-short-title.md`, with the next
  free number. The title states the decision ("Use npm workspaces for the
  monorepo"), not the topic ("Monorepo").
- One decision per file. Related decisions link to each other.
- Front matter: `status` and `date` (ISO). A new ADR is `proposed`; it becomes
  `accepted` only when the maintainer validates it.

### 2. Content

- Context: the problem and why it must be decided now, in a few sentences, with
  links to the framing (goals, constraints, risks), scenarios, `CLAUDE.md` or
  the `project-conventions` skill. A tooling decision that serves no product
  goal says so and links the process constraint it serves.
- Decision drivers: the criteria that separate the options, taken from goals,
  constraints and risks where possible.
- Considered options: at least two real options, including "do nothing" or the
  status quo when it is plausible, and every well-known current alternative.
  No straw men. Check what changed recently: a new feature can make a past
  best practice obsolete.
- One decision per ADR: a title of the form "Use X, with Y", or options that
  vary along two independent axes, usually hide two decisions.
- Decision outcome: the chosen option and the reason, tied to the drivers. If
  the chosen option does not fully meet a driver, the gap is a consequence.
- Consequences: good and bad, honestly. Include costs the project accepts.
- Confirmation: how compliance is checked (CI job, lint rule, test, review
  item). Prefer an automatic check.
- Pros and cons per option.
- More information: sources. Every factual claim about a tool, version,
  browser or library cites a current source (URL and date or version).

### 3. Lifecycle

- Never rewrite an accepted ADR's decision. To change it, write a new ADR and
  mark the old one `superseded by NNNN` (and the new one links back).
- Typos and broken links can be fixed in place.
- Keep the index table in `docs/decisions/README.md` up to date: number, title,
  status. Remove a choice from the provisional list once its ADR exists.

### 4. Size

Keep ADRs short: one page is the norm. A long ADR usually hides two decisions.

### 5. Architecture documents

Added at Step 4 (design), before its first use.

## Reviewer checklist

Read the ADRs, `docs/decisions/README.md`, the documents they link to, and the
repository files their confirmations refer to. Check sources on the web or with
`gh api`. Answer each item pass, fail or n/a, per ADR when relevant.

### Blocking

1. B1 Each ADR records exactly one decision, and its title states it.
2. B2 Each ADR lists at least two real options, no well-known current
   alternative is missing, and the outcome names one of them.
3. B3 The outcome's justification refers to the decision drivers, and the
   chosen option meets each driver it claims, or the gap is a stated
   consequence.
4. B4 Every claim the outcome depends on cites a current source, with a date or
   version, that still supports it.
5. B5 No ADR contradicts a framing constraint or another non-superseded ADR.

### Major

6. M1 Consequences include at least one honest downside or cost, and every
   known gap of the chosen option.
7. M2 Each ADR has a confirmation, and it is true in the repository today (or
   the ADR says when it will be).
8. M3 Front matter has a valid status and an ISO date; new ADRs are
   `proposed`.
9. M4 The index in `docs/decisions/README.md` lists every ADR with its status,
   and the provisional list no longer contains decided choices.
10. M5 The context links to the goals, constraints, risks, scenarios,
    `CLAUDE.md` or `project-conventions` rules the decision serves.

### Minor

11. m1 Each ADR fits in about one page.
12. m2 Names and numbers follow the project-conventions skill.
13. m3 Claims the outcome does not depend on are sourced; links are canonical
    (no redirects) and dated.
