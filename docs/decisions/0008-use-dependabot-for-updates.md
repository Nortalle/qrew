---
status: proposed
date: 2026-12-19
---

# Use Dependabot to propose dependency updates

## Context and problem statement

Most versions are pinned: the npm lockfile, the GitHub Actions dependencies
([ADR-0009](0009-lock-github-actions-with-a-lockfile.md)) and the devcontainer
base image (tag and digest). Pinned versions get stale and miss security fixes
unless something proposes updates. This serves the process constraint
[C8](../platform/00-framing/README.md#constraints).

## Decision drivers

- Covers npm, GitHub Actions, Docker and devcontainers.
- No extra service to install.
- Updates arrive as pull requests that CI checks.

## Considered options

- Dependabot version updates
- Renovate
- Manual updates

## Decision outcome

Chosen option: "Dependabot version updates", because it is built into GitHub,
supports the four ecosystems the repository uses (npm, github-actions, docker,
devcontainers), needs only `.github/dependabot.yml`, and maintains the actions
lockfile. Renovate would cover more pins (`.node-version`, and the PlantUML
version through a custom rule), but needs a hosted app or a self-hosted run;
the few remaining manual pins do not justify that.

### Consequences

- Good, because updates are regular and checked by CI.
- Good, because Dependabot regenerates the actions lockfile entry in its update
  pull requests ([ADR-0009](0009-lock-github-actions-with-a-lockfile.md)).
- Bad, because Dependabot does not cover everything that is pinned:
  `.node-version`, the PlantUML version and checksum, the Debian snapshot date
  and package versions in `.devcontainer/Dockerfile` are updated by hand. Check them
  whenever Dependabot updates the base image.
- Bad, because the `github-cli` devcontainer feature follows its major version
  (`:1`) instead of an exact version; accepted, since it does not affect
  builds or diagrams.
- Bad, because Dependabot is less configurable than Renovate; the weekly
  schedule and a development-dependency group are enough for now.

### Confirmation

`.github/dependabot.yml` lists the four ecosystems; Dependabot runs appear in
the repository's Actions tab.

## Pros and cons of the options

### Dependabot

- Good, because it is native and needs no installation.
- Bad, because it is less flexible.

### Renovate

- Good, because it is very configurable, covers devcontainer and Dockerfile
  updates, updates `.node-version` (its `nodenv` manager), and custom managers
  can update versions such as the PlantUML release.
- Bad, because it needs either the hosted app or a self-hosted run (CLI,
  Docker or a GitHub Action), plus more configuration.

### Manual

- Good, because there is nothing to configure.
- Bad, because updates get forgotten.

## More information

- [GitHub Docs, supported ecosystems and repositories](https://docs.github.com/en/code-security/reference/supply-chain-security/supported-ecosystems-and-repositories)
  (checked 2026-12-19): version updates for npm, github-actions, docker and
  devcontainers.
- [Renovate, running Renovate](https://docs.renovatebot.com/getting-started/running/),
  [managers](https://docs.renovatebot.com/modules/manager/) (including
  `nodenv`) and [custom managers](https://docs.renovatebot.com/modules/manager/regex/)
  (checked 2026-12-19).
