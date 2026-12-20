# Development environment for Qrew. Also used by CI to render diagrams, so that
# Java, Graphviz, fonts and PlantUML are identical locally and in CI, and the
# rendered SVGs are byte-identical.
# Base image pinned by tag and digest; Dependabot updates both.
FROM mcr.microsoft.com/devcontainers/typescript-node:5.2.7-26-trixie@sha256:fa6520fb01b8971e78312715c39672e7299f6abdb040e4b444b42ea0b7cd44d9

# Pinned PlantUML release. Update both values together.
ARG PLANTUML_VERSION=1.2026.10
ARG PLANTUML_SHA256=e9bc9e6b2eb715e8c0c929f3dcb5fc1923be13f37599b09c293c66d354e88686

# Debian packages come from a dated snapshot of the archive, so the versions
# below stay installable and every rebuild gets the same Java, Graphviz and
# fonts, which decide the diagram layout. Update the date and the versions
# together. A snapshot's index expires after a week: apt accepts it anyway,
# here and when the browsers' libraries are installed in the container.
ARG DEBIAN_SNAPSHOT=20261218T000000Z
RUN echo 'Acquire::Check-Valid-Until "false";' > /etc/apt/apt.conf.d/99-snapshot \
  && printf '%s\n' \
    "Types: deb" \
    "URIs: https://snapshot.debian.org/archive/debian/${DEBIAN_SNAPSHOT}" \
    "Suites: trixie trixie-updates" \
    "Components: main" \
    "Signed-By: /usr/share/keyrings/debian-archive-keyring.pgp" \
    "" \
    "Types: deb" \
    "URIs: https://snapshot.debian.org/archive/debian-security/${DEBIAN_SNAPSHOT}" \
    "Suites: trixie-security" \
    "Components: main" \
    "Signed-By: /usr/share/keyrings/debian-archive-keyring.pgp" \
    > /etc/apt/sources.list.d/debian.sources \
  && apt-get update \
  && apt-get install -y --no-install-recommends \
    openjdk-21-jre-headless=21.0.13.1+2-1~deb13u1 \
    graphviz=2.42.4-3 fonts-dejavu-core=2.37-8 \
  && rm -rf /var/lib/apt/lists/*

RUN mkdir -p /opt/plantuml \
  && curl -fsSL -o /opt/plantuml/plantuml.jar \
    "https://github.com/plantuml/plantuml/releases/download/v${PLANTUML_VERSION}/plantuml-${PLANTUML_VERSION}.jar" \
  && echo "${PLANTUML_SHA256}  /opt/plantuml/plantuml.jar" | sha256sum -c -

ENV PLANTUML_JAR=/opt/plantuml/plantuml.jar
