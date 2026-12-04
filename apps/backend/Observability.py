"""Ship backend logs and traces to OpenSearch through Data Prepper.

Each signal is off unless its environment variable is set, so local runs are unchanged:

  DATA_PREPPER_URL             logs: an HTTP POST of a JSON array
  OTEL_EXPORTER_OTLP_ENDPOINT  traces: OTLP over gRPC, or over plain HTTP with
                               OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf

Data Prepper does not read console output, so the logs have to be sent from here.
Console logging keeps working alongside.
"""

import http.client
import json
import logging
import os
import queue
import socket
import sys
import threading
import traceback
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

from dotenv import load_dotenv
from fastapi import FastAPI
from opentelemetry import trace
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
from opentelemetry.exporter.otlp.proto.http.trace_exporter import (
    OTLPSpanExporter as OTLPHttpSpanExporter,
)
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from opentelemetry.instrumentation.psycopg2 import Psycopg2Instrumentor
from opentelemetry.instrumentation.requests import RequestsInstrumentor
from opentelemetry.instrumentation.urllib import URLLibInstrumentor
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor, SpanExporter

APP_NAME = "overwatch-backend"
_BATCH_SIZE = 100
_FLUSH_SECONDS = 1.0
_QUEUE_LIMIT = 10_000
_SEND_TIMEOUT_SECONDS = 5
# Passed through logger calls as `extra=`. status and duration_ms must stay numbers:
# an OpenSearch index fixes each field's type and rejects events that disagree.
_HTTP_FIELDS = ("method", "route", "path", "status", "duration_ms")
_LEVEL_NAMES = {"WARNING": "WARN", "CRITICAL": "ERROR"}


def to_event(record: logging.LogRecord) -> dict[str, Any]:
    """Turn a log record into the flat event shape the OpenSearch platform expects."""
    event: dict[str, Any] = {
        "@timestamp": datetime.fromtimestamp(record.created, UTC).isoformat(),
        "app_name": APP_NAME,
        "level": _LEVEL_NAMES.get(record.levelname, record.levelname),
        "message": record.getMessage(),
        "logger": record.name,
        "host": socket.gethostname(),
    }
    for field in _HTTP_FIELDS:
        value = getattr(record, field, None)
        if value is not None:
            event[field] = value
    if record.exc_info and record.exc_info[0]:
        event["error_type"] = record.exc_info[0].__name__
        event["error_message"] = str(record.exc_info[1])
        event["stack_trace"] = "".join(traceback.format_exception(*record.exc_info))
    context = trace.get_current_span().get_span_context()
    if context.is_valid:
        event["trace_id"] = format(context.trace_id, "032x")
        event["span_id"] = format(context.span_id, "016x")
    return event


class DataPrepperHandler(logging.Handler):
    """Queue log records and POST them in batches from a background thread.

    Logging must never slow down or crash a request, so a full queue or an
    unreachable Data Prepper drops events instead of blocking.
    """

    def __init__(self, url: str) -> None:
        super().__init__()
        parts = urlsplit(url)
        if parts.scheme not in ("http", "https") or not parts.hostname:
            raise ValueError(f"DATA_PREPPER_URL must be an http(s) URL, got {url!r}")
        self._connection_class = (
            http.client.HTTPSConnection if parts.scheme == "https" else http.client.HTTPConnection
        )
        self._host = parts.hostname
        self._port = parts.port
        self._path = parts.path or "/"
        self._queue: queue.Queue[dict[str, Any]] = queue.Queue(maxsize=_QUEUE_LIMIT)
        self._stop = threading.Event()
        self._failing = False
        self.dropped = 0
        self._thread = threading.Thread(target=self._run, daemon=True, name="log-shipper")
        self._thread.start()

    def emit(self, record: logging.LogRecord) -> None:
        try:
            self._queue.put_nowait(to_event(record))
        except queue.Full:
            self.dropped += 1
        except Exception:
            self.handleError(record)

    def close(self) -> None:
        """Send what is still queued; logging.shutdown() calls this at exit."""
        self._stop.set()
        self._thread.join(timeout=_SEND_TIMEOUT_SECONDS)
        super().close()

    def _run(self) -> None:
        while not self._stop.wait(_FLUSH_SECONDS):
            self._drain()
        self._drain()

    def _drain(self) -> None:
        while batch := self._next_batch():
            if not self._send(batch):
                return  # leave the rest queued for the next round

    def _next_batch(self) -> list[dict[str, Any]]:
        batch: list[dict[str, Any]] = []
        while len(batch) < _BATCH_SIZE and not self._queue.empty():
            batch.append(self._queue.get_nowait())
        return batch

    def _send(self, batch: list[dict[str, Any]]) -> bool:
        # http.client rather than urllib/requests: those are traced, and shipping
        # logs must not create spans of its own.
        connection = self._connection_class(self._host, self._port, timeout=_SEND_TIMEOUT_SECONDS)
        try:
            connection.request(
                "POST",
                self._path,
                body=json.dumps(batch, default=str).encode(),
                headers={"Content-Type": "application/json"},
            )
            status = connection.getresponse().status
            problem = "" if status == 200 else f"HTTP {status}"
        except (OSError, http.client.HTTPException) as exc:
            problem = str(exc)
        finally:
            connection.close()
        self._report(problem, len(batch))
        return not problem

    def _report(self, problem: str, count: int) -> None:
        """Write to stderr only when shipping starts or stops failing. Not through
        `logging`, which would feed the failure back into this handler."""
        if problem and not self._failing:
            sys.stderr.write(f"Log shipping failed, dropped {count} event(s): {problem}\n")
        elif not problem and self._failing:
            sys.stderr.write("Log shipping recovered.\n")
        self._failing = bool(problem)


def _setup_log_shipping(url: str) -> None:
    root = logging.getLogger()
    if any(isinstance(h, DataPrepperHandler) for h in root.handlers):
        return
    handler = DataPrepperHandler(url)
    root.addHandler(handler)
    # uvicorn's logger does not propagate to root; it carries unhandled exceptions.
    logging.getLogger("uvicorn").addHandler(handler)


def configure_logging() -> None:
    """Set up console logging and, if configured, log shipping.

    api/managers.py calls this before creating the Zabbix managers: they connect, and
    log, as they are created.
    """
    # The managers load .env themselves, but only once they are being created.
    load_dotenv(Path(__file__).with_name(".env"), override=False)
    level = os.getenv("LOG_LEVEL", "INFO").upper()
    # Must come before the shipping handler: basicConfig() does nothing, and the
    # console goes silent, if the root logger already has a handler.
    logging.basicConfig(
        level=getattr(logging, level, logging.INFO),
        format="%(asctime)s %(levelname)-8s %(name)s: %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )
    log_url = os.getenv("DATA_PREPPER_URL")
    if log_url:
        _setup_log_shipping(log_url)


def _span_exporter() -> SpanExporter:
    """gRPC unless HTTP is asked for: gRPC needs HTTP/2 on every hop to the receiver."""
    protocol = (
        os.getenv("OTEL_EXPORTER_OTLP_TRACES_PROTOCOL")
        or os.getenv("OTEL_EXPORTER_OTLP_PROTOCOL")
        or "grpc"
    )
    if protocol == "http/protobuf":
        return OTLPHttpSpanExporter()
    if protocol != "grpc":
        logging.getLogger(__name__).warning("Unknown OTLP protocol %r, using grpc", protocol)
    return OTLPSpanExporter()


def _setup_tracing(app: FastAPI) -> None:
    # Resource.create() reads OTEL_SERVICE_NAME and OTEL_RESOURCE_ATTRIBUTES; the
    # exporter and sampler read their own standard OTEL_* variables.
    provider = TracerProvider(resource=Resource.create())
    provider.add_span_processor(BatchSpanProcessor(_span_exporter()))
    trace.set_tracer_provider(provider)
    # Anchored so that only the probe endpoint is skipped, not paths containing "health".
    # One span per request: the per-message "http send"/"receive" spans only add noise.
    FastAPIInstrumentor.instrument_app(
        app, excluded_urls="/health$", exclude_spans=["receive", "send"]
    )
    Psycopg2Instrumentor().instrument()
    URLLibInstrumentor().instrument()  # zabbix_utils talks to Zabbix through urllib
    RequestsInstrumentor().instrument()


def setup_observability(app: FastAPI) -> None:
    """Turn on tracing if configured. Call once, before the app starts."""
    if os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT"):
        _setup_tracing(app)
