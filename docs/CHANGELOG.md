# Changelog - restiq-web

Format per `coding-standards/conventions/issue-workflow.md`. Earlier work is
logged, per feature and date, in `wiki/tasks/completed.md`; this file starts
with the payments epic.

## [Unreleased]

### Added
- **KDS: start one item at a time** (#287). Tap a line on a station ticket to mark it cooking, tap again when that item is done (a third tap undoes it). The first tap also starts the ticket, and the ticket's own START / READY are unchanged. The marks belong to that KDS screen - they survive a reload but aren't shared with other screens, since the backend has no per-line status.

### Changed
- KDS: "Bump" is gone, replaced by two plain steps (#283, needs backend restiq-backend#166):
  - **START** on a new ticket (the card then reads COOKING), then **READY** when it is done - READY sends it to Expo as ready to serve. READY is also a small button on a NEW ticket, to skip START. Both update the card instantly.
  - **Plain labels everywhere:** BUMP -> READY, REFIRE -> REMAKE (only on a cooking ticket), RECALL -> REOPEN, the RECALLED banner -> REOPENED, the Bumped tab -> **Done**, "Bumped hh:mm" -> "Ready hh:mm".
- KDS Expo shows status only (#284): each order reads **Cooking** or **Ready** (grey / green), and the Waiting-on panel lists items with their station and order - no running clocks, no LATE, no red. A stale order no longer reads "11143:39 LATE". Ageing clocks stay on the station board.
- KDS Expo hand-off (#282, part 2 of 3; needs backend restiq-backend#165):
  - **Ready to serve / Cooking:** Expo splits orders into the ones still cooking and the ones with every station bumped. Ready orders sit on top, longest-waiting first, with how long they have been waiting.
  - **SERVE button:** one tap marks the order served (the same action as Mark served on the POS floor, so the table flips to Served there), the order leaves the board at once and comes back with its error only if the serve still fails after the automatic retry. Served orders stay off the board; a recall that puts an order back to cooking brings it back.
  - Chime when an order becomes ready (same sound toggle as new tickets). Order cards use the same ageing bands as the station board; the Waiting-on panel stays in view beside the board.
- **Home page is now a marketing landing page** (#262): what RESTIQ is, the five surfaces (tablet POS, kitchen display, QR ordering, kiosk, owner console), offline-first operation, payments, the four go-live steps and an FAQ, with calls to action into the live demo. The demo portal that used to be the home page (sign-in doors, demo logins, live devices) moved unchanged to **/demo** and is linked from the nav, hero, final call to action and footer. The install-app banner no longer shows on the marketing page.
- KDS station board redesign (#281, part 1 of 3):
  - **Responsive board:** tickets sit in a wrapping grid, oldest first, instead of a sideways-scrolling rail - a wall screen shows them all, a tablet wraps, a phone stacks one per row. Bumped uses the same grid.
  - **Ticket card:** the header band tints with how late the ticket is (blue / yellow / red) with a progress bar toward late, a LATE label once urgent, larger lines, modifiers set off, one big BUMP (dark text on green for contrast).
  - **Header:** sticky; one row on wide screens, tabs on their own row on a phone; adds a clock and a sound toggle.
  - **Instant bump:** a bumped ticket leaves the board the moment BUMP is tapped and comes back with its error only if the bump still fails after the automatic retry.
  - **Sound alert:** optional two-tone chime when a new ticket lands (toggle in the header, remembered per browser, off by default).
### Added
- POS counter (#280): the **Order settled** panel is centred in the free space with its buttons. Leaving the counter (for the invoice, another tab) and coming back shows the same order, settled panel included, instead of starting a new one; it starts a fresh order only after **Start next order** or if the remembered one is gone.
- POS invoice (#279): **View invoice** / **Print invoice** now open inside the POS (nav rail and shift bar stay), **Back** returns to the screen that opened it instead of always the floor, the Qty / Unit price / Amount columns are spaced, and the nav and shift bar are left off the printout.
- POS paid state (#277): after **Finalise** the settle screen shows **Paid · total** with the tenders, Print receipt, View invoice, one **Done** (table order to the floor, counter order to a fresh counter order) and a quiet Refund… link; "Back to order" is only offered while still paying. A closed order opens read-only (paid notice, no +/-/delete, no back link, **View receipt** instead of Settle). Part of #226 (no actions on the finalised panel) is reversed at the owner's request.
- **Combo menu** (#264, web half of restiq-backend#160). A combo is one price for a set of **slots**: "pick 1 main from these", "pick 2 breads", or a fixed item that's always included. Any option can carry an extra charge (+₹30 for a lassi).
  - **Owner console:** Menu gets a **Combos** tab next to Items. It lists every combo (what's in it, category, on sale or off, price) with a search box over the list that matches a combo's name, a slot's name or any item inside it; the editor sets the name, price, category and slots, and can delete a combo. The old combo form inside the item drawer is gone.
  - **POS order and counter screens:** combos show as "Combo" tiles in their category with what they save. Tapping one opens a picker where fixed items show as included, each choice is a tap, and a chosen item's modifiers (spice, extra butter) show inline. Add stays disabled until every slot is filled. The order panel, bill and invoice show the combo as one line with its items listed underneath; a combo can be removed but not stepped.
  - **QR ordering and kiosk:** the same combo cards and picker in the guest menu, added to the shared cart; the cart lists the combo's items.
  - **Kitchen display:** each item goes to its own station tagged with its combo's name, on the station and expo screens.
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
- Web half of the POS security fixes (#290; restiq-backend#169/#170/#171):
  - **Sign-in throttling sees the real browser.** POS, owner and operator sign-in routes pass the browser's address to the API (`X-Restiq-Client-Ip`), signed with the server-only `PROXY_SHARED_SECRET`. The POS PIN login also sends the tab's enrolled device, so a till gets its own wrong-PIN allowance.
  - **The PIN pad counts down to the API's real lockout end** (`retryAfterSeconds`, up to 15 minutes, shown as m:ss) instead of a fixed 30 seconds.
  - **POS/KDS Sign out ends the session at the API**, so a copied token stops working. It is best effort; the cookies are cleared either way.
  - **The owner's permission matrix** shows each role's permissions as the API enforces them, falling back to the static table on an older API.
- POS order screen (#278): tapping an item already on the order, or the +/- / delete controls, updates the line at once and the request runs behind it. The controls no longer dim and re-enable on every tap, and repeat taps are no longer dropped. A refused change puts the line back and shows the reason. (The counter screen's steppers still wait for the server.)
- Floor plan: dropping a table on another no longer snaps it back with
  stacked "overlaps another table" toasts (#258). It stays red while it
  overlaps, and on release it settles in the nearest free spot beside the
  table it landed on. Arrow-key nudges behave the same way.
- Menu items can be deleted (#248). The item drawer has a **Delete**
  button with a confirmation step. The item disappears from the Menu list,
  POS, QR and kiosk; past bills keep it (the backend archives the row), and
  its name can be reused for a new item.
- Menu import commit names the items that clash (#247). It used to fail
  with "duplicate item names within a category" even when the clash was
  with an item already on the menu, and never said which one. Now the
  error lists them ("Already on your menu: Paneer Tikka (Starters)"), the
  rows are highlighted, and each review row has a Remove button so you
  can drop them and commit the rest.
- Menu import no longer invents items from photos and PDFs (#246). The
  backend has no photo/PDF reader yet and used to return the same 3 sample
  items for every file. The dropzone now takes CSV or XLSX only and says
  why, and the backend refuses photos and PDFs with a clear message.
- Owner Menu **Import** (#239) opens as a dialog over the menu instead of a
  separate full-page screen. You can download the sample, upload, review and
  commit without leaving the page. After you commit, the dialog closes, the
  list reloads with the new items, and a toast confirms how many were added.
  `/admin/menu/import` stays for the setup checklist. Its success screen now
  says **Back to setup** only when you came from the checklist; otherwise it
  says **Go to your menu**, so an owner whose setup is done is no longer sent
  back to setup.
- **Print bill** on settle and counter (#224) sends the bill straight to the
  POS's printer (linked, else the outlet's shared one) and says "Sent to
  printer" / "Couldn't print". It used to open the invoice page in a new tab,
  which in an installed app lands in the browser, signed out, so nothing
  printed. The invoice page keeps its own Send to printer / Print buttons.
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
- The owner Floor Plan canvas is infinite per floor (#237). It fills the
  page width and grows past the farthest table, so tables can be dragged
  anywhere right or down (the canvas scrolls along at the edge). Pan by
  dragging empty space or scrolling; zoom with −, %, + and Fit, or
  Ctrl/⌘ + scroll. Each floor keeps its own pan and zoom.
- The settle screen's **Bill finalised** panel no longer shows Back to table
  map, Refund… or Print invoice (#226); it's just the confirmation. Refund
  has no other entry point until one is added.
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
- **External** payment method on settle and counter (#224, web half of
  restiq-backend#146): money taken outside RESTIQ (standalone EFTPOS,
  delivery app, bank transfer) is added with its **Reference / bill no.**,
  required before the tender can be added. The reference shows on the
  tender list and on the invoice's payments.
- Installable app on Android and iOS (#222): a web app manifest (standalone,
  dark theme colour, 192 / 512 / maskable icons) and an apple-touch-icon,
  both drawn by `next/og` so the repo holds no PNGs. A bottom banner offers
  **Install** on Android / Chrome (the browser's own install dialog) and the
  **Share → Add to Home Screen** steps on iPhone / iPad; it hides inside the
  installed app, on guest `/qr` pages, and once dismissed. No service worker:
  installing doesn't need one and POS data must never be served stale.
- Kiosk: pay here by card, then print the receipt (#220, web half of
  restiq-backend#144). The kiosk's "Sent to the kitchen" screen offers "Pay
  here by card" next to paying at the counter: it raises the order's bill,
  asks for a card tap on the kiosk's reader (the bank's answer is a demo
  Approve/Decline control), pays it through the guest pay-all as a
  `card_terminal` tender, and then "Print receipt" feeds a thermal receipt
  (with the token number) out of the kiosk's RECEIPT slot.
- Menu: item photos and one-tap add (#218, web half of restiq-backend#142).
  The guest menu shows each item's photo (letter tile when none) and a "+"
  that adds an item with nothing to choose straight to the cart; items with
  variants or a required choice open their detail. Kiosk tabs get a real
  kiosk menu: a vertical category rail beside a grid of large photo tiles.
  Owners upload a photo from the admin item drawer (resized in the browser
  to a 480 px JPEG and stored inline), replace it, or remove it.
- Devices: enrolled kiosks get "Open kiosk" and a scan QR in the admin
  devices table (#214). The link opens `/qr/kiosk/[outletId]?device=`; the
  attract screen is always drawn as a kiosk, and a successful start stores
  the kiosk in the tab so the menu, cart and status stay in kiosk mode.
- Kiosk: simulated kiosk screen and ordering from the kiosk (#214, web half
  of restiq-backend#138). An enrolled kiosk tab's "Continue" (and the
  landing page) opens `/qr/kiosk/[outletId]`: "Tap to start your order"
  starts a device-bound, table-less guest session and lands on the
  existing menu / cart flow. Placing shows the token number with "Pay at
  the counter"; the status page shows it too and hides Request bill. A
  "Start over" bar and a 90 s idle timeout end the session and return to
  the attract screen. On a kiosk tab every screen is drawn inside a standing
  kiosk (bezel, portrait screen, printer / card / scanner panel, pedestal),
  and the attract screen is a full-screen tap-to-start poster.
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
