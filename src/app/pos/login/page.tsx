import { Suspense } from "react";
import { headers } from "next/headers";
import { DIRECT_API } from "@/lib/direct-api";
import { fetchTenantByHost, hostOf } from "@/lib/tenant-by-host";
import { LiveClock } from "./live-clock";
import { LoginPanel } from "./login-panel";

// P1 PIN Login - full-screen, outside the post-login (shell) shell. Left pane
// mirrors the design's brand/clock panel; the mocked Online/Printer status
// chips carry a "(demo)" tooltip per EXPERIENCE.md's no-fake-telemetry rule
// (this prototype has no real connectivity or printer signal behind them).
export default async function PosLoginPage() {
  // D14: at a restaurant's own address the till names the restaurant. restiq-web#608: the app
  // build has no server and no restaurant address - the PIN pad names the restaurant from the
  // till's enrolment instead.
  const tenant = DIRECT_API ? null : await fetchTenantByHost(hostOf(await headers()));

  return (
    <main className="flex min-h-screen flex-1">
      <section className="hidden flex-1 flex-col justify-between p-12 lg:flex" aria-hidden="true">
        {/* The mocked Online / Printer Ready pills are gone: they showed "ready" with no printer set up. */}
        <span />

        <div>
          <p className="font-headline text-5xl font-bold tracking-tight text-primary">NiftyPOS</p>
          {tenant ? (
            <p data-testid="pos-login-tenant" className="font-headline mt-2 text-2xl font-semibold">
              {tenant.displayName}
            </p>
          ) : null}
          <div className="mt-8">
            <LiveClock />
          </div>
        </div>

        <span />
      </section>

      <section className="flex flex-1 flex-col justify-center bg-card px-6 py-12 sm:px-16 lg:max-w-[36rem]">
        <div className="mx-auto w-full max-w-sm">
          {/* Suspense: LoginPanel and PinPad read useSearchParams (?next=, ?device=&tenant=),
              which Next requires a boundary around - mirrors kds's page.tsx. */}
          <Suspense>
            <LoginPanel />
          </Suspense>
        </div>
      </section>
    </main>
  );
}
