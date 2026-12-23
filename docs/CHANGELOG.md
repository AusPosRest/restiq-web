# Changelog - NiftyPOS web

Format per `coding-standards/conventions/issue-workflow.md`. Earlier work is
logged, per feature and date, in `wiki/tasks/completed.md`; this file starts
with the payments epic.


## Unreleased - Live payments are marked before a refund (#594)

- Payments, Refunds owed and the refund screen say when a payment was taken with real money and the restaurant is not Live now: a "Live payment - real refund" tag, and "Live payment - this refunds real money" on the refund screen and in the manager PIN dialog. Refunds themselves are unchanged. Needs the backend's `livemode` field (restiq-backend#340); without it nothing extra shows.

## Unreleased - Cancel a card payment left open on a guest's phone (restiq-backend#340)

- The settle screen shows who is paying on their phone, how much and since when, with **Cancel that payment** (manager PIN and reason). The cashier's payments stay on screen, and **Close bill** then works. If the card had already gone through, the bill updates to show it.
- On the guest's phone, paying on a cancelled payment says it was closed and the card was not charged, instead of a Stripe error. Needs restiq-backend#340.

## Unreleased - App build: till and kitchen screens as a static bundle that calls the API directly (#608)

- New `pnpm build:app` (needs `NEXT_PUBLIC_API_URL`): a static export of `/pos`, `/kds` and `/device` in `out-app/` for the Android app. It calls the API directly with a bearer token kept in `localStorage`, so it needs only the API to be up. The hosted build keeps its cookies, proxy routes and `src/proxy.ts` (ADR-018).
- `pnpm build:app:release` builds the bundle for Google Play against the backend's own address (`https://restiq-backend.fly.dev`), so the app does not depend on Cloudflare.
- Screens read the signed-in staff and outlet from one client context (`PosSessionProvider`) instead of each page reading the `pos_staff` cookie.
- Changed addresses, both builds: `/pos/orders?orderId=`, `/pos/orders/settle?orderId=`, `/pos/orders/refund?orderId=&billId=`, `/pos/bills/invoice?billId=`, `/kds/station?stationId=`. The hosted build redirects the old ones (`/pos/orders/<id>`, `.../settle`, `.../refund`, `/pos/bills/<id>/invoice`, `/kds/station/<id>`).
- `/pos` now picks Tables or Counter in the browser (it was a server redirect).
- From now on the API has to stay compatible with app versions already installed (ADR-018).

## Unreleased - Show PIN on Staff and roles (#606)

- Staff with an active PIN now have a Show PIN button next to Reset PIN. It shows their current PIN in the same copy chip (needs restiq-backend#344). A PIN set before that change has no readable copy; the owner sees "Reset it to see the new one" and resets it once. The chip now says "Copy it before you dismiss." after an issue or reset.

## Unreleased - Account deletion page (#604)

- New public page `/delete-account` explains how to ask for an account and its data to be deleted (email info@niftypos.com.au, what is deleted and kept, 30 days). Linked from the "Your rights" section of `/privacy`.

## Unreleased - Google Play signing key in app links (#602)

- `public/.well-known/assetlinks.json` now lists Google Play's app signing key for `com.niftypos.app` (SHA-256 `9E:09:96:41…9E:25`), so the Play-installed app opens full screen without Chrome's address bar.

## Unreleased - Windows download link (#600)

- The landing footer's Windows app link now downloads `NiftyPOS-Setup.exe` (installer 0.2.1 onwards); the old `RESTIQ-POS-Setup.exe` name is gone from the latest release.

## Unreleased - Rebrand to NiftyPOS, visible text only (#598)

- Every screen, page title, manifest name, placeholder and contact address now says NiftyPOS (contact: info@niftypos.com.au; input placeholders use you@example.com). The logo tile shows N instead of R (landing header, home-screen icon, demo-video guide). `assetlinks.json` package name is now `com.niftypos.app`.
- Unchanged on purpose: env vars, `x-restiq-*` headers, cookie/localStorage keys, `window.restiqDesktop`, repo and package names, route paths, test ids, and the Windows installer download URL (`RESTIQ-POS-Setup.exe`, until the renamed installer is published).
- Known gap: the demo video and its poster (`poster.jpg`) still show the old name; `favicon.ico` is a generic triangle, not branded.

## Unreleased - public privacy policy (#435)

- New public `/privacy` page (no sign-in, also reachable on tenant subdomains) linked from the landing footer. It names NiftyPOS as the business with info@niftypos.com.au as the contact (set in `ENTITY` at the top of `src/app/privacy/page.tsx`).
## Unreleased - Owner console: phone tables, quick date ranges, clearer switches (#572)

- Fixed: on a phone the Reset PIN, Revoke access and Remove buttons on the Staff and Devices pages were off the edge of the screen. Less important columns now step aside on a phone so the buttons fit.
- Fixed: picking a report date range took two date pickers. Payments and Top items now have Today, Yesterday, Last 7 days and This month buttons.
- Fixed: the menu "Available" switch and the Capabilities switches were small and showed their state by colour only. They are easier to tap and now say "Available" / "Sold out" or "On" / "Off".
- Fixed: plainer words - "Already registered to another business" for a tax number used elsewhere, "Add your staff" on the setup checklist, and "Add to menu" on the menu import button.

## Unreleased - Operator console: Sync Health age, Stripe status refresh, Failed syncs wording (#570)

- Fixed: Sync Health no longer counts "Updated 1843s ago" forever. A check that finds nothing new resets the time, the age reads in seconds, minutes or hours, and when checking stops working it says "Updating paused" with a Retry button.
- Fixed: after "Continue on Stripe", coming back to the console tab shows the restaurant's current Stripe status without reloading the page.
- Fixed: the Failed syncs screen and the device revoke warning use the words "Failed syncs" instead of "Dead-Letter Queue", explain replay in plain words, and show why each sync was rejected right in the table.

## Unreleased - Guest ordering: re-scanning the table QR continues your order; greyed buttons say why (#571)

- Fixed: a guest who scanned the table QR again was asked for their name and the table PIN all over again. If the phone already joined that same table, the page now shows a "Continue your order" button that goes straight back to the menu.
- Fixed: on a dish with a required choice, "Add to Cart" stayed greyed with no reason. A line above it now says what to pick, for example "Choose Spice Level to continue".
- Fixed: "Start Session" was greyed with no reason until a name was typed. The name field now says "Enter your name to start" while it is empty.

## Unreleased - Owner console: deleting a floor or table no longer asks for a reason (#561)

- Fixed: deleting a floor or a table asked "Why is this changing?" and would not go ahead until you typed something, but the reason was never saved. It now just asks you to confirm.
- Fixed: where a reason is still kept (changing a staff role, revoking till access, removing a device) a short note under the box says "Type a reason to continue", and the example text fits the action (for example "e.g. Tablet replaced").

## Unreleased - Till: a timed-out or cancelled card payment says the card was not charged (#569)

- Fixed: when the card reader timed out or the cashier cancelled it, the till only said "Timed out" or "Cancelled". It now adds "The card was not charged - you can try again." so nobody wonders whether the guest paid.

## Unreleased - Operator console: "Start over" asks before discarding a draft, and the code drawer says when lists fail (#558)

- Fixed: "Start over" on the new-tenant wizard deleted the saved draft straight away. It now asks "Discard the saved draft?" first, and if the draft cannot be deleted it says so and keeps the draft.
- Fixed: in Devices > Generate code, a tenant list that failed to load showed "No tenants yet". It now says "Tenants could not be loaded" with a Retry button. Outlets show "Loading outlets..." while they load, "Outlets could not be loaded" with Retry when they fail, and "This tenant has no outlets" when there are none.

## Unreleased - Till: one name per thing (#568)

- Fixed: after payment the counter said "Print invoice" while the table bill said "Print receipt". Both now say "Print receipt". "Print bill" before paying is unchanged.
- Fixed: money taken outside RESTIQ showed as "Other" on the pay button but "External" in the Payments list and the refund screen. All three now say "Other".
- Fixed: the bill showed "Draft" or "Finalized" while the screen said "Paid". It now shows "Open" until the bill is paid, then "Paid".
- Fixed: reopening the discount window on a bill that already had a discount said "Add discount" and showed 0%. It now says "Change discount" and shows the discount and reason already given.

## Unreleased - Till on phones: open orders, last item added, sync issues (#567)

- Fixed: on a phone the Resume and Take over buttons on Open orders were off the side of the screen and small. They are now the first thing in each row and full size.
- Fixed: on a phone the order screen only said how many items were on the order, so a wrong tap was easy to miss. The bar at the bottom now also shows the item just added, for example "Added: Butter chicken".
- Fixed: Sync issues showed technical type and code text next to each message. These now sit under "Details", the message stays in view, and the Acknowledge button is full size.

## Unreleased - Owner setup: a reminder on the Dashboard and a way back to setup (#557)

- Fixed: an owner who left setup half-done and signed in later landed on the Dashboard with nothing telling them to finish. Until the restaurant is live, the Dashboard now shows "Finish setting up (3 of 5 done)" with a "Continue setup" link.
- Fixed: opening Outlet details, Floor plan, Devices or Staff from the setup list left no way back. These pages now show "Back to setup" when opened from setup, like Menu import already did.

## Unreleased - Install bar stays off the operator console and demo page (#554)

- Fixed: the "install this app" bar no longer pops up on the operator console or the demo page, where it covered the bottom of the screen.
- Fixed: the bar's close (X) button is now a full-size 44px tap target, so it is easy to hit on a phone.

## Unreleased - Till refund: "By item" shows what was already refunded (#560)

- Fixed: when part of a bill was already refunded, the "By item" refund screen now says how much was refunded and how much is left, and will not let staff continue when the items they pick come to more than what is left. Before, staff only found out after the manager had typed their PIN.

## Unreleased - Guest ordering: a retry when the restaurant can't be reached, and the kiosk warns before clearing an order (#555)

- Fixed: a guest scanning the table QR on a weak signal was told ordering wasn't available. They now see "Couldn't reach the restaurant - check your signal and try again" with a "Try again" button.
- Fixed: the self-service kiosk cleared a guest's order after 90 seconds with no warning. It now shows "Still ordering?" with a "Keep ordering" button and a 15-second countdown first.
- Fixed: "Start over" on the kiosk cleared the order at once. With items in the cart it now asks first; it is also bigger and easier to tap.

## Unreleased - Counter: pay without scrolling past the menu on phones and tablets, and bigger quantity buttons on the bill (#559, #521)

- Fixed: on a phone or a tablet held upright, the counter made the cashier scroll past the whole menu to see the total and take payment. A bar now stays at the bottom of the screen with the item count, the total and a "Pay" button that jumps straight to the bill and payment buttons (#559).
- Fixed: the plus and minus buttons on the counter bill were small on tablets, and making them bigger squeezed the item name to one word per line. The buttons are now full size everywhere and the item name sits on its own line above them (#521).

## Unreleased - Operator console: seven small fixes (#553)

- Fixed: when switching a restaurant to Live or Test fails, the dialog stays open with the reason still filled in, so the operator can just try again.
- Fixed: clearing a field in Business details now says "Required" under it, instead of leaving "Save changes" greyed out with no reason.
- Fixed: Card readers explains "Add an outlet first" when "Register reader" is off because the restaurant has no outlets yet.
- Fixed: the "Use a simulated reader (sandbox)" option only shows for restaurants on the Stripe sandbox, not on live accounts.
- Fixed: the Devices table names each device type in words (for example "POS (Point of Sale)") instead of short codes.
- Fixed: in the Generate code drawer, the Tenant, Outlet and Device Type labels are linked to their lists for screen readers.
- Fixed: error messages on the Agreements and Mail inbox pages show in red again.

## Unreleased - Till: four small fixes (#551)

- Fixed: the PIN sign-in screen showed a bold "Clock In / Out" that looked like a button but did nothing. It now reads "Signing in clocks you in."
- Fixed: logging a cash movement no longer shows red errors the moment the window opens. Each message shows only after that field is used or you try to save.
- Fixed: closing a shift with an exact cash count now says "Exact" instead of "Over +A$0.00".
- Fixed: "Reset table" on the table map asks for confirmation on the page instead of with a browser pop-up, and its buttons are easier to tap.

## Unreleased - Owner console: five small fixes (#552)

- Fixed: on the setup checklist, if "Mark as done" fails to save, a message now says so instead of the button quietly going back.
- Fixed: on a phone the Settings tabs row now scrolls sideways, so the last tabs (like Agreement) can be reached.
- Fixed: the menu list no longer shows drag handles on each row, since items cannot be dragged to reorder yet.
- Fixed: on Enrol device, the "Device Type" label is now linked to its list, so screen readers read it out.
- Fixed: in menu import review, clearing a price or typing something that is not a price puts the saved price back and shows "Enter a price", instead of leaving the cell blank while the old price is kept.

## Unreleased - Counter: no taking money against the old total while the bill updates (#548)

- Fixed: right after adding an item or changing a quantity on the counter, a quick tap on "Take A$X cash" could take the total from before the change. While the new total is loading, the total and the pay button now say "Updating total..." and the pay buttons stay greyed out until the new total shows.

## Unreleased - Kitchen display: station names on Done, larger modifiers, sign-out asks first, plain tab words (#549)

- Fixed: the Done tab lists tickets from every station but never said which one, so the grill's and the fryer's "Table 5" looked the same. Each Done ticket now shows its station name.
- Fixed: modifiers like "- no onion" were small and grey, and the Serve screen's item lines were small. Both are now larger and easier to read from a step or two away.
- Fixed: one tap on the sign-out icon next to the tabs signed the display out. It now asks "Sign this display out?" first.
- Fixed: the tabs say Cook / Serve / Done / Counts but the text under them said "Station queue", "Expo", "Bumped" and "All-day". That text now uses the tab's own word, and a signed-out display says "This display is signed out".

## Unreleased - Kiosk: order status no longer says "Pay at the counter" after paying by card (#547)

- Fixed: after a kiosk customer paid by card and tapped "Track your order", the order said "Pay at the counter", which sent people to queue again. It now reads "Collect when your number is called. If you have not paid yet, pay at the counter."

## Unreleased - Till: a failed add shows its message in the item sheet (#546)

- Fixed: when adding an item or combo from its options sheet failed (for example the item had just sold out), the sheet stayed open and the message appeared behind the dark overlay where nobody could see it. The message now shows inside the sheet, just above the Add button, on both the order screen and the counter.

## Unreleased - Till: a discount can be removed after it is applied (#544)

- Fixed: on the till's pay step, once a discount was applied there was no way to go back to no discount. Opening "Change discount" now shows a "Remove discount" button that takes the discount off and puts the total back to the full amount. No manager PIN is needed to remove it.

## Unreleased - Owner console: Tax Registration checks the GST rate and number (#545)

- Fixed: Settings > Tax Registration now checks your details before saving. A GSTIN must be 15 letters and numbers, an ABN must be 11 digits, and a GST rate, when typed, must be between 0 and 100 (left blank, the standard rate applies). The problem is shown under the field and Save stays off until it is fixed. If you are not GST registered, only the number being filled in is checked, same as before.
- Fixed: when the server refuses a Tax Registration save and says why, that reason now shows under the form instead of a general "Couldn't save" message.

## Unreleased - Owner console: unsaved edits are no longer thrown away without asking (#543)

- Fixed: closing the menu item editor after changing the name, description or other details now asks "Discard your changes?" first, with "Keep editing" and "Discard changes". Nothing is asked when nothing changed.
- Fixed: in the item editor, allergens and modifier groups now say "Saved automatically", so it is clear they do not wait for the Save button.
- Fixed: in Settings, switching tab or outlet with unsaved Outlet, Branding or Tax Registration changes now asks before leaving.
- Fixed: reloading or closing the browser tab with unsaved changes in these screens now shows the browser's "leave site?" warning.

## Unreleased - Till: "Different amount" can key cents (#542)

- Fixed: on the till's pay step, "Different amount" only took whole dollars or rupees, so a split such as A$18.75 on card with the rest in cash could not be keyed. The keypad now has a "." key, like the shift keypads; "18" still means 18.00.

## Unreleased - Public page: "Sign in" shows in the header on phones (#538)

- Fixed: on a phone the "Sign in" link at the top of the public page was hidden, so an owner had to scroll to the bottom of the page to sign in. It now shows on phones too.

## Unreleased - Kitchen display: a failed bump no longer says "retrying" (#537)

- Fixed: when a bump, recall or refire failed, the ticket showed the error followed by "- retrying" in small red text, although nothing was retrying any more, so the cook waited. It now reads "Didn't go through:" followed by the reason, in larger text, so the cook knows to tap again.

## Unreleased - Kitchen station screen: new tickets are marked NEW for a few seconds (#533)

- Fixed: a new order just appeared at the end of the kitchen screen, easy to miss for a cook at the stove. A ticket that has just arrived now shows a NEW badge and a pulsing outline for 10 seconds. Tickets already there when the screen opens are not marked. Devices set to reduce motion get the badge without the pulse. No sound yet.

## Unreleased - Guests are told when someone else at the table sends the order (#531)

- Fixed: when another guest at the table placed the order, everyone else's cart quietly went blank with "Nothing yet", so guests added the same dishes again. Their phones now say "Sent to the kitchen - someone at your table already placed it", with a link to follow the order. A guest who removes their own last item still sees the usual empty cart.

## Unreleased - Guests confirm before sending the whole table's order (#530)

- Fixed: on the guest ordering page, any guest could tap "Place order" and send everyone's items to the kitchen while friends were still choosing. When the order holds other guests' items, the page now asks first, for example "Send 5 items for Priya, Rahul and you to the kitchen? This sends everyone's items, not just yours.", with "Send order" and "Not yet". A guest whose order holds only their own items sends straight away, as before.

## Unreleased - Till: a rejected manager PIN on a discount no longer leaves the bill stuck (#529)

- Fixed: a large discount needs a manager PIN, but the PIN is only checked when the bill closes. If it was wrong, the cashier saw an error after the money was already taken and "Close bill" kept failing. Now the till says the manager PIN for the discount was not accepted and offers "Re-enter manager PIN" (closes the bill straight away with the new PIN) or "Remove discount" (the full total comes back and the till shows what is still to collect). The PIN screen for a discount also says the PIN is checked when the bill is closed.

## Unreleased - Plain connection messages on the till, kitchen, guest and operator screens (#517)

- Fixed: when a request failed, the till, kitchen screen, guest ordering pages, operator console, device setup screen and the sign-in pages showed technical lines such as "The API could not be reached" or "The request failed". They now use the same plain words as the owner console: "Couldn't reach the server. Check your internet connection and try again." when the device got no answer, and "Something went wrong on our side. Please try again." when something failed on our end.

## Unreleased - Kitchen display: a bump can be undone for 5 seconds (#512)

- Fixed: on the kitchen station screen, a ticket bumped by mistake disappeared with no way back except finding it on the Done tab and tapping Recall. After a bump, a bar at the bottom of the screen now shows "Bumped <ticket>" with a large Undo button for 5 seconds; Undo sends the ticket straight back to the station. If the undo fails, the bar says to use the Done tab instead.

## Unreleased - Ops console: saving on a restaurant's page no longer blanks the page (#511)

- Fixed: on a restaurant's page in the operator console, every save (status change, notes, subscription, card readers and so on) briefly replaced the whole page with a loading placeholder and jumped back to the top, closing the open tab. The page now stays on screen while it refreshes, and if the refresh fails the last loaded details stay visible.

## Unreleased - Guest checkout keeps the bill up to date while others pay (#510)

- Fixed: while other guests paid their shares on their own phones, the bill screen kept showing them as "Outstanding" and kept offering "Pay full bill" until the page was reloaded. The bill now refreshes itself every few seconds while it is open, so paid shares show as paid straight away.

## Unreleased - Guests can get back to their orders, the bill and the menu from every screen (#509)

- Fixed: "Track your order" and "Request bill" were only on the screen shown right after an order was sent, so after adding more items or refreshing the page a guest could not find them again. The menu and the cart now always have a "My orders" link, and each order there has its "Request bill" button.
- Fixed: the order status screen and the bill screen now have a "Back to menu" link, so guests no longer need the phone's back button to order more.

## Unreleased - Guests can find the table PIN on the Cart screen (#508)

- Fixed: the 4-digit table PIN was only shown once, right after a guest started ordering, so a friend arriving later had no way to get it. The Cart screen now shows "Table PIN 1234 - share it so others at your table can join" near the top. It is not shown on a self-order kiosk.
- Changed: when someone joining types a wrong PIN, and on the join screen itself, guests are now told to ask someone at the table, and that the PIN is on their Cart screen.

## Unreleased - Quantity and remove buttons keep a full-size tap area on tablets and phones (#507)

- Fixed: on a landscape tablet the till shrank the + and - buttons and the bin on the order, and the X that removes a payment, to about half size. They now stay full size on every screen.
- Not changed yet: the same buttons on the counter screen's bill. At tablet width full-size buttons leave no room for the item name there, so that row needs a new layout first (#521).
- Fixed: on the refund screen you can tap anywhere on an item's name or price to tick it, not just the small box. Its + and - buttons and the "Back to payments" / "Back to bill" link are bigger.
- Fixed: in the guest cart and on the item page, the + and - buttons, the bin and the close X are bigger, and the bin sits a little further from + so it is harder to hit by mistake. In the cart, the item name now sits on its own line above the price and buttons, so a long name is no longer squeezed.
- Unchanged: what every button does.

## Unreleased - Owner console: the empty Printers list points to where printers are added (#505)

- Fixed: the Devices page said no printers were set up but gave no way to add one. It now says printers are added in Floor plan, under Kitchen Routing, with a "Go to Floor plan" link.
- Fixed: Floor plan only showed Kitchen Routing (where stations and printers are added) after you had added a floor. It now shows it straight away, below "No floor plan yet".

## Unreleased - Ops console: the new restaurant can be opened straight after creating it (#504)

- Fixed: after creating a restaurant, the last screen only offered the restaurant list, so you had to find the new restaurant again to set up payments, card readers or devices. The main button is now "Open <restaurant name>" and takes you straight to it.
- Unchanged: "Go to Tenants" and "Onboard another tenant" are still there. If the server does not say which restaurant was created, the screen shows those two buttons as before.

## Unreleased - Owner console uses plain wording when a save cannot reach the server (#502)

- Fixed: when the owner console could not reach the server, screens showed "The API could not be reached". They now say "Couldn't reach the server. Check your internet connection and try again." The same wording is used when a report export or a menu import upload cannot reach the server.
- Fixed: when the server failed without saying why, screens showed "The request failed". They now say "Something went wrong on our side. Please try again." The same line shows when our own server cannot reach the backend (it used to pass on "The API could not be reached").
- Unchanged: when the server explains what went wrong (for example a field that is not valid), that message is shown as before.

## Unreleased - Clock Out asks before ending the day (#501)

- Fixed: "Clock Out" sits right next to "Sign out" on the till's top bar and ended the staff member's work day in one tap. It now asks "Clock out?" first, explaining that it ends the work day and signs out but does not close the cash shift. "Stay signed in" goes back; only "Clock out" ends the day.
- Fixed: if clocking out fails, the till's top bar links no longer disappear. The error shows in the same box ("Couldn't clock out. Check the connection and try again.") and "Clock out" can be tapped again.
- Unchanged: "Sign out".

## Unreleased - Manager PIN dialog shows what is being approved (#500)

- Fixed: the manager PIN screen only said "Refund" or "Discount above threshold", and the screen behind it is dimmed, so a manager approved money without seeing how much. It now shows one clear line under the title: "Refund <amount> to <method>" for a refund (from a bill or from Refunds owed on the Payments screen), and "Discount <percent>% (<amount>)" for a large discount.
- Unchanged: when the PIN is asked for and how it is checked.

## Unreleased - Till says the card was approved when the bill cannot be refreshed (#498)

- Fixed: after the card reader approved a payment, if the till could not reload the bill it quietly went back to the pay step showing the old amount due, which made it easy to charge the card a second time. The till now shows "Card approved" while it updates the bill, and if that fails it says the card payment went through and not to charge the card again, with a Retry button.
- Unchanged: no other way to pay, and no Close bill, is offered until the bill is updated. Once it is, the bill closes itself as before when the card covered it.

## Unreleased - Closing a shift asks to confirm the counted cash (#495)

- Fixed: when closing a shift, one tap on "Submit count" closed the shift straight away, so a mistyped drawer amount became the final over/short. The till now asks "Submit counted cash?" and repeats the amount you keyed. "Go back" lets you fix it without losing what you typed; only "Submit <amount>" closes the shift.
- Unchanged: the count is still blind - the expected total only appears after the shift is closed. If closing fails, the error shows in the confirm.

## Unreleased - Guest checkout locks the pay buttons while a card payment is being confirmed (#494)

- Fixed: after a guest paid by card and the bill had not caught up yet ("Payment received - updating your bill"), the "Pay your share" and "Pay full bill" buttons still worked, so a worried guest could start a second card payment. While the payment is being confirmed both buttons are now greyed out and read "Checking your payment...".
- Unchanged: once the payment shows on the bill, or if it fails, the buttons work exactly as before.

## Unreleased - Ops console: device filters inside a tenant stay on the Devices tab (#492)

- Fixed: on a restaurant's page in the ops console, changing a filter, clearing filters or moving to the next page of the Devices tab jumped back to the Overview tab. The page now stays on the Devices tab.
- Unchanged: the main Devices page works exactly as before.

## Unreleased - Add item explains when the menu has no categories (#491)

- Fixed: in a brand-new menu with no categories, clicking "Add item" in the item panel did nothing and said nothing. The panel now says "Add a category first: close this form and use + Add under the category list." as soon as it opens, and clicking "Add item" without a category shows "Choose a category." under the Category box.
- Unchanged: an item still needs a category before it can be added.

## Unreleased - Device enrolment recovers when the network fails (#490)

- Fixed: if the connection dropped while setting up a till or kitchen screen with an enrolment code, the screen stayed on "Enrolling..." forever and could only be fixed by reloading the page. It now shows "Enrolment failed. Check your connection and try again." and the Enrol button works again, with the code and name you typed still filled in.

## Unreleased - Guest ordering no longer loops when the table session has ended (#489)

- Fixed: when a guest's table session had ended (bill settled, closed by staff, or timed out) and they opened the menu, cart, checkout or order status, the browser bounced between pages forever and never showed anything. They now land on the "Scan your table's QR code" page and can scan again to rejoin.
- Unchanged: the menu, cart, checkout and order status still need a live table session.

## Unreleased - Failed reads are sent again before a screen shows "couldn't be loaded" (#486)

- Fixed: on production about 1 request in 5 to the web app was failing (500, 502 or 503), so console, till, kitchen and guest screens kept showing "... couldn't be loaded" with Retry. Every read now gets up to three more tries (after 0.15 s, 0.4 s and 0.8 s) before the screen reports a failure. Measured against the live failures: one try 43 of 200 failed, four tries 0 of 200.
- Unchanged: writes (adding an item, taking a payment, saving a setting) are sent once, so nothing is ever applied twice. A write that fails still shows its error and can be tried again by hand.
- Not fixed here: the cause is the Cloudflare Workers Free plan's 10 ms CPU limit per request. See `docs/KNOWN_ISSUES.md` and ADR-016.

## Unreleased - Sandbox card payments for Test-mode restaurants on the ops console (#475)

- Added: the Stripe account card on a tenant's Payments tab says which Stripe the restaurant is on: "Stripe sandbox (test payments, no real money)" or "Stripe live (real money)". A Test-mode restaurant on a server without sandbox keys reads "card payments are simulated", as before. Needs restiq-backend#335.
- Added: for a Test-mode restaurant the first button reads **Set up sandbox payments** - it creates the restaurant's test Stripe account, never the live one. After the switch to Live the card shows live and says the restaurant onboards again for live payments.
- Changed: on the sandbox, Register reader starts with **Use a simulated reader** ticked, since there is no real reader to pair. Live is unchanged.
- Confirmed: the till needs no change - the TEST badge stays in Test mode, and Simulate approve / decline already shows for a simulated reader (#468).

## Unreleased - Custom-amount refunds, a readable refund receipt, a dark manager PIN pad (#474)

- Added: the refund screen has **By item** and **Custom amount**. Custom amount takes a goodwill amount on the keypad (tax included), shows how much of the bill is left to refund, and won't process more than that. Method, reason and manager PIN work as for an item refund. Needs restiq-backend#334.
- Fixed: the "Credit note issued" screen showed long internal ids for the credit note and the bill. It now shows the bill number and the table or token, and a custom refund shows its amount instead of an empty item list.
- Fixed: the manager PIN pad opened as a light box on the dark till. It now uses the till's dark theme everywhere it appears: bill refunds, refunds owed on Payments, discounts and voids.

## Unreleased - Card reader follow-ups: send waits for readers, Simulate only for test payments, refund owed from the till (#468)

- Fixed: tapping the card send button before the reader list had loaded sent to no reader and failed ("Choose the card reader"). The button now reads "Finding card readers…" and waits; if the list can't be loaded the till keeps using the simulated terminal as before.
- Fixed: **Simulate approve** / **Simulate decline** showed on every reader payment until one was pressed. They now show only for a test payment - a simulated Stripe reader, or the built-in test terminal - never on a real reader.
- Added: each row under "Refunds owed" on the Payments screen has a **Refund** button. A manager approves it with their PIN and a reason (same as a bill refund); the card is refunded and the row goes. If the refund fails the message shows and the row stays. Needs restiq-backend#329.
- Confirmed: re-opening a bill whose card payment is still waiting shows the waiting panel with **Cancel** straight away, on the table pay screen and at the counter (the backend now keeps returning a reader payment past its 5-minute clock, restiq-backend#327). A reader busy with another bill shows "In use" (#469).

## Unreleased - Every tap counts on the order screens (#473)

- Fixed: taps on a menu item while the previous one was still on the network were dropped (five fast taps on a 400 ms network gave quantity 3). Taps made meanwhile now wait their turn and go out once the screen is free, repeat taps on one item as a single quantity change. Counter and table order screens.

## Unreleased - Table map keeps itself fresh, and small till fixes (#472, #473)

- Fixed: a table opened on another tablet stayed "Available" until Refresh was pressed. The table map now reloads quietly every 10 seconds while it is on screen, and as soon as the tab comes back - never while a dialog is open or an action is running.
- Added: a cashier can take payment on a waiter's table without taking it over - **Just take payment** in the "someone else's table" dialog, on the table map and on Open orders.
- Fixed: Open orders showed amounts in rupees on an Australian restaurant; it now uses the restaurant's currency.
- Added: Open orders marks orders with items not yet sent ("2 not sent"), and leaving an order with unsent items asks first: **Send to kitchen** or **Leave anyway**.
- Changed: "Not this restaurant? Re-enrol" on the PIN pad asks before unlinking the till.

## Unreleased - New pay step: choose how, one button, the bill closes itself (#469)

- Changed: no payment method is preselected (Cash used to be, so one tap on "Exact remaining" recorded cash by mistake). The pay screen asks "How is the guest paying?" - Card, Cash, UPI (India), Other - and nothing can be recorded before a choice.
- Changed: after the choice the exact amount due is filled in and one button says what it does: "Take A$37.50 cash", "Send A$37.50 to Counter 1", "Record A$37.50 paid elsewhere". **Different amount** opens the keypad and note buttons for part payments and cash over the total.
- Changed: the "Finalise" (tables) and "Charge" (counter) buttons are gone. The bill closes itself as soon as what is recorded covers the total - cash, other, or a card approved on the reader. A **Close bill** button appears only if that close fails or a bill is opened already fully paid.
- Changed: the paid screen says "Paid" with the total and any change due, then **Back to tables**, **Print receipt** and a **Refund** link (tables) or **Start next order** (counter). This brings back the actions removed in #226 (#277).
- Changed: "Settle" on the order screen is now "Pay". "Add discount" is offered only before any money is taken. A card reader that is taking another payment shows "In use" and cannot be picked.
- Known: on a phone the counter screen still stacks menu, bill, then pay, so paying there needs a scroll.

## Unreleased - Order screen fits every till size (#471)

- Fixed: on an upright tablet, a phone or a short landscape screen the order's total, **Send to kitchen** and **Settle** were below the screen (up to 1,340px on a phone), and at 1280x720 the pay button was cut off. The order screen is now one screen tall: the menu scrolls on its own and the total and both buttons stay pinned. Below 1024px the order's lines fold behind **View order**; the bar shows the item count and total as items are added.
- Fixed: the item options sheet ran off the right edge of a 360px phone; its buttons wrap and long names break.

## Unreleased - POS navigation dead ends (#470)

- Fixed: Payments (refunds, reprints) was only reachable from the Shift page. The table map and the counter have a **Payments** button.
- Fixed: Shift, Payments, Open orders and Status had no way back to selling. Their top bar starts with **Tables** or **Counter** (the same choice the sign-in landing makes).
- Fixed: "Open shift" on the pay screen left the cashier on the Shift page. It now shows **Back to bill** once the shift is open (`returnTo`, same-site `/pos/` paths only).
- Fixed: a refund opened from Payments goes **Back to payments** (it went to the bill's pay screen).

## Unreleased - No hub-status 404 in the till's console (#466)

- Fixed: every signed-in `/pos` page asked `GET /pos/api/hub/status` and, on the cloud, got a 404 that the browser logged as an error. The till's API route now answers 204 for "no hub here"; `getHubStatus()` returns `null` and `useHubStatus` stops polling on it. On an offline hub nothing changes. Together with restiq-backend#259 (no open shift answers 204) a till screen now loads with no failed request.

## Unreleased - POS minors: counter take-over, no UPI in Australia (#391)

- Fixed: taking over a counter order from "Open & held orders" opens the Counter screen with its token (it opened the table order screen titled with an internal id). Table orders are unchanged.
- Fixed: UPI is offered only to Indian restaurants (`hasUpi()` in `lib/money.ts`): an Australian till has no UPI tender when settling (table and counter), no UPI refund choice, and its card terminal screen draws only Cards and Wallets.
- Backend (restiq-backend#324): a counter line is charged the price its tile shows (one price for every channel), and the "no card terminal" message no longer mentions UPI outside India.
- Already in place, no change: the owner console sets one price per dish (#272); cash is rounded to 5c in Australia, cash part only (#377).

## Unreleased - Console polish (#390)

- Fixed (operator console): catalog prices use the market's format (A$12.50, ₹199.50; they showed "$" and rounded rupees). A tenant's Subscription tab shows "Standard · Monthly · A$99.00 per month" (or "No price set") instead of the raw plan name, and hides the ACTIVE badge while the restaurant is not live yet; its card billing amount and invoice amounts use the same money format, no longer the browser's. "Taking real payments since..." uses the consoles' fixed date format. "Recent onboardings" shows the TEST badge.
- Fixed (owner console): the receipt preview shows the saved tax number ("GSTIN: ..." / "ABN: ..."); the agreement shows "Loading the agreement..." until the PDF has loaded.
- Fixed (kitchen display): the empty Done screen says "No bumped tickets in the last 12 hours".
- Removed: the unused `jszip` dependency.

## Unreleased - Removed device notice, kiosk heartbeat (#389)

- Fixed: a till, kitchen display, card terminal or printer screen on a device the owner removed no longer shows "Reconnecting" or "Couldn't load... Retry" forever. The API's 401 `device_revoked` now sends it to the PIN screen with "This device was removed by the owner" and a "Set up this device" link to `/device`.
- Added: a kiosk tab reports in every 30 s (`POST /qr/auth/kiosk/heartbeat` -> restiq-backend#322), on the start screen and while ordering, so the owner's Devices page shows it online. When the API says it is no longer an active kiosk, the start screen says "This kiosk isn't in use" instead of "Tap to start". With an older backend the heartbeat is refused and nothing changes.
- Already covered by #371, no change here: an ended session (the owner signing out in another browser, a revoked PIN) returns each console to its sign-in page.

## Unreleased - Till landing by outlet type, long kitchen tickets, demo links (#388)

- Changed: after PIN sign-in the till opens on Counter at quick-service and food-court outlets and on the table map everywhere else (needs restiq-backend#320, which adds the outlet's `type` to the sign-in reply; with an older backend the till opens on the table map as before). The Counter / Tables switch is unchanged.
- Fixed: a long kitchen ticket no longer pushes BUMP below the screen. A ticket over 12 rows (a dish, a modifier and a note are one row each) splits into cards side by side: "1/3", "cont. 2/3"... with the same ageing colour and elapsed time on each, and BUMP / REFIRE (or RECALL) on the last one. Fixed size, not measured from the screen (`TICKET_ROW_BUDGET`).
- Fixed: the landing page shows its "Live demo" links and demo copy only where `/demo` exists (`demoPagesEnabled()`); the page is now rendered per request so `DEMO_PAGES` is read at run time. The demo page test takes its restaurant names from `demo-logins.ts`.

## Unreleased - QR guest minors (#385)

- Changed: the guest order status page numbers orders "Order 1", "Order 2"... (kiosk orders show their pickup number); the internal id is gone. The welcome screen asks for a name only, with no phone number. An outlet with no dishes shows "The menu isn't ready yet". The guest menu and dish page show a veg / non-veg marker and the dish description; the till tile shows the marker; the owner's dish editor has an optional Description (300 characters). The menu remembers the chosen category when a guest opens a dish and comes back. The simulator's Guest QR no longer has a built-in table: paste the table's QR link instead.

## Unreleased - Payments lists refunds owed (#386)

- Added: the till's Payments screen shows a "Refunds owed" panel above the totals when a guest's card was charged after their bill was already paid (the backend flags the payment instead of adding it to the bill). Each row gives the date and time, bill, table or token, method and amount, with a note to refund it in the card provider's dashboard. Read-only; nothing shows when there are none. The other half of #386, taking a payment at the counter while a card payment is pending, was already in place (it shipped with #404); this entry is only the refunds-owed panel.

## Unreleased - till works at phone width (#384)

- Fixed: on a phone the till's top bar (Shift, Open orders, Payments, Status) scrolled its links sideways, so a waiter saw only "Open orders". The links now wrap onto extra lines so all of them, including Clock Out and Sign out, show. Header buttons and links, category tabs, menu search, Add discount, Refresh, Refund, Re-enrol and the shift and device buttons are at least 40px tall on a phone; desktop sizes are unchanged.

## Unreleased - kitchen display Serve rail wraps (#372)

- Fixed: on the kitchen display's Serve screen the order cards sat in one sideways-scrolling row, so with eight or more orders the later ones - including a Ready one - were off-screen. The rail now wraps onto new rows and scrolls down, like the Cook rail.

## Unreleased - an ended session returns to sign-in (#371)

- Fixed: when a session ends (expired, revoked, signed out elsewhere) the till and kitchen display go to the PIN pad, the owner console to owner sign-in and the Platform Console to operator sign-in, with the "session expired" notice and a return to the same screen. Before, the 401 was swallowed: the kitchen display said "Reconnecting" forever and the consoles showed "couldn't be loaded". A wrong PIN or password, which also answers 401, signs nobody out. This also covers a cookie that has simply expired: that request is redirected to the sign-in page, which the consoles used to read as an empty answer.

## Unreleased - till menu stays current; a sold-out tap no longer jams the cart (#374)

- Fixed: the counter and order screens re-read the menu every 30 seconds and when the tab comes back into view, so a dish marked sold out (or back on) changes on the till without a reload. The order in progress, tenders and any open sheet stay as they are.
- Fixed: on the counter, a first item refused as sold out no longer leaves the cart stuck on "Loading the bill…". The new order shows with its token and **Discard empty order**, the next item goes into the same order, and the refused tile turns Sold out at once (on the order screen too).

## Unreleased - cash round-off sent to the server, tendered and change printed (#377)

- Fixed: a cash bill settled with rounded cash (₹890 on a ₹890.40 bill) was posted as ₹890.40, so shift close expected 40 paise that were never in the drawer. The till now posts the cash that went into the drawer and the server stores the round-off on the bill.
- Fixed: Australian cash is rounded to the nearest 5 cents on the till (A$12.33 is collected as A$12.35). Card and other non-cash tenders stay exact. On a split bill only the cash part is rounded.
- Fixed: the invoice page and the printed receipt show the stored round-off (split bills included) and, when change was given, "Cash tendered" and "Change" under the cash payment.
- Added: owner console, Reports > Payments: a **Round-off** total next to Total and Tendered.

## Unreleased - shift keypads read whole rupees / dollars (#370)

- Fixed: the opening float, cash movement and drawer count keypads read typed digits as paise / cents, so 1000 opened a ₹10 float. They now read whole currency units like the tender keypad, with a **.** key for paise / cents (523.45). Clear sits under the amount on these three keypads.

## Unreleased - Platform Console sidebar stays put (#440)

- Fixed: the Platform Console sidebar no longer scrolls away with a long page. It stays at window height, with **Sign out** always in view, and scrolls on its own on a short window.

## Unreleased - service mode: open a restaurant as its owner (#449)

- Added: Platform Console, tenants list (new Service column) and tenant page: **Open as store** asks for a reason, then opens that restaurant's owner console in a new tab in service mode. Disabled for an inactive tenant.
- Added: owner console, service mode: an amber bar on every signed-in page names the restaurant and the operator, counts down the 1-hour session and has **Exit service mode** (the sidebar's Sign out reads the same). The agreement can be read but not signed, and card readers can't be ordered; the "please sign" strip is hidden.
- Added: the sign-in page explains an expired service link and an ended service session.
- Fixed (#451): **Open as store** no longer dies on a restaurant address that does not exist (every restaurant on dev): if the address does not answer, the handoff uses the console's own address. A fresh session reads "Ends in 60 min", not 61.

## Unreleased - shorter "what Stripe still needs" list (#441)

- Platform Console, tenant Payments tab: the list of what Stripe still needs is now one line ("Stripe still needs 19 things · 19 overdue · waiting on the owner") that opens on click. Repeats are merged into one row per title with a count, so 19 rows become 6. A list of three rows or fewer starts open.
- Anything Stripe rejected is shown above the list, so it is visible without opening it.

## Unreleased - install banner off the till, POS at 390px (#373, #384)

- The "Install RESTIQ" banner no longer shows on /pos or /kds, so it can't cover TOTAL, Charge or the PIN pad. It still shows on the owner console and other pages.
- Checked the waiter path at 390x844 (PIN pad, table map, order screen with menu grid, settle): no sideways scroll and every main button is visible and tappable. No layout change was needed.
## Unreleased - POS on a phone (#443, #444, #445)

- Every POS dialog (manager PIN, discount, log cash movement, transfer table) now fits the screen and scrolls inside itself, so Approve and Cancel are reachable in landscape; the modifier and combo sheets size to the visible screen.
- Shift, Open orders and Payments no longer scroll sideways on a 390px phone: the shift-bar links scroll inside the bar instead; desktop is unchanged.
- Small controls (line steppers, remove/void, tender remove, sheet close and quantity, Exact remaining, quick cash notes, back links, error Dismiss, terminal Cancel, shift-bar links) are at least 40px on phones and tablets; Payment method buttons are all the same height.

## Unreleased - reorder an item already sent to the kitchen (#442)

- POS order screen: tapping a plain item whose line is already in the kitchen now adds a new line instead of failing with "line already sent". An unsent line of the same item still just gets its quantity bumped.

## Unreleased - offline hub status and sync issues (#437)

- POS/KDS and QR/kiosk sign-in work over plain http on the shop LAN: session cookies are `secure` only on https requests.
- POS on a shop hub (shift bar, table map and counter; the lock banner on every screen): the status pill shows "Online" or "Offline · N sales waiting to sync", a red banner explains when new sales are locked (offline too long, or till removed), and managers (`settle_bills`) get a Sync issues screen to review and acknowledge rejected or never-synced sales. Off a hub nothing changes.

## Unreleased - per-restaurant billing contracts (#433)

- Ops: tenant Subscription tab has a "Billing contract" card: typed line items (description, qty, amount per billing period, every period or one-time) that replace the plan price; "Start from plan price", live per-period and next-invoice totals, saved with an audited reason. Billed one-time lines are read-only; with card billing active, changes apply from the next invoice, and a Stripe sync failure is shown inline (the contract stays saved; Save again retries).

## Unreleased - owner console gaps from the full demo (#431)

- Menu: a new add-on group's options take an extra price ("Bacon +A$4.50"); blank is free, negative or invalid prices are blocked.
- Devices: every enrolment code generated this visit stays listed, newest first, labelled with its device type (older codes keep working until used or expired).
- Payments report: kiosk orders are labelled "Kiosk" instead of "POS".

## Unreleased - card readers (#429)

- Ops: tenant Payments tab lists, registers (incl. a sandbox simulated reader) and removes Stripe card readers, and manages that tenant's reader orders; new Reader orders page across tenants; reader prices per country on Plans.
- Owner admin: Settings > Card readers shows their readers and orders and lets them order readers, paid now with the card on file.
- POS: the card terminal tender sends the payment to the outlet's Stripe reader (picker when several, offline readers unavailable), waits for the tap with Cancel, shows declines with Retry; sandbox shows Simulate approve / decline. Outlets without readers keep the simulated terminal.

## [Unreleased]

### Added
- **Run on a Windows till** (#304). Server code reads the API address from `RESTIQ_API_URL` when the app starts, falling back to `NEXT_PUBLIC_API_URL`, and `RESTIQ_STANDALONE=1 pnpm build` makes a standalone build (`.next/standalone/server.js`). The Windows hub till can run this same build against its own local POS service without a rebuild. The Cloudflare Workers build is unchanged (OpenNext already builds standalone).
- **Stripe onboarding you can follow** (#427, needs restiq-backend#284 onboarding fields): the ops Payments tab's Stripe account card is a stepper (account created → owner details sent → card payments → payouts to the bank) with a "What Stripe still needs" list (title, Stripe's problem text, Overdue / Due now / Later, what it blocks, whether it waits on the owner or on Stripe) and an "All set" line when nothing is due. "Continue on Stripe" (or "Set up Stripe account") opens the onboarding link straight in a new tab; "Copy link for owner" copies it. The Subscription tab's card billing gets the same "Open checkout" / "Copy link for owner" pair. `/stripe/done` is a full-screen dark result page (animated check, still under reduced motion; clock for an expired link; cancelled checkout) that counts down and returns operators to the tenant's Payments or Subscription tab and owners to `<slug>.<base domain>/admin`, with a "Go now" button.
- **Guests pay by card on their phone** (#427, needs restiq-backend#284): when the bill carries `cardPayments` (a Live tenant with an active Stripe account), "Pay your share" and "Pay full bill" open Stripe's Payment Element on the restaurant's connected account (Apple Pay / Google Pay only where ops allowed them) instead of the simulated outcome picker. After paying, the screen syncs the payment with the server; a 3-D Secure redirect comes back to checkout and syncs once. If the bill lags behind, it shows "Payment received — updating your bill" with a Refresh. Test-mode tenants keep the simulated flow. Ops Payments tab: Card can't be turned off (Apple Pay and Google Pay run on card payments). New deps `@stripe/stripe-js` 10.3.0, `@stripe/react-stripe-js` 7.0.1.
- **Stripe payments in the ops console** (#425, needs restiq-backend#282): tenant detail has a Payments tab (Stripe connect status, onboarding link to copy or open, accepted methods Card / Apple Pay / Google Pay, platform fee percent + fixed; saves are audited). The Subscription tab gains Card billing with a billing link. New public `/stripe/done` page is where Stripe sends owners afterwards.
- **Dev environment** (#423): `pnpm run deploy:dev` builds with the dev API (`restiq-backend-dev.fly.dev`) and base domain and deploys the `restiq-web-dev` Worker on `dev.niftypos.com.au/*`.

### Changed
- **Production domain is niftypos.com.au** (#421): Worker routes, `NEXT_PUBLIC_API_URL` (`https://api.niftypos.com.au`) and `NEXT_PUBLIC_BASE_DOMAIN` move off dailypos.shop; tenant subdomains are now `<slug>.niftypos.com.au`.

### Fixed
- **Guide video on iPhone** (#419): `/guides/making-demo-videos/video` (route handler) serves the demo video with byte ranges (206/416), because Cloudflare static assets ignore Range and iOS Safari won't play without it; the guide's `<video>` uses it.

### Added
- **Guide page: how we make the demo videos** (#417): static page at `/guides/making-demo-videos/` (`public/guides/making-demo-videos/`) with the 2-minute demo video embedded; explains the scripted recording, JSON plan, ElevenLabs voice and ffmpeg build, and how to make a custom video.
- **Windows app download** (#415): landing footer links to https://github.com/AusPosRest/restiq-downloads/releases/latest/download/RESTIQ-POS-Setup.exe (latest GitHub release of the public `AusPosRest/restiq-downloads` repo, which holds installers only).

### Fixed
- **Android release key in asset links** (#413): `/.well-known/assetlinks.json` also lists the restiq-android release-key fingerprint, so the signed app (1.0.1) runs full-screen without Chrome's URL bar.
- **Outlet load failure** (#408): when the outlet list fails to load, Settings > Outlet/Capabilities, Devices, Floor plan and Reports > Payments show an error with Retry instead of "No outlets yet" (`OutletContext` now exposes `failed` and `reload`).
- **Dashboard "As of" timezone** (#409): the freshness badge uses the selected outlet's timezone, like the reports, not the browser's.

### Added
- **Cloudflare Workers deploy** (#397): `pnpm preview` / `pnpm run deploy` build the app with OpenNext and publish it as the `restiq-web` Worker on `dailypos.shop` and `*.dailypos.shop` (ADR-015).
- **Sydney region label** (#399): the ops console's tenant overview shows `au-sydney` as "Australia (Sydney)" and flags Indian tenants hosted there ("no Indian region yet").
- **GST split rounding setting** (#369, needs restiq-backend#244): Settings > Tax Registration lets an India owner choose how CGST/SGST are rounded on odd paisa: Exact total (default, ₹289 @5%: ₹7.22 + ₹7.23 = ₹14.45), Equal halves rounded half up (₹7.23 + ₹7.23) or Equal halves rounded half to even (₹7.22 + ₹7.22). The settle screen's discount preview follows the bill's `gstSplitRounding`.
- **QR special instructions** (#363, needs restiq-backend#231): guests can add an optional note of up to 200 characters on item detail and review it beneath the cart line. Blank notes are omitted.
- **Outlet tab** (#329, needs restiq-backend outlets PATCH): Settings > Outlet (now the default settings tab) lets the owner edit the selected outlet's name, address and timezone; outlet type stays read-only. The go-live checklist's "Outlet details" step links here instead of just "Mark as done".
- **Test / Live mode** (#346, needs restiq-backend#213): operators switch a tenant between Test and Live from its page (confirmed and audited); new tenants can start in Test from the wizard. Test tenants are badged TEST in the Platform Console, the owner console, the POS and the KDS, and their invoices and receipts say "Test mode - not a valid tax invoice".
- **Plans by country** (#337): the Plans page shows India and Australia in separate sections, each with its currency, instead of one mixed table.
- **Plans page** (#323, needs restiq-backend#201): Platform Console > Plans lets operators set each country's Standard and Enterprise price per outlet per month (blank = on quote) and the annual discount, with an audited reason. The onboarding wizard reads these prices; nothing is hard-coded any more.
- **India plan prices** (#321): the onboarding wizard prices Indian tenants in rupees: Standard ₹499 and Enterprise ₹999 per outlet per month (₹399 / ₹799 billed annually), instead of "Price on quote".
- **Mail inbox simulator** (#318, needs restiq-backend#198): `/simulator/inbox` lists every email the backend would have sent (owner invites, password resets) when it runs with `MAIL_PROVIDER=simulator`. Newest first, filter by address, clickable links, refreshes every 5 seconds.
- **Mail inbox moved into the ops console** (#325): the inbox is now `/ops/inbox` in the Platform Console, reading the backend's authenticated `GET /ops/v1/dev-inbox` instead of the public `/dev/v1/inbox`. `/simulator/inbox` redirects there.
- **Show password toggle** (#327): the six password fields (ops login, admin login, accept invite, reset password) have an eye icon to reveal the typed password.
- **Staff work at chosen outlets** (#316, needs restiq-backend#197): Add staff and the staff list let the owner pick the outlets each person works at ("Every outlet" by default). Their PIN only signs in there; a till of another outlet says they aren't set up to work there.

### Fixed
- **Guest QR and kiosk currency** (#403): the empty cart and the guest bill/checkout price in the tenant's currency (A$ for an Australian tenant) instead of ₹ - read from the menu, since the backend's empty cart falls back to INR.
- **Pay at the counter** (#404, needs restiq-backend#278): when the guest bill says `paymentsAvailable: false`, or a pay attempt returns 409 `provider_unavailable`, the guest checkout shows "Please pay at the counter" instead of the payment sheet; the kiosk says "Card payment isn't available here yet - please pay at the counter".
- **POS Refund reachable again** (#405): each finalised bill in POS > Payments has a Refund link to its refund screen (manager PIN still asked there). The settle screen stays without it (#226).
- **Large cash tender check** (#406): the settle keypad keeps whole rupees/dollars (#306) while the shift float and blind count key cents, so it now asks before adding cash over 10x what is still due (typing 6000 for 60 recorded a 6,000 tender).
- **Card terminal only when one exists** (#407): once the server says the till has no card terminal, the option is hidden for the rest of the tab's session and the cashier is told to record the card as External.
- **Counter doesn't send to the kitchen before payment** (#361): Charge on the QSR counter no longer sends the order to the kitchen before finalising. The backend fires the kitchen inside a successful finalize, so a failed payment (for example no open shift) leaves no ticket for an unpaid order on the KDS; the error is shown and the cart is kept.
- **Settle screen tax lines add up after a discount** (#369, AP-pe-6 / AP-se-20): with a discount entered, CGST/SGST (or GST) are shown on the discounted value, as finalize charges them, so Discount + tax lines add up to TOTAL (₹737.50 with 25% off: CGST ₹13.83 + SGST ₹13.83, TOTAL ₹580.78). GST is rounded once and split CGST = floor(half), SGST = remainder (restiq-backend#244). Without a pending discount the bill's own figures are shown as the server sent them.
- **Menu variants, kitchen and QR tables** (#344, needs restiq-backend#211): adding Half to a dish keeps the full portion on sale; portions are priced when added (also on Add Item); dishes the till or QR can't sell are flagged; prices show paise; items can be sent to a kitchen station and marked veg/non-veg; the kitchen display reports in to Devices, wraps its tickets and drops day-old leftovers; expo keeps paid orders until cooked; diners learn a table is taken before building a cart, and an abandoned table frees up after 30 minutes.
- **Simulator devices sign in** (#346, PE-26 / CU-25): each simulated device opens in its own window on its own `sim-<id>.localhost` address, so its login cookie is kept; the simulator page lists the devices with Focus, Close and Re-open.
- **/demo publishes no operator login** (#346, PE-30): `/demo` and `/simulator` answer 404 in production unless `DEMO_PAGES=on`; `/demo` lists only Test-mode tenants' logins.
- **Console polish** (#346): agreements hint (PE-1), A$ label (PE-3), shipped-only plan features (PE-4), resumed wizard prefills the owner (PE-5), wizard draft/phone/switch/button fixes (PE-6), branding preview in the tenant's name, currency and tax (PE-8), QR sheet layout and PNG text (CU-8 / PE-20), KDS heartbeat (PE-25), owner console at 390 px (PE-27), used/invalid invite links (PE-31), RESTIQ naming and setup page header (PE-32), staff without email (CU-3).
- **Import page, tax number check, QR sheet PDF** (#354, needs restiq-backend#222): the menu import page sits inside the owner console (sidebar and header) and offers "Continue your import" for an upload not yet added to the menu (also in the Menu page's import dialog) (PE-11); wizard step 2 says "Another restaurant on RESTIQ already uses this GSTIN/ABN" before step 3, without naming it (PE-6); the floor plan's QR sheet is one "Print or save as PDF" button giving A4 pages of cards instead of a ZIP of PNGs (PE-20 / CU-8).
- **Simulator devices sign in** (#346, PE-26 / CU-25): each simulated device opens in its own window on its own `sim-<id>.localhost` address, so its login cookie is kept; the simulator page lists the devices with Focus, Close and Re-open.
- **/demo publishes no operator login** (#346, PE-30): `/demo` and `/simulator` answer 404 in production unless `DEMO_PAGES=on`; `/demo` lists only Test-mode tenants' logins.
- **Console polish** (#346): agreements hint (PE-1), A$ label (PE-3), shipped-only plan features (PE-4), resumed wizard prefills the owner (PE-5), wizard draft/phone/switch/button fixes (PE-6), branding preview in the tenant's name, currency and tax (PE-8), QR sheet layout and PNG text (CU-8 / PE-20), KDS heartbeat (PE-25), owner console at 390 px (PE-27), used/invalid invite links (PE-31), RESTIQ naming and setup page header (PE-32), staff without email (CU-3).
- **Menu variants, kitchen and QR tables** (#344, needs restiq-backend#211): adding Half to a dish keeps the full portion on sale; portions are priced when added (also on Add Item); dishes the till or QR can't sell are flagged; prices show paise; items can be sent to a kitchen station and marked veg/non-veg; the kitchen display reports in to Devices, wraps its tickets and drops day-old leftovers; expo keeps paid orders until cooked; diners learn a table is taken before building a cart, and an abandoned table frees up after 30 minutes.
- **Simulator devices are separate** (#339): on localhost each simulator frame loads from its own `*.localhost` address, so a POS till, KDS and kiosk are separate devices with their own logins. Device frames open the enrolment screen first. The Guest QR preset can be pointed at a real table with `NEXT_PUBLIC_SIMULATOR_GUEST_QR_PATH`.
- **POS mode toggle (#335).** The QSR counter and the table map now share one header (same title, toggle position and padding) with a Counter ⇄ Tables switch (knob on the current mode, one tap flips it), replacing the "Switch to Table Mode" / "Switch to Counter Mode" links.
- **Item drawer stays open on inline edits (#333).** Adding or removing a variant, or changing the photo, no longer closes the drawer; only Save closes it.
- **Directory search no longer flickers (#333).** The current results stay on screen while the next search loads, instead of flashing the loading skeleton on every keystroke.
- Owner console walkthrough bugs (#330):
  - **Add Item has a price.** Creating a menu item now asks for its price and posts it (dine-in, reason "Initial price") right after the item is created, the same way a price change saves; before, a new item had no price until someone opened it again and changed one.
  - **Menu list stays in sync.** A category's item count now goes up when an item is created in it (and moves with the item between categories), and the list's price column updates as soon as a price change saves, instead of waiting for a reload.
  - **Invite link copy.** The ops invite link no longer says "No email is sent in this prototype" - it now says the link was emailed and this copy is a backup, matching the mail inbox simulator that actually sends it.

### Fixed (Binflow first-run walkthrough, 2026-10-08)
- **POS money** (#306):
  - Cash above the total now gives change: the screen shows "Change due ₹43.70", Finalise works, and the cash is posted net of change so the bill sums exactly.
  - The payment keypad takes whole rupees/dollars (1100 is ₹1100, not ₹11). Exact remaining still covers paise and cents.
  - The bill lists CGST and SGST (or GST) lines instead of one Tax line.
  - A counter sale's Charge sends its lines to the kitchen before finalising, so counter orders reach the kitchen screen.
  - A paid order is read-only: no quantity or remove buttons, and its button reads "View bill".
- **Tills, kitchen screens and device pages** (#308, with restiq-backend#187):
  - A kitchen screen signs in after enrolling. Continue goes through the PIN pad bound to its restaurant, not to a page that said "set POS_TENANT_ID".
  - An enrolled till signs in to its own outlet without the outlet chooser, and shows the restaurant's name instead of an id. The device card shows the outlet name.
  - The mocked "Online" / "Printer Ready" pills and the made-up "App Version v2.4.1" are gone.
  - A wrong PIN says "Wrong PIN. Try again."
  - Opening a new code on a device that's already set up says it wasn't used.
  - Un-enrol sits behind "Set this device up as something else".
- **Platform Console first run** (#310, with restiq-backend#189/#191):
  - Dashboard KPIs are real.
  - The empty dashboard links to onboarding.
  - Subscriptions is folded into the tenant page.
  - The Dead-Letter Queue is renamed Failed syncs.
  - The Agreements page says to publish before the first onboarding.
  - The tenant Capabilities tab shows each outlet's real (owner) switches, read-only. The unused tenant toggles and the ops Branding tab are gone.
  - Delete tenant moves to a danger zone.
  - The wizard prices plans per market (India: on quote) and recommends a plan from the outlet count. It clears fixed errors as you type, pre-fills the owner from the primary contact, and keeps the invite link inside its card.
- **Owner console first run** (#312, with restiq-backend#193):
  - **Go live can be reached.** Floor plan and menu get "Mark as done", the checklist shows "You're live" for a tenant that is already live, and a **Setup** sidebar link leads back to it.
  - The invite page names the restaurant and email and states the password rule.
  - A banner asks the owner to sign the current platform agreement.
  - The dashboard shows times in the viewer's clock (it showed UTC) and only today's Sales, since nothing records margin, labour or waste.
  - Unbuilt reports are hidden.
  - Branding offers the logo URL only (the upload could never be saved) and the preview says "Your restaurant".
  - Adding staff issues their PIN straight away. Revoke access is a quieter button.
  - The enrol drawer names the outlet.
  - Stations read "Screen only - no printer for this station".

### Added
- **Restaurant addresses** (#302, web half of restiq-backend#183). Each restaurant lives at its own subdomain. The sign-in pages name the restaurant at its address, POS sign-in finds the restaurant from the address when no terminal binding or POS_TENANT_ID is set, and the new-tenant wizard has a Subdomain field that checks the name is free. Our server forwards the address to the API, which refuses a session from another restaurant.
- **Owner password reset** (#300, web half of restiq-backend#181). "Forgot your password?" on the owner sign-in sends a reset link by email; the link opens a page to choose a new password, and the owner signs in again (every older session is ended).
- **Set up an outlet from its type** (D2). An outlet with no stations shows a "Set up for my outlet type" button on the floor-plan page that creates the stations, tables and switches for a dine-in restaurant, counter, cloud kitchen or food-court stall. Every station row can now be removed (with a confirm step); everything the setup makes can be edited or removed.
- **Combo menu** (#264, web half of restiq-backend#160). A combo is one price for a set of **slots**: "pick 1 main from these", "pick 2 breads", or a fixed item that's always included. Any option can carry an extra charge (+₹30 for a lassi).
  - **Owner console:** Menu gets a **Combos** tab next to Items. It lists every combo (what's in it, category, on sale or off, price) with a search box over the list that matches a combo's name, a slot's name or any item inside it; the editor sets the name, price, category and slots, and can delete a combo. The old combo form inside the item drawer is gone.
  - **POS order and counter screens:** combos show as "Combo" tiles in their category with what they save. Tapping one opens a picker where fixed items show as included, each choice is a tap, and a chosen item's modifiers (spice, extra butter) show inline. Add stays disabled until every slot is filled. The order panel, bill and invoice show the combo as one line with its items listed underneath; a combo can be removed but not stepped.
  - **QR ordering and kiosk:** the same combo cards and picker in the guest menu, added to the shared cart; the cart lists the combo's items.
  - **Kitchen display:** each item goes to its own station tagged with its combo's name, on the station and expo screens.
### Changed
- **Home page is now a marketing landing page** (#262): what RESTIQ is, the five surfaces (tablet POS, kitchen display, QR ordering, kiosk, owner console), offline-first operation, payments, the four go-live steps and an FAQ, with calls to action into the live demo. The demo portal that used to be the home page (sign-in doors, demo logins, live devices) moved unchanged to **/demo** and is linked from the nav, hero, final call to action and footer. The install-app banner no longer shows on the marketing page.
- `/.well-known/assetlinks.json` (#260): Digital Asset Links for the Android app (`com.restiq.app`, repo restiq-android), so Chrome runs the Trusted Web Activity full-screen. Lists the debug signing fingerprint; add the release / Play App Signing fingerprint when that key exists.
- Pagination on long lists (#255): the owner Menu, Staff and Devices tables and the ops Sync Health and Subscriptions tables now show 20 rows per page with a "1–20 of 32" range and Prev / Next. The pager is hidden when everything fits on one page; changing a search or filter returns to page 1. Lists that already page through the backend cursor (ops Tenants / Devices / DLQ, owner Reports ▸ Payments) are unchanged.
- POS payment history (#253, backend restiq-backend#158): a **Payments** link in the POS top bar opens `/pos/payments`, listing every payment taken at the outlet today (outlet-local day) newest first - time, bill number with table or token, method, amount, reference, who took it - with per-method totals on top and a Refresh button.
- Product directory (#245, backend restiq-backend#153):
  - **Ops console ▸ Catalog** (`/ops/catalog`): operators curate a platform-wide list of products (name, short name, Hindi name, veg marker, photo URL, category, suggested price, market, tags) with search, tag chips and a market filter. Deletes go through the reason dialog and land in the control-plane audit trail.
  - **Owner console ▸ Menu ▸ Browse directory**: a dialog that searches the directory (scoped to the tenant's market), filters by tag, and imports the ticked products as copies into the tenant's own menu. Imported items are ordinary menu items from then on; nothing links back to the directory.
- Windows POS app support (#292): inside the RESTIQ Windows app (AusPosRest/restiq-desktop), invoice **Print** prints silently on the device's receipt printer, and finalising a bill with a cash tender opens the cash drawer (counter and table settle). Browsers are unchanged. Bridge: `src/lib/desktop.ts`.
- Simulator (#294): `/simulator` infinite pan/zoom canvas of draggable, resizable device frames (POS, KDS, kiosk, printer, card terminal, guest QR, owner, ops, custom same-origin path); each frame is its own tab-scoped device. Layout persists in localStorage.

### Fixed
- Web half of the POS security fixes (#290; restiq-backend#169/#170/#171):
  - **Sign-in throttling sees the real browser.** POS, owner and operator sign-in routes pass the browser's address to the API (`X-Restiq-Client-Ip`), signed with the server-only `PROXY_SHARED_SECRET`. The POS PIN login also sends the tab's enrolled device, so a till gets its own wrong-PIN allowance.
  - **The PIN pad counts down to the API's real lockout end** (`retryAfterSeconds`, up to 15 minutes, shown as m:ss) instead of a fixed 30 seconds.
  - **POS/KDS Sign out ends the session at the API**, so a copied token stops working. It is best effort; the cookies are cleared either way.
  - **The owner's permission matrix** shows each role's permissions as the API enforces them, falling back to the static table on an older API.
- **KDS ticket clocks read in h/m/s** (#285): an old ticket showed `11148:58`. Now under a minute is `45s`, under an hour `12m 05s`, and beyond that `3h 42m` - on the station cards, expo, the waiting-on panel and the bumped "took" line.
- **Owner Menu shows one price per item** (#272): RESTIQ has no delivery, so the Delivery column, the drawer's "Dine-in ₹149 / Delivery ₹149" line and the Delivery field in Change price are gone. Each item and variant has a single **Price** (the dine-in price the POS charges).
- **POS counter no longer flashes after every tap** (#269): adding an item, changing a quantity, removing a line or adding a tender used to swap the whole counter for the loading skeleton while the bill refreshed. The bill now refreshes in place; only the first load or a retry shows the skeleton.
- Owner console sidebar and Menu scrolling (#266):
  - **Sidebar** is sticky and full height on every owner page, so the nav and Sign out never scroll away.
  - **Menu item table** scrolls inside a viewport-high panel (min 20rem) with a sticky column header, so the category list stays beside it. Unchanged below `md`.
  - **Item drawer** pins its header and its Delete / Save Changes footer and scrolls only the form, with an always-visible scrollbar (the new `.scrollbar-visible` utility in `src/app/globals.css`), matching the combo editor.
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
- Menu list availability (#234): the "86'd" column (kitchen slang for out of
  stock) is now **Available**. The switch is on while the item is on sale and
  off when sold out; it used to read the other way round. The row badge and the
  POS item tile say "Sold out" instead of "86'd".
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
- Owner Devices: **Devices** / **Topology** tabs (#212) - the device table,
  enrolment code and printer config on one tab, the topology map on the
  other; switching is instant and keeps an active enrolment code.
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
