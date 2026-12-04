# Deployment

## What this repository produces

Two container images and nothing else:

| App | Build context | Port | Health check |
|---|---|---|---|
| Backend | `apps/backend/` | 6769 | `/health` |
| Frontend | `apps/frontend/` | 42069 | |

PostgreSQL is shared/external and is not deployed with the app; the backend connects to it through `DATABASE_URL`.

## GitOps split

This repository does not contain Helm charts and does not deploy to any cluster. The chart, the per-environment values and the ArgoCD `Application` manifests live in a separate GitOps repository. The app is one chart, `helm-charts/overwatch/`, rendered by the shared `helm-common` chart from its values.

## Build pipeline

The pipeline that builds and releases the images is maintained in the environment that deploys them, so it is not described here.

## Building by hand

```bash
docker build -t <your-registry>/overwatch-backend:<tag> apps/backend/     # your registry and version
docker build -t <your-registry>/overwatch-frontend:<tag> apps/frontend/   # your registry and version
```

`apps/frontend/.env` is built into the frontend image, so set it before building.

## Logs and traces (OpenSearch)

The backend and the frontend server can send logs and traces to OpenSearch through Data Prepper. It is off unless the variables are set. The GitOps chart sets this up: the backend and the frontend each get their own Data Prepper and OpenTelemetry Collector and their own log index, after you fill in the settings under `helm-common.opensearch`. Outside that chart, point the variables at a Data Prepper you already run.

OpenSearch needs these first: a writer user for the team's indexes (and `otel-v1-apm-*` for traces), and a data stream index template for `*-logs-stream`. Errors in the user's browser are not collected.

In that case, traces use gRPC by default, which needs HTTP/2 on every proxy on the way. To send them over plain HTTP, set `OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf` on both apps and run an OpenTelemetry Collector next to Data Prepper; the manifests and steps are in `deploy/otel-collector/` in the repository.

## Private network / OpenShift

Designed for air-gapped or private-registry environments:

- Every Dockerfile `FROM` line has a `# PRIVATE NETWORK:` comment with the exact image and an Artifactory replacement format.
- npm packages are pinned to exact versions (no `^`/`~`); two `.npmrc` files (root + `apps/frontend/`) are kept in sync for a private npm proxy.
- pip packages are pinned to exact versions in a single `requirements.txt`; the Dockerfile has a commented `--index-url` line ready for an internal PyPI proxy.
- Both containers run as non-root (`USER 1001`, GID 0); the frontend is a Next.js standalone server on port 42069 with no nginx, so both work under OpenShift's `restricted` SCC.
- `apps/frontend` uses `patch-package` to hard-patch a real upstream `@mui/material` `Autocomplete` bug — the patch file ships with the repo (not gitignored), and the Dockerfile copies `patches/` in before `npm ci` so `postinstall` can apply it during the image build.

See `PRIVATE_NETWORK.md` for the complete line-by-line checklist of every value to change.
