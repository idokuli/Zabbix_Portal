# Getting Started

## Requirements

- **Python** 3.12+
- **Node.js** 24 (the version the frontend image uses)
- **PostgreSQL** 14+ (shared user/team database)
- **Docker** for local containers
- **Helm** 3.17+ and **kubectl** for cluster work
- Access to a Zabbix server with API credentials

## Environment files

The project uses two `.env` files — one per app. Neither is committed to git.

### `apps/backend/.env`

Required for the backend to start.

```env
# ── Zabbix connection ────────────────────────────────────────
ZABBIX_URL=http://your-zabbix-server
ZABBIX_USER=Admin
ZABBIX_PASS=zabbix
ZABBIX_SSL_VERIFY=true        # set false only on a trusted net with a self-signed cert

# ── PostgreSQL (shared/external) ──────────────────────────────
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/zabbix_portal

# ── JWT signing key ───────────────────────────────────────────
# Generate one with: python -c "import secrets; print(secrets.token_hex(32))"
SECRET_KEY=change-me-in-production

# ── Seed root account (first boot only) ──────────────────────
ADMIN_USERNAME=Admin
ADMIN_PASSWORD=change-me

# ── Frontend proxy hint (not used by the backend itself) ─────
BACKEND_URL=http://localhost:6769

# ── CORS ───────────────────────────────────────────────────
ALLOWED_ORIGINS=http://localhost:42069

# ── Alert checker ─────────────────────────────────────────────
ALERT_CHECK_INTERVAL=15

# ── Optional: logs and traces to OpenSearch (unset = off) ────
# DATA_PREPPER_URL=http://<data-prepper-host>:2021/log/ingest   # your Data Prepper's log address
# OTEL_EXPORTER_OTLP_ENDPOINT=http://<data-prepper-host>:21890  # your Data Prepper's trace port (gRPC)
# OTEL_SERVICE_NAME=<your-team>-overwatch-backend               # name shown in Trace Analytics
# OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf                     # send traces over HTTP instead of gRPC
```

| Variable | Required | Description |
|---|---|---|
| `ZABBIX_URL` | Yes | Full URL of your Zabbix server |
| `ZABBIX_USER` / `ZABBIX_PASS` | Yes | Zabbix API credentials |
| `ZABBIX_SSL_VERIFY` | No | TLS verification for the Zabbix API probe; `true` by default |
| `DATABASE_URL` | Yes | PostgreSQL connection string for the shared user/team database |
| `SECRET_KEY` | Yes | Signs JWT tokens — **change before production**; rotating it invalidates all sessions |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | No | Seed root account (first boot only); default `Admin` / `admin` with a startup warning |
| `BACKEND_URL` | No | Read by the frontend proxy; defaults to `http://localhost:6769` |
| `ALLOWED_ORIGINS` | No | CORS allow-list, comma-separated; defaults to `*` |
| `ALERT_CHECK_INTERVAL` | No | Alert-rule evaluation interval in seconds; default `15`, minimum `5` |
| `ZABBIX_SYNC_INTERVAL` | No | How often users and groups are synced with Zabbix, in seconds; default `60` |
| `LOG_LEVEL` | No | Backend log level; default `INFO` |
| `DATA_PREPPER_URL` | No | Send logs to this Data Prepper address; unset = console only |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | No | Send traces here; unset = no tracing |
| `OTEL_EXPORTER_OTLP_PROTOCOL` | No | `grpc` (default) or `http/protobuf` |
| `OTEL_SERVICE_NAME` | No | Name shown in Trace Analytics |

The backend creates the schema and runs migrations automatically on every startup — no manual migration step. **Change the seed root password immediately after the first login.**

### `apps/frontend/.env`

Baked into the Docker image at build time — update it before building the image when the backend address changes. The exception is `REFRESH_INTERVAL`, read at runtime via `/api/config`.

```env
BACKEND_URL=http://host.docker.internal:6769
REFRESH_INTERVAL=10

# Optional: logs and traces from the frontend server (unset = off)
# DATA_PREPPER_URL=http://<data-prepper-host>:2021/log/ingest   # your Data Prepper's log address
# OTEL_EXPORTER_OTLP_ENDPOINT=http://<data-prepper-host>:21890  # your Data Prepper's trace port (gRPC)
# OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf                     # send traces over HTTP instead of gRPC
# OTEL_SERVICE_NAME=<your-team>-overwatch-frontend              # name shown in Trace Analytics
# OTEL_TRACES_SAMPLER_ARG=1                                     # share of requests traced, 0 to 1
```

## Quick start (local development)

```bash
# 1. Start a throwaway local PostgreSQL (or point DATABASE_URL at a shared one)
docker run -d --name pg -p 5432:5432 \
  -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=zabbix_portal \
  postgres:16

# 2. Backend (port 6769)
cd apps/backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn Zabbix_Main:app --host 0.0.0.0 --port 6769 --reload

# 3. Frontend (port 42069), in another terminal
cd apps/frontend
npm install
npm run dev
```

Open <http://localhost:42069> and log in with the seeded root account.

## Running with Docker Compose

```bash
docker compose up -d --build   # build and start backend + frontend
docker compose logs -f         # view logs
docker compose down            # tear down
```

Open <http://localhost:42069>. The backend exposes `GET /health`; the frontend waits for it to be healthy before starting, so there's no startup race.

## Quality gates

Run before considering any change done:

```bash
# Backend
cd apps/backend && ruff format . && ruff check . && python3 -m mypy . --ignore-missing-imports && pytest

# Frontend
cd apps/frontend && npx biome format --write . && npx biome check . && npx tsc --noEmit && npm test && npm run build
```
