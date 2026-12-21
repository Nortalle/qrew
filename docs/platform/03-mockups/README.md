# Mockups — platform

Step 3 of the platform: mobile-first mockups of the shell, one per screen
state that the [scenarios](../01-requirements/README.md) reach. Accessibility
comes first (goal G9, constraint C9, decisions D-11 and D-13 in the
[framing](../00-framing/README.md)); components come from React Aria
Components ([ADR-0012](../../decisions/0012-use-react-aria-components-for-ui-components.md)),
styled with Tailwind CSS
([ADR-0013](../../decisions/0013-use-tailwind-css-for-styling.md)). The
`mockups` skill gives the rules and the review checklist.

All 24 mockups of the inventory are drawn: 21 phone mockups and 3 desktop
mockups.

## Conventions

- Hand-written SVG; one SVG unit is one CSS pixel. The phone viewport is
  360 × 640 CSS px, drawn at the left. One numbered callout marker per
  control or element sits outside the screen, at the right or above the
  header, joined to it by a leader line; the annotations are at the right.
- Each annotation names the React Aria component, or the HTML element where
  React Aria has none (`img`, `section`, `p role="status"`), its accessible
  name, and what is announced. Each mockup ends with its focus order and
  announcements.
- **Header**, the same on every screen: at the top left, the site name on the
  home screen, "Cancel" during a flow, or the "Session" menu during a
  session; at the top right, the language switch. At 320 CSS px or with 200%
  text, the header wraps onto two rows (top-left control, then the language
  switch); no label is cut or shortened.
- **Session screens:** the app fills the screen below a status line and a
  folded "Participants" summary, and owns the thumb zone; the shell's
  actions are in the "Session" menu: "Invite someone", which opens
  `sc-06-camera-starting`; "Read a code", while a participant is
  disconnected, to link the groups of a network split again (SC-28, I-09);
  "Leave".
- **Status messages** are a `p role="status"` with an icon and text: they are
  announced without moving the focus (I-14). Their box grows with the text.
  A new message replaces the last one, except a message that stays until
  dismissed (`sc-28-actions-discarded`): a new message then shows below it.
  Such a message has an X button named "Dismiss message", 44 px, drawn at
  the right of its box but placed after the `p` in the page, so that it is
  not read as part of the message; dismissing moves the focus to the `h1`.
  A language change rewrites the status already shown in the new language,
  in place: a screen reader may announce it again, after "Langue :
  français" or "Language: English", and the person hears it as the same status
  in the other language, not as a new event (SC-32; M-11 checks it). It
  rewrites an app's list of actions in place too: the test app's list is a
  log that announces additions only (`aria-relevant="additions"`), so that
  its rewritten items are not read as new actions (M-11 checks it).
- **Arrival on a new screen:** the focus moves to its `h1`; the screen reader
  reads the `h1`, then the status text already on the screen. That status is
  not announced a second time. A message that appears later is announced.
- **Actions:** primary and frequent controls are 52 px high and full width, in
  the lower half of the screen; at most one primary action per screen.
- **Focus indicator:** a 3 px outline in `#0050B3`, drawn 2 px away from the
  control so that its contrast is measured against the page background;
  shown on the home mockup.
- **Wide screens** (a computer, a tablet, a phone in landscape): at every
  width, the content is a centred column of at most 480 CSS px. The header
  line spans the window and its controls align with the column; the `h1`,
  the status, the participants and every control stay in the column. Only
  the app area of a session screen may grow, up to 960 CSS px and the
  window less 32 px, when its app asks for it in its own mockups.
- **Primary action:** when the window is taller than wide, it sits at the
  bottom, in the thumb zone; when the window is wider than tall, it follows
  the content (Proximity).
- **Short windows:** at 360 × 640 every screen fits with its English texts.
  A longer translation may push the last control below the window: the page
  then scrolls vertically, never sideways (WCAG 1.4.10), and the QR code and
  the camera view stay whole in the first view, since the other device needs
  them.
- **Same texts everywhere:** the texts, the element order, the focus order
  and the announcements never depend on the width, since the width does not
  tell which device is used. A camera's guidance speaks to whoever holds the
  code or the camera, so it holds when the device cannot be moved.
- **Desktop mockups** show the rule for each kind of layout: content screens
  (forms, messages and codes shown: `sc-06-offer-shown-desktop`), camera
  views (`sc-07-scanning-desktop`) and session screens
  (`sc-17-session-running-desktop`). The other screens follow it without a
  mockup of their own.
- Text is English; labels leave room for French, about 30% longer. The
  section "French strings" checks the tightest ones.
- A disconnected participant is shown by a broken-link icon and the word
  "disconnected", never by colour.

### Palette

Contrast ratios computed with the WCAG 2.2 relative luminance formula.

| Use                                    | Foreground | Background | Ratio  | Needed |
| -------------------------------------- | ---------- | ---------- | ------ | ------ |
| Text, icons, primary button background | `#1A1A1A`  | `#FFFFFF`  | 17.4:1 | 4.5:1  |
| Text on grey surfaces                  | `#1A1A1A`  | `#F2F2F2`  | 15.6:1 | 4.5:1  |
| Secondary text                         | `#4D4D4D`  | `#FFFFFF`  | 8.5:1  | 4.5:1  |
| Secondary text on grey surfaces        | `#4D4D4D`  | `#F2F2F2`  | 7.6:1  | 4.5:1  |
| Control borders, separators            | `#6B6B6B`  | `#FFFFFF`  | 5.3:1  | 3:1    |
| Control borders on grey surfaces       | `#6B6B6B`  | `#F2F2F2`  | 4.8:1  | 3:1    |
| Primary button text                    | `#FFFFFF`  | `#1A1A1A`  | 17.4:1 | 4.5:1  |
| Focus indicator on white               | `#0050B3`  | `#FFFFFF`  | 7.5:1  | 3:1    |
| Focus indicator on grey surfaces       | `#0050B3`  | `#F2F2F2`  | 6.7:1  | 3:1    |
| Callout markers (annotation, not UI)   | `#FFFFFF`  | `#6A1B9A`  | 9.4:1  | not UI |

## Screen inventory

The phone mockups come first; the three desktop mockups at the end show the
wide screen rule. A state that differs between the two devices of a QR handshake gets one
mockup per device; a state that is the same on both devices gets one mockup
that says so.

| Mockup                               | State                                                                                           | Scenarios                                                                                               | Status |
| ------------------------------------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------ |
| `sc-32-home`                         | Home: create a session or join one                                                              | SC-01, SC-02, SC-07, SC-30, SC-31, SC-32, SC-33                                                         | drawn  |
| `sc-04-display-name`                 | Choose a display name (creator, I-03, and newcomer)                                             | SC-01, SC-04, SC-05, SC-36                                                                              | drawn  |
| `sc-02-waiting`                      | The app waits for 1 more participant                                                            | SC-02, SC-03                                                                                            | drawn  |
| `sc-06-camera-starting`              | The camera starts before the offer is shown                                                     | SC-06, SC-11                                                                                            | drawn  |
| `sc-06-offer-shown`                  | QR handshake step 1: a participant shows the offer                                              | SC-06, SC-07, SC-08, SC-24, SC-25, SC-31                                                                | drawn  |
| `sc-07-scanning`                     | Camera view reading a code, with non-visual guidance                                            | SC-07, SC-11, SC-36                                                                                     | drawn  |
| `sc-07-answer-shown`                 | The newcomer or returning participant shows the answer                                          | SC-07, SC-11, SC-24, SC-36                                                                              | drawn  |
| `sc-07-linking`                      | Both devices: the answer was read, the link is opening (same on both)                           | SC-07, SC-24                                                                                            | drawn  |
| `sc-10-swap-offered-newcomer`        | The link did not open: the newcomer is offered to swap roles                                    | SC-10, SC-11                                                                                            | drawn  |
| `sc-10-swap-offered-participant`     | The link did not open: the participant is offered to swap roles                                 | SC-10, SC-11                                                                                            | drawn  |
| `sc-10-swap-offered-answer-shown`    | No check reached the device showing its answer: it is offered to swap roles beside it           | SC-10, SC-11, SC-15                                                                                     | drawn  |
| `sc-11-fresh-offer-shown`            | After a role swap, the newcomer shows a fresh offer                                             | SC-11                                                                                                   | drawn  |
| `sc-14-handshake-failure`            | A handshake failure explained with a next action, on the device concerned                       | SC-14, SC-16                                                                                            | drawn  |
| `sc-15-network-failure`              | The link failed after a role swap (each device whose checks timed out)                          | SC-15                                                                                                   | drawn  |
| `sc-15-network-failure-answer-shown` | After a role swap, no check reached the device showing its answer: it says what to do beside it | SC-11, SC-15                                                                                            | drawn  |
| `sc-12-refused-newcomer`             | The newcomer is refused: the session is full                                                    | SC-12, SC-26                                                                                            | drawn  |
| `sc-13-versions-newcomer`            | The newcomer reads an incompatible offer: it shows a refusal code                               | SC-13                                                                                                   | drawn  |
| `sc-13-versions-participant`         | The participant is told that the versions are incompatible                                      | SC-13                                                                                                   | drawn  |
| `sc-17-session-running`              | A session runs its app                                                                          | SC-01, SC-03, SC-04, SC-05, SC-12, SC-17, SC-19, SC-21, SC-22, SC-27, SC-28, SC-29, SC-30, SC-34, SC-37 | drawn  |
| `sc-23-disconnected`                 | This participant is disconnected and can come back                                              | SC-23, SC-24, SC-25, SC-37                                                                              | drawn  |
| `sc-28-actions-discarded`            | After a network split, this participant's actions were discarded                                | SC-28                                                                                                   | drawn  |
| `sc-17-session-running-desktop`      | A session runs its app, on a computer                                                           | SC-01, SC-17, SC-34, SC-37                                                                              | drawn  |
| `sc-06-offer-shown-desktop`          | QR handshake step 1, on a computer                                                              | SC-06, SC-07                                                                                            | drawn  |
| `sc-07-scanning-desktop`             | Camera view reading a code, on a computer                                                       | SC-07, SC-36                                                                                            | drawn  |

## Mockups

Each mockup's annotation panel gives the details; the lists below sum them
up.

### Home: start a session or join one

![Home: start a session or join one](sc-32-home.svg)

- Components: Select, RadioGroup, Button "Create a session", Button "Join a session".
- Focus order: 1, 3, 4, 5. On arrival the focus is on the h1.
- Announcements: After a language change: "Language: French", without moving the focus (I-14).

### Choose a display name

![Choose a display name](sc-04-display-name.svg)

- Components: Button "Cancel", Select "Language", p role="status" "Code read.", TextField "Display name (optional)", Button "Continue".
- Focus order: 1, 2, 5, 6. On arrival the focus moves to the h1.
- Announcements: On arrival the h1, then the introduction and the text of 4, if shown; no separate announcement. A display name is never asked again in this session, not even after a reconnection (I-11, WCAG 3.3.7).
- A newcomer who read the offer with Qrew's in-page scanner arrives here at
  once, so the camera view's "Code read." is given here, in the status of 4
  (SC-36). The creator, and a newcomer who opened the offer's URL, see no
  status; the layout is otherwise the same.
- A newcomer whose offer, read with the scanner or opened as a URL, is of an
  incompatible version sees `sc-13-versions-newcomer` in place of this
  screen (SC-13).

### The app waits for its minimum number of participants

![The app waits for its minimum number of participants](sc-02-waiting.svg)

- Components: Menu "Session", Select "Language", p role="status" "1 more participant needed", Disclosure "Participants (1)", section, Button "Invite someone".
- Focus order: 1, 2, 5, 7. On arrival the focus moves to the h1.
- Announcements: The text of 4 when the number changes. When Ben joins, "Ben joined" and the app runs on both devices (SC-03, sc-17-session-running).

### QR handshake: the camera starts before the offer is shown

![QR handshake: the camera starts before the offer is shown](sc-06-camera-starting.svg)

- Components: Button "Cancel", Select "Language", ProgressList "Step 1 of 2: show the code", div, ProgressBar "Starting the camera".
- Focus order: 1, 2. On arrival the focus moves to the h1.
- Announcements: On arrival the focus moves to the h1, which is read first, then the text of 6; no separate announcement. Then the screen becomes sc-06-offer-shown, or sc-11-fresh-offer-shown after a role swap (SC-11).

### QR handshake, step 1 of 2: a participant shows the offer

![QR handshake, step 1 of 2: a participant shows the offer](sc-06-offer-shown.svg)

- Components: Button "Cancel", Select "Language", ProgressList "Step 1 of 2: show the code", img, p role="status", Button "Read their answer".
- Focus order: 1, 2, 7. On arrival the focus moves to the h1, as on every new screen.
- Announcements: On arrival the h1, then the text of 6; no separate announcement.

### QR handshake: the camera view reads a code, with non-visual guidance

![QR handshake: the camera view reads a code, with non-visual guidance](sc-07-scanning.svg)

- Components: Button "Cancel", Select "Language", ProgressList "Step 2 of 2: read their answer", video, p role="status", Switch "Sound and vibration", Button "Show my code again".
- Focus order: 1, 2, 7, 8. On arrival the focus moves to the h1.
- Announcements: The guidance of 6, without moving the focus; "Code read" at once, other guidance at most every 2 s (DR-05). No time limit (DR-04, WCAG 2.2.1).
- The screens use 16 px between elements and around them. When the window is taller than wide, the video is at most 40 % of its height (328 × 256 at 360 × 640), so that "Show my code again" stays in view; otherwise it is 4:3, as in sc-07-scanning-desktop. The screen stays on while the view reads a code (DR-06).

### QR handshake: the newcomer shows the answer

![QR handshake: the newcomer shows the answer](sc-07-answer-shown.svg)

- Components: Button "Cancel", Select "Language", ProgressList "Step 2 of 2: show your answer", img, p role="status" "Waiting for their camera to read it.".
- Focus order: 1, 2. On arrival the focus moves to the h1.
- Announcements: On arrival the focus moves to the h1, which is read first, then the text of 6; no separate announcement. Reached straight from a camera view (after a role swap, or for a person coming back who read the offer with Qrew's in-page scanner), the text of 6 starts with "Code read." (SC-36). When the link starts opening, the screen becomes sc-07-linking. If no connectivity check from the other device reaches this one `LINK_OPEN_TIMEOUT` (15 s) after the answer is shown, the status changes: sc-10-swap-offered-answer-shown, with Swap roles; after a role swap, sc-15-network-failure-answer-shown, with Start again. The screen stays on while the answer is shown (DR-06).

### QR handshake: the answer was read and the devices are linking

![QR handshake: the answer was read and the devices are linking](sc-07-linking.svg)

- Components: Button "Cancel", Select "Language", ProgressBar "Linking".
- Focus order: 1, 2. On arrival the focus moves to the h1.
- Announcements: On arrival the focus moves to the h1, which is read first, then the text of 4; no separate announcement. Then: newcomer "You joined the session", other device "Ben joined" (SC-07); after a reconnection "You are back" and "Ben is back" (SC-24). A full session leads to sc-12-refused-newcomer (versions are checked before any link opens); a link that does not open to the sc-10 screens, or after a role swap to sc-15-network-failure.

### The link did not open: the newcomer is offered to swap roles

![The link did not open: the newcomer is offered to swap roles](sc-10-swap-offered-newcomer.svg)

- Components: Button "Cancel", Select "Language", p role="status" "The link did not open", p, Button "Swap roles".
- Focus order: 1, 2, 6. On arrival the focus moves to the h1.
- Announcements: On arrival the focus moves to the h1, which is read first, then the text of 4; no separate announcement.

### The link did not open: the participant is offered to swap roles

![The link did not open: the participant is offered to swap roles](sc-10-swap-offered-participant.svg)

- Components: Button "Cancel", Select "Language", p role="status" "The link did not open", p, Button "Swap roles".
- Focus order: 1, 2, 6. On arrival the focus moves to the h1.
- Announcements: On arrival the focus moves to the h1, which is read first, then the text of 4; no separate announcement.

### No check reached the device showing its answer: it is offered to swap roles

![No check reached the device showing its answer: it is offered to swap roles](sc-10-swap-offered-answer-shown.svg)

- Components: those of `sc-07-answer-shown`, whose status becomes "Not linked yet. If the other device says the link did not open, both of you tap Swap roles." with a warning icon, and Button "Swap roles": the camera starts (`sc-06-camera-starting`), then `sc-11-fresh-offer-shown` (SC-11).
- Focus order: 1, 2, 7. The screen does not change (its `data-screen` stays `sc-07-answer-shown`), so the focus stays where it was.
- Announcements: The new text of 6, without moving the focus (I-14). It comes once no connectivity check from the other device has reached this one `LINK_OPEN_TIMEOUT` after the answer was shown (DR-04): the other camera may not have read the answer yet, or the network carries nothing between the devices (R-03). The answer stays readable, and a check that arrives later still leads to `sc-07-linking`. If only this device swaps roles, the other device's camera, still reading the answer, reads its fresh offer and takes it as the role swap (DR-04). After a role swap, this state is `sc-15-network-failure-answer-shown` (SC-15).

### After a role swap, the newcomer shows a fresh offer

![After a role swap, the newcomer shows a fresh offer](sc-11-fresh-offer-shown.svg)

- Components: Button "Cancel", Select "Language", ProgressList "Roles swapped: step 1 of 2", img, p role="status" "Camera on. Ready to read their answer.", Button "Read their answer".
- Focus order: 1, 2, 7. On arrival the focus moves to the h1.
- Announcements: On arrival the focus moves to the h1, which is read first, then the text of 6; no separate announcement.

### A QR handshake failure explained with a next action

![A QR handshake failure explained with a next action](sc-14-handshake-failure.svg)

- Components: Button "Cancel", Select "Language", p role="status", p, Button "Try again".
- Focus order: 1, 2, 7. On arrival the focus moves to the h1.
- Announcements: On arrival the focus moves to the h1, which is read first, then the text of 4; no separate announcement.

### The link failed again after a role swap

![The link failed again after a role swap](sc-15-network-failure.svg)

- Components: Button "Cancel", Select "Language", p role="status", p, Button "Start again".
- Focus order: 1, 2, 7. On arrival the focus moves to the h1.
- Announcements: On arrival the focus moves to the h1, which is read first, then the text of 4; no separate announcement.

### After a role swap, no check reached the device showing its answer: it says what to do beside it

![After a role swap, no check reached the device showing its answer: it says what to do beside it](sc-15-network-failure-answer-shown.svg)

- Components: those of `sc-07-answer-shown` after a role swap, whose status becomes "Not linked yet. If the other device says these devices cannot reach each other, join another Wi-Fi network on both, then start again." with a warning icon, and Button "Start again", as in `sc-15-network-failure`.
- Focus order: 1, 2, 7. The screen does not change (its `data-screen` stays `sc-07-answer-shown`), so the focus stays where it was.
- Announcements: The new text of 6, without moving the focus (I-14). It comes once no connectivity check from the other device has reached this one `LINK_OPEN_TIMEOUT` after the answer was shown, after a role swap (DR-04, SC-15); the answer stays readable, and a check that arrives later still leads to `sc-07-linking`. The other camera may not have read the answer yet: the status waits for the other device's verdict. Once that camera has read it, on a network that carries nothing between the devices (R-03), the other device's checks time out and it shows `sc-15-network-failure`.

### The newcomer is refused: the session is full

![The newcomer is refused: the session is full](sc-12-refused-newcomer.svg)

- Components: Button "Cancel", Select "Language", p role="status" "The session is full: 8 of 8 participants", the number being the app's maximum that `JoinRefused` carries (`max`), p, Button "Back to the home screen".
- Focus order: 1, 2, 6. On arrival the focus moves to the h1.
- Announcements: On arrival the focus moves to the h1, which is read first, then the text of 4; no separate announcement.
- Session logic: the `explained` screen, side newcomer, with the failure `sessionFull` and `max`.
- The count is a plural form in the catalogs (Paraglide's plural variants): "1 of 1 participant" when the app's maximum is 1.

### The newcomer reads an incompatible offer: it shows a refusal code

![The newcomer reads an incompatible offer: it shows a refusal code](sc-13-versions-newcomer.svg)

- Components: Button "Cancel", Select "Language", p role="status" "Your Qrew versions are incompatible: update Qrew on this device. Turn your screen toward the camera of the device that showed the code, so that it explains this too." (or "on the other device"), p "To update it, close Qrew in every tab on this device, open it again, then try again." (DR-09; or "on the other device"), img (the refusal code), Button "Back to the home screen".
- Focus order: 1, 2, 7. On arrival the focus moves to the h1.
- Announcements: On arrival the focus moves to the h1, which is read first, then the text of 4, the instruction to show the code included; no separate announcement. The status does not start with "Code read.": it says what the code held; the tone and vibration of a code read still play (DR-05). The other device guides its own camera (SC-36); once it reads the code it shows `sc-13-versions-participant`. The screen does not change afterwards, since no link exists.
- Reached when the newcomer reads an offer of an incompatible version, with Qrew's in-page scanner (`sc-07-scanning`) or by opening the offer's URL, in place of `sc-04-display-name`.
- Session logic: the `explained` screen, side newcomer, with the failure `ownMustUpdate` or `otherMustUpdate` and `ViewState.code` holding the refusal code.

### The participant is told that the versions are incompatible

![The participant is told that the versions are incompatible](sc-13-versions-participant.svg)

- Components: Button "Cancel", Select "Language", p role="status" "Your Qrew versions are incompatible: update Qrew on the newcomer's device." (or "on this device"), p "To update it, close Qrew in every tab on the newcomer's device, open it again, then try again." (DR-09; or "on this device"), Button "Back to the session".
- Focus order: 1, 2, 6. On arrival the focus moves to the h1.
- Announcements: On arrival the focus moves to the h1, which is read first, then the text of 4; no separate announcement. Reached from the camera view reading the newcomer's refusal code (an incompatible answer is handled the same); the status does not start with "Code read.", and the tone and vibration play (DR-05).
- Session logic: the `explained` screen, side participant, with the failure `ownMustUpdate` or `otherMustUpdate`; the two devices name the same device, one with `ownMustUpdate`, the other with `otherMustUpdate`.

### A session runs its app: Ben's device

![A session runs its app: Ben's device](sc-17-session-running.svg)

- Components: Menu "Session", Select "Language", p role="status", Disclosure "Participants (3)", section.
- Focus order: 1, 2, 5, then the app's controls. On arrival the focus moves to the h1.
- Announcements: The messages of 4 as they happen, without moving the focus; the newest replaces the last.
- The app goes on when the leader changes and in each group of a network split (SC-19, SC-21, SC-27): nothing on this screen shows who leads.
- After a QR handshake that brought no one, the participant's device (Ana's) comes back to this screen, and 4 says why, with a warning icon:
  - the leader refused the newcomer, the session full, as the refusal leaves on Ana's link to the newcomer, whether Ana's device leads or routes it: "The newcomer could not join: the session is full, 8 of 8 participants." ("1 of 1 participant": a plural form) (SC-12);
  - the link closed before the newcomer was admitted (it cancelled, closed its page, or the network dropped): "The newcomer could not join: the link closed." (a design rule of step 5a, traced by `@SC-14`'s row planned in 5b).
  - On arrival the focus moves to the h1, which is read first, then the status of 4 is announced, as for "You joined the session"; it is not announced twice.

### This participant is disconnected and can come back

![This participant is disconnected and can come back](sc-23-disconnected.svg)

- Components: Menu "Session", Select "Language", p role="status" "You are disconnected", p, Disclosure "Participants (3)", section, Button "Read a code".
- Focus order: 1, 2, 6, 8. On arrival the focus stays where it was; the status is announced.
- Announcements: "You are disconnected", without moving the focus. After the reconnection: "You are back" and sc-17-session-running with the current app state (SC-24, SC-25).

### After a network split, this participant's actions were discarded

![After a network split, this participant's actions were discarded](sc-28-actions-discarded.svg)

- Components: Menu "Session", Select "Language", p role="status", Button "Dismiss message" (an X), Disclosure "Participants (4)", section.
- Focus order: 1, 2, 5, 6, then the app's controls. On arrival the focus does not move.
- Announcements: The text of 4, without moving the focus. Participants whose actions were kept are not told anything.

### A session runs its app: on a computer

![A session runs its app: on a computer](sc-17-session-running-desktop.svg)

- Components: the same as `sc-17-session-running`, in the 480 px column; the
  app area is 448 px wide unless its app asks for up to 960 px.
- Focus order: 1, 2, 5, then the app's controls, as on the phone.
- Announcements: the same as on the phone.

### QR handshake, step 1 of 2: a computer shows the offer

![QR handshake, step 1 of 2: a computer shows the offer](sc-06-offer-shown-desktop.svg)

- Components: the same as `sc-06-offer-shown`, with the same texts;
  "Read their answer" follows the status.
- Focus order: 1, 2, 7, as on the phone.
- Announcements: on arrival the h1, then the status text; no separate
  announcement.

### QR handshake: a computer's camera view reads a code

![QR handshake: a computer's camera view reads a code](sc-07-scanning-desktop.svg)

- Components: the same as `sc-07-scanning`, with the same texts; the camera
  preview is mirrored, and the code is read from the frame as filmed.
- Focus order: 1, 2, 7, 8, as on the phone.
- Announcements: the guidance of `sc-07-scanning`, at most every 2 s,
  except "Code read", at once (DR-05), without moving the focus.

## Texts after a role swap

After a role swap (SC-11) the newcomer shows the code and the participant
reads it, then the other way round. Both devices number the steps alike, as
before the swap: each shows step 1 until its part of it is done. The layouts
are those of the mockups named.

| Step | Device      | Layout                    | Progress                   | h1                | Page title              |
| ---- | ----------- | ------------------------- | -------------------------- | ----------------- | ----------------------- |
| 1    | Newcomer    | `sc-11-fresh-offer-shown` | Roles swapped: step 1 of 2 | Show your code    | Show your code – Qrew   |
| 1    | Participant | `sc-07-scanning`          | Roles swapped: step 1 of 2 | Read their code   | Read their code – Qrew  |
| 2    | Participant | `sc-07-answer-shown`      | Roles swapped: step 2 of 2 | Show your answer  | Show your answer – Qrew |
| 2    | Newcomer    | `sc-07-scanning`          | Roles swapped: step 2 of 2 | Read their answer | Read the answer – Qrew  |

In step 2 the newcomer's camera view has "Show my code again", since its
device showed the code in step 1; in step 1 the participant's camera view has
none, since its device showed no code since the swap. The newcomer's page
title in step 2, "Read the answer – Qrew", is that of `sc-07-scanning`.

If no connectivity check reaches the participant `LINK_OPEN_TIMEOUT` after it
shows its answer in step 2, it keeps the answer on screen and says beside it
what to do if the other device says that these devices cannot reach
each other (`sc-15-network-failure-answer-shown`), instead of offering to swap
roles; the newcomer shows `sc-15-network-failure` once its camera has read the
answer and its checks have timed out.

## Failure texts

The layout of `sc-14-handshake-failure` serves every failure of SC-14 and
SC-16; the texts follow the scenarios. Each failure has its own primary
action, so that no button leads back to the same failure.

| Failure                                                          | Device shown         | Explanation                                               | What to do                                                                         | Primary action          |
| ---------------------------------------------------------------- | -------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------- |
| Camera access refused                                            | The device refusing  | Qrew reads the codes with the camera.                     | Allow the camera for this site in your browser settings, then try again.           | Try again               |
| No camera on the newcomer's device                               | Newcomer's device    | A device without a usable camera cannot join.             | Join from a device with a usable camera.                                           | Back to the home screen |
| The camera is blocked by an in-app browser (DR-11 of the design) | The device concerned | This app's browser does not let Qrew use the camera.      | Open Qrew in your device's browser.                                                | Back                    |
| The in-page scanner cannot read the offer                        | Newcomer's device    | The code could not be read.                               | Hold the devices closer and try again.                                             | Try again               |
| The camera cannot read the answer                                | Participant's device | The code could not be read.                               | Hold the devices closer and try again.                                             | Try again               |
| Local network access denied                                      | The device denied    | Qrew needs local network access to link devices.          | Allow local network access for this site in your browser settings, then try again. | Try again               |
| The only participant has no usable camera                        | Participant's device | Nobody can join through a device without a usable camera. | Create the session again from a device with a usable camera.                       | Back to the home screen |
| A participant without a usable camera                            | Participant's device | Nobody can join through a device without a usable camera. | Let the newcomer join through another participant.                                 | Back to the session     |

## French strings

The tightest English strings, with their French translation, to check that
the layouts hold it. Status boxes and headings wrap; buttons stay on one
line.

| Where                                       | English                                                                                                                                                               | French                                                                                                                                                                             | Fits                                                                                   |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `sc-13` heading                             | The newcomer cannot join                                                                                                                                              | Le nouveau venu ne peut pas rejoindre                                                                                                                                              | on two lines                                                                           |
| `sc-13-versions-newcomer` status            | Your Qrew versions are incompatible: update Qrew on this device. Turn your screen toward the camera of the device that showed the code, so that it explains this too. | Vos versions de Qrew sont incompatibles : mettez à jour Qrew sur cet appareil. Tournez votre écran vers la caméra de l’appareil qui a montré le code, pour qu’il l’explique aussi. | on six lines, as the English                                                           |
| `sc-13-versions-newcomer` next action       | To update it, close Qrew in every tab on this device, open it again, then try again.                                                                                  | Pour le mettre à jour, fermez Qrew dans tous les onglets de cet appareil, rouvrez-le, puis réessayez.                                                                              | on three lines, as the English; the code still ends above the button                   |
| `sc-13-versions-participant` status         | Your Qrew versions are incompatible: update Qrew on the newcomer’s device.                                                                                            | Vos versions de Qrew sont incompatibles : mettez à jour Qrew sur l’appareil du nouveau venu.                                                                                       | on three lines                                                                         |
| `sc-13-versions-participant` next action    | To update it, close Qrew in every tab on the newcomer’s device, open it again, then try again.                                                                        | Pour le mettre à jour, fermez Qrew dans tous les onglets de l’appareil du nouveau venu, rouvrez-le, puis réessayez.                                                                | on four lines (three in English)                                                       |
| `sc-12` status                              | The session is full: 8 of 8 participants. (1 of 1 participant)                                                                                                        | La session est complète : 8 participants sur 8. (1 participant sur 1)                                                                                                              | on two lines; a plural form                                                            |
| `sc-17` status, newcomer refused            | The newcomer could not join: the session is full, 8 of 8 participants. (1 of 1 participant)                                                                           | Le nouveau venu n’a pas pu rejoindre : la session est complète, 8 participants sur 8. (1 participant sur 1)                                                                        | on two lines (three in French); a plural form                                          |
| `sc-17` status, link closed                 | The newcomer could not join: the link closed.                                                                                                                         | Le nouveau venu n’a pas pu rejoindre : la liaison s’est fermée.                                                                                                                    | on two lines                                                                           |
| `sc-11` progress                            | Roles swapped: step 1 of 2                                                                                                                                            | Rôles échangés : étape 1 sur 2                                                                                                                                                     | on one line                                                                            |
| `sc-12` button                              | Back to the home screen                                                                                                                                               | Retour à l’écran d’accueil                                                                                                                                                         | on one line                                                                            |
| `sc-10` button                              | Swap roles                                                                                                                                                            | Échanger les rôles                                                                                                                                                                 | on one line                                                                            |
| `sc-10-swap-offered-answer-shown` status    | Not linked yet. If the other device says the link did not open, both of you tap Swap roles.                                                                           | Pas encore reliés. Si l’autre appareil indique que la liaison ne s’est pas ouverte, touchez tous les deux Échanger les rôles.                                                      | on four lines; the box grows, and the button may fall below the window (Short windows) |
| `sc-15-network-failure-answer-shown` status | Not linked yet. If the other device says these devices cannot reach each other, join another Wi-Fi network on both, then start again.                                 | Pas encore reliés. Si l’autre appareil indique que ces appareils ne peuvent pas se joindre, rejoignez un autre réseau Wi-Fi sur les deux, puis recommencez.                        | on five lines; the button may fall below the window (Short windows)                    |
| `sc-07-scanning` switch                     | Sound and vibration                                                                                                                                                   | Son et vibration                                                                                                                                                                   | on one line                                                                            |
| `sc-28` status                              | The groups are linked again. Your actions during the network split were discarded.                                                                                    | Les groupes sont de nouveau reliés. Vos actions pendant la coupure du réseau ont été écartées.                                                                                     | on six lines; the box grows                                                            |
| Header                                      | Language: English                                                                                                                                                     | Langue : français                                                                                                                                                                  | on one line                                                                            |

## Scenario coverage

Every platform scenario is traced by a mockup of the inventory, or has no
screen of its own for the reason given.

| Scenario | Mockups                                                                                                                                                                                                              | Note                                                                            |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| SC-01    | sc-04-display-name, sc-17-session-running-desktop, sc-17-session-running, sc-32-home                                                                                                                                 | sc-04: creator's name step (I-03) before the session; the outcomes are on sc-17 |
| SC-02    | sc-02-waiting, sc-32-home                                                                                                                                                                                            |                                                                                 |
| SC-03    | sc-02-waiting, sc-17-session-running                                                                                                                                                                                 |                                                                                 |
| SC-04    | sc-04-display-name, sc-17-session-running                                                                                                                                                                            |                                                                                 |
| SC-05    | sc-04-display-name, sc-17-session-running                                                                                                                                                                            |                                                                                 |
| SC-06    | sc-06-camera-starting, sc-06-offer-shown-desktop, sc-06-offer-shown                                                                                                                                                  |                                                                                 |
| SC-07    | sc-06-offer-shown-desktop, sc-06-offer-shown, sc-07-answer-shown, sc-07-linking, sc-07-scanning-desktop, sc-07-scanning, sc-32-home                                                                                  |                                                                                 |
| SC-08    | sc-06-offer-shown                                                                                                                                                                                                    | The newcomer's links with the other participants open without a screen.         |
| SC-09    | none                                                                                                                                                                                                                 | Relaying is invisible to participants.                                          |
| SC-10    | sc-10-swap-offered-answer-shown, sc-10-swap-offered-newcomer, sc-10-swap-offered-participant                                                                                                                         |                                                                                 |
| SC-11    | sc-06-camera-starting, sc-07-answer-shown, sc-07-scanning, sc-10-swap-offered-answer-shown, sc-10-swap-offered-newcomer, sc-10-swap-offered-participant, sc-11-fresh-offer-shown, sc-15-network-failure-answer-shown |                                                                                 |
| SC-12    | sc-12-refused-newcomer, sc-17-session-running                                                                                                                                                                        |                                                                                 |
| SC-13    | sc-13-versions-newcomer, sc-13-versions-participant                                                                                                                                                                  |                                                                                 |
| SC-14    | sc-14-handshake-failure                                                                                                                                                                                              |                                                                                 |
| SC-15    | sc-10-swap-offered-answer-shown, sc-15-network-failure, sc-15-network-failure-answer-shown                                                                                                                           |                                                                                 |
| SC-16    | sc-14-handshake-failure                                                                                                                                                                                              |                                                                                 |
| SC-17    | sc-17-session-running-desktop, sc-17-session-running                                                                                                                                                                 | The app's own mockups show its actions.                                         |
| SC-18    | none                                                                                                                                                                                                                 | A refused action changes nothing on screen; the app's mockups show it.          |
| SC-19    | sc-17-session-running                                                                                                                                                                                                | The app goes on; nothing shows who leads.                                       |
| SC-20    | none                                                                                                                                                                                                                 | A refused message from an older epoch changes nothing on screen.                |
| SC-21    | sc-17-session-running                                                                                                                                                                                                |                                                                                 |
| SC-22    | sc-17-session-running                                                                                                                                                                                                |                                                                                 |
| SC-23    | sc-23-disconnected                                                                                                                                                                                                   |                                                                                 |
| SC-24    | sc-06-offer-shown, sc-07-answer-shown, sc-07-linking, sc-23-disconnected                                                                                                                                             |                                                                                 |
| SC-25    | sc-06-offer-shown, sc-23-disconnected                                                                                                                                                                                |                                                                                 |
| SC-26    | sc-12-refused-newcomer                                                                                                                                                                                               |                                                                                 |
| SC-27    | sc-17-session-running                                                                                                                                                                                                | Each group goes on with the app.                                                |
| SC-28    | sc-17-session-running, sc-28-actions-discarded                                                                                                                                                                       |                                                                                 |
| SC-29    | sc-17-session-running                                                                                                                                                                                                |                                                                                 |
| SC-30    | sc-17-session-running, sc-32-home                                                                                                                                                                                    | Leaving from the Session menu leads to the home screen.                         |
| SC-31    | sc-06-offer-shown, sc-32-home                                                                                                                                                                                        | Offline use looks the same.                                                     |
| SC-32    | sc-32-home                                                                                                                                                                                                           |                                                                                 |
| SC-33    | sc-32-home                                                                                                                                                                                                           |                                                                                 |
| SC-34    | sc-17-session-running-desktop, sc-17-session-running                                                                                                                                                                 |                                                                                 |
| SC-35    | none                                                                                                                                                                                                                 | What the app is told is shown by each app's own mockups.                        |
| SC-36    | sc-04-display-name, sc-07-answer-shown, sc-07-scanning-desktop, sc-07-scanning                                                                                                                                       |                                                                                 |
| SC-37    | sc-17-session-running-desktop, sc-17-session-running, sc-23-disconnected                                                                                                                                             |                                                                                 |
