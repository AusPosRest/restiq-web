// Server-side pass-through to the backend's /ops/v1 API. The ops JWT lives in
// an httpOnly cookie (never readable client-side), so browser code calls
// /ops/api/* and this handler attaches the Authorization header. The backend
// guard remains the enforcement point - this adds a credential, not authz.
import { NextRequest, NextResponse } from "next/server";
import { apiUrl } from "@/lib/api-url";
import { API_FAILED_MESSAGE } from "@/lib/api-messages";
import { OPS_SESSION_COOKIE } from "@/lib/ops-session";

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

  const token = request.cookies.get(OPS_SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ error: { code: "unauthorized", message: "A valid operator session is required" } }, { status: 401 });
  }

  const headers: Record<string, string> = { authorization: `Bearer ${token}` };
  const init: RequestInit = { method: request.method, headers, cache: "no-store" };
  if (request.method !== "GET" && request.method !== "HEAD") {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.startsWith("multipart/form-data")) {
      // Publishing an agreement uploads a PDF: forward the original content-type (its boundary is
      // part of the value) and the raw bytes - decoding as text would corrupt the file.
      headers["content-type"] = contentType;
      init.body = await request.arrayBuffer();
    } else {
      headers["content-type"] = "application/json";
      init.body = await request.text();
    }
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${url}/ops/v1/${path.join("/")}${request.nextUrl.search}`, init);
  } catch {
    return NextResponse.json({ error: { code: "upstream_unreachable", message: API_FAILED_MESSAGE } }, { status: 502 });
  }

  if (upstream.status === 204) return new NextResponse(null, { status: 204 });

  // An agreement's PDF is raw bytes, not a JSON envelope: pass it through with its type, inline
  // filename and no-sniff intact so the browser's own viewer can show it.
  const upstreamType = upstream.headers.get("content-type") ?? "";
  if (!upstreamType.includes("application/json")) {
    const responseHeaders: Record<string, string> = { "content-type": upstreamType || "application/octet-stream", "x-content-type-options": "nosniff", "cache-control": "private, no-store" };
    const disposition = upstream.headers.get("content-disposition");
    if (disposition) responseHeaders["content-disposition"] = disposition;
    return new NextResponse(await upstream.arrayBuffer(), { status: upstream.status, headers: responseHeaders });
  }

  const body: unknown = await upstream.json().catch(() => null);
  return NextResponse.json(body ?? { error: { code: "error", message: "Unexpected API response" } }, { status: upstream.status });
}

export function GET(request: NextRequest, ctx: { params: Promise<{ path: string[] }> }): Promise<NextResponse> {
  return forward(request, ctx.params);
}
export function POST(request: NextRequest, ctx: { params: Promise<{ path: string[] }> }): Promise<NextResponse> {
  return forward(request, ctx.params);
}
export function PUT(request: NextRequest, ctx: { params: Promise<{ path: string[] }> }): Promise<NextResponse> {
  return forward(request, ctx.params);
}
export function PATCH(request: NextRequest, ctx: { params: Promise<{ path: string[] }> }): Promise<NextResponse> {
  return forward(request, ctx.params);
}
export function DELETE(request: NextRequest, ctx: { params: Promise<{ path: string[] }> }): Promise<NextResponse> {
  return forward(request, ctx.params);
}
