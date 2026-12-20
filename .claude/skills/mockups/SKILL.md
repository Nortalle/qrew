---
name: mockups
description: >-
  Writes and reviews the Step 3 mockups of the platform or of an app:
  mobile-first wireframes in hand-written SVG, one per screen state reached by
  the scenarios, each annotated with its React Aria Components, focus order
  and screen reader behaviour, checked against WCAG 2.2 AA and the Laws of UX.
  Contains a producer guide and a reviewer checklist; the reviewer renders
  every mockup first and checks it against the scenarios it traces to. Use it
  when starting Step 3, when a scenario adds or changes a screen state, and to
  review mockups. Triggers: "mockup", "wireframe", "screen", "Step 3",
  "accessibility of the screens", "Laws of UX", "review the mockups",
  "maquette", "fil de fer", "écran", "étape 3", "revue des maquettes".
---

# Mockups

A mockup shows one screen state that a scenario reaches, on a phone first, and
says how it is built and how it behaves for people who do not see it.
Accessibility comes first (goal G9, constraint C9, decision D-11): a mockup
that looks right but fails WCAG 2.2 AA is wrong. Layout, naming and
traceability come from the `project-conventions` skill; the words come from
the framing glossary; the components come from React Aria Components
(ADR-0012) styled with Tailwind CSS (ADR-0013).

## Producer guide

### 1. Files

| File                                                        | Content                                                        |
| ----------------------------------------------------------- | -------------------------------------------------------------- |
| `docs/<scope>/03-mockups/README.md`                         | Conventions used, screen inventory, scenario coverage, palette |
| `docs/<scope>/03-mockups/<scenario-id>-<state>.svg`         | One mockup per screen state, named after its main scenario     |
| `docs/<scope>/03-mockups/<scenario-id>-<state>-desktop.svg` | The same state in a wide window, one per kind of layout        |

- The file name carries the main scenario ID in lowercase
  (`sc-06-offer-shown.svg`, `ttt-sc-02-board-full.svg`). Other scenarios that
  reach the same state are listed in the mockup's `Traces` comment.
- Each SVG starts with `<title>` (the state, in words), `<desc>` (one
  sentence) and an XML comment `<!-- Traces: SC-06, SC-07 -->`.
- The README embeds every SVG and lists, per mockup: the state, the
  scenarios, the React Aria components, and the announcements.

### 2. Format

- Hand-written SVG, readable and diffable. No raster images, no external
  fonts or links, no scripts.
- One SVG unit is one CSS pixel. The phone viewport is 360 × 640 CSS px,
  drawn as a frame at the left; annotations sit in a panel at the right of
  the frame, never on top of the screen. A desktop mockup draws a
  1280 × 800 CSS px window, with its callout markers at its right and its
  annotations in three columns below it; the column width is measured below
  the window, never inside it.
- Wireframe fidelity: neutral greys, real sizes, real text. Use only the
  palette of the README, whose contrast ratios are computed and listed there.
- Text in English (source locale), in the platform's real words. Leave room
  for French, which runs about 30% longer: no label fills its control.
- Numbered callout markers (1, 2, ...) sit outside the screen, one per
  control or element, each joined to its element by a thin leader line: at
  the right of the frame, or above it for header controls. Each annotation
  names the React Aria component (or the HTML element when
  React Aria has none, such as `img` or `video`), the accessible name, and
  anything the screen reader announces.
- The annotation panel ends with the focus order (callout numbers in order)
  and the announcements of the state.

### 3. Content

- One mockup per distinct screen state that a scenario reaches. A scenario
  with outcomes on two devices gets the state of each device that differs.
  Failure, empty and waiting states are states too.
- Every `Then` outcome of a traced scenario is visible on the mockup, or
  announced, or both; nothing contradicts a scenario, the scope or a
  decision.
- Declarative domain words from the glossary (session, participant, link,
  QR handshake, display name), never technical terms (SDP, ICE, peer).
- Nothing outside the scope. A wish for a screen that no scenario reaches is a
  finding against the requirements, not a new mockup.
- Consistent layout across mockups: the same header, the language switch and
  the same actions in the same place on every screen (WCAG 3.2.3). Add a
  help mechanism only when the scope has one (WCAG 3.2.6).

### 4. Accessibility (WCAG 2.2 AA, checked on the mockup)

- **Contrast:** text at least 4.5:1, large text (24 px, or 18.66 px bold) and
  the visible parts of controls and focus indicators at least 3:1 (1.4.3,
  1.4.11). Use palette pairs from the README only.
- **Not by colour alone:** every status (disconnected, left, error) has a word
  or an icon with a text label (1.4.1).
- **Targets:** every pointer target at least 24 × 24 px with spacing (2.5.8,
  AA); project rule, from Fitts's law: primary and frequent controls at least
  48 px high and as wide as the content allows.
- **Names and structure:** every control has a visible label that starts its
  accessible name (2.5.3); one `h1` per screen, headings in order (1.3.1,
  2.4.6); a page title per state (2.4.2).
- **Focus:** the focus order follows the reading order (2.4.3); one mockup of
  the set shows the visible focus indicator, which is never hidden by sticky
  content (2.4.7, 2.4.11). The indicator is drawn with an offset from the
  control, so that its contrast is measured against the page background,
  not against a dark control. When the focus moves on arrival (a new screen),
  say where; announcements never move it.
- **Status messages:** every message that a scenario says a participant is
  told, or that a device shows, explains or announces, is annotated as an
  announcement that does not move the focus (4.1.3, interpretation I-14).
  React Aria has no status component: annotate the HTML element with
  `role="status"` (or a Toast, whose API is still unstable).
- **Reflow and zoom:** the layout is one column that works at 320 CSS px wide
  and at 200% zoom without horizontal scrolling (1.4.10, 1.4.4); nothing is
  locked to one orientation (1.3.4). The README states how the header and
  any row of controls reflow at 320 CSS px and with 200% text.
- **Wide screens:** the README states the wide screen rule: how the column,
  the header and the primary action lay out when the window is wide (a
  computer, a tablet, a phone in landscape). Texts, element order, focus
  order and announcements never depend on the width, since the width does
  not tell which device is used. One desktop mockup per kind of layout shows
  the rule; the kinds are content screens (forms, messages, codes shown),
  camera views and session screens.
- **Timing:** a time limit is annotated as adjustable or removable (2.2.1).
- **Camera:** a camera view is annotated with its non-visual guidance
  (decision D-13, scenario SC-36): what is announced while aiming and when a
  code is read. The guidance speaks to whoever holds the code or the camera,
  so it holds for a device that cannot be moved; a desktop camera view says
  whether its preview is mirrored.
- **Input:** no dragging needed (2.5.7); no information asked twice (3.3.7);
  no account, so 3.3.8 is n/a.

### 5. Laws of UX (lawsofux.com)

Apply the laws that change a mockup; name them in the annotation when a choice
rests on one.

- **Fitts's Law:** large primary controls; within the thumb's reach, in the
  lower half, when the window is taller than wide; right after the content
  when it is wider than tall.
- **Hick's Law, Choice Overload:** one primary action per screen; secondary
  actions are fewer and visually quieter.
- **Von Restorff Effect:** the primary action is the one control that stands
  out.
- **Jakob's Law, Mental Model:** usual patterns (a header with the title, a
  back or cancel action at the top left, a scanner that looks like a camera
  view).
- **Cognitive Load, Miller's Law, Working Memory, Chunking:** nothing to
  remember or copy between screens; information grouped in short chunks.
- **Law of Proximity, Common Region, Similarity, Uniform Connectedness:**
  related items grouped and bounded; one look for one kind of item.
- **Goal-Gradient Effect, Zeigarnik Effect:** multi-step flows (the QR
  handshake) show where the person is and what is left.
- **Doherty Threshold:** every action shows or announces a response; the
  scanner gives feedback while aiming, not only at the end.
- **Peak-End Rule:** success and the end of a session are clear moments.
- **Postel's Law:** accept what people type liberally (display names),
  show back what the platform understood.
- **Tesler's Law:** the platform absorbs the complexity of links and roles;
  the person sees people and actions.
- **Aesthetic-Usability Effect:** a clean wireframe, but never at the cost of
  contrast or target size.

The other laws of the site (Cognitive Bias, Flow, Occam's Razor, Pareto,
Parkinson, Prägnanz, Paradox of the Active User, Selective Attention, Serial
Position) are considered and applied where a screen calls for them.

### 6. Rendering

Mockups are SVG already: no build step. To look at one, render it to PNG with
a headless browser outside the repository, for example
`chromium --headless --screenshot=/tmp/x.png --window-size=780,720 file://<path>`;
for a desktop mockup, `--window-size=1360,<the SVG's height>`.
Never commit the PNG.

## Reviewer checklist

Render every mockup first and look at each one. Read the step README, every
scenario listed in each mockup's `Traces` comment, the framing scope,
glossary and decisions D-10, D-11 and D-13, and ADR-0012. Answer each item
pass, fail or n/a.

### Blocking

1. B1 Every scenario of the scope is traced by at least one mockup, or the
   README gives the reason it has none (no screen of its own, covered by an
   app's mockups).
2. B2 No mockup contradicts a traced scenario, the scope or a decision; every
   `Then` outcome of a traced scenario is visible or announced.
3. B3 Contrast: every text, control border and focus indicator uses a palette
   pair whose ratio, recomputed by the reviewer from the hex values, meets
   1.4.3 and 1.4.11.
4. B4 Every control has a visible label and an annotated accessible name;
   every status message is annotated as an announcement; no status is shown
   by colour alone.

### Major

5. M1 Targets: none below 24 × 24 px; primary and frequent controls at least
   48 px high.
6. M2 Focus order annotated and logical; headings and page title stated.
7. M3 Every annotated component exists in React Aria Components, or the
   annotation names the HTML element used instead and why.
8. M4 One primary action per screen, in the lower half on a phone, standing out; the
   layout follows the Laws of UX of the producer guide, and a choice that
   breaks one says why.
9. M5 One column that reflows at 320 CSS px; room for 30% longer French text;
   time limits adjustable; camera views carry their non-visual guidance; a
   wide screen rule in the README, shown by desktop mockups that keep the
   phone's element order, focus order and announcements.
10. M6 Glossary terms only, no technical words; the `Traces` comments and the
    README agree.

### Minor

11. m1 The same header and language switch position on every mockup; one
    callout marker per control, outside the screen, with a leader line.
12. m2 Each SVG is well formed, has `<title>`, `<desc>` and its `Traces`
    comment, and uses no raster image, external font or script.
