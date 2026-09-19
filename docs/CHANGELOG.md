# Changelog - restiq-web

Format per `coding-standards/conventions/issue-workflow.md`. Earlier work is
logged, per feature and date, in `wiki/tasks/completed.md`; this file starts
with the payments epic.

## [Unreleased]

### Added
- POS: **Release table** (#274, needs restiq-backend#164): a waiter who opens a table and takes no order can free it from the floor quick panel or the order screen. Offered only for their own unsent order with no items.
- POS Orders tabs by origin (#271), staff names need restiq-backend#163:
  - **Tabs** for All, Dine-in, Counter, QR and Kiosk, each with a count and its own columns (table or token, cashier or owner, guests for QR, status, kitchen state, age, items, total). Kiosk orders no longer show as counter orders, and QR orders are told apart from unowned table orders.
  - **Readable cells:** staff names instead of raw ids, "Unclaimed" instead of a blank server, ages as "10d 10h".
  - **Abandoned orders** (open, empty, 24h+) are hidden behind a "Show abandoned" toggle with a count.
  - The list now refreshes every 15 seconds. Taking over an unclaimed QR order needs no confirmation dialog.
- POS live service screen (#268), needs restiq-backend#162 for the kitchen states:
  - **One nav shell:** a left rail on tablets and desktops, a bottom tab bar on phones - Floor, Counter, Orders, Shift, Status. The header text links are gone, and the table map and counter now sit inside the shell.
  - **Live floor:** each table shows its state (Available, Taking order, In kitchen, Ready to serve, Served, QR order), how long it has been open (red after 60 minutes), the running total, and a "You" chip on your own tables. It refreshes every 15 seconds without flashing.
  - **Needs action strip:** food ready, guest QR orders nobody has taken over, and long-open tables, one tap to the table.
  - **Filters:** All / Mine / Needs action, floor chips when there is more than one floor, and search by table.
  - **Quick panel:** tap an occupied table for its lines, total and actions (Open order, Take over, Mark served) in a side panel on tablets or a bottom sheet on phones. An empty table still starts an order in one tap.
  - **Real connectivity:** the top bar shows the browser's actual Online / Offline state instead of a mocked pill.

### Fixed
- POS Floor (#276): the status and floor chips fold into one **Filter** button (icon, active-count badge, Clear) beside the search box, and the summary pills sit next to the title, so the tables start about 200px higher.
- POS Orders (#275): the title, tabs and column headings stay put and only the rows scroll, with the headings sticky above them.
- POS: the order, settle and refund screens keep the nav rail / tab bar and shift bar (#274); they used to sit outside the shell, so the navigation vanished after tapping a table.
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
