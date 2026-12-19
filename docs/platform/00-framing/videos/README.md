# Videos

## Topology videos

Four short Manim videos that illustrate the [topology study](../topology-study.md):

| Scene        | File                                | Content                                        |
| ------------ | ----------------------------------- | ---------------------------------------------- |
| `Mesh`       | `out-1080/topology-mesh.mp4`        | One QR scan per newcomer, forwarded handshakes |
| `Leader`     | `out-1080/topology-leader.mp4`      | Model 3: mesh with an elected leader           |
| `OrderedLog` | `out-1080/topology-ordered-log.mp4` | Model 4: ordered event log, no leader          |
| `Crdt`       | `out-1080/topology-crdt.mp4`        | Model 5: CRDTs, no leader                      |

`out-1080/topology-all.mp4` chains the four.

## Recap video

Four short scenes that recap the platform work up to decision D-10:

| Scene       | File                           | Content                                       |
| ----------- | ------------------------------ | --------------------------------------------- |
| `Framing`   | `out-1080/recap-framing.mp4`   | What Qrew is, the working loop, the framing   |
| `Decisions` | `out-1080/recap-decisions.mp4` | The topology study and ADRs 0001 to 0010      |
| `Spike`     | `out-1080/recap-spike.mp4`     | The feasibility spike and its results         |
| `Next`      | `out-1080/recap-next.mp4`      | The handshake flow of D-10 and the next steps |

`out-1080/recap-all.mp4` chains the four (ffmpeg concat of the four files).

## Rendering

The videos are not versioned: run `render.sh` to produce them.

- `base.py`: the common scene (devices, links, replica panels, captions).
- `topology.py`: the four topology scenes; `recap.py`: the four recap scenes.
- `render.sh`: renders in the pinned Manim Community image (by digest), then
  encodes with ffmpeg. `./render.sh l` for 480p drafts, `./render.sh h` for
  1080p; `MODULE=recap ./render.sh h` for the recap.
- `fonts/`: Atkinson Hyperlegible, Braille Institute, SIL Open Font License 1.1
  (`fonts/OFL.txt`).
