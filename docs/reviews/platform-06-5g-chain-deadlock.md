# Review: slice 5, step 5g, P-VANISH-12, a decided device abandons a merge that its kept leader still shows undecided with it (implementation)

- Date: 2026-12-26
- Reviewer: subagent, skill `implementation`, with `architecture-and-adr`
  (message protocol), `state-diagrams` for `state-tobe-merge-phase`,
  `class-diagrams` for the two changed class diagrams and
  `project-conventions`
- Inputs: a copy of the working tree with the change applied (its
  `git diff` is identical to the patch `change.diff`): `message-protocol.md`
  (P-VANISH-12, the entry added to the choices),
  `session/leadership/group-meeting.ts` (`namesAsPartner`),
  `session/leadership/merge-coordinator.ts` (`askForMergeSnapshot`),
  `merge-coordinator.test.ts` (the `it.each` "P-VANISH-12"),
  `tests/integration/network-split.test.ts` (`oneSession`, the chain
  `it.each`, the unequal groups `it.each`), `state-tobe-merge-phase`,
  `class-design-leadership`, `class-tobe-leadership` (`.puml` and `.svg`),
  `slices.md`, `traceability.md`, `CHANGELOG.md`; read against P-VANISH-01
  to P-VANISH-11, P-SUMMARY-08, P-SUMMARY-09, P-SUMMARY-16, P-SUMMARY-17,
  P-PAIR-10 to P-PAIR-12, P-KEPTLEADER-01 to P-KEPTLEADER-05, P-CATCH-02 to
  P-CATCH-04, P-NEWQR-01, P-ORDER-13, P-ORDER-44, P-ORDER-45,
  `to-be-refactoring.md`, `kept-branch.ts`, `catch-up.ts`,
  `leadership-runner.ts`, `mesh-runner.ts`
- Verdict: changes required. F1 is blocking and is not caused by this
  change: in a chain of six groups of one, 4 of 1440 orders and phases never
  end, the devices merging again and again at one instant with the epoch
  rising without bound. It is present at `HEAD` (8b78899) and absent before
  P-SUMMARY-17 (65712f2). It is raised here because this deliverable tests
  and measures that row of F2 and cites six groups as evidence. F2 to F4 are
  major, F5 to F9 minor

The rule does what it says for the case that found it, and the author's
numbers hold. Five groups of one in a chain: 240 of 240 are one session
with the rule, at most 15 s; 236 of 240 without it, the same four runs
(orders Ana-Chloe-Ben-Dan-Eve and Eve-Dan-Ben-Chloe-Ana, both phases)
ending with three leaders. With the call disabled, four tests fail, the
two named unit cases and chain orders 1 and 4. With the check also at the
first `JOIN_RETRY`, three fail. The fuzz gives 588 of 600 with and without
the rule. Every check passes: `gate`, `docs:diagrams:check`, and the
coverage run of CI, 1098 passed.

Three things weaken that picture. The fuzz says nothing about this rule:
the rule fires in none of the 600 seeds, and the digests are identical with
and without it. The rule cannot tell a kept leader that has not decided
from one that decided this very merge and is still catching up (F5): both
name the device in `merging` in the epoch one above the summaries'. And
six groups show a second failure that the rule does not end (F1).

## Findings

| ID  | Checklist item                           | Severity | Location                                                                                                                                                                            | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Proposed correction                                                                                                                                                                                                                                                                                                                                                                      |
| --- | ---------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | implementation B2; architecture A3       | blocking | not in the diff: `group-meeting.ts:96` to `:105` and `leadership-runner.ts:218` (P-SUMMARY-17, commit 7d775bb); cited by `message-protocol.md:2731` to `:2732` and `slices.md:1053` | Not caused by this change. Six groups of one in a chain, all 720 orders at phases 0 and 610 ms: with the change 1436 are one session within 16 s, none deadlocks, and 4 never end: orders Ana-Eve-Fay-Dan-Ben-Chloe and its mirror Chloe-Ben-Dan-Fay-Eve-Ana, both phases. At the first `Heartbeat` after the links carry, at one instant of the fake clock, the devices exchange `GroupSummary`, `EpochStarted`, `Entry`, `Snapshot`, `EpochAck` and `GroupSeen` without end: after 150 000 messages the epochs are 916, 916, 916, 2, 916, 2 with Chloe, Dan, Eve and Fay leading, the clock still at 13 000 ms. A normal run sends at most 2987 messages. The same at `HEAD` 8b78899; at 65712f2, before P-SUMMARY-17, that order is one session in 10 s at epoch 14. The entry in the choices says "six groups, a sample of 160 runs: 160": true of the sample, not of the row. On phones this would be merges repeating at message speed with the epoch rising, never one session.                                                                                                                        | Stop before the partial mesh row is marked written. Trace the loop, design its rule through `architecture-and-adr` and put it to the maintainer, as for the deadlock. Until then, say in the choices and in the `slices.md` row what was measured (1436 of 1440, 4 that never end) instead of the sample, and keep the order as a test that fails today, or as an open point in the row. |
| F2  | architecture A6, A10; implementation M8  | major    | `message-protocol.md:69` (`JOIN_RETRY`), `:241` (`Heartbeat`), `:420` to `:427`, `:950`, `:1436` (P-VANISH-07), `:1616` and `:1649` (ordering table), `:1744` to `:1748`, `:1962`   | P-VANISH-12 is cited only by itself and by its entry in the choices. Every other place that lists how a decided merge ends still stops at P-VANISH-11: the `JOIN_RETRY` row of the constants, the `Heartbeat` row of the message table, the election paragraph, P-SUMMARY-16's "by an abandon (P-VANISH-01, P-VANISH-10, P-VANISH-11)", P-VANISH-07's "the kept leader's `Heartbeat` that ends the merge (P-VANISH-10, P-VANISH-11)", P-ORDER-13, and the ordering table, where P-VANISH-10 has P-ORDER-44 and P-VANISH-11 has P-ORDER-45 and the new abandon has no row and no receiver rule. P-KEPTLEADER-05 still says the device sends `ResyncRequest` "again after each such wait".                                                                                                                                                                                                                                                                                                                                                                                                                      | Add a P-ORDER rule and its table row for the second `JOIN_RETRY`; cite P-VANISH-12 in the seven places above and in P-KEPTLEADER-05.                                                                                                                                                                                                                                                     |
| F3  | implementation M5                        | major    | `group-meeting.ts:236`; `merge-coordinator.test.ts:991` to `:1014`                                                                                                                  | "names it in `merging`" is pinned by no test. With `merging.equals(self)` removed, so that a kept leader naming any partner counts, the 1098 tests pass. The only negative unit case is a `Heartbeat` naming no partner. That mutant is harmful: a kept leader that ended this merge, its `Snapshot` lost, and is in its next merge with another leader would be abandoned instead of asked again. The code is right: probe P1, a `Heartbeat` naming Ben, gives `ResyncRequest` at 5, 10 and 15 s and no abandon.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Add a unit case in which the kept leader's `Heartbeat` names another partner: no abandon, two `ResyncRequest`s.                                                                                                                                                                                                                                                                          |
| F4  | implementation B2, M5                    | major    | `network-split.test.ts:1139` to `:1190`; `slices.md:1052`                                                                                                                           | The unequal groups test does not test what its title and row say. No event falls during a merge: sampled every 10 ms for 6 s after the links carry, no device ever has a merge under way, since a merge takes no time in the fake world. At 0 and 1 s the leader hit is the largest group's, idle; at 3 s every merge has ended (by 2 s at the latest) and the leader hit is that of the whole session, a plain SC-19 election. The "falls silent" cases fail under none of six mutants: P-PAIR-11's wait on a partner in another merge removed, its smaller identifier condition removed (30 other tests fail), the evidence timer of P-SUMMARY-08 at 40 s, P-VANISH-01's abandon removed, P-VANISH-12 disabled, P-SUMMARY-17's call reverted. The "reloads its page" cases fail only under the last. The title cites P-PAIR-11. The bound is 21 s; the measured maximum is 12 s.                                                                                                                                                                                                                            | Say in the title and the row what the cases are: a group's leader lost before the merges, between two merges, and after the last. Drop "while the merges follow one another" and P-PAIR-11, or make an event fall inside a merge, a summary or a merge `Snapshot` held back, which the fake network can do.                                                                              |
| F5  | architecture A6                          | minor    | `message-protocol.md:1500` to `:1519`, `:2721` to `:2740`; `merge-coordinator.ts:775`                                                                                               | Lowered from major: the rule states the catching up case for the first `JOIN_RETRY`. Four points of the text. (a) "the kept leader is in a merge with it that it has not decided" does not follow. A kept leader that decided this merge names its partner until it has caught up (P-KEPTLEADER-02), in the epoch one above the summaries', which is the epoch of the four chain abandons (`above=3 beat=4`) and of the unit cases. Probe P6: a kept leader naming the device until 9.5 s after the decision is abandoned at 10 s; until 8.5 s it is not (P5). No bound on catching up is stated: it is `ELECTION_WAIT` plus `ENTRIES_WAIT` for each source and page. I could not pass it in the fake world, 7 s at most with eight devices and one page each. The choices do not name this cost. (b) "at the second `JOIN_RETRY` after its decision": 11 s, not 10 s, when the decision is shown only within P-VANISH-11's extra interval (P2). (c) "the latest `Heartbeat`" has no age: one 9.5 s old still counts while any other message keeps the leader heard (P4). (d) The evidence is P-SUMMARY-09's. | State the assumption: a kept leader still catching up at that time is abandoned too, the groups then meeting again, and give the bound. Write "at each `JOIN_RETRY` after its first `ResyncRequest`". Cite P-SUMMARY-09. Add the cost to the choices.                                                                                                                                    |
| F6  | implementation B2; architecture B4       | minor    | `network-split.test.ts:1118`; `CHANGELOG.md:1422` to `:1427`; `message-protocol.md:2725` to `:2732`                                                                                 | The chain title says "the second and third deadlocked before P-SUMMARY-17". They did not: at 65712f2, and with P-SUMMARY-17's call reverted, 0 of 240 runs deadlock (at most 20 s), orders 2 and 3 taking 9.5 to 10 s. They deadlock only with the first form of P-SUMMARY-17, which counted an `EpochAck` of any epoch and was never committed (8 of 240). Related: for five groups the 4 of 240 exist only since P-SUMMARY-17, which the choices say and the CHANGELOG's "Before" does not. For six groups the deadlock is older: 12 of 1440 without P-SUMMARY-17, 36 of 1440 with it, 0 with the rule.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Correct the title, then `slices.md` and `traceability.md` with it. Add the six groups figures to the choices: they are the stronger reason for the rule.                                                                                                                                                                                                                                 |
| F7  | implementation M5, m1                    | minor    | `group-meeting.ts:237`; `merge-coordinator.test.ts:996`                                                                                                                             | Two smaller points on the unit test. The guard `mesh.isHeard(leader)` is pinned by nothing (removed: 1098 pass) and changes nothing observable: a kept leader silent for `SILENCE_TIMEOUT` already ends the merge the same way (`silenceOf`, `vanished`), so the guard is harmless and redundant. The title's second `%s` prints `inBoth`, not `named`: the first and third cases have the same title, "…names it in `merging`: false", one of them the case in which it is named.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Drop "still heard" from the rule and the guard, or keep both and say that P-VANISH-01 covers silence. Give the title a third word for `named`.                                                                                                                                                                                                                                           |
| F8  | state-diagrams M2, M4; implementation M8 | minor    | `state-tobe-merge-phase.puml:29`, `:61`; `to-be-refactoring.md:249` to `:273`; `merge-coordinator.ts:610`, `:641`                                                                   | The new exit renders, orange, from `DecidedAgainst` to `NoMerge`, its label whole. Around it: `AwaitsSnapshot` still reads "`JOIN_RETRY`: `ResyncRequest` again (a retry)", and `to-be-refactoring.md` "A timer that only sends a request again (`JOIN_RETRY`) is no end", while the second `JOIN_RETRY` can now end the phase. That document's table of coloured exits and its list of rule IDs do not have the new exit. The guard leaves out "still heard". The comments of `abandon` and `vanished` list P-VANISH-10 and P-VANISH-11 only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Update the state's text, the table and the ID list, and the two comments.                                                                                                                                                                                                                                                                                                                |
| F9  | implementation B2                        | minor    | `network-split.test.ts:1111` to `:1138`; `merge-coordinator.test.ts:991`; entry in the choices                                                                                      | What the tests and the fuzz cover is narrower than the text suggests. The fuzz never reaches the rule (0 abandons in 600 seeds, identical digests), so "the seeded fuzz unchanged" is no evidence either way. The integration test has groups of one only: no test shows a group with followers whose leader abandons by this rule (P-VANISH-02). In the unit cases the device named is a follower (`leads=false`), a state no real kept leader's `Heartbeat` produces. The chain bound, 31 s, is twice the measured 15 s; the unit test pins "second".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Say in the choices that the fuzz does not reach the rule. Add a chain order with a group of two.                                                                                                                                                                                                                                                                                         |

## Checklist results

| Item                      | Result | Note                                                                                                                                                                                                                                                |
| ------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| implementation B1         | pass   | `gate ok` (prettier, `tsc`, oxlint type-aware, depcruise, `check-traceability.mjs`); 32 diagrams, SVGs up to date; `vitest run --coverage --project unit --project integration`: exit 0, 50 files, 1098 passed, 100 % on all four measures, 29.8 s. |
| implementation B2         | fail   | F1, F4. The three rows of `slices.md` and the `traceability.md` lines name the real tests, and the partial mesh row says that its `GroupSeen` cases are not yet written. F6, F9.                                                                    |
| implementation B3, B5, B6 | pass   | No browser API, no dependency, no secret.                                                                                                                                                                                                           |
| implementation B4         | n/a    | No string.                                                                                                                                                                                                                                          |
| implementation M1         | pass   | `namesAsPartner(leader : ParticipantId) : boolean` in `GroupView`, as both diagrams.                                                                                                                                                                |
| implementation M5         | fail   | F3. Pinned: the call (4 tests fail without it, as the author says), "not at the first `JOIN_RETRY`" (3 fail), "second" (unit). Not pinned: "names it" (F3), "heard" (F7).                                                                           |
| implementation M6         | pass   | Fake clock, no sleep, no retry; the new `it.each`s have a 30 s timeout and take 0.1 s (chain) and 1.1 to 4.7 s (unequal groups) under coverage.                                                                                                     |
| implementation M8         | fail   | F2, F8. `slices.md`, `traceability.md` and `CHANGELOG.md` are in step.                                                                                                                                                                              |
| implementation M9, m1, m2 | pass   | One operation, one call; no `any`, no assertion.                                                                                                                                                                                                    |
| architecture A3           | fail   | F1.                                                                                                                                                                                                                                                 |
| architecture A6           | fail   | F2, F5. No message changes; `PROTOCOL_VERSION` stays 2, rightly.                                                                                                                                                                                    |
| architecture A10          | pass   | P-VANISH-12 is new, unique, defined once and stands alone. Its citations: F2.                                                                                                                                                                       |
| state-diagrams B1, B2, M1 | pass   | Compiles, SVG up to date; I rendered it to PNG and looked at the new exit. The transition matches the code.                                                                                                                                         |
| state-diagrams M2, M4     | fail   | F8.                                                                                                                                                                                                                                                 |
| class-diagrams B1, B3, M5 | pass   | Both compile, SVGs up to date, each holds `namesAsPartner` once, on `GroupView`.                                                                                                                                                                    |
| project-conventions       | pass   | English, files in place, CHANGELOG updated, prettier passes.                                                                                                                                                                                        |

## Is the rule safe?

- **A kept leader that decided and is still catching up: abandoned from
  about 9.5 s.** F5 (a). Not reached in the fake world: catching up takes
  `ELECTION_WAIT` only when an `EpochAck` is lost, then `ENTRIES_WAIT` for
  each source that does not answer, and a source needs a longer log than
  the leader's, which happens only when the merge came while a new leader
  caught up (P-KEPTLEADER-01). The abandon is then told (`notLinkedAgain`)
  and the groups meet again.
- **A kept leader in a later merge with this device.** Not reached: while
  it holds its record of the merged summary, the device is no live leader
  for it (`liveLeaders`, `kept.merged`), so it starts none.
- **A returner, a merge started by a `JoinRequest`.** No difference: the
  kept leader names the returner's leader only while it catches up, and
  refuses or keeps aside a `JoinRequest` that it cannot decide, so the
  returner is then undecided, not decided.
- **A late or relayed `Heartbeat`.** F5 (c): the rule reads the last one
  kept, whatever its age and epoch.
- **Followers of the abandoning leader.** Not named in `merging`, so they
  do not abandon by this rule; they abandon at their leader's
  `EpochStarted` (P-VANISH-02). Read in the code, not run: F9.
- **"Heard".** F7: redundant, not wrong.

## Measurements

All in copies, in the devcontainer image (`runin.sh <copy> …`, or `dr`);
mutants and probes in further copies of the copy.

- `gate`: `gate ok`. `dr npm run docs:diagrams:check`: "All 32 diagram(s)
  compile and their SVGs are up to date."
- `dr npx vitest run --coverage --project unit --project integration`:
  exit 0, 1098 passed.
- Fuzz, `FUZZ_COUNT=200 … --project integration
tests/integration/zz-trace.test.ts`, lines `DIGEST.* ok`: 588 with the
  change, 588 with the call disabled, `diff` of the sorted digests empty.
  With a `console.log` in the rule's branch: 0 lines in the fuzz, 6 in the
  suite (2 unit cases, chain orders 1 and 4 at two phases).
- Chain probe `zz-f2d.test.ts`, five groups, 240 runs:

  | Variant                                            | One session | Never | Maximum |
  | -------------------------------------------------- | ----------- | ----- | ------- |
  | the change                                         | 240         | 0     | 15 s    |
  | call disabled                                      | 236         | 4     | 8 s     |
  | P-SUMMARY-17's call reverted, with or without rule | 240         | 0     | 20 s    |
  | commit 65712f2 (before P-SUMMARY-17)               | 240         | 0     | 20 s    |
  | call disabled, `EpochAck` of any epoch counted     | 232         | 8     |         |

  The four groups of the probe, 48 runs: all one session in every variant.

- The same probe for six groups, 1440 runs, a run stopped at 40 000
  messages:

  | Variant                                | One session | Never | No end | Maximum |
  | -------------------------------------- | ----------- | ----- | ------ | ------- |
  | the change                             | 1436        | 0     | 4      | 16 s    |
  | call disabled                          | 1400        | 36    | 4      | 15 s    |
  | call disabled, P-SUMMARY-17's reverted | 1428        | 12    | 0      | 27 s    |
  | P-SUMMARY-17's reverted, with the rule | 1440        | 0     | 0      | 27 s    |

- Mutants, unit and integration, 1098 tests:

  | Mutant                                                | Failed | Which                                                               |
  | ----------------------------------------------------- | ------ | ------------------------------------------------------------------- |
  | call disabled                                         | 4      | 2 unit cases, chain orders 1 and 4                                  |
  | check also at the first `JOIN_RETRY`                  | 3      | 2 unit cases, the lost summary test of P-VANISH-11                  |
  | `isHeard` removed from `namesAsPartner`               | 0      |                                                                     |
  | `merging.equals(self)` removed                        | 0      |                                                                     |
  | P-PAIR-11: wait on a partner in another merge removed | 7      | none of the new tests                                               |
  | P-PAIR-11: smaller identifier condition removed       | 30     | none of the new tests                                               |
  | evidence timer at 10 × `SILENCE_TIMEOUT`              | 18     | chain orders 1 to 4; not the unequal groups                         |
  | `silenceOf`: no abandon at the kept leader's silence  | 13     | none of the new tests                                               |
  | P-SUMMARY-17's call reverted                          | 8      | the two "reloads its page" cases; not the chain, not "falls silent" |

- Unequal groups, probe with the test's steps, sizes 1/2/3, 2/2/4, 3/2/1,
  4/2/2, 2/3/3 and 1/1/6, the first or the last leader hit, 0 to 5 s after
  the links carry, 558 runs: all one session, with and without the rule,
  the same rows; at most 16 s, and 12 s for the test's own cases, against
  21 s.
- Unit probes on `danDecidedForTheOutsider`, the kept leader's `Heartbeat`
  each second in the epoch above: P0, naming the device: `ResyncRequest`
  at 5 s, abandon at 10 s. P1, naming Ben: `ResyncRequest` at 5, 10, 15 s.
  P2, above only from 5.5 s: `ResyncRequest` at 6 s, abandon at 11 s. P4,
  one `Heartbeat` naming it at 0.5 s, then `LinkState` only: abandon at
  10 s. P5, naming it until 8.5 s: no abandon. P6, until 9.5 s: abandon at
  10 s. With the call disabled, no abandon in any.

## Notes outside the checklist

- The repository was not modified; the copy's `git diff` equals the patch
  after the runs. I stopped three containers of my own probes that F1 had
  left running.
- F1's loop is reproduced by one run: six devices, `split` into groups of
  one, 10 s, then `carryAgain` along Ana, Eve, Fay, Dan, Ben, Chloe.
- The decision was taken by the author on the maintainer's standing
  instruction and is still to be reported to them; F1 and F5 (a) belong in
  that report.

## Corrections after this review

The corrections F2 to F9 were made by the scheduled resume session of
2026-12-26 morning, F1 by the author afterwards; the review of the second
deliverable, `platform-06-5g-repeated-merges.md`, checks them.

| Finding | Status                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F1      | Fixed by a rule of its own, P-PAIR-13, with its order rule P-ORDER-57, a Choices entry, a unit `it.each` and the six groups chain test: a leader with no merge starts none on a summary of a leader whose merge it kept on that leader's other summary of the same epoch, listing other members. Six groups: 1440 of 1440 one session, at most 16 s (4 never ending without it); five groups 240 of 240; fuzz digests identical to `HEAD`. The review of P-PAIR-13 added an exception: a leader heard still leading that epoch since the record. |
| F2      | Fixed: P-VANISH-12 is cited in the `JOIN_RETRY` and `Heartbeat` rows, P-VANISH-07, P-SUMMARY-16, the election paragraph, P-KEPTLEADER-05, and has P-ORDER-56 and its row in the ordering table.                                                                                                                                                                                                                                                                                                                                                  |
| F3      | Fixed: the unit `it.each` has five cases, the kept leader's `Heartbeat` naming the device, no partner, another partner, and this merge's other leader; only the first abandons.                                                                                                                                                                                                                                                                                                                                                                  |
| F4      | Fixed: the unequal groups test makes the event fall before the merges or between two of them, as its title now says.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| F5      | Fixed: the rule says that a kept leader still catching up is abandoned too, and when; that the abandon falls at 10 s or 11 s; that the latest `Heartbeat` it holds counts; and cites P-SUMMARY-09 for the evidence.                                                                                                                                                                                                                                                                                                                              |
| F6      | Fixed: the chain title says the second and third orders were the slowest before P-SUMMARY-17; the Choices give the six groups' numbers before and after P-SUMMARY-17.                                                                                                                                                                                                                                                                                                                                                                            |
| F7      | Fixed: `namesAsPartner` no longer checks that the leader is heard; the unit titles print the `merging` case.                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| F8      | Fixed: `AwaitsSnapshot`'s text, `to-be-refactoring.md`'s invariant, table of coloured exits and rule list, and the two code comments name P-VANISH-12.                                                                                                                                                                                                                                                                                                                                                                                           |
| F9      | Fixed: the Choices say that the fuzz never reaches the rule; a chain test with a group of two, its follower following the abandoning leader, was added.                                                                                                                                                                                                                                                                                                                                                                                          |
