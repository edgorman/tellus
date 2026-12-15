# 1. Repository and toolchain

## Context

One repository holds a React frontend, Terraform and CI. It has to build the same way on a laptop, in GitHub Actions and in a Claude Code cloud session. A Go backend and an OpenAPI contract came with the template and were set aside for now ([8](0008-frontend-only.md)).

## Decision

- **Manifests live with their code.** `services/frontend/package.json` and the Terraform roots under `infrastructure/`. The root holds only `.moon/`, `.prototools` and release-please's `CHANGELOG.md`.
- **moon v2 runs every task.**
  - Projects are `services/*` by folder, plus `root`, `infra-root`, `infra-env` and `deploy-{root,stag,prod}`.
  - `dependsOn` is declared by hand. A project is affected only when its own files change, so a task that must react to another project lists it in `inputs` (`project://<project>`).
  - There is no sandbox and no remote cache.
  - `root:projects-covered` fails if a `services/*` folder has no `moon.yml`.
- **`.prototools` pins every tool** (moon, Node, npm, Terraform, and Go for the scanners CI installs), for both CI and `proto install`.
- **CI installs the toolchain uncached, then runs `moon setup`.** Both avoid `proto-shim: ... Permission denied`:
  - A restored cache loses the shim's executable bit.
  - moon installing its own proto while a task is already calling a shim races it.
- **`moon run :dev` runs the app locally** on `http://localhost:5173` (`services/frontend:dev`).
- **Renovate runs from `renovate.yaml`** with the GitHub PAT, weekly.
  - It opens one grouped `build(deps):` PR per area: `frontend-deps`, `infrastructure-deps` and `ci-deps`.
  - A pin no package manager covers has a `# renovate:` comment on the line above.
  - Dependabot alerts stay on; its version updates are off.

## Consequences

- A tool bump is one line.
- `inputs` must be complete: a missing one under-tests silently.
- A new folder under `services/` needs a `moon.yml`.
