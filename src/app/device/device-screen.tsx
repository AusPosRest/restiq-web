"use client";

// The /device screen's whole state machine (issue #99): no stored identity ->
// enrolment form; a stored device -> its card. Mirrors pin-pad.tsx's
// fetch/error-shape conventions exactly (this route handler passes the
// backend's own {code, message} error body straight through, unwrapped,
// while this route's own synthesized errors - validation/misconfigured/
// upstream_unreachable - nest under `error`; read either shape).
//
// The read of localStorage is deferred to an effect (not the initial
// useState) so the server-rendered HTML and the client's first hydration
// pass agree on the same "loading" shell - same reason kds-entry.tsx gates
// its own localStorage read behind an always-null first render.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiEndpoint } from "@/lib/direct-api";
import { saveDeviceSecret } from "@/lib/device-secret";
import {
  clearStoredDevice,
  continueTargetFor,
  formatCodeInput,
  getOrCreateFingerprint,
  humanizeStatus,
  humanizeType,
  isCodeComplete,
  readStoredDevice,
  writeStoredDevice,
  type DeviceView,
} from "./device-state";
import { formatDateTime } from "@/lib/datetime";

interface ErrorBody {
  code?: string;
  message?: string;
  error?: { code?: string; message?: string };
}

// Honest, specific copy per restiq-backend error code (src/ops/devices/
// devices.service.ts#enrollWithActor) - no generic "something went wrong"
// when the reason is known.
const ERROR_COPY: Record<string, string> = {
  code_invalid: "That code isn't valid. Check it and try again.",
  code_expired: "This code has expired. Ask for a fresh one.",
  code_already_used: "This code has already been used - each code works once. Generate a new one in the console.",
};

function errorMessage(body: ErrorBody, fallback: string): string {
  const code = body.error?.code ?? body.code;
  if (code && ERROR_COPY[code]) return ERROR_COPY[code];
  return body.error?.message ?? body.message ?? fallback;
}

type ScreenState =
  | { step: "loading" }
  | { step: "enrol"; code: string; label: string; error: string | null }
  | { step: "enrolled"; device: DeviceView; ignoredCode: string | null };

const INITIAL_ENROL_STATE: ScreenState = { step: "enrol", code: "", label: "", error: null };

async function submitEnrol(code: string, label: string): Promise<{ device: DeviceView } | { errorBody: ErrorBody }> {
  const trimmedLabel = label.trim();
  // A thrown fetch (offline, dropped connection) takes the normal error path (#490).
  // restiq-web#608: the app build calls the API itself; enrolment is public, the code is the credential.
  const res = await fetch(apiEndpoint("/device/api/enroll", "/device/v1/enroll"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      code,
      hardwareKeyFingerprint: getOrCreateFingerprint(),
      ...(trimmedLabel ? { label: trimmedLabel } : {}),
    }),
  }).catch(() => null);
  if (!res) return { errorBody: {} };
  const body = (await res.json().catch(() => ({}))) as ErrorBody & { device?: DeviceView; tenantName?: string | null; outletName?: string | null; deviceSecret?: string };
  // restiq-backend#209: kept for the PIN pad, which proves this till with it at sign-in.
  if (res.ok && body.device && body.deviceSecret) saveDeviceSecret(body.device.id, body.deviceSecret);
  if (res.ok && body.device) return { device: { ...body.device, tenantName: body.tenantName ?? null, outletName: body.outletName ?? null } };
  return { errorBody: body };
}

export function DeviceScreen() {
  const router = useRouter();
  const [state, setState] = useState<ScreenState>({ step: "loading" });
  const [pending, setPending] = useState(false);

  useEffect(() => {
    // Deferred, not called synchronously in the effect body
    // (react-hooks/set-state-in-effect) - same convention live-clock.tsx
    // documents, one tick is imperceptible here.
    // A scanned enrolment QR (admin Devices code chip, issue #200) lands here
    // as /device?code=XXX-XXX - prefill it so the operator only taps Enrol.
    const timeout = setTimeout(() => {
      const stored = readStoredDevice();
      const scanned = formatCodeInput(new URLSearchParams(window.location.search).get("code") ?? "");
      // A new code opened on an already-set-up device is not used - say so instead of ignoring it.
      setState(stored ? { step: "enrolled", device: stored, ignoredCode: scanned || null } : { step: "enrol", code: scanned, label: "", error: null });
    }, 0);
    return () => clearTimeout(timeout);
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (state.step !== "enrol" || pending || !isCodeComplete(state.code)) return;
    setPending(true);
    const result = await submitEnrol(state.code, state.label);
    setPending(false);
    if ("device" in result) {
      writeStoredDevice(result.device);
      setState({ step: "enrolled", device: result.device, ignoredCode: null });
      return;
    }
    setState({ ...state, error: errorMessage(result.errorBody, "Enrolment failed. Check your connection and try again.") });
  }

  function handleUnenrol() {
    clearStoredDevice();
    setState(INITIAL_ENROL_STATE);
  }

  function handleContinue(device: DeviceView) {
    const target = continueTargetFor(device);
    if (target.kind === "redirect") router.push(target.path);
  }

  if (state.step === "loading") return null;

  return (
    <main className="flex min-h-screen flex-1">
      <section className="hidden flex-1 flex-col justify-between p-12 lg:flex" aria-hidden="true">
        <p className="font-headline text-5xl font-bold tracking-tight text-primary">NiftyPOS</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          Set this device up as a till, kitchen screen, kiosk or customer display with the one-time code from the owner
          console&apos;s Devices page.
        </p>
      </section>

      <section className="flex flex-1 flex-col justify-center bg-card px-6 py-12 sm:px-16 lg:max-w-[36rem]">
        <div className="mx-auto w-full max-w-sm">
          {state.step === "enrol" ? (
            <EnrolForm state={state} pending={pending} onChange={setState} onSubmit={handleSubmit} />
          ) : (
            <DeviceCard device={state.device} ignoredCode={state.ignoredCode} onContinue={handleContinue} onUnenrol={handleUnenrol} />
          )}
        </div>
      </section>
    </main>
  );
}

function EnrolForm({
  state,
  pending,
  onChange,
  onSubmit,
}: Readonly<{
  state: Extract<ScreenState, { step: "enrol" }>;
  pending: boolean;
  onChange: (state: ScreenState) => void;
  onSubmit: (event: React.FormEvent) => void;
}>) {
  return (
    <form data-testid="device-enrol-form" onSubmit={onSubmit}>
      <h1 className="font-headline text-xl font-semibold text-foreground">Enrol this device</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Enter the one-time code shown on the owner console&apos;s Devices page.
      </p>

      <label htmlFor="device-code" className="mt-6 block text-sm font-medium text-foreground">
        Enrolment code
      </label>
      <input
        id="device-code"
        data-testid="device-code-input"
        type="text"
        inputMode="text"
        autoComplete="off"
        autoCapitalize="characters"
        placeholder="ABC-123"
        maxLength={7}
        value={state.code}
        disabled={pending}
        onChange={(event) => onChange({ ...state, code: formatCodeInput(event.target.value), error: null })}
        className="mt-1 w-full rounded-lg border border-border bg-input px-4 py-3 text-center font-mono text-lg tracking-widest text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
      />

      <label htmlFor="device-label" className="mt-4 block text-sm font-medium text-foreground">
        Device label <span className="font-normal text-muted-foreground">(optional)</span>
      </label>
      <input
        id="device-label"
        data-testid="device-label-input"
        type="text"
        maxLength={100}
        placeholder="e.g. Front Counter 1"
        value={state.label}
        disabled={pending}
        onChange={(event) => onChange({ ...state, label: event.target.value })}
        className="mt-1 w-full rounded-lg border border-border bg-input px-4 py-3 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
      />

      {state.error ? (
        <p role="alert" data-testid="device-enrol-error" className="mt-4 text-sm text-error-soft">
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        data-testid="device-enrol-submit"
        disabled={pending || !isCodeComplete(state.code)}
        className="mt-6 w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
      >
        {pending ? "Enrolling…" : "Enrol"}
      </button>
    </form>
  );
}

function DeviceCard({
  device,
  ignoredCode,
  onContinue,
  onUnenrol,
}: Readonly<{
  device: DeviceView;
  ignoredCode: string | null;
  onContinue: (device: DeviceView) => void;
  onUnenrol: () => void;
}>) {
  const target = continueTargetFor(device);

  return (
    <div data-testid="device-card">
      <h1 className="font-headline text-xl font-semibold text-foreground">This device is set up</h1>
      {ignoredCode ? (
        <p role="status" data-testid="device-code-ignored" className="mt-2 text-sm text-status-warning">
          This device is already {device.label}, so code {ignoredCode} wasn&apos;t used. To set it up as something else, un-enrol it below
          first.
        </p>
      ) : null}

      <div className="mt-6 rounded-lg border border-border bg-background p-5">
        <p data-testid="device-card-label" className="text-lg font-semibold text-foreground">
          {device.label}
        </p>
        <dl className="mt-3 grid grid-cols-2 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Type</dt>
          <dd data-testid="device-card-type" className="text-right text-foreground">
            {humanizeType(device.type)}
          </dd>
          <dt className="text-muted-foreground">Outlet</dt>
          <dd data-testid="device-card-outlet" className="text-right text-foreground">
            {device.outletName ?? (device.outletId ? "Assigned" : "Not yet assigned")}
          </dd>
          <dt className="text-muted-foreground">Enrolled</dt>
          <dd data-testid="device-card-enrolled-at" className="text-right text-foreground">
            {formatDateTime(device.enrolledAt)}
          </dd>
          <dt className="text-muted-foreground">Status</dt>
          <dd data-testid="device-card-status" className="text-right text-foreground">
            {humanizeStatus(device.status)}
          </dd>
        </dl>
      </div>

      {target.kind === "redirect" ? (
        <button
          type="button"
          data-testid="device-continue"
          onClick={() => onContinue(device)}
          className="mt-6 w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Continue
        </button>
      ) : (
        <p data-testid="device-continue-unsupported" className="mt-6 text-sm text-muted-foreground">
          This device type has no web surface yet.
        </p>
      )}

      {/* Kept out of the way: a stray tap on a shop till shouldn't undo its setup. */}
      <details className="mt-6 text-xs text-muted-foreground">
        <summary data-testid="device-unenrol-toggle" className="cursor-pointer">Set this device up as something else</summary>
        <p data-testid="device-unenrol-note" className="mt-2">
          Un-enrolling clears this device&apos;s setup here only. To block it completely, revoke it on the Devices page.
        </p>
        <button
          type="button"
          data-testid="device-unenrol"
          onClick={onUnenrol}
          className="mt-2 max-md:min-h-10 rounded-lg border border-border bg-transparent px-3 py-2 font-medium text-foreground transition-colors hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Un-enrol this device
        </button>
      </details>
    </div>
  );
}
