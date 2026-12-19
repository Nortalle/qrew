# Review: platform framing, third round (framing)

- Date: 2026-12-19
- Reviewer: subagent, skill `framing`
- Inputs: `docs/platform/00-framing/README.md`, `scope.md`, `glossary.md`,
  `risks.md`; supporting `topology-study.md` (header only);
  `docs/decisions/0010-use-mesh-with-elected-leader.md` (D-09 references);
  `CLAUDE.md`; `.claude/skills/framing/SKILL.md`;
  `.claude/skills/project-conventions/SKILL.md` (report format); round-2 report
  `docs/reviews/platform-00-framing-r2.md`. Web check of the five sources added
  since round 2, done on 2026-12-19.
- Verdict: approved with corrections

Targeted round. Round-2 findings are checked one by one; the full checklist was
run again, but only new blocking or major problems are reported as findings.
None was found. The verdict is "approved with corrections" because some minor
round-2 findings remain partly open (see the status table).

## Findings

No new blocking or major finding.

| ID  | Checklist item | Severity | Location | Finding | Proposed correction |
| --- | -------------- | -------- | -------- | ------- | ------------------- |
| —   | —              | —        | —        | None    | —                   |

## Checklist results

| Item | Result (pass, fail, n/a) | Note                                                                                                                                                                          |
| ---- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1   | pass                     | Four files plus the study are linked from README; each links back.                                                                                                            |
| B2   | pass                     | Every IN item names a goal; every goal has an IN item and a K. IN-12 now traced to G2, G4 and D-05.                                                                           |
| B3   | pass                     | K3 is split (fake transport for 8, at least 4 real devices on 3 browsers); K5 says "current app state".                                                                       |
| B4   | pass                     | No contradiction found. IN-05, IN-13 and OUT-15 agree on participant limits; OUT-14 and IN-11 agree on session end.                                                           |
| B5   | pass                     | No question blocks Step 1; the intro explains that the spike answers Q-08 before Step 1.                                                                                      |
| B6   | pass                     | C4 now cites MDN. The five new sources support their claims (table below); the ISO table number could not be checked on free sources, the figures are correct.                |
| M1   | pass                     | Link, Seniority, Branch and Platform are defined; Newcomer is a person with their device. Residual wording issues are minor (status of F6, F7, F9; notes).                    |
| M2   | pass                     | OUT-06 now rests on D-09. OUT-01 and OUT-05 reasons are unchanged from round 2 (minor, F15).                                                                                  |
| M3   | pass                     | C2 now names D-01 for forwarding. C6 attributes the per-app catalogs to the maintainer brief; CLAUDE.md does not say it, but the project-conventions skill does (minor, F11). |
| M4   | pass                     | Nothing beyond the goals.                                                                                                                                                     |
| M5   | pass                     | R-15 and R-16 added with all fields; R-08 and R-10 phrased as events.                                                                                                         |
| M6   | pass                     | Session full (IN-05, IN-15), app limits (IN-13, OUT-15), incompatible versions (IN-15, R-14), ending for everyone (OUT-14), local network permission (IN-15) are covered.     |
| m1   | pass                     | Vision says "exchanging QR codes", no longer settles Q-08.                                                                                                                    |
| m2   | fail                     | IDs sequential and unique (D-01 to D-09, OUT-01 to OUT-15, R-01 to R-16). A few cross-file IDs are still plain text (status of F16).                                          |

### Sources added since round 2 (checked 2026-12-19)

| Source                                                                  | Claim in the framing                                                                                                             | Result                                                                                                                                                                                                                                                                                                                                        |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MDN `MediaDevices.getUserMedia()` (README C4)                           | Camera access only in a secure context (HTTPS, or `localhost` during development)                                                | Supports: "can only be used in secure contexts"; a secure context is HTTPS, `file:///` or `localhost`; otherwise `navigator.mediaDevices` is `undefined`.                                                                                                                                                                                     |
| ISO/IEC 18004:2015, table 7 (R-02)                                      | Version 40 holds 2953 bytes at level L, 2331 at level M                                                                          | Figures correct (standard values, also in the 2006 edition's summary: "Byte data: 2 953 characters"). The table number could not be confirmed from free previews; in the 2006 edition table 7 sits between the character-set table (6) and the error-correction-level table (8), which is consistent. The 2015 edition is superseded by 2024. |
| IETF `draft-ietf-mmusic-mdns-ice-candidates-03` §3.2.1, §5 (R-04)       | Name resolution fails on networks that block multicast; `.local` candidates can make connections fail                            | Supports. Draft -03 dated 2021-12-05. §3.2.1 ("Procedure"): an unresolved name means the candidate is ignored. §5 ("Potential Limitations"): "some networks may entirely disable mDNS"; ICE then falls back to hairpin or TURN, with reduced connectivity.                                                                                    |
| Chrome for Developers, "New permission prompt for Local Network Access" | June 2025 announcement: WebRTC not yet gated, tracked for later; current state unconfirmed                                       | Supports. Published 2025-06-09, updated 2025-09-29: "connections to the local network are not yet gated on the LNA permission"; "we plan to ship Local Network Access for WebSockets, WebTransport, and WebRTC connections soon". The update says the fetch prompt launches in Chrome 142.                                                    |
| WebKit, "Full Third-Party Cookie Blocking and More" (R-16)              | 7-day cap on script-writable storage after seven days of Safari use without interaction; home-screen apps have their own counter | Supports (2020-03-24). Storage listed: IndexedDB, LocalStorage, media keys, SessionStorage, service worker registrations and cache. Home-screen web apps keep their own day count; WebKit says it does not expect their first-party data to be deleted and would treat it as a serious bug.                                                   |

### Status of the round-2 findings (`platform-00-framing-r2.md`)

| Round-2 ID | Severity | Status          | Note                                                                                                                                                                                                                                                |
| ---------- | -------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1         | blocking | resolved        | C4 cites MDN with "checked 2026-12-19" and mentions `localhost`.                                                                                                                                                                                    |
| F2         | minor    | resolved        | R-01 says "a long-time WebRTC contributor" and that another participant disputes the diagnosis.                                                                                                                                                     |
| F3         | minor    | mostly resolved | IETF draft now versioned (-03); ISO/IEC 18004:2015 table 7 cited for the figures. The qrcode.com link remains undated (the header date covers it).                                                                                                  |
| F4         | major    | resolved        | R-15 added (medium/high, spike, IN-15 error for refused local network access).                                                                                                                                                                      |
| F5         | major    | resolved        | R-16 added; AS-06 links it.                                                                                                                                                                                                                         |
| F6         | major    | mostly resolved | Newcomer is a person with their device; Participant is "a person ... with the one device they use". The note "Technical documents may say 'participant' for that device" still allows a second sense; lowered to minor because it is stated openly. |
| F7         | major    | mostly resolved | Link defined; R-13 says "7 links". R-01 still says "breaks the connection" and "a connection succeed", against the note "Not 'connection' in platform documents" (minor).                                                                           |
| F8         | major    | resolved        | Seniority (last join, reconnection counts as joining again), Branch and Platform defined; K7 lists core, sdk, ui-kit and the shell.                                                                                                                 |
| F9         | minor    | mostly resolved | QR handshake covers disconnected participants. Leader note says "Exactly one per group", which ignores the overlap during a false failover described in R-12 (see notes).                                                                           |
| F10        | major    | resolved        | IN-05 (session full), IN-13 (min and max), OUT-15 (spectators), IN-15 (incompatible versions), OUT-14 (ending for everyone).                                                                                                                        |
| F11        | minor    | mostly resolved | C2 resolved. C6 keeps the catalog split, sourced as "Maintainer brief, which also asks for the per-app catalogs"; CLAUDE.md does not say so, only the project-conventions skill does. Cite that skill or a D-xx.                                    |
| F12        | minor    | resolved        | K5 says "the current app state".                                                                                                                                                                                                                    |
| F13        | minor    | resolved        | K3 split into a fake-transport test with 8 and a manual test with at least 4 devices on 3 browsers.                                                                                                                                                 |
| F14        | minor    | resolved        | Vision says "by exchanging QR codes".                                                                                                                                                                                                               |
| F15        | minor    | partly resolved | OUT-06 now rests on D-09. OUT-01 still gives TURN as the reason (STUN may suffice; C3 is the real reason); OUT-05 still says "most sessions".                                                                                                       |
| F16        | minor    | partly resolved | Most cross-file IDs are links now. Still plain: Q-08 in R-09, ADR-0010 and R-05 in R-12's source, OUT-01 and Q-07 in the glossary, `CLAUDE.md` in D-08.                                                                                             |
| F17        | minor    | resolved        | Q-08 intro updated; CLAUDE.md "Order of work" now lists the feasibility spike.                                                                                                                                                                      |
| F18        | minor    | resolved        | R-08 and R-10 phrased as events ("may fail", "may produce broken offers").                                                                                                                                                                          |
| F19        | minor    | resolved        | IN-12 traced to G2, G4 and D-05 with the reason.                                                                                                                                                                                                    |

## Notes outside the checklist

- Link versus relay: Link is "the data channel between two participants", but
  IN-04 says "every participant has a link with every other one" and then that
  a relay is used when "a direct link cannot be opened". With this definition a
  relayed pair has no link, and "direct link" is redundant. Either define Link
  as "direct, or through a relay", or reword IN-04 and Mesh ("a link, or a
  relay through a participant linked to both").
- Leader: "Exactly one per group of participants that can reach each other"
  contradicts R-12, where a leader comes back after a false failover and two
  leaders briefly coexist. Write "One per group ...; epochs settle overlaps".
- R-02 cites ISO/IEC 18004:2015, which the 2024 fourth edition supersedes.
  The figures are unchanged; cite "ISO/IEC 18004:2024" or keep 2015 and say
  "(edition used for the figures)".

## Resolution

Applied by the producer after this review (2026-12-19):

- F7: R-01 now says "link" instead of "connection".
- F9 and note 2: the Leader note allows a brief overlap during a false failover (R-12).
- F6: the second meaning of "participant" is removed from the glossary.
- F11: C6 now cites the `project-conventions` skill for the per-app catalogs.
- F16: Q-08 in R-09, R-05 and ADR-0010 in R-12, OUT-01 and Q-07 in the glossary, and CLAUDE.md in D-08 are now links.
- Note 1: "direct link" is replaced by "link", since a relayed pair has no link.
- Kept as is: OUT-01 and OUT-05 wording (the reasons are stated, and the maintainer validated them), the qrcode.com link without a date, and the ISO 2015 edition (its figures are unchanged in 2024).
