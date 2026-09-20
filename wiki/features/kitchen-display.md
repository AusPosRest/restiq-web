# Kitchen Display (KDS) - web

## Capabilities

- **CAP-2** Station queue - a cook sees their station's queued tickets
  oldest-left, with ageing colors from the station's own threshold, and can
  bump, recall, or refire.
- **CAP-3** Expo view - the expo sees each order re-consolidated across every
  station it touched: per-station readiness, an item roll-up, and a
  Waiting-On panel listing exactly the not-yet-bumped items.
- **CAP-5** All-day production summary - the kitchen sees live per-item
  production counts across all open (queued) tickets, sorted highest-count-
  first, that decrement as items bump within the same ~5s poll cycle.

CAP-1 (ticket domain, routing, fire-on-send) is backend-only, shipped in
restiq-backend PR #70 (issue #67) - this story consumes it verbatim. CAP-3
(Expo), CAP-4 (Bumped/recall) are later sibling stories; those still only get
the shell/nav slots established by issue #66.
- **CAP-4** Bumped view and recall - bumped tickets remain visible,
  newest-bumped-first, with their full recall history, and a single tap
  recalls one back to its source station.

CAP-1 (ticket domain, routing, fire-on-send) is backend-only, shipped in
restiq-backend PR #70 (issue #67) - this story consumes it verbatim. CAP-3
(Expo), CAP-5 (All-day summary) are later sibling stories; the shell story
(#66) only established the shell/nav slots for them.
restiq-backend PR #70 (issue #67) - this story consumes it verbatim. CAP-4
(Bumped/recall) is a later sibling story; it still only gets the shell/nav
slot established by issue #66.

## What's built

- `/kds` route group, a sixth disjoint surface that **reuses the pos auth
  realm** (SPEC/AD-16: "auth realms separate principal types, not screens").
  `src/proxy.ts` routes `/kds/:path*` through the same `decidePosRoute` as
  `/pos` - a missing/expired `pos_session` redirects to the existing
  `/pos/login?next=<the /kds path>`. `src/lib/pos-session.ts`'s
  `sanitizePosNextPath` was widened to also accept `/kds` so that
  `next=` round-trips back through the same login page after a real PIN
  sign-in.
- `src/app/kds/api/[...path]/route.ts` - server-side pass-through to the
  backend's real, merged `/kitchen/v1/*` (restiq-backend#70), forwarding the
  same `pos_session` cookie as a bearer token. Mirrors `/pos/api/[...path]`
  exactly; only the upstream path prefix differs.
- `src/app/kds/api.ts` - typed client (`KdsApiError`/`kdsApi`,
  `listStations`/`stationQueue`/`bumpTicket`/`recallTicket`/`refireTicket`),
  shapes copied verbatim from `restiq-backend/src/kitchen/tickets.dtos.ts`.
- `src/app/kds/layout.tsx` - the `.kds-theme` wrapper (`#0E0E10` base,
  Hanken Grotesk/Inter/Public Sans), reads the `pos_staff` cookie
  server-side (same stand-in POS uses - no session read-back endpoint
  exists) to resolve the display's outlet, handed down via
  `KdsOutletProvider`/`useKdsOutlet()`.
- Station picker (`src/app/kds/page.tsx` + `kds-entry.tsx` +
  `kds-entry-state.ts`): fetches the outlet's stations, checks the saved
  choice (`kds-station-storage.ts`, `localStorage` key
  `kds:station:<outletId>`), and either redirects straight into that
  station's queue or shows the picker. Falls back to a synthetic "Unrouted
  tickets" option when the outlet has zero real stations (restiq-backend's
  documented zero-station edge case). `?reselect=1` forces the picker again
  - that's what the header's "Change station" control links to.
- `src/app/kds/(shell)/kds-header.tsx` - the shared quiet header every mode
  renders: current station/mode title, Station/Expo/Bumped/All-Day nav,
  Change station, Sign out. Bumped
  (`src/app/kds/(shell)/bumped/page.tsx`) is still a real route rendering a
  `ComingSoon` placeholder - inert until story 4 (issue #71) replaces it.
  Expo (`src/app/kds/(shell)/expo/page.tsx`) is real as of this story (K2,
  issue #70); All-Day (`src/app/kds/(shell)/all-day/page.tsx`) is real as of
  K4 (issue #72).
- K1 Station Queue (`src/app/kds/(shell)/station/`):
  - `station-queue-state.ts` - pure logic: `ageingLevel` (blue/yellow/red),
    `formatElapsed`, `sortOldestFirst`, `orderTypeLabel`,
    `ticketDisplayNumber`, `groupLinesByBatch` (ADD-ON section grouping).
  - `use-station-queue.ts` - the ~5s poll, stale-on-failure (never
    blank-and-repaint), with a `refresh()` escape hatch for immediate
    re-polling after a mutation.
  - `use-ticket-actions.ts` - bump/recall/refire with a per-ticket
    pending lock (blocks double-tap) and one automatic retry on failure
    before surfacing a re-tappable error.
  - `ticket-card.tsx` - the load-bearing `TicketCard`: header (order
    number, table/type, large tabular elapsed time), ADD-ON-separated line
    groups, seat tags, struck-through-red VOID lines, RECALLED banner
    (`ticket.recalled`, real data), Bump/Refire (queued) or Recall (bumped).
  - `station-queue-screen.tsx` - ties it together: reconnecting notice on
    poll failure, skeleton on first load, calm "No open tickets" empty
    state, the oldest-left ticket rail.
- K2 Expo View (`src/app/kds/(shell)/expo/`), CAP-3, issue #70:
  - `expo-state.ts` - pure logic: `rollUpItems` (quantity-summed items per
    station, across the original fire and any ADD-ON batches, voided lines
    dropped), `readyProgress` ("X of Y ready" from the real per-station
    `ready` flag), `oldestUnbumpedTicket` (the order's own ageing clock -
    the firedAt/stationId of its oldest still-queued ticket across every
    station, null once fully ready), `buildWaitingOnEntries` (flattens each
    order's authoritative `waitingOn` lines into panel rows with
    station/table/firedAt context looked up from that order's own station
    tickets), and `sortOrdersOldestFirst`.
  - `use-expo-board.ts` - the same ~5s poll shape as `use-station-queue.ts`
    (stale-on-failure), polling `GET .../expo` instead of a station queue.
  - `expo-order-row.tsx` - `ExpoOrderRow`: one order's header (number,
    table/type, elapsed clock from `oldestUnbumpedTicket` or a "Ready"
    badge once fully bumped), per-station readiness chips (green + the word
    "Ready" once `ExpoStationEntryView.ready`, "Cooking" otherwise - color
    never stands alone), and the per-station item roll-up.
  - `waiting-on-panel.tsx` - `WaitingOnPanel`: oldest-first list of exactly
    the not-yet-bumped, non-voided items, each with its own ageing-colored
    elapsed clock and station/order/table context.
  - `expo-screen.tsx` - ties it together: same reconnecting-notice/skeleton/
    empty-state shapes as `station-queue-screen.tsx`, an order rail plus the
    Waiting-On sidebar.

- K4 All-Day Production Summary (`src/app/kds/(shell)/all-day/`, CAP-5,
  issue #72):
  - `all-day-summary-state.ts` - pure logic: `sortHighestCountFirst`
    (highest-count-first; this story's documented sort choice - the
    backend's `GET .../all-day-summary` returns alphabetical-by-name, see
    Key decisions below).
  - `use-all-day-summary.ts` - the same ~5s poll shape as K1's
    `use-station-queue.ts` (stale-on-failure, never blank-and-repaint).
  - `all-day-summary-screen.tsx` - the `AllDayCountGrid`: one tile per item
    (large tabular-numeral count + item name), reconnecting/load-failed
    notices identical in wording to K1's, skeleton on first load, calm
    "No open tickets" empty state.
  - `page.tsx` renders the screen directly, mirroring K1's
    `station/[stationId]/page.tsx` shape.
## What's built (continued: K3 Bumped View and recall, issue #71)

- `src/app/kds/api.ts` gained `BumpedTicketView` (`TicketView & { recallHistory:
  string[] }`) and `bumpedTickets(outletId)` (`GET
  /kitchen/v1/outlets/:outletId/bumped`, restiq-backend#70's real, merged
  `bumped()` - shapes read directly from `tickets.service.ts`/`tickets.dtos.ts`,
  not guessed).
- `src/app/kds/(shell)/bumped/`:
  - `bumped-view-state.ts` - pure logic: `sortBumpedNewestFirst` (defensive
    client re-sort, same precedent as K1's `sortOldestFirst`),
    `formatBumpedSummary` (the static "Bumped hh:mm · took m:ss" line - see
    the clarity pass below) and `formatRecallSummary` (recall history as one
    quiet "Recalled Nx · last hh:mm" fact instead of a per-recall list).
  - `use-bumped-queue.ts` - the ~5s poll, stale-on-failure, `refresh()` for
    immediate re-polling after a recall - identical shape to K1's
    `use-station-queue.ts`, per the shell story's documented poll convention.
  - `bumped-view-screen.tsx` - ties it together: reconnecting/failed notices,
    skeleton, calm "No bumped tickets" empty state, and the newest-bumped-left
    rail. Recall reuses K1's `useTicketActions` (same one-tap, one-retry
    contract); bump/refire are no-ops here since `TicketCard` only renders
    Recall for a `status: "bumped"` ticket.
  - `page.tsx` - replaces the shell story's `ComingSoon` placeholder.
- `TicketCard` (`station/ticket-card.tsx`) gained two optional props,
  `bumpedSummary?: string` and `recallSummary?: string | null` (superseding
  the original `recallTimes?: string[]` - see the clarity pass below).
  Undefined/null everywhere else (K1's `/queue` read carries no recall
  history and is never `status: "bumped"`), so K1's own rendering and tests
  are unaffected. This is the "reuse `TicketCard` directly" contract the
  shell story asked for: no forked ticket rendering for K3, additive props
  instead.

## Key decisions (continued: K3, issue #71)

- **Bumped-newest-first, not a client-invented ordering.** CAP-4's SPEC/
  screens.md success line doesn't state an order; restiq-backend#70's real
  `bumped()` (`tickets.service.ts`) already returns `orderBy: { bumpedAt:
  'desc' }` with a doc comment saying so ("most-recently-bumped first").
  `bumped-view-state.ts`'s `sortBumpedNewestFirst` is a defensive
  client-side re-sort of that documented order - the same precedent K1 set
  with `sortOldestFirst` re-sorting an already-`firedAt asc` response,
  not an independent client decision.
- **Recall history renders as a compact strip, not the DESIGN.md mock's
  per-cook attribution.** The bumped-view screenshot
  (`bumped-view-spice-route--a3cc216b.png`) shows "Bumped by <name>" -
  unavailable, per the shell story's own documented decision that the real,
  merged `TicketView` carries no staff attribution anywhere (FR-34, no
  actor attribution). `recallHistory` (ISO timestamps from the backend's
  append-only `TicketEvent` log) is real data the mock doesn't show; K3
  renders that instead - "Recalled Nx - <time>, <time>" - real facts, not a
  fabricated name.
- **`ticket.recalled` (the RECALLED banner) does not appear in the bumped
  view.** Per the real DTO's own doc comment, `recalled` is true only while
  a ticket is `queued` as the direct result of a recall - a bumped ticket
  is never in that state in practice, so the banner is additionally gated
  on `ticket.status !== "bumped"` as a defensive belt-and-braces (see the
  clarity pass below - a bumped ticket that once passed through a recall
  should never re-show the loud banner, only the quiet history line). The
  banner belongs to K1's station queue (where a just-recalled ticket
  lands), not K3 - consistent with SPEC's "recalling... returns it to its
  source station's queue marked RECALLED", not the bumped view itself.

### K3 clarity pass (issue #134)

Owner feedback on a `/kds/bumped` screenshot: finished tickets kept a live
ageing clock counting past 167 minutes, every card used the same ageing-
scale green regardless of how long ago it bumped, "Recalled Nx - <times>"
read as a loud badge, and none of the four tabs said what it was for.

- **The elapsed figure now reads time-since-fired only while a ticket is
  `queued`; a bumped ticket shows a static summary instead.**
  `ticket-card.tsx` branches on `ticket.status === "bumped"` to swap
  `TicketCard`'s header figure for `bumpedSummary` (from
  `bumped-view-state.ts`'s `formatBumpedSummary`: `"Bumped hh:mm · took
  m:ss"`, computed once from the ticket's own fixed `firedAt`/`bumpedAt` -
  it never ticks again). `took` reuses `formatElapsed`'s existing "m:ss"
  format verbatim, fed `bumpedAt` instead of a live `now`, rather than
  inventing a second duration formatter.
- **A bumped card's frame is a neutral border, not the ageing-scale
  green.** `ticket-card.tsx`'s `BUMPED_FRAME_CLASSES` (`border-border
  bg-card`) replaces the old `border-ticket-bumped bg-ticket-bumped/10` -
  a done ticket carries no urgency, so it no longer borrows a color from
  the same blue/yellow/red vocabulary the still-cooking board uses.
  `data-ageing` is likewise omitted on a bumped card (`undefined`, not a
  level) so nothing implies it's still on the ageing scale.
- **Recall history collapses to one quiet fact, not a badge per recall.**
  `formatRecallSummary` returns `"Recalled Nx · last hh:mm"` (or `null` for
  never-recalled) instead of the old `formatRecallTimes`' full list of
  every recall time. It renders as a plain muted-text line - the earlier
  `bg-ticket-recalled/10 text-ticket-recalled` red styling is gone from
  this line entirely; only the still-queued RECALLED banner (K1) keeps
  that red treatment, for an active ticket that actually needs attention.
- **Per-tab subtitles live in one map in the shell, not per page.**
  `kds-header.tsx`'s `TAB_SUBTITLES` (keyed by `KdsMode`) renders a
  `data-testid="kds-tab-subtitle"` line under the nav row on every screen:
  Station - "Tickets for this station, oldest first — bump when plated";
  Expo - "Everything across stations that's ready to go out"; Bumped -
  "Done tickets — recall one if a plate comes back"; All-Day - "Counts of
  everything fired today". One map keeps the four modes' copy from
  drifting the way the original, unexplained nav did.

## Integration points for later stories

- **The shell (issue #66) is the contract for K2-K4.** `KdsHeader`,
  `KdsOutletProvider`/`useKdsOutlet()`, `kdsApi`/`api.ts`'s types,
  `data-states.tsx`, and `use-kds-load.ts` are all meant to be reused as-is,
  not re-implemented per screen.
- `TicketCard` (`ticket-card.tsx`) is written to be reusable for K3's
  bumped/recall view: it already branches on `ticket.status` (`queued` ->
  Bump/Refire, `bumped` -> Recall), so K3 should render this same component
  against `GET .../bumped` results, not build its own ticket rendering.
- **Poll convention:** a `~5s` interval hook shaped like
  `use-station-queue.ts` (stale-on-failure, `refresh()` for post-mutation
  immediacy) - K3 should copy this shape for its own read (`/bumped`)
  rather than inventing a different polling pattern. K2's
  `use-expo-board.ts` and K4's `use-all-day-summary.ts` already do this (no
  `refresh()` on either - neither screen has mutating actions of its own).
- **API convention:** every kitchen read/write goes through
  `src/app/kds/api.ts`'s `kdsApi()` helper and the `/kds/api/[...path]`
  pass-through - no new proxy route is needed for K3, only new functions in
  `api.ts` mirroring the backend's already-committed
  `tickets.dtos.ts`/`tickets.controller.ts` shapes. K2 added
  `ExpoOrderView`/`ExpoStationEntryView`/`expoBoard()` this way, and K4
  added `AllDaySummaryEntryView`/`allDaySummary()`, both verbatim from
  restiq-backend's `tickets.dtos.ts`/`tickets.controller.ts`.
- **KdsHeader's `activeMode`** already has `"expo" | "bumped" | "all-day"`
  cases wired to real routes - a sibling story's page.tsx just needs to
  replace its `ComingSoon` body with the real screen and pass its own
  `activeMode` (K2/K4 did exactly this for `"expo"`/`"all-day"`; K3 still
  owes it for `"bumped"`).

## Key decisions

- **A single `Station.ageingThresholdMinutes` drives both the
  blue->yellow and yellow->red cutoffs.** DESIGN.md/SPEC.md describe a
  "first" and "second/urgent" threshold, but the real schema
  (restiq-backend#70) and the Tenant Admin stations panel both expose only
  one configurable number. This client's reading: the configured value IS
  the first (ageing) cutoff, and urgent is `2x` it - a deterministic
  derivation from the one real field rather than inventing an unconfigured
  second schema column. See `station-queue-state.ts`'s `ageingLevel` header
  comment. Revisit if a future story adds a real second threshold.
- **No "server/owner name" on the ticket header.** DESIGN.md's ideal
  `TicketCard` header lists a server/owner name, but the real, merged
  `TicketView` (restiq-backend#70) carries no staff attribution anywhere -
  an approved decision (SPEC open question resolved "no" - shared station
  screen, FR-34), not an omission here. The header renders order number,
  table/type, and elapsed time only - never a fabricated name.
- **No per-ADD-ON-batch "own fired time."** EXPERIENCE.md's `TicketCard`
  description says each ADD-ON section carries its own fired time, but
  `TicketLineView` has no per-line/per-batch timestamp - only the ticket's
  single `firedAt` exists (the real per-batch fact is recorded as a
  `TicketEvent` row of type `add_on_fired`, but that event log isn't
  exposed through `TicketView`/`TicketLineView`). Rendering a second timer
  from data that doesn't exist would be exactly the kind of fabricated
  telemetry this codebase repeatedly avoids elsewhere (attendance,
  connectivity, printer status). The ADD-ON section still renders as a
  visually separated, labeled group (the SPEC/DESIGN success criterion that
  actually matters: "an ADD-ON section is visually separated inside its
  parent ticket") - just without an invented second clock. A good backend
  follow-up: expose `TicketEvent`'s `add_on_fired` timestamps per batch.
- **Order type ("Dine-in"/"Counter") is derived, not fetched.** `TicketView`
  has no explicit order-type field; `tableLabel` is only ever non-null for a
  table order (`startCounterOrder()` always sets `tableId: null`, per
  `src/app/pos/api.ts`), so presence of a table label is structurally
  equivalent to "dine-in".
- **Tall-ticket continuation columns are out of scope for this story.**
  DESIGN.md's Do/Don't list mentions spilling an overly tall ticket into an
  explicit continuation column rather than shrinking type. This story's
  cards instead grow to fit their content in a horizontally-scrolling rail
  (each column a fixed-width ticket, `overflow-x-auto`) - simpler, no
  column-balancing algorithm, and not a hard CAP-2 success criterion
  (SPEC.md's CAP-2 success line doesn't mention it). Flagged here as a
  known simplification for a future visual-polish pass, not a missed
  requirement.
- **No "Serve all" action on K2's expo rows.** DESIGN.md's expo mockup shows
  a "SERVE ALL" button once an order's stations are all ready, but the real,
  merged kitchen API (restiq-backend#70) exposes no such endpoint - bump/
  recall/refire stay station-scoped actions the cook performs on K1, and
  expo (CAP-3's own success criterion) is a read-only consolidation view.
  Building a button with nothing real to call would be exactly the kind of
  fabricated action this codebase avoids elsewhere; the order row instead
  shows a plain "Ready" badge once every station bumps. A good follow-up if
  product wants a real serve action: a dedicated `/expo/orders/:id/serve`
  endpoint (order-level, not per-line - there's nothing left to serve
  partially once every station is ready).
- **No per-item ready state on K2 - only per-station.** DESIGN.md's expo
  mockup shows individual items with their own cooking/ready/error states
  (e.g. "COOKING - OVER"), but `ExpoStationEntryView.ready` is the only
  readiness signal the real API exposes, computed as "every ticket at this
  station is bumped" - there's no per-line status anywhere in `TicketView`/
  `TicketLineView`. Every item in a station's roll-up shares that one
  station's readiness (rendered as the station's chip, not repeated per
  item) rather than inventing finer-grained states from data that doesn't
  exist.
- **K2's Waiting-On panel gets its station/table/firedAt context by
  cross-referencing, not from `waitingOn` itself.** `ExpoOrderView.waitingOn`
  is exactly `TicketLineView[]` - no station name, table, or timestamp
  attached. `expo-state.ts`'s `buildWaitingOnEntries` looks that context up
  from the same order's `stations[].tickets` (the queued ticket a waiting
  line came from is structurally guaranteed to exist there), rather than
  asking the backend to duplicate ticket data onto every waiting line.
- **The all-day grid sorts highest-count-first, not the backend's
  alphabetical order.** `GET .../all-day-summary` (restiq-backend's real,
  merged `tickets.service.ts`) returns entries alphabetical-by-`itemName`.
  SPEC.md's CAP-5 success line only requires counts to derive from real
  queued lines and decrement on bump within a poll cycle - it names no
  order. This client's call: a wall display exists to be scanned in
  passing, so what's busiest belongs first, not what starts with "A".
  `all-day-summary-state.ts`'s `sortHighestCountFirst` re-sorts client-side;
  ties keep the backend's alphabetical order (`Array.sort` is stable) so the
  grid doesn't jitter between polls when two counts happen to match.
  Revisit if a future story wants this configurable.
- **No `refresh()` escape hatch on `use-all-day-summary.ts`.** K1's
  `use-station-queue.ts` exposes `refresh()` so a just-issued bump/recall/
  refire can force an immediate re-poll. The all-day screen has no mutating
  actions of its own (SPEC's CAP-5 scope is read-only), so there is nothing
  to force a re-poll after - keeping it out avoids dead API surface.
- **Bump/recall/refire (K1), the expo consolidation (K2), and the all-day
  summary (K4) have no automated live-backend verification.** No local
  restiq-backend/Postgres instance was available in any of these builds'
  environments, so the fire->queue->bump loop, the `/expo` consolidation,
  and the `/all-day-summary` read are covered only by
  mocked-fetch integration tests against the real, merged
  `tickets.dtos.ts`/`tickets.controller.ts`/`tickets.service.ts` shapes
  (read directly, not guessed) - not exercised against a live server.
  Flagged for whoever next has a running backend to spot-check.

## Station board redesign (issue #281, part 1)

- **Board is a grid, not a rail.** Station and Bumped render tickets in a CSS grid
  (`repeat(auto-fill,minmax(18rem,1fr))`), oldest first (top-left), page scrolls vertically only when a
  wall screen genuinely has more tickets than fit. This supersedes the "horizontally-scrolling rail" and the
  "tall-ticket continuation columns" simplification above: a tall ticket just makes its own row taller.
  `TicketCard` has no width of its own; the board sizes it.
- **Optimistic bump.** `useTicketActions(refresh, { onBump, onBumpFailed })` + `useStationQueue().hide/unhide`:
  BUMP removes the ticket at once; a hidden id is dropped from the hidden set as soon as a poll no longer lists
  it (so a later recall shows it again); if the bump still fails after its one retry the ticket returns with its
  error. Recall on the Bumped tab is not optimistic (it refreshes immediately).
- **Sound.** `kds-sound.ts` is a module-level store (`localStorage` key `kds:sound`, off by default - browsers
  only allow audio after a tap and the header toggle is that tap). The station screen chimes when a poll lists a
  ticket the board had not shown; the first list for a station is the baseline, so opening the screen never chimes.
- **Header.** Sticky; the tab subtitle line is hidden below `sm` (each tab keeps its explainer as a `title`).

## Expo hand-off (issue #282, part 2)

- **Phases.** `expoPhase(order)` = the backend's `kitchenState` (`cooking` / `ready` / `served`, restiq-backend#165 - the
  same derivation the POS floor uses); an older backend without the field falls back to "every station ready" and
  never reports served. `splitExpoOrders` drops served orders, puts ready ones first (longest-waiting first, from
  `readySince` = the latest bump) and cooking ones after (oldest first).
- **SERVE** calls the POS action `POST /pos/api/orders/:id/served` (`serveOrder` in `api.ts`) through the shared session -
  so the POS floor tile flips to Served. It rides `useTicketActions().serve` (pending lock, one retry, error text) and is
  optimistic like BUMP: `useExpoBoard().hide` removes the order at once; a hidden id stays hidden only while the latest
  poll still lists that order as ready (served, cooking again after a recall, or gone all drop it), `unhide` restores it on
  final failure. This supersedes the earlier "No Serve all action" decision above - the endpoint now exists (#162).
- **Chime** when an order newly becomes ready (first list is the baseline). Same `kds:sound` toggle as new tickets.

## Expo is status-only (issue #284)

Expo shows **Cooking** or **Ready** per order and per station - no elapsed or waiting times, no LATE label, no red. Demo and
stuck orders can be days old, and a wall of red clocks ("11143:39 LATE") only alarms staff; the ageing clocks and colours
belong to the station board, where a cook works the queue. This supersedes the K2 note that Expo rows carry an ageing clock
and the Waiting-On rows their own ageing-coloured clocks. `ExpoOrderRow` / `WaitingOnPanel` therefore take no `nowMs` or
ageing-threshold props, and the Expo screen no longer fetches stations. Sorting is unchanged (ready: longest-waiting first;
cooking: oldest first) - it just is not printed.
## Start -> Ready instead of Bump (issue #283, backend #166)

"Bump" is kitchen jargon nobody outside a kitchen reads, so the UI now has two plain steps. A ticket is `queued` (card says
NEW), `preparing` (a cook tapped START; card says COOKING) or `bumped` (READY; it leaves the board, Expo sees its station as
Ready, and it lives on the **Done** tab). The primary button is always the next step: START on a NEW ticket, READY on a
COOKING one. A NEW ticket also has a small READY (skip START). REMAKE (the old REFIRE) is only offered while cooking, and
REOPEN (the old RECALL) on Done; the RECALLED banner is now REOPENED. Both taps are optimistic: `useStationQueue().markStarted`
flips the card to COOKING at once (dropped once a poll shows it preparing or gone, undone via `unmarkStarted` if START finally
fails) alongside the existing `hide` for READY. Anything that treated `queued` as "still open" (Expo's ageing ticket and
Waiting-on list) now treats `preparing` the same. Kept on purpose: the `/kds/bumped` route, the `kds-ticket-*-bump` test ids,
`bumpTicket`/`recallTicket`/`refireTicket` and the `bump` API path - renaming those would be churn with no user-visible gain.
`startedAt` is optional in the web type so an older backend without the step still works (START just is not offered a
server state).

