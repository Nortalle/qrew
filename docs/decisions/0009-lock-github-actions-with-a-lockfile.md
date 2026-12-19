---
status: accepted
date: 2026-12-19
---

# Lock GitHub Actions dependencies with a workflow lockfile

## Context and problem statement

CI ([ADR-0005](0005-use-github-actions-for-ci.md)) runs third-party actions.
A tag such as `v7` can be moved to other code, so the code CI runs must be
fixed and updated deliberately. The skeleton first pinned each action by commit
SHA. This serves the process constraint
[C8](../platform/00-framing/README.md#constraints); no product goal depends on
it.

## Decision drivers

- The code CI runs cannot change without a reviewed commit, including actions
  that other actions use.
- Security alerts for vulnerable actions keep working.
- Updates stay automatic (Dependabot, [ADR-0008](0008-use-dependabot-for-updates.md)).
- Workflows stay readable.

## Considered options

- Workflow lockfile (`.github/workflows/actions.lock`), with readable tags in
  the workflows
- Pin each action by full commit SHA in the workflows
- Pin by version tag only

## Decision outcome

Chosen option: "workflow lockfile", because GitHub's secure-use guide calls it
the strongest protection available and says it supersedes SHA pinning: it
records the exact commit of every action, including transitive ones, while the
workflows keep readable tags. Dependabot regenerates the lockfile entry in its
update pull requests and, unlike with SHA pins, still raises security alerts
for actions referenced by version. It was set up on 2026-12-19 with the
maintainer's go.

### Consequences

- Good, because transitive actions are locked too, which SHA pins in our
  workflows cannot do.
- Good, because Dependabot alerts work (it creates no alerts for actions pinned
  by SHA).
- Bad, because contributors who change a `uses:` line need the
  `gh actions-lock` GitHub CLI extension to regenerate the lockfile.
- Bad, because the extension is still before version 1.0 (0.5.1) and the
  feature is recent (generally available since 2026-10-28); its behaviour may
  change.

### Confirmation

The workflow `verify-lockfile.yml` runs the official verify action
(`github/gh-actions-lock@verify/v0.5.1`) on every push to `main` and every pull
request; every `uses:` line in `.github/workflows/` uses a version tag recorded
in `actions.lock`.

## Pros and cons of the options

### Workflow lockfile

- Good, because it locks transitive actions and keeps alerts and readability.
- Bad, because it needs a pre-1.0 CLI extension.

### SHA pins in workflows

- Good, because it needs no extra tool.
- Bad, because transitive actions are not locked, SHAs are unreadable, and
  Dependabot raises no security alerts for them.

### Tags only

- Good, because it is readable and simple.
- Bad, because a moved tag changes what CI runs.

## More information

- [GitHub Docs, secure use reference](https://docs.github.com/en/actions/reference/security/secure-use)
  (checked 2026-12-19), sections "Using third-party actions" (lockfiles
  supersede SHA pinning) and "Monitoring the actions in your workflows" (no
  Dependabot alerts for SHA-pinned actions).
- [GitHub Docs, workflow dependency lockfiles](https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles)
  (checked 2026-12-19).
- GitHub changelog: [public preview](https://blog.github.com/changelog/2026-10-14-github-actions-workflow-lockfiles-in-public-preview/)
  (2026-10-14) and [general availability](https://blog.github.com/changelog/2026-10-28-github-actions-workflow-lockfiles-are-generally-available/)
  (2026-10-28).
- [github/gh-actions-lock](https://github.com/github/gh-actions-lock),
  release v0.5.1 (2026-11-19).
