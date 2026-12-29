# Getting started

## 1. Run it locally (2 minutes)

You need [proto](https://moonrepo.dev/proto).

```sh
export MOON_BUILTIN_REGISTRY_NAMESPACE=titon PROTO_BUILTIN_REGISTRY_NAMESPACE=titon
proto install       # the pinned Node, Terraform and moon
moon run :dev       # the frontend on :5173
```

The `export` is needed until moon looks for its plugins at [their new address](https://moonrepo.dev/blog/titon-github-rename) by default.

Open <http://localhost:5173>.

## 2. Deploy it (about 15 minutes, once)

You need `gh`, `gcloud`, `terraform`, `jq` and `make`, signed in with `gh auth login`, `gcloud auth login` and `gcloud auth application-default login`. You also need a Cloudflare account with a workers.dev subdomain (Cloudflare dashboard, Workers & Pages), and a GCP billing account if the project doesn't exist yet.

From the repository root:

```sh
./infrastructure/bootstrap.sh
```

The script asks for the project, region, names and an optional domain. If the project doesn't exist, it creates it and links billing. It then prints a link for each credential it needs:

| Credential | Where | Kept in |
| --- | --- | --- |
| GitHub fine-grained token | GitHub, **Personal access tokens** | Secret Manager |
| Cloudflare API token | Cloudflare, **API tokens** | Secret Manager |
| Mapbox public access token | Mapbox, **Access tokens** | `infrastructure/config/root/terraform.tfvars` (not a secret) |

The script then:

1. Writes `infrastructure/config` and `CODEOWNERS`.
2. Applies `infrastructure/root` with local state, then moves the state into the bucket it created ([7](decisions/0007-infrastructure.md)).

The Mapbox token is a public (`pk.`) one. Restrict it by URL to your staging and production hosts in Mapbox, since anyone can read it from the page ([9](decisions/0009-mapbox-globe.md)). Without it the app shows a message in place of the globe.

Commit and push the result to `main`. The push deploys staging and runs the smoke test. Install the [Settings app](https://github.com/apps/settings) so `.github/settings.yml` protects `main`.

## 3. Ship to production

Merging to `main` keeps staging current and keeps a release PR open. Merging that PR tags a release and promotes the same bundle to production ([6](decisions/0006-releases-and-deploys.md)).

A PR that changes infrastructure holds the `infrastructure / applied` check until an admin comments `/apply` ([5](decisions/0005-ci.md)).
