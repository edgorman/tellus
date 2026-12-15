# AGENTS.md

Rules for coding agents and contributors. The reasons behind them are in [`docs/decisions/`](docs/decisions):

- [1. Repository and toolchain](docs/decisions/0001-repository-and-toolchain.md)
- [4. The frontend](docs/decisions/0004-frontend.md)
- [5. Pull request checks](docs/decisions/0005-ci.md)
- [6. Releases and deploys](docs/decisions/0006-releases-and-deploys.md)
- [7. Infrastructure](docs/decisions/0007-infrastructure.md)
- [8. Frontend only, for now](docs/decisions/0008-frontend-only.md)
- [9. The Mapbox globe](docs/decisions/0009-mapbox-globe.md)

Records 2 and 3 (the API contract and the backend) stayed with the template and come back with the backend ([8](docs/decisions/0008-frontend-only.md)).

Claude Code loads this file through its `agents-md` plugin, but only while the repository has no `CLAUDE.md`.

## Structure

| Path | What it holds |
| --- | --- |
| `services/frontend` | Vite/React app on a Cloudflare Worker with static assets |
| `infrastructure` | Terraform: `root` (GCP project plumbing and the Cloudflare Workers), `env` (each environment's data and services), `config/{root,stag,prod}`, `bootstrap.sh` |
| `.github` | Thin caller workflows, the `reusable-*` workflows they call, composite actions, `settings.yml` (branch protection) |
| `docs/decisions` | The decision records |

## Commands

```sh
proto install                                   # pinned toolchain
moon ci --base origin/main                      # what CI runs on this branch
moon run :dev                                   # the app locally on http://localhost:5173
```

Without `moon`: `npm test && npm run lint && npm run build` in `services/frontend`, `terraform fmt -check -recursive infrastructure`.

In a Claude Code cloud session, `.claude/hooks/session-start.sh` installs the toolchain.

## Rules

- Never apply or deploy by hand (`terraform apply`, `wrangler`). The workflows do it, and `.claude/settings.json` denies them. The one exception is `infrastructure/bootstrap.sh` ([7](docs/decisions/0007-infrastructure.md)).
- Change CI in the `reusable-*` workflows and composite actions, never in a caller beyond its triggers ([5](docs/decisions/0005-ci.md)).
- Never rebuild for production; promote the commit's bundle ([6](docs/decisions/0006-releases-and-deploys.md)).
- Add no backend, worker or sign-in until the decision to bring one back is recorded ([8](docs/decisions/0008-frontend-only.md)).
- Keep manifests with their code, never at the repository root ([1](docs/decisions/0001-repository-and-toolchain.md)).
- Never add a `CLAUDE.md`, `.claude/CLAUDE.md` or `CLAUDE.local.md`. Any one of them makes Claude Code ignore this file.
- Comments state only what the code can't, in a line, and cite a record where one applies. A new decision gets a short record, and a changed decision is edited in its record.

## Pull requests

- Every PR title is a [Conventional Commit](https://www.conventionalcommits.org/en/v1.0.0/) subject, `type(scope)?: description`. `pr-title` enforces it, and the squash-merged subject drives release-please:
  - `feat` bumps minor.
  - `fix`, `perf`, `revert`, `build`, `chore`, `ci`, `docs` and `refactor` bump patch.
  - `style` and `test` don't release on their own.
  - `!` or a `BREAKING CHANGE:` footer bumps major.

## Claude Code

- `.claude/settings.json` enables the `ponytail`, `code-simplifier`, `feature-dev` and `google-cloud-developer` plugins.
- `.claude/skills/` has `implement-issue` (an issue to an open PR) and `steward` (a PR to green).
