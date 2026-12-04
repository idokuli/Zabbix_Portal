"""Tests for log and trace shipping (Observability.py)."""

import json
import logging
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from unittest.mock import patch

import Observability
import pytest


def _record(level: int = logging.INFO, exc_info=None, **extra) -> logging.LogRecord:
    record = logging.LogRecord("test", level, __file__, 1, "hello %s", ("world",), exc_info)
    record.__dict__.update(extra)
    return record


@pytest.fixture
def prepper():
    """A local stand-in for Data Prepper that records every request body."""
    received: list[tuple[str, list]] = []
    answer = {"status": 200}

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            body = self.rfile.read(int(self.headers["Content-Length"]))
            received.append((self.path, json.loads(body)))
            self.send_response(answer["status"])
            self.end_headers()

        def log_message(self, *args):
            """Keep the test output quiet."""

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/log/ingest"
    yield url, received, answer
    server.shutdown()


def test_event_has_the_required_fields():
    event = Observability.to_event(_record(logging.WARNING))
    assert event["app_name"] == "overwatch-backend"
    assert event["level"] == "WARN"
    assert event["message"] == "hello world"
    assert event["@timestamp"].endswith("+00:00")
    assert "trace_id" not in event


def test_event_keeps_http_numbers_as_numbers_and_skips_none():
    event = Observability.to_event(_record(status=503, duration_ms=12.5, route=None))
    assert event["status"] == 503
    assert event["duration_ms"] == 12.5
    assert "route" not in event


def test_event_describes_an_exception():
    try:
        raise KeyError("missing")
    except KeyError:
        event = Observability.to_event(_record(logging.ERROR, exc_info=sys.exc_info()))
    assert event["error_type"] == "KeyError"
    assert "missing" in event["error_message"]
    assert "Traceback" in event["stack_trace"]


def test_handler_posts_queued_events_as_one_array(prepper):
    url, received, _ = prepper
    handler = Observability.DataPrepperHandler(url)
    handler.emit(_record())
    handler.emit(_record())
    handler.close()
    assert [path for path, _ in received] == ["/log/ingest"]
    assert [e["message"] for e in received[0][1]] == ["hello world", "hello world"]


def test_handler_reports_failure_once_then_recovery(prepper, capsys):
    url, _, answer = prepper
    handler = Observability.DataPrepperHandler(url)
    answer["status"] = 500
    assert handler._send([{"message": "a"}]) is False
    assert handler._send([{"message": "b"}]) is False
    answer["status"] = 200
    assert handler._send([{"message": "c"}]) is True
    handler.close()
    err = capsys.readouterr().err
    assert err.count("Log shipping failed") == 1
    assert "recovered" in err


def test_handler_survives_unreachable_data_prepper(capsys):
    handler = Observability.DataPrepperHandler("http://127.0.0.1:1/log/ingest")
    handler.emit(_record())
    handler.close()
    assert "Log shipping failed" in capsys.readouterr().err


def test_handler_drops_instead_of_blocking_when_full():
    with patch.object(Observability, "_QUEUE_LIMIT", 1):
        handler = Observability.DataPrepperHandler("http://127.0.0.1:1/log/ingest")
    handler.emit(_record())
    handler.emit(_record())
    assert handler.dropped == 1
    handler.close()


def test_handler_rejects_a_non_http_url():
    with pytest.raises(ValueError, match="DATA_PREPPER_URL"):
        Observability.DataPrepperHandler("file:///tmp/x")


def test_setup_does_nothing_without_configuration(monkeypatch):
    monkeypatch.setenv("DATA_PREPPER_URL", "")
    monkeypatch.setenv("OTEL_EXPORTER_OTLP_ENDPOINT", "")
    with (
        patch.object(Observability, "_setup_log_shipping") as logs,
        patch.object(Observability, "_setup_tracing") as traces,
    ):
        Observability.configure_logging()
        Observability.setup_observability(object())  # type: ignore[arg-type]
    logs.assert_not_called()
    traces.assert_not_called()


def test_log_shipping_attaches_once_to_root_and_uvicorn(monkeypatch):
    monkeypatch.setenv("DATA_PREPPER_URL", "http://127.0.0.1:1/log/ingest")
    loggers = [logging.getLogger(), logging.getLogger("uvicorn")]
    before = [list(lg.handlers) for lg in loggers]
    try:
        Observability.configure_logging()
        Observability.configure_logging()
        for lg, old in zip(loggers, before, strict=True):
            new = [h for h in lg.handlers if h not in old]
            assert [type(h) for h in new] == [Observability.DataPrepperHandler]
    finally:
        for lg, old in zip(loggers, before, strict=True):
            for handler in [h for h in lg.handlers if h not in old]:
                lg.removeHandler(handler)
                handler.close()


def test_tracing_instruments_the_app_and_clients(monkeypatch):
    monkeypatch.setenv("OTEL_EXPORTER_OTLP_ENDPOINT", "http://127.0.0.1:1")
    app = object()
    names = [
        "TracerProvider",
        "BatchSpanProcessor",
        "OTLPSpanExporter",
        "FastAPIInstrumentor",
        "Psycopg2Instrumentor",
        "URLLibInstrumentor",
        "RequestsInstrumentor",
    ]
    mocks = {name: patch.object(Observability, name).start() for name in names}
    set_provider = patch.object(Observability.trace, "set_tracer_provider").start()
    try:
        Observability.setup_observability(app)  # type: ignore[arg-type]
    finally:
        patch.stopall()
    set_provider.assert_called_once()
    mocks["FastAPIInstrumentor"].instrument_app.assert_called_once_with(
        app, excluded_urls="/health$", exclude_spans=["receive", "send"]
    )
    for name in ("Psycopg2Instrumentor", "URLLibInstrumentor", "RequestsInstrumentor"):
        mocks[name].return_value.instrument.assert_called_once()


@pytest.mark.parametrize(
    ("general", "traces", "expected"),
    [
        (None, None, "OTLPSpanExporter"),
        ("grpc", None, "OTLPSpanExporter"),
        ("http/protobuf", None, "OTLPHttpSpanExporter"),
        ("grpc", "http/protobuf", "OTLPHttpSpanExporter"),
        ("http/json", None, "OTLPSpanExporter"),
    ],
)
def test_exporter_follows_the_protocol_setting(monkeypatch, general, traces, expected):
    for name, value in (
        ("OTEL_EXPORTER_OTLP_PROTOCOL", general),
        ("OTEL_EXPORTER_OTLP_TRACES_PROTOCOL", traces),
    ):
        monkeypatch.setenv(name, value or "")
    with (
        patch.object(Observability, "OTLPSpanExporter") as grpc_exporter,
        patch.object(Observability, "OTLPHttpSpanExporter") as http_exporter,
    ):
        Observability._span_exporter()
    chosen = {"OTLPSpanExporter": grpc_exporter, "OTLPHttpSpanExporter": http_exporter}
    for name, mock in chosen.items():
        assert mock.called is (name == expected)


def test_crashed_request_is_logged_with_status_500(caplog):
    import Zabbix_Main
    from fastapi.testclient import TestClient

    def boom():
        raise RuntimeError("boom")

    Zabbix_Main.app.add_api_route("/_test_boom", boom)
    try:
        with caplog.at_level(logging.INFO, logger="Zabbix_Main"):
            response = TestClient(Zabbix_Main.app, raise_server_exceptions=False).get("/_test_boom")
    finally:
        Zabbix_Main.app.router.routes.pop()
    assert response.status_code == 500
    record = next(r for r in caplog.records if getattr(r, "status", None) == 500)
    assert record.levelno == logging.ERROR
    assert record.route == "/_test_boom"
