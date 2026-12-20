---
status: accepted
date: 2026-12-20
---

# Host Qrew on GitHub Pages

## Context and problem statement

Qrew is a set of static files ([C1](../platform/00-framing/README.md#constraints)) served over
HTTPS ([C4](../platform/00-framing/README.md#constraints)). The walking skeleton is deployed first
in Step 6. The repository is on GitHub, CI runs on GitHub Actions (ADR-0005),
and the spike was already served by GitHub Pages from a workflow
(`spike-pages.yml` on the spike branch).

## Decision drivers

- HTTPS, no server to operate (C1), no cost for a public repository.
- Deploys from CI, from the same build that the tests check.
- Serves every file from one origin (K2).
- A custom domain is possible without writing it in the repository.

## Considered options

- GitHub Pages, deployed by a GitHub Actions workflow
- Cloudflare Pages
- Netlify
- Vercel
- GitLab Pages
- Codeberg Pages

## Decision outcome

Chosen option: "GitHub Pages, deployed by a workflow", because it lives where
the code and CI already are, needs no other account, served the spike, and
gives HTTPS. A custom domain, if any, is set in the repository settings, not
in a committed `CNAME` file.

### Consequences

- Good, because one account and one permission model cover code, CI and
  hosting.
- Bad, because GitHub Pages does not let a site set its own HTTP headers: no
  Content Security Policy header, no custom caching headers. The offline cache
  (ADR-0019) handles caching; a CSP can only be a `meta` element.
- Bad, because a project site is served under `/qrew/`: Vite's `base` is set
  to it, and the offer URL grows by that path, which the QR version test of
  ADR-0016 includes. A custom domain would remove the path.
- Bad, because of soft limits (100 GB of bandwidth a month, 1 GB per site);
  Qrew is far below them.

### Confirmation

- From Step 6, the deployment workflow runs only from `main` after CI
  succeeds.
- The K2 end-to-end test runs against the deployed site at Step 6.

## Pros and cons of the options

### GitHub Pages

- Good, because it is next to the code and CI, free, HTTPS.
- Bad, because there are no custom headers.

### Cloudflare Pages

- Good, because it allows custom headers and has a global network.
- Bad, because it adds an account and a second place to manage.

### Netlify

- Good, because it allows custom headers and preview deployments.
- Bad, because it adds an account, and its free tier has build limits.

### Vercel

- Good, because it allows custom headers and preview deployments per pull
  request.
- Bad, because it adds an account, and its free tier is for non-commercial
  personal use.

### GitLab Pages

- Good, because it allows custom headers through a `_headers` file.
- Bad, because the code and CI are on GitHub, so deployment crosses services.

### Codeberg Pages

- Good, because it is run by a non-profit.
- Bad, because the code and CI are on GitHub, so deployment crosses services.

## More information

- GitHub Docs, "GitHub Pages limits" (soft bandwidth limit of 100 GB a month,
  published sites up to 1 GB), checked 2026-12-20.
- GitHub Docs, "About GitHub Pages": no setting or file of a Pages site sets
  response headers, checked 2026-12-20.
