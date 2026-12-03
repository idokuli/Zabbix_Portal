/**
 * @jest-environment node
 */

import { trace } from "@opentelemetry/api";
import { logger } from "@/lib/logger";
import { createShipper, startLogShipping, toEvent } from "@/lib/logShipper";

const URL = "http://prepper:2021/log/ingest";

const mockFetch = (status = 200) => {
  const fetchMock = jest.fn().mockResolvedValue({ ok: status === 200, status });
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
};

const sentBatches = (fetchMock: jest.Mock) =>
  fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body));

afterEach(() => jest.restoreAllMocks());

describe("toEvent", () => {
  it("fills in placeholders and sets the platform's fields", () => {
    const event = toEvent("warn", ["Backend returned %d for %s", 503, "GET"]);
    expect(event).toMatchObject({
      app_name: "overwatch-frontend",
      level: "WARN",
      message: "Backend returned 503 for GET",
    });
    expect(Date.parse(event["@timestamp"])).not.toBeNaN();
    expect(event.error_type).toBeUndefined();
  });

  it("puts an Error's stack in its own field", () => {
    const event = toEvent("error", ["failed:", new TypeError("fetch failed")]);
    expect(event.message).toBe("failed: fetch failed");
    expect(event.error_type).toBe("TypeError");
    expect(event.stack_trace).toContain("TypeError: fetch failed");
  });
});

describe("trace ids", () => {
  it("adds the active span's ids, and leaves them out when there is none", () => {
    expect(toEvent("log", ["no span"]).trace_id).toBeUndefined();
    const spanContext = { traceId: "a".repeat(32), spanId: "b".repeat(16), traceFlags: 1 };
    jest.spyOn(trace, "getActiveSpan").mockReturnValue(trace.wrapSpanContext(spanContext));
    expect(toEvent("log", ["in a span"])).toMatchObject({
      trace_id: spanContext.traceId,
      span_id: spanContext.spanId,
    });
  });
});

describe("createShipper", () => {
  it("posts queued events as arrays of at most 100", async () => {
    const fetchMock = mockFetch();
    const shipper = createShipper(URL);
    for (let i = 0; i < 150; i += 1) shipper.add("log", [`line ${i}`]);
    await shipper.flush();
    expect(sentBatches(fetchMock).map((b) => b.length)).toEqual([100, 50]);
  });

  it("reports a failure once, keeps the rest, then reports recovery", async () => {
    const stderr = jest.spyOn(process.stderr, "write").mockReturnValue(true);
    const failing = mockFetch(500);
    const shipper = createShipper(URL);
    for (let i = 0; i < 150; i += 1) shipper.add("log", [`line ${i}`]);
    await shipper.flush();
    expect(failing).toHaveBeenCalledTimes(1);
    global.fetch = jest.fn().mockRejectedValue(new Error("refused")) as unknown as typeof fetch;
    shipper.add("log", ["again"]);
    await shipper.flush();
    const working = mockFetch();
    shipper.add("log", ["back"]);
    await shipper.flush();
    expect(working).toHaveBeenCalled();
    expect(stderr.mock.calls.map(([line]) => String(line).split(",")[0])).toEqual([
      "Log shipping failed",
      "Log shipping recovered.\n",
    ]);
  });
});

describe("startLogShipping", () => {
  it("sends what the app logger writes and still prints it", () => {
    jest.useFakeTimers();
    const printed = jest.spyOn(console, "error").mockImplementation(() => {});
    jest.spyOn(console, "warn").mockImplementation(() => {});
    jest.spyOn(console, "info").mockImplementation(() => {});
    jest.spyOn(console, "log").mockImplementation(() => {});
    const fetchMock = mockFetch();
    startLogShipping(URL);
    logger.error("Backend fetch failed: %s %s", "GET", "/hosts");
    jest.advanceTimersByTime(1000);
    expect(printed).toHaveBeenCalledWith("[error] Backend fetch failed: %s %s", "GET", "/hosts");
    expect(sentBatches(fetchMock)[0][0].message).toBe("[error] Backend fetch failed: GET /hosts");
    jest.useRealTimers();
  });
});
