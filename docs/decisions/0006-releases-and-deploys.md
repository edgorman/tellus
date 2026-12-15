# 6. Releases and deploys

## Context

`main` deploys to staging on every merge, and production gets releases. What reaches production must be exactly what staging ran.

## Decision

- **Build once, promote by SHA.**
  - Merging to `main` (`push-commit.yaml`) builds the frontend and deploys it. Infrastructure was applied on the pull request ([5](0005-ci.md)); a repository's first push, with no earlier commit to diff against, applies root and then staging's env stack first. The bundle goes to the frontend bucket under `<sha>/` and is deployed to `<app_name>-stag`.
  - The Playwright smoke test then runs against staging.
- **Only what changed is built.** The diff base is the previous commit if its run succeeded, otherwise the last release tag.
  - An unchanged frontend re-publishes the base commit's bundle under the new SHA, so every commit has one.
  - With no base at all, it builds.
- **release-please cuts releases** from Conventional Commit subjects (types in `AGENTS.md`). It runs with the GitHub PAT, so its pull request triggers the checks.
  - Only `push-commit.yaml` opens pull requests (`skip-github-release`), and only `push-release.yaml` tags releases (`skip-github-pull-request`). A tag therefore always comes with a promotion, even when a release pull request merges while an earlier run is still going.
- **A release commit has its own workflow.** `push-release.yaml` runs only for `CHANGELOG.md` and the release manifest:
  - It requires the previous commit's run to have passed, waiting up to 30 minutes for one that is still running. A run that was superseded while pending counts as not passed, and re-running it would redeploy older code over staging.
  - It re-publishes that commit's bundle under the release commit's SHA, and tags the release.
  - It calls `promote-release.yaml`.
- **Promotion** (`promote-release.yaml`), from the tagged commit: it fetches the bundle and deploys it to `<app_name>-prod` with prod's `config.json`.
- **Rollback** is running Promote Release by hand with an earlier tag, which redeploys that release's bundle.
- **Retention.** The frontend bucket deletes a SHA folder after 90 days, a root variable.

## Consequences

- Production never runs a bundle that staging didn't run first.
- A rollback redeploys the bundle only; infrastructure stays as applied.
