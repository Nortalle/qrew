#!/usr/bin/env bash
# Render PlantUML diagrams to SVG, or check that committed SVGs are up to date.
#
# Usage: scripts/diagrams.sh render|check [--docker]
#
#   render   Render every docs/**/diagrams/*.puml to an .svg next to it.
#   check    Fail if a diagram does not compile, if its .svg is missing or
#            stale, or if an .svg has no .puml. Does not modify files.
#   --docker Run inside the devcontainer image (used by CI, and automatically
#            when Java or PlantUML is not available locally).
#
# Diagrams are rendered locally with a pinned PlantUML jar and Graphviz. No
# diagram source is ever sent to a PlantUML server.
set -euo pipefail

usage() {
  echo "Usage: $0 render|check [--docker]" >&2
  exit 2
}

[[ $# -ge 1 && $# -le 2 ]] || usage
mode="$1"
[[ "$mode" == render || "$mode" == check ]] || usage
use_docker=false
if [[ $# -eq 2 ]]; then
  [[ "$2" == --docker ]] || usage
  use_docker=true
fi

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

if [[ "$use_docker" == false ]] && { ! command -v java >/dev/null 2>&1 || [[ ! -f "${PLANTUML_JAR:-}" ]]; }; then
  if command -v docker >/dev/null 2>&1; then
    echo "Java or PLANTUML_JAR not found locally, using the devcontainer image." >&2
    use_docker=true
  else
    echo "Error: needs Java and PLANTUML_JAR (use the devcontainer), or Docker." >&2
    exit 1
  fi
fi

if [[ "$use_docker" == true ]]; then
  image="qrew-devcontainer:local"
  # Always linux/amd64, as in CI: Java and Graphviz built for another
  # architecture could lay diagrams out differently.
  docker build --quiet --platform linux/amd64 --tag "$image" .devcontainer >/dev/null
  exec docker run --rm --platform linux/amd64 --user "$(id -u):$(id -g)" --volume "$root:/work" --workdir /work \
    "$image" bash scripts/diagrams.sh "$mode"
fi

mapfile -d '' sources < <(find docs -type f -path '*/diagrams/*.puml' -print0 | sort -z)
mapfile -d '' outputs < <(find docs -type f -path '*/diagrams/*.svg' -print0 | sort -z)

status=0

# An SVG without its PlantUML source is an orphan.
for svg in "${outputs[@]}"; do
  if [[ ! -f "${svg%.svg}.puml" ]]; then
    echo "Orphan SVG (no matching .puml): $svg" >&2
    status=1
  fi
done

if [[ ${#sources[@]} -eq 0 ]]; then
  echo "No diagrams found under docs/**/diagrams/."
  exit "$status"
fi

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

mapfile -t dirs < <(printf '%s\n' "${sources[@]}" | xargs -d '\n' -n1 dirname | sort -u)
render() {
  java -Djava.awt.headless=true -jar "$PLANTUML_JAR" -tsvg -nometadata -failfast2 -o "$@"
}

# Render each diagrams/ folder in one JVM run. If a folder fails, render its
# files one by one so that valid diagrams are still rendered and checked.
declare -A failed=()
for dir in "${dirs[@]}"; do
  out="$tmp/$dir"
  mkdir -p "$out"
  if render "$out" "$dir"/*.puml 2>/dev/null; then
    continue
  fi
  rm -f "$out"/*
  for puml in "$dir"/*.puml; do
    if ! render "$out" "$puml"; then
      echo "PlantUML failed on $puml (see errors above)." >&2
      failed["$puml"]=1
      status=1
    fi
  done
done

for puml in "${sources[@]}"; do
  [[ -n "${failed[$puml]:-}" ]] && continue
  svg="${puml%.puml}.svg"
  rendered="$tmp/$svg"
  if [[ ! -f "$rendered" ]]; then
    echo "No SVG produced for $puml (use '@startuml' without a name)." >&2
    status=1
    continue
  fi
  if cmp -s "$rendered" "$svg"; then
    continue
  fi
  if [[ "$mode" == render ]]; then
    cp "$rendered" "$svg"
    echo "Rendered $svg"
  else
    echo "Missing or out-of-date SVG: $svg (run 'npm run docs:diagrams')" >&2
    status=1
  fi
done

if [[ "$mode" == check && "$status" -eq 0 ]]; then
  echo "All ${#sources[@]} diagram(s) compile and their SVGs are up to date."
fi
exit "$status"
