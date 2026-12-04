# Overwatch

**Overwatch** is a full-stack DevOps UI for managing a [Zabbix](https://www.zabbix.com/) monitoring server. It wraps Zabbix's JSON-RPC API with a team-based access-control layer and a PostgreSQL-backed user/team database, so instead of everyone sharing one Zabbix login, each team sees and manages only its own hosts, items, triggers, and problems.

| | |
|---|---|
| **Backend** | Python 3.12 / FastAPI (`apps/backend/`) |
| **Frontend** | React 19 / Next.js 16 App Router / TypeScript / Tailwind CSS (parts still MUI) (`apps/frontend/`) |
| **Database** | PostgreSQL (shared / external — not deployed by this repo) |
| **Deployment** | Container images; charts and ArgoCD manifests live in a separate GitOps repo |

## What it does

- Login/auth with permission-based roles, including custom roles, (local accounts or Portal LDAP/Active Directory)
- Team management — group users and host assignments, with per-team Zabbix host groups kept in sync automatically
- Host inventory — list, create, delete, bulk-import (CSV/XLSX), export to Excel
- ~20 monitoring item types and triggers, with an optional auto-create-trigger toggle
- Dashboards — native Zabbix graphs, per-host metrics, saveable per-user/per-team layouts
- Live problems view with acknowledgement, notes, and custom per-user alert rules
- Per-user notification scope — narrow which host groups actually interrupt a given user
- Data collection management — template/host groups, templates, maintenance windows, event correlation, discovery rules
- Zabbix actions, media types and scripts
- Reports — top triggers, availability, portal actions log, and more
- Zabbix server administration — user groups, roles, API tokens, notification media, proxies and proxy groups, global macros, housekeeping

## Where to go next

- **New to the codebase?** Start with [Getting Started](getting-started.md) to run it locally, then [Architecture](architecture.md) for how the pieces fit together.
- **Looking for a specific capability?** See the [Features](features/roles-and-access.md) section.
- **Integrating with the API?** See [API Reference](api-reference.md).
- **Shipping a change?** See [Deployment](deployment.md).
- **Just want to use the portal?** See the [End-User Guide](user-guide.md).

## Repository layout

```text
apps/
  backend/          Python 3.12 / FastAPI — Zabbix wrapper + PostgreSQL user/team DB
  frontend/         React 19 / Next.js 16 App Router / TypeScript / Tailwind CSS (parts still MUI)
deploy/             hand-applied manifests (OpenTelemetry Collector)
docs/               this documentation
docker-compose.yml  local orchestration (backend + frontend)
```

There is no `helm/` or `argocd/` directory in this repo — Helm charts and ArgoCD `Application` manifests live in a separate GitOps repo. This repo only produces the two container images; the build pipeline is maintained in the environment that deploys them. PostgreSQL is a shared/external database; it is not deployed by either repo.
