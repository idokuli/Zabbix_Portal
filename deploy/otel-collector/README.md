# Traces over HTTP through an OpenTelemetry Collector

The GitOps chart already runs a collector next to each app (`opensearch.otelCollector`). Use these
files only when Data Prepper is somewhere else, for example in another cluster behind proxies.

Use this when traces have to cross proxies that only pass ordinary HTTP. gRPC needs HTTP/2 on
every hop; this keeps gRPC to the last step, next to Data Prepper.

```
app ──HTTP──> Kong ──HTTP──> Kong ──HTTP──> collector ──gRPC──> Data Prepper
```

The collector must run next to Data Prepper. Placed next to the app, it would still send gRPC
across the proxies.

`collector.yaml` is applied by hand. It is not part of the GitOps repo or ArgoCD.

## 1. Run the collector (in Data Prepper's cluster)

Replace every `<...>` value in `collector.yaml`, then:

```bash
# <your-namespace>: the namespace in Data Prepper's cluster where the collector should run
oc apply -n <your-namespace> -f collector.yaml
```

Delete the `Route` at the bottom of the file if Kong reaches the cluster some other way.

## 2. Add the Kong route

On both Kongs, add an ordinary `http`/`https` route, like the one for logs, ending at the
collector. The collector must receive the path `/v1/traces`. A path prefix of your own is fine
if Kong strips it before forwarding.

## 3. Point the app at it

Set these on **both** the backend and the frontend (their ConfigMap or Secret), then restart them:

| Variable | Value |
|---|---|
| `OTEL_EXPORTER_OTLP_PROTOCOL` | `http/protobuf` |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Kong's address, **without** `/v1/traces` (the app adds it), e.g. `http://<kong-host>:<port>/<your-trace-prefix>` |
| `OTEL_SERVICE_NAME` | `<your-team>-overwatch-backend` or `<your-team>-overwatch-frontend` |

If the address is `https` with a private CA, also set `OTEL_EXPORTER_OTLP_CERTIFICATE` to a CA
file mounted in the pod.

## 4. Check it

From the backend pod, send an empty request to the same address. `200` means the path to the
collector works. Replace `<your-backend-deployment>` with the backend's Deployment name, and the
address with the one from step 3 plus `/v1/traces`.

```bash
oc exec deploy/<your-backend-deployment> -- python -c 'import requests; r = requests.post("http://<kong-host>:<port>/<your-trace-prefix>/v1/traces", json={}, timeout=10); print(r.status_code, r.text)'
```

Then use the portal for a minute. If nothing shows in Trace Analytics:

- **App log** (backend or frontend): failed sends are reported there.
- **Collector log:** `oc logs -n <your-namespace> deploy/otel-collector` shows failures to reach
  Data Prepper.
- **Data Prepper's OpenSearch user** needs write access to `otel-v1-apm-*`.
