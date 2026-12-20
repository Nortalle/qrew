---
status: accepted
date: 2026-12-20
---

# Use vite-plugin-pwa for the offline cache

## Context and problem statement

After one online visit, Qrew opens without Internet access, in the browser or
installed on the home screen ([G5](../platform/00-framing/README.md#goals), IN-14, K6). A cached
Qrew may run an old version (risk [R-14](../platform/00-framing/risks.md)); the design activates a
new version at the next start (DR-09). This needs a service worker that
precaches every file of the build, WebAssembly included (ADR-0014), and a web
app manifest.

## Decision drivers

- Precaches every built file, with the list generated at build time, so that
  no file is forgotten (K6).
- A new version waits and activates at the next start, never in the middle of
  a session (R-14, DR-09).
- Generates the web app manifest for installation.
- Maintained, works with Vite 8.

## Considered options

- vite-plugin-pwa (Workbox underneath)
- A service worker written by hand, with the file list from the Vite manifest
- Serwist (`@serwist/vite`)
- No service worker (HTTP cache only)

## Decision outcome

Chosen option: "vite-plugin-pwa", because it generates the precache list from
the build, ships the manifest, supports Vite 3 to 8, and offers a "prompt"
update mode in which the new worker waits instead of taking over (2.0.0,
2026-10-03, on Workbox 7.4.1).

### Consequences

- Good, because the precache list comes from the build. Workbox's default
  pattern keeps only `js`, `wasm`, `css` and `html` files: `globPatterns` is
  set to every file type of the build (images, sounds, the manifest).
- Good, because a waiting worker never replaces Qrew's files during a session.
- Bad, because Workbox adds generated code that we do not write; its
  configuration is kept minimal (precache only, no runtime caching).
- Bad, because the update mode is called "prompt" while no screen prompts
  (DR-09): the shell never calls the update function, and the waiting worker
  activates when every Qrew tab is closed.

- Bad, because Safari deletes service worker caches after seven days without
  use for a Qrew that is not installed (R-16); K6 then needs a new online
  visit. DR-10 accepts it.

### Confirmation

- A build test compares the files of `dist/` with the precache manifest and
  fails on any file left out.
- An end-to-end test loads Qrew once, goes offline, reloads, and creates a
  session (K6).
- The K6 manual test runs in airplane mode with Wi-Fi on a network without
  Internet.

## Pros and cons of the options

### vite-plugin-pwa

- Good, because it is integrated with the build and maintained.
- Bad, because of Workbox's generated code.

### Hand-written service worker

- Good, because it is a few dozen lines that we fully understand.
- Bad, because we would maintain the update lifecycle and the manifest
  ourselves.

### Serwist

- Good, because it is the maintained successor of Workbox's build tooling
  (`@serwist/vite` 9.6.0, 2026-11-25).
- Bad, because it does not generate the web app manifest, which we would
  write and keep in step ourselves.

### No service worker

- Good, because there is nothing to maintain.
- Bad, because the HTTP cache does not guarantee an offline start (K6 fails).

## More information

- vite-plugin-pwa 2.0.0 (published 2026-10-03) peer dependencies (`vite`
  ^3.1.0 to ^8.0.0, `workbox-build` ^7.4.1), npm registry, checked
  2026-12-20; release 1.3.0 added Vite 8 support.
