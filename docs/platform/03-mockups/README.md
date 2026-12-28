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
  `sc-06-camera-starting`; "Read a code", whenever a participant is
  disconnected, this device or another, to link the groups of a network
  split again (SC-28, I-09);
  "Leave".
- **Status messages** are a `p role="status"` with an icon and text: they are
  announced without moving the focus (I-14). Their box grows with the text.
  A new message replaces the last one, except a message that stays until
  dismissed (`sc-28-actions-discarded`, and the lost actions after a
  resync, drawn the same way): a new message then shows below it. At most
  one message of each kind stays: told again, it replaces the earlier one
  and is announced again. Each kind of message that stays has a region of
  its own, below the status region and above the newer messages; another
  message keeps the region that first told it, except that a
  disconnection moves a message from the status region below. The regions
  are in the page, empty, before their first message, so that a new
  message is announced, and a dismissal announces nothing and keeps the
  focus on the other Dismiss buttons.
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
  A longer translation or a long status may push the last control below the
  window: vertical scrolling is then accepted. What must hold: no sideways
  scrolling (WCAG 1.4.10), the primary action reachable by scrolling and by
  the keyboard (focusing it scrolls it into view), and the QR code and the
  camera view whole in the first view, since the other device needs them.
  `sc-15-network-failure-answer-shown` is such a screen: in French, with its
  status and Start again, it is 19 px taller than 640 px in Chromium.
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
| `sc-07-scanning`                     | Camera view reading a code, with non-visual guidance                                            | SC-07, SC-11, SC-14, SC-36                                                                              | drawn  |
| `sc-07-answer-shown`                 | The newcomer or disconnected participant shows the answer                                       | SC-07, SC-11, SC-24, SC-36                                                                              | drawn  |
| `sc-07-linking`                      | Both devices: the answer was read, the link is opening (same on both)                           | SC-07, SC-24                                                                                            | drawn  |
| `sc-10-swap-offered-newcomer`        | The link did not open: the newcomer is offered to swap roles                                    | SC-10, SC-11                                                                                            | drawn  |
| `sc-10-swap-offered-participant`     | The link did not open: the participant is offered to swap roles                                 | SC-10, SC-11                                                                                            | drawn  |
| `sc-10-swap-offered-answer-shown`    | No check reached the device showing its answer: it is offered to swap roles beside it           | SC-10, SC-11, SC-15                                                                                     | drawn  |
| `sc-11-fresh-offer-shown`            | After a role swap, the newcomer shows a fresh offer                                             | SC-11                                                                                                   | drawn  |
| `sc-14-handshake-failure`            | A handshake failure explained with a next action, on the device concerned                       | SC-14, SC-16, SC-24, SC-28                                                                              | drawn  |
| `sc-15-network-failure`              | The link failed after a role swap (each device whose checks timed out)                          | SC-15                                                                                                   | drawn  |
| `sc-15-network-failure-answer-shown` | After a role swap, no check reached the device showing its answer: it says what to do beside it | SC-11, SC-15                                                                                            | drawn  |
| `sc-12-refused-newcomer`             | The newcomer is refused: the session is full                                                    | SC-12, SC-26                                                                                            | drawn  |
| `sc-13-versions-newcomer`            | The newcomer reads an incompatible offer: it shows a refusal code                               | SC-13                                                                                                   | drawn  |
| `sc-13-versions-participant`         | The participant is told that the versions are incompatible                                      | SC-13                                                                                                   | drawn  |
| `sc-17-session-running`              | A session runs its app                                                                          | SC-01, SC-03, SC-04, SC-05, SC-12, SC-17, SC-19, SC-21, SC-22, SC-27, SC-28, SC-29, SC-30, SC-34, SC-37 | drawn  |
| `sc-23-disconnected`                 | This device is disconnected from the other participants                                         | SC-23, SC-24, SC-25, SC-37                                                                              | drawn  |
| `sc-28-actions-discarded`            | After a network split, this participant's actions were discarded                                | SC-28                                                                                                   | drawn  |
| `sc-17-session-running-desktop`      | A session runs its app, on a computer                                                           | SC-01, SC-17, SC-34, SC-37                                                                              | drawn  |
| `sc-06-offer-shown-desktop`          | QR handshake step 1, on a computer                                                              | SC-06, SC-07                                                                                            | drawn  |
| `sc-07-scanning-desktop`             | Camera view reading a code, on a computer                                                       | SC-07, SC-14, SC-36                                                                                     | drawn  |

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
- Announcements: The guidance of 6, without moving the focus; "Code read" at once, other guidance at most every 2 s (DR-05). After `CODE_NOT_READ_HINT` (6 s) of frames with a code in view but not read, the guidance becomes "Code in view but not read: move the devices closer and hold still." (`codeInViewMoveCloser`); the count restarts only after a code read, a scan restart, or no code in view for 2 s, so that a flickering detection still gets it. No time limit and no failure screen (DR-04, WCAG 2.2.1).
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
- Announcements: On arrival the focus moves to the h1, which is read first, then the text of 4; no separate announcement. Then: newcomer "You joined the session", other device "Ben joined" (SC-07); after a reconnection, once merged, "Connected to the others again" and "Ben is back" (SC-24); a merge that the disconnected participant abandons, its kept leader gone before the merge's outcome, ends this screen: back to sc-23-disconnected with "Could not link again. Read a code to try again." (SC-24). A full session leads to sc-12-refused-newcomer (versions are checked before any link opens); a disconnected participant's reading of another session's code (`otherSession`, SC-24) and a member refused when the groups are linked again over the app's maximum (`fullAfterMerge`, SC-28) lead to sc-14-handshake-failure's layout with their texts (Failure texts); a link that does not open to the sc-10 screens, or after a role swap to sc-15-network-failure.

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
- Focus order: 1, 2, 7. The screen does not change (its `data-screen` stays `sc-07-answer-shown`), so the focus stays where it was. At 360 × 640 the page may scroll vertically to reach Start again (Short windows), never sideways.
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

- Components: Button "Cancel", Select "Language", p role="status" "Your Qrew versions are incompatible: update Qrew on the newcomer’s device." (or "on this device"), p "To update it, close Qrew in every tab on the newcomer’s device, open it again, then try again." (DR-09; or "on this device"), Button "Back to the session".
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

### This device is disconnected from the other participants

![This device is disconnected from the other participants](sc-23-disconnected.svg)

- Components: Menu "Session", Select "Language", p role="status" "Disconnected from the others", p, Disclosure "Participants (3)", section, Button "Read a code".
- Focus order: 1, 2, 6, the app's controls, 8. On arrival the focus stays where it was; the status is announced. Back from sc-07-linking, after an abandoned merge, the focus moves to the h1, since the control that held it is gone.
- Announcements: "Disconnected from the others", without moving the focus. An action tried in the app's view: "Paused until the connection is back", below the status. Once linked again, at the merge's outcome: "Connected to the others again", then sc-17-session-running with the current app state (SC-24, SC-25). A merge that this device abandons, its kept leader gone before the merge's outcome (message protocol, Linking groups again, step 4), ends the QR handshake screens and comes back here: the h1 is read, then "Could not link again. Read a code to try again." is announced once, below the status, with a warning icon, as the newest message; "Read a code" stays the primary action (SC-24).
- When: the device is a participant, the session has another member, and the device hears none of them, none heard since the page loaded included: so it shows this screen at once after a page reload (SC-25, I-12). It follows what the device hears, not its replica's entries. A device cannot tell whether it or the others lost the network, so no text says which: the list shows "Ben (you)" with no status and every other participant as disconnected, and the summary counts them ("2 disconnected"). In a session of two, both devices show it, and either can show its code to the other.
- The status of 4 stays while the state lasts; other messages show below it, as below a message that stays until dismissed. The disconnections that the device's group of one numbers are not announced: the list shows them, and no text names the side that lost the network. A newcomer admitted through "Invite someone" also ends the state, with "Dan joined" rather than "Connected to the others again".
- "Invite someone" stays in the menu, a full session included, since the reader may be a disconnected participant, which keeps its place; a newcomer is refused as full (SC-12, SC-26). "Read a code" is the primary action.
- The app's view stays readable and focusable, with the last app state; an action is not kept, and the status "Paused until the connection is back" is announced. It shows below the status, near the top: on a tall app view, a person who tries an action low on the page may not see it appear; it is announced, and the page is not scrolled to it, which is accepted, as for every status message. This screen replaces the waiting state of `sc-02-waiting` while it lasts, even when the app is paused (DR-17).

### After a network split, this participant's actions were discarded

![After a network split, this participant's actions were discarded](sc-28-actions-discarded.svg)

- Components: Menu "Session", Select "Language", p role="status", Button "Dismiss message" (an X), Disclosure "Participants (4)", section.
- Focus order: 1, 2, 5, 6, then the app's controls. On arrival the focus does not move.
- Announcements: The text of 4, without moving the focus. Participants whose actions were kept are not told anything.
- The same layout, with the same warning icon and Dismiss button, tells a participant whose own actions a resync replaced, after a failover whose new leader did not hold them (DR-03), with a text of its own, since no network split took place: "Your last actions were lost in a connection problem. Do them again if needed." It stays until dismissed, and is announced the same way.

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

The layout of `sc-14-handshake-failure` serves every failure below (SC-14,
SC-16, a return through another session's code, `otherSession`, which
`JoinRefused` gives: message protocol, `JoinRequest`, and a member refused
when the groups are linked again over the app's maximum, `fullAfterMerge`:
message protocol, Linking groups again, step 4, SC-28, D-15): the h1 says what is
needed or what happened, the status what happened, then the explanation,
"What to do" and one primary action. A device with a saved session reads
every code as a disconnected participant, by the camera app or by "Read a code" (message
protocol, Session identifier): another session's code gives `otherSession`,
and the device joins another session only once it has left its own. A failure that
comes back, as when Try again is tapped before the setting is changed, shows
the screen again and moves the focus to the h1 again, so that it is read
again. A code in view but not read has no failure screen: the scan guidance
says "Code in view but not read: move the devices closer and hold still."
after 6 s, and the camera view keeps reading (DR-04, DR-05, `sc-07-scanning`).

"As \"Join a session\" on the home screen" means: the camera view reading the
offer (`sc-07-scanning`), then the display name, filled with the one already
chosen. That name is the shell's own UI state, kept in `QrewApp` while the
page lives, not a field of the Session API's state (design README, Screens).

At a role swap, the camera starts again on both devices: the newcomer's to
show its fresh offer, the participant's to read it. A camera that fails there
shows that device's camera failure (`cameraDenied`, `cameraMissing` or
`inAppBrowser`, with the same texts) and ends its handshake; its Try again
leads where that device's handshake starts again (the newcomer: as "Join a
session"; a participant: a new invitation). The QR links closed at
`LINK_OPEN_TIMEOUT`, so nothing reaches the other device: it stays on its
role swap screen, reading with no time limit (DR-04) or showing its fresh
offer, until its person cancels or starts again. This is accepted: the two
people stand together, and the failure screen on one device tells both what
happened; no link exists that could carry a message, and none is planned.

The layout has no fixed height: the h1, the status and the texts wrap, and the
button stays at the bottom of the content, scrolled into view when needed. The
"Fits" column gives the lines each text takes at 360 px.

| Failure                                                                                                                     | Device shown                                                                             | h1                                  | Page title                  | Status                                                                        | Explanation                                                                                          | What to do                                                                         | Primary action, and where it leads                                                                                                                                                                        | Fits                                                                |
| --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------- | --------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Camera access refused (`cameraDenied`)                                                                                      | Any device whose camera is refused: the newcomer's, or a participant's when inviting     | The camera is needed                | Camera needed – Qrew        | Camera access was refused.                                                    | Qrew reads the codes with the camera.                                                                | Allow the camera for this site in your browser settings, then try again.           | Try again: where this device's handshake starts again: on the newcomer's device, as "Join a session" on the home screen; on a participant's, a new invitation (`sc-06-camera-starting`), the session kept | h1 1 line, status 1, explanation 1, what to do 2; French 2, 1, 1, 3 |
| No usable camera on the newcomer's device (`cameraMissing`)                                                                 | The newcomer's device                                                                    | A camera is needed to join          | Camera missing – Qrew       | No usable camera was found on this device.                                    | A device without a usable camera cannot join.                                                        | Join from a device with a usable camera.                                           | Back to the home screen (`sc-32-home`)                                                                                                                                                                    | 2, 2, 2, 1; French 3, 2, 2, 2                                       |
| The camera is blocked by an in-app browser (`inAppBrowser`, DR-11 of the design)                                            | The device concerned                                                                     | Open Qrew in your browser           | Open in your browser – Qrew | This app’s browser does not let Qrew use the camera.                          | Qrew needs your device’s own browser to use the camera.                                              | Open Qrew in your device’s browser, for example from this app’s menu.              | Back: the screen before the handshake, the home screen or the session                                                                                                                                     | 2, 2, 2, 2; French 2, 2, 2, 3                                       |
| Local network access denied (`localNetworkDenied`)                                                                          | The device denied, newcomer or participant                                               | Local network access is needed      | Local network needed – Qrew | Local network access was refused.                                             | Qrew needs local network access to link devices.                                                     | Allow local network access for this site in your browser settings, then try again. | Try again: on the newcomer's device, as "Join a session" on the home screen; on a participant's, a new invitation (`sc-06-camera-starting`)                                                               | 2, 1, 2, 2; French 2, 2, 2, 3                                       |
| The link closes before the newcomer has joined the session (`linkClosedBeforeJoining`)                                      | The newcomer's device                                                                    | The link closed                     | Link closed – Qrew          | The link closed before you joined the session.                                | The other person may have cancelled or closed Qrew, or the network dropped.                          | Ask the other person to show the code again, then try again.                       | Try again: as "Join a session" on the home screen                                                                                                                                                         | 1, 2, 2, 2; French 1, 2, 2, 3                                       |
| A device with a saved session read the code of another session's participant (`otherSession`)                               | A device with a saved session, a disconnected participant, whatever way it read the code | This code is from another session   | Other session – Qrew        | The code you read belongs to another session.                                 | This device still belongs to its own session.                                                        | Read a code shown in your own session, or leave your session to join this one.     | Back to the session: `sc-23-disconnected`, the session kept                                                                                                                                               | 2, 2, 2, 2; French 2, 2, 2, 3                                       |
| A member of the other group refused when the groups are linked again over the app's maximum (`fullAfterMerge`, SC-28, D-15) | The refused member's device, whatever screen it showed; it has left the session          | The session became full             | Session full – Qrew         | When the groups were linked again, the session was full: 8 of 8 participants. | You were among the last to join during the network split. What you did in the session was discarded. | Create a new session, or join another one.                                         | Back to the home screen (`sc-32-home`), the session forgotten; the header's Cancel leads there too, kept so that every explained screen has one header                                                    | 1, 2, 3, 1; French 2, 3, 4, 2                                       |
| No usable camera on the only participant's device (`cameraMissing`, SC-16)                                                  | The participant's device                                                                 | Nobody can join through this device | Cannot invite – Qrew        | This device has no usable camera.                                             | Nobody can join through a device without a usable camera.                                            | Create the session again from a device with a usable camera.                       | Back to the home screen (`sc-32-home`)                                                                                                                                                                    | 2, 1, 2, 2; French 3, 2, 2, 2                                       |
| No usable camera on a participant's device, others present (`cameraMissing`, SC-16)                                         | The participant's device                                                                 | Nobody can join through this device | Cannot invite – Qrew        | This device has no usable camera.                                             | Nobody can join through a device without a usable camera.                                            | Let the newcomer join through another participant.                                 | Back to the session (`sc-17-session-running`)                                                                                                                                                             | 2, 1, 2, 2; French 3, 2, 2, 2                                       |

French, with the typographic apostrophe and a narrow no-break space (U+202F)
before the colon, as in the catalogs:

| Failure                         | h1                                          | Page title                          | Status                                                                                         | Explanation                                                                                                                                  | What to do                                                                                      | Primary action             |
| ------------------------------- | ------------------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------- |
| `cameraDenied`                  | La caméra est nécessaire                    | Caméra nécessaire – Qrew            | L’accès à la caméra a été refusé.                                                              | Qrew lit les codes avec la caméra.                                                                                                           | Autorisez la caméra pour ce site dans les réglages du navigateur, puis réessayez.               | Réessayer                  |
| `cameraMissing`                 | Une caméra est nécessaire pour rejoindre    | Caméra absente – Qrew               | Aucune caméra utilisable n’a été trouvée sur cet appareil.                                     | Un appareil sans caméra utilisable ne peut pas rejoindre.                                                                                    | Rejoignez depuis un appareil avec une caméra utilisable.                                        | Retour à l’écran d’accueil |
| `inAppBrowser`                  | Ouvrez Qrew dans votre navigateur           | Ouvrir dans votre navigateur – Qrew | Le navigateur de cette app ne laisse pas Qrew utiliser la caméra.                              | Qrew a besoin du navigateur de votre appareil pour utiliser la caméra.                                                                       | Ouvrez Qrew dans le navigateur de votre appareil, par exemple depuis le menu de cette app.      | Retour                     |
| `localNetworkDenied`            | L’accès au réseau local est nécessaire      | Réseau local nécessaire – Qrew      | L’accès au réseau local a été refusé.                                                          | Qrew a besoin d’accéder au réseau local pour relier les appareils.                                                                           | Autorisez l’accès au réseau local pour ce site dans les réglages du navigateur, puis réessayez. | Réessayer                  |
| `linkClosedBeforeJoining`       | La liaison s’est fermée                     | Liaison fermée – Qrew               | La liaison s’est fermée avant que vous ayez rejoint la session.                                | L’autre personne a peut-être annulé ou fermé Qrew, ou le réseau a été coupé.                                                                 | Demandez à l’autre personne de montrer à nouveau le code, puis réessayez.                       | Réessayer                  |
| `otherSession`                  | Ce code vient d’une autre session           | Autre session – Qrew                | Le code lu appartient à une autre session.                                                     | Cet appareil fait toujours partie de sa propre session.                                                                                      | Lisez un code montré dans votre session, ou quittez-la pour rejoindre celle-ci.                 | Retour à la session        |
| `fullAfterMerge`                | La session est devenue complète             | Session complète – Qrew             | Quand les groupes ont été de nouveau reliés, la session était complète : 8 participants sur 8. | Vous avez rejoint la session parmi les dernières personnes pendant la coupure du réseau. Ce que vous avez fait dans la session a été écarté. | Créez une nouvelle session ou rejoignez-en une autre.                                           | Retour à l’écran d’accueil |
| SC-16, only participant         | Personne ne peut rejoindre par cet appareil | Invitation impossible – Qrew        | Cet appareil n’a pas de caméra utilisable.                                                     | Personne ne peut rejoindre par un appareil sans caméra utilisable.                                                                           | Recréez la session depuis un appareil avec une caméra utilisable.                               | Retour à l’écran d’accueil |
| SC-16, others present           | Personne ne peut rejoindre par cet appareil | Invitation impossible – Qrew        | Cet appareil n’a pas de caméra utilisable.                                                     | Personne ne peut rejoindre par un appareil sans caméra utilisable.                                                                           | Laissez la personne invitée rejoindre par un autre appareil de la session.                      | Retour à la session        |
| `sc-15-network-failure` (SC-15) | Ces appareils ne peuvent pas se joindre     | Liaison impossible – Qrew           | La liaison ne s’est pas ouverte, même en échangeant les rôles.                                 | Ce réseau Wi-Fi ne laisse peut-être pas les appareils se joindre.                                                                            | Rejoignez un autre réseau Wi-Fi sur les deux appareils, puis recommencez.                       | Recommencer                |

The last row is the layout of `sc-15-network-failure`, whose English texts
its mockup gives. The count of `fullAfterMerge` is the device's own
app's maximum, a plural form in the catalogs as in `sc-12-refused-newcomer`
("1 of 1 participant", « 1 participant sur 1 »). That screen needs no
mockup of its own: it is `sc-14-handshake-failure`'s layout with these
texts, shown whether or not a QR handshake was under way. The labels shared by these screens: "What to do" is "Que
faire", "Try again" "Réessayer", "Start again" "Recommencer", "Back"
"Retour".

## French strings

The tightest English strings, with their French translation, to check that
the layouts hold it. Status boxes and headings wrap; buttons stay on one
line. A display name tells no gender, so no French word agrees with a
participant: a status agrees in number only ("joignable", "injoignable",
which say nothing of the Internet that Qrew does without), and a sentence
about a participant uses those words or an invariable phrase ("Chloe est
injoignable", "Chloe est de retour"), never an adjective that agrees
("déconnecté", "déconnectée"), nor a masculine generic ("Chacun garde sa
place", "le nouveau venu"): the person who joins is "la personne invitée",
and a device of the session stands for a participant ("par un autre appareil
de la session"). "Participant" is the glossary's noun for the role and
stays, in a count ("8 participants sur 8"), a default name ("Participant 2")
or a group ("Les participants injoignables"). One word, "injoignable", says a
participant's disconnection everywhere, as "disconnected" does in English;
the device's own state says "Connexion perdue avec les autres" and
"Connexion rétablie avec les autres", and no text names the side that lost
the network.

| Where                                       | English                                                                                                                                                               | French                                                                                                                                                                             | Fits                                                                                   |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `sc-13` heading                             | The newcomer cannot join                                                                                                                                              | La personne invitée ne peut pas rejoindre                                                                                                                                          | on two lines                                                                           |
| `sc-13-versions-newcomer` status            | Your Qrew versions are incompatible: update Qrew on this device. Turn your screen toward the camera of the device that showed the code, so that it explains this too. | Vos versions de Qrew sont incompatibles : mettez à jour Qrew sur cet appareil. Tournez votre écran vers la caméra de l’appareil qui a montré le code, pour qu’il l’explique aussi. | on six lines, as the English                                                           |
| `sc-13-versions-newcomer` next action       | To update it, close Qrew in every tab on this device, open it again, then try again.                                                                                  | Pour le mettre à jour, fermez Qrew dans tous les onglets de cet appareil, rouvrez-le, puis réessayez.                                                                              | on three lines, as the English; the code still ends above the button                   |
| `sc-13-versions-participant` status         | Your Qrew versions are incompatible: update Qrew on the newcomer’s device.                                                                                            | Vos versions de Qrew sont incompatibles : mettez à jour Qrew sur l’appareil de la personne invitée.                                                                                | on three lines                                                                         |
| `sc-13-versions-participant` next action    | To update it, close Qrew in every tab on the newcomer’s device, open it again, then try again.                                                                        | Pour le mettre à jour, fermez Qrew dans tous les onglets de l’appareil de la personne invitée, rouvrez-le, puis réessayez.                                                         | on four lines (three in English)                                                       |
| `sc-12` status                              | The session is full: 8 of 8 participants. (1 of 1 participant)                                                                                                        | La session est complète : 8 participants sur 8. (1 participant sur 1)                                                                                                              | on two lines; a plural form                                                            |
| `sc-17` status, newcomer refused            | The newcomer could not join: the session is full, 8 of 8 participants. (1 of 1 participant)                                                                           | La personne invitée n’a pas pu rejoindre : la session est complète, 8 participants sur 8. (1 participant sur 1)                                                                    | on two lines (three in French); a plural form                                          |
| `sc-17` status, link closed                 | The newcomer could not join: the link closed.                                                                                                                         | La personne invitée n’a pas pu rejoindre : la liaison s’est fermée.                                                                                                                | on two lines                                                                           |
| `sc-11` progress                            | Roles swapped: step 1 of 2                                                                                                                                            | Rôles échangés : étape 1 sur 2                                                                                                                                                     | on one line                                                                            |
| `sc-12` button                              | Back to the home screen                                                                                                                                               | Retour à l’écran d’accueil                                                                                                                                                         | on one line                                                                            |
| `sc-10` button                              | Swap roles                                                                                                                                                            | Échanger les rôles                                                                                                                                                                 | on one line                                                                            |
| `sc-10-swap-offered-answer-shown` status    | Not linked yet. If the other device says the link did not open, both of you tap Swap roles.                                                                           | Pas encore reliés. Si l’autre appareil indique que la liaison ne s’est pas ouverte, touchez Échanger les rôles sur les deux appareils.                                             | on four lines; the box grows, and the button may fall below the window (Short windows) |
| `sc-15-network-failure-answer-shown` status | Not linked yet. If the other device says these devices cannot reach each other, join another Wi-Fi network on both, then start again.                                 | Pas encore reliés. Si l’autre appareil indique que ces appareils ne peuvent pas se joindre, rejoignez un autre réseau Wi-Fi sur les deux, puis recommencez.                        | on five lines; the button may fall below the window (Short windows)                    |
| `sc-07-scanning` guidance after 6 s         | Code in view but not read: move the devices closer and hold still.                                                                                                    | Code en vue mais pas lu : rapprochez les appareils et ne bougez plus.                                                                                                              | on two lines                                                                           |
| `sc-07-scanning` switch                     | Sound and vibration                                                                                                                                                   | Son et vibration                                                                                                                                                                   | on one line                                                                            |
| `sc-28` status                              | The groups are linked again. Your actions during the network split were discarded.                                                                                    | Les groupes sont de nouveau reliés. Vos actions pendant la coupure du réseau ont été écartées.                                                                                     | on six lines; the box grows                                                            |
| `sc-28` layout, lost actions status         | Your last actions were lost in a connection problem. Do them again if needed.                                                                                         | Vos dernières actions ont été perdues lors d’un problème de connexion. Refaites-les si besoin.                                                                                     | about as long as `sc-28`'s status; the box grows                                       |
| `sc-28` button, accessible name of the X    | Dismiss message                                                                                                                                                       | Fermer le message                                                                                                                                                                  | not shown: the name of a 44 px icon button                                             |
| `sc-17` status, a participant disconnected  | Chloe is disconnected                                                                                                                                                 | Chloe est injoignable                                                                                                                                                              | on one line                                                                            |
| Participants list, a status                 | connected; disconnected                                                                                                                                               | joignable ; injoignable                                                                                                                                                            | on the name's line, or below it                                                        |
| Participants summary                        | 1 disconnected (2 disconnected)                                                                                                                                       | 1 injoignable (2 injoignables)                                                                                                                                                     | on one line; a plural form                                                             |
| `sc-17` status, a participant back          | Chloe is back                                                                                                                                                         | Chloe est de retour                                                                                                                                                                | on one line                                                                            |
| `sc-23` page title                          | Disconnected – Qrew                                                                                                                                                   | Connexion perdue – Qrew                                                                                                                                                            | —                                                                                      |
| `sc-23` status                              | Disconnected from the others                                                                                                                                          | Connexion perdue avec les autres                                                                                                                                                   | on one line                                                                            |
| `sc-23` explanation                         | Everyone keeps their place. To link again, read another participant’s code, or show yours: Session, then Invite someone.                                              | Toutes les places sont gardées. Pour vous relier de nouveau, lisez le code d’un autre appareil ou montrez le vôtre : Session, puis Inviter quelqu’un.                              | on four lines (three in English)                                                       |
| `sc-23` status, an action tried             | Paused until the connection is back                                                                                                                                   | En pause jusqu’au retour de la connexion                                                                                                                                           | on one line                                                                            |
| `sc-23` button                              | Read a code                                                                                                                                                           | Lire un code                                                                                                                                                                       | on one line                                                                            |
| Status after `sc-23`                        | Connected to the others again                                                                                                                                         | Connexion rétablie avec les autres                                                                                                                                                 | on one line                                                                            |
| `sc-23` status, a merge abandoned           | Could not link again. Read a code to try again.                                                                                                                       | Impossible de vous relier de nouveau. Lisez un code pour réessayer.                                                                                                                | on two lines                                                                           |
| Header                                      | Language: English                                                                                                                                                     | Langue : français                                                                                                                                                                  | on one line                                                                            |

## Scenario coverage

Every platform scenario is traced by a mockup of the inventory, or has no
screen of its own for the reason given.

| Scenario | Mockups                                                                                                                                                                                                              | Note                                                                                                                                                              |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SC-01    | sc-04-display-name, sc-17-session-running-desktop, sc-17-session-running, sc-32-home                                                                                                                                 | sc-04: creator's name step (I-03) before the session; the outcomes are on sc-17                                                                                   |
| SC-02    | sc-02-waiting, sc-32-home                                                                                                                                                                                            |                                                                                                                                                                   |
| SC-03    | sc-02-waiting, sc-17-session-running                                                                                                                                                                                 |                                                                                                                                                                   |
| SC-04    | sc-04-display-name, sc-17-session-running                                                                                                                                                                            |                                                                                                                                                                   |
| SC-05    | sc-04-display-name, sc-17-session-running                                                                                                                                                                            |                                                                                                                                                                   |
| SC-06    | sc-06-camera-starting, sc-06-offer-shown-desktop, sc-06-offer-shown                                                                                                                                                  |                                                                                                                                                                   |
| SC-07    | sc-06-offer-shown-desktop, sc-06-offer-shown, sc-07-answer-shown, sc-07-linking, sc-07-scanning-desktop, sc-07-scanning, sc-32-home                                                                                  |                                                                                                                                                                   |
| SC-08    | sc-06-offer-shown                                                                                                                                                                                                    | The newcomer's links with the other participants open without a screen.                                                                                           |
| SC-09    | none                                                                                                                                                                                                                 | Relaying is invisible to participants.                                                                                                                            |
| SC-10    | sc-10-swap-offered-answer-shown, sc-10-swap-offered-newcomer, sc-10-swap-offered-participant                                                                                                                         |                                                                                                                                                                   |
| SC-11    | sc-06-camera-starting, sc-07-answer-shown, sc-07-scanning, sc-10-swap-offered-answer-shown, sc-10-swap-offered-newcomer, sc-10-swap-offered-participant, sc-11-fresh-offer-shown, sc-15-network-failure-answer-shown |                                                                                                                                                                   |
| SC-12    | sc-12-refused-newcomer, sc-17-session-running                                                                                                                                                                        |                                                                                                                                                                   |
| SC-13    | sc-13-versions-newcomer, sc-13-versions-participant                                                                                                                                                                  |                                                                                                                                                                   |
| SC-14    | sc-07-scanning, sc-07-scanning-desktop, sc-14-handshake-failure                                                                                                                                                      |                                                                                                                                                                   |
| SC-15    | sc-10-swap-offered-answer-shown, sc-15-network-failure, sc-15-network-failure-answer-shown                                                                                                                           |                                                                                                                                                                   |
| SC-16    | sc-14-handshake-failure                                                                                                                                                                                              |                                                                                                                                                                   |
| SC-17    | sc-17-session-running-desktop, sc-17-session-running                                                                                                                                                                 | The app's own mockups show its actions.                                                                                                                           |
| SC-18    | none                                                                                                                                                                                                                 | A refused action changes nothing on screen; the app's mockups show it.                                                                                            |
| SC-19    | sc-17-session-running                                                                                                                                                                                                | The app goes on; nothing shows who leads.                                                                                                                         |
| SC-20    | none                                                                                                                                                                                                                 | A refused message from an older epoch changes nothing on screen.                                                                                                  |
| SC-21    | sc-17-session-running                                                                                                                                                                                                |                                                                                                                                                                   |
| SC-22    | sc-17-session-running                                                                                                                                                                                                |                                                                                                                                                                   |
| SC-23    | sc-23-disconnected                                                                                                                                                                                                   |                                                                                                                                                                   |
| SC-24    | sc-06-offer-shown, sc-07-answer-shown, sc-07-linking, sc-23-disconnected, sc-14-handshake-failure                                                                                                                    | sc-14-handshake-failure's layout with the texts of `otherSession` (Failure texts), for a disconnected participant's reading of another session's code             |
| SC-25    | sc-06-offer-shown, sc-23-disconnected                                                                                                                                                                                |                                                                                                                                                                   |
| SC-26    | sc-12-refused-newcomer                                                                                                                                                                                               |                                                                                                                                                                   |
| SC-27    | sc-17-session-running                                                                                                                                                                                                | Each group goes on with the app.                                                                                                                                  |
| SC-28    | sc-17-session-running, sc-28-actions-discarded, sc-14-handshake-failure                                                                                                                                              | sc-14-handshake-failure's layout with the texts of `fullAfterMerge` (Failure texts), for a member refused over the app's maximum when the groups are linked again |
| SC-29    | sc-17-session-running                                                                                                                                                                                                |                                                                                                                                                                   |
| SC-30    | sc-17-session-running, sc-32-home                                                                                                                                                                                    | Leaving from the Session menu leads to the home screen.                                                                                                           |
| SC-31    | sc-06-offer-shown, sc-32-home                                                                                                                                                                                        | Offline use looks the same.                                                                                                                                       |
| SC-32    | sc-32-home                                                                                                                                                                                                           |                                                                                                                                                                   |
| SC-33    | sc-32-home                                                                                                                                                                                                           |                                                                                                                                                                   |
| SC-34    | sc-17-session-running-desktop, sc-17-session-running                                                                                                                                                                 |                                                                                                                                                                   |
| SC-35    | none                                                                                                                                                                                                                 | What the app is told is shown by each app's own mockups.                                                                                                          |
| SC-36    | sc-04-display-name, sc-07-answer-shown, sc-07-scanning-desktop, sc-07-scanning                                                                                                                                       |                                                                                                                                                                   |
| SC-37    | sc-17-session-running-desktop, sc-17-session-running, sc-23-disconnected                                                                                                                                             |                                                                                                                                                                   |
