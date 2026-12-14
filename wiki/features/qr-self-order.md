# QR Self-Order (Guest Mobile Web) - web

Frontend for the `/qr` realm: the fifth disjoint auth realm (spec-qr-self-order
SPEC.md Constraints, `aud: guest`) and the first RESTIQ realm whose principals aren't
staff - guests with no account, no app, no login, ever. See
`restiq-design/docs/specs/spec-qr-self-order/SPEC.md` for the full capability set
(CAP-1..6), `screens.md` for the seven designed screens (Q1-Q7), and
`restiq-design/docs/ux/ux-qr-self-order-2026-08-27/` (DESIGN.md, EXPERIENCE.md) for the
design system and behavioral spine; this doc tracks what's actually built here, story by
story. Backend counterpart: `restiq-backend`'s guest realm (issue #68, merged to `dev`
as PR #69 - `src/guest/sessions/`) - see CAP-1's Reconciliation section below for what
changed once it landed.

## CAP-1 - QR entry and table session (story 1, issue #64)

- **Intent:** a guest scans the table QR and reaches the outlet's menu in their browser
  with no app or account; the first guest starts the session (name only) and gets a
  shareable 4-digit PIN; later guests join with that PIN; an outlet with `qr_ordering`
  disabled serves a polite unavailable page, never the menu.
- **Built:**
  - **Realm wiring** (extends AD-4's pattern once more, mirroring `/pos`'s AD-13 wiring):
    `src/lib/guest-session.ts` (`guest_session` httpOnly cookie, 4h max-age matching the
    SPEC's idle-TTL backstop; `decideGuestRoute` shares the JWT-expiry check via
    `src/lib/session-token.ts`, same as every other realm). `src/proxy.ts` branches on
    `/qr` alongside the existing `/ops`/`/admin`/`/pos` branches. This story only ships
    the QR entry point itself (welcome + session PIN), which is reachable with or
    without a session - `decideGuestRoute` already has the session-gate shape later
    screens (menu/cart/checkout/status) will need, redirecting an expired/missing token
    back to bare `/qr` rather than a dead end.
  - **Table-QR entry URL:** `/qr/t/[outletId]/[tableId]` (SPEC Assumptions: "a
    documented per-table URL pattern suffices for the demo" - physical QR generation is
    Tenant Admin territory, out of scope here). `src/app/qr/t/[outletId]/[tableId]/page.tsx`
    is a server component: it resolves the `qr_ordering` capability gate *before* any
    guest-facing UI renders (`availability.ts`'s `checkAvailability`), so the menu is
    never reachable when ordering is off, and an unavailable outlet fails the
    same warm way (`unavailable-view.tsx`) rather than a raw error. Issue #555: an unreachable
    backend shows its own `qr-unreachable` view ("Couldn't reach the restaurant") with a 44px+
    `qr-entry-retry` "Try again" link that reloads the page. See Reconciliation
    below - this replaced a pre-merge `table-status.ts` that also resolved a per-table
    session-open status, which the real backend doesn't expose.
  - **Q1 Welcome + Q2 Session PIN** (`welcome-flow.tsx`, `welcome-flow-state.ts`): one
    client component covering both designed screens as view states, not separate routes
    - EXPERIENCE.md's IA treats them as one linear step and nothing yet needs to
      deep-link into the middle of starting/joining. There is no backend lookup that
      says whether a table already has an open session, so the screen shows both
      affordances up front - "Start ordering" (name form) primary, "Join your
      table" (name field + 4-digit keypad, auto-submitting at 4 digits like the POS PIN
      pad) secondary - and discovers the truth reactively from the start/join responses
      themselves (see Reconciliation below).
    - **Starting** proceeds straight to the PIN screen with no extra ceremony
      (EXPERIENCE.md "The solo lunch") - the PIN is shown large with a "share this PIN"
      caption and a copy-to-clipboard action. After "Browse Menu" the PIN stays on the
      Cart screen as one quiet line, "Table PIN 1234 - share it so others at your table
      can join" (`cart-table-pin`, read from the `guest_display` cookie in
      `src/app/qr/cart/page.tsx`; hidden when there is no PIN or on a kiosk) (#508).
    - **Joining** shows a plain inline error on a wrong PIN ("That PIN didn't match -
      ask someone at your table for the 4-digit PIN. It is shown on their Cart screen." -
      set by the web app for `invalid_pin` so it always says where the PIN is, #508;
      the join form's help line says the same) and clears the PIN dots for another attempt; no lockout drama on a
      merely-wrong PIN, since this PIN gates a cart, not money (SPEC Constraints) - a
      real 5-attempts/30s lockout (429 `locked_out`) still renders its own plain message.
    - **a11y (WCAG 2.1 AA floor):** labeled inputs, visible focus rings on every
      interactive control, inline errors via `role="alert"`, and an `aria-live="polite"`
      region wrapping the whole state area so a screen-reader guest hears the
      start→PIN, join→joined, or mode-flip convergence.
  - **Auth route handlers** (`src/app/qr/auth/start/route.ts`,
    `src/app/qr/auth/join/route.ts`): exchange name or PIN+name for a guest JWT,
    stored in an httpOnly `guest_session` cookie the browser never reads directly
    (mirrors every other realm's auth route pattern) plus a small non-sensitive
    `guest_display` cookie (outlet/table/name/PIN) for later screens to render from
    without a session-read endpoint.
  - **API pass-through** (`src/app/qr/api/[...path]/route.ts`): mirrors
    `/pos/api/[...path]`'s pattern exactly, attaching the `guest_session` cookie's JWT
    as a bearer token to `${NEXT_PUBLIC_API_URL}/guest/v1/*`. No screen in this story
    calls it yet (start/join have no session token to attach) - later Q-screens (menu,
    cart, checkout, status) are the first real callers.
  - **`.qr-theme`** (`src/app/globals.css`): same charcoal-and-amber ground as every
    staff surface, but the one 12px-radius exception in the family (every staff surface
    uses 8px) plus its own FSSAI veg/non-veg and stepper-status color vocabulary, set up
    now for the menu/status screens that will use it.

### Reconciliation (pre-merge guessed contract -> the real `/guest/v1/*`)

Issue #68 (`feature/68-guest-session`) hadn't pushed a reachable branch when story 1
shipped, so it built against `spec-qr-self-order/SPEC.md`'s stated contract alone and
flagged the result NOT YET RECONCILED, same discipline `pos-cashier-waiter.md` uses for
its own pre-merge contract reads. That branch has since merged to `restiq-backend/dev`
as PR #69 (`src/guest/sessions/sessions.{controller,dtos,service}.ts`, read directly).
This pass reconciled the guess against it:

- **There is no per-table session-status lookup - the biggest assumption was wrong.**
  The guessed `GET /guest/v1/tables/{outletId}/{tableId}` (`{ outlet, table,
  qrOrderingEnabled, sessionOpen }`) does not exist on the real backend at all. The only
  public pre-session endpoint is per-*outlet*, not per-table, and says nothing about
  session state: `GET /guest/v1/outlets/:outletId/availability` -> `{ available: boolean,
  reason?: "not_found" | "qr_ordering_disabled" }`. `table-status.ts` and its test were
  deleted outright and replaced with `availability.ts`/`availability.test.ts`, which only
  resolve the `qr_ordering` gate.
- **Consequence: the Welcome screen can no longer pick a single mode server-side.**
  `welcome-flow-state.ts`'s `initialFlowState` dropped its `sessionOpen` parameter and
  always starts in `start-form`; `welcome-flow.tsx` shows both affordances up front
  ("Start ordering" primary, a "Join your table" link secondary) and discovers the truth
  reactively from the real error codes: a start that 409s with `session_already_open`
  flips into `join-form` with a friendly notice line ("Your table already has an order
  going - join it with the PIN below") instead of surfacing it as a failed submission;
  a join that 404s with `no_open_session` flips back to `start-form` the same way
  ("This table doesn't have an order started yet..."). Manual switch links exist too, so
  a guest isn't forced through a failed attempt just to change mode. Both flip paths and
  the underlying state machine got explicit tests (`welcome-flow.test.tsx`,
  `welcome-flow-state.test.ts`).
- **Real error codes/statuses differ from the SPEC-only guess and were fixed
  throughout** (`types.ts`, the route handlers' comments, `welcome-flow.tsx`'s
  status/code branching, and every affected test): a wrong PIN is **403** `invalid_pin`
  (guessed 401), joining a table with no open session is **404** `no_open_session`
  (guessed a generic "no active session" without a stable code), the join lockout is
  **429** `locked_out` at 5 attempts/30s per outlet+table (guessed a looser "rate
  limited"), and the capability gate's code is `qr_ordering_disabled` (guessed
  `capability_disabled`). Every error still follows the house `{ error: { code, message
  } }` envelope, which the pre-merge guess had already gotten right (`GuestApiError`),
  so the route handlers' pass-through logic needed no change - only their types and
  comments did.
- **`TableSessionView` is richer than the guessed `{ outletId, tableId }`** - real shape
  is `{ sessionId, status, table: { id, label }, outletId, guests: [{ id, name,
  joinedAt }], createdAt, expiresAt, closedAt }`. `types.ts` now matches it exactly, but
  nothing in this story's UI consumes the extra fields yet (later Q-screens will, once
  `GET /guest/v1/session` has a caller).
- **A confirmed, permanent gap, not a bug:** the real contract has no endpoint that
  returns an outlet's display name or a table's label before a session exists - not
  `availability` (`{ available, reason }` only) and not even `TableSessionView` (it
  carries a table `label`, but no outlet name at all, anywhere). The pre-merge welcome
  screen's `qr-outlet-name`/`qr-table-label` header was built on the assumed
  `table-status` endpoint and is gone along with it; `unavailable-view.tsx` similarly
  lost its `outletName` prop (it never has a real one to show now) and always renders
  "This restaurant". Whoever builds CAP-2's menu screen should expect to source outlet
  branding from wherever the menu-fetch endpoint (not yet built) puts it, not retrofit a
  pre-session outlet-name lookup here.
- **Live-verified**, not just mocked: `restiq-backend`'s `dev` branch was run locally
  (Postgres `restiq_demo`, `GUEST_JWT_SECRET` set) against this build's dev server for a
  full click-through - start a session (real PIN returned), a second start on the same
  table 409ing into join mode with the real message, joining with the wrong PIN (403,
  real message), joining with the right PIN (200, real guest added to the real session),
  joining a table with no session 404ing back into start mode, and the outlet-disabled
  unavailable page - all against the genuine `sessions.controller.ts`, not a stub.

## Conventions established for later Q-screens (stories 2-6 build on these)

- **Route group:** `src/app/qr/` is the guest realm root; today it holds
  `t/[outletId]/[tableId]` (entry, pre-session), `auth/{start,join}` (route handlers),
  `api/[...path]` (backend pass-through), and `cart/` (CAP-3, story 3 - see below).
  **Corrected from this doc's earlier guidance:** later post-session screens (menu,
  cart, checkout, status) are **flat** paths directly under `/qr/` (`/qr/menu`,
  `/qr/cart`, ...), **not** nested under `t/[outletId]/[tableId]/`. The previous version
  of this doc said to nest them there for URL continuity, but `decideGuestRoute`'s entry
  regex (`^\/qr\/t\/[^/]+\/[^/]+(\/|$)`, unanchored at the end) matches *any* path
  starting with the entry point, including a nested `/qr/t/o1/t1/cart` - so nesting a
  session-scoped screen there would have made it reachable with no session at all,
  silently bypassing the gate the code's own comments said it would get. Story 3
  end-anchored the regex (`\/?$`) to close that gap and confirmed a session is always
  required for anything past the bare entry point; the flat-path convention sidesteps it
  entirely for every future screen. Outlet/table context after a session starts comes
  from the JWT (`GuestPrincipal.outletId`/`tableId`, embedded server-side), not the URL -
  it never needed to be a path segment.
- **Cookie:** `guest_session` (httpOnly JWT, `aud: guest`) + `guest_display` (small
  non-sensitive JSON: outletId/tableId/guestName/pin, **plus `guestId`** as of story 3 -
  see below) - both set by `src/app/qr/auth/session-cookies.ts`'s `guestSessionResponse`,
  parsed via `parseGuestSessionDisplay` in `src/lib/guest-session.ts`.
- **Entry URL pattern:** `/qr/t/[outletId]/[tableId]` - the table-QR target; bare `/qr`
  is only ever reached via an expired-session redirect or a mistyped link, never a real
  guest's first hit.
- **Proxy/session gate:** `decideGuestRoute` in `src/lib/guest-session.ts` allows exactly
  `/qr/t/[outletId]/[tableId]` (now end-anchored, see above), `/qr/auth/*` and bare `/qr`
  (the redirect target itself - gating it made the redirect loop, issue #489)
  unconditionally (the entry point must always be reachable, even with an expired token,
  so a guest can rejoin); every other `/qr/*` path - flat, post-session screens included -
  requires a live (non-expired) `guest_session` token or redirects to bare `/qr`. Later
  screens fall straight into this existing gate with no proxy changes needed, as long as
  they stay flat.

## CAP-3 - Shared group cart and table order review (story 3, issue #68)

- **Intent:** every guest in the session adds to one shared table cart, each line
  attributed to the guest who added it; the group reviews the combined table order
  (Q5) grouped by guest with per-guest subtotals and a combined total; every phone
  converges on the same view within one ~5s poll.
- **Built against the real, merged backend contract** (restiq-backend PR #74,
  `src/guest/cart/cart.{dtos,controller,service}.ts`, read directly - not a guess):
  `GET /guest/v1/cart` -> `TableCartView { sessionId, guests: [{ guestId, guestName,
  lines: [{ id, guestId, guestName, itemId, itemName, variantId, variantName, quantity,
  unitPriceMinor, modifiers, lineTotalMinor, createdAt }], subtotalMinor }], totalMinor,
  currency }`; `PATCH /guest/v1/cart/lines/:id { quantity? }`; `DELETE
  /guest/v1/cart/lines/:id`. Every endpoint 410s `session_closed` once the session ends.
- **Route:** `/qr/cart` (`src/app/qr/cart/page.tsx`, `cart-screen.tsx`) - flat and
  session-gated, per the corrected convention above.
- **"Whose id am I?"** The cart contract identifies lines by `guestId`, but the guest
  realm had no way to know its own id client-side until now - `guest_display` only
  carried outlet/table/name/pin. Story 3 added `guestId` to it: `session-cookies.ts`'s
  `guestSessionResponse` now decodes the JWT's own `sub` claim (`decodeTokenSubject`,
  new in `src/lib/session-token.ts`, unverified - same posture as the existing
  `tokenIsExpired`, verification stays the backend guard's job) and stamps it into the
  cookie at start/join time, no new endpoint needed. `cart/page.tsx` reads it
  server-side (same pattern as `pos/(shell)/layout.tsx` reading `pos_staff`) and passes
  it down as `myGuestId`.
- **Own-line-editable, everyone-else-read-only:** `cart-screen.tsx` only ever renders a
  quantity stepper/remove button on a guest group where `guest.guestId === myGuestId`;
  every other guest's lines render as plain text with a read-only `×N` quantity. A 403
  from editing someone else's line is therefore never reachable from this UI at all -
  there's no button to press, not just a disabled one.
- **Polling (~5s, `CART_POLL_MS`):** `use-cart-poll.ts` mirrors
  `ops/(shell)/sync-health/use-live-sync-health.ts`'s derived-loading shape, but
  deliberately *not* its "N updates - refresh" gating - EXPERIENCE.md is explicit for
  this screen ("shared-cart and status polls update in place, never blank-and-repaint"),
  so a successful poll always replaces the shown cart directly; a failed poll after the
  first keeps the last-known cart with a quiet `cart-stale-note`, never a blank screen. A
  410 flips to a session-ended state and stops the interval outright (polling a session
  that will never reopen would be pointless). An own-line mutation's response is pushed
  straight into the same state via `applyUpdate` rather than waiting up to 5s for the
  next tick to show it.
- **a11y (WCAG 2.1 AA floor):** the guest-group list sits in an
  `aria-live="polite"` region (`aria-label="Shared table cart"`) so a screen-reader
  guest hears convergence without a page refresh; every stepper button has a
  descriptive `aria-label` naming the item, not just "increase"/"decrease".
- **Empty state:** "Nothing yet" with a "Browse the menu" link. Issue #67 (Q3 Menu
  Browse, CAP-2) is being built concurrently by a sibling story and had no merged route
  as of this build (`git diff` against its branch was empty) - the link points to the
  conventional flat path `/qr/menu` per the corrected routing convention above, which
  is also the exact literal `decideGuestRoute`'s own pre-existing test used as its
  "future gated path" example. **Needs reconciliation** once #67 actually lands, if its
  route differs.
- **Money formatting:** `cart-state.ts#formatMinor` is a small, deliberate duplicate of
  `pos/(shell)/shift/shift-state.ts#formatMinor` (₹ symbol, 2 decimals) - AD-4's
  realm-isolation rule (`app/qr` may not import from `app/pos`) means it can't be
  shared, same discipline that file's own header documents for itself.

## CAP-4 - Place order into the real pipeline (story 4, issue #78)

- **Intent:** Q5's "Place order" CTA - previously permanently disabled with a
  "coming next" caption (story 3's placeholder, same position/size so this story only
  had to wire one button) - converts the session's shared cart into a real order fired
  to the kitchen, per EXPERIENCE.md's "Place order is the surface's biggest commitment".
- **Built against the real, merged backend contract** (restiq-backend PR #79,
  `src/guest/orders/orders.{controller,dtos,service}.ts`, read directly - the local
  checkout of `restiq-backend`'s `dev` was stale and needed a fetch to reach it):
  `POST /guest/v1/orders` (guest token, no body) -> 201 `PlacedOrderView { orderId,
  tableId, status: 'sent', source: 'qr', sessionId, lines: PlacedOrderLineView[] }`
  where each line carries `{ id, itemId, itemName, variantId, variantName, quantity,
  unitPriceMinor, seatNumber, guestId, guestName, modifiers }`; 400 `empty_cart`
  (nothing in the session's cart); 400 `no_price` (an item's price disappeared between
  cart-add and placement); 410 `session_closed`.
- **`cart-api.ts`** gained `placeOrder()` (posts through the existing `/qr/api`
  pass-through, same `guestApi` wrapper every other cart call uses) plus the
  `PlacedOrderView`/`PlacedOrderLineView`/`PlacedOrderLineModifierView` types, copied
  field-for-field from the real `orders.dtos.ts`.
- **The CTA** (`cart-screen.tsx`) is enabled exactly when `isCartEmpty(cart)` is false -
  the same pure helper story 3 already had, no new gating logic. A tap posts
  `placeOrder()`; while in flight the button reads "Placing order…" and is disabled to
  prevent a double-tap from this same guest queuing a second request.
- **Confirm before sending the table's order (issue #530):** "Place order" sends the
  whole table's cart. When the cart holds any other guest's lines, the tap first opens a
  radix `Dialog` (`cart-place-confirm`): "Send N items for <other names> and you to the
  kitchen?" (N = total quantity; "and you" only when this guest has lines) plus "This
  sends everyone's items, not just yours.", with `cart-place-confirm-send` "Send order"
  (runs the same placement) and `cart-place-confirm-cancel` "Not yet" (closes, nothing
  sent; Escape does the same). A cart holding only this guest's lines (always the case
  on a kiosk) places straight away as before.
- **Success:** there is no Q6 Checkout or Q7 Order Status route on this branch yet
  (separate stories, story 6/issue #78's own sibling scope is Q7), so a placed order
  swaps Q5 for a small, un-numbered confirmation state rather than navigating into
  either - the order id (last 6 characters, uppercased, since nothing in the response
  is meant to be a human-facing order number), "Sent to the kitchen", and a per-guest
  line summary grouped straight from the real `PlacedOrderView.lines` (`cart-state.ts`'s
  new `groupPlacedOrderLinesByGuest`, a pure, tested helper - first-appearance order,
  no framework dependency, same discipline as `isCartEmpty`/`isOwnLine`). A "Track your
  order" link points at the conventional flat path `/qr/status` (session-gated,
  matching the same routing convention `MENU_ROUTE`'s comment documents) - issue #78's
  sibling story (Q7 stepper) had no merged route as of this build, so the link may 404
  until it lands; **this story does not build the stepper**, per its own scope.
- **Errors, each handled per EXPERIENCE.md's "Error" state pattern (named inline at the
  action, never a raw crash):**
  - `empty_cart` on a *literally* empty cart is unreachable from this UI - the CTA is
    disabled first. The only way this code actually surfaces is the race below.
  - 410 `session_closed` (the session ended between page load and the tap) routes to
    the same `SessionEndedPanel` a stale poll would have reached anyway - no new state.
  - `no_price` renders the backend's own message inline at the sticky bar, untouched -
    same convention as CAP-1's PIN errors and CAP-2's `item_unavailable`.
- **Concurrent placement (EXPERIENCE.md's own named state): "if two guests hit 'Place
  order' near-simultaneously, one succeeds and the other converges to the placed state
  ... no error shown for the race."** Read the real `orders.service.ts` transaction to
  find out what the loser actually gets back, rather than guessing: placement loads the
  session's `CartLine`s inside one transaction, 400s `empty_cart` if none exist, and
  deletes every `CartLine` on success. A second guest's `placeOrder()` that starts after
  the first has committed therefore reads zero `CartLine`s and gets back the **exact
  same 400 `empty_cart`** a genuinely empty cart would - the backend has no distinct
  "someone already placed this" error code. Since the CTA is only ever tappable against
  a locally-known non-empty cart, any `empty_cart` response to an actual tap is by
  construction this race, not a real validation failure. `cart-screen.tsx`'s
  `handlePlaceOrder` treats it that way: on `empty_cart`, re-fetch `GET /guest/v1/cart`
  to confirm convergence (push the fresh cart into the existing poll state either way);
  if it now reads empty, land on the same "Sent to the kitchen" outcome the winner
  sees (`OrderPlacedElsewhere`, no order-specific detail since the loser's own request
  never got a `PlacedOrderView` to show) - never the plain-inline-error path. If the
  re-fetch somehow still shows a non-empty cart (not reachable in practice against the
  real transaction above), it falls back to a plain "couldn't place the order" inline
  error rather than silently pretending convergence.
- **Order sent from another phone (issue #531):** when a 5 s cart poll comes back empty
  after the previous read had lines, `CartScreen` shows the same `OrderPlacedElsewhere`
  panel ("Sent to the kitchen - Someone at your table already placed it.", with the
  order-status link) instead of the "Nothing yet" empty state, so guests do not re-add
  sent items. An empty cart that came from this phone's own remove/decrement response
  (tracked as `ownUpdate`) still shows the normal empty state; this phone's own placement
  still shows its placed confirmation. No extra requests.
- **a11y:** the placement error reuses the sticky bar's existing `role="alert"`
  pattern; the confirmation and race-convergence states are plain landmark `<main>`s
  with a real `<h1>`, no live region needed since they fully replace the screen (no
  partial update for a screen reader to catch mid-flight).

## CAP-5 - Guest checkout and split payment, simulated (story 5, issue #84)

- **Intent:** the table settles as one payment or split per guest, through an
  explicitly demo-marked simulated payment step (SPEC-qr-self-order CAP-5's
  own non-goal: "no real payment integration"). UJ-5's invariant is this
  story's acceptance narrative: one guest's simulated payment failure leaves
  every other guest's already-paid share intact and only that one share
  outstanding; the bill cannot complete while any share is outstanding.
- **Route:** `/qr/checkout` (`src/app/qr/checkout/`) - flat and
  session-gated, per the established convention; `decideGuestRoute`'s own
  comment had already anticipated this exact path by name, so no proxy/gating
  change was needed. Unlike `/qr/status`'s session-wide list, checkout is
  scoped to one specific order's bill, so `orderId` travels as a query param
  (`?orderId=`) rather than a path segment - `page.tsx` reads it server-side
  alongside the `guest_display` cookie's `guestId` (same pattern `/qr/cart`'s
  page already established, no invented `/me` lookup).
- **Entry points (this story's two, both new):** a "Request bill" link on
  each order card in `/qr/status` (`status-screen.tsx`), and a "Request bill"
  link on the placed-order confirmation in `/qr/cart` (`cart-screen.tsx`,
  alongside the existing "Track your order" link) - both point at
  `/qr/checkout?orderId=<that order's id>`. Neither the Stitch Q6 mock nor
  EXPERIENCE.md names an exact "Request bill" entry point (the mock instead
  draws a payment-mode picker on Q5 itself, feeding straight into checkout,
  which this branch's Q5 doesn't yet expose) - this is a documented,
  reasonable placement filling that gap, not a re-derivation of a spec'd flow.
- **Built against the real, merged backend contract** (restiq-backend PR #84,
  `src/guest/bills/bills.{dtos,controller,service}.ts` +
  `src/pos/bills/bill-core.ts`, read directly - the local checkout of
  `restiq-backend`'s `dev` was stale and needed a fetch to reach it):
  - `POST /guest/v1/orders/:orderId/bill` -> 201 `GuestBillView`; 409
    `bill_already_exists`; 409 `conflict` (order already closed); 410
    `session_closed`; 404 `not_found`.
  - `GET /guest/v1/orders/:orderId/bill` -> 200 `GuestBillView`; 404
    `not_found`.
  - `POST /guest/v1/bills/:id/shares/:guestId/pay`
    `{ simulatedOutcome: 'success' | 'failure', payerPhone? }` -> **200
    `GuestBillView` for both outcomes** - a simulated failure is a valid,
    demo-marked result, never an HTTP error (the targeted share simply stays
    `'outstanding'`); 409 `share_already_paid`; 409 `already_finalized`; 410;
    404.
  - `POST /guest/v1/bills/:id/pay-all` `{ simulatedOutcome, payerPhone? }` ->
    200 `GuestBillView`; 409 `partial_payment_exists` if any share was
    already paid individually; 409 `already_finalized`; 410.
  - `GuestBillView` = `BillView` (`id, orderId, billNumber, subtotalMinor,
    taxMinor, discountMinor, discountReason, totalMinor, status: 'open' |
    'finalized', createdAt, finalizedAt, tenders`) plus `shares:
    BillShareView[]` where `BillShareView = { guestId, guestName,
    amountMinor, status: 'outstanding' | 'paid', payerPhone, paidAt }`.
    `BillView` carries no `currency` field at all - `checkout-state.ts`'s
    `formatRupees` is therefore INR-only by construction, a documented
    departure from `cart-state.ts`'s multi-currency-capable `formatMinor`
    (there is simply no currency to read off this response).
- **`checkout-api.ts`** - the four calls above plus `createOrFetchBill`,
  which is the actual convergence logic this story's tests hinge on: any
  guest at the table may be first to request the bill, so a race's loser
  gets back 409 `bill_already_exists` - rather than surfacing that as an
  error, it falls back to `GET` the real bill the winner just created (same
  convergence posture as CAP-4's `empty_cart` race handling on Place order).
  Every other error (410 once the session ends, 409 `conflict`, 404)
  propagates untouched.
- **`checkout-state.ts`** - pure, unit-tested helpers: `formatRupees`,
  `findShare`, `sortSharesOwnFirst` (own share first, everyone else in
  response order - the own-share-emphasis rule below), and `canPayAll`,
  which mirrors the backend's `partial_payment_exists` rule exactly (`!
  shares.some(paid)`) so the UI never offers a "Pay for the table" control
  the API would reject.
- **Own-share emphasis, other guests read-only:** the signed-in guest's own
  row (`checkout-share-<guestId>`) is the only one this screen ever renders a
  Pay action for. This is a UI choice, not a backend restriction - the real
  `payShare`/`payAll` place no ownership check on the `:guestId` in the URL,
  so any guest could technically pay any other guest's share (or pay-all);
  this UI simply never exposes that button for someone else's row, matching
  the split-share model EXPERIENCE.md describes.
- **Two payment modes**, a `role="tablist"` toggle above the share list:
  - **Split by guest** (default): each `SplitShareRow` shows the guest's
    name, amount, and settlement state - a green "Paid" badge, or (own row
    only, while outstanding) a "Pay your share" button.
  - **Pay for the table**: one button for the bill's full total, **disabled
    with an explanation** (`checkout-payall-blocked`) the moment any share is
    already paid individually - `canPayAll` above, checked client-side
    before the tap so the 409 `partial_payment_exists` case is normally
    unreachable from this UI, not just handled after the fact.
- **The payment sheet is explicitly demo-marked in the DOM**, not just a
  tooltip - `checkout-demo-badge` ("Demo payment simulation … (demo)"),
  same honesty convention as `pos`'s `PrinterStatusChip`/`OfflineIndicatorPill`
  ("(demo)" visible in the DOM, per EXPERIENCE.md's no-fake-telemetry rule).
  It states plainly that no real money moves, shows the amount, an optional
  "Phone number for updates" field (FR-42: captured at payment only, no
  validation theater - an empty field simply omits `payerPhone` from the
  request), and two buttons that map directly onto `simulatedOutcome`:
  "Simulate successful payment" / "Simulate failed payment".
- **A simulated failure is rendered in a calm, non-error tone** - UJ-5's
  point is that this is a normal, expected demo outcome, not a server error,
  so the retry note (`checkout-share-failed-<guestId>` / `-payall-failed`,
  "Payment didn't go through - try again.") is plain muted text, never
  `role="alert"` or the red `text-error-soft` used for genuine failures
  elsewhere in this realm. The share/bill simply stays as it was; the Pay
  button remains for another attempt.
- **Settlement, rendered inline, not routed away:** a successful pay-own that
  clears the last outstanding share, or a successful pay-all, returns a
  `GuestBillView` with `status: 'finalized'` directly in that response body -
  this guest's own screen swaps straight to `SettledPanel` ("Bill settled -
  thanks!" plus the paid total) without waiting for a poll or a reload, since
  the finalizing guest already holds the finalized view in hand.
- **410 -> settled framing for everyone else:** once the table's session
  settles, every *other* guest's next bill action (a fresh page load's
  create-or-fetch, or an in-flight payment) 410s `session_closed` - the
  backend reports a staff abort and a normal settlement identically (no
  distinguishing code, see `bills.service.ts`'s `assertSessionActive`), but
  checkout is specifically the money-settling screen, so this story extends
  the shared `session-ended-view.tsx` with a `variant` prop:
  `variant="settled"` renders "Thanks for dining with us! Your table's bill
  is settled…" instead of the generic "This table's session has ended".
  Every pre-existing caller (`status-screen.tsx`, `menu`/`item-detail`) keeps
  rendering the original `variant="closed"` copy unchanged (the prop
  defaults to it).
- **Live bill (issue #510):** while the bill is open and no payment sheet
  is showing, `BillLoaded` re-reads it every 5s (`BILL_POLL_MS`, the status
  poll's cadence) through the idempotent `createOrFetchBill`, skipping ticks
  while the page is hidden, so other guests' payments show as paid and
  "Pay full bill" locks without a reload. A failed poll keeps the last bill;
  a 410 shows the settled framing; a settled bill unmounts `BillLoaded`,
  which stops the poll. A poll showing this guest paid clears the card
  "pending" notice, the same as its Refresh button.
- **a11y (WCAG 2.1 AA floor):** the mode toggle is a real `role="tablist"`
  with `aria-selected`; the payment sheet is `role="dialog"
  aria-modal="true"` with an `aria-label`; the phone input carries a
  `<label htmlFor>`; every interactive element has a visible focus ring;
  genuine errors (sheet-level 409s/network failures) use `role="alert"`,
  while the non-error failure note deliberately does not.
- **Test coverage:** `checkout-state.test.ts` (11 - money formatting,
  own-share-first sorting, `canPayAll`'s partial-payment mirror,
  `isSettled`), `checkout-screen.test.tsx` (10 - create-or-fetch convergence
  on 409, own-share-emphasis rendering, a successful pay-own marking a share
  paid, a simulated failure's calm retry note with no `role="alert"`
  anywhere on the page, pay-all settling the bill, pay-all blocked once a
  share is already paid, the 410 settled-framing route, money formatting in
  the bill summary, the no-`orderId` state, and error+retry on a failed
  initial load), plus one new assertion each in `status-screen.test.tsx` and
  `cart-screen.test.tsx` covering the two "Request bill" entry-point links'
  hrefs. 898/898 passing repo-wide (typecheck, lint, test, build all clean).

## CAP-6 - Guest order status stepper (story 6, issue #82)

- **Intent:** Q7's live stepper (Placed, Accepted, Preparing, Ready - amber active,
  green done), server-derived from the order's real ticket lifecycle by polling,
  reaching Ready when the kitchen bumps the last ticket - never showing a state the
  data doesn't support (EXPERIENCE.md, stories.yaml story 6).
- **Route:** `/qr/status` (`src/app/qr/status/`) - flat and session-gated, per the
  established convention; falls straight into the existing `decideGuestRoute` gate
  with no proxy changes needed.
- **Built against the real, merged backend contract** (restiq-backend PR #83,
  `src/guest/orders/orders.{dtos,controller,service}.ts`, read directly): `GET
  /guest/v1/session/orders` -> `GuestSessionOrdersView { sessionId, orders:
  GuestOrderStatusView[] }` where each `GuestOrderStatusView` is `{ orderId,
  tableId, step, steps: [{ step, reachedAt }] }`, `step`/`steps[].step` one of
  `'placed' | 'accepted' | 'preparing' | 'ready'`. Every endpoint 410s
  `session_closed` once the session ends, same as every other `/guest/v1/*` call.
  This screen only calls the session-wide list endpoint - the real backend's
  sibling per-order `GET /guest/v1/orders/:orderId/status` exists but has no caller
  here, since the list already returns every order's full stepper state in one poll.
- **The honest step mapping, read straight off the real service (not re-derived
  client-side):** `orders.service.ts`'s `buildOrderStatusView` maps the ticket model
  directly - `placed` reaches at order creation; `accepted` and `preparing` reach at
  the exact same instant (the earliest ticket `firedAt`) because the real `Ticket`
  model has no separate "started cooking" state, so **a freshly placed guest order
  already reads `step: 'preparing'`** the instant it's placed (placement fires
  tickets synchronously - see CAP-4's `fireOnSend` call); `ready` reaches only once
  *every* ticket on the order is bumped, at the latest `bumpedAt`. `status-state.ts`'s
  `stepState(step, furthestStep)` highlights purely by comparing each step's index in
  `STEP_ORDER` against the order's own `step` field (the backend's "furthest reached"
  value) - never by checking whether `reachedAt` is non-null, though the two always
  agree by construction per the backend's own invariant. `reachedAt` is rendered
  wherever non-null and omitted (not fabricated) wherever null.
- **Polling (`STATUS_POLL_MS`, 5s):** `use-status-poll.ts` is a near-verbatim copy of
  `cart/use-cart-poll.ts`'s shape (EXPERIENCE.md's Foundation: "~5s polling for
  anything shared (cart, status)") - a successful poll always replaces the shown
  order list in place, a failed poll after the first keeps the last-known list with a
  quiet `qr-status-stale-note`, and a 410 flips to the shared `SessionEndedView` and
  stops the interval outright (a closed session's orders will never change again).
- **Newest-first:** the real endpoint returns orders `createdAt`-ascending
  (`orders.service.ts`'s `listSessionOrders`); `status-state.ts`'s
  `sortOrdersNewestFirst` reverses by each order's own `placed` step `reachedAt`
  (always non-null) rather than trusting array order, in case that ever changes
  server-side.
- **Empty state:** "No orders yet" with a "Browse the menu" link to the conventional
  `/qr/menu` path - this is the first guest hasn't placed anything yet, distinct from
  the shared cart's own "Nothing yet" empty state.
- **Theming:** `--step-active`/`--step-done` were declared in `.qr-theme` back in
  story 1's CAP-1 build for exactly this later screen, but never mapped to a Tailwind
  utility class. This story adds `--color-step-active`/`--color-step-done` to the
  global `@theme inline` block (`globals.css`, alongside the KDS ticket-color
  convention it mirrors) so `bg-step-active`/`bg-step-done` work - the first story to
  actually consume them.
- **Story 4's link now resolves:** CAP-4's `PlacedConfirmation`/`OrderPlacedElsewhere`
  states both link "Track your order" to `/qr/status`, built at the time against a
  documented guess (the route didn't exist yet, comment flagged a possible 404). That
  guess matched exactly - no route change was needed, only the stale comment updated
  to remove the 404 caveat.
- **a11y (WCAG 2.1 AA floor):** the order list sits in an `aria-live="polite"` region
  (`aria-label="Your orders' status"`) so a screen-reader guest hears convergence
  without a refresh, per EXPERIENCE.md's explicit call-out for the status stepper.
  Each step carries `aria-current="step"` when active plus an `sr-only` " - done" /
  " - in progress" / " - not yet reached" suffix, so state is never color-only (done
  also carries a checkmark glyph, not just the green fill) and is announced by name,
  not just position.
- **Verified live:** the real `orders.dtos.ts`/`orders.service.ts` were read directly
  off restiq-backend's `dev` branch (pulled fresh - the checkout was one commit
  behind and PR #83 hadn't been pulled yet). The dev server was run directly (a
  synthetic, non-expired `guest_session` cookie was enough to clear the proxy gate,
  which only checks expiry, never the signature) to confirm: an unauthenticated or
  malformed-token hit on `/qr/status` 307s to `/qr` same as every other post-session
  screen, and a live session reaches the real page (confirmed via its SSR'd loading
  shell in the `.qr-theme` wrapper). A full click-through against a running backend
  + seeded order was not performed in this pass (would need Postgres + migrations +
  a seeded session/order) - the stepper's actual state rendering (all four
  highlighted states, `reachedAt` display, empty/410/error states) is instead
  covered by `status-screen.test.tsx`'s full-component-tree tests against the real
  response shape.
- **Test coverage:** `status-state.test.ts` (pure step-highlighting/sort/format
  logic), `use-status-poll.test.ts` (fake-timer polling: initial load, ~5s
  convergence, staleness on a failed poll, 410 stopping the interval - mirrors
  `use-cart-poll.test.ts`), `status-screen.test.tsx` (newest-first ordering, correct
  step highlighted including the "freshly placed = preparing active" case,
  `reachedAt` shown only where non-null, empty state, 410 session-ended state, error
  + retry, the `aria-live` region).

## CAP-2 - Menu browse and item detail (story 2, issue #67)

- **Intent:** guests browse the real outlet menu (categories, item cards with price and
  allergen tags) and configure variants/modifiers under exactly the POS's min/max rules;
  an unavailable item stays visible but can't be added.
- **Built:**
  - **`src/app/qr/menu/`** (`/qr/menu`) - Q3 Menu Browse
    (`page.tsx`/`menu-view.tsx`) and **`src/app/qr/menu/[itemId]/`**
    (`/qr/menu/[itemId]`) - Q4 Item Detail (`page.tsx`/`item-detail-view.tsx`), both
    flat session-gated routes per the corrected convention above.
    `menu-state.ts` holds every pure rule (price resolution, search/category filtering,
    modifier min/max validation, the sticky bar's confirm gate) - a fresh, small copy of
    the same discipline as `pos/orders/[orderId]/order-taking-state.ts`'s ModifierSheet
    logic (AD-4 forbids importing across `app/pos`/`app/qr`, and the two realms' menu
    DTOs genuinely differ - see below).
  - **Real contract, read directly off restiq-backend `dev`** (`src/guest/menu/
    menu.dtos.ts` + `cart.dtos.ts`, PRs #73/#74 merged): `GET /guest/v1/menu` ->
    `GuestMenuView { outletId, categories: [{ id, name, sortOrder, items: [...] }] }` -
    items nest inside categories already, no separate flat list/categoryId join needed
    client-side. `GET /guest/v1/menu/items/:itemId` powers Q4 directly. Notably,
    `GuestMenuView` has **no top-level currency** (unlike the POS realm's menu view) -
    every item/variant carries its own nullable `priceMinor`/`currency`, so this client
    never assumes one global currency.
  - **Add to cart:** Q4's sticky bar posts the real `POST /guest/v1/cart/lines`
    (`{ itemId, variantId?, quantity, modifierIds?, note? }`) through the existing `/qr/api`
    pass-through. `item_unavailable` and `modifier_selection_invalid` (the exact codes
    the real `cart.service.ts` throws) render as an inline error at the action, per
    EXPERIENCE.md's error state pattern - never a raw crash. A successful add refreshes
    the shared cart summary and returns the guest to the menu.
  - **Session end (410):** every CAP-2 fetch (menu, item, add-to-cart) that gets back a
    410 `session_closed` (the real `loadActiveSession` guard in `cart.service.ts`)
    routes to a new shared `src/app/qr/session-ended-view.tsx` ("This table's session
    has ended - scan again to start a new one") - no such shared state existed before
    this story.
  - **CartPill (shared with issue #68):** `src/app/qr/cart-summary.ts` exports
    `useCartSummary()`/`summarizeCart()`/`TableCartView` wrapping the real
    `GET /guest/v1/cart` - a real count/total, not a fabricated stub, polled every 5s
    (EXPERIENCE.md Foundation). `src/app/qr/cart-pill.tsx` renders it (hidden while the
    cart is empty, per EXPERIENCE.md's empty-state pattern). **Issue #68 (CAP-3's Table
    Order/Q5 review screen), building concurrently, should adopt this hook/shape rather
    than re-deriving count/total from its own parallel read of the same endpoint** -
    the pill's `onClick` is presently a no-op placeholder since Q5 has no route on this
    branch yet; #68 should wire it to `/qr/cart` once that lands.
  - **`welcome-flow.tsx`** gained a "Browse Menu" sticky-bar CTA on both the
    session-started and joined panels, linking to the new menu route - closing the gap
    where CAP-1 had nowhere for a guest to go next.
  - **Known, deliberate gaps - be honest, don't fabricate** (schema doesn't support
    these; see `menu-state.ts`'s header comment for the full reasoning): no bilingual
    (Hindi) names, no star ratings, no "bestseller" badge. Photo, veg marker and
    description were added later (see "Guest minors (#385)" at the end). Omitted, never invented.
  - **a11y (WCAG 2.1 AA floor):** labeled search input, `role="tablist"` category tabs,
    `aria-live` on the item list and the cart pill, unavailable items carry an explicit
    "Unavailable today" text label (never color/opacity alone as the sole signal),
    visible focus rings throughout, disabled-not-hidden confirm buttons.
- **Test coverage:** 46 new tests across `menu-state.test.ts` (24, pure logic - price
  resolution, filtering, min/max gating), `menu-view.test.tsx` (6 - category tabs skip
  empty categories, unavailable items block the tap, search crosses categories,
  410/network error states), `item-detail-view.test.tsx` (7 - confirm gated on
  variant+modifier selection, posts the exact real cart-line body, inline error on
  `item_unavailable`, 410 handling), `cart-summary.test.ts` (4), `cart-pill.test.tsx`
  (2), plus `decideGuestRoute` coverage for flat menu/item routes and the anchored table
  entry regex. 738/738 passing repo-wide at the time of the original CAP-2 branch;
  rebase verification is tracked in the PR/build summary.

## Kiosk - simulated kiosk screen and ordering from the kiosk (issue #214)

- **Intent:** a tab enrolled as a `kiosk` device orders through the same
  guest screens as a table, with no table, no name/phone/PIN, and pays at the
  counter by token number. Backend: restiq-backend#138 (`POST
  /guest/v1/kiosk/sessions`, token-numbered `source: 'kiosk'` orders).
- **Entry:** `continueTargetFor` (`device/device-state.ts`) routes a kiosk
  to `kioskAttractPath(outletId, deviceId)` = `/qr/kiosk/[outletId]?device=`;
  the landing page's `deviceOpenHref` does the same (`LandingDevice` gained
  `outletId`). `decideGuestRoute` treats `/qr/kiosk/:outletId` as public,
  like the table entry point.
- **Kiosk pay + receipt (issue #220):** `qr/kiosk/kiosk-pay.tsx` on the
  kiosk placed screen. Offer, then `createOrFetchBill`, then tap
  (demo Approve / Decline - a decline never calls the API), then
  `payAll({ simulatedOutcome: "success" })`, then `fetchInvoice` and Paid. The
  backend records a kiosk session's tender as `card_terminal`
  (restiq-backend#144); the pay settles the session, and the invoice is still
  readable after that. "Print receipt" portals a thermal `KioskReceipt` into
  `#kiosk-receipt-tray` under the kiosk hardware (KioskFrame), revealed by the
  `kiosk-receipt-feed` keyframes (globals.css); reprints re-key it.
- **Kiosk order status (#547):** a token order's card on `/qr/status` reads
  "Collect when your number is called. If you have not paid yet, pay at the
  counter." (`status-order-collect-<orderId>`). The status feed carries no paid
  flag, so it no longer says a bare "Pay at the counter" after a card payment.
- **Kiosk menu + photos (issue #218):** `qr/menu/menu-view.tsx` renders a
  vertical category rail and a 2-column photo grid on a kiosk tab
  (`data-layout="kiosk"`), the list elsewhere. Each item shows `photoUrl`
  (letter tile when null) and a separate "+" button: `canQuickAdd`
  (`menu-state.ts` - available, no variants, no required group) POSTs
  `/qr/api/cart/lines` with quantity 1 and remounts the CartPill so its count
  updates at once; anything else opens the detail page. Photos come from the
  admin item drawer: resized in the browser (480 px JPEG, q0.8) and sent as a
  `data:image` URL in `photoUrl` (restiq-backend#142 validates it).
- **Console link:** the admin devices table (`admin/(shell)/devices/devices-table.tsx`)
  shows "Open kiosk" + a scan QR for an enrolled kiosk, linking the same
  `/qr/kiosk/[outletId]?device=`. That fresh tab has no stored enrolment, so
  `KioskFrame` treats the `/qr/kiosk/` path as a kiosk, and `KioskStart`
  writes the device to the tab after the backend accepts the start.
- **Attract screen:** `qr/kiosk/[outletId]/kiosk-start.tsx` - one
  `kiosk-start` button ("Tap to start your order"). POSTs
  `/qr/auth/kiosk { outletId, deviceId }` (device from `?device=`, falling
  back to the tab's stored enrolment) and `router.push("/qr/menu")`. A 403
  `kiosk_disabled` / 404 shows the backend's message in `kiosk-start-error`
  and never navigates; an un-enrolled tab is told to enrol first.
- **Heartbeat (#389):** `qr/kiosk-heartbeat.ts` `useKioskHeartbeat(outletId,
  deviceId)` POSTs `/qr/auth/kiosk/heartbeat` (-> `POST /guest/v1/kiosk/heartbeat`,
  restiq-backend#322) at once and every 30 s. `KioskStart` uses it on the
  attract screen and shows `kiosk-removed` ("This kiosk isn't in use") while
  the answer is 404 `not_found`; `KioskChrome` uses it on the ordering screens
  and ignores the answer. Never both on one screen; a table guest never beats.
- **Auth routes:** `qr/auth/kiosk/route.ts` forwards to the backend and sets
  the usual `guest_session` + `guest_display` cookies (`tableId: ""`,
  `pin: ""`, `guestName: "Kiosk"`) so every later screen parses them
  unchanged; `qr/auth/kiosk/end/route.ts` clears both (the server session
  idles out - there is no guest-side close).
- **Kiosk mode:** `qr/kiosk-session.ts` - `isKioskTab()` is simply "this
  tab's stored device is a kiosk" (`device/device-state.ts`), the same
  sessionStorage record enrolment already writes; `kioskHomePath()`,
  `endKioskSession()` (POST end, then home). Used by:
  - `qr/kiosk-chrome.tsx`, mounted in `qr/layout.tsx`: renders nothing on a
    non-kiosk tab or on the attract screen; otherwise a slim "Self-service
    kiosk · Start over" bar (`kiosk-start-over`) and a 90 s idle reset
    (`IDLE_MS`; pointer/key/touch/scroll push it back; reduced to a
    `useSyncExternalStore` read so SSR never sees sessionStorage). A kiosk
    tab redirected to bare `/qr` (expired session) goes straight back to its
    attract screen.
  - `cart-screen.tsx`: heading "Your order" on a kiosk; the placed
    confirmation shows the token as the headline (`cart-placed-token`,
    "Pay at the counter…") with a `cart-kiosk-done` button instead of
    Request bill. `PlacedOrderView` gained `tokenNumber`, nullable
    `tableId`, `source: "qr" | "kiosk"`.
  - `status-screen.tsx`: `status-order-token-<id>` line when the order has a
    token; Request bill hidden for token orders and on a kiosk tab.
    `GuestOrderStatusView` gained `tokenNumber`.
- **Looks like a kiosk:** `KioskFrame` (`qr/kiosk-chrome.tsx`, wraps the whole
  guest layout) draws the standing unit on a kiosk tab: white bezel with a
  camera, a 9:16 portrait screen capped at `min(82vh, 56rem)`, a hardware
  panel under it (receipt printer slot, card reader, barcode scanner -
  decorative, `kiosk-hardware`), then the neck and floor plate. The screen
  has `transform: translateZ(0)`, which makes it the containing block for
  the guest screens' `position: fixed` bars (item detail's Add to Cart, the
  cart pill, the checkout sheet), so they pin to the glass; an inner
  scroller caps every `min-h-screen` to the glass height. The element tree
  is identical on every tab - non-kiosk tabs get `display: contents` - so
  hydration never remounts a page. The attract screen is a full-bleed
  amber-to-red poster ("Hungry? Order here.") whose whole surface is the
  one `kiosk-start` button, with a pulsing "Tap to start your order" pill.
- **Idle warning and Start over confirm (issue #555):** 15 s before the 90 s idle reset a
  "Still ordering?" overlay (`kiosk-idle-warning`) counts down with a large `kiosk-idle-continue`
  "Keep ordering" button; any touch restarts the idle time. "Start over" (44px) asks first
  (`kiosk-start-over-confirm`, "Keep my order" / "Start over") when the cart has items, and
  starts over at once on an empty cart. Both dialogs render without a portal to keep `.qr-theme`.
- **Tests:** `kiosk-start.test.tsx`, `auth/kiosk/route.test.ts` (start +
  end), `kiosk-chrome.test.tsx` (idle reset with fake timers, start over,
  bare-/qr bounce), updated device/landing/cart/status tests.
- **Not built:** card payment at the kiosk (the order is settled at the POS
  counter by token), customer display, per-outlet idle timeout.

## QR special instructions (issue #363, G10)

Item detail offers a labeled "Special instructions (optional)" shadcn Textarea
(`qr-item-note`), capped at 200 characters with a character counter. Add to cart
trims the note and omits it when blank. The shared cart shows returned notes below
their item (`qr-cart-line-note`). `CartLineView.note` is optional and nullable, so
responses from backends without this field continue to work. Persistence and
copying the note to the kitchen order require restiq-backend#231.

Unit tests cover trimmed notes, empty and whitespace-only omission, the textarea
limit/counter, and cart notes alongside lines without notes.

## Guest minors (#385)

- **Order number on Order Status:** a table order shows "Order 1", "Order 2"... by when it
  was placed in the session (oldest = 1, `orderNumbers` in `status-state.ts`); a kiosk order
  shows "Order {pickup number}" in the big type with "Pay at the counter". The internal order
  id is never shown. testids `status-order-id-<id>`, `status-order-token-<id>` kept.
- **No phone at the start:** the welcome form asks for the name only; `/qr/auth/start` no
  longer validates or sends a phone (`POST /guest/v1/sessions` takes `phone?`). The optional
  phone at checkout is unchanged.
- **Empty menu:** no dishes and no combos shows `qr-menu-empty-all` ("The menu isn't ready
  yet" / "Please ask a member of staff to take your order."), with no search box or tabs.
  An empty search or category still shows `qr-menu-empty`.
- **Veg marker and description:** shared `components/veg-marker.tsx` (`role="img"`, green
  `veg` / red `non_veg`, nothing for null). Menu card: marker beside the name
  (`qr-menu-item-veg-<id>`), description under it (`qr-menu-item-description-<id>`, 2 lines,
  1 on kiosk). Dish page: `qr-item-detail-veg`, full `qr-item-detail-description`; no
  description element when empty. Till tiles show the marker (`item-tile-veg-<id>`), no
  description. Owner's dish editor: optional Description textarea (`item-description-input`,
  max 300; empty clears it). All new fields are optional so an older backend still works.
- **Category kept:** the chosen category id is remembered in `sessionStorage`
  (`qr-menu-category`) and restored when it still has dishes or combos; not stored on a kiosk
  tab; every storage access is in try/catch.
- **Simulator "Guest QR":** no hard-coded table. The preset path is
  `NEXT_PUBLIC_SIMULATOR_GUEST_QR_PATH` or empty; when empty, clicking it focuses the custom
  path box with a hint ("Paste the table's QR link (Owner console → Tables)."). The custom box
  also accepts a full http(s) link, keeping only its path + query; a `/qr/t/...` path opens
  as a 390x844 "Guest QR".

## Guest navigation between screens (#509)

- **My orders:** the menu (sticky header) and the cart (next to "Add more items") always show
  a "My orders" text link (`guest-my-orders-link`) to `/qr/status`, so order status and, from
  there, each order's "Request bill" stay reachable after the one-time placed confirmation,
  a refresh or reopening the tab. It is shown even with no orders yet - the status screen has
  its own empty state.
- **Back to menu:** the status screen shows `status-back-to-menu` above the heading when there
  are orders (the empty state keeps `qr-status-browse-menu`); checkout shows
  `checkout-back-to-menu` on the bill, the settled panel and the error panel.
- The per-order "Request bill" link on the status screen (`status-request-bill-<id>`) already
  existed and is unchanged. All new links are `inline-flex min-h-11` (44px tap height).

## Re-scan and greyed-button hints (#571)

- **Re-scan continues the session:** the table entry page (`/qr/t/{outlet}/{table}`,
  `page.tsx`) reads the `guest_session` and `guest_display` cookies. When the token is live
  and the display cookie names the SAME outlet and table, it passes `canContinue` to
  `WelcomeFlow`, which shows a primary "Continue your order" link (`qr-entry-continue`,
  `min-h-12`, to `/qr/menu`) above the welcome form while it is on the start or join form.
  The form stays - someone else may be using the same phone. A session for another table
  or outlet is ignored.
- **Item detail:** while "Add to Cart" is greyed for a missing required choice, one line
  above it says which: "Choose Portion to continue" (variants not picked) or "Choose <group
  name> to continue" (first unmet required modifier group) - `qr-item-detail-missing-choice`.
- **Welcome form:** while the name is empty, "Enter your name to start" (`qr-name-hint`) shows
  under the name field (linked with `aria-describedby`).
- **Not done:** an "Added" notice on the menu after adding from item detail. The menu's notice
  is local state in `menu-view.tsx` that the detail page cannot reach without a new
  hand-off (query param or storage), so it was left out.
