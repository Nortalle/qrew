# Review: UI ADRs 0011 to 0013 and the ADR index, second review (architecture-and-adr)

- Date: 2026-12-20
- Reviewer: subagent, skill `architecture-and-adr`
- Inputs: `docs/decisions/0011-use-react-for-the-user-interface.md`,
  `docs/decisions/0012-use-react-aria-components-for-ui-components.md`,
  `docs/decisions/0013-use-tailwind-css-for-styling.md`,
  `docs/decisions/README.md`; first report
  `docs/reviews/platform-00-architecture-and-adr-ui.md`; context: `CLAUDE.md`,
  `docs/platform/00-framing/README.md`, `docs/platform/00-framing/scope.md`
  (D-11, D-12), ADRs 0001 to 0010 for style.
- Verdict: approved with corrections

## Findings

| ID  | Checklist item | Severity | Location                                                        | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                       | Proposed correction                                                                                                                                                                                        |
| --- | -------------- | -------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | B4             | major    | `0013-use-tailwind-css-for-styling.md:34-36, 79-80`             | The outcome depends on Tailwind CSS producing static CSS at build time "through `@tailwindcss/vite`", but the only source for that is marked "not checked on 2026-12-20". Lowered from blocking because the ADR states the gap openly. The reviewer checked the page: it documents Tailwind CSS v4.3 and the `@tailwindcss/vite` plugin, so the claim holds.                                                                                  | Check the page and replace "not checked" with "(v4.3, checked 2026-12-20)".                                                                                                                                |
| F2  | B1             | minor    | `0012-use-react-aria-components-for-ui-components.md:33-34, 44` | The chosen option and outcome of ADR-0012 are "React Aria Components, with its Tailwind CSS examples", which pre-decides the styling choice that ADR-0013 records on its own (Tailwind CSS versus React Aria's plain CSS examples). The two ADRs agree, so no decision is at risk, but the "Use X, with Y" pattern is what the skill flags as two decisions in one.                                                                           | In ADR-0012, name the option "React Aria Components, with its styled examples copied into the repository" and add "the styling of the examples is decided in ADR-0013".                                    |
| F3  | B2             | minor    | `0013-use-tailwind-css-for-styling.md:27-30, 70-73`             | Zero-runtime CSS-in-JS (for example vanilla-extract or Panda CSS) is a well-known current option that produces static CSS; only runtime CSS-in-JS is listed, whose "runtime work" con does not apply to it. The outcome is not at risk: those tools also lack React Aria's ready-made examples and plugin.                                                                                                                                    | Add one line, either as an option or in the CSS-in-JS option: "zero-runtime CSS-in-JS (vanilla-extract, Panda CSS): static CSS, but React Aria's examples would have to be converted".                     |
| F4  | m3             | minor    | `0012-use-react-aria-components-for-ui-components.md:104-115`   | Two **unconfirmed** marks can be settled, and the Untitled UI and Intent UI options cite no source. Headless UI v2.1 lists 16 React components on <https://headlessui.com> (checked 2026-12-20), far fewer than React Aria Components. Untitled UI React is MIT for its open-source components but has a commercially licensed PRO tier (<https://www.untitledui.com/react/docs/introduction>), a more concrete con than "smaller community". | Replace the Headless UI mark with the count and source; add sources for Untitled UI React and Intent UI, mention the PRO license, and keep "unconfirmed" only for the community size if it is not checked. |
| F5  | m3             | minor    | `0011-use-react-for-the-user-interface.md:61-62, 66-67, 89-91`  | Remaining unsourced claims the outcome does not depend on: React's download size "compared with Svelte, Solid or plain DOM code", and the community ports listed as "not checked". Carried over in part from first-review F8.                                                                                                                                                                                                                 | Either cite a size source (package pages or bundle analysis) or say "not measured"; check the four port home pages once and date them.                                                                     |
| F6  | M5             | minor    | `0013-use-tailwind-css-for-styling.md:10-14`                    | The context cites G9, D-11 and IN-14 by ID only, without links to the framing, while ADR-0011 and ADR-0012 link them. Lowered from major because the IDs are present and resolvable through the linked sibling ADRs.                                                                                                                                                                                                                          | Link G9 and G6 to `../platform/00-framing/README.md#goals`, and D-11 and IN-14 to `../platform/00-framing/scope.md`, as in ADR-0012.                                                                       |

## Status of the first review's findings

| First-review ID | Status            | Note                                                                                                                                                                               |
| --------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1              | fixed             | ADR-0012 now states that React Aria offers the shadcn CLI install and the official `@react-aria/mcp` server; the remaining difference ("fewer ready-made compositions") is honest. |
| F2              | fixed             | HeroUI v3, Untitled UI React and Intent UI are listed as options with pros and cons. Sources for the last two are still missing (new F4).                                          |
| F3              | no longer applies | The comparative "strongest reputation of the three bases" claim is gone; ADR-0012 now states only React Aria's own documented claims, which the reviewer verified.                 |
| F4              | no longer applies | The shadcn/ui base ADR and its maintenance driver were removed; the Radix wording no longer appears.                                                                               |
| F5              | no longer applies | The third-party audit is no longer cited.                                                                                                                                          |
| F6              | no longer applies | Reduced motion is no longer mentioned; the AA checks listed (contrast, focus visible, target size, labels) are AA criteria.                                                        |
| F7              | fixed             | ADR-0011 now lists Angular and Solid with spartan/ui and solid-ui.                                                                                                                 |
| F8              | partly remains    | Most listed claims are gone; the React size comparison and the unchecked port links remain (new F5), and the Tailwind Vite source is unchecked (new F1).                           |
| F9              | no longer applies | ADR-0011 no longer depends on the ports' primitives: it says React Aria Components is not available for those frameworks, which is true (React Aria is a React library).           |
| F10             | fixed             | ADR-0012 consequences add `I18nProvider`, keeping the locale in step with the message catalogs, and the Vite locale plugin.                                                        |
| F11             | fixed             | Tailwind CSS has its own ADR-0013, listed in the index.                                                                                                                            |

## Checklist results

| Item | Result (pass, fail, n/a) | Note                                                                                                                                                                                                                                                                     |
| ---- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| B1   | pass                     | One decision per ADR, titles state them. Small overlap between 0012's option name and 0013 (F2, minor).                                                                                                                                                                  |
| B2   | pass                     | 0011: React, other frameworks, Preact, no framework. 0012: six real options including shadcn/ui, HeroUI v3, React Aria collections, Headless UI, packaged libraries. 0013: four options; zero-runtime CSS-in-JS missing (F3, minor, outcome not at risk).                |
| B3   | pass                     | 0011 ties to D-12 and Vite/TypeScript; the size gap is a consequence. 0012 ties to one-team primitives and styles, repository code, i18n and MCP tooling; gaps (compositions, styling audits) are consequences. 0013 ties to React Aria examples, plugin and static CSS. |
| B4   | fail (major)             | Every outcome claim about React Aria, shadcn/ui and HeroUI is sourced and verified; the Tailwind Vite source is marked unchecked (F1, lowered to major as stated openly; the claim itself holds).                                                                        |
| B5   | pass                     | Consistent with D-11, D-12 (which names exactly these three ADRs), IN-14, the one-way dependency rule (React in the UI layer only) and ADRs 0001 to 0010. Licenses (React MIT, React Aria Apache-2.0, Tailwind CSS MIT) fit the project.                                 |
| M1   | pass                     | Each ADR lists real costs: React download size and lock-in for app UIs; locale wiring, fewer compositions and styling checks; build dependency, verbose markup and forced colors checks.                                                                                 |
| M2   | pass                     | Confirmations are future checks tied to a step: lint rule at Step 6 (0011), Step 3 mockups review, Step 6 UI review and axe-core per K10 (0012), Step 6 skeleton review (0013).                                                                                          |
| M3   | pass                     | `status: proposed`, `date: 2026-12-20` on all three.                                                                                                                                                                                                                     |
| M4   | pass                     | Index lists 0001 to 0013 with matching titles and statuses; provisional list is empty.                                                                                                                                                                                   |
| M5   | pass                     | 0011 and 0012 link the framing goals, D-11, D-12 and project-conventions. 0013 cites IDs without links (F6, lowered to minor).                                                                                                                                           |
| m1   | pass                     | 92, 139 and 81 lines, in line with ADRs 0007 to 0010.                                                                                                                                                                                                                    |
| m2   | pass                     | Numbers 0011 to 0013 follow 0010; kebab-case names; titles state decisions.                                                                                                                                                                                              |
| m3   | fail                     | F4, F5. Links used are canonical and dated except those marked "not checked".                                                                                                                                                                                            |

## Notes outside the checklist

Sources checked on 2026-12-20:

- <https://react-aria.adobe.com>: confirms "extensively tested using many
  popular screen readers and devices", behaviors that work without a keyboard
  for touch screen reader users, translations in over 30 languages and
  right-to-left layout (0012 outcome).
- <https://react-aria.adobe.com/getting-started>: confirms CSS and Tailwind
  examples installed by copy and paste, ZIP download or the shadcn CLI (0012,
  0013 context). No mention of Preact (consistent with 0011).
- <https://react-aria.adobe.com/styling>: confirms Tailwind CSS v4 setup and
  the `tailwindcss-react-aria-components` plugin (0013).
- <https://react-aria.adobe.com/ai>: confirms `@react-aria/mcp` and
  `claude mcp add react-aria npx @react-aria/mcp@latest` (0012).
- <https://react-aria.adobe.com/frameworks>: confirms the client-only Vite SPA
  setup, `I18nProvider` and `@react-aria/optimize-locales-plugin` (0011,
  0012). The plugin is an optimization; "Vite needs" in 0012 line 63 could read
  "Vite uses", not raised as a finding.
- <https://ui.shadcn.com/docs/changelog/2026-07-react-aria>: confirms the React
  Aria base since July 2026, `init --base aria`, Base UI as default (0012).
- <https://heroui.com/docs/react/releases>: confirms v3.0.0 in March 2026,
  "75+ web components", Tailwind CSS v4 and React Aria (0012).
- <https://tailwindcss.com/docs/installation/using-vite>: Tailwind CSS v4.3
  and `@tailwindcss/vite` (F1).
- <https://headlessui.com>: v2.1, 16 React components (F4).
- Untitled UI React (MIT open-source components, PRO tier under a separate
  license) and Intent UI (React Aria Components plus Tailwind CSS, copy and
  paste): checked through web search results only; Intent UI's license was not
  confirmed.

Not checked: the community port home pages (shadcn-vue, shadcn-svelte,
spartan/ui, solid-ui), bundle sizes of React versus Svelte, Solid or Preact,
and Preact compatibility of React Aria.
