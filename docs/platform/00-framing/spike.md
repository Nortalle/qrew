# Platform feasibility spike

Status: results recorded (2026-12-19), tests stopped by the maintainer before
every planned attempt was run. Back to the [framing](README.md).

The spike tests, on real devices, the riskiest assumptions of the frozen
platform framing before Step 1 (decision
[D-08](scope.md#decisions-taken-during-framing)). Its code is throwaway, on the
branch `spike/platform-webrtc-qr` (commit `3e41d08` for every run reported
here), never merged. This report is written with
the `feasibility-spike` skill.

## 1. Hypotheses

| ID   | Hypothesis                                                                                                                                                                                                                        | Settles                                                                     |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| H-01 | On every supported browser, the offer and the answer of a data-channel-only connection, reduced to the fields needed to rebuild them, fit in one QR code that one phone reads from another phone's screen.                        | [R-02](risks.md), [AS-02](scope.md#assumptions), partly [R-10](risks.md)    |
| H-02 | The first QR handshake (offer shown by one device, answer shown by the other) opens a link between every pair of supported browsers, even when the answer reaches the offering device 30 s after the other device read the offer. | [R-01](risks.md), [Q-08](scope.md#decisions-taken-during-framing)           |
| H-03 | On an ordinary home Wi-Fi network, links open with local candidates only (no STUN server), whatever the browsers hide (`.local` names), and current Chrome asks no local network permission for them.                             | [R-04](risks.md), [R-15](risks.md), [AS-01](scope.md#assumptions)           |
| H-04 | A third device joins with one QR handshake with any participant; its link with every other participant then opens through a forwarded handshake, without any scan, in under 2 s.                                                  | [IN-03](scope.md#in-scope), [Q-08](scope.md#decisions-taken-during-framing) |
| H-05 | Reading the offer QR code with the phone's own camera app opens Qrew in a browser with the offer intact in the URL fragment, on iOS and on Android.                                                                               | [R-09](risks.md), [Q-08](scope.md#decisions-taken-during-framing)           |
| H-06 | A link survives 30 s with Qrew in the background or the screen locked, on Safari for iOS and Chrome for Android, and the silence a participant sees when another goes to the background can be measured.                          | [R-05](risks.md), [R-06](risks.md), [R-12](risks.md)                        |
| H-07 | A phone keeps 7 open links, each carrying 10 messages per second, with a median round trip under 50 ms and no message lost.                                                                                                       | [R-13](risks.md)                                                            |
| H-08 | Two devices connected to a phone hotspot can open a link with each other.                                                                                                                                                         | [R-03](risks.md) (optional: the alternative network Qrew would suggest)     |

All framing risks with "Spike" in "Addressed in" are covered: R-01, R-02,
R-03, R-04, R-05, R-06, R-09, R-12, R-13, R-15. R-03 is covered only for the
hotspot case: a network with client isolation is not tested unless one is at
hand (a guest network of the home router, if it has one).

## 2. Measures and thresholds

| ID   | Measure (recorded by the spike page)                                                                                     | Confirmed when                                                                                          |
| ---- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| H-01 | Size of the full offer and answer; size of the reduced form; QR version; candidate kinds; read time with the scanner.    | Reduced form fits one QR code for every browser; every phone reads it in under 5 s in 9 of 10 attempts. |
| H-02 | Success per browser pair; time of each handshake step on each device; success with an answer delayed by 0, 10, 30, 60 s. | 9 of 10 attempts succeed per tested pair with no delay, and every attempt succeeds with a 30 s delay.   |
| H-03 | Candidate kinds per browser (IPv4, IPv6, `.local`); with and without camera permission; any permission prompt (noted).   | Every tested pair opens a link without STUN, and no local network prompt appears.                       |
| H-04 | Time from the moment a participant learns of a new participant to the open link; success rate.                           | 9 of 10 forwarded handshakes open a link in under 2 s.                                                  |
| H-05 | Whether the page receives the fragment; which browser opens; read time; per camera app.                                  | The fragment arrives intact on at least one built-in way to read a QR code on each phone OS.            |
| H-06 | Longest silence of heartbeats (1 per second) seen by the other device; whether the link resumes or closes; per duration. | The link resumes after 30 s in the background on both phone browsers.                                   |
| H-07 | Round-trip time and lost messages on 7 links between a phone and other devices.                                          | Median round trip under 50 ms and no message lost over 2 min.                                           |
| H-08 | Success of a link between two devices on a phone hotspot.                                                                | The link opens.                                                                                         |

A refuted hypothesis is a result, not a failure of the spike: it changes the
framing (see the skill).

## 3. Devices and networks

The devices at hand (2026-12-19), against the supported browsers of
[C5](README.md#constraints). Exact Android and Firefox for Android versions
are taken from the user agents the spike page logs.

| Device            | OS and version           | Browser and version     | Camera | In C5                               | Used              |
| ----------------- | ------------------------ | ----------------------- | ------ | ----------------------------------- | ----------------- |
| Laptop            | Debian 13                | Chrome 159.0.8154.112   | yes    | yes                                 | all runs          |
| Laptop            | Debian 13                | Firefox ESR 153.9.0     | yes    | partly: ESR, not the latest release | not used          |
| Laptop            | Debian 13                | Chromium 156.0.8078.149 | yes    | no (extra participant for H-04)     | local checks only |
| Fairphone 3       | Android 15               | Firefox for Android 162 | yes    | no                                  | all runs          |
| Android phone (P) | Android, version unknown | Chrome 159 for Android  | yes    | yes                                 | run 06            |

Phone P was added during the tests. Its model, its Android version and the
camera app used to open the offer were not recorded: Chrome's reduced user
agent always reads "Android 10; K", whatever the real version and model.

Firefox for Android is outside C5. It is the phone browser of most runs, so
the H-02 failures and all H-06 data come from a browser Qrew does not commit
to support; they are evidence about Firefox's engine, not about a C5 browser.

Not available, so not tested by this spike unless a device is borrowed:

- **Safari on iOS:** H-05 (iOS camera app), H-06 and the iOS part of R-05,
  R-12; every pair with Safari in H-02 and H-03. These are among the riskiest
  items of the framing.
- **Chrome on Android:** H-06 for R-06 (phone P joined the tests too late
  for it).
- **Safari on desktop:** its pairs in H-02 and H-03.
- **Firefox on desktop** (available as ESR, not used): its pairs in H-02 and
  H-03. Whether a Firefox desktop answerer fails on a `.local` offer like
  Firefox for Android, and when Firefox desktop publishes real addresses, is
  unknown.

A refuted or untested hypothesis on these browsers stays an open risk in the
framing, with "Spike (not tested)" noted.

Networks: the home Wi-Fi; the Fairphone's hotspot (H-08).

## 4. Protocol

The spike page shows a device ID, a name field, the first QR handshake
buttons, the participants with their link state, round trip and heartbeat
gaps, and a log. Every step below is recorded in the log automatically,
except what says "note": type it in the note field and press "Add note".

Before the tests, on every device: open the spike page, type a name with the
device, OS version and browser version (for example "iPhone 15, iOS 26.2,
Safari"), and press "Clear my log".

**T1. First QR handshake (H-01, H-02, H-03).** For each pair of devices, 10
attempts, alternating which device starts:

1. Device X presses "Show offer".
2. Device Y presses "Scan a code" and reads X's code. Y shows its answer.
3. X presses "Scan a code" and reads Y's answer. Both show the link as open.
4. Note any permission prompt (camera, local network) and its wording.
5. Both reload the page before the next attempt.

**T2. Late answer (H-02).** For each pair that includes Firefox or a phone,
choose "Answer delay" 10 s, then 30 s, then 60 s on X before "Show offer",
and run T1 once per delay. The answering device waits before it shows its
answer, while its connectivity checks have already started.

**T3. Phone camera app (H-05).** The phone has no spike page open. The laptop
shows an offer; the phone reads it with its own camera app (iPhone: Camera
app, then the Code Scanner of Control Center; Android: Camera app, then
Google Lens). Note which browser opens. Finish the handshake as in T1, steps
2 and 3. Three attempts per camera app.

**T4. Forwarded handshake (H-04).** With devices A and B linked, device C runs
a first handshake with B. C's link with A must open by itself, shown as
"forwarded". Reload C and repeat, 10 times, alternating whether C scans A or
B.

**T5. Background (H-06).** A phone linked to the laptop. On the phone, note
the action, then: switch to the home screen for 10 s, come back; 30 s; 2 min;
5 min; lock the screen for 30 s, then 2 min. After each, note whether the
link still shows "open" on both devices. The laptop records the heartbeat
gaps.

**T6. Load (H-07).** A phone linked to the laptop. On the phone, press "Load
test" on the laptop's row: 7 links carry 10 messages per second each for
2 min. Keep the phone in the foreground.

**T7. Hotspot (H-08).** Turn on the phone's hotspot and connect the laptop to
it. The phone and the laptop open the spike page while connected to the
hotspot, then run T1 once per pair.

**Collecting the results.** On every device press "Send my log to all", then
on the laptop press "Download all logs". The JSON file goes to `spike/` next
to this report.

## 5. Setup

The camera needs a secure context ([C4](README.md#constraints)). The spike
page is deployed to the repository's GitHub Pages site, served over HTTPS
with a publicly trusted certificate, by the workflow `spike-pages.yml` of the
spike branch on every push to it. The page redirects plain HTTP to HTTPS. Only
the page comes from the Internet: the links between devices stay on the local
network. Nothing needs installing on the devices.

Using GitHub Pages for the spike decides nothing about hosting Qrew; that
decision belongs to an ADR.

A first version served the page from the laptop with a private certificate
authority (`spike/certs.sh`, kept on the branch). It worked, but each device
had to trust the authority, including a hidden setting in Firefox for
Android, so it was replaced before the tests.

## 6. Results

Raw logs, one JSON file per run, in [spike/](spike/). They hold no IP
address: the page logs candidate kinds only (IPv4, IPv6, `.local`). They are
kept as exported, with one edit: in run 06 the `url` field of the
`page-load` events is cut to the path (`/qrew/`), to keep the hosting domain
out of the repository. Run 01 was not exported (shown on screen and pasted in
the conversation), nor was the local H-04 check; their values below cannot be
checked against a raw log.

In this report, a "real address" is a local address in the sense of the
[glossary](glossary.md), as opposed to a `.local` name.

Durations inside one device use that device's clock. The column "Offer read →
answer read" of H-02 runs from the answering device's scan of the offer to
the offering device's scan of the answer: it spans two clocks, both set by the
network, so it is accurate to a few hundred milliseconds at best.

| Run | File                                                                                                   | Devices                         | What it tests                                  |
| --- | ------------------------------------------------------------------------------------------------------ | ------------------------------- | ---------------------------------------------- |
| 01  | not exported                                                                                           | Chrome desktop, Fairphone       | T1, Chrome offers with `.local` candidates     |
| 02  | [run-02-firefox-android-offers.json](spike/run-02-firefox-android-offers.json)                         | Chrome desktop, Fairphone       | T1 (Fairphone offers), T6                      |
| 03  | [run-03-chrome-offers.json](spike/run-03-chrome-offers.json)                                           | Chrome desktop, Fairphone       | T1 (Chrome offers with camera granted), T6     |
| 04  | [run-04-chrome-offers-answer-30s.json](spike/run-04-chrome-offers-answer-30s.json)                     | Chrome desktop, Fairphone       | T2 with 30 s delay, T6                         |
| 05  | [run-05-chrome-incognito-mdns-offer.json](spike/run-05-chrome-incognito-mdns-offer.json)               | Chrome desktop (private window) | Chrome side of attempt 06a                     |
| 06  | [run-06-three-devices-background-forwarded.json](spike/run-06-three-devices-background-forwarded.json) | Chrome desktop, Fairphone, P    | 06a (Fairphone side), 06b, 06c, T3, T4, T5, T6 |

Attempt 06a was run from a private Chrome window, a separate profile whose log
was exported on its own (run 05); the Fairphone's side of the same attempt is
in run 06.

### Deviations from the protocol

- T1 and T2: 7 attempts in all instead of 10 per pair; delays of 10 and 60 s
  not run.
- T3: one attempt on phone P; the reader app was not noted. iOS not tested.
- T4: one forwarded handshake on real devices instead of 10.
- T5: real durations 14, 46 and 36 s instead of 10, 30 and 30 s (the results
  use the real ones); 2 and 5 min not run; Fairphone only.
- T6: in runs 02 to 04 the load test was started on the laptop, so the phone
  only echoed and the round trip was measured on the laptop. In run 06 the
  Fairphone started two load tests at once (14 links).
- T7 not run.
- Device names were left empty on the phones in run 06; the user agents
  identify them.

### H-01. QR size

| Code                         | Browser                | Candidates in the code | Full SDP    | Reduced  | QR version |
| ---------------------------- | ---------------------- | ---------------------- | ----------- | -------- | ---------- |
| Offer URL (177 chars)        | Chrome, no camera      | 2 `.local`             | 716 B       | 107 B    | 9          |
| Offer URL (196 to 201 chars) | Chrome, camera granted | 2 IPv4, 2 IPv6         | 1409–1412 B | 121 B    | 10         |
| Offer URL (168 chars)        | Firefox for Android    | 1 `.local`             | 716 B       | 100 B    | 9          |
| Answer                       | Chrome, camera granted | 2 IPv4, 2 IPv6         | 1386 B      | 121 B    | 9          |
| Answer                       | Firefox for Android    | 3 IPv4                 | 923 B       | 102 B    | 8          |
| Answer                       | Chrome for Android (P) | 1 IPv4, 1 or 2 IPv6    | 664–1226 B  | 95–114 B | 8          |

The Chrome offer of run 01 was noted as 168 characters (not exported, not
checked); on the same origin that length matches a one-candidate offer, so
the figure is left out of the table.

The reduced form keeps the UDP host candidates of the first component and
drops the others (TCP and non-host candidates: up to 4 dropped), without
breaking any link. Every scan ended with a decoded code that the other side
accepted; the page logs successful decodes only, so failed decode attempts
during a scan are not counted. Scan times, from opening the scanner to the
decoded code, include aiming the camera: phones 4.0, 4.8, 5.2, 6.3, 9.8, 12.4,
14.1 s; laptop 2.5, 3.6, 5.5 s (two more laptop scans waited on purpose for a
delayed answer).

**Verdict: confirmed for size** (every tested browser fits one code, version
10 at most); **refuted as measured for read time**: 2 of 7 phone reads took
under 5 s, so the threshold of 9 in 10 cannot be met. The measure includes
aiming, so it does not tell how much is decoding; the threshold itself needs
a better definition before it is used again.

### H-02. First QR handshake and late answer

| Attempt | Offers (candidates)                         | Answers (candidates)                   | Offer read → answer read | Result                                                          |
| ------- | ------------------------------------------- | -------------------------------------- | ------------------------ | --------------------------------------------------------------- |
| 01      | Chrome desktop (2 `.local`)                 | Fairphone (3 IPv4)                     | 14 s                     | **failed**: Fairphone ICE failed 5.0 s after reading the offer  |
| 06a     | Chrome desktop, private (2 `.local`)        | Fairphone (3 IPv4)                     | 37 s                     | **failed**: Fairphone ICE failed 5.0 s after, 0 candidate pairs |
| 02      | Fairphone (1 `.local`)                      | Chrome desktop (2 IPv4, 2 IPv6)        | 12 s                     | open 147 ms after the answer was read                           |
| 03      | Chrome desktop (2 IPv4, 2 IPv6)             | Fairphone (3 IPv4)                     | 12.8 s                   | open 152 ms after                                               |
| 04      | Chrome desktop (2 IPv4, 2 IPv6), delay 30 s | Fairphone (3 IPv4)                     | 40.9 s                   | open 429 ms after                                               |
| 06b     | Chrome desktop (2 IPv4, 2 IPv6)             | Fairphone (3 IPv4)                     | 6.4 s                    | open 298 ms after                                               |
| 06c     | Fairphone (1 `.local`)                      | P, Chrome for Android (1 IPv4, 2 IPv6) | 19.3 s                   | open 635 ms after                                               |

What the candidate-pair statistics show:

- No pair ever used a remote `.local` candidate, in any exported run. With a
  `.local` offer, Firefox for Android forms no candidate pair at all and fails
  after 5 s (attempts 01 and 06a).
- When the offer carries real addresses, Firefox for Android forms candidate
  pairs and does not time out: it waited 40.9 s in run 04. Its early
  connectivity checks reached the offering device before it had the answer in
  runs 03 and 06b (7 and 6 requests received per pair), but not in run 04
  (0 requests received when the answer was applied), and Firefox waited all
  the same. The observed condition for the 5 s failure is therefore "no
  candidate pair", not the delay.
- When Chrome answers a `.local` offer (attempts 02 and 06c), it waits too;
  once the offering device reads the answer, its checks reach Chrome's real
  address, which Chrome sees as a peer-reflexive candidate, and the link
  opens.

What these attempts show, with their counts:

- An offer carrying real addresses opened a link in 3 of 3 attempts, all with
  Chrome desktop offering and Firefox for Android answering.
- Firefox for Android 162 answering a `.local` offer failed in 2 of 2 attempts
  (one not exported).
- Chrome (desktop or Android) answering a `.local` offer opened a link in 2 of
  2 attempts.

**Verdict: refuted as stated** (2 of 7 attempts failed, both with a `.local`
offer answered by Firefox for Android, a browser outside C5). Under the
condition that the offer carries real addresses, 3 of 3 succeeded, including
the 30 s delay. The samples are far below the planned 10 per pair, and only
one browser pair was tested in each direction.

### H-03. Local candidates, no STUN, no local network prompt

| Browser                    | Candidates published                                                                                                                                                                                                                                                             |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome desktop 159         | `.local` only without camera permission (offer, private window); IPv4 and IPv6 once the permission is granted, kept across reloads (offers and answer).                                                                                                                          |
| Firefox for Android 162    | IPv4 in every answer, each made 2 to 3 s after an in-page camera scan; `.local` in both offers, one made before any camera use (run 02), one about 190 s after the same page last scanned (run 06). Firefox does not keep the camera grant, so the page always reports "prompt". |
| Chrome for Android 159 (P) | IPv4 and IPv6 in an answer made from a page opened by the URL, before any camera permission in that page (run 06, one observation).                                                                                                                                              |

Every link opened without STUN, on host and peer-reflexive candidates. No
log records a local network permission prompt, and none was reported during
the tests; the maintainer confirmed that no such prompt appeared on Chrome
159, desktop or Android.

**Verdict: refuted for `.local` names** (they never resolved: "whatever the
browsers hide" is false); **confirmed for "no STUN"** when at least one
address is real; **confirmed for "no local network prompt"** on Chrome 159, desktop and
Android. When a browser publishes real addresses is known
for Chrome desktop only (after the camera permission is granted). For Firefox for Android
the observations fit "only during or right after an active capture", which
was not tested directly.

### H-04. Forwarded handshake

| Run   | Devices                                   | Learned of the newcomer → link open                 |
| ----- | ----------------------------------------- | --------------------------------------------------- |
| local | 3 Chrome tabs, one laptop                 | 122 ms                                              |
| 06    | Chrome desktop ↔ P, through the Fairphone | 523 ms (Chrome desktop), 366 ms (P); IPv6 host pair |

Both ends were Chrome browsers publishing real addresses. A forwarded
handshake where the offering device publishes only `.local` (the smaller ID
always offers) was not tested.

**Verdict: inconclusive** (1 attempt on real devices, under 2 s; 10 were
planned).

### H-05. Offer opened by the phone's camera app

| Run | Phone | Reader       | Browser opened | Fragment                | Answer shown after load |
| --- | ----- | ------------ | -------------- | ----------------------- | ----------------------- |
| 06  | P     | not recorded | Chrome         | intact (137 characters) | 0.4 s                   |

P then read the same offer again with the in-page scanner and showed a new
answer, which is the one the Fairphone read (attempt 06c). The fragment path
was therefore not taken to an open link.

**Verdict: inconclusive**: the fragment arrives intact once on Android (reader
not recorded), no link was finished from it; iOS not tested.

### H-06. Background

Fairphone (Firefox for Android, outside C5) linked to Chrome desktop, run 06:

| Action        | Duration | Link after | Longest heartbeat silence seen by Chrome |
| ------------- | -------- | ---------- | ---------------------------------------- |
| Home screen   | 14 s     | open       | 14.4 s                                   |
| Home screen   | 46 s     | open       | 46.5 s                                   |
| Screen locked | 36 s     | open       | 35.7 s                                   |

The link survives, but the hidden page sends nothing: the silence equals the
time in the background. Safari for iOS and Chrome for Android were not tested;
2 and 5 min were not run.

**Verdict: inconclusive** (the target browsers were not tested); on Firefox
for Android the link resumes after up to 46 s, and a hidden participant is
silent.

### H-07. Load

Each load test opens 7 links between two devices (the main link and 6 extra
ones) and sends 10 messages per second on each for 2 min. The device that
starts it sends and measures the round trip; the other echoes.

| Run | Sends, measures | Echoes         | Links on the phone                  | Sent / received | Median | p95    | Max     |
| --- | --------------- | -------------- | ----------------------------------- | --------------- | ------ | ------ | ------- |
| 02  | Chrome desktop  | Fairphone      | 7                                   | 8400 / 8400     | 30 ms  | 79 ms  | 453 ms  |
| 03  | Chrome desktop  | Fairphone      | 7                                   | 8400 / 8400     | 32 ms  | 89 ms  | 574 ms  |
| 04  | Chrome desktop  | Fairphone      | 7                                   | 8400 / 8400     | 28 ms  | 73 ms  | 1242 ms |
| 06  | Chrome desktop  | P              | 14 on P (with the Fairphone's test) | 8400 / 8400     | 32 ms  | 103 ms | 541 ms  |
| 06  | Fairphone       | Chrome desktop | 14 on the Fairphone (two tests)     | 8358 / 8358     | 32 ms  | 89 ms  | 1190 ms |
| 06  | Fairphone       | P              | 14 on the Fairphone, 14 on P        | 8358 / 8358     | 54 ms  | 152 ms | 274 ms  |

No message was lost: 0 of 25 200 in the 7-link runs, 0 of 50 316 in all. With
two tests at once, the Fairphone sent 8358 of the 8400 planned messages per
test: its timers ran about 0.5 % late, which the test does not correct.

**Verdict: confirmed with limits**: a phone echoing on 7 links keeps a median
round trip of 28 to 32 ms with no loss (runs 02 to 04), and a phone sending
on 14 links stays at 32 to 54 ms. All 7 links of a test go to one other
device, not to 7 different ones, and in the 7-link runs the round trip was
measured on the laptop.

### H-08. Hotspot

**Not tested** (T7 not run).

## 7. Consequences for the framing

| Item                                            | Change                                                                                                                                                         | Why                                                                                                                                                                  |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [R-01](risks.md)                                | Likelihood stays high; the mitigation now requires an offer with a real address; "Spike (partly)".                                                             | H-02 refuted: every failure had a `.local` offer answered by Firefox for Android; 3 real-address successes, one pair, are too few to lower it.                       |
| [R-02](risks.md)                                | Likelihood medium → low for size; read time stays open; "Spike (partly)".                                                                                      | H-01: reduced form 95 to 121 B, version 10 at most; read time refuted as measured.                                                                                   |
| [R-04](risks.md)                                | Likelihood medium → high; mitigation split by browser; "Spike (partly)".                                                                                       | H-02, H-03: `.local` never resolved; Chrome desktop publishes real addresses after the camera permission; Firefox did not, even 190 s after a scan in the same page. |
| [R-05](risks.md)                                | Unchanged, "Spike (not tested)".                                                                                                                               | Safari for iOS not tested.                                                                                                                                           |
| [R-06](risks.md)                                | Unchanged, "Spike (not tested)".                                                                                                                               | Chrome for Android not tested in the background.                                                                                                                     |
| [R-09](risks.md)                                | Android: fragment kept once; iOS unchanged.                                                                                                                    | H-05.                                                                                                                                                                |
| [R-10](risks.md)                                | Evidence added: the in-house reduced form worked in every attempt, on 3 browsers; likelihood unchanged until Safari is tested.                                 | H-01, H-02.                                                                                                                                                          |
| [R-12](risks.md)                                | Likelihood medium → high; mitigation adds a "going to the background" notice; "Spike (partly)".                                                                | H-06: a hidden participant is silent for its whole time in the background; heartbeats alone cannot tell it from a failure.                                           |
| [R-13](risks.md)                                | Likelihood stays low, now measured; next check with 8 real devices in Step 6.                                                                                  | H-07, with its limits.                                                                                                                                               |
| [R-15](risks.md)                                | Likelihood medium → low; recheck on each new Chrome release; "Spike (done)".                                                                                   | H-03.                                                                                                                                                                |
| [R-03](risks.md)                                | Unchanged; the hotspot stays untested.                                                                                                                         | H-08 not run.                                                                                                                                                        |
| R-17 (new, [risks.md](risks.md))                | A device that publishes only `.local` addresses cannot offer to a Firefox for Android answerer, in a first or a forwarded handshake; Firefox desktop untested. | H-02, H-03, H-04.                                                                                                                                                    |
| [AS-01](scope.md#assumptions)                   | Holds on the home Wi-Fi tested.                                                                                                                                | Runs 02 to 06.                                                                                                                                                       |
| [AS-02](scope.md#assumptions)                   | The data fits one code for the tested browsers; read time from a screen not established.                                                                       | H-01.                                                                                                                                                                |
| [Q-08](scope.md#decisions-taken-during-framing) | Input for the maintainer's decision (below); answered by [D-10](scope.md#decisions-taken-during-framing).                                                      | H-02, H-03, H-05.                                                                                                                                                    |

**Input for Q-08 (handshake flow).** The results constrain the flow, they do
not choose it:

1. The offer must carry a real address. On Chrome desktop that means the
   camera permission is granted before the offer is generated. On Firefox it
   may need the camera to be running when the offer is generated (not
   tested). Chrome for Android published real addresses without the
   permission once.
2. When the offering device cannot publish real addresses (no camera on
   Chrome desktop, or Firefox for Android without an active capture), the link still opens if the answering
   browser is Chrome (2 of 2), but not if it is Firefox for Android (0 of 2).
3. The offer in a URL opened by the camera app kept its fragment on Android
   once; on iOS it is untested, so the in-page scanner must stay available.
4. On failure, retry with a fresh offer from the other device (role swap).

No ADR is needed now: the flow is decided with Q-08 (now decision
[D-10](scope.md#decisions-taken-during-framing)), and the address rule
goes into the Step 1 scenarios and the Step 4 design.

**Still open after the spike:** Safari (iOS and desktop), Firefox desktop,
Chrome for Android in the background, when Firefox publishes real addresses,
a forwarded handshake with a `.local` offer, the hotspot, 10 attempts per
pair, delays of 10 and 60 s, read time from a screen, and the camera app on
iOS. They stay as open risks with "Spike (not tested)" or "Spike (partly)".
