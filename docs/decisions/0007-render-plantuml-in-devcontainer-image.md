---
status: accepted
date: 2026-12-19
---

# Render PlantUML diagrams locally with a pinned jar inside the devcontainer image

## Context and problem statement

Diagrams are PlantUML files whose SVG is committed and embedded in the docs
([CLAUDE.md](../../CLAUDE.md), conventions;
[project-conventions, section 4](../../.claude/skills/project-conventions/SKILL.md)).
No diagram source may leave the machine, so the public PlantUML server is
excluded. CI must fail when a diagram does not compile or its committed SVG is
stale, which requires a renderer that produces the same bytes locally and in
CI. PlantUML measures text with Java fonts and lays out class and state
diagrams with Graphviz, so Java, fonts and Graphviz versions all affect the
output.

## Decision drivers

- No diagram source sent to any external server.
- Byte-identical SVG locally and in CI.
- Pinned, verifiable PlantUML version.
- Real UML diagrams (class, sequence, state, activity, use case, component).

## Considered options

- PlantUML jar (checksum-verified) + Graphviz installed in the devcontainer
  image, used by `scripts/diagrams.sh` locally and in CI
- A local PlantUML server (`plantuml/plantuml-server` container) called over
  HTTP on localhost
- The official `plantuml/plantuml` Docker image, pinned by digest, used
  everywhere (contributors and CI)
- Mermaid instead of PlantUML

## Decision outcome

Chosen option: "PlantUML jar + Graphviz in the devcontainer image", because one
image defines Java, fonts, Graphviz and PlantUML for everyone, which makes SVGs
byte-identical, and nothing leaves the machine. Rendering the same test
diagrams twice in the image gave identical files (2026-12-19, linux/amd64).
The official image would be just as reproducible, but inside the devcontainer
it would need Docker-in-Docker or a second PlantUML install for the editor
preview, and its fonts are chosen upstream. A local server would also keep
sources local, but adds a long-running service and an HTTP client for no gain
in batch rendering. Mermaid has no UML activity or component diagrams, which
the project requires.

### Consequences

- Good, because the CI check is reliable: any SVG difference means a real
  change.
- Good, because the PlantUML version is pinned with a SHA-256 checksum in
  `.devcontainer/Dockerfile`.
- Bad, because rendering outside the devcontainer needs Docker; the script
  falls back to it automatically.
- Bad, because reproducibility was checked on linux/amd64 only; the script
  forces linux/amd64 when it renders through Docker, but an arm64
  devcontainer may differ (see ADR-0006).
- Bad, because the image is rebuilt in CI on every run (see ADR-0006).
- Bad, because Dependabot does not update the PlantUML version and checksum in
  `.devcontainer/Dockerfile`; check for new releases by hand when updating the
  image.

### Confirmation

The CI job "Diagrams" runs `scripts/diagrams.sh check --docker`, which fails
on a compile error, a missing or stale SVG, or an orphan SVG.

## Pros and cons of the options

### Jar + Graphviz in the devcontainer image

- Good, because it is identical everywhere and offline.
- Bad, because it depends on Docker outside the devcontainer.

### Local PlantUML server

- Good, because the VS Code extension can preview through it.
- Bad, because it is a service to run and an HTTP step in the script.

### Official image everywhere

- Good, because it needs no image build and Dependabot can update its digest.
- Bad, because the devcontainer would need Docker-in-Docker or a second
  PlantUML install for previews, and its fonts are chosen upstream.

### Mermaid

- Good, because GitHub renders it natively.
- Bad, because it has no UML activity or component diagrams.

## More information

- [PlantUML release v1.2026.10](https://github.com/plantuml/plantuml/releases/tag/v1.2026.10),
  2026-11-11, jar SHA-256 `e9bc9e6b…88686`.
- [plantuml/plantuml on Docker Hub](https://hub.docker.com/r/plantuml/plantuml)
  (checked 2026-12-19).
- [PlantUML command line options](https://plantuml.com/command-line)
  (`-tsvg`, `-nometadata`, `-failfast2`, `-o`), checked 2026-12-19.
- [Mermaid syntax reference](https://mermaid.js.org/intro/syntax-reference.html),
  version 13.0.0, 2026-12-16 (checked 2026-12-19): use case diagrams exist;
  activity diagrams only as flowcharts; no UML component diagram.
