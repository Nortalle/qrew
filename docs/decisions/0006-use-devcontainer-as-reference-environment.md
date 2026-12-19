---
status: accepted
date: 2026-12-19
---

# Use a devcontainer as the reference development environment

## Context and problem statement

Contributors need Node, Java, Graphviz, fonts and a pinned PlantUML. Rendered
diagrams must be byte-identical between machines and CI
([ADR-0007](0007-render-plantuml-in-devcontainer-image.md)), which requires the
same Java, fonts, Graphviz and PlantUML everywhere. This serves the process
constraint [C8](../platform/00-framing/README.md#constraints); no product goal
depends on it.

## Decision drivers

- One definition of the diagram toolchain for contributors and CI.
- Quick onboarding (VS Code, GitHub Codespaces).
- Versions pinned and updated in a controlled way.

## Considered options

- A devcontainer (`.devcontainer/Dockerfile`) based on the Microsoft
  TypeScript-Node image
- Documented local installation
- Nix or another reproducible environment manager

## Decision outcome

Chosen option: "a devcontainer based on
`mcr.microsoft.com/devcontainers/typescript-node`", because the same image
serves as the development environment and as the diagram renderer in CI, and
the format is supported by VS Code and GitHub Codespaces. The image is pinned
by tag and digest; Java, Graphviz and the fonts are pinned to exact versions
installed from a dated snapshot of the Debian archive.

### Consequences

- Good, because onboarding is one click and the diagram toolchain is identical
  for everyone.
- Bad, because the image does not define the Node version used by the CI
  "Format" job, which reads `.node-version`
  ([ADR-0002](0002-use-node-26-lts-pinned.md)); the two can differ by a minor
  version.
- Bad, because the image installs from `snapshot.debian.org`, which can be
  slow, and receives no Debian security updates after the snapshot date. It is
  a development and CI image only; the date is moved forward on purpose,
  together with the package versions.
- Bad, because the image is multi-architecture: on an arm64 host (Apple
  Silicon), the devcontainer runs arm64 builds of Java and Graphviz, whose
  output has not been compared with amd64. `scripts/diagrams.sh` therefore
  always renders in a `linux/amd64` container when it runs through Docker, as
  CI does; inside an arm64 devcontainer, use the script from the host.
- Bad, because the image is large and CI rebuilds it on every run; caching can
  be added if CI time becomes a problem.
- Bad, because contributors need Docker.

### Confirmation

The CI job "Diagrams" builds `.devcontainer/` and renders inside it.
Dependabot ([ADR-0008](0008-use-dependabot-for-updates.md)) updates the base
image tag and digest.

## Pros and cons of the options

### Devcontainer

- Good, because it is reproducible and shared with CI.
- Bad, because it needs Docker and a large image.

### Local installation

- Good, because it needs no Docker.
- Bad, because versions drift and SVGs differ between machines.

### Nix

- Good, because it is fully reproducible, Java included.
- Bad, because few contributors know it.

## More information

- [Development Containers specification](https://containers.dev/).
- Image `typescript-node:5.2.7-26-trixie`, digest
  `sha256:fa6520fb…cd44d9` (checked 2026-12-19).
- [snapshot.debian.org](https://snapshot.debian.org/), snapshot
  20261218T000000Z: openjdk-21-jre-headless 21.0.13.1+2-1~deb13u1, Graphviz
  2.42.4-3, fonts-dejavu-core 2.37-8.
