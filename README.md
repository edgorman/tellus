# tellus

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](services/frontend)
[![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)](services/frontend)
[![Mapbox GL](https://img.shields.io/badge/Mapbox_GL-3-000000?logo=mapbox&logoColor=white)](services/frontend)
[![Terraform](https://img.shields.io/badge/Terraform-1.17-844FBA?logo=terraform&logoColor=white)](infrastructure)
[![GCP](https://img.shields.io/badge/GCP-4285F4?logo=googlecloud&logoColor=white)](infrastructure)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](infrastructure)
[![moon](https://img.shields.io/badge/moon-2.6-6F53F3)](https://moonrepo.dev)

An event aggregator with a globe-first design: find things to do locally and around the world. It will gather events from public APIs and the web; for now it shows a fixed dataset.

This repository is a trunk-based monorepo with CI/CD and infrastructure-as-code, started from [`edgorman/webapp-template`](https://github.com/edgorman/webapp-template). There is no backend yet ([8](docs/decisions/0008-frontend-only.md)), and the globe is drawn by Mapbox GL ([9](docs/decisions/0009-mapbox-globe.md)).

## Architecture

```mermaid
flowchart LR
  browser(["Browser"])
  subgraph cloudflare["Cloudflare"]
    worker["Worker (services/frontend)<br/>static app, robots.txt, sitemap.xml"]
  end
  subgraph gcp["GCP project"]
    bucket[("Frontend bucket<br/>one folder per commit")]
    secrets[("Secret Manager<br/>GitHub and Cloudflare tokens")]
  end
  mapbox(["Mapbox<br/>imagery and tiles"])
  ci["GitHub Actions"]
  browser --> worker
  browser --> mapbox
  ci -.->|"deploy via Workload Identity"| gcp
  ci -.->|"wrangler deploy"| cloudflare
```

## What's in here

| Path | What |
| --- | --- |
| `services/frontend` | Vite/React single-page app on a Cloudflare Worker |
| `infrastructure` | Terraform for the GCP project plumbing and the Cloudflare Workers (`root`), each environment's data (`env`), plus the one-time `bootstrap.sh` |
| `.github` | Reusable workflows and composite actions: PR checks, staging deploy on merge, release PR and promotion to prod |
| `docs/decisions` | Why things are the way they are |

Every merge to `main` deploys to staging; production releases are cut by merging release-please's release PR. Infrastructure is applied by an admin commenting `/apply` on the PR that changes it. Nothing is ever applied or deployed by hand, apart from the one-time bootstrap.

## Developing with moon

Rules and local setup are in [`AGENTS.md`](AGENTS.md).

[moon](https://moonrepo.dev) runs every task, and [proto](https://moonrepo.dev/proto) pins the toolchain (`.prototools`).

```sh
proto install                                   # install the pinned toolchain

moon run services/frontend:test                 # one task in one project
moon run :lint                                  # one task across every project
moon ci --base origin/main                      # everything your branch affects - what CI runs on a PR
moon run :dev                                   # the app locally, on http://localhost:5173

moon query projects                             # list projects
moon project services/frontend                  # list a project's tasks
```

## Deploying

See [getting started](docs/getting-started.md).

## Licence

The code in this repository is [MIT-licensed](LICENSE); the `mapbox-gl` package it depends on is under [Mapbox's terms](https://github.com/mapbox/mapbox-gl-js/blob/main/LICENSE.txt). Contributing: [`CONTRIBUTING.md`](.github/CONTRIBUTING.md) and the [code of conduct](.github/CODE_OF_CONDUCT.md).
