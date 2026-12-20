# Mockups — platform

Step 3 of the platform: mobile-first mockups of the shell, one per screen
state that the [scenarios](../01-requirements/README.md) reach. Accessibility
comes first (goal G9, constraint C9, decisions D-11 and D-13 in the
[framing](../00-framing/README.md)); components come from React Aria
Components ([ADR-0012](../../decisions/0012-use-react-aria-components-for-ui-components.md)),
styled with Tailwind CSS
([ADR-0013](../../decisions/0013-use-tailwind-css-for-styling.md)). The
`mockups` skill gives the rules and the review checklist.

This first delivery draws 3 of the 18 planned mockups, to validate the
conventions before drawing the others.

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
  actions ("Invite someone", "Leave") are in the "Session" menu.
- **Status messages** are a `p role="status"` with an icon and text: they are
  announced without moving the focus (I-14). On arrival on a new screen the
  focus moves to its `h1`.
- **Actions:** primary and frequent controls are 52 px high and full width, in
  the lower half of the screen; at most one primary action per screen.
- **Focus indicator:** a 3 px outline in `#0050B3`, drawn 2 px away from the
  control so that its contrast is measured against the page background;
  shown on the home mockup.
- Text is English; labels leave room for French, about 30% longer.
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

A state that differs between the two devices of a QR handshake gets one
mockup per device; a state that is the same on both devices gets one mockup
that says so.

| Mockup                           | State                                                                     | Scenarios                                                                                 | Status  |
| -------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------- |
| `sc-32-home`                     | Home: create a session or join one                                        | SC-01, SC-02, SC-07, SC-30, SC-31, SC-32, SC-33                                           | drawn   |
| `sc-04-display-name`             | Choose a display name (creator, I-03, and newcomer)                       | SC-04, SC-05                                                                              | planned |
| `sc-02-waiting`                  | The app waits for 1 more participant                                      | SC-02, SC-03                                                                              | planned |
| `sc-06-camera-starting`          | The camera starts before the offer is shown                               | SC-06, SC-11                                                                              | planned |
| `sc-06-offer-shown`              | QR handshake step 1: a participant shows the offer                        | SC-06, SC-07, SC-08, SC-24, SC-25, SC-31                                                  | drawn   |
| `sc-07-scanning`                 | Camera view reading a code, with non-visual guidance                      | SC-07, SC-11, SC-36                                                                       | planned |
| `sc-07-answer-shown`             | The newcomer or returning participant shows the answer                    | SC-07, SC-24                                                                              | planned |
| `sc-07-linking`                  | Both devices: the answer was read, the link is opening (same on both)     | SC-07, SC-24                                                                              | planned |
| `sc-10-swap-offered-newcomer`    | The link did not open: the newcomer is offered to swap roles              | SC-10                                                                                     | planned |
| `sc-10-swap-offered-participant` | The link did not open: the participant is offered to swap roles           | SC-10                                                                                     | planned |
| `sc-11-fresh-offer-shown`        | After a role swap, the newcomer shows a fresh offer                       | SC-11                                                                                     | planned |
| `sc-14-handshake-failure`        | A handshake failure explained with a next action, on the device concerned | SC-14, SC-16                                                                              | planned |
| `sc-15-network-failure`          | The link failed after a role swap (same on both devices)                  | SC-15                                                                                     | planned |
| `sc-12-refused-newcomer`         | The newcomer is refused: session full, or versions incompatible           | SC-12, SC-13, SC-26                                                                       | planned |
| `sc-13-versions-participant`     | The participant is told that the versions are incompatible                | SC-13                                                                                     | planned |
| `sc-17-session-running`          | A session runs its app                                                    | SC-01, SC-03, SC-04, SC-05, SC-17, SC-19, SC-21, SC-22, SC-27, SC-29, SC-30, SC-34, SC-37 | drawn   |
| `sc-23-disconnected`             | This participant is disconnected and can come back                        | SC-23, SC-24, SC-25, SC-37                                                                | planned |
| `sc-28-actions-discarded`        | After a network split, this participant's actions were discarded          | SC-28                                                                                     | planned |

## Drawn mockups

### Home

![Home: start a session or join one](sc-32-home.svg)

- Components: Select "Language", RadioGroup "Choose an app", Button "Create a
  session" (primary), Button "Join a session".
- Focus order: Language, the app choice, Create a session, Join a session.
- Announcements: "Language: French" after a language change.

### QR handshake, step 1: offer shown

![A participant shows the offer](sc-06-offer-shown.svg)

- Components: Button "Cancel", Select "Language", ProgressList, `img` (the QR
  code), `p role="status"`, Button "Read their answer" (primary).
- Focus order: Cancel, Language, Read their answer.
- Announcements: "Camera on. Ready to read their answer."

### Session running

![A session runs its app](sc-17-session-running.svg)

- Components: Menu "Session" (Invite someone, Leave), Select "Language",
  `p role="status"`, Disclosure "Participants", `section` for the app.
- Focus order: Session, Language, Participants, then the app's controls.
- Announcements: "Chloe is disconnected", "Chloe left", "Chloe is back".

## Scenario coverage

Every platform scenario is traced by a mockup of the inventory, or has no
screen of its own for the reason given.

| Scenario | Mockups                                                                          | Note                                                                    |
| -------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| SC-01    | sc-32-home, sc-17-session-running                                                |                                                                         |
| SC-02    | sc-32-home, sc-02-waiting                                                        |                                                                         |
| SC-03    | sc-02-waiting, sc-17-session-running                                             |                                                                         |
| SC-04    | sc-04-display-name, sc-17-session-running                                        |                                                                         |
| SC-05    | sc-04-display-name, sc-17-session-running                                        |                                                                         |
| SC-06    | sc-06-camera-starting, sc-06-offer-shown                                         |                                                                         |
| SC-07    | sc-32-home, sc-06-offer-shown, sc-07-scanning, sc-07-answer-shown, sc-07-linking |                                                                         |
| SC-08    | sc-06-offer-shown                                                                | The newcomer's links with the other participants open without a screen. |
| SC-09    | none                                                                             | Relaying is invisible to participants.                                  |
| SC-10    | sc-10-swap-offered-newcomer, sc-10-swap-offered-participant                      |                                                                         |
| SC-11    | sc-06-camera-starting, sc-11-fresh-offer-shown, sc-07-scanning                   |                                                                         |
| SC-12    | sc-12-refused-newcomer                                                           |                                                                         |
| SC-13    | sc-12-refused-newcomer, sc-13-versions-participant                               |                                                                         |
| SC-14    | sc-14-handshake-failure                                                          |                                                                         |
| SC-15    | sc-15-network-failure                                                            |                                                                         |
| SC-16    | sc-14-handshake-failure                                                          |                                                                         |
| SC-17    | sc-17-session-running                                                            | The app's own mockups show its actions.                                 |
| SC-18    | none                                                                             | A refused action changes nothing on screen; the app's mockups show it.  |
| SC-19    | sc-17-session-running                                                            | The app goes on; nothing shows who leads.                               |
| SC-20    | none                                                                             | A refused message from an older epoch changes nothing on screen.        |
| SC-21    | sc-17-session-running                                                            |                                                                         |
| SC-22    | sc-17-session-running                                                            |                                                                         |
| SC-23    | sc-23-disconnected                                                               |                                                                         |
| SC-24    | sc-23-disconnected, sc-06-offer-shown, sc-07-answer-shown, sc-07-linking         |                                                                         |
| SC-25    | sc-23-disconnected, sc-06-offer-shown                                            |                                                                         |
| SC-26    | sc-12-refused-newcomer                                                           |                                                                         |
| SC-27    | sc-17-session-running                                                            | Each group goes on with the app.                                        |
| SC-28    | sc-28-actions-discarded                                                          |                                                                         |
| SC-29    | sc-17-session-running                                                            |                                                                         |
| SC-30    | sc-32-home, sc-17-session-running                                                | Leaving from the Session menu leads to the home screen.                 |
| SC-31    | sc-32-home, sc-06-offer-shown                                                    | Offline use looks the same.                                             |
| SC-32    | sc-32-home                                                                       |                                                                         |
| SC-33    | sc-32-home                                                                       |                                                                         |
| SC-34    | sc-17-session-running                                                            |                                                                         |
| SC-35    | none                                                                             | What the app is told is shown by each app's own mockups.                |
| SC-36    | sc-07-scanning                                                                   |                                                                         |
| SC-37    | sc-17-session-running, sc-23-disconnected                                        |                                                                         |
