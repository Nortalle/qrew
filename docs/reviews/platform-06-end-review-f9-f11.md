# Review: slice 5, the corrections of the end-of-slice findings F9, F10 and F11 (implementation)

- Date: 2026-12-28
- Reviewer: subagent, skill `implementation` (reviewer checklist)
- Inputs: the change against `HEAD` (`change.diff`): `.gitignore`,
  `CHANGELOG.md`, `apps/test-app/src/view.tsx`,
  `docs/platform/05-testing/slices.md` (slice 5 Status line),
  `packages/ui-kit/src/disclosure.tsx`, `packages/ui-kit/src/status-message.tsx`,
  `scripts/check-dependency-rules.mjs`; the author's statement that F9 needs
  no change; read against
  `docs/reviews/platform-06-implementation-error-cases.md` (F9, F10, F11),
  `docs/platform/04-design/diagrams/class-design-session.puml` and
  `class-design-protocol.puml`, `packages/core/src/session/` (the runners and
  their parts), the UI kit's sources, `package.json`, the `tsconfig.json`
  files and `.dependency-cruiser.cjs`. Every run was made in the frozen copy,
  in the devcontainer images; the repository was not touched, and every probe
  and trial change was removed from the copy
- Verdict: approved with corrections. No blocking and no major finding. R1 to
  R5 are minor

F10 is closed for the three places changed: the built CSS holds the logical
properties and no physical one in their place, and in a right-to-left page
the Dismiss button sits at the left end, clear of the icon and the text, in
the three engines; with the former `right: 0` it covered the icon. F9's claim
holds: every difference that the finding named is gone from the diagram or
from the code, and the diagram's SVG is up to date. F11's change does what
its changelog entry says: two runs of the script no longer collide.

Two things are left. The failure that F11 reported ("File ... not found" at
lint) was not one script run removing another's sample: it is the type-aware
`oxlint` of a parallel `npm run lint`, it still happens (4 of 40 runs), and
the new header names `depcruise` only (R1). And one component of the same
class as F10 was missed: the `Switch` thumb, moved with a physical
`translate-x`, leaves its track in a right-to-left page (R2).

## Findings

| ID  | Checklist item              | Severity | Location                                                                                                                                                         | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Proposed correction                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --- | --------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | B1; M8 (the header's claim) | minor    | `scripts/check-dependency-rules.mjs:4-8` (header); `packages/core/tsconfig.json`, `packages/sdk/tsconfig.json` (`"include": ["src"]`); `.dependency-cruiser.cjs` | The failure that F11 reported still happens, and the header does not name it. With the script looping in the same tree, `oxlint --type-aware` failed 4 times of 40 with `typescript(tsconfig-error): Invalid tsconfig ... File '/w/packages/core/src/__dependency-sample-47f1f487__.ts' not found`: the words of F11. The sample is in `.gitignore`, so oxlint does not lint it (250 files with or without it), but the type-aware pass lists the files of the workspace's `tsconfig.json` (`include: ["src"]`) and the sample is gone when it reads it. Plain `oxlint` (20 runs), `tsc`, Prettier and the unit tests did not fail. The header says that "a tree-wide `depcruise`" may fail; that is true (6 of 6 runs: rule violations or `ENOENT`), but it is the second tool of `npm run lint` to collide, not the only one. What the change does fix is two runs of the script itself (0 failing of 16; 1 of 20 with one fixed name). | Either complete the note: any tree-wide check that lists the files of `packages/core/src` or `packages/sdk/src` (the type-aware `oxlint`, `depcruise`, so `npm run lint` as a whole) may fail meanwhile. Or remove the collision, tried in the copy: `"exclude": ["src/**/__dependency-sample-*__.ts"]` in the two `tsconfig.json` files (oxlint: 0 failures of 60 under the same loop; type check and the script still pass), and `'__dependency-sample-'` in the `exclude.path` of `.dependency-cruiser.cjs` with the script passing its own `--exclude` on the command line, which replaces the configuration's (the three rules still caught; tree-wide `depcruise`: 0 failures of 12 under the loop). Then the header's caveat goes. |
| R2  | M3 (F10's class of defect)  | minor    | `packages/ui-kit/src/switch.tsx:24` (`group-selected:translate-x-5.5`)                                                                                           | One place of the same class was missed. The thumb of the `Switch` is moved by a physical translation. In a right-to-left page the track's flex start is its right end, and the selected thumb is pushed 22 px further right: thumb 142 to 164 px, track 94 to 146 px, so it leaves the track by 18 px, in Chromium, Firefox and WebKit. Unselected it is inside (120 to 142). This is a visible defect of the same weight as F10's (a control drawn wrong), with the same condition: no right-to-left locale exists today. The built CSS has no other physical property than this one and `camera-view.tsx`'s `left: 50%` with `-translate-1/2`, which centres and is symmetric: leaving it is right.                                                                                                                                                                                                                                     | `group-selected:translate-x-5.5 rtl:group-selected:-translate-x-5.5`, and name the switch in the changelog entry. If it is left for the day a right-to-left locale comes, say so in the entry, which now reads as if the UI were ready. Also seen, cosmetic only: the disclosure's chevron (`M5 3l6 5-6 5z`) points right when folded in both directions; in a right-to-left page it sits at the right end and points away from its title (`rtl:-scale-x-100` on the folded state would mirror it).                                                                                                                                                                                                                                       |
| R3  | B1                          | minor    | `scripts/check-dependency-rules.mjs:53-63` (`finally { rmSync(...) }`); `.gitignore`                                                                             | A run that is killed (`SIGTERM`, a closed terminal, a timeout) leaves its sample: `finally` does not run. Probe: killed after 0.6 s, `packages/core/src/__dependency-sample-59a3b8ba__.ts` stays, and `depcruise packages apps tests` then exits 3 on it. Before the change the next run of the script wrote the same name and removed it; with a name per run nothing ever removes it, and `git status` does not show it (ignored). `npm run lint` then fails at `depcruise`, before the script, until the file is removed by hand.                                                                                                                                                                                                                                                                                                                                                                                                      | The `exclude` of R1 in `.dependency-cruiser.cjs` makes a stale sample harmless for the tree-wide run. Otherwise remove the samples on `SIGINT` and `SIGTERM` as well, or say in the header that a killed run leaves a file to remove (`git clean -Xn` shows it).                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| R4  | M1                          | minor    | `docs/platform/04-design/diagrams/class-design-session.puml:759` (`Link.lastArrival`), `:1175` (`StatusMessage.nextAction`)                                      | Outside what F9 named, and not caused by this change: a mechanical comparison of the diagram's classes with the code found two attributes that the code does not have. `Link` in `mesh-runner.ts:73` has `link`, `peer`, `quiet`, `timer`, `leftOut` and no `lastArrival` (the note at line 691 also speaks of it); `StatusMessage` in `view-state.ts:61` has `id`, `code`, `values`, `dismissible` and no `nextAction`. Everything F9 named is settled (see Evidence), so the author's "no change" stands for F9 itself.                                                                                                                                                                                                                                                                                                                                                                                                                 | Put these two to the maintainer as a correction of the diagram through `class-diagrams` (or as attributes that the design still means to have), apart from this deliverable.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| R5  | M8 (docs in step)           | minor    | `docs/platform/05-testing/slices.md:1327`; `CHANGELOG.md`; `docs/reviews/platform-06-implementation-error-cases.md`                                              | Nothing in the change records how F9 ended. The Status line says "implementation F9 to F11 in progress", the changelog names F10 and F11 only, and the end-of-slice report has no "Producer's corrections" table. A reader of the report finds F9 open with the correction "correct the diagram", and no trace that the later refactoring steps (to-be design, `class-design-leadership`) already did it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Record F9 as closed with no change and why (the diagram was redrawn by the refactoring steps; checked on 2026-12-28 by this review), where the other end-of-slice findings are recorded: a "Producer's corrections" table in the end-of-slice report, or a sentence in slice 5's section of `slices.md`; and turn the Status line to done once R1 to R3 are settled.                                                                                                                                                                                                                                                                                                                                                                      |

## Evidence

### Checks (frozen copy, devcontainer image, after `npm ci --offline`)

| Check                                                      | Result                                                                                             |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `npx prettier --check .`                                   | pass                                                                                               |
| `npm run typecheck`                                        | pass                                                                                               |
| `npm run lint` (oxlint, depcruise, dependency rules)       | pass: 0 warnings and 0 errors on 250 files; no dependency violation; the three samples caught      |
| `node scripts/check-traceability.mjs`                      | pass (exit 0)                                                                                      |
| `npm run docs:diagrams:check`                              | pass: 32 diagrams compile, SVGs up to date                                                         |
| `npx vitest run --project unit`                            | 43 files, 960 tests pass                                                                           |
| `npx vitest run --project adapter` (image `:browsers`)     | 60 files, 387 tests pass, 12 skipped, in Chromium, Firefox and WebKit                              |
| `npm run build`                                            | pass: catalogs, React Aria locales (34 checked, en-US and fr-FR kept), 10 files precached          |
| `node scripts/check-dependency-rules.mjs` twice at once    | 5 rounds in one container, 3 rounds in two containers: every run exit 0, three "caught" lines each |
| Samples left in the tree after all the runs above (`find`) | none                                                                                               |

### F10: the built CSS and a right-to-left page

`apps/shell/dist/assets/index-*.css` after the build:

| Searched                                                                                                               | Found                                                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `.end-0`                                                                                                               | `.end-0{inset-inline-end:calc(var(--spacing) * 0)}`                                                                                     |
| `.text-start`                                                                                                          | `.text-start{text-align:start}`                                                                                                         |
| `.ps-6`                                                                                                                | `.ps-6{padding-inline-start:calc(var(--spacing) * 6)}`                                                                                  |
| `.right-0`, `.pl-6`, `.text-left`, `right:0`, `padding-left`, `text-align:left`                                        | none                                                                                                                                    |
| any `margin`, `padding` or `border` with `-left` or `-right`, `left:`, `right:`, `text-align:left` or `right`, `float` | `left:50%` only (`camera-view.tsx`, the centring)                                                                                       |
| `--tw-translate-x`                                                                                                     | `0` (initial), `-50%` (the centring), `calc(var(--spacing) * 5.5)` under `.group[data-selected] .group-selected\:translate-x-5\.5` (R2) |

Search of the UI sources (`packages/ui-kit/src`, `packages/sdk/src`,
`apps/*/src`, tests and generated catalogs left out) for the class names
`left-`, `right-`, `pl-`, `pr-`, `ml-`, `mr-`, `text-left`, `text-right`,
`rounded-l/r`, `border-l/r`, `float-`, `inset-x`, `space-x`, `divide-x`,
`translate-x`: two hits, `camera-view.tsx:53` (`left-1/2`) and
`switch.tsx:24` (`translate-x-5.5`). Logical classes in use: `ps-3`, `pe-3`,
`pe-12`, `end-0` (status message), `me-1`, `text-start` (disclosure),
`ms-auto` (screen layout), `ps-6` (test app). No file sets `dir`; `index.html`
has `lang="en"`.

Probe, a Vitest adapter test in the three engines (removed afterwards). The
adapter tests load no stylesheet, so the probe imported the built CSS. Each
component in a 320 px box, `dir` set on the root element; left and right edges
in px, the same in Chromium, Firefox and WebKit:

| Case                                                     | Boxes                                                                 | Reading                                                          |
| -------------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Status message, `ltr`                                    | `p` 0 to 320, icon 13 to 33, text 41 to 271, button 276 to 320        | button at the right end, clear of the text                       |
| Status message, `rtl`                                    | `p` 94 to 414, icon 381 to 401, text 143 to 373, button 94 to 138     | button at the left end (the inline end), clear of icon and text  |
| Status message, `rtl`, `.end-0` overridden to `right: 0` | icon 381 to 401, text 143 to 373, button 370 to 414                   | the former class: the button covers the icon and the text's edge |
| Disclosure, `ltr` and `rtl`                              | `text-align: start`; `rtl`: chevron 384 to 400, title 294 to 376      | label at the start in both; chevron not mirrored (R2, cosmetic)  |
| Switch, `ltr`                                            | track 268 to 320; thumb 294 to 316 selected, 272 to 294 unselected    | inside the track                                                 |
| Switch, `rtl`                                            | track 94 to 146; thumb **142 to 164** selected, 120 to 142 unselected | the selected thumb leaves the track by 18 px (R2)                |

No existing test would fail without the F10 change (the adapter tests assert
structure, without CSS); the finding asked for none, and no matrix row covers
a right-to-left layout.

### F11: what collides with what

Each line: the script looping in the background in the same tree and
container, the other command run N times.

| Other command                                                     | Failures | How                                                                                                               |
| ----------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------- |
| the script itself, twice at once (the change)                     | 0 of 16  |                                                                                                                   |
| the script with one fixed name, twice at once (before the change) | 1 of 20  | `SyntaxError: Unexpected end of JSON input`: the sample was gone when `depcruise` read it                         |
| `npx oxlint --type-aware`                                         | 4 of 40  | `typescript(tsconfig-error): Invalid tsconfig`, `File '/w/packages/.../__dependency-sample-<tag>__.ts' not found` |
| `npx oxlint`                                                      | 0 of 20  |                                                                                                                   |
| `npx depcruise packages apps tests`                               | 6 of 6   | the samples' violations listed (exit 1 or 3), or `ENOENT ... open '.../__dependency-sample-<tag>__.ts'`           |
| `npm run typecheck`                                               | 0 of 3   |                                                                                                                   |
| `npx prettier --check .`                                          | 0 of 3   | the samples are ignored through `.gitignore`                                                                      |
| `npx vitest run --project unit`                                   | 0 of 3   |                                                                                                                   |

With three samples left in place on purpose: Prettier and oxlint pass and do
not list them (250 files), the type check and the unit tests pass,
`depcruise packages apps tests` exits 5 on five violations. With the former
`.gitignore` pattern and a sample under the new name, oxlint lints it (251
files, 1 error) and Prettier warns: the `.gitignore` change is needed and
right.

Trials for R1, each restored afterwards. `"exclude":
["src/**/__dependency-sample-*__.ts"]` in `packages/core/tsconfig.json` and
`packages/sdk/tsconfig.json`: the script still catches its three rules, the
type check passes, `oxlint --type-aware` fails 0 times of 60 under the loop.
`'__dependency-sample-'` added to `exclude.path` of `.dependency-cruiser.cjs`:
the script alone then misses its three samples (exit 1), and catches them
again once it passes `--exclude '/dist/|/src/paraglide/'` on its own command
line; tree-wide `depcruise` then fails 0 times of 12 under the loop.

For R3: the script killed 0.6 s after its start leaves
`packages/core/src/__dependency-sample-59a3b8ba__.ts`;
`depcruise packages apps tests` then exits 3.

### F9: the diagram against the code

| What the finding named                                                    | Diagram now (`class-design-session.puml`)                                           | Code now                                                                                                                              | Same |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| `HandshakeRunner.summaryReceived()` in the class and two notes            | no `summaryReceived` anywhere in the file                                           | none in `packages/`, `apps/` (only `CHANGELOG.md` and two review reports hold the word)                                               | yes  |
| `LeadershipRunner.groupSummary(body)`                                     | `+ groupSummary(sender : ParticipantId, summary : GroupSummary) : void` (line 790)  | `groupSummary(sender: ParticipantId, summary: GroupSummary): void` (`leadership-runner.ts:254`)                                       | yes  |
| `resyncRequest(sender)`                                                   | `+ resyncRequest(sender : ParticipantId, e : Epoch) : boolean` (802)                | `resyncRequest(sender: ParticipantId, e: Epoch): boolean` (317)                                                                       | yes  |
| the public `partnerShown()` missing                                       | `+ partnerShown() : ParticipantId [0..1]` (803), with its note (844)                | `partnerShown(): ParticipantId \| undefined` (264)                                                                                    | yes  |
| the attributes `beats`, `heldTimer`, `outsiders`, `mergeStarted`, `merge` | the facade lists its five parts: `election`, `catchUp`, `meeting`, `merges`, `kept` | the same five private fields; none of the five old attributes is in `leadership-runner.ts` (they are in the parts, `leadership/*.ts`) | yes  |

A script compared every class of the diagram with the class or interface of
the same name under `packages/core/src/session/` (operation names, number and
names of parameters, visibility, attributes):

- `LeadershipRunner`: 30 public operations in the diagram, the same 30 in the
  code, same parameter counts and names, except that a message's body is
  typed `MessageBody` in the diagram where the code has the concrete type
  (`HeartbeatBody`, `EpochStartedBody`, `LastEntryBody`, `EntriesBody`,
  `Snapshot`, `GroupSeenBody`, `JoinRequestBody`), and `newerEntry(sender,
body : MessageBody, e)` is `newerEntry(sender, entry: Entry, e)`.
  `MessageBody` is the abstract class of `class-design-protocol.puml` (line 192) with its subclasses, and `ActionPipeline` is drawn the same way, so
  this is the diagram's level of detail, as the author says. The private
  `host` is not listed, as for the other runners.
- `HandshakeRunner`: the diagram's operations are all in the code;
  `forgetUnlinked(among : ParticipantFilter)` is
  `forgetUnlinked(among?: (peer: ParticipantId) => boolean)`.
- The two differences of R4 (`Link.lastArrival`, `StatusMessage.nextAction`).
  The other lines of the script's output are private operations and
  attributes that the diagram does not draw, and array or record notations.

### Checklist items

| Item | Answer | Note                                                                                                                                                  |
| ---- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1   | pass   | every check above passes; no workflow changed. R1 and R3 are about runs in parallel or killed, not the gate run alone                                 |
| B2   | n/a    | no matrix row in this change                                                                                                                          |
| B3   | pass   | no dependency violation; the three rules still catch their samples                                                                                    |
| B4   | pass   | no string added                                                                                                                                       |
| B5   | pass   | no dependency added (`node:crypto` is Node's own)                                                                                                     |
| B6   | pass   | nothing secret or personal in the diff                                                                                                                |
| M1   | pass   | F9's differences are gone; R4 notes two others, outside the finding and the change                                                                    |
| M2   | pass   | no element, order or text changed; in a left-to-right page the boxes are those of before (`end-0` computes to `right: 0`)                             |
| M3   | pass   | the three places changed are right in both directions; R2: the `Switch` is of the same class and was not changed. No runtime styling                  |
| M4   | n/a    | no ADR item given to this change                                                                                                                      |
| M5   | n/a    | no test added and none asked; the probe shows the change's effect (the button over the icon with `right: 0`, clear with `end-0`)                      |
| M6   | pass   | no test changed. The random tag is in a tooling script, not in the domain or a test                                                                   |
| M7   | n/a    | the copy has no history                                                                                                                               |
| M8   | fail   | R1 (the header names one of the two tools that collide), R5 (F9's outcome is recorded nowhere); `CHANGELOG.md` and the Status line are otherwise true |
| M9   | pass   | `text-start` and `ps-6` go beyond F10's one line but are its class of defect; no feature file changed                                                 |
| M10  | n/a    |                                                                                                                                                       |
| m1   | pass   | the script and the class names follow the rules; comments say why                                                                                     |
| m2   | pass   |                                                                                                                                                       |
| m3   | pass   | the script's time is unchanged (three `depcruise` runs of one file)                                                                                   |

## Producer's corrections

| ID  | Done                                                                                                                                                                                                                                                                                                                                                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Taken as proposed: the packages' `tsconfig.json` exclude `src/**/__dependency-sample-*__.ts`, `.dependency-cruiser.cjs` excludes `__dependency-sample-`, and the script passes the configuration's other excludes with `--exclude`. Checked: six rounds of the script beside `oxlint --type-aware` and a tree-wide `depcruise`, no failure; the header says what holds. |
| R2  | `rtl:group-selected:-translate-x-5.5` added to the switch's thumb. The chevron of the disclosure is left as it is (cosmetic).                                                                                                                                                                                                                                           |
| R3  | Covered by R1: with a sample left in `packages/core/src`, tree-wide `depcruise`, `oxlint --type-aware` and the type check pass. The header says so.                                                                                                                                                                                                                     |
| R4  | Not in this change: `Link.lastArrival` and `StatusMessage.nextAction` go to the class diagram's next correction through `class-diagrams`, with the end-of-slice docs.                                                                                                                                                                                                   |
| R5  | The end-of-slice report has a "Producer's corrections" section that records F9 as closed with no change (checked 2026-12-28), F10 and F11 fixed here, F1 to F8 in step 5g.                                                                                                                                                                                              |
