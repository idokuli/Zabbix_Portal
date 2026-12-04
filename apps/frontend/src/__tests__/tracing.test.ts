/**
 * @jest-environment node
 */
import { ROOT_CONTEXT, SpanKind } from "@opentelemetry/api";
import { OTLPTraceExporter as GrpcTraceExporter } from "@opentelemetry/exporter-trace-otlp-grpc";
import { OTLPTraceExporter as HttpTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import { SamplingDecision } from "@opentelemetry/sdk-trace-base";
import { createExporter, createSampler } from "@/lib/tracing";

const decide = (target?: string, ratio = 1) =>
  createSampler(ratio).shouldSample(
    ROOT_CONTEXT,
    "a".repeat(32),
    "GET",
    SpanKind.SERVER,
    target ? { "http.target": target } : {},
    [],
  ).decision;

describe("createSampler", () => {
  it.each(["/api/ping", "/api/health", "/api/health?x=1", "/_next/static/chunk.js"])(
    "skips %s",
    (target) => expect(decide(target)).toBe(SamplingDecision.NOT_RECORD),
  );

  it.each(["/api/hosts", "/api/health-monitors", "/", undefined])("records %s", (target) =>
    expect(decide(target)).toBe(SamplingDecision.RECORD_AND_SAMPLED),
  );

  it("honours the sampling ratio", () => {
    expect(decide("/api/hosts", 0)).toBe(SamplingDecision.NOT_RECORD);
  });
});

describe("createExporter", () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  it.each([
    [undefined, undefined, GrpcTraceExporter],
    ["grpc", undefined, GrpcTraceExporter],
    ["http/protobuf", undefined, HttpTraceExporter],
    ["grpc", "http/protobuf", HttpTraceExporter],
    ["http/json", undefined, GrpcTraceExporter],
  ])("protocol %s, traces protocol %s", async (general, traces, expected) => {
    process.env.OTEL_EXPORTER_OTLP_PROTOCOL = general ?? "";
    process.env.OTEL_EXPORTER_OTLP_TRACES_PROTOCOL = traces ?? "";
    const exporter = createExporter();
    expect(exporter).toBeInstanceOf(expected);
    await exporter.shutdown();
  });
});
