# Review: platform framing, decision D-10 (framing)

- Date: 2026-12-19
- Reviewer: subagent, skill `framing`
- Inputs: working-tree diff against `HEAD` of
  `docs/platform/00-framing/scope.md`, `risks.md`, `spike.md` and
  `CHANGELOG.md`; context: `README.md`, `glossary.md`, `topology-study.md`
  in the same folder, `docs/decisions/` (ADR-0010 and the index), `CLAUDE.md`,
  `.claude/skills/framing/SKILL.md`, `.claude/skills/project-conventions/SKILL.md`
  (section 6, when an ADR is needed). Evidence checked: `spike.md` sections 6
  (H-02, H-03, H-04, H-05) and 7 ("Input for Q-08").
- Verdict: approved with corrections

Targeted review of one change: the answer to Q-08 recorded as D-10, Q-08
removed from the open questions, AS-04 rewritten, IN-02, R-01, R-09, R-17 and
the spike report aligned. The full checklist was run on the changed items and
on every part of the framing that could rely on the old AS-04 or on Q-08.

The new AS-04 is logically right: a first QR handshake carries one code in
each direction, so each device must scan one, and the old wording ("at least
one of the two has a camera") was insufficient. Nothing else in the framing
still relies on the old AS-04 or on Q-08 being open (goals, success criteria,
constraints, glossary, ADR-0010 and `topology-study.md` checked; the "no
camera" in `topology-study.md` §2 is about forwarded handshakes and stays
true). D-10 stays within the spike evidence on its main point and marks one
untested mechanism, but its "If false" consequence and the scope do not yet
draw the full consequence of requiring a camera on both sides.

## Findings

| ID  | Checklist item | Severity | Location                                                    | Finding                                                                                                                                                                                                                                                                                                                                                                                | Proposed correction                                                                                                                                                                                                                                                                      |
| --- | -------------- | -------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | B4, M2         | major    | `scope.md` AS-04, "If false"                                | "Cannot join a session" understates the consequence. Under D-10 the participant already in the session also needs a camera (running when the offer is generated, then scanning the answer). A creator without a usable camera can create a session that nobody can join, and a participant without one cannot rejoin after a disconnection (IN-09, K5 also go through a QR handshake). | "A device without a usable camera cannot take part in a QR handshake: it cannot join or rejoin a session, and nobody can join a session it creates. Qrew says so when the camera is missing or denied, with a next action (IN-15)."                                                      |
| F2  | M6, M5         | major    | `scope.md` out of scope                                     | The change narrows who can use Qrew, but the narrowing is not written as out of scope. C5 supports desktop Chrome, Firefox and Safari, and many desktop computers have no camera; a reader would plausibly expect such a device to take part. It is a known limitation, so it belongs in out of scope, not in the risks.                                                               | Add `OUT-16` "Taking part from a device without a usable camera", reason: "each first QR handshake carries one code in each direction, read by a camera; C2 forbids other signaling and OUT-12 rules out typing the data." Note in Step 6 that the K3 and K8 test devices need a camera. |
| F3  | B6             | minor    | `scope.md` D-10, last sentence                              | D-10 marks only "Firefox" as untested. That a running camera yields real addresses is observed for Chrome desktop only (permission granted, H-03). Firefox desktop, which is in C5, has no observation at all. Safari (iOS and desktop, in C5) is untested on devices; only the 2017 WebKit post cited in R-04 supports it.                                                            | "Observed only on Chrome desktop (camera permission granted). Untested on Firefox (desktop and Android) and on Safari; checked in Step 6."                                                                                                                                               |
| F4  | B4             | minor    | `scope.md` D-10, role swap; `risks.md` R-01, R-17           | When roles are swapped, the newcomer generates the fresh offer, but D-10 does not apply the camera rule to it. The spike shows a Firefox for Android offer made 190 s after a scan in the same page still listing only `.local` (H-03).                                                                                                                                                | "...the newcomer showing a fresh offer, generated while its camera is running."                                                                                                                                                                                                          |
| F5  | B6             | minor    | `risks.md` R-17, mitigation                                 | "A Chrome answerer having always waited" claims more than 2 of 2 attempts show (H-02, attempts 02 and 06c).                                                                                                                                                                                                                                                                            | "a Chrome answerer waited in 2 of 2 attempts".                                                                                                                                                                                                                                           |
| F6  | M4, B4         | minor    | `scope.md` D-10, forwarded handshakes; "Recorded in" column | (a) "Instead of the smaller ID" refers to a rule defined nowhere in the framing or the ADRs: it comes from the spike code only (`spike.md` H-04). (b) The rule gives no outcome when both devices, or neither, gathered real addresses. (c) It is a protocol detail of Step 4 rather than a framing decision. (d) IN-03 is listed under "Recorded in", but its text was not changed.   | Rephrase: "In forwarded handshakes, the offering device is one that gathered real addresses; the exact rule, including ties and the case where neither did, is set in the Step 4 design." Either add a pointer to D-10 in IN-03 or drop IN-03 from "Recorded in".                        |
| F7  | m1             | minor    | `scope.md` D-10                                             | "Option D" refers to a list of options that appears nowhere in the repository, so a reader cannot use it.                                                                                                                                                                                                                                                                              | Remove "option D", or name the option in words.                                                                                                                                                                                                                                          |
| F8  | M1             | minor    | `scope.md` D-10, AS-04; `risks.md` R-01, R-17               | "Real addresses" and "usable camera" are used with a specific meaning but are not glossary terms. The glossary's "ICE candidate" says "local address, or a `.local` name hiding it", so "real address" acts as a synonym of "local address". The term already appeared in `risks.md`; the change brings it into the scope.                                                             | Use "local address (not a `.local` name)", or add "Local address" to the glossary and use it everywhere. Define "usable camera" in AS-04 ("present, and permitted by the browser") or in the glossary.                                                                                   |
| F9  | B6             | minor    | `scope.md` D-10, camera-app path                            | D-10 lets the newcomer read the offer with the phone's camera app. The answer is then made in a page that has not used the camera: there is one observation of real addresses in that case (Chrome for Android, H-03), and the pair "real-address offer, `.local` answer" was never tested. H-05 never took the camera-app path to an open link.                                       | Add to D-10's untested list: "the camera-app path (answer made without an in-page scan) has not opened a link yet (H-05); checked in Step 6."                                                                                                                                            |
| F10 | m2             | minor    | `spike.md` §7, row Q-08; `scope.md` D-10 wording            | (a) The Q-08 link still points to `scope.md#open-questions`, where Q-08 no longer exists. (b) In D-10, "its camera is already running when the offer is generated, and then scans the newcomer's answer" makes the camera the subject of "scans". (c) R-01 says "the participant's camera" without saying which participant.                                                           | (a) Drop the link on Q-08 (the row already links D-10). (b) "...its camera is already running when it generates the offer, and it then scans the newcomer's answer". (c) R-01: "the offering participant's camera".                                                                      |

## Should D-10 be an ADR?

No. Under `project-conventions` section 6, an ADR is required for stack
choices, runtime dependencies, build, test or CI tools, new top-level folders
and deviations from the skill. D-10 is none of these. The `framing` skill
allows a decision recorded in a scope item. D-10 does not contradict ADR-0010.
If Step 4 turns the choice of the offering device in forwarded handshakes into
a protocol rule (F6), the Step 4 design records it, with an ADR if the
`architecture-and-adr` skill calls for one.

## Checklist results

| Item | Result (pass, fail, n/a) | Note                                                                                                              |
| ---- | ------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| B1   | pass                     | No file added or removed; links unchanged.                                                                        |
| B2   | pass                     | IN-02 still serves G1; D-10 removes no capability that a goal needs.                                              |
| B3   | pass                     | No success criterion changed; K1 (under 60 s) is compatible with the flow.                                        |
| B4   | pass with remarks        | No direct contradiction. F1 and F4 are incomplete consequences, not contradictions.                               |
| B5   | pass                     | Q-08 removed; Q-05, Q-07 and Q-09 do not block Step 1.                                                            |
| B6   | pass with remarks        | No new external source. Claims trace to the spike, apart from the overstatements in F3, F5 and F9.                |
| M1   | fail (minor)             | F8.                                                                                                               |
| M2   | pass with remarks        | AS-04 has an "If false", but it is incomplete (F1).                                                               |
| M3   | pass                     | No constraint changed.                                                                                            |
| M4   | pass with remarks        | F6(c): the protocol detail could be left to Step 4.                                                               |
| M5   | pass with remarks        | The limitation from F2 belongs in out of scope, not in the risks; R-17 is still a risk (untested forwarded case). |
| M6   | fail (major)             | F2: taking part without a camera is neither in scope nor out of scope.                                            |
| m1   | pass                     | Vision ("exchanging QR codes") still true.                                                                        |
| m2   | fail (minor)             | F7, F10(a). IDs: D-10 is next in sequence; Q-08 is not reused; the renumbering note is updated.                   |

## Spike evidence behind D-10

| D-10 element                                        | Evidence                                                                                                              | Assessment                                                                     |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Participant in the session offers, newcomer answers | H-02: a real-address offer opened the link 3 of 3 times (Chrome desktop offering, Firefox for Android answering)      | Supported, small sample, stated in R-01.                                       |
| Camera running when the offer is generated          | H-03: Chrome desktop after the permission; Firefox for Android answers 2 to 3 s after a scan; Firefox offers `.local` | Supported for Chrome desktop; plausible elsewhere, untested (F3).              |
| Offer as a URL, camera app or in-page scanner       | H-05: fragment intact once on Android, no link finished, iOS untested                                                 | In-page scanner kept, so it is safe; the camera-app path is unproven (F9).     |
| Role swap on failure                                | H-02: Chrome answerers waited for `.local` offers (2 of 2)                                                            | Supported as a fallback; the newcomer's offer needs the same camera rule (F4). |
| Forwarded: a device with real addresses offers      | H-04: 1 attempt, both Chrome with real addresses; the `.local` case is untested                                       | A design intention, not evidence (F6).                                         |
| CHANGELOG entry                                     | —                                                                                                                     | Present under "Changed", accurate.                                             |
