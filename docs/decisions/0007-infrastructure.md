# 7. Infrastructure

## Context

Each app needs a staging and a production environment on GCP, plus a frontend on Cloudflare, with no credentials stored in GitHub.

## Decision

- **One GCP project per app.** It holds the state bucket, the frontend bucket, Workload Identity Federation and Secret Manager for both environments. The two environments differ only in their Cloudflare Worker (`<app_name>-stag`, `<app_name>-prod`).
  - The project is created by hand and imported.
- **`infrastructure/root`** holds everything:
  - the APIs and the state bucket;
  - the frontend bucket;
  - Workload Identity Federation, Secret Manager and the Actions variables;
  - the Cloudflare Workers and their domains. An environment without a hostname is served at its `workers.dev` address.
- **Three CI identities, all through Workload Identity Federation** limited to this repository:
  - `github-plan`: viewer and security reviewer, for any workflow.
  - `github-deploy`: applies and deploys, only from `push-commit`, `push-release`, `promote-release` and `apply-infrastructure` on `main`, matched on the caller's `workflow_ref` ([5](0005-ci.md)).
    - `apply-infrastructure` runs on a comment, with the pull request's commit checked out. An admin's `/apply` therefore runs that commit's Terraform with `github-deploy` and the stored tokens, so review a pull request's Terraform before applying it.
  - `github-renovate`: only `renovate.yaml` on `main`, and only for the PAT.
- **Secrets.** The GitHub PAT and the Cloudflare API token are passed once at bootstrap, then live in Secret Manager and are read by `github-deploy` (and `github-renovate` for the PAT). Terraform writes them with write-only arguments, so they never reach the state that `github-plan` reads. Rotating one is `gcloud secrets versions add`. Root writes the rest of what the workflows need as Actions variables, including each environment's frontend URL (`STAGING_URL`, `PRODUCTION_URL`), which the smoke test targets.
  - Every GCP job skips until `WORKLOAD_IDENTITY_PROVIDER` exists, so a new repository's pull request checks pass before bootstrap.

## Consequences

- **Adding an environment** is a name in root's `environments`, and a deploy job for it.
- **A backend** would add back an `infrastructure/env` stack applied once per environment (Cloud Run, Firestore, monitoring), an Artifact Registry repository in root, and the Worker's `/api` ingress ([8](0008-frontend-only.md)). The template at commit `455a0e4` has all of it.
- **Bootstrap is one command**, `./infrastructure/bootstrap.sh`, and the only Terraform run by hand ([getting started](../getting-started.md)). It:
  1. Checks `gh`, `gcloud`, `terraform`, `jq` and `make`, and their sign-ins.
  2. Asks for the project, region, names and domain. It creates the project and links billing if the project doesn't exist.
  3. Links to the credentials and reads them: a fine-grained PAT (read and write on Variables, Contents, Pull requests, Workflows, Issues and Commit statuses) and a Cloudflare token (Workers Scripts edit, plus zone DNS and routes edit with a domain), and optionally a Mapbox public token, which is not a secret and goes in root's tfvars and the `MAPBOX_ACCESS_TOKEN` Actions variable.
  4. Writes `infrastructure/config/root` and the owner in `CODEOWNERS`.
  5. Runs root's `make init`, which applies with local state through an ignored `backend_override.tf`, then migrates the state into the bucket it created. It skips this when that state is already in the bucket, so a failed run can be repeated.

  The first push then deploys staging.
