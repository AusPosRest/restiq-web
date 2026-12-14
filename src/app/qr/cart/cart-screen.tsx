"use client";

// Q5 Table Order (CAP-3): the session's shared cart grouped by guest, each
// group carrying a GuestChip + subtotal, with the combined total large in
// the sticky bottom area (DESIGN.md/screens.md). The signed-in guest's own
// lines are the only ones with a quantity stepper/remove - everyone else's
// render read-only text, so a 403 from editing another guest's line is never
// reachable from this UI at all (a friend's phone simply has no button to
// press), matching CAP-3's success criterion.
//
// "Place order" (CAP-4, issue #77): posts the real `POST /guest/v1/orders`
// (restiq-backend PR #79, read directly - src/guest/orders/orders.{dtos,
// service}.ts) through the existing /qr/api pass-through. There is no Q6
// Checkout or Q7 Order Status route on this branch yet (separate stories),
// so success swaps Q5 for a small, un-numbered confirmation state rather
// than navigating into either - order id, "Sent to the kitchen", and a
// per-guest line summary straight from the real `PlacedOrderView`, plus a
// "Track your order" link to the conventional `/qr/status` path (see
// STATUS_ROUTE below).
import { Minus, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { GuestApiError } from "../api-client";
import { fetchMenuCurrency } from "../guest-currency";
import { KioskPay } from "../kiosk/kiosk-pay";
import { endKioskSession, isKioskTab } from "../kiosk-session";
import {
  fetchCart,
  placeOrder,
  removeCartLine,
  updateCartLineQuantity,
  type CartLineView,
  type PlacedOrderView,
  type TableCartView,
} from "./cart-api";
import { formatMinor, groupPlacedOrderLinesByGuest, isCartEmpty } from "./cart-state";
import { CART_POLL_MS, useCartPoll } from "./use-cart-poll";

// Conventional route for Q3 Menu Browse (CAP-2, issue #67 - built
// concurrently by a sibling story, not yet merged as of this build). No
// route exists to link to yet, so this is the documented guess rather than a
// dead link: `/qr/menu` is the flat, session-gated path decideGuestRoute
// already anticipates (src/lib/guest-session.ts's own test literal uses this
// exact path as its "future gated path" example). See
// wiki/features/qr-self-order.md for the reconciliation note once #67 lands.
const MENU_ROUTE = "/qr/menu";

// Q7 Order Status (story 6, issue #82) now has a real, merged route at this
// exact flat, session-gated path - see src/app/qr/status/. The guess this
// comment used to document (before that story landed) matched, so no
// reconciliation was needed.
const STATUS_ROUTE = "/qr/status";

// Q6 Checkout (CAP-5, issue #84) - the other of this story's two entry
// points (the other is status-screen.tsx's per-order "Request bill"). The
// just-placed order's id is already in hand from PlacedOrderView, so this
// confirmation can link straight to its bill.
const CHECKOUT_ROUTE = "/qr/checkout";

// tablePin: issue #508 - the PIN is shown once at start, so late joiners need it here too.
export function CartScreen({ myGuestId, tablePin }: Readonly<{ myGuestId: string; tablePin?: string }>) {
  const poll = useCartPoll();
  const [placedOrder, setPlacedOrder] = useState<PlacedOrderView | null>(null);
  // The cart's currency at the moment of placing - the emptied cart that
  // polls afterwards no longer carries the tenant's (issue #220).
  const [placedCurrency, setPlacedCurrency] = useState("INR");
  // Set when this guest's own "Place order" tap raced another guest's and
  // lost - the backend's real response for that race is 400 `empty_cart`
  // (the cart the loser tried to place had already been consumed by the
  // winner's transaction), which converges here rather than reading as a
  // generic failure (EXPERIENCE.md "Concurrent placement").
  const [placedElsewhere, setPlacedElsewhere] = useState(false);
  // Set only when placing itself 410s (the session closed between page load
  // and the tap) - the ongoing cart poll would eventually reach the same
  // state, but there's no reason to wait for the next tick.
  const [sessionEndedByPlacement, setSessionEndedByPlacement] = useState(false);
  // Issue #531: a poll that empties a cart which held this guest's lines means another guest sent it -
  // unless the empty cart is this phone's own remove/decrement response. Only this guest's own lines
  // count: nobody else can remove them, while another guest removing their own last line also empties the cart.
  const [prevData, setPrevData] = useState(poll.data);
  const [ownUpdate, setOwnUpdate] = useState<TableCartView | null>(null);
  if (poll.data !== prevData) {
    setPrevData(poll.data);
    const hadMine = prevData?.guests.some((guest) => guest.guestId === myGuestId && guest.lines.length > 0);
    if (hadMine && poll.data && isCartEmpty(poll.data) && poll.data !== ownUpdate) setPlacedElsewhere(true);
  }

  if (placedOrder) return <PlacedConfirmation order={placedOrder} currency={placedCurrency} />;
  if (placedElsewhere) return <OrderPlacedElsewhere />;
  if (poll.sessionClosed || sessionEndedByPlacement) return <SessionEndedPanel />;
  if (poll.loading) return <LoadingSkeleton />;
  if (poll.failed || !poll.data) {
    return <ErrorPanel onRetry={poll.retry} />;
  }

  return (
    <CartLoaded
      cart={poll.data}
      myGuestId={myGuestId}
      tablePin={tablePin}
      stale={poll.stale}
      onUpdate={(next) => {
        setOwnUpdate(next);
        poll.applyUpdate(next);
      }}
      onPlaced={(order) => {
        setPlacedCurrency(poll.data?.currency ?? "INR");
        setPlacedOrder(order);
      }}
      onPlacedElsewhere={() => setPlacedElsewhere(true)}
      onSessionEnded={() => setSessionEndedByPlacement(true)}
    />
  );
}

/** Fetched once, and only while the cart is empty - a cart with lines carries the right currency itself. */
function useMenuCurrency(enabled: boolean): string | null {
  const [currency, setCurrency] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled || currency) return;
    let cancelled = false;
    void fetchMenuCurrency().then((value) => {
      if (!cancelled) setCurrency(value);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, currency]);
  return currency;
}

function CartLoaded({
  cart,
  myGuestId,
  tablePin,
  stale,
  onUpdate,
  onPlaced,
  onPlacedElsewhere,
  onSessionEnded,
}: Readonly<{
  cart: TableCartView;
  myGuestId: string;
  tablePin?: string;
  stale: boolean;
  onUpdate: (next: TableCartView) => void;
  onPlaced: (order: PlacedOrderView) => void;
  onPlacedElsewhere: () => void;
  onSessionEnded: () => void;
}>) {
  const [busyLineId, setBusyLineId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);
  // Issue #530: "Place order" sends the whole table's cart, so ask first when it holds someone else's items.
  const [confirmOpen, setConfirmOpen] = useState(false);

  function runMutation(lineId: string, request: Promise<TableCartView>) {
    setActionError(null);
    setBusyLineId(lineId);
    request
      .then(onUpdate)
      .catch((error: unknown) => setActionError(error instanceof GuestApiError ? error.message : "Couldn't update your order."))
      .finally(() => setBusyLineId(null));
  }

  function decrement(line: CartLineView) {
    runMutation(line.id, line.quantity <= 1 ? removeCartLine(line.id) : updateCartLineQuantity(line.id, line.quantity - 1));
  }

  function increment(line: CartLineView) {
    runMutation(line.id, updateCartLineQuantity(line.id, line.quantity + 1));
  }

  function remove(line: CartLineView) {
    runMutation(line.id, removeCartLine(line.id));
  }

  async function handlePlaceOrder() {
    setConfirmOpen(false);
    setPlaceError(null);
    setPlacing(true);
    try {
      const order = await placeOrder();
      onPlaced(order);
      return;
    } catch (error) {
      if (error instanceof GuestApiError) {
        if (error.status === 410) {
          onSessionEnded();
          return;
        }
        if (error.code === "empty_cart") {
          // The only way this UI can reach `empty_cart` is a race: the CTA
          // is disabled whenever the locally-known cart is empty, so a
          // non-empty cart that 400s this way means another guest's place
          // already consumed it first. Re-fetch to confirm convergence
          // (EXPERIENCE.md "Concurrent placement": no error shown for the
          // race) rather than trusting the error alone.
          const fresh = await fetchCart().catch(() => null);
          if (fresh) {
            onUpdate(fresh);
            if (isCartEmpty(fresh)) {
              onPlacedElsewhere();
              return;
            }
          }
          setPlaceError("Couldn't place the order - please try again.");
          setPlacing(false);
          return;
        }
        // no_price and any other real error code: the backend's own
        // message, passed through untouched (same convention as the PIN
        // errors in welcome-flow.tsx).
        setPlaceError(error.message);
        setPlacing(false);
        return;
      }
      setPlaceError("Couldn't place the order - please try again.");
      setPlacing(false);
    }
  }

  const empty = isCartEmpty(cart);
  // Issue #403: an empty cart's currency is the backend's INR fallback - the menu knows the tenant's.
  const menuCurrency = useMenuCurrency(empty);
  const currency = empty ? (menuCurrency ?? cart.currency) : cart.currency;
  const guestsWithLines = cart.guests.filter((guest) => guest.lines.length > 0);
  const otherNames = guestsWithLines.filter((guest) => guest.guestId !== myGuestId).map((guest) => guest.guestName);
  const mineHasLines = guestsWithLines.some((guest) => guest.guestId === myGuestId);
  const forWhom = [...otherNames, ...(mineHasLines ? ["you"] : [])];
  const forWhomText = forWhom.length > 1 ? `${forWhom.slice(0, -1).join(", ")} and ${forWhom[forWhom.length - 1]}` : forWhom.join("");
  const itemCount = guestsWithLines.reduce((sum, guest) => sum + guest.lines.reduce((n, line) => n + line.quantity, 0), 0);

  return (
    <main data-testid="cart-screen" className="flex min-h-screen flex-1 flex-col px-6 pb-40 pt-8">
      {/* CU-22: a way back to the menu without the phone's back button. */}
      <div className="mb-3 flex items-center justify-between gap-4">
        <Link href={MENU_ROUTE} data-testid="cart-add-more" className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
          ← Add more items
        </Link>
        {/* Issue #509: status and the bill stay reachable after the one-time confirmation. */}
        <Link href={STATUS_ROUTE} data-testid="guest-my-orders-link" className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
          My orders
        </Link>
      </div>
      <h1 className="font-headline text-2xl font-semibold text-foreground">{isKioskTab() ? "Your order" : "Your table's order"}</h1>
      {tablePin && !isKioskTab() ? (
        <p data-testid="cart-table-pin" className="mt-1 text-sm text-muted-foreground">
          Table PIN <span className="font-semibold tracking-widest text-foreground">{tablePin}</span> - share it so others at your table can join
        </p>
      ) : null}

      {stale ? (
        <p data-testid="cart-stale-note" className="mt-2 text-xs text-muted-foreground">
          Showing the last update - reconnecting…
        </p>
      ) : null}

      {actionError ? (
        <p role="alert" data-testid="cart-action-error" className="mt-4 text-sm text-error-soft">
          {actionError}
        </p>
      ) : null}

      <div className="mt-6 flex flex-col gap-4" role="region" aria-live="polite" aria-label="Shared table cart">
        {empty ? (
          <EmptyState />
        ) : (
          cart.guests
            .filter((guest) => guest.lines.length > 0)
            .map((guest) => (
              <GuestGroup
                key={guest.guestId}
                guest={guest}
                currency={currency}
                own={guest.guestId === myGuestId}
                kiosk={isKioskTab()}
                busyLineId={busyLineId}
                onIncrement={increment}
                onDecrement={decrement}
                onRemove={remove}
              />
            ))
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 border-t border-border bg-background/95 p-4 backdrop-blur">
        {placeError ? (
          <p role="alert" data-testid="cart-place-order-error" className="mb-2 text-sm text-error-soft">
            {placeError}
          </p>
        ) : null}
        <div className="flex items-baseline justify-between">
          <span className="text-sm font-medium text-muted-foreground">{isKioskTab() ? "Total" : "Table total"}</span>
          <span data-testid="cart-total" className="font-headline text-2xl font-bold tabular-nums text-foreground">
            {formatMinor(cart.totalMinor, currency)}
          </span>
        </div>
        {/* PE-24: no surprise on the bill - Indian GST is added on top, Australian GST is already in the price. */}
        <p data-testid="cart-tax-note" className="text-right text-xs text-muted-foreground">
          {currency === "AUD" ? "Prices include GST" : "Plus applicable taxes, shown on your bill"}
        </p>
        <button
          type="button"
          data-testid="cart-place-order"
          disabled={empty || placing}
          aria-disabled={empty || placing}
          onClick={() => (otherNames.length > 0 ? setConfirmOpen(true) : void handlePlaceOrder())}
          className="mt-3 w-full rounded-xl bg-primary px-4 py-4 text-base font-semibold text-primary-foreground transition-opacity disabled:opacity-50"
        >
          {placing ? "Placing order…" : "Place order"}
        </button>
      </div>

      <Dialog.Root open={confirmOpen} onOpenChange={setConfirmOpen}>
        {/* No Portal: a portal would render outside the .qr-theme wrapper and lose the guest theme. */}
        <>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
          <Dialog.Content
            data-testid="cart-place-confirm"
            className="fixed inset-x-4 top-1/2 z-50 mx-auto max-w-sm -translate-y-1/2 rounded-xl border border-border bg-background p-6 text-foreground shadow-xl"
          >
            <Dialog.Title className="font-headline text-lg font-semibold">
              Send {itemCount} {itemCount === 1 ? "item" : "items"} for {forWhomText} to the kitchen?
            </Dialog.Title>
            <Dialog.Description className="mt-2 text-sm text-muted-foreground">This sends everyone&apos;s items, not just yours.</Dialog.Description>
            <div className="mt-5 flex gap-3">
              <Dialog.Close asChild>
                <button
                  type="button"
                  data-testid="cart-place-confirm-cancel"
                  className="min-h-11 flex-1 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                >
                  Not yet
                </button>
              </Dialog.Close>
              <button
                type="button"
                data-testid="cart-place-confirm-send"
                onClick={() => void handlePlaceOrder()}
                className="min-h-11 flex-1 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
              >
                Send order
              </button>
            </div>
          </Dialog.Content>
        </>
      </Dialog.Root>
    </main>
  );
}

function GuestGroup({
  guest,
  currency,
  own,
  kiosk = false,
  busyLineId,
  onIncrement,
  onDecrement,
  onRemove,
}: Readonly<{
  guest: TableCartView["guests"][number];
  currency: string;
  own: boolean;
  /** PE-29: a kiosk has one customer and no table - no "who added this" chip. */
  kiosk?: boolean;
  busyLineId: string | null;
  onIncrement: (line: CartLineView) => void;
  onDecrement: (line: CartLineView) => void;
  onRemove: (line: CartLineView) => void;
}>) {
  return (
    <section data-testid={`cart-guest-${guest.guestId}`} className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        {kiosk ? <span /> : <GuestChip name={guest.guestName} mine={own} />}
        <span data-testid={`cart-guest-subtotal-${guest.guestId}`} className="text-sm font-semibold tabular-nums text-foreground">
          {formatMinor(guest.subtotalMinor, currency)}
        </span>
      </div>
      <ul className="mt-3 flex flex-col gap-3">
        {guest.lines.map((line) => (
          <CartLineRow
            key={line.id}
            line={line}
            currency={currency}
            editable={own}
            busy={busyLineId === line.id}
            onIncrement={() => onIncrement(line)}
            onDecrement={() => onDecrement(line)}
            onRemove={() => onRemove(line)}
          />
        ))}
      </ul>
    </section>
  );
}

function GuestChip({ name, mine }: Readonly<{ name: string; mine: boolean }>) {
  return (
    <span
      data-testid={mine ? "guest-chip-mine" : "guest-chip"}
      className="inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground"
    >
      {name}
      {mine ? <span className="text-primary">(you)</span> : null}
    </span>
  );
}

function CartLineRow({
  line,
  currency,
  editable,
  busy,
  onIncrement,
  onDecrement,
  onRemove,
}: Readonly<{
  line: CartLineView;
  currency: string;
  editable: boolean;
  busy: boolean;
  onIncrement: () => void;
  onDecrement: () => void;
  onRemove: () => void;
}>) {
  return (
    // #507: with 44px buttons an editable row has no room for the name beside them on a phone, so the name gets its own line.
    <li data-testid={`cart-line-${line.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <div className={editable ? "basis-full" : "flex-1"}>
        <p className="text-sm font-medium text-foreground">
          {line.itemName}
          {line.variantName ? <span className="text-muted-foreground"> · {line.variantName}</span> : null}
        </p>
        {line.note ? (
          <p data-testid="qr-cart-line-note" className="whitespace-pre-wrap break-words text-xs text-muted-foreground">
            {line.note}
          </p>
        ) : null}
        {line.modifiers.length > 0 ? (
          <p className="text-xs text-muted-foreground">{line.modifiers.map((m) => m.name).join(", ")}</p>
        ) : null}
        {line.components && line.components.length > 0 ? (
          <p data-testid={`cart-line-components-${line.id}`} className="text-xs text-muted-foreground">
            {line.components.join(" · ")}
          </p>
        ) : null}
      </div>
      <span data-testid={`cart-line-total-${line.id}`} className={`text-sm font-semibold tabular-nums text-foreground ${editable ? "mr-auto" : ""}`}>
        {formatMinor(line.lineTotalMinor, currency)}
      </span>
      {editable ? (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid={`cart-line-decrement-${line.id}`}
            aria-label={`Decrease quantity of ${line.itemName}`}
            disabled={busy}
            onClick={onDecrement}
            className="flex size-11 items-center justify-center rounded-md border border-border text-foreground hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40"
          >
            <Minus className="size-3.5" aria-hidden="true" />
          </button>
          <span data-testid={`cart-line-qty-${line.id}`} className="w-5 text-center text-sm font-semibold tabular-nums">
            {line.quantity}
          </span>
          <button
            type="button"
            data-testid={`cart-line-increment-${line.id}`}
            aria-label={`Increase quantity of ${line.itemName}`}
            disabled={busy}
            onClick={onIncrement}
            className="flex size-11 items-center justify-center rounded-md border border-border text-foreground hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40"
          >
            <Plus className="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid={`cart-line-remove-${line.id}`}
            aria-label={`Remove ${line.itemName}`}
            disabled={busy}
            onClick={onRemove}
            className="ml-1.5 flex size-11 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-error-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40"
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <span data-testid={`cart-line-qty-readonly-${line.id}`} className="w-5 text-center text-sm font-semibold tabular-nums text-muted-foreground">
          ×{line.quantity}
        </span>
      )}
    </li>
  );
}

function EmptyState() {
  return (
    <div data-testid="cart-empty" className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-border/60 px-6 py-16 text-center">
      <p className="font-headline text-lg font-medium text-foreground">Nothing yet</p>
      <p className="mt-2 max-w-xs text-sm text-muted-foreground">Browse the menu and add something for your table.</p>
      <Link
        href={MENU_ROUTE}
        data-testid="cart-empty-browse-menu"
        className="mt-4 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
      >
        Browse the menu
      </Link>
    </div>
  );
}

// Un-numbered confirmation state (not one of screens.md's Q1-Q7): Q6
// Checkout and Q7 Order Status don't have routes on this branch yet
// (separate stories), so a successful placement lands here instead of
// navigating into either - order id, "Sent to the kitchen", and the real
// per-guest line summary straight from the response body PlacedOrderView
// carries, per EXPERIENCE.md's "Place order is the surface's biggest
// commitment".
function PlacedConfirmation({ order, currency }: Readonly<{ order: PlacedOrderView; currency: string }>) {
  const groups = groupPlacedOrderLinesByGuest(order);
  // A kiosk order (issue #214) has no table - the token number is what the
  // counter calls out, so it is the headline. It is paid here by card
  // (KioskPay, issue #220) or at the counter.
  const kiosk = order.tokenNumber != null;
  return (
    <main data-testid="cart-placed" className="flex min-h-screen flex-1 flex-col items-center px-6 pb-12 pt-16 text-center">
      <h1 className="font-headline text-2xl font-semibold text-foreground">Sent to the kitchen</h1>
      {kiosk && (
        <div data-testid="cart-placed-token" className="mt-6 rounded-2xl border border-border bg-card px-10 py-6">
          <p className="font-label text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">Your number</p>
          <p className="mt-1 font-headline text-6xl font-bold tabular-nums text-primary">{order.tokenNumber}</p>
          <p className="mt-2 text-sm text-muted-foreground">Collect your order when your number is called.</p>
        </div>
      )}
      <p data-testid="cart-placed-order-id" className="mt-2 text-sm text-muted-foreground">
        Order #{order.orderId.slice(-6).toUpperCase()}
      </p>
      {order.tokenNumber != null && <KioskPay orderId={order.orderId} tokenNumber={order.tokenNumber} currency={currency} />}

      <div className="mt-8 flex w-full max-w-sm flex-col gap-4 text-left">
        {groups.map((group) => (
          <section key={group.guestId} data-testid={`cart-placed-guest-${group.guestId}`} className="rounded-xl border border-border bg-card p-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground">
              {group.guestName}
            </span>
            <ul className="mt-3 flex flex-col gap-1.5">
              {group.lines.map((line) => (
                <li key={line.id} data-testid={`cart-placed-line-${line.id}`} className="flex items-center justify-between text-sm">
                  <span className="text-foreground">
                    {line.itemName}
                    {line.variantName ? <span className="text-muted-foreground"> · {line.variantName}</span> : null}
                  </span>
                  <span className="text-muted-foreground">×{line.quantity}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="mt-8 flex gap-3">
        {kiosk ? <KioskDoneButton /> : <RequestBillLink orderId={order.orderId} />}
        <TrackOrderLink />
      </div>
    </main>
  );
}

// Ends this kiosk session and returns to the attract screen for the next guest.
function KioskDoneButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      data-testid="cart-kiosk-done"
      onClick={() => void endKioskSession().then((home) => router.replace(home))}
      className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
    >
      Done
    </button>
  );
}

// The convergence half of EXPERIENCE.md's "Concurrent placement" state: this
// guest's own place attempt raced another guest's and lost (the real
// backend's `empty_cart` on an already-consumed cart, confirmed by a
// re-fetch - see cart-screen.tsx's handlePlaceOrder). There is no
// `PlacedOrderView` to show for this guest's own request, so this renders
// the same warm outcome without order-specific detail rather than an error.
function OrderPlacedElsewhere() {
  return (
    <main data-testid="cart-order-placed-elsewhere" className="flex min-h-screen flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <h1 className="font-headline text-2xl font-semibold text-foreground">Sent to the kitchen</h1>
      <p className="mt-3 max-w-sm text-sm text-muted-foreground">Someone at your table already placed it.</p>
      <div className="mt-8">
        <TrackOrderLink />
      </div>
    </main>
  );
}

function RequestBillLink({ orderId }: Readonly<{ orderId: string }>) {
  return (
    <Link
      href={`${CHECKOUT_ROUTE}?orderId=${orderId}`}
      data-testid="cart-request-bill"
      className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
    >
      Request bill
    </Link>
  );
}

function TrackOrderLink() {
  return (
    <Link
      href={STATUS_ROUTE}
      data-testid="cart-track-order"
      className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
    >
      Track your order
    </Link>
  );
}

function SessionEndedPanel() {
  return (
    <main data-testid="cart-session-ended" className="flex min-h-screen flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <h1 className="font-headline text-xl font-semibold text-foreground">This table&apos;s session has ended</h1>
      <p className="mt-3 max-w-sm text-sm text-muted-foreground">Scan again to start a new one.</p>
    </main>
  );
}

function ErrorPanel({ onRetry }: Readonly<{ onRetry: () => void }>) {
  return (
    <main data-testid="cart-error" role="alert" className="flex min-h-screen flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="text-sm text-muted-foreground">Couldn&apos;t load your table&apos;s order.</p>
      <button
        type="button"
        data-testid="cart-error-retry"
        onClick={onRetry}
        className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
      >
        Retry
      </button>
    </main>
  );
}

function LoadingSkeleton() {
  return (
    <div data-testid="cart-loading" className="flex min-h-screen flex-1 flex-col gap-4 px-6 pt-8">
      <div aria-hidden="true" className="h-8 w-48 animate-pulse rounded-md bg-accent" />
      <div aria-hidden="true" className="h-32 w-full animate-pulse rounded-xl bg-accent" />
      <div aria-hidden="true" className="h-32 w-full animate-pulse rounded-xl bg-accent" />
    </div>
  );
}

// Re-exported purely so tests can assert the surface's poll cadence without
// reaching into use-cart-poll.ts directly.
export { CART_POLL_MS };
