# Review: platform Step 6, slice 5 (error cases), the choices settled before its code, third review

## What was reviewed

The uncommitted design change on branch `slice/platform-error-cases`, on top
of commit `8d84124`, after the corrections asked by the second review
(`platform-06-architecture-and-adr-error-cases-choices-r2.md`, findings G1 to
G8). Reviewed with the reviewer checklists of `architecture-and-adr`,
`class-diagrams`, `sequence-diagrams`, `test-strategy` and `framing`:

- `docs/platform/04-design/message-protocol.md`: Constants, the
  `ProposeAction`, `ActionRefused` and `Snapshot` rows, Catching up, Linking
  groups again, Choices and the options not taken, Versioning;
- `docs/platform/04-design/README.md`: DR-03, DR-10, DR-17;
- `docs/platform/04-design/diagrams/`: `class-design-domain-values`,
  `class-design-domain`, `class-design-session`, `sequence-reconnection`
  (`.puml` and `.svg`);
- `docs/platform/00-framing/glossary.md` (Failover, Entry epoch);
- `docs/platform/05-testing/slices.md`, section 5; `CHANGELOG.md`.

Checks run in the devcontainer image:

| Check                                   | Result                                                                    |
| --------------------------------------- | ------------------------------------------------------------------------- |
| `npm run format:check`                  | pass                                                                      |
| `npm run docs:diagrams:check`           | pass: 28 diagrams compile, SVGs up to date                                |
| `node scripts/check-traceability.mjs`   | pass: 107 rows, 62 written, 51 IDs cited                                  |
| `npm run typecheck`, `npm run lint`     | pass                                                                      |
| `vitest`, unit and integration projects | pass: 36 files, 493 tests                                                 |
| `vitest`, adapter project; end-to-end   | not run: the change touches no code, and the `local` image has no browser |

`sequence-reconnection`, `class-design-domain-values` and
`class-design-domain` were rendered to PNG and looked at in full;
`class-design-session` was rendered and checked from its source.

## Verdict

**Approved with corrections.** The eight findings of the second review are
resolved, and the fixes are sound. Three minor points remain, all of wording
or of one document left behind another; none changes a rule.

## Findings

| ID  | Checklist item          | Severity | Location                                                            | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Proposed correction                                                                                                                                                                                                                                                                                         |
| --- | ----------------------- | -------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| H1  | A6                      | minor    | Protocol, Catching up, the paragraph "Until it has caught up"       | The sentence was extended in its middle and no longer reads. "Then handles them in that order" has lost what "them" names (the messages kept aside), now two clauses back. The clause after the colon, "an action that the old leader numbered … is not numbered twice", explains "the repeat check first", but now follows "keeps them pending (`ProposeAction`)", which it does not explain.                                                                                                                                               | Split in three sentences: what is kept aside and the `GroupSummary` exception; once caught up, `participant-left`, then `participant-disconnected` for the members already silent, then the messages kept aside, own proposals first, with the reason for the pause; then the repeat check with its reason. |
| H2  | test-strategy m4        | minor    | `slices.md`, section 5, "Choices settled" (fifth and sixth bullets) | Two statements were left behind the protocol and the steps. (a) "No action is lost unless a leader numbered one before the merge, which its catching up makes unlikely": the protocol now shows that no action entry is discarded, and adds that either candidate may be kept and that the path takes 9 s; the bullet has neither. (b) "The adapter fixture `sharp-code.png` stays", while 5a makes it again at version 2 with `AQECb2ZmZXIx`.                                                                                               | (a) Copy the three statements of the protocol's Choices bullet. (b) Keep one of the two; making the picture again is not needed, since no test decodes its version, so "stays" with 5a's reason is the cheaper one.                                                                                         |
| H3  | A6 (receiver behaviour) | minor    | Protocol, `ProposeAction` row ("and the follower is told"); DR-17   | "The follower is told" came from the second review's wording, which was loose. `ActionRefused` says that the proposer's replica forgets the proposal and that "the app is not told", and SC-18 shows nothing: what tells the person is the waiting screen of the paused group (`sc-02-waiting`), not a message about the proposal. A follower's pending proposal in a paused group is thus dropped while the leader's own is kept; this difference was DR-17's rule before this change, and it only shows where an app's minimum is above 2. | Say "its device is told by `ActionRefused` and shows `sc-02-waiting`", and state the difference as a limit in DR-17, or let the follower keep its pending proposal on `paused` as the leader does (one rule for both; the repeat check already makes the resend safe).                                      |

## Notes

### The second review's findings

| Second review | State                                                                                                                                                                                                                                                                                                                      |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1            | Resolved. Catching up numbers `participant-disconnected` for the members already silent before the kept proposals; `ProposeAction` and DR-17 keep a paused leader's own proposals pending; `isPaused` and the unit test of the order are in 5c; `sequence-reconnection` and `class-design-session` agree. Wording: H1, H3. |
| G2            | Resolved: the `Snapshot` row gives the resync case and the merge case apart, as step 5 does.                                                                                                                                                                                                                               |
| G3            | Resolved: both constants rise at the start of 5a, SC-13's tests are written from the constants, K2's fixture is made at version 2 in 5b, the fixtures with the bytes 1, 1 are listed. One sentence left behind: H2 (b).                                                                                                    |
| G4            | Resolved: the Choices bullet says that either candidate may be kept, the glossary's Failover says so too, a leader that has not caught up handles a `GroupSummary` at once (Catching up), the path sums to 9 s, and 5e's test asserts one leader within 10 s. "Choices settled" left behind: H2 (a).                       |
| G5            | Resolved: the one-sided refusal, the record as slice 4 writes it, "no saved session" with the language and the sound choice kept (Constants, Choices, Versioning, DR-10, the 5c test).                                                                                                                                     |
| G6            | Resolved: "for each page" in every place.                                                                                                                                                                                                                                                                                  |
| G7            | Resolved: line 255 is gone from 5d, and the tests that depend on seeded identifiers are named; the lines 268, 314 and 367 of `forwarded-handshake.test.ts` are the tests that name the offerer.                                                                                                                            |
| G8            | Resolved: `EntryEpoch` is a value object with `equals`, used by `Entry`, `LogPoint` and `EpochStart`; the diagrams are readable.                                                                                                                                                                                           |

### What the fixes were checked for

- **The order of G1 holds for a participant cut off at one moment.** Its
  last messages from the others are at most one `HEARTBEAT_INTERVAL` apart.
  A member still counted as heard when its election starts is named and
  waited for during `ELECTION_WAIT`, so it is silent, at 5 s or more, when
  the new leader has caught up: the pause comes before the kept proposals.
  Only links lost one after the other, more than 2 s apart, can leave the
  proposal numbered alone, and the return then tells it as discarded: a
  double failure, told, which needs no rule.
- **A paused leader's kept proposal** is validated afresh when it is
  numbered, by itself once the group has its minimum again or by the kept
  leader after a merge, and the repeat check holds in both cases. No path
  numbers it twice.
- **A `GroupSummary` handled before catching up ends:** the proposals and
  join requests kept aside stay kept through the merge's higher epoch on the
  kept leader; those kept by the discarded leader are sent again by their
  proposers when they follow the merge's `EpochStarted`. Nothing is lost.
- **Version at 5a:** between 5a and 5c the version is 2 with number-only
  entry epochs, on a branch that is not deployed; no test or fixture reads
  that combination.
- **`Snapshot` row against step 5:** the two give the same outcome in each
  of the four cases (own action or not, kept proposal or not).
