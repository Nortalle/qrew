---
status: accepted
date: 2026-12-19
---

# Use Node.js 26 LTS, pinned in `.node-version`

## Context and problem statement

The build tooling (package manager, formatter, later bundler and tests) needs a
JavaScript runtime. Qrew itself runs in browsers; Node is a development and CI
dependency only. Everyone, and CI, must use the same version. No framing goal
depends on this choice; it serves the process constraint
[C8](../platform/00-framing/README.md#constraints).

## Decision drivers

- Long-term support for the life of the project.
- The same version for contributors and CI.
- Current enough for the tooling proposed in [CLAUDE.md](../../CLAUDE.md).

## Considered options

- Node 26, the current LTS line, exact version in `.node-version`
- Node 24, the previous LTS line
- No pinned version

## Decision outcome

Chosen option: "Node 26, exact version in `.node-version`", because it is in
active LTS since 2026-10-28 and supported until 2029-04-30, one year longer
than Node 24 (end of life 2028-04-30), and `.node-version` is read by
`actions/setup-node` and by version managers.

### Consequences

- Good, because CI and contributors outside the devcontainer run the same
  version.
- Bad, because `.node-version` is updated by hand: Dependabot does not update
  it. Check it when the devcontainer image is updated.
- Bad, because the devcontainer image ships its own Node 26 release (26.13.1
  on 2026-12-19, versus 26.15.1 in `.node-version`). The minor difference is
  accepted; formatting is checked in CI with `.node-version`.

### Confirmation

CI uses `node-version-file: .node-version`; `package.json` declares
`"engines": { "node": ">=26" }` and `.npmrc` sets `engine-strict=true`.

## Pros and cons of the options

### Node 26 LTS

- Good, because it has the longest remaining support.
- Bad, because some tools may lag behind a new LTS line.

### Node 24 LTS

- Good, because it has been an LTS line for longer.
- Bad, because its support ends one year earlier.

### No pinned version

- Good, because there is nothing to maintain.
- Bad, because builds may differ between machines.

## More information

- [Node.js release schedule](https://github.com/nodejs/Release) (checked
  2026-12-19): Node 24 end of life 2028-04-30, Node 26 LTS from 2026-10-28,
  end of life 2029-04-30.
- [Node.js release index](https://nodejs.org/dist/index.json) (checked
  2026-12-19): v26.15.1, 2026-12-17, with npm 11.21.3.
