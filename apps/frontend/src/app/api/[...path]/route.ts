import { type NextRequest, NextResponse } from "next/server";
import { TOKEN_COOKIE } from "@/lib/auth";
import { logger } from "@/lib/logger";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:6769";

const proxy = async (request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) => {
  const { path } = await params;
  const url = `${BACKEND_URL}/${path.join("/")}${request.nextUrl.search}`;

  const isBodyless = request.method === "GET" || request.method === "HEAD";
  const body = isBodyless ? undefined : await request.arrayBuffer();

  const skipped = ["host", "connection", "transfer-encoding"];
  // With tracing on, the call below gets its own trace headers (lib/tracing.ts). Copied
  // ones would take their place, and the backend would not link to this request's span.
  if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT) skipped.push("traceparent", "tracestate");

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    if (!skipped.includes(key.toLowerCase())) {
      headers.set(key, value);
    }
  });

  if (!headers.get("authorization")) {
    const cookieToken = request.cookies.get(TOKEN_COOKIE)?.value;
    if (cookieToken) {
      headers.set("authorization", `Bearer ${cookieToken}`);
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: request.method,
      headers,
      body: body && body.byteLength > 0 ? body : undefined,
      cache: "no-store",
    });
  } catch (err) {
    logger.error("Backend fetch failed: %s %s →", request.method, url, err);
    return NextResponse.json({ detail: "Backend unavailable" }, { status: 503 });
  }

  if (response.status >= 500) {
    logger.error("Backend returned %d for %s %s", response.status, request.method, url);
  }

  const responseHeaders = new Headers();
  response.headers.forEach((value, key) => {
    if (!["transfer-encoding", "connection"].includes(key.toLowerCase())) {
      responseHeaders.set(key, value);
    }
  });

  return new NextResponse(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders,
  });
};

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const DELETE = proxy;
export const PATCH = proxy;
