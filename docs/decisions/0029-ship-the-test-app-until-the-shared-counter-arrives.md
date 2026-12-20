---
status: accepted
date: 2026-12-20
---

# Ship the test app until the shared counter arrives

## Context and problem statement

Every session runs an app ([SC-01](../../features/platform/session-creation.feature)):
a participant creates a session with an app chosen from the app registry. The
platform is built first, in Step 6, and its first app, tic-tac-toe, only
after the tic-tac-toe steps 0 to 5 (`CLAUDE.md`). The design gave the test
app, an app behind the app contract, only to the tests: its logic with the
test fakes, its view in the end-to-end harness. So, during the platform's
Step 6, the shipped build would have no app and no session could be created
on the deployed site. Yet the slice plan needs one: the walking skeleton is
deployed first ([ADR-0020](0020-host-on-github-pages.md)), the shipped-build
tests create a session (the offline reload of
[ADR-0019](0019-use-vite-plugin-pwa-for-the-offline-cache.md), K2 during a
session), and every manual test runs on the deployed site. Tic-tac-toe takes
two participants, so it cannot carry the manual items that need four or eight
devices in one session (M-02 for K3, M-07 for R-13); the shared counter, the
second tiny app (IN-18), can.

## Decision drivers

- A session can be created on the deployed site from the walking skeleton
  on, and the manual protocol can run before each release.
- `CLAUDE.md`'s order holds: the platform first, tic-tac-toe as the first
  app that validates it, a second tiny app (the shared counter, IN-18) that
  proves the app contract (K7).
- No code that no test, scenario or criterion needs.
- The dependency direction holds: `packages/` never imports `apps/`.

## Considered options

- Ship the test app until the shared counter arrives
- Ship the test app until tic-tac-toe arrives
- Ship the test app for good
- Build the shared counter now, as the shipped app
- Do tic-tac-toe's steps 0 to 5 before the platform's Step 6
- Ship no app; test the shipped build with a test registry

## Decision outcome

Chosen option: "Ship the test app until the shared counter arrives", because
it is the only option that gives the deployed site a session, and keeps a
session of up to eight participants for the manual protocol, without changing
`CLAUDE.md`'s order. The design already has the test app for the tests; it
moves, gains English and French catalogs, and its view ships. It becomes an
app like the others, in `apps/test-app` (logic and view, in two modules as
DR-13 asks). The shell's app registry holds it, with 1 to 8 participants and
no refused action, until the shared counter is registered; the harness's own
registry holds it with the limits and refusals that each scenario sets. It is
removed from the shell's registry in a commit of its own, after the shared
counter's pull request, so that K7's review of that pull request sees only the
counter's registration.

Its shipped form: its name is "Test app" ("App de test" in French); its view,
built from the UI components, shows a heading with its name, an "Add an
action" button that proposes the next action, the list of applied actions with
their proposers, and the participant events it was told. It has no mockup of
its own, since it is not an app for users; axe-core checks it in the harness
(K10), and M-11 on real devices.

### Consequences

- Good, because the walking skeleton is deployed with a working session, and
  the shipped-build tests and the manual tests on phones have an app, for up
  to eight participants at every release.
- Good, because the test app goes through the same contract, registry and
  screens as a real app, so the app contract is exercised before tic-tac-toe.
- Neutral: the test app is not an app for users; its name says so.
- Bad, because a test app is visible on the deployed site until the shared
  counter arrives, beside tic-tac-toe once tic-tac-toe is registered.
- Bad, because its removal changes the shell's registry outside any app's
  pull request, and the manual items that use it then (M-02, M-07, M-12) move
  to the shared counter. The shipped-build tests create their session with
  the first registered app that accepts their participants, not with the test
  app by name, so that they survive the removal.
- Bad, because on the deployed site no app waits for a minimum while the test
  app is the only one: SC-02, SC-03 and DR-17's paused group are checked in
  the harness only, until an app whose minimum is above 1 is registered.
- Bad, because the test app's texts need English and French catalogs and an
  accessible view, like any app (K9, K10).

### Confirmation

- From the walking skeleton, the shell's app registry lists the test app, and
  the shipped-build tests create a session with the first registered app.
- From the walking skeleton, dependency-cruiser checks that no file under
  `packages/`, tests included, imports an app (DR-13 row of the matrix).
- After the shared counter's pull request, a commit of its own removes the
  test app from the shell's registry; the harness keeps it.

## Pros and cons of the options

### Ship the test app until the shared counter arrives

- Good, because it reuses a double that the tests need anyway.
- Good, because every release until then has an app for eight participants.
- Bad, because a test app is visible on the deployed site for a while.

### Ship the test app until tic-tac-toe arrives

- Good, because the test app leaves the deployed site sooner.
- Bad, because from tic-tac-toe to the shared counter, no shipped app accepts
  more than two participants: M-02 and M-07 cannot run before a release.

### Ship the test app for good

- Good, because the shipped build always has an app for eight participants
  and an app whose limits the tests know.
- Bad, because an app that is not for users stays on the deployed site with
  no end, and its texts and view stay to maintain once real apps cover the
  manual protocol.

### Build the shared counter now, as the shipped app

- Good, because the counter is a real, planned app (IN-18).
- Bad, because it reverses `CLAUDE.md`'s order, where tic-tac-toe is the
  first app and the counter proves the contract afterwards, and the counter
  needs its own framing and requirements first.
- Bad, because a counter written together with the platform cannot show that
  an app is added without changing the platform (K7): the platform would be
  shaped around it.

### Do tic-tac-toe's steps 0 to 5 before the platform's Step 6

- Good, because the first shipped app would be the real one.
- Bad, because it postpones the platform's code behind a whole app's
  documents, against `CLAUDE.md`'s order of work.
- Bad, because tic-tac-toe alone takes two participants, so M-02 and M-07
  still have no app.

### Ship no app; test the shipped build with a test registry

- Good, because nothing for tests reaches users.
- Bad, because no session can be created on the deployed site, so the manual
  tests have nothing to run, and a build with a test registry is not the
  shipped build that K2 must check.

## More information

- Raised by finding F1 of the
  [slice plan review](../reviews/platform-06-implementation-plan.md).
- Platform design, components: [04-design](../platform/04-design/README.md#components).
- Slice plan: [slices.md](../platform/05-testing/slices.md).
- IN-18 in the [platform scope](../platform/00-framing/scope.md) and K7 in the
  [success criteria](../platform/00-framing/README.md#success-criteria).
