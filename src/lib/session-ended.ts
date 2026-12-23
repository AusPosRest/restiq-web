// restiq-web#371: when a session is over - expired, revoked by the owner, signed out elsewhere -
// the browser goes to that console's sign-in page, with the page to come back to and the
// "session expired" notice. Called from the one place each console makes its requests (posApi,
// kdsApi, adminApi, opsApi), so every screen and poll gets it. Before this the kitchen display
// said "Reconnecting" forever and the consoles showed "couldn't be loaded".
//
// A device the owner removed is the same, except the API says 401 "device_revoked" and the sign-in
// page gets removed=1, so it says the device was removed and where to set it up again (#389). The
// PIN sign-in itself answers 403 for that code, which is not a session ending and does not navigate.
//
// A session ends in two ways the caller can see:
//  - the API answers 401 with one of the auth guards' two codes. Other 401s (a wrong manager PIN,
//    a wrong password, a bad handoff code) are not the session ending and must sign nobody out;
//  - the cookie itself has expired, so src/proxy.ts redirects the request to the sign-in page and
//    fetch follows it: a 200 full of HTML, which the callers used to read as an empty answer.
//
// restiq-web#608: the app build (static export, no proxy) only ever sees the first way. Its pages
// are folders ("/pos/login/"), so paths are compared without the last slash and the sign-in address
// is written with it - the Android app's asset loader, like some static hosts, has nothing at "/pos/login".
import { DIRECT_API, withoutTrailingSlash } from "./direct-api";
import { forgetLastLoaded } from "./pos-stored-session";

const SESSION_ENDED_CODES = new Set(["unauthorized", "session_revoked", "device_revoked"]);

export const SESSION_ENDED_MESSAGE = "This session has ended - sign in again";

/** True when it sent the browser to sign-in: the caller should stop and not use the response. */
export function leaveIfSessionEnded(res: Pick<Response, "status" | "redirected" | "url">, body: unknown, loginPath: string): boolean {
  if (typeof window === "undefined") return false;
  const code = (body as { error?: { code?: unknown } } | null)?.error?.code;
  const refused = res.status === 401 && typeof code === "string" && SESSION_ENDED_CODES.has(code);
  const sentToSignIn = res.redirected && new URL(res.url, window.location.href).pathname === loginPath;
  if (!refused && !sentToSignIn) return false;
  forgetLastLoaded(); // restiq-web#610
  const { search } = window.location;
  const pathname = withoutTrailingSlash(window.location.pathname);
  if (pathname === loginPath) return false;
  const notice = refused && code === "device_revoked" ? "removed=1" : "expired=1";
  // A full navigation, on purpose: this runs outside React (no router), and nothing held in memory should outlive the session.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`${loginPath}${DIRECT_API ? "/" : ""}?next=${encodeURIComponent(pathname + search)}&${notice}`);
  return true;
}
