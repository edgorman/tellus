# 8. Frontend only, for now

## Context

Tellus was started from `edgorman/webapp-template`, which ships a Go API on Cloud Run, Firestore, an OpenAPI contract with code generation, and sign-in, all behind a Cloudflare Worker. The first goal is the globe, deployed, with a fixed set of events. Nothing in that needs a backend, and the endpoints and the worker that gathers events are not designed yet.

## Decision

- **No backend, no worker, no sign-in.** `services/backend`, `packages/api` and the Firestore, Cloud Run and Artifact Registry resources are removed. `infrastructure/env` came back for data that isn't a backend ([7](0007-infrastructure.md)). The Worker serves the static app, `robots.txt` and `sitemap.xml`.
- **The data is a fixed dataset** shipped in the frontend bundle.
- **CI is this repository's own.** The template's reusable workflows assume a backend, so the callers keep calling local copies, trimmed to the frontend and root infrastructure ([5](0005-ci.md)).
- **GCP stays.** The state bucket, Workload Identity, Secret Manager and the frontend bucket are small, and a backend and its data job will need them ([7](0007-infrastructure.md)).

## Consequences

- To bring a backend back, start from the template's tree at commit `455a0e4` of `edgorman/webapp-template`: `services/backend`, `packages/api`, the Cloud Run, Monitoring and Firestore resources for `infrastructure/env`, the Firestore and registry resources in root, and the backend jobs in the reusable workflows. Decisions 2 (the API contract) and 3 (the backend) live there too.
- Any feature that needs a server, such as accounts, watching a place, or email alerts, is not available until then.
