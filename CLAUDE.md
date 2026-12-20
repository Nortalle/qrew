# CLAUDE.md

Rules for Claude (and any contributor) working in this repository. They are
non-negotiable unless the maintainer changes them here.

## Project

Qrew is a static, serverless web platform for peer-to-peer apps between nearby
devices (same Wi-Fi), connected by exchanging QR codes (WebRTC data channels).
Other apps must be easy to add on top of the platform. The first app is a
tic-tac-toe game, used to validate the platform. The platform and the apps are
internationalized: English source, French first translation. Docs stay English.

## Language

- Talk to the maintainer in French.
- Everything inside the repository is English: docs, code, comments, commits,
  scenarios, skills, reviewer reports. Only exception: translation message
  catalogs for non-English locales.

## Working loop (every step)

1. Produce the deliverable.
2. Have it reviewed by the matching project skill, run by a separate subagent
   that receives only the deliverable and the skill, never the producer's
   reasoning. Save the report in `docs/reviews/`.
3. Show the maintainer the deliverable AND the reviewer's proposed corrections.
   Show diagrams rendered, not only as source.
4. The maintainer validates, or we correct together.
5. Freeze it (commit) and move on.

Never skip a step, never batch several steps, never start the next step without
the maintainer's explicit go. Ask before creating any remote resource or pushing.

## Skills

- Each kind of work has a project skill in `.claude/skills/<name>/SKILL.md`,
  created just before its first use, then refined after maintainer feedback.
- Each skill has a producer guide and a reviewer checklist. Its description says
  what it does AND when to use it, with explicit trigger phrases.
- Diagram skills make their reviewer render the `.puml` files before reviewing,
  and check each diagram against the scenarios it traces to.
- Planned skills: project-conventions, framing, feasibility-spike,
  gherkin-scenarios, use-case-diagrams, class-diagrams, sequence-diagrams,
  state-diagrams, activity-diagrams, mockups, test-strategy,
  architecture-and-adr, implementation.

## Order of work (platform first, then each app)

0. Framing: vision, scope, glossary, first ADR.
   - Feasibility spike, after the framing is frozen and before Step 1, for the
     platform and for each app: throwaway code on a `spike/<scope>-<topic>`
     branch, never merged; results in `docs/<scope>/00-framing/spike.md`. It
     tests the framing's riskiest assumptions on real devices.
1. Requirements: user stories, Gherkin scenarios with IDs `SC-xx`
   (platform) or `<APP>-SC-xx` (apps, for example `TTT-SC-01`).
2. Analysis: use cases, domain class diagram, state diagrams, activity diagram.
3. Mockups: mobile-first, one per scenario state.
4. Design: architecture and components, message protocol, sequence diagrams,
   design classes.
5. Test strategy: test pyramid, scenario-to-test traceability matrix.
6. Implementation in vertical slices with TDD: walking skeleton deployed first,
   then local game, QR connection, networked game, error cases. CI green at
   each slice.
7. Retrospective: update docs and skills.

Keep design "just enough": no feature outside the stated scope.

## Conventions

The `project-conventions` skill details and checks all of these.

- **Diagrams:** PlantUML `.puml` files in a `diagrams/` folder next to the doc
  that uses them (for example `docs/platform/04-design/diagrams/`). Real UML
  only: use case, class, sequence, state, activity, component. No flowchart
  approximations.
  `@startuml` without a name, so the SVG takes the file's name.
- **Rendering:** local only, never through a public PlantUML server.
  `npm run docs:diagrams` renders, `npm run docs:diagrams:check` verifies.
  Commit each SVG next to its `.puml` and embed the SVG in the Markdown doc.
  CI re-renders inside the devcontainer image and fails if a diagram does not
  compile or a committed SVG is out of date.
- **Decisions:** MADR records in `docs/decisions/` (status, options,
  consequences). Every stack choice is a proposal recorded in an ADR and may be
  challenged.
- **Traceability:** every scenario has an ID (`SC-xx` for the
  platform, `<APP>-SC-xx` for an app, the app code being declared in its
  framing; tic-tac-toe is `TTT`), traced to diagrams,
  mockups and tests; the matrix lives in `05-testing/`.
- **Features:** Gherkin `.feature` files in `features/platform/` and
  `features/apps/<app>/`, executed with playwright-bdd where relevant.
- **Commits:** Conventional Commits, small commits. Update `CHANGELOG.md`.
- **Architecture:** dependencies point one way. Domain depends on nothing; app
  logic depends on domain, protocol and the transport port; UI depends on app
  logic. The SDK (app contract) stays minimal and is frozen only after a second
  tiny test app (for example a shared counter) proves it.

## Proposed stack (each item to confirm in an ADR)

TypeScript 7, Vite, npm workspaces, Vitest, Playwright + playwright-bdd, Oxlint,
dependency-cruiser (ADRs 0022 to 0027), Prettier, GitHub Actions, GitHub Pages, devcontainer, `.node-version`, lockfile.
QR generation lean-qr, QR scanning zxing-wasm, its `.wasm` file served by Qrew (ADR-0014).
Native WebRTC behind a transport port, tested with a fake transport. i18n:
Paraglide JS as main candidate. PlantUML jar + Graphviz, pinned, in the
devcontainer and in CI. UI: React, React Aria Components and Tailwind CSS v4
(ADRs 0011 to 0013). Accessibility testing: axe-core in end-to-end tests
(success criterion K10, ADR-0028).

Topics to evaluate with current sources before relying on them: SDP size versus
QR capacity (sdp-minify, sdp-compact, data-channel-only offers, no-trickle ICE,
multi-QR chunking), offer-in-URL-fragment opened by the native camera app, ICE
timing, mDNS-masked local IPs, Wi-Fi client isolation, camera needs HTTPS,
mobile background tabs dropping connections.

## Repository map

- `docs/{platform,apps/tictactoe}/{00-framing..05-testing}` step documents
- `docs/decisions/` ADRs, `docs/reviews/` reviewer reports
- `features/` Gherkin, `tests/{unit,integration,e2e}`
- `packages/{core,sdk,ui-kit}`, `apps/{shell,test-app,tictactoe}` (`test-app`:
  the test app, ADR-0029)
- `scripts/diagrams.sh` diagram rendering, `.devcontainer/` pinned toolchain
