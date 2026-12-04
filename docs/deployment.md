# Deployment & CI/CD

## GitOps split

This repo builds container images only — it does **not** contain Helm charts and does not deploy to any cluster itself. Helm charts, per-environment `values.yaml`, and ArgoCD `Application` manifests all live in a separate GitOps repo. On a tag push, CI builds the changed images and pushes updated image tags into that repo; ArgoCD then syncs each environment from there — staging automatically, production and DR on manual approval.

PostgreSQL is shared/external — it is not deployed by either repo; the backend connects to it via `DATABASE_URL`.

## Pipeline stages

`.gitlab-ci.yml` declares stages `[.pre, lint, build, promote, bootstrap]`:

- **`.pre` — `detect`**: diffs the current tag vs. the previous one, emits `BACKEND_CHANGED` / `FRONTEND_CHANGED` / `HELM_CHANGED` and a `CHANGED_APPS` list so downstream jobs skip untouched apps. `validate:variables` hard-fails if a required CI variable is missing.
- **`lint`**: ruff (backend), Biome + tsc (frontend), a SonarQube scan, `yamllint`, and an optional `helm:lint` sanity check.
- **`build`**: Kaniko builds and pushes the backend/frontend images to the private registry.
- **`promote` — `push-image-tags`**: clones the GitOps repo, rewrites the image tag in each environment's `values.yaml`, commits, and pushes. The only job that writes to the GitOps repo; no-ops when nothing changed.
- **`bootstrap` — `argocd:bootstrap:{staging,production,dr}`**: idempotently upserts each environment's ArgoCD `Application`. Staging auto-syncs; **production and DR are manual gates**.

The pipeline fires **only on tag pushes** (or `FORCE_BUILD=1` from a branch) — branch pushes and MR merges do nothing.

## Image strategy

- Only `:vX.Y.Z` tags are pushed (short SHA on a `FORCE_BUILD`) — there is no `:latest` tag.
- Every environment is pinned to an explicit tag in its `values.yaml`. Production and DR never auto-update — the tag lands in Git immediately, but ArgoCD only applies it once someone syncs those environments.
- `push-image-tags` rewrites each changed app's tag independently — unchanged apps keep their previously committed tag.

## Standard release flow

1. Merge changes to `main` via MR (squash-merge), after running the same checks CI runs locally.
2. Cut an annotated release tag (`git tag -a vX.Y.Z`) and push it — this is what fires CI.
3. CI builds changed images, pushes tags into the GitOps repo; staging auto-syncs.
4. Validate on staging.
5. Promote to production: sync the ArgoCD `Application` manually (or via the `argocd:bootstrap:production` gate).

See `RELEASING.md` for the full runbook, semver rules, hotfix flow, and rollback procedures.

## Logs and traces (OpenSearch)

The backend can send logs and traces, and the frontend server its logs, to OpenSearch through one Data Prepper deployed with the app. It is off by default and switched on in the GitOps repo with `global.observability.enabled: true`, after filling in the settings under `helm-common.opensearch`.

OpenSearch needs these first: a writer user for the team's indexes (and `otel-v1-apm-*` for traces), and a data stream index template for `*-logs-stream`. Errors in the user's browser are not collected.

## Private network / OpenShift

Designed for air-gapped or private-registry environments:

- Every Dockerfile `FROM` line has a `# PRIVATE NETWORK:` comment with the exact image and an Artifactory replacement format.
- npm packages are pinned to exact versions (no `^`/`~`); two `.npmrc` files (root + `apps/frontend/`) are kept in sync for a private npm proxy.
- pip packages are pinned to exact versions in a single `requirements.txt`; the Dockerfile has a commented `--index-url` line ready for an internal PyPI proxy.
- Both containers run as non-root (`USER 1001`, GID 0); the frontend is a Next.js standalone server on port 42069 with no nginx, so both work under OpenShift's `restricted` SCC.
- `apps/frontend` uses `patch-package` to hard-patch a real upstream `@mui/material` `Autocomplete` bug — the patch file ships with the repo (not gitignored), and the Dockerfile copies `patches/` in before `npm ci` so `postinstall` can apply it during the image build.

See `PRIVATE_NETWORK.md` for the complete line-by-line checklist of every value to change.
