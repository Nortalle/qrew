# Review: platform Step 0 ADRs 0001 to 0010, third round (architecture-and-adr)

- Date: 2026-12-19
- Reviewer: subagent, skill `architecture-and-adr`
- Inputs: `docs/decisions/0001-*.md` to `0010-*.md`, `docs/decisions/README.md`;
  the round-2 report `docs/reviews/platform-00-architecture-and-adr-r2.md`;
  `docs/platform/00-framing/` (README, scope, risks, topology study); checked
  against `.devcontainer/Dockerfile`, `.devcontainer/devcontainer.json`,
  `.github/workflows/ci.yml`, `.github/workflows/verify-lockfile.yml`,
  `.github/workflows/actions.lock`, `.github/dependabot.yml`,
  `scripts/diagrams.sh`, `package.json`, `.node-version`, `.npmrc`. Commands
  run: `gh actions-lock --verify` (v0.5.1: "All 2 workflows valid", exit 0);
  `bash scripts/diagrams.sh check` (image built from the current Dockerfile,
  exit 0, no diagrams yet); inside the built image: `node --version`,
  `npm --version`, `dpkg-query` for the pinned packages, the apt sources, npm's
  bundled `config.md`; Prettier check of `docs/decisions` and `.github` (pass).
  Primary sources: npm registry and downloads API, oxc.rs, biomejs.dev,
  snapshot.debian.org machine-readable API, GitHub API for
  `github/gh-actions-lock` (releases, tags, README), Renovate docs, Docker Hub
  API. Scope of this round: status of the round-2 findings, new blocking or
  major problems only, and verification of facts added since round 2.
- Verdict: approved

## Findings

No new blocking or major finding. All thirteen round-2 findings are resolved
(see "Previous findings" below).

| ID  | Checklist item | Severity | Location | Finding | Proposed correction |
| --- | -------------- | -------- | -------- | ------- | ------------------- |
| -   | -              | -        | -        | None    | -                   |

## Checklist results

| Item | Result (pass, fail, n/a) | Note                                                                                                                                                                                                                      |
| ---- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1   | pass                     | Unchanged. ADR-0010 now states openly that it decides topology and replication together and why (lines 19-23).                                                                                                            |
| B2   | pass                     | 0003 lists Yarn and Bun; 0004 lists oxfmt; 0007 option 3 is now "official image everywhere", weighed on its real pros and cons; 0010 lists option 6 (hybrid) and says why option 3 beats it.                              |
| B3   | pass                     | 0007: the arm64 gap is a stated consequence in 0006 and 0007, and `scripts/diagrams.sh` forces `linux/amd64` for Docker runs (lines 45-49). 0010: the coordination driver now cites D-09 (present in `scope.md`), not G7. |
| B4   | pass                     | All facts added since round 2 verified on 2026-12-19, see "Fact verification" below.                                                                                                                                      |
| B5   | pass                     | No contradiction found. 0010 matches D-01, D-09, IN-04, IN-07, IN-10, OUT-06, R-11 to R-13, K4, K5. 0006 and 0008 agree on what is updated by hand.                                                                       |
| M1   | pass                     | 0006 adds the snapshot costs (slowness, no security updates) and the arm64 gap; 0010 adds lost in-flight actions and the leader round trip.                                                                               |
| M2   | pass                     | 0009: `actions.lock` and `verify-lockfile.yml` exist, workflows use tags, `gh actions-lock --verify` passes. 0006 and 0007 confirmations match the CI and the Dockerfile. 0010 says when (Step 1, spike D-08).            |
| M3   | pass                     | All `proposed`, dated 2026-12-19.                                                                                                                                                                                         |
| M4   | pass                     | Index lists 0001 to 0010 with matching titles and status; provisional list "None".                                                                                                                                        |
| M5   | pass                     | 0009 now links C8.                                                                                                                                                                                                        |
| m1   | pass                     | See note on ADR-0010 length.                                                                                                                                                                                              |
| m2   | pass                     | Names and numbers follow the conventions; Prettier check passes.                                                                                                                                                          |
| m3   | pass                     | Round-2 link issues fixed. One new redirect, see notes.                                                                                                                                                                   |

## Fact verification (added since round 2)

| ADR  | Claim                                                                                                                         | Source and result                                                                                                                                                                                                                                                                            |
| ---- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0003 | Yarn 4.19.0 (`@yarnpkg/cli-dist`, 2026-11-21), Bun 1.5.0 (2026-12-18)                                                         | npm registry: `4.19.0`, 2026-11-21T17:41Z; `bun` `1.5.0`, 2026-12-18T22:12Z. Confirmed.                                                                                                                                                                                                      |
| 0003 | npm 11.20 `install-strategy`: `hoisted` (default), `nested`, `shallow`, `linked`; `linked` exposes only declared dependencies | npm 11.20.0 in the image, bundled `docs/content/using-npm/config.md`: same values and default; "the isolated layout only exposes a package's declared dependencies". Confirmed.                                                                                                              |
| 0004 | oxfmt 0.83.0, 2026-12-14, native formatting of JS, TS, JSON, CSS, YAML, Markdown, HTML                                        | npm registry: 0.83.0, 2026-12-14T12:31Z. oxc.rs language support: all seven listed as native; Prettier-backed only for Svelte, MDX, Handlebars, MJML. Confirmed.                                                                                                                             |
| 0004 | Weekly downloads, week ending 2026-12-18: prettier 209.9 M, oxfmt 38.2 M, @biomejs/biome 33.0 M                               | npm downloads API (2026-12-12 to 2026-12-18): 209,894,476; 38,225,874; 33,022,945. Confirmed.                                                                                                                                                                                                |
| 0004 | Biome 2.6.11, 2026-12-12; HTML formatting experimental and disabled by default                                                | npm registry: 2.6.11, 2026-12-12T14:34Z. biomejs.dev: "The HTML formatter is experimental and disabled by default." Confirmed.                                                                                                                                                               |
| 0006 | Snapshot 20261218T000000Z: openjdk-21-jre-headless 21.0.13.1+2-1~deb13u1, graphviz 2.42.4-3, fonts-dejavu-core 2.37-8         | snapshot.debian.org `mr` API lists all three binary versions; the image built from the Dockerfile has exactly these versions installed (`dpkg-query`), with apt sources pointing to the snapshot. Confirmed.                                                                                 |
| 0006 | Script renders in `linux/amd64` through Docker                                                                                | `scripts/diagrams.sh` lines 47-48: `--platform linux/amd64` on build and run. Confirmed.                                                                                                                                                                                                     |
| 0007 | `plantuml/plantuml` on Docker Hub                                                                                             | Docker Hub API: repository exists, tag `1.2026.10` pushed 2026-11-11, matching the pinned jar release. Confirmed.                                                                                                                                                                            |
| 0008 | Renovate `nodenv` manager updates `.node-version`; custom (regex) managers; hosted app or self-hosted run                     | Renovate docs: `nodenv` manager file pattern `.node-version`; regex manager and "Running Renovate" pages exist (HTTP 200, no redirect). Confirmed.                                                                                                                                           |
| 0009 | `github/gh-actions-lock` v0.5.1 (2026-11-19), verify action `verify/v0.5.1`                                                   | GitHub API: v0.5.1 is the latest release, 2026-11-19T22:15Z; tag `verify/v0.5.1` → `5fa07d19…`, which matches `actions.lock`. README recommends exactly this verify workflow and says Dependabot bumps the tag. Local extension is v0.5.1, so no newer version exists to install. Confirmed. |
| 0010 | Raft and CALM links                                                                                                           | USENIX page HTTP 200; DOI resolves to the ACM page (expected DOI redirect). Confirmed.                                                                                                                                                                                                       |

## Previous findings (platform-00-architecture-and-adr-r2.md)

| ID  | Status   | Note                                                                                                                                                                                                                                          |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | resolved | ADR-0007 option 3 is now "official image, pinned by digest, used everywhere", with real pros (no build, Dependabot updates) and cons (Docker-in-Docker or second install for previews, upstream fonts); the outcome rejects it on those cons. |
| F2  | resolved | The script forces `linux/amd64` for Docker runs, and both ADRs state that an arm64 devcontainer rendering natively is unverified.                                                                                                             |
| F3  | resolved | Option 6 (hybrid) added with pros and cons; the outcome says why option 3 wins (planned apps need the leader anyway, one mechanism instead of two).                                                                                           |
| F4  | resolved | Driver rewritten around quizzes and the role-playing game, sourced to D-09, now present in `scope.md`; G7 no longer cited.                                                                                                                    |
| F5  | resolved | Yarn and Bun added; `install-strategy=linked` mentioned as the fix to evaluate at Step 6, with a source. (The optional Corepack point was not taken up; not required.)                                                                        |
| F6  | resolved | oxfmt added with version, file types, pro and con; download counts cited; HTML added to the driver; Biome's experimental HTML noted.                                                                                                          |
| F7  | resolved | Lockfile and verify workflow exist and pass; confirmation describes them; repository and version cited; pre-1.0 stated as a consequence.                                                                                                      |
| F8  | resolved | Debian packages now come from a dated snapshot, so the pins stay installable; the costs (speed, no security updates) are stated.                                                                                                              |
| F9  | resolved | Both consequences added to ADR-0010.                                                                                                                                                                                                          |
| F10 | resolved | Renovate's pros now include `nodenv` and custom managers; Dependabot is justified against them.                                                                                                                                               |
| F11 | resolved | ADR-0009 context links C8 and says no product goal depends on it.                                                                                                                                                                             |
| F12 | resolved | npm URL has its trailing slash, Dependabot URL uses the new path, changelog links use `blog.github.com`, both secure-use sections are cited.                                                                                                  |
| F13 | resolved | Context now says the study analyses options 3 to 6; Raft and CALM have URL and DOI.                                                                                                                                                           |

## Notes outside the checklist

- ADR-0004 line 81: the oxc.rs link
  `…/formatter/language-support.html` answers 307 to the same path without
  `.html`. Use the canonical URL.
- ADR-0010 lines 47-50: "the only option that both survives the loss of any
  device … and settles simultaneous actions" is not literally true, since
  option 6 does both; the next sentences give the real reason against it.
  Consider "the simplest option that …".
- ADR-0010 is now 127 lines, well beyond "about one page" (m1). It may be
  worth moving the per-option pros and cons, which repeat the study, to a
  link to the study.

## Resolution

Applied by the producer after this review (2026-12-19):

- Note 1: the oxc.rs link in ADR-0004 no longer redirects.
- Note 2: ADR-0010 now says "the simplest option that both…".
- Note 3: kept as is, pending the maintainer's decision; the per-option pros and cons keep the ADR readable without the study.
