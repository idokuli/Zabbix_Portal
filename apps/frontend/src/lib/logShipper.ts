// Sends the Next.js server's console output to Data Prepper. Server only: loaded by
// instrumentation.ts when DATA_PREPPER_URL is set. Data Prepper does not read console
// output, so it has to be sent from here; the console keeps working alongside.
import { hostname } from "node:os";
import { format } from "node:util";
import { trace } from "@opentelemetry/api";

const APP_NAME = "overwatch-frontend";
const BATCH_SIZE = 100;
const FLUSH_MS = 1000;
const QUEUE_LIMIT = 10_000;
const SEND_TIMEOUT_MS = 5000;

const LEVELS = { log: "INFO", info: "INFO", warn: "WARN", error: "ERROR" } as const;
type Method = keyof typeof LEVELS;

// Field names match the backend's events: both write to the same index, which
// fixes each field's type from the first event that carries it.
export const toEvent = (method: Method, args: unknown[]): Record<string, string> => {
  const error = args.find((arg): arg is Error => arg instanceof Error);
  const event: Record<string, string> = {
    "@timestamp": new Date().toISOString(),
    app_name: APP_NAME,
    level: LEVELS[method],
    // An Error's stack goes in its own field, so the message stays one line.
    message: format(...args.map((arg) => (arg instanceof Error ? arg.message : arg))),
    logger: "nextjs",
    host: hostname(),
  };
  if (error) {
    event.error_type = error.name;
    event.error_message = error.message;
    event.stack_trace = error.stack ?? "";
  }
  // Set while tracing is on and the line was written during a request.
  const context = trace.getActiveSpan()?.spanContext();
  if (context) {
    event.trace_id = context.traceId;
    event.span_id = context.spanId;
  }
  return event;
};

export const createShipper = (url: string) => {
  const queue: Record<string, string>[] = [];
  let failing = false;
  let sending = false;

  // stderr rather than console, which would feed the failure back into the queue.
  const report = (problem: string, count: number) => {
    if (problem && !failing) {
      process.stderr.write(`Log shipping failed, dropped ${count} event(s): ${problem}\n`);
    } else if (!problem && failing) {
      process.stderr.write("Log shipping recovered.\n");
    }
    failing = problem !== "";
  };

  const send = async (batch: Record<string, string>[]) => {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(batch),
        cache: "no-store",
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
      report(response.ok ? "" : `HTTP ${response.status}`, batch.length);
    } catch (error) {
      report(String(error), batch.length);
    }
    return !failing;
  };

  const flush = async () => {
    if (sending) return;
    sending = true;
    // On a failure, stop and leave the rest queued for the next round.
    let ok = true;
    while (ok && queue.length > 0) {
      ok = await send(queue.splice(0, BATCH_SIZE));
    }
    sending = false;
  };

  // A full queue drops events: logging must never grow without bound or block a request.
  const add = (method: Method, args: unknown[]) => {
    if (queue.length < QUEUE_LIMIT) queue.push(toEvent(method, args));
  };

  return { add, flush };
};

export const startLogShipping = (url: string) => {
  const shipper = createShipper(url);
  for (const method of Object.keys(LEVELS) as Method[]) {
    // biome-ignore lint/suspicious/noConsole: wrapping console is how the server's output is captured
    const original = console[method].bind(console);
    console[method] = (...args: unknown[]) => {
      original(...args);
      shipper.add(method, args);
    };
  }
  // unref: a pending flush must not keep the process from exiting.
  setInterval(shipper.flush, FLUSH_MS).unref();
};
