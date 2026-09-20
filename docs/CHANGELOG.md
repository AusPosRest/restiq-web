# Changelog - restiq-web

Format per `coding-standards/conventions/issue-workflow.md`. Earlier work is
logged, per feature and date, in `wiki/tasks/completed.md`; this file starts
with the payments epic.

## [Unreleased]

### Added
- **KDS: start one item at a time** (#287). Tap a line on a station ticket to mark it cooking, tap again when that item is done (a third tap undoes it). The first tap also starts the ticket, and the ticket's own START / READY are unchanged. The marks belong to that KDS screen - they survive a reload but aren't shared with other screens, since the backend has no per-line status.

### Changed
- **KDS Done tab shows the last 12 hours** (#289, needs backend restiq-backend#167). The tab said "Finished tickets" while listing every ticket ever finished, REOPEN and all; it now covers only the last 12 hours and says so.
- **KDS: the ticket is done when its items are** (#288). A station card no longer offers START (tapping an item starts the ticket) and shows "n of m items done - tap each one as you cook it" until every item is marked done; only then does the big READY appear, with REMAKE beside it. Expo shows the same COOKING / DONE mark on each item row and says "All items done" once every item on the order is done - it reads the marks from this browser, so an Expo screen on another device still shows none.
- KDS: "Bump" is gone, replaced by two plain steps (#283, needs backend restiq-backend#166):
  - **START** on a new ticket (the card then reads COOKING), then **READY** when it is done - READY sends it to Expo as ready to serve. READY is also a small button on a NEW ticket, to skip START. Both update the card instantly.
  - **Plain labels everywhere:** BUMP -> READY, REFIRE -> REMAKE (only on a cooking ticket), RECALL -> REOPEN, the RECALLED banner -> REOPENED, the Bumped tab -> **Done**, "Bumped hh:mm" -> "Ready hh:mm".
- KDS Expo hand-off (#282, part 2 of 3; needs backend restiq-backend#165):
  - **Ready to serve / Cooking:** Expo splits orders into the ones still cooking and the ones with every station bumped. Ready orders sit on top, longest-waiting first, with how long they have been waiting.
  - **SERVE button:** one tap marks the order served (the same action as Mark served on the POS floor, so the table flips to Served there), the order leaves the board at once and comes back with its error only if the serve still fails after the automatic retry. Served orders stay off the board; a recall that puts an order back to cooking brings it back.
  - Chime when an order becomes ready (same sound toggle as new tickets). Order cards use the same ageing bands as the station board; the Waiting-on panel stays in view beside the board.
- KDS station board redesign (#281, part 1 of 3):
  - **Responsive board:** tickets sit in a wrapping grid, oldest first, instead of a sideways-scrolling rail - a wall screen shows them all, a tablet wraps, a phone stacks one per row. Bumped uses the same grid.
  - **Ticket card:** the header band tints with how late the ticket is (blue / yellow / red) with a progress bar toward late, a LATE label once urgent, larger lines, modifiers set off, one big BUMP (dark text on green for contrast).
  - **Header:** sticky; one row on wide screens, tabs on their own row on a phone; adds a clock and a sound toggle.
  - **Instant bump:** a bumped ticket leaves the board the moment BUMP is tapped and comes back with its error only if the bump still fails after the automatic retry.
  - **Sound alert:** optional two-tone chime when a new ticket lands (toggle in the header, remembered per browser, off by default).

### Fixed
- POS text overflow (#240):
  - **Payment method buttons** (settle and counter) now fit as many as the column holds - two per row in the counter's narrow tender column - so "Card terminal" / "External" no longer spill past their buttons.
  - **Bill panel lines** get column padding and keep the amount on one line, so a long item name ("Soup of the Day") wraps instead of running into its price.
- Phones and tablets (#228, #229):
  - **Owner console and Platform Console:** below `md` the sidebar hides and a ☰ button in the top bar opens the same nav, plus sign-out, as a drawer. Page padding shrinks on small screens, and the new-tenant wizard's step list stacks above the form.
  - **Owner Menu page:** the category list stacks above the item table below `md`, the search box goes full width on phones, and the title row wraps.
  - **POS invoice:** the item table scrolls sideways on a narrow phone instead of widening the page.
  - **POS order and counter screens:** below `lg` the categories become a horizontally scrolling row, and the menu, bill and tender column stack full width in one scrolling column.
  - **POS settle and refund:** the bill stacks above the keypad or refund panel below `md`.
  - **POS shell:** padding shrinks on small screens.
- KDS on phones and tablets (#232): below `md` the expo screen's
  Waiting-on panel stacks under the expo rail instead of squeezing it to
  ~90 px, and the header's station / expo / all-day / bumped tabs wrap.
  Station and bumped ticket lanes already scrolled sideways.
- POS table map header on a phone (#206): the actions wrap onto their own
  row, button labels stay on one line, and Refresh is no longer pushed
  off-screen.

### Changed
- The simulated card terminal is drawn as the physical device (#198): body,
  brand bar with a status LED, inset screen, and reader hardware along the
  bottom edge. It opens on a UPI / Cards / Wallets / EMI method screen; only
  Cards continues, since `card_terminal` is the only rail the backend mints
  intents for. Cancel steps back one screen at a time and declines only from
  the first screen.
- The simulated card terminal now walks a real reader's card flow (#196):
  present card (Tap / Insert / Swipe), masked 4-digit PIN entry, a
  processing hold, then an Approved / Declined result screen. A contactless
  tap under the floor limit (₹5,000 / A$200) skips the PIN. The bank's
  answer is a Simulator strip; only the final outcome reaches the server.

### Added
- Installable app on Android and iOS (#222): a web app manifest (standalone,
  dark theme colour, 192 / 512 / maskable icons) and an apple-touch-icon,
  both drawn by `next/og` so the repo holds no PNGs. A bottom banner offers
  **Install** on Android / Chrome (the browser's own install dialog) and the
  **Share → Add to Home Screen** steps on iPhone / iPad; it hides inside the
  installed app, on guest `/qr` pages, and once dismissed. No service worker:
  installing doesn't need one and POS data must never be served stale.
- Device topology (#210, web half of restiq-backend#134 / #136): the owner
  Devices page opens with a **Topology** map - each POS with the printer and
  card terminal linked to it, devices shared by the whole outlet, and other
  devices - each with an online / offline / never-connected dot that
  refreshes every 30 s. A printer or card terminal's **Linked to** control
  links it to one POS: that POS's receipts and card payments then go only
  there. POS, printer and terminal tabs now send their own device id with
  print jobs and card payments, poll only their own queue when linked, and
  report a heartbeat every 30 s.
- Staff **Reset PIN** (#204): staff with an active PIN get a Reset PIN
  button that issues a new PIN and shows it once in the PIN chip. An
  existing PIN can't be displayed - PINs are stored hashed - so resetting is
  how an owner gets a PIN they can see. The old PIN stops working at once.
- Scan-to-enrol QR (#200): the owner **Enrol device** code chip shows a QR
  of `/device?code=XXX-XXX`; scanning it opens enrolment with the code
  prefilled. After enrolling, POS / printer / terminal devices continue to a
  PIN pad bound to their own tenant (`?device=&tenant=`, as in #150). The QR
  carries the console's own origin, so open the console on an address the
  device can reach (LAN IP or tunnel), not `localhost`.
- Scan QR for enrolled devices (#202): each Devices row with an **Open …**
  link gains a QR button that shows that link as a QR, so a phone or tablet
  scans straight into the device's screen. Also fixed: the enrol URL no
  longer stretches the Enrol drawer past the screen edge (it wraps).
- Agreements with versioning and owner digital signature (#192, web half of
  restiq-backend#133): `/ops/agreements` publishes versions through the
  reason dialog, Tenant Detail gains an **Agreements** tab (signed / pending
  badge and signature record), and owners sign in Settings → Agreement with a
  typed name; the evidence is the typed name plus a content hash. Left out on
  purpose: pending-agreement banner, go-live gate, platform countersign, PDF
  export, third-party e-sign.
- Simulated card terminal (#188): `terminal` device type, `/pos/terminal`
  (Approve / Decline a pending request), and a **Card terminal** tender on
  settle and counter whose tender is written by the terminal's approval
  (restiq-backend#130's payment intents).
- Payments architecture, decision records, and task plan (#177):
  `wiki/features/payments.md`, `docs/DECISIONS.md` ADR-001..012,
  `wiki/tasks/planned.md`.
- Payment client state modules with unit tests (#177, W1):
  `src/lib/payment-intent.ts` (shared intent status machine and poll
  cadence), `pos/…/settle/electronic-tender-state.ts`,
  `qr/checkout/payment-rail-state.ts`,
  `admin/(shell)/settings/payment-settings-state.ts`,
  `admin/(shell)/reports/reconciliation-state.ts`.
- `docs/` tracking files (`CHANGELOG.md`, `KNOWN_ISSUES.md`, `DECISIONS.md`)
  per workspace standards.
