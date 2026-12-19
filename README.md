# Qrew

Qrew is a static, serverless web platform for peer-to-peer apps between nearby
devices on the same Wi-Fi. Devices connect by exchanging QR codes, then talk over
WebRTC data channels. No server relays the messages.

The first app is a tic-tac-toe game, used to validate the platform. Other apps
plug into the platform through a small app contract.

> **Status:** repository skeleton. No application code yet. Work follows the
> documented step order (framing, requirements, analysis, mockups, design, test
> strategy, implementation), see [CLAUDE.md](CLAUDE.md).

## Repository layout

| Path                                 | Content                                                      |
| ------------------------------------ | ------------------------------------------------------------ |
| `docs/platform/`, `docs/apps/<app>/` | Step documents `00-framing` to `05-testing`                  |
| `docs/decisions/`                    | Architecture decision records (MADR)                         |
| `docs/reviews/`                      | Reviewer reports, one per step and skill                     |
| `features/`                          | Gherkin `.feature` files (`platform/`, `apps/<app>/`)        |
| `packages/`                          | `core` (QR, signaling, transport, session), `sdk`, `ui-kit`  |
| `apps/`                              | `shell` (create or join a session, pick an app), `tictactoe` |
| `tests/`                             | `unit`, `integration`, `e2e`                                 |
| `scripts/`                           | Tooling scripts (diagram rendering)                          |
| `.claude/skills/`                    | Project skills (producer guide and reviewer checklist)       |

## Getting started

Open the repository in the devcontainer (VS Code: "Reopen in Container"). It
provides Node, Java, Graphviz and a pinned PlantUML.

```bash
npm ci
npm run docs:diagrams        # render every docs/**/diagrams/*.puml to SVG
npm run docs:diagrams:check  # fail if a diagram does not compile or its SVG is stale
npm run format:check
```

Outside the devcontainer, the diagram script builds the devcontainer image and
runs inside it (Docker required). Diagrams are never sent to a public server.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
and [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
