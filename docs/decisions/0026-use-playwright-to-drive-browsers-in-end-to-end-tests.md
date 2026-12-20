---
status: proposed
date: 2026-12-20
---

# Use Playwright to drive browsers in end-to-end tests

## Context and problem statement

End-to-end tests run the built application in browsers, driven by the Gherkin
features (`test-strategy` skill). Most scenarios involve two to eight devices
([K3](../platform/00-framing/README.md#success-criteria)), and a QR handshake
needs a camera that sees a code. Accepted ADRs ask for:

- ADR-0016: a real link between two browsers from rebuilt descriptions;
- ADR-0014: a check that no request leaves Qrew's origin while the camera
  scans;
- ADR-0020: the K2 test against the deployed site;
- ADR-0019: load once, go offline, reload and create a session (K6);
- ADR-0017: change the language during a session (SC-33);
- ADR-0012: axe-core on every state that a scenario reaches.

The supported browsers are Chrome, Firefox and Safari on desktop, Chrome on
Android and Safari on iOS
([C5](../platform/00-framing/README.md#constraints)). `CLAUDE.md` proposes
Playwright.

## Decision drivers

- Chromium, Firefox and WebKit engines, headless on Linux in CI and in the
  devcontainer (ADR-0006).
- Several isolated devices in one test.
- A fake camera, and camera permission without a prompt.
- Every request of a page recorded; runs against a deployed URL.
- Works with a Gherkin runner (ADR-0027) and axe-core (ADR-0028).
- Drives the supported browsers as closely as it can.
- Maintained and widely used.

## Considered options

- Playwright
- Cypress
- WebdriverIO
- Selenium WebDriver
- Puppeteer

## Decision outcome

Chosen option: "Playwright", because:

- its browser contexts give one test several isolated devices;
- it ships Chromium, Firefox and WebKit (1.66.1: Chromium 161, Firefox 162.0.1,
  WebKit 27.2);
- it records every request of a context;
- it runs against any `baseURL`;
- both playwright-bdd and @axe-core/playwright build on it.

Vitest's browser mode uses it too (ADR-0025).

### Consequences

- Good, because one browser download serves the adapter and end-to-end tests.
- Bad, because Firefox and WebKit are patched builds, WebKit on Linux is not
  Safari, and Playwright cannot drive the real Safari at all. Safari, Chrome
  on Android, Safari on iOS and real cameras go to the manual protocol of the
  test strategy. Desktop Safari stays there rather than in a macOS job:
  `safaridriver` drives one Safari session at a time, so the scenarios with
  several devices cannot run in it. The strategy may add such a job for
  single-device states.
- Bad, because only Chromium plays a chosen file as the camera
  (`--use-file-for-fake-video-capture`). Firefox gives a synthetic stream and
  WebKit a fixed mock stream. In Firefox, Playwright's permission grant maps
  no `camera` permission, so preferences replace it. A test that reads a code from the
  camera therefore runs in Chromium, or replaces `getUserMedia` through an init
  script. The test strategy chooses.
- Bad, because no document confirms a WebRTC link between two contexts of one
  browser. The link uses host candidates only (D-14), and Chromium hides local
  addresses behind `.local` names, which may not resolve in a CI container.
  The ADR-0016 test checks it in the walking skeleton; if the names do not
  resolve, the test build turns them off with Chromium's switch.
- Bad, because Playwright supports service workers only in Chromium, so the
  K2 test and ADR-0019's offline test run there.
- Bad, because the browsers and their system libraries must be installed,
  either in the devcontainer image, pinned by the Playwright version of the
  lockfile, or by the CI job. The walking skeleton decides; the image grows
  accordingly. Playwright supports Debian 13, the base of ADR-0006.

### Confirmation

- From Step 6, a CI job "End-to-end tests" runs Playwright on Chromium,
  Firefox and WebKit at each push.
- The K2 test runs against the deployed site (ADR-0020).

## Pros and cons of the options

### Playwright

- Good, because of contexts, three engines, request recording and its test
  runner.
- Bad, because its fake camera is complete in Chromium only, and it cannot
  drive the real Safari.

### Cypress

- Good, because of its interactive runner (16.6.0, 2026-12-15).
- Bad, because it cannot drive two browsers at once, and its WebKit support is
  experimental.

### WebdriverIO

- Good, because multiremote runs several sessions in one test, WebRTC
  included, and it drives the real Safari through `safaridriver` on macOS
  (10.2.0, 2026-11-06).
- Bad, because `safaridriver` allows one Safari session at a time, so a
  Safari test with two devices is impossible, and Safari needs a separate
  macOS job. Request recording needs WebDriver BiDi, available mainly in
  Chromium and Firefox.

### Selenium WebDriver

- Good, because it is the W3C standard and drives every real browser.
- Bad, because it is a driver without a test runner, fixtures or traces, and
  Safari has the same one-session limit.

### Puppeteer

- Good, because it is maintained by the Chrome team and drives Firefox too
  since version 23.
- Bad, because it has no WebKit and no test runner.

## More information

- Playwright releases (1.66.1, browser versions):
  <https://github.com/microsoft/playwright/releases>; browsers:
  <https://playwright.dev/docs/browsers>; browser contexts:
  <https://playwright.dev/docs/browser-contexts>; network:
  <https://playwright.dev/docs/network>; service workers:
  <https://playwright.dev/docs/service-workers>; checked 2026-12-20.
- Playwright system requirements (Debian 12 and 13):
  <https://playwright.dev/docs/intro>; Firefox permission mapping,
  `ffBrowser.ts`:
  <https://github.com/microsoft/playwright/blob/main/packages/playwright-core/src/server/firefox/ffBrowser.ts>;
  checked 2026-12-20.
- Fake media in Chromium: <https://webrtc.github.io/webrtc-org/testing/>;
  WebKit mock capture, PR #41836, merged 2026-07-17:
  <https://github.com/microsoft/playwright/pull/41836>; no public API to choose
  fake media, issue #43563, closed 2026-10-23:
  <https://github.com/microsoft/playwright/issues/43563>.
- Cypress trade-offs and launching browsers (WebKit), updated 2026-12-19:
  <https://docs.cypress.io/app/references/trade-offs>,
  <https://docs.cypress.io/app/references/launching-browsers>; WebdriverIO
  multiremote, checked 2026-12-20: <https://webdriver.io/docs/multiremote>;
  About WebDriver for Safari:
  <https://developer.apple.com/documentation/webkit/about-webdriver-for-safari>,
  checked 2026-12-20; Puppeteer support for Firefox, 2024-08:
  <https://hacks.mozilla.org/2024/08/puppeteer-support-for-firefox/>.
