/**
 * @jest-environment node
 */
import { ROOT_CONTEXT, SpanKind } from "@opentelemetry/api";
import { SamplingDecision } from "@opentelemetry/sdk-trace-base";
import { createSampler } from "@/lib/tracing";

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
