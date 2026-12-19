---
status: proposed
date: 2026-12-19
---

# Use GitHub Actions for continuous integration

## Context and problem statement

Each implementation slice must leave CI green (Step 6 in
[CLAUDE.md](../../CLAUDE.md)), and diagrams and formatting must be checked on
every change. The repository is hosted on GitHub.

## Decision drivers

- Runs on every push and pull request.
- No cost for a public repository.
- Integrated with pull requests and Dependabot.

## Considered options

- GitHub Actions
- An external CI service (for example GitLab CI or CircleCI)

## Decision outcome

Chosen option: "GitHub Actions", because it is integrated with the repository
and its pull requests, and standard GitHub-hosted runners are free for public
repositories. How actions are pinned is decided in
[ADR-0009](0009-lock-github-actions-with-a-lockfile.md).

### Consequences

- Good, because there is no extra account or integration.
- Bad, because CI is tied to GitHub; moving the repository means rewriting the
  workflows.

### Confirmation

`.github/workflows/ci.yml` runs the "Format" and "Diagrams" jobs on every push
to `main` and every pull request.

## Pros and cons of the options

### GitHub Actions

- Good, because it is integrated and free for public repositories.
- Bad, because it ties CI to GitHub.

### External CI service

- Good, because it is independent of the code host.
- Bad, because it is one more account and integration to maintain.

## More information

- [GitHub Docs, GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)
  (checked 2026-12-19): standard GitHub-hosted runners in public repositories
  are free.
