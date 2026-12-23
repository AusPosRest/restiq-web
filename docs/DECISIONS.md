# Architecture Decision Records - NiftyPOS web

Format per `coding-standards/conventions/issue-workflow.md`. The backend's
cross-cutting rules live in the architecture spine
(`restiq-design/docs/architecture/architecture-Restiq-2026-08-24/ARCHITECTURE-SPINE.md`,
AD-1 to AD-18); the records below are the payments slice (web epic #177,
backend epic restiq-backend#129) and the web-specific choices that fall out
of it. Full design: `wiki/features/payments.md`.

## ADR-001 - 2026-09-09 - An electronic payment is an intent first, a tender second

**Context:** `Tender` rows are insert-only past finalisation (AD-14) and
today are written only inside `POST bills/:id/finalize`. Real rails move
money *before* a cashier finalises (a guest pays their share; a customer
scans a QR), and a provider's result can arrive late, twice, or never.
**Decision:** Add a mutable-in-status `payment_intents` row per attempt. A
`Tender` is inserted only inside the transaction that moves an intent to
`succeeded`, or by the cashier for cash / manual UPI. A DB `CHECK` makes an
electronic tender without an intent impossible. `commitFinalize` is
unchanged except for a new 409 while any intent on the bill is pending.
**Alternatives considered:** Writing the tender at creation and deleting it
on failure (breaks insert-only and leaves a window where a bill can
finalise on money that never arrived); a `Tender.status` column (turns the
insert-only money-path table into a mutable one).
**Consequences:** One new table on the write path; the web's
`PendingTender` list stays for cash / manual only and electronic tenders
appear from the server after confirmation.

## ADR-002 - 2026-09-09 - Nothing counts as settled until the provider says so server-side (FR-51)

**Context:** Razorpay Checkout and UPI apps hand the browser a "success"
that can be spoofed or can precede a failed capture.
**Decision:** The client's result is stored as `clientResult` and only
triggers a status check. `succeeded` is reachable solely through
`confirmIntent`, fed by a verified webhook, a server-side status poll, the
expiry sweep's last look, or the `simulate` endpoint on the simulated
provider. An intent with a client result that never confirms files an
`unconfirmed_intent` exception.
**Alternatives considered:** Trusting the Checkout signature returned to the
browser (valid for Razorpay, but still a client-supplied assertion and not
generalisable to other rails).
**Consequences:** A confirmation round-trip of a few seconds on the guest
and POS screens, hidden behind the existing polling shape.

## ADR-003 - 2026-09-09 - Razorpay for India v1, reached with `fetch`, no SDK

**Context:** PRD names UPI-first India rails (dynamic QR default, intent,
Lite) and Razorpay/Ezetap + Pine Labs terminals; MDR on UPI is zero, so the
rail is cost, not revenue. The backend has a deliberate dependency
discipline (Prisma via adapter, no ORM sprawl).
**Decision:** `RazorpayProvider` uses five REST endpoints (Orders, QR Codes,
Order payments, Payments refund, QR close) and one HMAC over Node 22's
built-in `fetch` and `crypto`. No `razorpay` npm package.
**Alternatives considered:** Cashfree / PhonePe PG (fewer POS QR features);
the official SDK (one more dependency for five calls, and it hides the
raw-body handling the webhook needs).
**Consequences:** We own the request shapes; a provider API change is a
one-file edit with unit tests against the stub.

## ADR-004 - 2026-09-09 - The simulated payment is a provider, not a demo branch

**Context:** `src/guest/bills` has `SimulatedPaymentDto { simulatedOutcome }`
and the Q6 sheet has "Simulate success / failure" buttons; UJ-5's e2e and
the demo tenants depend on them.
**Decision:** `SimulatedProvider` implements the same `PaymentProvider`
interface; its "webhook" is `POST …/payment-intents/:id/simulate`, which
404s unless the tenant's provider is `simulated`. The demo badge stays
whenever the provider is simulated.
**Alternatives considered:** Keeping a parallel simulated code path beside
the real one (two money paths - exactly what AD-18 forbids).
**Consequences:** Every e2e suite runs on the simulated provider with no
network; switching a tenant to Razorpay is a settings change.

## ADR-005 - 2026-09-09 - Webhooks are a ledger first, an action second

**Context:** Providers redeliver, reorder, and occasionally forge-test
webhooks; a double `payment.captured` must not write two tenders.
**Decision:** Insert into `payment_events` (unique `(provider,
providerEventId)`) before any processing; a duplicate is answered 200 with
no side effects; processing errors are stored on the event and retried by
the reconcile sweep; the response is 200 once persisted so the provider
stops redelivering. Signature is verified over the raw body with a
timing-safe compare; failures are stored with `signatureValid=false`.
**Alternatives considered:** Processing inline and relying on the intent's
terminal state to absorb duplicates (works for captures, not for
refund/QR-closed events that carry no intent state to check).
**Consequences:** One append-only table; the reconcile sweep doubles as the
retry loop.

## ADR-006 - 2026-09-09 - Provider secrets are per tenant, encrypted at rest, write-only to clients

**Context:** NiftyPOS is multi-tenant; each restaurant group has its own
Razorpay account; NFR-9 keeps payment data in region.
**Decision:** `payment_provider_configs` (one per tenant) stores
`keySecretEnc` / `webhookSecretEnc` as AES-256-GCM ciphertext under a
per-region `PAYMENTS_ENCRYPTION_KEY`. The admin API returns only
`hasKeySecret` / `hasWebhookSecret`; a blank secret on PUT means "keep".
The ops console reads provider/mode through `operator_read` and never
decrypts.
**Alternatives considered:** Platform-wide keys (would make NiftyPOS the
merchant of record - the aggregator posture the PRD rules out); a secrets
manager service (right later; env-keyed AES is enough for one region and a
handful of tenants, and the migration path is a re-encrypt script).
**Consequences:** Key rotation is a scripted re-encrypt; secrets never
appear in logs, views, or audit payloads.

## ADR-007 - 2026-09-09 - Online payments are an outlet capability, `online_payments`

**Context:** `OutletCapability` already gates QR ordering (`qr_ordering`)
with free-text keys and a UI that renders known keys with defaults.
**Decision:** Add the canonical key `online_payments`. Absent or disabled:
POS offers cash + manual UPI only, Q6 shows "Pay at counter" only, every
intent endpoint 403s `online_payments_disabled`. No schema change.
**Alternatives considered:** A column on `Outlet`; a tenant-level toggle
(a group with one outlet on a legacy terminal needs per-outlet control).
**Consequences:** `KNOWN_CAPABILITY_KEYS` in `capability-state.ts` gains one
entry with a label and description.

## ADR-008 - 2026-09-09 - POS electronic rail v1 is a dynamic UPI QR, not a card terminal

**Context:** PRD's POS tenders include UPI dynamic QR (default), integrated
card terminals, wallets, gift cards, house accounts. Terminals are
device-side SDK integrations that belong to the native Android build;
the web prototype is a browser.
**Decision:** Ship `upi_qr` (Razorpay single-use, fixed-amount QR, closed at
expiry) on P5 and P13. Declare `card_terminal` in the rail enum and the
provider `capabilities()` so the UI can show it disabled with the
provider's reason; no implementation.
**Alternatives considered:** Razorpay Checkout on the POS tablet (customer
would have to type on the cashier's device - wrong hardware story).
**Consequences:** The QR image comes from the provider; the POS never
composes a UPI string itself, so the payee VPA and amount are the
provider's, not ours.

## ADR-009 - 2026-09-09 - No Zustand; state stays in `*-state.ts` modules

**Context:** Workspace standards name Zustand for client state. This repo
never adopted it: 60+ `*-state.ts` modules hold pure, unit-tested logic and
views keep React state, and every realm is lint-isolated (AD-4).
**Decision:** The five payment "stores" follow the existing pattern
(`src/lib/payment-intent.ts` shared; one per-realm module each). Reuse over
a new dependency.
**Alternatives considered:** Introducing Zustand for payments only (a
second state idiom in one codebase, and cross-realm stores would have to
live in `src/lib` anyway).
**Consequences:** No new dependency; polling hooks stay per screen in the
`use-*-poll.ts` shape.

## ADR-010 - 2026-09-09 - Clients poll intents; no push channel

**Context:** The QR surface already polls cart / status at 5 s; the spine
lists push as a non-goal for the web prototype.
**Decision:** `nextIntentPollMs`: 2 s for the first 30 s, then 5 s until a
terminal status or expiry; merges are monotonic (`mergeIntentPoll` never
regresses a terminal status). A `GET` on an intent may lazily expire it and
may trigger a provider status check.
**Alternatives considered:** SSE / WebSocket from the webhook (a new
infrastructure piece for a few seconds of latency).
**Consequences:** Worst-case confirmation latency on screen ≈ poll interval
+ provider webhook latency.

## ADR-011 - 2026-09-09 - An expired intent that the provider later captures still records the tender

**Context:** A guest can complete a UPI payment seconds after the QR /
order expired on our side; the money moved.
**Decision:** `confirmIntent` accepts `expired → succeeded`. An exception is
filed only if the captured amount differs from the intent's. Every other
move out of a terminal state is refused.
**Alternatives considered:** Refusing late captures and auto-refunding
(double the provider traffic and a worse guest experience for a race we
can simply record).
**Consequences:** The "terminal is terminal" rule has exactly one
documented exception; the client's monotonic merge treats `succeeded` as
the highest rank so it never flickers back.

## ADR-012 - 2026-09-09 - Refund allocation is explicit, per original tender

**Context:** PRD: refund method limited to the original tender(s). A bill
can carry cash + UPI QR + a guest's UPI intent.
**Decision:** `POST bills/:id/refund` takes `allocations: [{ tenderId,
amountMinor }]` that must sum to the credit note's total, each ≤ that
tender's remaining refundable amount; cash allocations become `manual`
refunds, electronic ones call the provider. The web's refund view previews
the allocation per tender before the manager PIN step.
**Alternatives considered:** Proportional auto-allocation (hides a choice
the cashier is accountable for, and rounds badly on small partial refunds).
**Consequences:** One more field on an existing DTO; the credit note stays
the record even if a provider refund fails (exception filed).

## ADR-013 - 2026-10-11 - Simulated devices are top-level windows, not frames

**Context:** the simulator's iframe canvas put each device on its own `sim-<id>.localhost` origin, a different site from the page. Every session cookie is `SameSite=lax`, which browsers drop when set inside a cross-site frame, so no device could sign in (PE-26 / CU-25).
**Decision:** each device opens with `window.open` on its own origin, top-level, so lax cookies work unchanged. The simulator page keeps only the device list (Focus, Close, Re-open, Remove, status). Session cookies are not loosened to `SameSite=None`.
**Consequences:** no side-by-side canvas; the browser's own window management replaces it. Pop-up blockers must allow the simulator page (the page says so when a window is blocked).

## ADR-014 - 2026-10-11 - Test mode is per tenant and read from the API

**Context:** demo tenants need simulated payments and mail on a server where the simulator is off, and must be visibly marked (restiq-backend#213).
**Decision:** the web never decides Test mode itself; it reads `testMode` from `GET /admin/v1/tenant`, `GET /pos/v1/tenant`, the ops tenant views and each invoice. A failed lookup shows no badge.
**Consequences:** one extra small request per console header mount. The invoice's own `testMode` keeps an old test invoice marked after the tenant goes Live.


## ADR-015 - 2026-10-22 - Host the web app on Cloudflare Workers (#397)

**Context:** every tenant gets its own subdomain of `dailypos.shop`, so production needs a wildcard certificate. The zone's DNS is on Cloudflare with SSL mode Full (strict). Vercel only issues a wildcard certificate when the domain uses Vercel's nameservers, which would mean moving DNS off Cloudflare.
**Decision:** deploy the Next app as a Cloudflare Worker with `@opennextjs/cloudflare`, routed on `dailypos.shop/*` and `*.dailypos.shop/*`. Cloudflare's edge certificate covers the wildcard and DNS stays where it is. `api.dailypos.shop` is excluded with a script-less route. No incremental cache (R2/KV): every page reads live data.
**Alternatives considered:** Vercel with Vercel nameservers (moves DNS); Vercel behind the Cloudflare proxy (Vercel can't issue the wildcard origin certificate that Full (strict) needs).
**Consequences:** `src/proxy.ts` runs as OpenNext's Node.js middleware, which OpenNext flags as experimental. `NEXT_PUBLIC_*` values come from the committed `.env.production`; `PROXY_SHARED_SECRET` is a Wrangler secret. `vercel.json` stays for now.

## ADR-016 - 2026-12-11 - Retry failed reads in the browser; stay on Workers Free until customers (#486)

**Context:** On the Workers Free plan (10 ms CPU per request) Cloudflare kills some
requests, which leaves a Worker instance broken; about 1 request in 5 then fails
until the instance is recycled. No config or code change removes a plan limit:
the `no_handle_cross_request_promise_resolution` flag only turned the fast error
into a hang (tested on dev, not kept).
**Decision:** The owner keeps the Free plan until real customers are onboarded.
Until then every read (`GET`) made through the request helpers is sent again up to
three times on a network failure or a 500/502/503/504 (`fetchRetry` in
`src/lib/fetch-retry.ts`). Writes are sent once: a repeat could add a line or take a
payment twice, and the web app cannot tell whether a failed write reached the API.
The retry is in the browser, not in the proxy routes, because a retry inside the
same broken Worker instance fails again.
**Consequences:** Read failures drop from about 1 in 5 to almost none, at the cost
of extra requests against the Free plan's 100,000 a day. Failed writes and failed
full-page loads still surface. Moving to Workers Paid before go-live is required;
the retry can stay as cover for ordinary network blips.


## ADR-017 - 2026-12-14 - Rebrand to NiftyPOS (visible text only) (#598)

**Context:** The product is now sold as NiftyPOS (niftypos.com.au, app.niftypos.com.au, info@niftypos.com.au); RESTIQ was the working name.
**Decision:** Change only what people see: page titles and metadata, the web manifest, landing, owner/operator consoles, POS, kitchen display, device and QR screens, the public guide, placeholder and contact emails, and the logo letter (R becomes N). Keep every technical name: env vars (`RESTIQ_*`), `x-restiq-*` headers, cookie and localStorage keys, `window.restiqDesktop`, repo and package names, route paths, `data-testid`s and the Windows installer URL (the renamed installer does not exist yet). Older changelog and wiki entries are history and stay as written.
**Consequences:** Renaming the technical names later is a separate, breaking change (existing sessions, desktop bridge, deployed env). The demo video and image assets still show the old name until replaced.


## ADR-018 - 2026-12-16 - Two builds of the till and kitchen screens: hosted, and a static app build that calls the API directly (#608)

**Context:** Every `/pos`, `/kds` and `/device` screen is served by the hosted site and every
request goes through its routes (`/pos/api`, `/kds/api`, `/device/api`, `/pos/auth/*`). When the
web host fails (#486) tills stop although the API is healthy, and the Android app, a Trusted Web
Activity of the same pages, stops with them.
**Decision:** One codebase, two builds.
- **Hosted build** (`pnpm build`): as before. Session in httpOnly cookies, same-origin routes,
  `src/proxy.ts` as the guard. No token reaches browser code and nothing new is stored.
- **App build** (`pnpm build:app`, `NEXT_PUBLIC_DIRECT_API=1`): a static export of only `/pos`,
  `/kds`, `/device` and a start page, built from a pruned copy of the project
  (`scripts/build-app.mjs`) into `out-app/`. The browser calls `NEXT_PUBLIC_API_URL` itself
  (`/pos/v1`, `/kitchen/v1`, `/device/v1`) with `Authorization: Bearer`. The mode is one constant
  (`src/lib/direct-api.ts`) and each helper branches where it builds its request.
- Both builds read who is signed in from `PosSessionProvider` (`src/app/pos/pos-session.tsx`):
  seeded from the `pos_staff` cookie by the layouts in the hosted build, read from storage in the
  app build, where the provider is also the guard (same `decidePosRoute` rules).
- A static export cannot have a page per order, so the id moved from the path to the query in
  both builds: `/pos/orders?orderId=`, `/pos/orders/settle?orderId=`, `/pos/orders/refund?orderId=`,
  `/pos/bills/invoice?billId=`, `/kds/station?stationId=`. The hosted build redirects the old addresses.

**Token storage:** the app build keeps the POS token (12 h, `aud: pos`) with the staff and outlet
names in `localStorage` (`pos:session`). A static bundle has no server to hold an httpOnly cookie,
and a cookie set by the API would be third-party to the app's origin. This is acceptable there
because the bundle ships inside the app: every script on the page is ours, built at release time,
with no third-party script and no user-written HTML on these screens, so the usual way a token
leaves `localStorage` (injected script) has no entry point; the storage belongs to the app's own
WebView, not a shared browser profile; the token is short-lived, limited to the POS realm, and
the owner can end it (session version, device removal) from the console. Sign out and Lock clear
it. The hosted build is unchanged on purpose: on the open web an httpOnly cookie is the stronger place.
**Alternatives considered:** a service worker that caches the hosted pages (still needs the web
host for every API call; stale-cache risk on a till); a second small server just for the proxy
routes (another thing to keep up, which is the problem being solved); a separate native or
single-page app (two codebases for the same screens).
**Consequences:**
- **The API must stay backward compatible with app versions in the field.** The hosted site and
  the API deploy together; an installed app updates when the store and the device get round to
  it. A change to `/pos/v1`, `/kitchen/v1` or `/device/v1` that an older bundle cannot read needs
  a new field or version, not an edit in place, until that app version is retired.
- Release bundles call the backend's own address (`pnpm build:app:release`, `restiq-backend.fly.dev`),
  not `api.niftypos.com.au`, which goes through Cloudflare. The address is fixed in every installed
  app, so the Fly app cannot be renamed or moved while those versions are in use.
- The API must allow the app's origin (CORS, with the `authorization` and `content-type` headers).
  Rate limits and the wrong-PIN lock now see the device's own address, not the web server's.
- The app build cannot send the signed tenant-address headers the hosted routes add
  (`x-restiq-tenant-host`, signed with a secret that must not ship in a bundle). The API has to
  accept POS and kitchen requests without them; the token's own tenant is then the boundary.
- Sign-in needs the tenant from the till's enrolment; there is no `POS_TENANT_ID` or address
  fallback. An app that was never enrolled is sent to `/device`.
- Printing: receipts still go through `printPage()`, which calls `window.print()` outside the
  Windows app. An Android WebView does nothing with that unless the host app handles it.
- Links: the app carries only the three surfaces. The kiosk, owner console and guest pages are
  not in it, so an enrolled kiosk's "Continue" (`/qr/kiosk/...`) has nothing to open there.
  Hard navigations must end in `/` (`/pos/login/`): pages are folders in the export.
- Next writes its assets under `/_next/`; the folder must be served from the root of an origin.

## ADR-019 - 2026-12-23 - The app build shows what it loaded last when the server cannot be reached, view only (#610)

**Context:** With no answer from the API, a till or kitchen screen lost its tables, menu and orders
(always after a restart), while the header still said "Online". Taking orders offline is the Windows
hub's job; this is only about still seeing them.
**Decision:** One request path, `src/lib/till-api.ts`, now sits behind both `posApi` and `kdsApi`. It
saves good answers, puts the saved one on the error when no answer came, and refuses changes while the
server is known to be down. A screen has to ask for saved data (`usePosLoad(..., { keepLast: true })`),
so bill, payment and refund screens, which do not ask, keep the plain error.
- **What counts as no answer:** the request failed or timed out, or a 502 or above without an error from the API.
  Any answer from the API (401, 403, 404, 500 with its JSON) is shown as that, never covered by saved data.
- **What is saved:** an allow-list in `src/lib/last-loaded.ts`: menu, table map, open orders, each order
  opened, kitchen stations and boards. Never bills, payments, shifts, attendance or tokens. Guest names
  and ids, and inline menu photos, are taken out first. A change that returns the order updates its saved copy.
- **Whose it is:** each entry carries the restaurant, outlet and staff ids from the session token and is only
  read back for the same three, with a token that has not expired. All of it is deleted on sign out, Lock, clock
  out, the next sign-in, a session ended by the API or by the clock, and unlinking or un-enrolling the device.
- **Age limit:** 12 hours, the longest a till session lasts.
- **Storage:** `localStorage`, next to the session it belongs to, so both are cleared together and at once. A menu is
  tens to hundreds of KB without photos, against about 5 MB. When full, it starts over with the newest answer.
- **App build only.** The hosted site cannot open without its web host anyway, runs in shared browsers, and keeps
  its session out of reach of page code, so saved data there could not be tied to it. It only gets the pill fix.
- **Coming back:** while down, `src/lib/server-link.ts` asks `hub/status` every 3 seconds; the first answer makes
  every screen load live data. Changes stay off until that data has landed.
**Alternatives considered:** IndexedDB (no size worry, but asynchronous: clearing on Lock could be cut short, and
more code); a service worker (does not fit bearer-token calls to another origin, and is hard to tie to a person);
changing every screen; queueing changes (ruled out: that is the hub).
**Consequences:**
- An order never opened on that till since sign-in is not saved, and shows the plain error.
- A read that has a saved copy gives up after 8 seconds. On a very slow line the till can go view only although the
  server is up.
- Saved answers are read back by the same app within 12 hours. If a release changes the shape of one of these
  answers, raise the number in `LAST_LOADED_PREFIX`.
