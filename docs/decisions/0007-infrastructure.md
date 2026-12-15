# 7. Infrastructure

## Context

Each app needs a staging and a production environment on GCP, plus a frontend on Cloudflare, with no credentials stored in GitHub.

## Decision

- **One GCP project per app.** It holds both environments, and each one's resources carry its name (`ingest-stag`, `ingest-prod`).
  - The project is created by hand and imported.
  - The cost: an environment is isolated by IAM conditions and names, not by a project boundary.
- **`infrastructure/root`** holds what exists once, or what both environments share. A resource that serves both goes here:
  - the APIs and the state bucket;
  - the frontend bucket;
  - Workload Identity Federation, Secret Manager and the Actions variables;
  - the Cloudflare Workers and their domains. An environment without a hostname is served at its `workers.dev` address.
- **`infrastructure/env`** is applied once per environment (`config/stag`, `config/prod`), each with its own state (prefixes `stag` and `prod` in the state bucket). It holds what an environment owns, its services and its data. It starts with a private events bucket and the account the event ingest will run as (`ingest-<env>`).
  - A service or a database belongs here, and what it needs from the project (an API, a registry) goes in root.
- **Three CI identities, all through Workload Identity Federation** limited to this repository:
  - `github-plan`: viewer and security reviewer, for any workflow.
  - `github-deploy`: applies and deploys, only from `push-commit`, `push-release`, `promote-release` and `apply-infrastructure` on `main`, matched on the caller's `workflow_ref` ([5](0005-ci.md)).
    - `apply-infrastructure` runs on a comment, with the pull request's commit checked out. An admin's `/apply` therefore runs that commit's Terraform with `github-deploy` and the stored tokens, so review a pull request's Terraform before applying it.
  - `github-renovate`: only `renovate.yaml` on `main`, and only for the PAT.
- **Secrets.** The GitHub PAT and the Cloudflare API token are passed once at bootstrap, then live in Secret Manager and are read by `github-deploy` (and `github-renovate` for the PAT). Terraform writes them with write-only arguments, so they never reach the state that `github-plan` reads. Rotating one is `gcloud secrets versions add`. Root writes the rest of what the workflows need as Actions variables, including each environment's frontend URL (`STAGING_URL`, `PRODUCTION_URL`), which the smoke test targets.
  - Every GCP job skips until `WORKLOAD_IDENTITY_PROVIDER` exists, so a new repository's pull request checks pass before bootstrap.

## Consequences

- **Adding an environment** is a name in root's `environments`, a `config/<env>` for the env stack, and a deploy job for it.
- **A backend** would add its Cloud Run services, Firestore databases and monitoring to `infrastructure/env`, an Artifact Registry repository and the roles it needs to root, and the Worker's `/api` ingress ([8](0008-frontend-only.md)). The template at commit `455a0e4` has all of it.
- **Bootstrap is one command**, `./infrastructure/bootstrap.sh`, and the only Terraform run by hand ([getting started](../getting-started.md)). It:
  1. Checks `gh`, `gcloud`, `terraform`, `jq` and `make`, and their sign-ins.
  2. Asks for the project, region, names and domain. It creates the project and links billing if the project doesn't exist.
  3. Links to the credentials and reads them: a fine-grained PAT (read and write on Variables, Contents, Pull requests, Workflows, Issues and Commit statuses) and a Cloudflare token (Workers Scripts edit, plus zone DNS and routes edit with a domain), and optionally a Mapbox public token, which is not a secret and goes in root's tfvars and the `MAPBOX_ACCESS_TOKEN` Actions variable.
  4. Writes `infrastructure/config` and the owner in `CODEOWNERS`.
  5. Runs root's `make init`, which applies with local state through an ignored `backend_override.tf`, then migrates the state into the bucket it created. It skips this when that state is already in the bucket, so a failed run can be repeated.

  The first push then applies root and staging's env stack, and deploys staging.
