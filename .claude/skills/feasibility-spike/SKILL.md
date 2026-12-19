---
name: feasibility-spike
description: >-
  Plans, runs and reviews the feasibility spike that follows a frozen framing
  (platform or app): hypotheses taken from the risk register, throwaway code on
  a spike branch, a test protocol on real devices, measured results and the
  framing updates they cause. Contains a producer guide and a reviewer
  checklist. Use it after a framing is frozen and before Step 1, when a risk
  needs a measurement on real devices, and to review a spike report. Triggers:
  "spike", "feasibility", "proof of concept", "test on real devices", "measure",
  "review the spike", "spike de faisabilité", "tester sur de vrais appareils",
  "preuve de concept", "mesurer".
---

# Feasibility spike

A spike answers questions that only real devices can answer, before
requirements are written on top of assumptions. Its code is thrown away; its
report is kept. Folder layout, naming and commits come from the
`project-conventions` skill; the risks and questions come from the frozen
framing (`framing` skill).

## Producer guide

### 1. Where things go

- Code: branch `spike/<scope>-<topic>` (for example
  `spike/platform-webrtc-qr`), in a `spike/` folder at the repository root of
  that branch. Never merged into `main`; it is kept on the remote only if the
  maintainer agrees to push it.
- Report: `docs/<scope>/00-framing/spike.md` on `main`, linked from the
  framing `README.md`. It names the branch and the last commit of the code it
  describes.
- Raw results (logs, measurements) that support the report: next to it, in
  `docs/<scope>/00-framing/spike/`, as small text files (JSON or CSV), never
  screenshots alone.

### 2. Plan (written before any code)

The report starts as a plan with these sections:

1. **Hypotheses.** `H-01`, `H-02`… Each one is a falsifiable sentence and
   names the risks (`R-xx`), assumptions (`AS-xx`) or open questions (`Q-xx`)
   it settles. Only risks whose "Addressed in" includes "Spike", plus open
   questions the framing assigns to the spike. Anything else is out of the
   spike.
2. **Measures and thresholds.** For each hypothesis, what is measured, how,
   and the threshold that confirms or refutes it (for example "link opens in
   at least 9 of 10 attempts per browser pair").
3. **Devices and networks.** The device and browser matrix, taken from the
   framing constraints (supported browsers), with exact versions, and the
   networks used. A missing device is stated, with the hypotheses it leaves
   untested.
4. **Protocol.** Numbered steps a person can follow on the devices without
   help, with what to record at each step.
5. **Setup.** How to run the code, including how to serve it over HTTPS on
   the local network, and anything to install on the devices.

### 3. Code

- Just enough to measure the hypotheses; no architecture, no tests, no i18n.
  It may use any library; using one in the spike decides nothing (ADRs do).
- It records measurements itself (timestamps, sizes, states) and lets the
  tester export them, so results do not depend on notes taken by hand.
- No secret, private key or personal data is committed, even on the spike
  branch. Local certificate authorities and their keys stay outside the
  repository or in a git-ignored folder.

### 4. Results

- One results table per hypothesis: device or browser pair, attempts,
  successes, measured values. "Not tested" is a valid cell, with its reason.
- A verdict per hypothesis: confirmed, refuted, or inconclusive, with the
  evidence.
- **Consequences:** for each verdict, the change to the framing it causes
  (risk likelihood or status updated, assumption confirmed or refuted, open
  question answered, new risk) and any ADR it calls for. The framing files are
  updated in the same change as the report, and their risks cite the report
  as their source.

## Reviewer checklist

Read `spike.md`, the raw results next to it, the framing (`README.md`,
`scope.md`, `risks.md`) and `CLAUDE.md`. If the spike branch is available
locally, read its code. Answer each item pass, fail or n/a.

### Blocking

1. B1 Every hypothesis is falsifiable, has a threshold, and traces to at least
   one risk, assumption or open question of the framing.
2. B2 Every framing risk with "Spike" in "Addressed in", and every open
   question assigned to the spike, is covered by a hypothesis or explicitly
   listed as not tested, with the reason.
3. B3 Every verdict follows from the recorded results and its threshold; no
   verdict rests on fewer attempts than the plan required without saying so.
4. B4 The framing files are updated to match the verdicts (risks, assumptions,
   open questions), and nothing in the report contradicts them.
5. B5 No secret, private key or personal data is in the report, the raw
   results or the spike branch.

### Major

6. M1 The device and browser matrix covers the supported browsers of the
   framing, with exact versions; gaps are stated with their effect.
7. M2 The protocol is reproducible: another person could repeat it from the
   report and the branch alone.
8. M3 Raw results exist for every results table and match it.
9. M4 Every new limitation found becomes a risk, a constraint or an out-of-
   scope item in the framing, and every decision the results call for is
   listed as a future ADR.

### Minor

10. m1 The report names the spike branch and the commit it describes.
11. m2 Hypothesis IDs are sequential (`H-01`…) and IDs referenced in other
    files are links.
