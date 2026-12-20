---
status: accepted
date: 2026-12-20
---

# Encode connection data in a compact in-house form

## Context and problem statement

A QR code carries an offer or an answer. A full session description is 664 to
1412 bytes, which needs dense codes that scan poorly from a screen (risk
[R-02](../platform/00-framing/risks.md)). The spike reduced a data-channel-only description to the
fields needed to rebuild it, 95 to 121 bytes, QR version 10 at most, and every
link built from it opened ([spike](../platform/00-framing/spike.md), H-01, H-02). Risk
[R-10](../platform/00-framing/risks.md) warns that compaction can produce broken offers. Design
rule DR-08 asks for this decision.

## Decision drivers

- One QR code readable from a screen for every browser of C5 (R-02).
- Rebuilds a description that every browser accepts (R-10).
- Carries the protocol version, for SC-13 (DR-09).
- Maintained by someone, and testable with recorded descriptions.

## Considered options

- The in-house compact form of the spike, rewritten and tested in
  `packages/core` (Protocol component)
- sdp-compact
- sdp-minify
- The full description, compressed (deflate)
- The full description split over several QR codes

## Decision outcome

Chosen option: "the in-house compact form", because it is the only one
measured on real devices: 95 to 121 bytes on 3 browsers, every link opened. It
keeps the ICE user name and password, the DTLS fingerprint, the setup role,
the media identifier and the UDP host candidates of the first component (IPv4,
IPv6 and `.local` names), and rebuilds a minimal description from a template.
The message protocol (part 2) specifies its bytes, with a version byte first.

### Consequences

- Good, because codes stay at version 10 or below, which the spike read on
  every phone.
- Good, because the format is ours to version (SC-13).
- Bad, because we maintain a parser of browser output: a browser change can
  break it. Recorded descriptions from every browser of C5 are kept as test
  fixtures and refreshed when a browser changes.
- Bad, because Safari is not yet measured (R-10 stays open until it is).
- Bad, because dropped candidates (TCP, non-host) cannot be used; the spike
  saw no link fail for it, and D-14 already rules out non-host candidates.

### Confirmation

- Unit tests encode and decode every recorded description, and check the
  rebuilt description field by field.
- An integration test opens a real link between two browsers from rebuilt
  descriptions, in the end-to-end suite (Step 5).
- A test fails if an encoded offer needs a QR version above 10.

## Pros and cons of the options

### In-house compact form

- Good, because it is measured, small, and versioned by us.
- Bad, because we maintain it.

### sdp-compact

- Good, because it is a library made for this.
- Bad, because it is at 0.0.11 (2026-01-26) with few downloads, and untested
  by us (R-10).

### sdp-minify

- Good, because it is simple.
- Bad, because its last release, 0.1.2, dates from 2019-11-15.

### Full description, compressed

- Good, because nothing is dropped and nothing is parsed.
- Bad, because its size was not measured: nothing shows that it fits version 10. The spike used it only as a fallback, for a description that the reduced
  form could not carry, and no attempt needed it.

### Several QR codes

- Good, because any size fits, and it stays the fallback named in AS-02 and
  R-02 if a browser ever exceeds the compact form.
- Bad, because each extra code is one more scan in every handshake, which
  works against K1 and is harder still for the guided scan of D-13.

## More information

- Spike H-01 and H-02 results, in `docs/platform/00-framing/spike.md`.
- sdp-compact 0.0.11 and sdp-minify 0.1.2 on the npm registry, checked
  2026-12-20.
