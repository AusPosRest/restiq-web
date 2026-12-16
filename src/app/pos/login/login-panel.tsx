"use client";

// restiq-web#608: the part of the PIN login page that depends on the address (?next, ?expired,
// ?removed). Read in the browser - page.tsx used to await its server searchParams - so the app
// build can export this page.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { sanitizePosNextPath } from "@/lib/pos-session";
import { PinPad } from "./pin-pad";

export function LoginPanel() {
  const params = useSearchParams();
  return (
    <>
      {params.get("removed") === "1" ? (
        <div
          role="alert"
          data-testid="pos-login-removed-banner"
          className="mb-6 rounded-lg border border-status-warning/40 bg-status-warning/10 px-4 py-3 text-center text-sm text-status-warning"
        >
          <p>This device was removed by the owner. Set it up again with a new code from the owner console&apos;s Devices page.</p>
          <Link
            href="/device"
            data-testid="pos-login-removed-setup"
            className="mt-3 inline-flex min-h-10 items-center justify-center rounded-lg border border-status-warning/40 px-4 font-medium underline"
          >
            Set up this device
          </Link>
        </div>
      ) : params.get("expired") === "1" ? (
        <p
          role="status"
          data-testid="pos-login-expired-banner"
          className="mb-6 rounded-lg border border-status-warning/40 bg-status-warning/10 px-4 py-3 text-center text-sm text-status-warning"
        >
          Session expired. Enter your PIN again to continue.
        </p>
      ) : null}
      <PinPad nextPath={sanitizePosNextPath(params.get("next") ?? undefined)} />
    </>
  );
}
