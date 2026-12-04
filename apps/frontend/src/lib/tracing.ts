// Traces the Next.js server and sends the spans over OTLP: gRPC by default, or plain HTTP
// with OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf.
// Server only: loaded by instrumentation.ts when OTEL_EXPORTER_OTLP_ENDPOINT is set.
// Next.js creates a span per request itself once a provider is registered; the undici
// instrumentation adds the calls to the backend and passes the trace on to it.
import { DiagConsoleLogger, DiagLogLevel, diag } from "@opentelemetry/api";
import { OTLPTraceExporter as GrpcTraceExporter } from "@opentelemetry/exporter-trace-otlp-grpc";
import { OTLPTraceExporter as HttpTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import { registerInstrumentations } from "@opentelemetry/instrumentation";
import { UndiciInstrumentation } from "@opentelemetry/instrumentation-undici";
import { defaultResource, detectResources, envDetector } from "@opentelemetry/resources";
import {
  BatchSpanProcessor,
  ParentBasedSampler,
  type Sampler,
  SamplingDecision,
  TraceIdRatioBasedSampler,
} from "@opentelemetry/sdk-trace-base";
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";

// Probes, status polling and static files: constant noise with nothing to learn from.
const IGNORED_PATHS = /^\/(api\/(ping|health)(\?|$)|_next\/)/;

export const createSampler = (ratio: number): Sampler => {
  const sampled = new TraceIdRatioBasedSampler(ratio);
  const root: Sampler = {
    shouldSample: (context, traceId, _name, _kind, attributes) =>
      IGNORED_PATHS.test(String(attributes["http.target"] ?? ""))
        ? { decision: SamplingDecision.NOT_RECORD }
        : sampled.shouldSample(context, traceId),
    toString: () => "SkipProbes",
  };
  // Anything inside a request follows the decision made for the request itself.
  return new ParentBasedSampler({ root });
};

// gRPC needs HTTP/2 on every hop to the receiver; http/protobuf passes ordinary proxies.
export const createExporter = () => {
  const protocol =
    process.env.OTEL_EXPORTER_OTLP_TRACES_PROTOCOL ||
    process.env.OTEL_EXPORTER_OTLP_PROTOCOL ||
    "grpc";
  if (protocol === "http/protobuf") return new HttpTraceExporter();
  if (protocol !== "grpc") diag.warn(`Unknown OTLP protocol "${protocol}", using grpc`);
  return new GrpcTraceExporter();
};

export const startTracing = () => {
  // Without a logger a failed export is silent: a wrong address looks like no traffic.
  diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.WARN);
  // The undici instrumentation records outgoing calls; Next's own fetch span would double them.
  process.env.NEXT_OTEL_FETCH_DISABLED = "1";
  const logUrl = process.env.DATA_PREPPER_URL;
  const logOrigin = logUrl ? new URL(logUrl).origin : "";
  // The exporter reads the standard OTEL_* variables, and so does envDetector
  // (OTEL_SERVICE_NAME, OTEL_RESOURCE_ATTRIBUTES).
  const provider = new NodeTracerProvider({
    resource: defaultResource().merge(detectResources({ detectors: [envDetector] })),
    sampler: createSampler(Number(process.env.OTEL_TRACES_SAMPLER_ARG ?? 1)),
    spanProcessors: [new BatchSpanProcessor(createExporter())],
  });
  provider.register();
  registerInstrumentations({
    tracerProvider: provider,
    instrumentations: [
      // Shipping logs must not create spans of its own.
      new UndiciInstrumentation({ ignoreRequestHook: (request) => request.origin === logOrigin }),
    ],
  });
};
