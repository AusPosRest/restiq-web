// The qr_ordering-disabled state (SPEC Constraints, EXPERIENCE.md "The
// unavailable outlet") - a warm page, never an error tone, never the menu.
// Reused when the outlet/table can't be found - no menu leak, no raw error
// screen. The real availability endpoint (GET /guest/v1/outlets/:id/
// availability) returns only `{ available, reason }` - no outlet display
// name - so unlike the pre-reconciliation guess, this never had a name to
// show in the first place.
// CU-21: a table staff already have an order on gets its own line - the diner
// learns it here, not after filling a cart.
// Issue #555: when the backend can't be reached (bad signal) the guest gets a
// retry instead of being told ordering is off.
export function UnavailableView({ tableBusy = false, unreachable = false }: Readonly<{ tableBusy?: boolean; unreachable?: boolean }>) {
  if (unreachable) {
    return (
      <main data-testid="qr-unreachable" className="flex min-h-screen flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <h1 className="font-headline text-xl font-semibold text-foreground">Couldn&apos;t reach the restaurant</h1>
        <p className="mt-4 max-w-sm text-base text-muted-foreground">Check your signal and try again.</p>
        {/* A plain link to this same page: a full reload re-runs the server-side availability check, no client JS needed. */}
        <a
          href=""
          data-testid="qr-entry-retry"
          className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-6 py-3 text-base font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
        >
          Try again
        </a>
      </main>
    );
  }
  if (tableBusy) {
    return (
      <main data-testid="qr-table-busy" className="flex min-h-screen flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <h1 className="font-headline text-xl font-semibold text-foreground">This table already has an order</h1>
        <p className="mt-4 max-w-sm text-base text-muted-foreground">Our staff are looking after this table - please ask your server to add anything you&apos;d like.</p>
      </main>
    );
  }
  return (
    <main
      data-testid="qr-unavailable"
      className="flex min-h-screen flex-1 flex-col items-center justify-center px-6 py-12 text-center"
    >
      <h1 className="font-headline text-xl font-semibold text-foreground">This restaurant</h1>
      <p className="mt-4 max-w-sm text-base text-muted-foreground">
        Ordering at the table isn&apos;t available right now - please order with our staff.
      </p>
    </main>
  );
}
