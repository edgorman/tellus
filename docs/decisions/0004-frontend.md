# 4. The frontend

## Context

The frontend is a single-page app that has to serve every environment from one build and be crawlable in production. With no backend for now ([8](0008-frontend-only.md)), it is everything the user sees.

## Decision

- **Hosting.** `services/frontend` builds to static `dist/`, served by a Cloudflare Worker with static assets.
  - `worker/index.js` runs first on every request except `/assets/*`, which stays free and outside the Worker's limits.
  - The Worker serves `robots.txt` and `sitemap.xml`, and marks every host other than production `noindex`.
- **Runtime configuration.** The bundle holds nothing environment-specific. `config.json`, written next to it at deploy time, carries `siteUrl` (always production's), `siteName`, `mapboxAccessToken`, `version`, `environment` and `githubRepo`, and `src/lib/config.ts` reads it before the first render.
  - Locally, with no `config.json`, the app falls back to the page origin and the default site name.
- **Security headers.** `public/_headers` sets a Content-Security-Policy with no inline scripts, so a new third-party origin needs a CSP change first. Mapbox's origins are already in ([9](0009-mapbox-globe.md)).
- **Smoke test.** `e2e/*.e2e.ts` is a read-only Playwright smoke test that runs against staging after each deploy. `npm test` doesn't pick it up.

## Consequences

- Anything that differs per environment goes in `config.json`, not a `VITE_` variable.
- An inline script needs a CSP change first.
- When a backend returns, the Worker becomes its only ingress again, as in the template at commit `455a0e4` of `edgorman/webapp-template`: same-origin `/api`, signed requests, rate limits at the edge.
