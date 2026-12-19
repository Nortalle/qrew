# Topology videos

Four short Manim videos that illustrate the [topology study](../topology-study.md):

| Scene        | File                                | Content                                        |
| ------------ | ----------------------------------- | ---------------------------------------------- |
| `Mesh`       | `out-1080/topology-mesh.mp4`        | One QR scan per newcomer, forwarded handshakes |
| `Leader`     | `out-1080/topology-leader.mp4`      | Model 3: mesh with an elected leader           |
| `OrderedLog` | `out-1080/topology-ordered-log.mp4` | Model 4: ordered event log, no leader          |
| `Crdt`       | `out-1080/topology-crdt.mp4`        | Model 5: CRDTs, no leader                      |

`out-1080/topology-all.mp4` chains the four.

The videos are not versioned: run `render.sh` to produce them.

- `base.py`: the common scene (devices, links, replica panels, captions).
- `topology.py`: the four scenes.
- `render.sh`: renders in the pinned Manim Community image (by digest), then
  encodes with ffmpeg. `./render.sh l` for 480p drafts, `./render.sh h` for
  1080p.
- `fonts/`: Atkinson Hyperlegible, Braille Institute, SIL Open Font License 1.1
  (`fonts/OFL.txt`).
