---
status: accepted
date: 2026-12-19
---

# Record architecture decisions as MADR files in the repository

## Context and problem statement

Every stack choice of Qrew is a proposal that may be challenged
([CLAUDE.md](../../CLAUDE.md), constraint
[C8](../platform/00-framing/README.md#constraints)). Decisions and their
reasons must stay findable next to the code and reviewable in pull requests.

## Decision drivers

- Decisions live with the code and are versioned with it.
- A fixed structure that a reviewer can check (options, consequences).
- Plain Markdown, no extra tool.

## Considered options

- MADR files in `docs/decisions/`
- Nygard-style ADRs (context, decision, status, consequences)
- Decisions in GitHub issues or a wiki

## Decision outcome

Chosen option: "MADR files in `docs/decisions/`", because it is plain Markdown
in the repository, and its required sections (drivers, options, consequences,
confirmation) give the reviewer a checklist; Nygard's format has no section for
the options considered, and issues or wikis are not versioned with the code.

### Consequences

- Good, because every decision is reviewed in the same pull request as the
  change it explains.
- Good, because the `architecture-and-adr` skill can check each section.
- Bad, because MADR records take longer to write than Nygard records; we keep
  each one to about a page.

### Confirmation

The `architecture-and-adr` reviewer checklist; the index in
[README.md](README.md) lists every record.

## Pros and cons of the options

### MADR files

- Good, because they are versioned and list options explicitly.
- Bad, because they are more verbose.

### Nygard-style ADRs

- Good, because they are short.
- Bad, because the options considered are not a section.

### GitHub issues or wiki

- Good, because they allow discussion threads.
- Bad, because they are not versioned with the code.

## More information

- [MADR](https://adr.github.io/madr/), version 4.0.0 (2024-09-17).
- Michael Nygard,
  [Documenting Architecture Decisions](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions)
  (2011-11-15).
