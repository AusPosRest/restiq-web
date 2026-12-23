// restiq-web#608: one codebase, two builds. In the hosted build the browser calls this site's own
// routes (/pos/api, /kds/api, /device/api, /pos/auth) and the session sits in an httpOnly cookie.
// The app build (`pnpm build:app`, bundled inside the Android app) is a static export with no
// server behind it, so the browser calls the API itself with a bearer token. Next inlines both
// values at build time, so each build carries only its own branch.
export const DIRECT_API = process.env.NEXT_PUBLIC_DIRECT_API === "1";
export const DIRECT_API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

/** Where a browser request goes: this site's own route (hosted build) or the API itself (app build). */
export function apiEndpoint(hostedPath: string, apiPath: string): string {
  return DIRECT_API ? `${DIRECT_API_URL}${apiPath}` : hostedPath;
}

/** The app build is exported with trailingSlash ("/pos/login/"); path checks compare without it. */
export function withoutTrailingSlash(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
}
