// Server-side pass-through to the backend's /guest/v1 API. The guest JWT
// lives in an httpOnly cookie (never readable client-side), so browser code
// calls /qr/api/* and this handler attaches the Authorization header. The
// backend guard remains the enforcement point - this adds a credential, not
// authz. Mirrors src/app/pos/api/[...path]/route.ts (AD-4/AD-13, extended to
// the guest realm). No screens call this yet in this story (welcome/session
// PIN use their own auth/start and auth/join routes, which have no session
// token to attach) - later Q-screens (menu, cart, checkout, status) are the
// first callers.
import { NextRequest, NextResponse } from "next/server";
import { apiUrl } from "@/lib/api-url";
import { API_FAILED_MESSAGE } from "@/lib/api-messages";
import { tenantHostHeaders } from "@/lib/tenant-host-headers";
import { GUEST_SESSION_COOKIE } from "@/lib/guest-session";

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

  const token = request.cookies.get(GUEST_SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ error: { code: "unauthorized", message: "A valid guest session is required" } }, { status: 401 });
  }

  const headers: Record<string, string> = { authorization: `Bearer ${token}`, ...tenantHostHeaders(request) };
  const init: RequestInit = { method: request.method, headers, cache: "no-store" };
  if (request.method !== "GET" && request.method !== "HEAD") {
    headers["content-type"] = "application/json";
    init.body = await request.text();
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${url}/guest/v1/${path.join("/")}${request.nextUrl.search}`, init);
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
