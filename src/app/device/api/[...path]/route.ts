// Server-side pass-through to the backend's public /device/v1 API. Unlike
// pos/api, admin/api, and qr/api, this attaches no Authorization header -
// there is no session cookie for a browser tab that hasn't enrolled yet, and
// restiq-backend's /device/v1/enroll is public by construction (the one-time
// code is the only credential a device presents). This route exists purely
// so browser code never needs NEXT_PUBLIC_API_URL directly and every realm
// keeps the same same-origin-fetch shape. Mirrors src/app/qr/api/[...path]/
// route.ts and src/app/pos/api/[...path]/route.ts minus the cookie/token step.
import { NextRequest, NextResponse } from "next/server";
import { apiUrl } from "@/lib/api-url";
import { API_FAILED_MESSAGE } from "@/lib/api-messages";
import { clientIpHeaders } from "@/lib/client-ip-headers";

const SEGMENT = /^[a-z0-9_-]+$/i;

async function forward(request: NextRequest, params: Promise<{ path: string[] }>): Promise<NextResponse> {
  const { path } = await params;
  if (!path.length || !path.every((segment) => SEGMENT.test(segment))) {
    return NextResponse.json({ error: { code: "not_found", message: "Unknown API path" } }, { status: 404 });
  }

  const url = apiUrl();
  if (!url) {
    return NextResponse.json({ error: { code: "misconfigured", message: "NEXT_PUBLIC_API_URL is not set" } }, { status: 500 });
  }

  // restiq-backend#209 (SE-32): enrolment attempts are limited per browser address - without this every
  // browser shared this server's one bucket, so ten bad codes from anyone blocked all enrolments.
  const headers: Record<string, string> = { ...clientIpHeaders(request) };
  const init: RequestInit = { method: request.method, headers, cache: "no-store" };
  if (request.method !== "GET" && request.method !== "HEAD") {
    headers["content-type"] = "application/json";
    init.body = await request.text();
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${url}/device/v1/${path.join("/")}${request.nextUrl.search}`, init);
  } catch {
    return NextResponse.json({ error: { code: "upstream_unreachable", message: API_FAILED_MESSAGE } }, { status: 502 });
  }

  if (upstream.status === 204) return new NextResponse(null, { status: 204 });

  const body: unknown = await upstream.json().catch(() => null);
  return NextResponse.json(body ?? { error: { code: "error", message: "Unexpected API response" } }, { status: upstream.status });
}

export function GET(request: NextRequest, ctx: { params: Promise<{ path: string[] }> }): Promise<NextResponse> {
  return forward(request, ctx.params);
}
export function POST(request: NextRequest, ctx: { params: Promise<{ path: string[] }> }): Promise<NextResponse> {
  return forward(request, ctx.params);
}
export function PATCH(request: NextRequest, ctx: { params: Promise<{ path: string[] }> }): Promise<NextResponse> {
  return forward(request, ctx.params);
}
export function PUT(request: NextRequest, ctx: { params: Promise<{ path: string[] }> }): Promise<NextResponse> {
  return forward(request, ctx.params);
}
export function DELETE(request: NextRequest, ctx: { params: Promise<{ path: string[] }> }): Promise<NextResponse> {
  return forward(request, ctx.params);
}
