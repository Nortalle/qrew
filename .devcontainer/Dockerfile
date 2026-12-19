# Development environment for Qrew. Also used by CI to render diagrams, so that
# Java, Graphviz, fonts and PlantUML are identical locally and in CI, and the
# rendered SVGs are byte-identical.
FROM mcr.microsoft.com/devcontainers/typescript-node:5.2.7-26-trixie

# Pinned PlantUML release. Update both values together.
ARG PLANTUML_VERSION=1.2026.10
ARG PLANTUML_SHA256=e9bc9e6b2eb715e8c0c929f3dcb5fc1923be13f37599b09c293c66d354e88686

RUN apt-get update \
  && apt-get install -y --no-install-recommends default-jre-headless graphviz fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/*

RUN mkdir -p /opt/plantuml \
  && curl -fsSL -o /opt/plantuml/plantuml.jar \
    "https://github.com/plantuml/plantuml/releases/download/v${PLANTUML_VERSION}/plantuml-${PLANTUML_VERSION}.jar" \
  && echo "${PLANTUML_SHA256}  /opt/plantuml/plantuml.jar" | sha256sum -c -

ENV PLANTUML_JAR=/opt/plantuml/plantuml.jar
