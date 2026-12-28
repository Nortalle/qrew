# Review: corrections of the mockups review of slice 5, error cases (mockups)

- Date: 2026-12-28
- Reviewer: subagent, skill `mockups`
- Inputs: deliverable: the corrections of
  `docs/reviews/platform-06-mockups-error-cases.md` (findings F1 to F11 and
  F13 applied; F12 left to a separate implementation deliverable), as one
  diff and a frozen copy of the repository with the diff applied:
  `apps/shell/messages/{en,fr}.json`, `docs/platform/03-mockups/README.md`,
  the SVGs `sc-07-linking`, `sc-07-scanning`, `sc-14-handshake-failure`,
  `sc-23-disconnected`, `sc-28-actions-discarded`,
  `apps/shell/src/i18n/localization.test.tsx`,
  `tests/e2e/steps/disconnection.steps.ts`, `CHANGELOG.md`.
  Context: `CLAUDE.md`, the skill `mockups`, the first review, the features
  (SC-24 read again for F4), the glossary ("QR handshake", "Reconnection"),
  `failure-screens.tsx`, `session-screen.tsx`, `status-message.tsx`,
  `screen-layout.tsx`, `screen-heading.tsx` (classes, for the line counts).
- Rendered and looked at (host Chrome, headless, SVG to PNG outside the
  repository): the five changed SVGs.
- Run in docker (devcontainer image, after `npm ci` and
  `npm run i18n -w @qrew/shell`): `prettier --check .`, `npm run typecheck`,
  `npm run lint`, `node scripts/check-traceability.mjs`,
  `node scripts/check-catalogs.mjs`: all exit 0. In the browsers image:
  `vitest run --project adapter apps/shell` (30 files, 312 passed, 12
  skipped, the three engines); `bddgen`, then
  `playwright test --project harness-chromium` filtered to SC-12, SC-13,
  SC-14, SC-16, SC-23, SC-24, SC-25, SC-28: 15 passed. Firefox and WebKit
  end-to-end, the unit and integration tests and the build were not run.
- Checked by script: the XML of the 24 SVGs, their `<title>`, `<desc>` and
  `Traces`, no raster image, font or script; each SVG's `Traces` against the
  inventory row and the coverage table, both ways; the palette of the five
  changed SVGs and its ratios recomputed from the hex values; every cell of
  the two Failure texts tables and of the French strings table against
  `en.json` and `fr.json` (ASCII whitespace folded, U+202F kept); the
  double-quoted strings of the changed README sections against the catalogs;
  the French typography of `fr.json`; a search of `fr.json` for masculine
  generics and agreeing words, then all 161 French strings read; a search of
  the repository for the replaced texts; the line counts of the changed
  strings, measured in Chrome at the screens' sizes (h1 24 px bold on
  328 px, paragraphs 16 px on 328 px, status text 15 px on 274 px) with the
  host's `system-ui` (Noto Sans), and for the failure explanation also with
  Roboto, Arial and Liberation Sans.
- Not checked: no screen reader was run; the line counts are measured on a
  copy of the layout's sizes, not in the running app; F12 is not part of
  this deliverable and stays open.

## Verdict

**Approved with corrections.** No blocking and no major finding. F1 to F11
and F13 are applied as described, and the options taken for the maintainer
(F1, F4, F8, F9, F10, F11) are sound and consistent with the code, the
glossary and the other screens. The catalogs, the README, the SVGs and the
tests agree word for word on every changed text; the gate, the adapter tests
and the fifteen end-to-end scenarios pass. Three minor findings: one "Fits"
value that the longer French explanation of `fullAfterMerge` makes wrong
(C1), the wording of the README's exception for "participants" (C2), and two
quotations left with a straight apostrophe (C3).

Checklist: B1 pass; B2 pass; B3 pass (17.4, 15.55, 8.45, 5.33, 4.76, 9.39;
the five SVGs use the palette only); B4 pass; M1 pass (unchanged); M2 pass;
M3 pass; M4 pass (F10, F11 accepted with their reasons in the README); M5
pass, with C1; M6 pass (`Traces`, inventory and coverage agree; "returner"
and "returning participant" are gone from the README and the SVGs), with C2;
m1 pass; m2 pass.

How each earlier finding stands: F1 resolved (C2 on the rule's wording); F2
resolved (warning icon, no summary, menu without "Read a code"); F3
resolved (SVG and README give the same outcomes); F4 resolved; F5 resolved
(every French cell matches `fr.json` character for character); F6 resolved;
F7 resolved (C3 for two other quotations); F8 resolved by narrowing the
rule; F9 resolved; F10 resolved; F11 accepted, with the reason; F12 open,
by design; F13 resolved (the guillemets hold U+202F on both sides).

## Findings

| ID  | Checklist item                                | Severity | Location                                                                                                                                                             | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Proposed correction                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --- | --------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | M5, README "Fits"                             | minor    | README, Failure texts, `fullAfterMerge` row, "Fits" ("French 2, 3, 3, 2"); `fr.json` `failure_full_after_merge_why`                                                  | The new French explanation is 16 characters longer than the one it replaces and takes four lines at 360 px, not three: measured at 16 px on 328 px, four lines with Noto Sans, Roboto, Arial and Liberation Sans, where the former text took three with each. The "Fits" cell was not changed. The screen still fits 640 px (about 510 px of content with the button), so nothing breaks. The other changed strings keep their stated counts (`sc-13` heading 2, status 3, next action 4; `sc-17` 3 and 2; `sc-10` 4; `sc-23` 4; SC-16 "what to do" 2).           | Write "French 2, 3, 4, 2". Or shorten the sentence to stay on three lines, for example "Votre arrivée était l’une des dernières pendant la coupure du réseau." (three lines with the same fonts), in `fr.json`, the README's French table and the two expected texts of `localization.test.tsx`.                                                                                                                                        |
| C2  | M6, gender-neutral French (README rule), F1   | minor    | README, French strings, "A count noun, "participants" in "8 participants sur 8", agrees in number only and stays"; `fr.json` `session_full_why`, `display_name_help` | The rewrite of F1 is sound: no string of `fr.json` names one person in the masculine any more, and no word agrees with the person addressed. The exception is worded too narrowly and not quite truly: "participant" has a feminine, so it does not agree "in number only"; it is the product's noun for the role. Two strings use it outside a count: "Les participants injoignables gardent leur place, pour pouvoir revenir." (people, not a count) and the default name « Participant 2 » (one person). As written, the rule neither covers nor exempts them. | Say what the choice is: "participant" is the glossary's noun for the role and stays, in counts, in the Participants heading and in the default display name; every other word for a person is epicene. If the maintainer wants the two strings epicene too: "Les places des personnes injoignables sont gardées, pour qu’elles puissent revenir." (the default name has no epicene form short of another word). The maintainer chooses. |
| C3  | "Catalogs match the README word for word", F7 | minor    | README, `sc-13-versions-participant` list (line 299); `sc-13-versions-participant.svg`, callout (line 62)                                                            | Outside the diff, seen by the script: both quote the status and the next action with "the newcomer's device" and a straight apostrophe; the catalog, the SVG's own screen text and the README's French strings table have "newcomer’s". F7 fixed the one string it named.                                                                                                                                                                                                                                                                                         | Use "newcomer’s" in the two quotations.                                                                                                                                                                                                                                                                                                                                                                                                 |

## Notes

- The choices, one by one. F1: "la personne invitée" matches the action
  that brings the person in ("Inviter quelqu’un") and `offer_intro`'s
  "la personne qui rejoint"; "par un autre appareil de la session" matches
  the heading it follows ("Personne ne peut rejoindre par cet appareil").
  F4: the code and the tests already trace `otherSession` to SC-24
  (`localization.test.tsx`, `tests/integration/disconnection.test.ts`,
  `traceability.md`), so the coverage table now says what they say; the
  SVG's `Traces`, its `<desc>`, the inventory row and the rows SC-24 and
  SC-28 agree. F8: the narrowed rule is true of the catalog; the two strings
  it does not quote ("En pause jusqu’au retour de la connexion", "un
  problème de connexion") follow the same word for the device's own state.
  F9: "disconnected participant" is the glossary's phrase ("QR handshake",
  "Reconnection"); the code's comments keep "returner", which is not a
  screen text. F10: "Session" and "Inviter quelqu’un" are the catalog's own
  labels of the menu and its item; the SVG's two lines hold in the column.
  F11: `sc-12-refused-newcomer`, which also ends on "Back to the home
  screen", has the same "Cancel", so the reason given holds.
- `sc-14-handshake-failure.svg` keeps "Cancel ends the QR handshake" in
  callout 1 and "A QR handshake failure" in its title, while
  `fullAfterMerge` shows with no handshake under way; the README's row says
  where Cancel leads then, which is enough for a layout drawn once.
- A test title in `packages/core/src/session/session-logic.test.ts` (line 312) still reads "Dan joined the session", the wording that F6 removed
  from the README; it is a title, not a screen text, and belongs to an
  implementation commit.
- The adapter run prints React's "not wrapped in act(...)" warning for the
  SC-28 tests of `localization.test.tsx`; the tests pass, and the diff does
  not touch that code.

## Producer's corrections

| ID  | Done                                                                                                                                                                                                                                                 |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | The text kept; the `fullAfterMerge` row's French fit now says "2, 3, 4, 2" (the screen still fits 640 px).                                                                                                                                           |
| C2  | Under the maintainer's standing instruction, the recommended option: the README says that "participant" is the glossary's noun for the role and stays (a count, a default name, a group); `session_full_why` unchanged. To report to the maintainer. |
| C3  | The typographic apostrophe in the README's `sc-13-versions-participant` list and in the callout of `sc-13-versions-participant.svg`.                                                                                                                 |
