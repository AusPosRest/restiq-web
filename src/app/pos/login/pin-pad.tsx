"use client";

// P1 PIN Login (CAP-1) - full-screen numeric keypad, auto-submitting at 4
// digits (the design's keypad grid has no explicit confirm key). Handles the
// three states pin-login-state.ts defines: entering a PIN, choosing an
// outlet (only when the tenant has more than one - SPEC constraint), and a
// live lockout countdown after 5 wrong attempts (SPEC CAP-1 success signal).
// EXPERIENCE.md's Accessibility Floor also asks for physical-keyboard entry
// even though the target device is touch-only, so digit keys and Backspace
// work alongside the on-screen buttons.
//
// Verified against restiq-backend's real feature/44-pos-auth-clock contract
// (src/pos/auth/lockout.ts, auth.service.ts, read directly): a wrong PIN
// returns just `{code, message}` - no attemptsRemaining - and a lockout
// returns `{code: "locked_out", message}` with no lockedUntil timestamp
// either. restiq-backend#171 moved the lock onto the till / address and
// added `retryAfterSeconds` to the 429, so the countdown runs to the real
// end of the window; 30s is only the fallback for an older API.
import { Delete } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { TILL_NOT_LINKED_MESSAGE } from "@/lib/api-messages";
import { apiEndpoint, DIRECT_API } from "@/lib/direct-api";
import { getDeviceSecret } from "@/lib/device-secret";
import { usePosSignIn, type PosSignIn } from "../pos-session";
import { clearTerminalBinding, getTabDeviceId, getTerminalBinding, saveTabDeviceId, saveTerminalBinding, type TerminalBinding } from "../terminal-binding";
import {
  appendDigit,
  backspacePin,
  INITIAL_PIN_STATE,
  PIN_LENGTH,
  secondsRemaining,
  type OutletSummary,
  type PinScreenState,
  type StaffSummary,
} from "./pin-login-state";

const DIGIT_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "backspace"] as const;
// Fallback when the 429 carries no retryAfterSeconds (an API before restiq-backend#171).
const LOCKOUT_MS = 30_000;

interface ErrorBody {
  code?: string;
  message?: string;
  // Our own route handler's synthesized errors (validation/misconfigured/
  // upstream_unreachable) nest under `error`; the backend's own errors,
  // passed through untouched, don't. Read either shape.
  error?: { code?: string; message?: string; retryAfterSeconds?: number };
}

function errorMessage(body: ErrorBody, fallback: string): string {
  return body.error?.message ?? body.message ?? fallback;
}

interface AuthenticatedBody {
  status: "authenticated";
  staff: StaffSummary;
  outlet: OutletSummary;
  /** restiq-web#608: only in the API's own answer (app build). The hosted route keeps it in the httpOnly cookie. */
  token?: string;
}

interface SelectOutletBody {
  status: "select_outlet";
  pendingToken: string;
  staff: StaffSummary;
  outlets: OutletSummary[];
}

type LoginOkBody = AuthenticatedBody | SelectOutletBody;

type SubmitResult =
  | { kind: "success"; session: PosSignIn | null }
  | { kind: "outlet_selection"; pendingToken: string; staff: StaffSummary; outlets: OutletSummary[] }
  | { kind: "invalid"; message: string }
  | { kind: "locked"; lockedUntil: string }
  | { kind: "failure"; message: string };

async function postJson(path: string, body: unknown): Promise<SubmitResult> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return { kind: "failure", message: "Sign-in failed. Check your connection and try again." };
  }

  if (res.ok) {
    const data = (await res.json().catch(() => null)) as LoginOkBody | null;
    if (data?.status === "select_outlet") {
      return { kind: "outlet_selection", pendingToken: data.pendingToken, staff: data.staff, outlets: data.outlets };
    }
    return { kind: "success", session: data?.status === "authenticated" ? data : null };
  }

  if (res.status === 429) {
    const lockBody = (await res.json().catch(() => ({}))) as ErrorBody;
    const retryAfterMs = (lockBody.error?.retryAfterSeconds ?? LOCKOUT_MS / 1000) * 1000;
    // Computed here (a plain module-level function, not inside the
    // component) rather than in the click-handler chain that consumes it -
    // React's purity rule disallows calling Date.now() from a component's
    // render-associated functions, even ones only ever invoked from an
    // event handler.
    return { kind: "locked", lockedUntil: new Date(Date.now() + retryAfterMs).toISOString() };
  }
  const errBody = (await res.json().catch(() => ({}))) as ErrorBody;
  if (res.status === 401) {
    // The API's "Incorrect tenant or PIN" is deliberately vague; on a bound till it is simply a wrong PIN.
    return { kind: "invalid", message: "Wrong PIN. Try again." };
  }
  return { kind: "failure", message: errorMessage(errBody, "Sign-in failed. Check your connection and try again.") };
}

function submitPin(pin: string, tenantId: string | undefined): Promise<SubmitResult> {
  // restiq-backend#171: an enrolled till gets its own wrong-PIN allowance.
  const deviceId = getTabDeviceId() ?? undefined;
  // restiq-backend#209: the secret from enrolment proves this really is that till.
  const deviceSecret = deviceId ? getDeviceSecret(deviceId) : null;
  // restiq-web#608: the hosted route falls back to POS_TENANT_ID or the restaurant's address. The app
  // build has neither - the API needs the tenant, and only this till's enrolment knows it.
  if (DIRECT_API && !tenantId) return Promise.resolve({ kind: "failure", message: TILL_NOT_LINKED_MESSAGE });
  return postJson(apiEndpoint("/pos/auth/login", "/pos/v1/auth/login"), { pin, ...(tenantId ? { tenantId } : {}), ...(deviceId ? { deviceId } : {}), ...(deviceSecret ? { deviceSecret } : {}) });
}

function submitOutletSelection(pendingToken: string, outletId: string): Promise<SubmitResult> {
  return postJson(apiEndpoint("/pos/auth/select-outlet", "/pos/v1/auth/select-outlet"), { pendingToken, outletId });
}

const subscribeNoop = () => () => {};

export function PinPad({ nextPath }: { nextPath: string }) {
  const deviceNoun = nextPath.startsWith("/kds") ? "kitchen display" : "till";
  const router = useRouter();
  const signIn = usePosSignIn();
  const searchParams = useSearchParams();
  const [state, setState] = useState<PinScreenState>(INITIAL_PIN_STATE);
  const [pending, setPending] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const [rebound, setRebound] = useState(false);
  const [confirmingRebind, setConfirmingRebind] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // ?device=&tenant= (set by the admin Devices table's/landing page's "Open
  // POS" link - issue #150) takes priority the moment it's present, and gets
  // persisted below so a later reload with no query string still finds it -
  // computed directly during render (mirrors kds-entry.tsx's
  // getSavedStationId call) rather than mirrored into state, so there's no
  // synchronous setState-in-effect for React's linter to flag.
  const queryTenantId = searchParams.get("tenant");
  const queryDeviceId = searchParams.get("device");
  const queryOutletId = searchParams.get("outlet") ?? undefined;
  const queryTenantName = searchParams.get("name") ?? undefined;
  // SE-21: the saved binding lives in localStorage, which the server render
  // can't see - read it only after hydration so the first client render
  // matches the server HTML (React error #418 otherwise).
  const hydrated = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const binding: TerminalBinding | null = rebound
    ? null
    : queryTenantId && queryDeviceId
      ? { tenantId: queryTenantId, deviceId: queryDeviceId, ...(queryTenantName ? { tenantName: queryTenantName } : {}), ...(queryOutletId ? { outletId: queryOutletId } : {}) }
      : hydrated
        ? getTerminalBinding()
        : null;

  useEffect(() => {
    if (!queryTenantId || !queryDeviceId) return;
    saveTerminalBinding({ tenantId: queryTenantId, deviceId: queryDeviceId, ...(queryTenantName ? { tenantName: queryTenantName } : {}), ...(queryOutletId ? { outletId: queryOutletId } : {}) });
    // This tab's own identity for print/terminal routing and the heartbeat (issue #210).
    saveTabDeviceId(queryDeviceId);
  }, [queryTenantId, queryDeviceId, queryTenantName, queryOutletId]);

  function rebind() {
    clearTerminalBinding();
    setRebound(true);
  }

  // Live lockout countdown, timed off this tab's own clock from the moment
  // the 429 arrived, for the API's retryAfterSeconds (see file header) -
  // ticks every second and clears the lock as
  // soon as real elapsed time says it has expired.
  useEffect(() => {
    if (state.step !== "locked") return;
    const lockedUntil = state.lockedUntil;
    const tick = () => {
      const secs = secondsRemaining(lockedUntil, Date.now());
      if (secs <= 0) setState(INITIAL_PIN_STATE);
      else setRemaining(secs);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [state]);

  function handleResult(result: SubmitResult) {
    if (result.kind === "success") {
      // restiq-web#608: the screens read who is signed in from the session context, not a cookie.
      if (result.session) signIn(result.session);
      router.replace(nextPath);
      return;
    }
    if (result.kind === "outlet_selection") {
      // A till enrolled to one outlet signs in there - no chooser, no chance of picking the wrong outlet.
      const own = binding?.outletId;
      if (own && result.outlets.some((outlet) => outlet.id === own)) {
        void attemptOutletSelection(result.pendingToken, own);
        return;
      }
      setState({ step: "choosing-outlet", pendingToken: result.pendingToken, staff: result.staff, outlets: result.outlets });
      return;
    }
    if (result.kind === "locked") {
      setState({ step: "locked", lockedUntil: result.lockedUntil });
      return;
    }
    setState({ step: "entering-pin", pin: "", error: result.message });
  }

  async function attemptLogin(pin: string) {
    setPending(true);
    const result = await submitPin(pin, binding?.tenantId);
    setPending(false);
    handleResult(result);
  }

  async function attemptOutletSelection(pendingToken: string, outletId: string) {
    setPending(true);
    const result = await submitOutletSelection(pendingToken, outletId);
    setPending(false);
    handleResult(result);
  }

  function pressDigit(digit: string) {
    if (state.step !== "entering-pin" || pending) return;
    const pin = appendDigit(state.pin, digit);
    setState({ step: "entering-pin", pin, error: null });
    if (pin.length === PIN_LENGTH) void attemptLogin(pin);
  }

  function pressBackspace() {
    if (state.step !== "entering-pin" || pending) return;
    setState({ step: "entering-pin", pin: backspacePin(state.pin), error: null });
  }

  function pickOutlet(outletId: string) {
    if (state.step !== "choosing-outlet" || pending) return;
    void attemptOutletSelection(state.pendingToken, outletId);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key >= "0" && event.key <= "9") pressDigit(event.key);
    else if (event.key === "Backspace") pressBackspace();
  }

  const pin = state.step === "entering-pin" ? state.pin : "";

  return (
    <div
      ref={containerRef}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      data-testid="pos-pin-pad"
      className="mx-auto flex w-full max-w-sm flex-col items-center outline-none"
    >
      {state.step === "choosing-outlet" ? (
        <OutletPicker outlets={state.outlets} pending={pending} onPick={pickOutlet} />
      ) : state.step === "locked" ? (
        <LockedPanel remaining={remaining} />
      ) : (
        <>
          <h1 className="font-headline text-xl font-semibold text-foreground">Enter PIN to Unlock</h1>

          <div className="mt-6 flex gap-4" data-testid="pos-pin-dots">
            {Array.from({ length: PIN_LENGTH }).map((_, index) => (
              <span
                key={index}
                data-testid={`pos-pin-dot-${index}`}
                className={`size-3.5 rounded-full border border-primary ${index < pin.length ? "bg-primary" : "bg-transparent"}`}
              />
            ))}
          </div>

          {state.error ? (
            <p role="alert" data-testid="pos-pin-error" className="mt-4 text-sm text-error-soft">
              {state.error}
            </p>
          ) : (
            <p className="mt-4 text-sm text-transparent" aria-hidden="true">
              placeholder
            </p>
          )}

          <div className="mt-6 grid grid-cols-3 gap-3">
            {DIGIT_KEYS.map((key, index) =>
              key === "" ? (
                <span key={`blank-${index}`} aria-hidden="true" />
              ) : key === "backspace" ? (
                <button
                  key="backspace"
                  type="button"
                  data-testid="pos-pin-backspace"
                  aria-label="Backspace"
                  disabled={pending}
                  onClick={pressBackspace}
                  className="flex size-16 items-center justify-center rounded-lg bg-card text-lg font-semibold text-foreground transition-colors hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <Delete className="size-5" aria-hidden="true" />
                </button>
              ) : (
                <button
                  key={key}
                  type="button"
                  data-testid={`pos-pin-digit-${key}`}
                  disabled={pending}
                  onClick={() => pressDigit(key)}
                  className="flex size-16 items-center justify-center rounded-lg bg-card text-2xl font-semibold text-foreground transition-colors hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  {key}
                </button>
              ),
            )}
          </div>

          <p className="mt-8 text-sm text-muted-foreground">Signing in clocks you in.</p>
          <p className="mt-1 text-xs text-muted-foreground">10 wrong PINs locks this terminal for up to 15 minutes</p>
        </>
      )}

      {binding ? (
        <div className="mt-6 flex flex-col items-center gap-1">
          <p data-testid="pos-terminal-binding" className="text-xs text-muted-foreground">
            {/* PE-21: a kitchen display signs in through this same PIN pad. */}
            {binding.tenantName ? `This ${deviceNoun} belongs to ${binding.tenantName}` : `This ${deviceNoun} is linked to a restaurant`}
          </p>
          {/* restiq-web#473: one stray tap must not unlink the till - ask first. */}
          {confirmingRebind ? (
            <div role="alert" className="mt-2 flex flex-col items-center gap-2 text-center">
              <p className="text-xs text-foreground">
                Unlink this {deviceNoun}
                {binding.tenantName ? ` from ${binding.tenantName}` : ""}? You will need the enrolment code to link it again.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button type="button" size="sm" variant="destructive" data-testid="pin-pad-reenrol-confirm" onClick={rebind}>
                  Unlink this {deviceNoun}
                </Button>
                <Button type="button" size="sm" variant="secondary" autoFocus data-testid="pin-pad-reenrol-cancel" onClick={() => setConfirmingRebind(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              data-testid="pos-rebind"
              onClick={() => setConfirmingRebind(true)}
              className="inline-flex max-md:min-h-10 items-center text-xs font-medium text-primary underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Not this restaurant? Re-enrol
            </button>
          )}
        </div>
      ) : DIRECT_API && hydrated ? (
        // restiq-web#608: an app-build till with no enrolment cannot sign anyone in - show the way to set it up.
        <Link
          href="/device"
          data-testid="pos-setup-device"
          className="mt-6 inline-flex min-h-10 items-center text-sm font-medium text-primary underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Set up this device
        </Link>
      ) : null}
    </div>
  );
}

function OutletPicker({
  outlets,
  pending,
  onPick,
}: Readonly<{ outlets: OutletSummary[]; pending: boolean; onPick: (outletId: string) => void }>) {
  return (
    <div data-testid="pos-outlet-picker" className="w-full">
      <h1 className="font-headline text-xl font-semibold text-foreground">Choose your outlet</h1>
      <p className="mt-1 text-sm text-muted-foreground">You&apos;re signed in at more than one location.</p>
      <div className="mt-6 flex flex-col gap-3">
        {outlets.map((outlet) => (
          <button
            key={outlet.id}
            type="button"
            data-testid={`pos-outlet-${outlet.id}`}
            disabled={pending}
            onClick={() => onPick(outlet.id)}
            className="rounded-lg border border-border bg-card px-4 py-4 text-left text-base font-medium text-foreground transition-colors hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            {outlet.name}
          </button>
        ))}
      </div>
    </div>
  );
}

function LockedPanel({ remaining }: Readonly<{ remaining: number }>) {
  return (
    <div data-testid="pos-pin-locked" className="flex flex-col items-center text-center">
      <h1 className="font-headline text-xl font-semibold text-foreground">Terminal locked</h1>
      <p className="mt-2 text-sm text-muted-foreground">Too many incorrect attempts.</p>
      <p className="mt-6 font-headline text-4xl font-bold tabular-nums text-primary" data-testid="pos-pin-lockout-countdown">
        {remaining >= 60 ? `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}` : `${remaining}s`}
      </p>
      <p className="mt-2 text-xs text-muted-foreground">Try again shortly</p>
    </div>
  );
}
