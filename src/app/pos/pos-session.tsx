"use client";

// restiq-web#608: who is signed in on this till or kitchen display - the staff member and outlet
// from the sign-in response - for every screen under /pos and /kds. Pages used to read the
// pos_staff cookie themselves on the server; the app build has no server, so they read this.
//
// Hosted build: the layout reads the cookie and passes it in, and the PIN pad sets it after
// sign-in (the layout above the PIN pad is not rendered again on the way to the first screen).
// Nothing is stored and the token never reaches the browser.
//
// App build: the session, token included, is in localStorage (src/lib/pos-stored-session.ts).
// There is no src/proxy.ts in front of a static export, so this provider is also the guard: the
// same decidePosRoute rules, applied in the browser.
import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { DIRECT_API, withoutTrailingSlash } from "@/lib/direct-api";
import { decidePosRoute, POS_LOGIN_PATH, type PosStaffDisplay } from "@/lib/pos-session";
import { forgetLastLoaded, parseStoredPosSession, readStoredPosSessionRaw, saveStoredPosSession, subscribeStoredPosSession } from "@/lib/pos-stored-session";

/** A successful sign-in. `token` is only in the API's own answer (app build); the hosted route keeps it in the cookie. */
export type PosSignIn = PosStaffDisplay & { token?: string };

interface PosSessionValue {
  session: PosStaffDisplay | null;
  signIn: (result: PosSignIn) => void;
}

// A default instead of a throw: a screen rendered on its own (unit tests) is simply signed out.
const PosSessionContext = createContext<PosSessionValue>({ session: null, signIn: () => undefined });

export function usePosSession(): PosStaffDisplay | null {
  return useContext(PosSessionContext).session;
}

/** For the PIN pad: records who just signed in. */
export function usePosSignIn(): (result: PosSignIn) => void {
  return useContext(PosSessionContext).signIn;
}

type ProviderProps = Readonly<{ initial: PosStaffDisplay | null; children: React.ReactNode }>;

export function PosSessionProvider(props: ProviderProps) {
  return DIRECT_API ? <StoredSessionProvider>{props.children}</StoredSessionProvider> : <CookieSessionProvider {...props} />;
}

function CookieSessionProvider({ initial, children }: ProviderProps) {
  const [signedIn, setSignedIn] = useState<PosStaffDisplay | null>(null);
  const value = useMemo<PosSessionValue>(
    () => ({ session: signedIn ?? initial, signIn: ({ staff, outlet }) => setSignedIn({ staff, outlet }) }),
    [signedIn, initial],
  );
  return <PosSessionContext.Provider value={value}>{children}</PosSessionContext.Provider>;
}

function signInStored({ staff, outlet, token }: PosSignIn): void {
  // No token means the API did not sign anyone in; the guard below then keeps the PIN pad up.
  if (token) saveStoredPosSession({ staff, outlet, token });
}

function StoredSessionProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const router = useRouter();
  const pathname = withoutTrailingSlash(usePathname() ?? "");
  // undefined until hydrated: the exported HTML is the same for every device, so it cannot know.
  const raw = useSyncExternalStore(subscribeStoredPosSession, readStoredPosSessionRaw, () => undefined);
  const stored = useMemo(() => parseStoredPosSession(raw ?? null), [raw]);
  const token = stored?.token;
  // While hydrating there is no token yet, so only the PIN pad renders - nothing else flashes or fetches.
  const allowed = decidePosRoute(pathname, "", token).allow;
  const allowedPath = useRef<string | null>(null);

  useEffect(() => {
    if (raw === undefined) return;
    const decision = decidePosRoute(pathname, window.location.search, token);
    if (decision.allow) {
      allowedPath.current = pathname;
      return;
    }
    forgetLastLoaded(); // restiq-web#610: an expired session leaves nothing to look at
    // Signed out while on this screen (Sign out, Lock, another tab): the plain PIN pad, as the hosted
    // sign-out gives. Arriving signed out or expired: the PIN pad with the way back, as src/proxy.ts gives.
    router.replace(allowedPath.current === pathname ? POS_LOGIN_PATH : decision.redirectTo);
  }, [raw, pathname, token, router]);

  const value = useMemo<PosSessionValue>(
    () => ({ session: stored ? { staff: stored.staff, outlet: stored.outlet } : null, signIn: signInStored }),
    [stored],
  );
  return <PosSessionContext.Provider value={value}>{allowed ? children : null}</PosSessionContext.Provider>;
}
