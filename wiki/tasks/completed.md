# Completed

- **2026-12-23** - App build shows the last loaded tables, menu, orders and tickets without the server, view only (issue #610): new `src/lib/till-api.ts` (the one request path behind `posApi` and `kdsApi`), `src/lib/last-loaded.ts` (saved answers in `localStorage`, tied to restaurant, outlet and staff member, 12 h), `src/lib/server-link.ts` (is the server answering, `useServerDown`, `useViewOnly`); `forgetLastLoaded` in `pos-stored-session.ts`; `usePosLoad(path, { keepLast })` returns `savedAt`, used by the table map, order, open orders and counter screens with `SavedDataNotice` (`pos-saved-data-notice`); one `ReconnectingNotice` for the four kitchen boards; the header pill says "Can't reach server" (both builds). Tests: `src/app/pos/view-only.test.tsx`, `src/lib/server-link.test.tsx`. ADR-019.
- **2026-12-16** - App build: till, kitchen display and device screens as a static bundle that calls the API directly (issue #608): `src/lib/direct-api.ts` (`DIRECT_API`, `apiEndpoint`), `src/lib/pos-stored-session.ts` (token in `localStorage` in the app build only, `posSignOut`), `src/app/pos/pos-session.tsx` (`PosSessionProvider`, `usePosSession`, the app build's guard); the cookie-reading pages and layouts read the context; ids moved to the query (`/pos/orders?orderId=`, `/pos/orders/settle`, `/pos/orders/refund`, `/pos/bills/invoice?billId=`, `/kds/station?stationId=`) with redirects in `next.config.ts`; `login/login-panel.tsx`; `pnpm build:app` (`scripts/build-app.mjs`) writes `out-app/`. ADR-018. Tests: `pos/app-build.test.tsx`, `pos/pos-session.test.tsx`, `lib/pos-stored-session.test.ts`, `lib/direct-api.test.ts`, `pos/login/login-panel.test.tsx`.
- **2026-12-16** - Show PIN on Staff and roles (issue #606): `staff/staff-table.tsx` adds `staff-show-pin-<id>` for an active PIN; `staff/staff.tsx` `handleShowPin` calls `revealStaffPin` (`api.ts`, `POST staff/:id/reveal-pin`) and fills the PIN chip, error toast shows the backend message; `staff/pin-chip.tsx` takes an optional `note` ("This is their current PIN." vs the default "Copy it before you dismiss."). Tests in `staff-table.test.tsx`, `staff.test.tsx`. Docs: `wiki/features/tenant-admin.md`.
- **2026-12-14** - Account deletion page (issue #604): new `src/app/delete-account/page.tsx` (static, public) with `delete-account-email`, `-privacy`, `-home`; `privacy-delete-account` link in the privacy page. Test: `delete-account/page.test.tsx`.
- **2026-12-14** - Google Play signing key in app links (issue #602): added Play's app signing fingerprint to `public/.well-known/assetlinks.json`.
- **2026-12-14** - Windows download link (issue #600): `landing-footer-windows` in `src/app/page.tsx` points at `NiftyPOS-Setup.exe`.
- **2026-12-14** - Rebrand to NiftyPOS, visible text only (issue #598): titles, metadata, manifest, landing, /admin, /ops, /pos, /kds, device, demo and guide pages, contact email info@niftypos.com.au, logo letter R to N (`brand-icon.tsx`, landing header); env vars, headers, storage keys, route paths, test ids and the Windows installer URL kept. Demo video and poster still show the old name.
- **2026-11-13** - Public privacy policy (issue #435): new `src/app/privacy/page.tsx` (static server component, `ENTITY` placeholders for name, ABN, email, address) and `landing-footer-privacy` in `page.tsx` FOOTER_LINKS. Tests: `privacy/page.test.tsx`, `page.test.tsx`.
- **2026-12-12** - Owner console phone tables, quick date ranges, switches, plain words (issue #572): `staff/staff-table.tsx` hides Email and POS PIN below `sm` (status under the name, `staff-pin-status-phone-<id>`; buttons stack; `staff-scroll-hint` only with the Outlets column), `devices/devices-table.tsx` hides App Version and Last Seen below `sm` (`devices-scroll-hint`); `reports/date-range-filter.tsx` adds `report-range-today`/`-yesterday`/`-7d`/`-month` (outlet time zone, `timeZone` prop from `payments.tsx`/`top-items.tsx`); `menu/eighty-six-toggle.tsx` and `settings/capability-toggle.tsx` get a 44px tap area and words (`item-86-state-<id>`, `capability-state-<key>`); text in `tax-registration-editor.tsx`, `checklist-state.ts`, `menu-import.tsx`. Tests in `staff-table.test.tsx`, `devices-table.test.tsx`, `date-range-filter.test.tsx`, `eighty-six-toggle.test.tsx`, `capabilities-editor.test.tsx`, `tax-registration-editor.test.tsx`, `go-live-checklist.test.tsx`, `menu-import.test.tsx`.
- **2026-12-12** - Operator console Sync Health age, Stripe status refresh, Failed syncs wording (issue #570): `sync-health/use-live-sync-health.ts` shows an unchanged poll at once (new `generatedAt`, no chip) and exposes `paused`/`pollNow`; `sync-health-table.tsx` shows `sync-health-paused` with `sync-health-retry` and formats the age with `formatAge` (`format.ts`). `tenants/[id]/payments-tab.tsx` reloads on `visibilitychange` to visible unless saving. `dlq/dlq-table.tsx` shows `dlq-row-<id>-reason-text` and says "Failed syncs"; `devices/devices-table.tsx` revoke warning reworded. Tests: `format.test.ts` "formatAge (#570)", `sync-health-table.test.tsx` "an unchanged poll moves the age silently; a failed poll shows Updating paused with Retry (#570)", `payments-tab.test.tsx`, `dlq-table.test.tsx` "shows the rejection text on a second line ... (#570)", `devices-table.test.tsx`.
- **2026-12-12** - Guest re-scan continues the session; greyed buttons say why (issue #571): `src/app/qr/t/[outletId]/[tableId]/page.tsx` reads `guest_session` + `guest_display` and, for a live token on the same outlet and table only, `welcome-flow.tsx` shows `qr-entry-continue` ("Continue your order", 48px, to `/qr/menu`) above the welcome form; `welcome-flow.tsx` adds `qr-name-hint` ("Enter your name to start") while the name is empty; `menu/[itemId]/item-detail-view.tsx` adds `qr-item-detail-missing-choice` ("Choose <Portion|group> to continue") above the disabled Add to Cart. Tests in `page.test.tsx`, `welcome-flow.test.tsx`, `item-detail-view.test.tsx`. The "Added" notice after an item-detail add was not done - the menu's notice is local state and would need a new hand-off.
- **2026-12-12** - No reason on floor/table delete (issue #561): `src/app/admin/(shell)/confirm-reason-dialog.tsx` gained optional `reasonRequired` (default true; false hides the field and enables `confirm-submit` at once) and `placeholder` (default "e.g. Supplier cost increase"), plus `confirm-reason-hint` "Type a reason to continue" while the reason is empty. `floor-plan/floor-plan.tsx` floor and table delete pass `reasonRequired={false}`; `staff/staff.tsx` ("e.g. Promoted to manager", "e.g. Left the team") and `devices/devices.tsx` ("e.g. Tablet replaced") pass placeholders. Tests in new `confirm-reason-dialog.test.tsx`. Docs: `wiki/features/tenant-admin.md`.
- **2026-12-12** - Card reader timeout / cancel wording (issue #569): `src/app/pos/orders/[orderId]/settle/terminal-intent-panel.tsx` appends ". The card was not charged - you can try again." to `intent-status` for an `expired` or `cancelled` intent (not for `failed`/declined). Tests in `bill-settle-view.test.tsx`: "a reader timeout says the card was not charged (restiq-web#569)", plus the cancel and declined cases. Refund "Refund to: original card (automatic)" not done: `TenderView` has no provider field, so the screen cannot tell a Stripe card payment from a simulated / Test-mode one. Docs: `wiki/features/pos-cashier-waiter.md`.
- **2026-12-12** - Operator console draft discard and code drawer load errors (issue #558): `src/app/ops/(shell)/tenants/new/wizard.tsx` "Start over" (`onb-start-over`) now opens `ConfirmReasonDialog` ("Discard the saved draft?", `confirm-cancel` = Keep draft, `confirm-submit` = Discard draft) and on a failed DELETE shows a toast and keeps the resume prompt; `confirm-reason-dialog.tsx` gained `reasonRequired` and `cancelLabel`. `devices/devices-table.tsx` tracks a failed tenant list and retries it; `devices/generate-code-dialog.tsx` shows `generate-code-tenants-error`/`-retry`, `generate-code-outlets-error`/`-retry`, a disabled "Loading outlets..." and "This tenant has no outlets". Tests in `wizard.test.tsx`, `devices-table.test.tsx`, `generate-code-dialog.test.tsx`.
- **2026-12-12** - Till wording, one name per thing (issue #568): `src/app/pos/counter/counter-view.tsx` paid panel link (`print-invoice-link`) says "Print receipt"; `(shell)/payments/payments-screen.tsx` and `orders/[orderId]/refund/refund-state.ts` label `external` as "Other" (stored and API values unchanged); `orders/[orderId]/settle/bill-summary.tsx` `bill-status` shows "Open"/"Paid" (finalized always means fully paid); `settle/discount-dialog.tsx` takes `existingDiscount` (passed by `bill-settle-view.tsx`), titles "Change discount" and prefills the percent and reason. Tests in `discount-dialog.test.tsx`, `bill-summary.test.tsx`, `counter-view.test.tsx`, `payments-screen.test.tsx`, `refund-view.test.tsx`.
- **2026-12-12** - Till on phones, three layout fixes (issue #567): `src/app/pos/(shell)/open-orders/open-orders-screen.tsx` moves the action cell to the first column and gives Resume / Take over / Discard `min-h-11`; `src/app/pos/orders/[orderId]/order-panel.tsx` shows `order-panel-last-added` ("Added: <item>", the newest unsent line, `lg:hidden`) under the item count in the pinned bar; `src/app/pos/(shell)/sync-issues/sync-issues-screen.tsx` drops the Type and Code columns for a native `<details>` (`pos-sync-issue-details-<opId>`) under the message and gives `pos-sync-issue-acknowledge-<opId>` `min-h-11`. Tests in `open-orders-screen.test.tsx`, `order-taking-view.test.tsx`, `sync-issues-screen.test.tsx`. Docs: `wiki/features/pos-cashier-waiter.md`.
- **2026-12-12** - Owner setup prompt and way back (issue #557): new `src/app/admin/(shell)/dashboard/setup-banner.tsx` (`dashboard-setup-banner`, `dashboard-setup-banner-link`) loads `GET checklist` and shows "Finish setting up (N of M done)" above the Dashboard while `tenantStatus` is not `active`; `checklist-state.ts` step links for floor plan, devices and staff now carry `?from=setup`; new `(shell)/back-to-setup-link.tsx` (`back-to-setup-link`) is shown by the `settings/outlet`, `floor-plan`, `devices` and `staff` pages when `from=setup`. Tests in `dashboard/dashboard.test.tsx` and `back-to-setup-link.test.tsx`.
- **2026-12-12** - Install banner off /ops and /demo, bigger close button (issue #554): `install-state.ts` `installMode` returns null for `/ops` and `/demo` (and their sub-pages); `install-banner.tsx` dismiss button (`install-banner-dismiss`) is 44x44px with a negative margin so the bar keeps its height. Test: `install-state.test.ts` ("stays off the operator console and the demo page").
- **2026-12-12** - Till refund "By item" after an earlier refund (issue #560): the invoice's credit notes carry only amounts, so `src/app/pos/orders/[orderId]/refund/refund-config-panel.tsx` shows a notice (`refund-items-already-refunded`) with the amount already refunded and what is left, and disables `process-refund` with `refund-items-over` when the picked items total more than what is left. Tests in `refund-view.test.tsx`; wiki line in `wiki/features/pos-cashier-waiter.md`.
- **2026-12-12** - Guest retry when unreachable + kiosk idle warning and Start over confirm (issue #555): `src/app/qr/t/[outletId]/[tableId]/unavailable-view.tsx` + `page.tsx` give the unreachable result its own `qr-unreachable` view with a `qr-entry-retry` reload link; `src/app/qr/kiosk-chrome.tsx` shows `kiosk-idle-warning` with `kiosk-idle-continue` 15 s (`WARN_MS`) before the 90 s reset, and `kiosk-start-over` (now 44px) opens `kiosk-start-over-confirm` (`kiosk-start-over-cancel` / `kiosk-start-over-confirm-yes`) when the cart has items (`fetchCartSummary` exported from `src/app/qr/cart-summary.ts`); tests in `kiosk-chrome.test.tsx` and `page.test.tsx`.
- **2026-12-12** - Counter pinned pay bar and readable bill rows (issues #559, #521): `src/app/pos/counter/counter-view.tsx` adds a below-`lg` bar `counter-pay-bar` (item count, total, `counter-pay-bar-pay` 44px) under the scrolling column that scrolls `counter-tender-section` into view; `src/app/pos/orders/[orderId]/settle/bill-summary.tsx` renders editable rows as a list with the name on its own line (`bill-line-name-*`) and 44px `bill-line-decrement-*`/`bill-line-increment-*`/`bill-line-remove-*` below, the read-only table unchanged. Tests in `counter-view.test.tsx` and `bill-summary.test.tsx`.
- **2026-12-12** - Operator console small fixes (issue #553): `tenants/[id]/detail.tsx` keeps the mode dialog open on a failed switch; `tenants/[id]/tabs.tsx` `Field` shows "Required" (`basics-*-error`, `aria-invalid`) under a blanked field; `tenants/[id]/card-readers-card.tsx` adds `card-readers-no-outlets` and shows `register-reader-simulated` only when `sandbox`; `devices/devices-table.tsx` uses `DEVICE_TYPE_LABELS` in the Type cell; `devices/generate-code-dialog.tsx` links labels via `htmlFor`/`id`; `agreements/agreements-index.tsx` and `inbox/page.tsx` use `status-critical`. Tests in `detail.test.tsx`, `card-readers-card.test.tsx` (new), `devices-table.test.tsx`, `generate-code-dialog.test.tsx` (new), `agreements-index.test.tsx` (all under `src/app/ops/(shell)/`).
- **2026-12-12** - Till small fixes (issue #551): `src/app/pos/login/pin-pad.tsx` "Clock In / Out" -> muted "Signing in clocks you in."; `(shell)/shift/log-movement-dialog.tsx` shows `movement-amount-error` / `movement-reason-error` only after the field is touched or a submit is tried; `(shell)/shift/close/close-shift-result.tsx` shows "Exact" in `result-over-short` when over/short is zero; `table-map/table-map.tsx` replaces `window.confirm` with an in-page confirm (`table-reset-confirm-panel`, `table-reset-confirm`, `table-reset-cancel`, `min-h-11`). Tests in `pin-pad.test.tsx`, `shift-screen.test.tsx`, `close-shift-screen.test.tsx`, `table-map.test.tsx`.
- **2026-12-12** - Owner console small fixes (issue #552): `src/app/admin/go-live-checklist.tsx` shows `admin-checklist-step-error` (inline alert; the onboarding page sits outside the console's ToastProvider) when "Mark as done" fails; `src/app/admin/(shell)/settings/settings-tabs.tsx` nav gets `overflow-x-auto` and tabs `shrink-0 whitespace-nowrap`; `src/app/admin/(shell)/menu/menu-table.tsx` drops the grip column; `src/app/admin/(shell)/devices/generate-code-dialog.tsx` links the "Device Type" label to `generate-code-type`; `src/app/admin/menu-import.tsx` puts the stored price back on a blank/invalid blur and shows `menu-import-row-<id>-price-error` ("Enter a price"). Tests in `go-live-checklist.test.tsx`, `settings-tabs.test.tsx`, new `menu-table.test.tsx`, `generate-code-dialog.test.tsx`, `menu-import.test.tsx`.
- **2026-12-12** - Counter tender while the bill re-reads (issue #548): `loadBill` in `src/app/pos/counter/counter-view.tsx` sets `billUpdating` until the latest `fetchOrCreateBill` lands (a request counter ignores older replies; a failure keeps it set behind the existing `counter-bill-error` retry); `TenderKeypad` (`tender-keypad.tsx`) and `BillSummary` (`bill-summary.tsx`) take an optional `updating` that shows "Updating total..." in `tender-remaining`, `bill-grand-total` and `tender-fill-remaining`/`tender-add`, and disables those plus the quick notes and `finalize-bill`. Test in `counter-view.test.tsx`.
- **2026-12-12** - Kitchen display four small fixes (issue #549): `src/app/kds/(shell)/station/ticket-card.tsx` gets a `showStation` prop (used only by `bumped/bumped-view-screen.tsx`) that shows `kds-ticket-<id>-station`, and modifiers (`kds-line-<id>-modifiers`) are `text-base text-foreground`; `expo/expo-order-row.tsx` item lines are `text-base`; `kds-header.tsx` sign-out asks "Sign this display out?" in a Radix dialog portalled into `.kds-theme` (`kds-sign-out-dialog`, `kds-sign-out-cancel`, `kds-sign-out-confirm`); subtitles and empty states in `kds-header.tsx`, `expo/expo-screen.tsx`, `bumped/bumped-view-screen.tsx`, `all-day/all-day-summary-screen.tsx` use Cook / Serve / Done / Counts, and `src/app/kds/signed-out-notice.tsx` says "This display is signed out". Tests in `kds-header.test.tsx` (new), `ticket-card.test.tsx`, `bumped-view-screen.test.tsx`, `station-queue-screen.test.tsx`, `expo-screen.test.tsx`, `all-day-summary-screen.test.tsx`.
- **2026-12-12** - Kiosk order status wording after card payment (issue #547): the token order card in `src/app/qr/status/status-screen.tsx` now reads "Collect when your number is called. If you have not paid yet, pay at the counter." (`status-order-collect-<orderId>`) instead of "Pay at the counter", since `GuestOrderStatusView` has no paid flag; tests in `status-screen.test.tsx` ("shows a kiosk order's pickup number as its order number", "does not show the kiosk collect line on a table order"); wiki `qr-self-order.md`.
- **2026-12-12** - Till: a failed add shows its message in the item sheet (issue #546): `ModifierSheet` (`src/app/pos/orders/[orderId]/modifier-sheet.tsx`) and `ComboPicker` (`src/components/combo-picker.tsx`) take an `error` prop shown above the Add button (`item-sheet-error`, `role="alert"`); `order-taking-view.tsx` and `counter-view.tsx` pass `actionError` and clear it when the sheet closes. Tests: `modifier-sheet.test.tsx` (alert above `modifier-sheet-confirm`), `order-taking-view.test.tsx` (a 409 `item_unavailable` add shows in `modifier-sheet`).
- **2026-12-12** - Till remove discount (issue #544): `DiscountDialog` (`src/app/pos/orders/[orderId]/settle/discount-dialog.tsx`) takes an optional `onRemove` and then shows `discount-remove` "Remove discount"; `bill-settle-view.tsx` passes it only while a discount is pending, through the same new `removeDiscount` that `discount-pin-remove` now uses (clears the discount and its manager PIN, no PIN needed). Tests: `discount-dialog.test.tsx` (new) and `bill-settle-view.test.tsx` "removes an applied discount from the reopened dialog, back to the undiscounted total (restiq-web#544)". Docs: `wiki/features/pos-cashier-waiter.md`.
- **2026-12-12** - Tax Registration checks the GSTIN/ABN format and the GST rate (issue #545): `validateTaxRegistration` in `src/app/admin/(shell)/settings/tax-registration-state.ts` (replaces `isRegistrationNumberValid`) checks that the number is filled in, plus, when GST registered, GSTIN = 15 letters/digits, ABN = 11 digits ignoring spaces, rate 0-100. `tax-registration-editor.tsx` shows the errors as `tax-registration-number-error` (replaces `tax-registration-number-required-error`) and `tax-gst-rate-error`, keeps Save disabled while any are showing, and shows a 4xx server message as `tax-registration-save-error`. Tests: new `tax-registration-state.test.ts`, plus `tax-registration-editor.test.tsx` (invalid GSTIN sends nothing, 4xx message); a blank rate is still allowed and sent as null.
- **2026-12-12** - Owner console unsaved edits (issue #543): new `src/app/admin/(shell)/unsaved-changes.tsx` (`useUnsavedChanges(dirty)` registers the form and a `beforeunload` warning; `useConfirmLeave` + `DiscardChangesDialog`, test ids `discard-changes-dialog`, `discard-changes-keep`, `discard-changes-confirm`). `menu/item-drawer.tsx` asks before overlay/Esc/X close when the Save-button fields changed and labels allergens/modifier groups `item-allergens-autosaved` / `item-modifier-groups-autosaved` "Saved automatically" on existing items. `settings/settings-tabs.tsx` and `outlet-switcher.tsx` ask before leaving while `outlet-details-editor.tsx`, `branding-editor.tsx` or `tax-registration-editor.tsx` is dirty. Tests in `menu/item-drawer.test.tsx` ("asks before throwing away an edited name on Esc...", "closes at once on Esc when nothing was edited", "marks allergens and modifier groups as saved automatically...") and new `settings/settings-tabs.test.tsx`. Docs: `wiki/features/tenant-admin.md`.
- **2026-12-12** - Till "Different amount" keys cents (issue #542): `src/app/pos/orders/[orderId]/settle/tender-keypad.tsx` passes `onDecimal` to `AmountKeypad` and uses the shift keypads' `appendEntryKey`/`entryToMinor` instead of `appendDigit`/`digitsToMinor * 100`, so `tender-keypad-amount-decimal` keys up to two decimals (a second "." is ignored, "18" is still 18.00). Tests in `tender-keypad.test.tsx` ("TenderKeypad - Different amount keys cents"); wiki `pos-cashier-waiter.md`.
- **2026-12-11** - Public page header sign-in on phones (issue #538): `landing-sign-in` in `src/app/page.tsx` dropped `hidden ... sm:inline-block`, so the link shows below 640px too. Beside the "Live demo" button (demo pages on) it only fits from 360px up, so there it stays hidden below 360px; with demo pages off (production) it shows at every width.
- **2026-12-11** - Kitchen display failed-action text (issue #537): `src/app/kds/(shell)/station/ticket-card.tsx` shows "Didn't go through: <reason>" in `text-sm` instead of "<reason> - retrying" in `text-xs`; the single automatic retry in `use-ticket-actions.ts` has already been used when the text shows. Test in `ticket-card.test.tsx`.
- **2026-12-11** - KDS new-ticket marker (issue #533): `StationQueueScreen` (`src/app/kds/(shell)/station/station-queue-screen.tsx`) keeps the previous successful `tickets` read and an `arrivedAt` map in one `useState`, updated during render when `tickets` changes; a ticket absent from the previous read gets the read's `lastUpdatedAt`, the first read marks nothing. `TicketCard` (`ticket-card.tsx`) takes an optional `isNew` (true for 10s, `NEW_TICKET_MS`, expired by the existing 1s now tick, no new timers) and shows `kds-ticket-<id>-new` "NEW" plus `ring-4 ring-ticket-new motion-safe:animate-pulse`. No sound. Test in `station-queue-screen.test.tsx`: "marks a ticket NEW for 10 s only when it arrives after the first read (issue #533)". Docs: `wiki/features/kitchen-display.md`.
- **2026-12-11** - Guests are told when someone else at the table sends the order (issue #531): `CartScreen` in `src/app/qr/cart/cart-screen.tsx` keeps the previous `poll.data` and the last own-mutation response (`ownUpdate`, set by the `onUpdate` passed to `CartLoaded`); when a read turns a cart with lines into an empty one that is not this phone's own update, it sets the existing `placedElsewhere` and shows `OrderPlacedElsewhere` (`cart-order-placed-elsewhere`) instead of `cart-empty`. No new requests or testids. Tests in `cart-screen.test.tsx` (fake timers), "CartScreen - order sent from another phone (#531)": "#531: a cart that empties on the next poll shows the someone-at-your-table-placed-it panel", "#531: removing the last line on this phone still shows the normal empty state", "#531: a cart that was empty from the start shows the normal empty state". Docs: `wiki/features/qr-self-order.md`.
- **2026-12-11** - Guests confirm before sending the whole table's order (issue #530): `CartLoaded` in `src/app/qr/cart/cart-screen.tsx` opens a radix `Dialog` `cart-place-confirm` when `cart-place-order` is tapped and the cart holds any other guest's lines: "Send N items for <other names> and you to the kitchen?" (N = total quantity, "and you" only when this guest has lines) plus "This sends everyone's items, not just yours."; `cart-place-confirm-send` "Send order" runs the unchanged `handlePlaceOrder`, `cart-place-confirm-cancel` "Not yet" closes without sending. Own-lines-only carts (and kiosks) place at once. Tests in `cart-screen.test.tsx`: "#530: with other guests' items in the cart, Place order asks first and sends nothing yet", "#530: Not yet closes the confirm without placing", "#530: with only this guest's items, Place order sends straight away"; existing two-guest placement tests now tap `cart-place-confirm-send`. Docs: `wiki/features/qr-self-order.md`.
- **2026-12-11** - Rejected discount PIN no longer strands the bill (issue #529): `src/app/pos/orders/[orderId]/settle/discount-dialog.tsx` adds "The PIN is checked when the bill is closed." to the `ManagerPinDialog` `summary`. `settle/bill-settle-view.tsx`: `handleFinalize` takes the discount as a third argument (default `pendingDiscount`); a finalize `PosApiError` with code `invalid_credentials` or `manager_pin_required` while a discount is pending shows `discount-pin-rejected` instead of `finalize-error`, with `discount-pin-reenter` (reuses `ManagerPinDialog` for the same amount/reason, then finalizes at once with the new PIN passed in directly) and `discount-pin-remove` (clears the pending discount). No new endpoint; those 401s do not sign out (`src/lib/session-ended.ts` only acts on `unauthorized`/`session_revoked`/`device_revoked`). Tests: 3 new in `settle/bill-settle-view.test.tsx` (re-enter re-posts `discountMinor` 19500 with the new `managerPin`; remove restores the total and remaining; `shift_not_open` still shows `finalize-error`), summary assertion updated.
- **2026-12-11** - Plain connection messages outside the owner console (issue #517): new `src/lib/api-messages.ts` exports `API_UNREACHABLE_MESSAGE` and `API_FAILED_MESSAGE`; `src/app/admin/api.ts` keeps `ADMIN_API_UNREACHABLE_MESSAGE` / `ADMIN_API_FAILED_MESSAGE` as aliases. `posApi` (`src/app/pos/api.ts`), `kdsApi` (`src/app/kds/api.ts`), `guestApi` (`src/app/qr/api-client.ts`), `opsApi` and `publishAgreement` (`src/app/ops/(shell)/api.ts`) throw `API_UNREACHABLE_MESSAGE` when fetch throws (status 0) and `API_FAILED_MESSAGE` for a non-ok answer with no `error.message` (status and code kept). The 502 `upstream_unreachable` answers of `src/app/{admin,pos,kds,qr,ops,device}/api/[...path]/route.ts`, `src/app/admin/auth/{login,accept-invite,forgot-password,reset-password}/route.ts`, `src/app/pos/auth/{login,select-outlet}/route.ts` and `src/app/ops/auth/login/route.ts` now carry `API_FAILED_MESSAGE` (status and code unchanged). The guest sign-in routes under `src/app/qr/auth/` keep their own plain messages. No testids changed. Tests: "says the server could not be reached when the request never gets an answer" and "says something went wrong on our side when a failed answer carries no message" in `src/app/pos/api.test.ts`, `src/app/kds/api.test.ts`, `src/app/ops/(shell)/api.test.ts` and new `src/app/qr/api-client.test.ts`.
- **2026-12-11** - KDS bump Undo (issue #512): `useTicketActions` in `src/app/kds/(shell)/station/use-ticket-actions.ts` takes an optional `onBumped` callback on `bump`, run after a successful bump; `StationQueueScreen` (`station-queue-screen.tsx`) uses it to show a fixed bottom bar `kds-bump-undo-bar` (`role="status"`) "Bumped <ticketDisplayNumber>" with `kds-bump-undo` "Undo" (`min-h-14`) for 5s (`UNDO_BAR_MS`); a newer bump replaces it, the timer is cleared on unmount. Undo calls `recallTicket` then `refresh`; a failure shows "Couldn't undo. Use the Done tab to recall it." for 5s. Tests in `station-queue-screen.test.tsx`, "issue #512: a bump can be undone for 5 seconds": "shows the Undo bar with the ticket label after a bump, and hides it after 5 s", "Undo recalls that ticket", "says to use the Done tab when the undo fails". Docs: `wiki/features/kitchen-display.md`.
- **2026-12-11** - Ops console keeps data on refresh (issue #511): `useOpsLoad` in `src/app/ops/(shell)/use-ops-load.ts` derives `data` from the last successful result for the current path, so a `retry` with data on screen keeps `data` and `loading: false` until the new answer lands; a failed refresh with data keeps the previous result (no `failed`), while a retry from the error state (no data) still shows loading. Consumers unchanged (fixes `tenants/[id]/detail.tsx` remounting its tabs after every save). No new testids. Tests in new `src/app/ops/(shell)/use-ops-load.test.ts`: "keeps the current data and loading false while a retry is in flight, then swaps in the new data", "keeps the old data when a background retry fails", "shows loading again when retrying from the error state".
- **2026-12-11** - Guest checkout bill stays live while others pay (issue #510): `BillLoaded` in `src/app/qr/checkout/checkout-screen.tsx` adds a `useEffect` that re-reads the bill every 5s (`BILL_POLL_MS`) via the idempotent `createOrFetchBill` while no sheet is open and the document is visible; a success calls `onUpdate`, and clears a pending card notice when `isPaidFor` the guest; a failure is ignored; a 410 calls `onSessionEnded`. A settled bill unmounts `BillLoaded`, stopping the poll. No new testids. Tests in `checkout-screen.test.tsx` (fake timers), "issue #510: keeps the bill up to date while others pay": "re-reads the bill every 5 s and shows another guest's share as paid", "stops reading once the bill is settled", "a failed poll leaves the bill on screen". Docs: `wiki/features/qr-self-order.md`.
- **2026-12-11** - Guest navigation back to orders, bill and menu (issue #509): `src/app/qr/menu/menu-view.tsx` (sticky header) and `src/app/qr/cart/cart-screen.tsx` (beside `cart-add-more`) add a `next/link` `guest-my-orders-link` "My orders" to `/qr/status`, always shown; `src/app/qr/status/status-screen.tsx` adds `status-back-to-menu` "Back to menu" (`/qr/menu`) when there are orders (per-order `status-request-bill-<id>` already existed, unchanged); `src/app/qr/checkout/checkout-screen.tsx` adds a local `BackToMenuLink` (`checkout-back-to-menu`, `/qr/menu`) to the loaded bill, settled panel and error panel. All `inline-flex min-h-11`. Tests (href assertions): `menu-view.test.tsx`, `cart-screen.test.tsx`, `status-screen.test.tsx`, `checkout-screen.test.tsx` (loaded and error). Docs: `wiki/features/qr-self-order.md`.
- **2026-12-11** - Table PIN on the Cart screen (issue #508): `src/app/qr/cart/page.tsx` passes `pin` from the `guest_display` cookie as a new optional `tablePin` prop to `CartScreen` (`src/app/qr/cart/cart-screen.tsx`), which renders `cart-table-pin` "Table PIN <pin> - share it so others at your table can join" under the heading (nothing when there is no PIN or on a kiosk tab). `src/app/qr/t/[outletId]/[tableId]/welcome-flow.tsx` replaces the wrong-PIN text for `invalid_pin` (`qr-join-error`, now set by the web app over the backend message) with "That PIN didn't match - ask someone at your table for the 4-digit PIN. It is shown on their Cart screen." and adds "- it is shown on their Cart screen" to the join form help. Tests: `cart-screen.test.tsx` (PIN shown / absent), `welcome-flow.test.tsx` (new error text).
- **2026-12-11** - Full-size tap targets on tablets and phones (issue #507): class changes only. Till: dropped the `lg:` shrink on `order-line-decrement/increment/remove-*` (`src/app/pos/orders/[orderId]/order-panel.tsx`) and `tender-remove-*` (`settle/tender-keypad.tsx`), so they stay `size-10`. The counter bill's `bill-line-*` buttons (`settle/bill-summary.tsx`) keep `lg:size-6` for now: at 1024px full-size buttons squeeze the item name to one word per line (issue #521). Refund: `refund/refund-config-panel.tsx` wraps `refund-line-select-*` and the item name/price in a `min-h-11` `<label>`, `refund-line-decrement/increment-*` are `size-10`; `back-to-bill` in `refund/refund-view.tsx` is `inline-flex min-h-11`. Guest: `cart-line-decrement/increment/remove-*` in `src/app/qr/cart/cart-screen.tsx` are `size-11` with 12px before the bin; `qr-qty-decrement/increment` and `qr-item-detail-close` in `src/app/qr/menu/[itemId]/item-detail-view.tsx` are `size-11`. Test in `refund-view.test.tsx`: "toggles a line when its row text is tapped, not just the small checkbox (restiq-web#507)".
- **2026-12-11** - Empty printers list points to Floor plan (issue #505): `PrinterConfigPanel` in `src/app/admin/(shell)/devices/printer-config-panel.tsx` adds "Printers are added in Floor plan, under Kitchen Routing." and a `next/link` `printers-empty-floor-plan-link` "Go to Floor plan" (`/admin/floor-plan`) to `printers-empty`; `src/app/admin/(shell)/floor-plan/floor-plan.tsx` hoists the `StationsPanel` element into `stationsPanel` (same props) and renders it below `floor-plan-no-floors` too, so `stations-panel` with its add-station/add-printer forms is reachable with zero floors. Tests in `printer-config-panel.test.tsx` (empty state link href) and `floor-plan.test.tsx` (zero floors renders `stations-panel`). Docs: `wiki/features/tenant-admin.md`.
- **2026-12-11** - Open the new tenant after onboarding (issue #504): `OnboardingWizard` in `src/app/ops/(shell)/tenants/new/wizard.tsx` keeps `tenant.id` from the provisioning response (typed optional) as `tenantId` in the success phase; when present, the primary button is `wizard-open-tenant` "Open <tenant name>" linking to `/ops/tenants/<id>`, and `onb-success-tenants-link` turns outline next to `onb-success-new`. With no id the buttons are unchanged. Request untouched. Tests in `wizard.test.tsx`: "shows the success screen with the pending invite after submit" (now checks the Open link), "falls back to the Tenants list when the response has no tenant id". Note in `wiki/features/platform-console.md`.
- **2026-12-11** - Plain wording for failed owner console requests (issue #502): `adminApi` in `src/app/admin/api.ts` throws `AdminApiError` with new exported constants `ADMIN_API_UNREACHABLE_MESSAGE` (fetch threw, status 0) and `ADMIN_API_FAILED_MESSAGE` (non-ok answer with no `error.message`, status and code kept) in place of "The API could not be reached" / "The request failed"; a backend `error.message` passes through unchanged. `fetchExport` reuses `ADMIN_API_UNREACHABLE_MESSAGE`. Screen fallbacks and other realms untouched. Tests in `src/app/admin/api.test.ts`: "says the server could not be reached when the request never gets an answer", "says something went wrong on our side when a failed answer carries no message", "passes the backend's own message through unchanged".
- **2026-12-11** - Clock Out confirm (issue #501): `ShiftBar` in `src/app/pos/(shell)/shift-bar.tsx` opens a radix `Dialog` (`clock-out-dialog`, same pos-theme styling as `blind-count-keypad.tsx`) from `pos-shift-bar-clock-out`; `clock-out-cancel` "Stay signed in" closes it, only `clock-out-confirm` "Clock out" (disabled, "Clocking out..." while running) calls `handleClockOut`; a failure shows `clock-out-error` (`role="alert"`) inside the dialog instead of replacing the link row with `LoadErrorPanel` (`pos-shift-bar-error` removed). Sign out unchanged. Tests in `shift-bar.test.tsx`: "Clock Out asks first and does not call the clock-out API on the first tap (#501)", "Stay signed in closes the confirm with no API call (#501)", "confirming clocks out, signs out once, and redirects to login", "a failed clock-out shows the error in the confirm, keeps the nav row, and does not sign out (#501)".
- **2026-12-11** - Manager PIN dialog shows what is being approved (issue #500): `ManagerPinDialog` in `src/app/pos/components/manager-pin-dialog.tsx` takes an optional `summary` rendered under the title as a radix `Dialog.Description` (`manager-pin-summary`); callers pass it via `formatMinor` in the outlet currency: `refund-config-panel.tsx` "Refund <total or custom amount> to <Refund to label>", `payments-screen.tsx` "Refund <amount> to <methodLabel>" for the refund-owed row, `discount-dialog.tsx` "Discount <percent>% (<amount>)" (new `currency` prop from `bill-settle-view.tsx`). Void (order-taking-view) left as is. PIN check unchanged. Tests: `manager-pin-dialog.test.tsx` "shows what is being approved when given a summary, and nothing extra when not (restiq-web#500)", plus summary assertions in `refund-view.test.tsx`, `payments-screen.test.tsx` and `bill-settle-view.test.tsx`.
- **2026-12-11** - Card approval with a failed bill refresh (issue #498): `BillSettleLoaded` in `src/app/pos/orders/[orderId]/settle/bill-settle-view.tsx` moves the terminal `onSettled` body into `refreshAfterApproval()` with `approvalRefresh` state ("idle" | "loading" | "failed"); while not idle the pay column (terminal panel, `TenderKeypad`, `finalize-bill`) is replaced by `card-approved-refresh` (`role="status"`, "Card approved", "Updating the bill..." or "Do not charge the card again.") with `card-approved-refresh-retry`. `useTerminalIntent`, backend calls and `finalizeIfCovered` unchanged. Test in `bill-settle-view.test.tsx`: "restiq-web#498: a failed bill refresh after approval says the card went through, hides the pay controls, and Retry closes the bill". Note in `wiki/features/pos-cashier-waiter.md`.
- **2026-12-11** - Confirm before closing a shift (issue #495): `BlindCountKeypad` in `src/app/pos/(shell)/shift/close/blind-count-keypad.tsx` opens a radix `Dialog` (`blind-count-confirm`, same pos-theme styling as `transfer-ownership-dialog.tsx`) from `blind-count-submit` that repeats the keyed amount via `formatMinor`; `blind-count-confirm-cancel` "Go back" keeps the digits, only `blind-count-confirm-submit` "Submit <amount>" (disabled, "Submitting..." while busy) calls `onSubmit`; `blind-count-error` renders inside the dialog while it is open. No expected amount shown. Tests in `close-shift-screen.test.tsx`: "asks to confirm the counted amount before closing, and Go back keeps the digits", "closes the shift once with the keyed amount after confirming"; the reveal test now confirms first.
- **2026-12-11** - Pay buttons locked while a card payment is confirmed (issue #494): `BillLoaded` in `src/app/qr/checkout/checkout-screen.tsx` derives `cardPending` from `cardNotice?.kind === "pending"`, returns early from `openSheet`, and passes `checking` to `SplitShareRow` and `PayAllPanel`, which disable `checkout-pay-own` / `checkout-pay-all` and label them "Checking your payment...". Payment flow, polling and backend calls unchanged. Tests in `checkout-screen.test.tsx`: "issue #494: while a card payment is being confirmed, both pay buttons are locked and open no sheet", "issue #494: with no card notice, both pay buttons are enabled as before".
- **2026-12-11** - Device filters keep the tenant tab (issue #492): `navigate` in `src/app/ops/(shell)/devices/devices-table.tsx` keeps the current `tab` query param when the table is embedded in Tenant Detail (`fixedTenantId` set), so `devices-filter-type`, `devices-filter-status`, `devices-clear-filters`, `devices-filtered-empty-clear`, `devices-first-page` and `devices-next-page` no longer drop `?tab=devices`; the standalone `/ops/devices` page adds no `tab`. Tests in `devices-table.test.tsx`: "embedded in a tenant: filtering and paging keep tab=devices", "standalone fleet page: the URL never gains a tab param".
- **2026-12-11** - Add item with no categories (issue #491): `src/app/admin/(shell)/menu/item-drawer.tsx` shows `item-category-empty` ("Add a category first: close this form and use + Add under the category list.", linked to `item-category-select` by `aria-describedby`) when `categories` is empty, and renders `errors.category` as `item-category-error` with the same `show("category")` rule as the name error. Validation and save flow unchanged. Tests in `item-drawer.test.tsx`: "explains up front that a category is needed ...", "says a category is needed instead of silently not adding the item ...", "shows no category hint or error when the menu has categories ...".
- **2026-12-11** - Device enrolment network failure (issue #490): `submitEnrol` in `src/app/device/device-screen.tsx` catches a thrown `fetch` and returns `{ errorBody: {} }`, so `handleSubmit` clears `pending` and shows the "Enrolment failed. Check your connection and try again." fallback in `device-enrol-error`; code and label stay in `device-code-input` / `device-label-input`. Test in `device-screen.test.tsx`: "recovers when the network fails: shows the error, re-enables Enrol, keeps the code (#490)".
- **2026-12-11** - Guest redirect loop (issue #489): `decideGuestRoute` in `src/lib/guest-session.ts` allows bare `/qr` and `/qr/` with or without a session (it is the redirect target for a missing/expired session, so gating it looped 307 -> /qr); `/qr/menu`, `/qr/cart`, `/qr/checkout`, `/qr/status` still redirect. `src/proxy.ts` unchanged (only calls `decideGuestRoute`). Tests in `guest-session.test.ts`: "always allows bare /qr, the redirect target ..." and "never redirects a blocked path to a target that is itself blocked ...". Gate note in `wiki/features/qr-self-order.md`.
- **2026-12-11** - Failed reads retried (issue #486): `src/lib/fetch-retry.ts` `fetchRetry` (GET only; up to three more tries after 150/400/800 ms on a thrown fetch or 500/502/503/504; never a write, never a caller-aborted request) used by `posApi`, `adminApi` + `fetchExport`, `opsApi`, the ops wizard `api()`, `kdsApi`, `guestApi`, the guest menu / item / cart reads and `TenantTestBadge`. `vitest.setup.ts` swaps it for plain `fetch` in screen tests; `fetch-retry.test.ts` unmocks it. Cause (Workers Free 10 ms CPU limit) in `docs/KNOWN_ISSUES.md` #486 and ADR-016.
- **2026-12-10** - New pay step (issue #469): `tender-keypad.tsx` has no default method, one named action on `tender-fill-remaining`, keypad behind `tender-different-amount`; `bill-settle-view.tsx` and `counter-view.tsx` close the bill from `handleAddTender` / the terminal's `onSettled` via `finalizeIfCovered` (ref-guarded, never on mount), with `finalize-bill` "Close bill" as the fallback; paid panel `paid-back-to-tables`, `paid-print-receipt`, `paid-refund-link`; `order-panel.tsx` "Pay"; discount hidden once money is taken; `CardReaderView.busy` -> "In use" (`card-reader-state.ts`). Checked on the local till: cash, card on a Stripe sandbox reader (closed 4 s after the tap), part cash + other, cash with change, phone, counter.
- **2026-12-10** - Order screen fits every till size (issue #471): `order-taking-view.tsx` root is `h-dvh overflow-hidden` with `<main>` scrolling on its own; `order-panel.tsx` is pinned under the menu below `lg` (`max-h-[55dvh]`, lines folded behind `order-panel-toggle-lines`, count in `order-panel-item-count`, actions side by side) and unchanged from `lg` up; `modifier-sheet.tsx` footer wraps and names break. Measured at 1280x720, 962x601, 800x1280, 390x844, 360x740: both actions inside the viewport.
- **2026-12-10** - POS navigation dead ends (issue #470): `table-map-payments-link`, `counter-payments-link`; `pos-shift-bar-sell-link` in `shift-bar.tsx` via `posLandingPath(outlet.type)`; `tender-open-shift` carries `returnTo`, validated by `safeReturnTo` (`shift-state.ts`) and shown as `shift-return` on the shift dashboard; refund link from Payments adds `from=payments` so `back-to-bill` returns there.
- **2026-11-24** - No hub-status 404 in the till's console (issue #466): `pos/api/[...path]/route.ts` answers 204 when the upstream has no `GET hub/status` (the cloud); `getHubStatus()` returns `HubStatus | null`; `useHubStatus` stops polling on `null`. Found while checking restiq-backend#259.
- **2026-11-24** - POS minors (issue #391): `open-orders-screen.tsx` take-over of a counter order (`order.origin === "counter"`) calls `saveCounterOrderId` and opens `/pos/counter`; `hasUpi(currency)` in `lib/money.ts` gates the `upi_manual` tender in `tender-keypad.tsx`, the UPI choice in `refundChoices()` (`refund-state.ts`) and the UPI / EMI rails in `terminal-screen.tsx`. Backend half: restiq-backend#324.
- **2026-11-24** - Console polish (issue #390): ops catalog uses `formatPrice` from `lib/money` (local one deleted); `subscription-tab.tsx` `subscription-plan` line (`PLAN_LABEL`, period label, `priceText()` with `formatMoney`), no `subscription-status` badge while the tenant is provisioning and the subscription active, invoice amounts in the subscription's currency; `detail.tsx` live-since date via `formatDate`; `dashboard.tsx` `recent-onboarding-test-badge-<id>`; `receipt-preview.tsx` `receipt-preview-tax-id` from `tax-registration`; `agreement-signer.tsx` `AgreementFrame` with `agreement-viewer-loading`; KDS Done empty text mentions 12 hours; `jszip` removed.
- **2026-11-23** - Removed device notice, kiosk heartbeat (issue #389): `lib/session-ended.ts` treats 401 `device_revoked` as an ended session and sends the browser to `/pos/login?removed=1` (`pos-login-removed-banner`, `pos-login-removed-setup`); `qr/kiosk-heartbeat.ts` `useKioskHeartbeat()` beats every 30 s through `qr/auth/kiosk/heartbeat/route.ts` (backend #322), used by `KioskStart` (attract screen, shows `kiosk-removed` on 404 `not_found`) and `KioskChrome` (ordering screens, result ignored). The issue's two session points were already fixed by #371.
- **2026-11-23** - Till landing, long kitchen tickets, demo links (issue #388): `posLandingPath()` in `lib/pos-session.ts` + `pos/(shell)/page.tsx` read the outlet `type` from the `pos_staff` cookie (`qsr`, `food_court` -> `/pos/counter`; backend #320); `splitTicketLines()` / `TICKET_ROW_BUDGET` in `station-queue-state.ts` and `ticket-card.tsx` render one article per page (`kds-ticket-<id>-part-<n>`, labels `-part-<n>-label`, actions on the last part); `app/page.tsx` is `force-dynamic` and hides the five `/demo` links when `demoPagesEnabled()` is false; `demo/page.test.tsx` derives tenant names from `DEMO_STAFF` / `DEMO_OWNER`.
- **2026-11-23** - QR guest minors (issue #385): `status-state.ts` `orderNumbers` + `OrderCard` ("Order N" / kiosk "Order {token}", no internal id); phone removed from `welcome-flow.tsx`, `welcome-flow-state.ts` (`isValidPhone` deleted) and `auth/start/route.ts`; `menu-view.tsx` `qr-menu-empty-all` state and `qr-menu-category` sessionStorage (not on kiosk); new `components/veg-marker.tsx` used by the guest menu card, dish page and `pos-item-tile.tsx`; optional `vegMarker`/`description` on `MenuItemView`, `PosMenuItemView`, `ItemView`; owner dish drawer `item-description-input` (`description` on create/update in `admin/api.ts`); simulator Guest QR preset path from env only, `customDeviceFor` and URL paste in `validateCustomPath`. Tests next to each file.
- **2026-11-23** - Payments lists refunds owed (issue #386, second half; the pay-at-the-counter half shipped with #404): `payments-screen.tsx` shows `pos-payments-refunds-due` (count `pos-payments-refunds-due-count`, rows `pos-payments-refund-due-<id>`) above the totals from the new optional `refundsDue` on `PaymentHistoryView` (`RefundDueEntry` in `pos/api.ts`). Read-only. Tests: `payments-screen.test.tsx`.
- **2026-11-23** - Till works at 390px (issue #384): `shift-bar.tsx` links wrap (`flex-wrap`, was `overflow-x-auto`); `min-h-10` on `pos-mode-toggle`, `pos-header-more`, `pos-lock-till`, `table-map-open-orders-link`, `table-map-refresh`, `open-orders-refresh`, `pos-payments-refresh`, `pos-payment-refund-<id>`, `category-tab-<id>`, `menu-search` (counter and order screen), `close-shift-link`, `log-movement-open`, `bill-add-discount`, `pos-rebind`, `device-unenrol`. Test: `shift-bar.test.tsx`.
- **2026-11-23** - KDS Serve rail wraps (issue #372): `kds-expo-rail` in `expo-screen.tsx` uses `flex-wrap content-start` and scrolls vertically on md+, matching the Cook rail.
- **2026-11-23** - Ended sessions return to sign-in (issue #371): `leaveIfSessionEnded` (`src/lib/session-ended.ts`) is called from `posApi`, `kdsApi`, `adminApi` and `opsApi` (and the two upload/export fetchers); a 401 `unauthorized` / `session_revoked`, or a request that `src/proxy.ts` redirected to the login page because the cookie expired, goes to that console's login with `next` and `expired=1`.
- **2026-11-23** - Till menu refresh and sold-out jam (issue #374): `pos/use-pos-load.ts` gains `refresh()` (quiet re-fetch, keeps data on failure); new `pos/use-menu-refresh.ts` (`useMenuRefresh`, `MENU_REFRESH_MS` 30 s, on `visibilitychange` and while visible) used by `counter-view.tsx` and `order-taking-view.tsx`; both re-read the menu on an `item_unavailable` add; the counter loads the new order's bill when its first add is refused, and looks up the resumed order once per staff member (not on every menu refresh). Tests: `use-pos-load.test.ts`, `use-menu-refresh.test.ts`, `counter-view.test.tsx`, `order-taking-view.test.tsx`.
- **2026-11-23** - Cash round-off posted, not hidden (issue #377, restiq-backend#241): `lib/money.ts` `cashRoundOffMinor` rounds INR to 100 and AUD to 5 (half up, same integer rule as bill-core); `electronic-tender-state.ts` `tendersForFinalize(..., currency)` posts the cash net of change and of nothing else, with `tenderedMinor` on each cash tender (the last carries the change); `PendingTender`/`BillView`/`BillTenderView`/`InvoiceView`/`InvoiceTenderView` gain `tenderedMinor`/`changeMinor`/`roundOffMinor`; `bills/invoice-round-off.ts` uses the stored `roundOffMinor`, guessing only for older INR bills; invoice page and thermal receipt add `invoice-cash-tendered-<i>`/`invoice-change-<i>` and `thermal-cash-tendered-<i>`/`thermal-change-<i>`; Payments report `payments-totals-round-off`. Tests: `money.test.ts`, `electronic-tender-state.test.ts`, `invoice-round-off.test.ts`, `bill-settle-view.test.tsx`, `counter-view.test.tsx`, `bill-invoice-view.test.tsx`, `printer-screen.test.tsx`, `payments.test.tsx`.
- **2026-11-22** - Shift keypads read whole units (issue #370): float, cash movement and drawer count take `1000` as 1,000.00 and `523.45` as 523.45 (`appendEntryKey` / `entryToMinor` in `shift-state.ts`, `onDecimal` on `AmountKeypad`); tender and discount keypads unchanged.
- **2026-11-21** - Platform Console sidebar pinned (issue #440): the ops shell `<aside>` gets `sticky top-0 h-screen overflow-y-auto`, the same as the owner console's.
- **2026-11-21** - Service mode fixes (issue #451): the handoff falls back to the console's own address when the restaurant's address does not answer (dev has none by default); the countdown rounds to the nearest minute.
- **2026-11-21** - Service mode, web half (issue #449; backend contract `POST /ops/v1/tenants/:id/service-session`, `POST /admin/v1/auth/service-session`, `service` on `GET /admin/v1/tenant`): ops `tenants/open-as-store.tsx` (`OpenAsStoreButton`, `serviceHandoffUrl`; `open-as-store-<id>`) in the tenants table's Service column and the tenant header; owner `admin/auth/service/route.ts` redeems the handoff code (form POST) into `admin_session` (max-age capped at 1 h); `admin/service-mode.tsx` (`AdminTenantProvider`, `ServiceModeBar`, `SignOutButton`, `OwnerOnlyNote`) mounted in `(shell)/layout.tsx` and `onboarding/page.tsx`; logout skips the API call for an `svc: true` token and lands on `?service=ended`; agreement signing and reader orders are blocked in service mode (`agreement-owner-only`, `reader-order-owner-only`). `TENANT_SLUG`/`BASE_DOMAIN` moved to `lib/tenant-by-host.ts`. Tests: `open-as-store.test.tsx`, `service-mode.test.tsx`, `auth.test.ts`, `login-form.test.tsx`, `admin-session.test.ts`, `session-token.test.ts`, `agreement-signer.test.tsx`.
- **2026-11-20** - Stripe requirements list collapsed and grouped (issue #441): `tenants/[id]/payments-state.ts` new `groupRequirements` (one row per title + who it waits on, most urgent chip, merged `blocks`, distinct problems) and `requirementsSummary`; `stripe-account-card.tsx` renders the list as a native `<details data-testid="payments-requirements">` (open when 3 groups or fewer, toggle `payments-requirements-toggle`), rows keep `payments-requirement-{first code}`, rejected items show above it as `payments-problem-{code}`. Tests: `payments-state.test.ts`, `stripe-account-card.test.tsx`.
- **2026-11-18** - Install banner off POS/KDS (issue #373): `install-state.ts` `installMode` returns null for `/pos` and `/kds` paths (and their sub-pages). Test: `install-state.test.ts`.
- **2026-11-18** - POS at 390px (issue #384): checked live at 390x844 with Playwright against a local backend. PIN pad, table map, order screen and settle all fit (scrollWidth 390) with main buttons uncovered. No code change needed. No Playwright suite in the repo, so no spec was added.
- **2026-11-20** - POS phone layout (issues #443, #444, #445): `max-h-[calc(100dvh-1rem)] overflow-y-auto` on `manager-pin-dialog`, `discount-dialog`, `log-movement-dialog`, `transfer-ownership-dialog`; `dvh` heights on `modifier-sheet` and `combo-picker`; `(shell)/shift-bar.tsx` right group scrolls sideways (`min-w-0 overflow-x-auto`, links `min-h-10 shrink-0`); `payments-screen.tsx` table wrapper `relative` (its `sr-only` header widened the page); 40px touch targets (`size-10 lg:size-*` on order/bill line steppers and tender remove); `tender-method-group` `auto-rows-fr`.
- **2026-11-20** - Reorder a sent item (issue #442): `orders/[orderId]/order-taking-view.tsx` `handleTapItem` only bumps an existing plain line when `!line.sentToKitchen` (same predicate as `order-panel.tsx`'s stepper); otherwise it POSTs a new line. Counter left as is (its lines are only sent by finalize, which closes the order). Test: `order-taking-view.test.tsx` (#442).
- **2026-11-14** - Offline hub web, W1-W3 (issue #437, HUB-BUILD-PLAN; backend H6 pending): new `src/lib/secure-cookie.ts` (`isHttpsRequest`) used by `pos/auth/session-cookies.ts` and `qr/auth/session-cookies.ts` (both now take the request); `pos/api.ts` `HubStatus`/`HubRejection` + `getHubStatus`/`listHubRejections`/`acknowledgeHubRejection`; new `(shell)/status/use-hub-status.ts`; `offline-indicator-pill.tsx` takes `hub` and adds `HubLockBanner`; new `pos/hub-status.tsx` (`HubStatusProvider` in `pos/layout.tsx` owns the one poller + lock banner; `HubStatusStrip` = pill + `pos-shift-bar-sync-issues-link`, used by `shift-bar.tsx` and `components/pos-header.tsx`); new `(shell)/sync-issues/` page + screen. Tests: `session-cookies.test.ts` (pos, qr), `offline-indicator-pill.test.tsx`, `use-hub-status.test.tsx`, `sync-issues-screen.test.tsx`, `shift-bar.test.tsx`, `table-map.test.tsx` (423).
- **2026-11-13** - Per-restaurant billing contracts, ops web (issue #433, restiq-backend#290): new `tenants/[id]/contract-card.tsx` (Billing contract card above Card billing in `subscription-tab.tsx`, `contract-*` test ids) and `contract-state.ts` (`rowsFromView`, `validateRows`, `totals`, `isChanged`, `planRow`); `api.ts` `ContractView` types + `saveContract` (PUT `subscription/contract`). Tests: `contract-state.test.ts`, `contract-card.test.tsx`, `subscription-tab.test.tsx`.
- **2026-11-13** - Owner console demo gaps (issue #431): `menu/item-drawer.tsx` new add-on group option price (`new-modifier-group-option-price`, `priceError` validation); `devices/devices.tsx` keeps a list of issued codes (`devices-code-list`, `CodeChip` `title`); `reports/payments-state.ts` `sourceLabel` handles `kiosk`. Tests: `item-drawer.test.tsx`, `devices.test.tsx`, `payments-state.test.ts`.
- **2026-10-29** - Guide video byte ranges (issue #419): `src/app/guides/making-demo-videos/video/route.ts` (`parseRange`, 206/416/502). Test: `route.test.ts`.
- **2026-10-29** - Public guide on making the demo videos (issue #417): `public/guides/making-demo-videos/index.html` (+ `restiq-demo.mp4`, `poster.jpg`), served as a static asset; no internal accounts, ids or local paths.
- **2026-10-29** - Windows app download link (issue #415): `landing-footer-windows` in `page.tsx` FOOTER_LINKS to the installer on the public AusPosRest/restiq-downloads GitHub releases. Test: `page.test.tsx`.
- **2026-10-29** - Android release key in asset links (issue #413): added the restiq-android release-key SHA-256 to `public/.well-known/assetlinks.json` next to the debug key.
- **2026-10-28** - Guest QR/kiosk currency (issue #403): new `qr/guest-currency.ts` (`menuCurrency`, `fetchMenuCurrency`) reads the tenant's currency off `GET /guest/v1/menu`; `checkout-screen.tsx` uses it instead of the (emptied, INR-fallback) cart before showing the bill, and `cart-screen.tsx` uses it while the cart is empty. `formatRupees` removed for `formatMoney`. Tests: `guest-currency.test.ts`, AUD cases in `checkout-screen.test.tsx`, `cart-screen.test.tsx`, `checkout-state.test.ts`.
- **2026-10-28** - Guest pay at the counter (issue #404, restiq-backend#278): `GuestBillView.paymentsAvailable?` (missing = true); checkout shows `checkout-pay-at-counter` instead of the pay modes/sheet when it's false or a pay call 409s `provider_unavailable` (sheet closes); `KioskPay` shows `kiosk-pay-at-counter` ("Card payment isn't available here yet - please pay at the counter"). Tests: `checkout-screen.test.tsx`, `kiosk-pay.test.tsx`.
- **2026-10-28** - POS Refund entry point (issue #405): `(shell)/payments/payments-screen.tsx` adds a `pos-payment-refund-<billId>` link on each bill's newest row to `/pos/orders/:orderId/refund?billId=` (the payments list only holds finalised bills); refund screen's no-bill state points to Payments. Test: `payments-screen.test.tsx`.
- **2026-10-28** - Large cash tender check (issue #406): `settle/tender-keypad.tsx` keeps whole units (#306) and asks before adding cash over 10x the remaining (`tender-large-cash-confirm`). Tests: `bill-settle-view.test.tsx`.
- **2026-10-28** - Card terminal without a terminal (issue #407): `settle/use-terminal-intent.ts` exposes `available`, false after a `no_terminal` 409 and remembered in sessionStorage (`pos:no-terminal`); settle and counter only pass `onSendToTerminal` while available, and the keypad falls back to Cash. Tests: `bill-settle-view.test.tsx`.
- **2026-10-28** - Outlet load failure shows an error, not "No outlets yet" (issue #408): `outlet-context.tsx` exposes `failed`/`reload`; outlet details, capabilities, devices, floor plan and payments render `LoadErrorPanel` with Retry. Tests: `outlet-details-editor.test.tsx`.
- **2026-10-28** - Dashboard "As of" uses the outlet timezone (issue #409): `useSelectedTimezone()` feeds `FreshnessBadge`'s `timeZone`. Test: `dashboard.test.tsx`.
- **2026-10-19** - Settle discount tax lines (issue #369, AP-pe-6 / AP-se-20): `settle/bill-state.ts` `billFigures(bill, pendingDiscountMinor)` recomputes tax and total on subtotal - pending discount with finalize's rules (GST rounded once, CGST = floor(half), SGST = remainder per restiq-backend#244; AU backs GST out of the discounted price); otherwise returns the server's `taxMinor`/`taxBreakdown`/`totalMinor`. `billTotalMinor` reads it; `bill-summary.tsx` renders `taxLines(figures)` instead of the pre-discount breakdown. Tests: `bill-state.test.ts` (repro ₹737.50 -25% = ₹580.78, odd-paisa split, AU), new `bill-summary.test.tsx`.
- **2026-10-19** - GST split rounding setting (issue #369, restiq-backend#244): `BillView`/`GuestBillView` carry `gstSplitRounding`; `billFigures` honours `exact_total` (default, also null), `equal_half_up` and `equal_half_even` for a pending discount. Settings > Tax Registration has a "GST split rounding (CGST/SGST)" radio group (`tax-gst-split-rounding`) for IN tenants not on the composition scheme, saved through the existing merge-PUT. Tests: `bill-state.test.ts` (₹289 @5%: 722+723, 723+723, 722+722, null = exact_total), `tax-registration-editor.test.tsx`.
- **2026-10-19** - Counter doesn't pre-send to the kitchen (issue #361, audit gap G3 web part): `pos/counter/counter-view.tsx` `handleFinalize` calls `finalizeBill` directly; the #306 `sendOrderToKitchen` pre-send is gone because the backend's finalize fires unsent lines in the same transaction (restiq-backend#210). A failed finalize shows `finalize-error` and keeps the cart. Tests: `counter-view.test.tsx` (no `PATCH .../status` on Charge; finalize `shift_not_open` sends nothing and keeps the order).
- **2026-10-12** - QR special instructions (issue #363, G10; backend restiq-backend#231): labeled shadcn Textarea with a 200-character limit and counter; add-to-cart sends trimmed nonblank notes; cart lines display optional notes. Unit coverage checks note submission, blank omission and cart rendering.
- **2026-10-09** - Outlet tab (issue #329): `(shell)/settings/outlet-details-editor.tsx` + `settings/outlet/page.tsx`, now the default settings tab (`settings-tabs.tsx`, `settings/page.tsx`). `updateOutlet` in `api.ts` PATCHes only the changed fields; `OutletContext` gained a small `updateOutlet` to apply the save locally. The checklist's `outlet_details` step is now a link step pointing here.
- **2026-10-11** - Sessions, devices and throttles - QA fixes (issue #342, backend restiq-backend#209): `admin/auth/logout/route.ts` calls `POST /admin/v1/auth/logout` (best effort) and redirects with a relative `Location: /admin/login`, so sign-out ends the session and stays on the restaurant's host (SE-9, SE-10). `src/lib/device-secret.ts` keeps the `deviceSecret` from enrolment (`device-screen.tsx`) and the PIN pad sends it with `deviceId` through `pos/auth/login/route.ts` (SE-11, SE-12). The device API pass-through and `qr/auth/join` forward the signed client-address headers, so enrolment and table-join throttles are per browser (SE-32, SE-24).
- **2026-10-12** - Refund method (issue #353): the refund screen has a "Refund to" choice (Cash / Card / UPI / External), defaulting to the bill's largest tender and sending that tender's own method when it matches (`refund-state.ts` `defaultRefundChoice`, `refundMethodFor`). The credit note shows "Refunded by", the invoice and printed receipt name the method, and the owner payments report lists refund methods. The refund preview is pro-rated by the bill discount and its stored tax, like the credit note. Also merges #341 (open a shift before cash) into #343's counter rewrite.
- **2026-10-11** - POS till flows - QA fixes (issue #343): the counter creates its order on the first item and resumes it on reload, so opening the till no longer burns orders and tokens (PE-16, SE-27); Open orders shows token numbers and staff names and can discard an empty order (CU-14, CU-27); line notes, unsent items and manager void on the till (CU-12, CU-15); card terminal shows plain reasons, restores a waiting payment after reload and offers a way back to cash/UPI (PE-22, CU-13); Print bill offers the bill on screen when no printer is attached (CU-18); the till's enrolment lives in localStorage so it survives a tab or browser restart (CU-9); the PIN pad reads the saved till after hydration (SE-21, React #418); lock and shift links on the header, real connectivity status, long category names clamped (PE-19, CU-16); table map shows owner names and Reset table for abandoned QR sessions; settle charges GST on the discounted value.
- **2026-10-11** - Menu variants, kitchen and QR tables (issue #344, needs restiq-backend#211): item list and drawer read prices inline (no `/price` requests) and flag what the till can't sell (`unsellableNote`); Add Item takes portions with prices, a veg/non-veg marker and a kitchen station (`fetchFloorPlan` stations, `setItemStation`); adding the first variant asks its price and a name for the current portion; errors show after a field is left; the price dialog says a reason is needed; paise shown in admin, POS and QR formatters; visible sold-out switch; Browse directory hidden while the catalog is empty. Menu import shows duplicate flags from the draft, "Leave out" and "Mark all reviewed". KDS: device heartbeat, wrapping station rail, larger dish names, single table label on expo, "kitchen display" on the PIN pad. QR: `checkAvailability(outletId, tableId)` and a busy-table page; clearer join copy.
- **2026-10-11** - GST invoice, Australia, reporting and guest QR - QA fixes (issue #345): one money formatter (`src/lib/money.ts`) - A$ for AUD, Indian digit grouping, paise never rounded away; tax invoice shows SAC, place of supply and token, and INR cash rounds to the nearest rupee with a Round off line and quick note buttons (PE-18, CU-10, CU-11); dates are day-first everywhere (`src/lib/datetime.ts`, PE-7); dashboard tiles for net sales, bills and average, refunds, open orders and payments by method, each linking to the report (PE-23, PE-33, CU-5, CU-7); Australian tenants keep their timezone, see no India-only tax fields, get an A$ receipt preview and an honest data-region label (PE-9, PE-10, PE-28); the guest QR names the restaurant and table, explains the phone field and taxes, has a way back to the menu, splits tax and offers a receipt (CU-22, PE-24, CU-24); enrolling a kiosk warns when the outlet's kiosk ordering is off (PE-29).
- **2026-10-12** - Console leftovers (issue #354, needs restiq-backend#222): `/admin/menu/import` moved into the `(shell)` route group (PE-11); `MenuImport resume` reads `GET /admin/api/menu-import/latest` and offers "Continue your import"; wizard step 2 calls `GET /ops/api/tenants/tax-number-available` on blur and on Next (PE-6); the QR sheet's ZIP download was replaced by "Print or save as PDF" (A4 `@page`, PDF named "<outlet> - QR codes") and the ZIP/HTML helpers removed (PE-20 / CU-8). Tests: `menu-import.test.tsx`, `wizard.test.tsx`, `floor-plan.test.tsx`.
- **2026-10-11** - Test / Live mode, simulator windows, /demo lock-down and console polish (issue #346, needs restiq-backend#213):
  - Ops tenant detail: Test / Live switch through the reason dialog with a confirmation checkbox; TEST badge in the tenants list, tenant detail, owner console header, POS header, KDS header and the setup pages (`components/test-mode-badge.tsx`, `components/tenant-test-badge.tsx`). Invoice, thermal slip and kiosk receipt print "Test mode - not a valid tax invoice". Wizard step 4 has a "Test tenant" switch.
  - Simulator (`simulator-state.ts`, `simulator-devices.tsx`): each device opens with `window.open` on its own `sim-<id>.localhost` origin; the page keeps the device list with Focus / Close / Re-open / Remove and per-device status. The iframe canvas is gone.
  - `/demo` and `/simulator` are 404 in production unless `DEMO_PAGES=on` (`lib/demo-pages.ts`). `/demo` never shows an operator login and lists only Test-mode tenants' logins and devices.
  - Polish: PE-1, PE-3, PE-4, PE-5, PE-6, PE-8, PE-20/CU-8, PE-25 (KDS heartbeat), PE-27, PE-31, PE-32, CU-3.
- **2026-10-11** - Menu variants, kitchen and QR tables (issue #344, needs restiq-backend#211): item list and drawer read prices inline (no `/price` requests) and flag what the till can't sell (`unsellableNote`); Add Item takes portions with prices, a veg/non-veg marker and a kitchen station (`fetchFloorPlan` stations, `setItemStation`); adding the first variant asks its price and a name for the current portion; errors show after a field is left; the price dialog says a reason is needed; paise shown in admin, POS and QR formatters; visible sold-out switch; Browse directory hidden while the catalog is empty. Menu import shows duplicate flags from the draft, "Leave out" and "Mark all reviewed". KDS: device heartbeat, wrapping station rail, larger dish names, single table label on expo, "kitchen display" on the PIN pad. QR: `checkAvailability(outletId, tableId)` and a busy-table page; clearer join copy.
- **2026-10-11** - Simulator frames isolated per device (issue #339): `simulator-state.ts`'s `frameSrc`/`isLocalHostname` put each frame on its own `sim-{frameId}.localhost` origin on localhost (own storage/cookies, own login), unchanged on hosted deployments. `simulator-canvas.tsx` computes this post-mount to avoid a hydration mismatch, and shows a `simulator-shared-note` when frames aren't isolated. Guest QR preset path is now overridable via `NEXT_PUBLIC_SIMULATOR_GUEST_QR_PATH`.
- **2026-10-09** - Plans by country (issue #337): `plans-index.tsx`'s `PlansTable` splits rows by country (India, then Australia) into one `<section data-testid="plans-country-{country}">` card per country, each with its own heading, currency line, and `plans-table-{country}` without the Country column.
- **2026-10-08** - Plans page (issue #323): `ops/(shell)/plans/` (`plans-index.tsx`, `plans-state.ts`), nav item, `PlanPriceView` in `api.ts`. The wizard's `planPrice(prices, ...)` and `annualDiscountPercent` read `GET /ops/v1/plan-prices`; the hard-coded `PLAN_MONTHLY_PRICE` and `ANNUAL_DISCOUNT_PERCENT` are gone.
- **2026-10-08** - India plan prices (issue #321): `PLAN_MONTHLY_PRICE.IN` is ₹499 / ₹999 and `PLAN_CURRENCY_SYMBOL` picks A$ or ₹ in `steps.tsx`.
- **2026-10-08** - Mail inbox simulator (issue #318): `src/app/simulator/inbox/` (server-rendered `page.tsx` reading `GET /dev/v1/inbox`, `auto-refresh.tsx`, `linkify` in `inbox-state.ts`). Shows "simulator is off" on a 404.
- **2026-10-08** - Show password toggle (issue #327): `password-input.tsx` (`PasswordInput`) wraps the six password fields in ops/admin login, accept invite, and reset password with an eye icon that toggles `type="text"`/`"password"`.
- **2026-10-08** - Mail inbox moved into the ops console (issue #325): `src/app/ops/(shell)/inbox/` at `/ops/inbox`, reading `GET /ops/v1/dev-inbox` with the operator's session (redirects to `/ops/login` on 401). `/simulator/inbox` now redirects there, and a "Mail inbox" nav item was added to the console sidebar.
- **2026-10-08** - Staff outlets (issue #316): `outlet-picker.tsx` (`OutletPicker`, `StaffOutletsDialog`), an Outlets column and the Add staff picker (only with more than one outlet), `updateStaffOutlets` in `api.ts`, `outletsLabel` in `staff-state.ts`. The PIN pad shows the API's `outlet_not_assigned` message as is.
- **2026-10-08** - Owner console first-run fixes (issue #312):
  - `go-live-checklist.tsx`: Mark as done on link steps, a live state for active tenants, and an "Open the console" link.
  - `(shell)/agreement-banner.tsx` and a Setup nav item.
  - `formatAsOf` takes the viewer's time zone.
  - Dashboard tiles are Sales only.
  - Reports with no export are hidden.
  - The branding upload is removed.
  - The PIN is auto-issued on staff add.
  - The invite page reads restiq-backend#193 `invite-details`.
- **2026-10-08** - Platform Console first-run polish (issue #310):
  - Changed: dashboard tiles and empty-state call to action, sidebar (no Subscriptions; "Failed syncs").
  - Capabilities: `capabilities-tab.tsx` is read-only per outlet. The branding tab files are deleted.
  - Wizard helpers in `wizard-state.ts`: `planPrice`, `recommendedPlan`, `prefillOwner`, `keepUnfixedErrors`.
  - The tenant danger zone.
- **2026-10-08** - Till, kitchen screen and device pages (issue #308):
  - `device-state.ts` `continueTargetFor` passes `device`, `tenant`, `outlet` and `name` to `/pos/login`, and the KDS now goes through it (`next=/kds`).
  - `terminal-binding.ts` keeps `outletId`. `pin-pad.tsx` auto-selects it on `select_outlet` and names the restaurant.
  - The mocked status pills and version are removed from `/pos/login` and `/device`.
- **2026-10-08** - POS money fixes from the Binflow walkthrough (issue #306):
  - `electronic-tender-state.ts` adds `cashChangeMinor` and `tendersNetOfChange`. Cash over the total is change, and finalize posts it net so bill-core's exact-sum rule holds.
  - `tender-keypad.tsx` enters whole currency units.
  - `bill-summary.tsx` renders `taxBreakdown` via the payments `taxLines` helper.
  - The counter's Charge fires unsent lines first (`sendOrderToKitchen`).
  - `order-panel.tsx` locks closed orders.
- **2026-09-22** - Web half of the POS security fixes (issue #290; restiq-backend#169/#170/#171):
  - `src/lib/client-ip-headers.ts` makes the pos/admin/ops login route handlers forward the
    browser's address with `PROXY_SHARED_SECRET`.
  - The POS login forwards `deviceId` (from `getTabDeviceId()`).
  - The pin pad uses `retryAfterSeconds`.
  - `/pos/auth/logout` calls `POST /pos/v1/auth/logout` before clearing cookies.
  - The permission matrix uses `RoleView.permissions` via `roleGrants`.
- **2026-09-20** - Fix: KDS ticket age showed uncapped minutes (issue #285). `formatElapsed` in
  `kds/(shell)/station/station-queue-state.ts` now returns `45s` / `12m 05s` / `3h 42m`; every KDS screen
  and the bumped "took" line read through it.
- **2026-09-19** - Owner Menu: one price per item, no Delivery price (issue #272). Menu table has a single
  Price column, the item drawer shows one price per line, and Change price edits the dine-in channel only;
  unused `PRIMARY_CHANNELS` / `PRICE_CHANNELS` / `CHANNEL_LABEL` removed. Backend price channels unchanged.
- **2026-09-19** - Fix: POS counter flashed to its loading skeleton after every tap (issue #269). `loadBill()` in
  `counter/counter-view.tsx` only sets `billLoading` when no bill is on screen yet, so refreshes after add /
  quantity / remove / tender update in place. Regression test in `counter-view.test.tsx`.
- **2026-09-19** - Owner console sidebar + Menu/Item drawer scrolling (issue #266, PR #267).
  `(shell)/layout.tsx` sidebar is sticky and full height on every owner page. `MenuTable` scrolls
  inside a viewport-high panel (min 20rem) with a sticky column header, category list stays put
  beside it (unchanged below md). `item-drawer.tsx` pins its header and Delete/Save Changes footer
  and scrolls only the form, via the new `.scrollbar-visible` utility in `globals.css`, matching
  the combo editor.
- **2026-09-19** - Combo menu (issue #264, backend restiq-backend#160). Owner **Combos** tab
  (`combos-panel.tsx`, `combo-editor-state.ts`, `saveCombo`/`archiveCombo` in admin `api.ts`);
  shared picker `src/components/combo-picker.tsx` over `src/lib/combo.ts` (picks, pricing,
  savings, validation) used by POS order/counter (`pos-combo-tile.tsx`, `addComboLine`) and the QR
  menu (`addCartCombo`); POS `toOrderView` folds a combo's child lines into its parent line
  (`components`, combined total); invoice/receipt and cart print combo components; KDS station and
  expo tag lines with `comboName`. Tests: `combo.test.ts`, `combo-picker.test.tsx`,
  `combo-editor-state.test.ts`, a combo case in `order-taking-state.test.ts`.

- **2026-09-18** - Marketing landing page (issue #262): new static `src/app/page.tsx` (fonts in `landing-fonts.ts` so tests can mock next/font), demo portal moved to `src/app/demo/` with its test, install banner skips `/`. Tests in `page.test.tsx`, `demo/page.test.tsx`, `install-state.test.ts`.
- **2026-09-16** - Fix: floor-plan overlap on drop (issue #258). `nearestFreeSpot` in
  `floor-plan-state.ts` keeps a clear drop, else picks the nearest free spot beside an overlapped
  table (one grid step clear, x/y >= 0), else below every table. The canvas's `commit()` runs every
  drag and arrow-key move through it, so no overlap reaches the backend's 409.

- **2026-09-16** - Infinite floor-plan canvas (issue #237). `floor-plan-canvas.tsx` is a native scroll
  viewport over a surface sized by `canvasExtent` (farthest table + 480 px), zoom 25-200% as a CSS scale
  with pointer maths in canvas units, mouse-drag pan on empty space, edge-scroll while dragging a table,
  and per-floor pan/zoom. `computeDragPosition` only floors at 0 (backend `@Min(0)`). Picked up from the
  uncommitted work in the `restiq-web-floorcanvas` worktree.
- **2026-09-16** - List pagination (issue #255). `src/lib/pagination.ts#paginate` (pure, 20/page,
  clamped) + `src/components/pagination.tsx` (`usePagination(list, resetKey)` and
  `PaginationControls`), applied to owner Menu / Staff / Devices and ops Sync Health /
  Subscriptions. Tests: `pagination.test.ts(x)` and a 25-item case in `menu-management.test.tsx`.
- **2026-09-16** - POS payment history (issue #253). `/pos/payments`
  (`src/app/pos/(shell)/payments/payments-screen.tsx`, cookie-scoped outlet like status/), shift-bar
  "Payments" link, `PaymentHistoryView` types in `pos/api.ts`.
  Vitest for the screen and the bar link. Backend restiq-backend#158 / PR #159.
- **2026-09-16** - Menu import and delete fixes (issues #246, #247, #248, each with a restiq-backend
  half). #246: photos/PDFs are refused (backend 422 `extraction_unavailable`; the dropzone takes
  CSV/XLSX) instead of a fixed 3-item sample. #247: commit returns 409 `duplicate_items` naming each
  clash with an item already on the menu or repeated in the draft; the review table flags those rows
  and every row has Remove (`PATCH removeIds`). #248: `DELETE /admin/v1/menu/items/:id` archives
  (`menu_items.archived_at`, partial unique index on live names), every menu read skips archived
  items, and the item drawer has Delete with a confirm step.

- **2026-09-16** - Fix: Menu Import as a dialog (issue #239). `menu-management.tsx` opens
  `MenuImport` in a radix `Dialog` from the header and empty-state buttons. `MenuImport` takes
  `onCommitted(itemCount)`, which the Menu page uses to close the dialog, refetch items and
  categories, and show a toast. The standalone `/admin/menu/import` stays for the onboarding
  checklist, which now links with `?from=setup`. Its success button reads "Back to setup" only then,
  otherwise "Go to your menu" (`/admin/menu`). 5 new component tests.
- **2026-09-16** - Product directory (issue #245). Ops `/ops/catalog`
  (`src/app/ops/(shell)/catalog/`: list, tag chips, market filter, add/edit dialog, delete via
  `ConfirmReasonDialog`) and owner `Browse directory` on the Menu page
  (`src/app/admin/(shell)/menu/directory-dialog.tsx`: search, tag chips, tick-and-import; the
  menu drops its local overrides and refetches after an import). Vitest for both. Backend
  restiq-backend#153 / PR #154.
- **2026-09-15** - Settle screen: removed Back to table map / Refund… / Print invoice from the
  Bill finalised panel (issue #226, owner request). Refund lost its only entry point.

- **2026-09-15** - External payment + direct Print bill (issue #224, web half of
  restiq-backend#146): `external` tender with a required reference in `tender-keypad.tsx`;
  `print-bill-button.tsx` replaces the new-tab invoice link on settle and counter and posts
  `bills/:id/print`. Tests in `bill-settle-view.test.tsx` / `counter-view.test.tsx`.
- **2026-10-07** - Simulator page (issue #294): `src/app/simulator/` - pure `simulator-state.ts` (presets, camera/zoom/fit math, validation, persistence) + `simulator-canvas.tsx`. Iframes give each frame its own sessionStorage device identity; new frames place to the right of existing ones.

- **2026-09-15** - Fix: POS text overflow (issue #240). `tender-keypad.tsx`'s method grid is
  `repeat(auto-fit,minmax(6.5rem,1fr))` (two per row in the counter's w-80 column); `bill-summary.tsx`
  lines get `pr-3` column padding and a no-wrap amount so long names wrap.

- **2026-09-15** - Responsive consoles and POS (issues #228, #229). Shared `src/components/mobile-nav.tsx` drawer for the admin and ops shells, which now hide the sidebar below md. POS order-taking, counter, settle and refund stack their side panels below lg/md; `BillSummary` takes a `layoutClassName`. Public screens (landing, device, the three logins, QR welcome) were already clean at 375 px.
- **2026-09-15** - KDS responsive (issue #232): expo `Waiting on` panel stacks under the rail
  below md (`expo-screen.tsx`, `waiting-on-panel.tsx`); `kds-header.tsx` tab row wraps.

- **2026-09-15** - Installable PWA for Android and iOS (issue #222): `app/manifest.ts`,
  generated `icon` (192/512, maskable) and `apple-icon` (180), `appleWebApp` + theme-colour
  metadata, and `install-banner.tsx` (Install button on Android/Chrome, Add to Home Screen
  steps on iOS; hidden when installed, dismissed, or on `/qr`). No service worker.
  4 new unit tests (`install-state.test.ts`).
- **2026-09-12** - "Print bill" fires the print spool directly + thermal receipt on the
  simulated printer (issue #208): shared `PrintBillButton` on settle, counter and the invoice
  page (Sending → Sent to printer / Couldn't send, no page hop); `/pos/printer` renders each
  job as an 80mm monospace receipt with a torn edge that feeds out of a paper slot
  (`animate-paper-feed`, reduced-motion safe). Details in
  [pos-cashier-waiter.md](../features/pos-cashier-waiter.md#print-bill-goes-straight-to-the-printer--thermal-receipt-issue-208).
  4 test files touched, 26 passing; lint/typecheck clean.
- **2026-09-12** - Owner Devices: Devices / Topology tabs (issue #212). The table,
  enrolment code and printer config sit on one tab and the topology map on the other;
  state stays above the tabs so switching is instant and keeps an active code. 1 new test,
  40 passing in the devices folder; lint/typecheck clean.
- **2026-09-15** - Menu photos everywhere + Menu Photos setting (issue #230, web half of
  restiq-backend#148): the owner Menu table shows a thumbnail (or initial) per item; POS
  order-taking and counter tiles show the item photo; QR / kiosk already did. Settings ▸
  Capabilities gains **Menu Photos** (key `menu_photos`, on by default) - off makes the
  backend send `photoUrl: null` to POS and guest menus, so every surface drops photos.
  Capability tests updated; 263 passing across the touched folders; lint + typecheck clean.

- **2026-09-12** - Kiosk: simulated kiosk screen + ordering from the kiosk (issue #214, web
  half of restiq-backend#138). `/qr/kiosk/[outletId]` attract screen starts a device-bound
  guest session and reuses the menu / cart / status screens in kiosk mode (token number
  headline, pay at the counter, no Request bill); "Start over" and a 90 s idle timeout reset
  the kiosk. Device "Continue" and the landing page open it. Details in
  [qr-self-order.md](../features/qr-self-order.md#kiosk---simulated-kiosk-screen-and-ordering-from-the-kiosk-issue-214).
  13 new tests, 236 passing across the touched folders; lint clean.

- **2026-09-09** - Agreements with versioning + owner digital signature (issue #192, web half
  of restiq-backend#133): `/ops/agreements` (publish through the reason dialog, expand a row
  to read a version), Tenant Detail **Agreements** tab (signed / pending badge + signature
  record), and owner **Settings ▸ Agreement** (read the current version, sign with typed name
  + consent, signed panel with evidence hash, previously-signed list). Details in
  [platform-console.md](../features/platform-console.md#agreements-issue-192-restiq-backend133)
  and [tenant-admin.md](../features/tenant-admin.md#settings--agreement---read-and-sign-the-platform-agreement-issue-192).
  11 new component tests; lint/typecheck clean.

- **2026-09-09** - Simulated receipt printer device (issue #172, web half of restiq-backend#127):
  `printer` joins pos/kds/kiosk/cds in the admin and ops enrolment dialogs, `/device`
  "Continue", and the landing page's device fleet. New `/pos/printer` screen polls the outlet's
  print-job spool every 5s, acks each job, and renders it as a receipt on a paper roll; the bill
  invoice page gains "Send to printer" next to Print. Details in
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md). 7 new/updated
  tests; lint/typecheck clean.
- **2026-09-09** - Fix: Print QR sheet printed the admin console chrome
  alongside the QR cards (post-#161/#131 validation pass). Neither the admin
  shell's sidebar/header (`(shell)/layout.tsx`) nor the floor-plan editor's
  own screen (`floor-plan.tsx`) had `print:hidden`, so `window.print()` from
  "Print QR sheet" rendered the sidebar, header, toolbar, canvas/list and
  stations panel above/around the printable sheet instead of just the QR
  cards. Added `print:hidden` to both; `QrPrintSheet` is now the only thing
  `window.print()` shows. Everything else audited in this pass - the
  per-table QR dialog (open/copy/download), edit-then-reopen (the URL is
  keyed on table id, never regenerates on a label/seat/shape edit),
  "Download QR sheet"'s standalone HTML, and the guest URL contract against
  `/qr/t/[outletId]/[tableId]` - checked out working as built; no
  regenerate/rotate control exists and none was added. 1 new assertion in
  `floor-plan.test.tsx`; lint/typecheck/full test suite (1138 tests)/build
  clean.

- **2026-09-09** - Download table QR as PNG + download all as a printable HTML sheet
  (issue #161): the per-table QR dialog gains a "Download PNG" button that saves a 1024px
  `<label>-qr.png`, and the floor-plan toolbar gains "Download QR sheet" beside "Print QR
  sheet", saving `table-qr-codes.html` - one standalone file with a cut-out card per table
  (floor, label, QR, "Scan to order", URL), sharing the print sheet's card builder. New pure
  helpers in `table-qr-state.ts` (`qrPngFilename`, `downloadUrl`, `qrSheetHtml` with
  label escaping). Details in [wiki/features/tenant-admin.md](../features/tenant-admin.md)
  CAP-5. 4 new tests; lint/typecheck/floor-plan tests clean.

- **2026-09-09** - POS terminal-to-tenant binding (issue #150): owners now enrol POS/kiosk
  devices across several tenants, so the shared PIN pad (`src/app/pos/login`) can no longer
  assume the single-deployment `POS_TENANT_ID` env var is the only source of truth for which
  tenant a terminal belongs to. The admin Devices table's "Open POS" link
  (`devices-table.tsx`, now carrying `tenantId` on `AdminDeviceView`) and the landing page's
  live device fleet (`landing-devices.ts`'s `deviceOpenHref`, now carrying `LandingDevice.
  tenantId`) point pos/kiosk devices at `/pos/login?device=<id>&tenant=<tenantId>`. New
  `src/app/pos/terminal-binding.ts` (mirrors `kds-station-storage.ts`'s try/catch
  localStorage pattern) reads that query string on mount, saves it as a per-browser binding,
  and the PIN pad always posts the stored `tenantId` alongside the PIN from then on - even on
  a later visit with no query string. A one-line "Terminal bound to `<tenantName or
  tenantId>`" caption with a "Not this restaurant? Re-enrol" button (`pos-rebind`) clears the
  binding. `POST /pos/auth/login`'s route handler now accepts an optional `tenantId` in the
  body (must be a well-formed UUID, else 400), using it when present and falling back to
  `POS_TENANT_ID` only when the terminal has no binding at all; the 500 misconfigured
  response now only fires when neither is set. Updated
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)'s Key decisions
  to replace the old "no tenant binding" open question. 9 new/updated tests
  (`route.test.ts`, `terminal-binding.test.ts`, `pin-pad.test.tsx`,
  `devices-table.test.tsx`); lint/typecheck/test/build clean.

- **2026-09-09** - GST applicable toggle + GST rate (issue #148, web half of
  the parallel backend contract): the O4 onboarding wizard's Tax &
  Compliance step gained a `GST applicable` toggle (`onb-gst-applicable`)
  above Tax profile - switching it off hides the new `GST rate %` input
  (`onb-gst-rate`, 0-100, 0.5 step) and the India-only Composition scheme
  toggle. Country switches reset the rate to that country's default (5% IN,
  10% AU via `DEFAULT_GST_RATE`); `validateTax` requires a numeric 0-100 rate
  only when applicable, and `toSubmitPayload` sends `tax.gstRegistered`
  always plus `tax.gstRatePercent` only when applicable. The owner console's
  Settings → Tax Registration editor gained a matching `GST Rate %` input
  (`tax-gst-rate`), shown whenever `gstRegistered` is true, round-tripping
  `gstRatePercent: number | null` through the existing merge-PUT. Platform
  Console's O5 Tenant Detail Overview tab gained a `GST` stat card
  (`overview-gst`) showing "Applicable · `<rate>`%" or "Not applicable" from
  the tenant's tax registration. `TextField` (wizard `fields.tsx`) picked up
  optional `min`/`max`/`step` props to support the new numeric input without
  a new component. Added/updated coverage in `wizard-state.test.ts`,
  `wizard.test.tsx`, `tax-registration-editor.test.tsx` and `detail.test.tsx`;
  `pnpm lint`, `pnpm run typecheck`, `pnpm test` (1119/1119) and `pnpm build`
  all pass on Node 22.22.3. Backend contract supplied for #148, landing in
  parallel; no live-backend verification. See
  [Platform Console](../features/platform-console.md#gst-applicable--rate-issue-148)
  and [Tenant Admin](../features/tenant-admin.md#settings--tax-registration-issue-140).

- **2026-09-06** - Owner sign-in (issue #144, web half of restiq-backend#118):
  replaced the `/admin/login` stub with the ops-pattern email/password form,
  generic credential errors, lockout copy, an expired-session banner and
  sanitized return URLs. Added login/logout handlers using `admin_session`,
  made the login handler public, and added sidebar Sign out. Updated the
  landing card and testing guide with copyable Bay Leaf owner credentials.
  Added focused login, auth-contract and landing coverage: typecheck and lint
  pass on Node 22.22.3; the requested targeted Vitest run passes 27/27 tests.
  `pnpm build` is blocked by the environment: Google Fonts fetch failed in
  the sandbox, then the network-enabled retry hit Turbopack's denied local
  port bind (`Operation not permitted`). Backend contract supplied for #118,
  landing in parallel; no live-backend verification. See
  [Tenant Admin CAP-1](../features/tenant-admin.md).

- **2026-09-06** - Ops tenant lifecycle actions (issue #146, web half of
  restiq-backend#117): Platform Console's O5 Tenant Detail page
  (`detail.tsx`) gained Deactivate (`active` tenants), Reactivate
  (`inactive` tenants) and Delete (any non-deleted tenant) alongside the
  existing Activate button, all through one `lifecycleAction`/`ConfirmReason
  Dialog` pair mirroring `subscription-tab.tsx`'s suspend/reactivate
  `confirmKind` pattern - posting `POST tenants/:id/deactivate`,
  `POST tenants/:id/reactivate` and `DELETE tenants/:id` (all `{reason}`
  bodies) against the tenant status enum's new `provisioning | active |
  inactive` shape plus soft delete. `ConfirmReasonDialog` gained an optional
  `confirmCheckboxLabel` prop - Delete's dialog states the action is
  irreversible and won't enable submit until that checkbox is checked, on
  top of the reason it already requires; a `409 tenant_has_open_activity`/
  `invalid_transition` from the backend surfaces as an error toast with the
  backend's own message and leaves the page as-is, while a successful
  delete navigates back to `/ops/tenants`. The tenant directory
  (`tenants-table.tsx`/`table-state.ts`) now filters and renders the
  `inactive` status alongside `provisioning`/`active` (badge color: warning,
  matching arrears/overdue). New `detail.test.tsx` (7 tests) plus additions
  to `confirm-reason-dialog.test.tsx`, `table-state.test.ts` and
  `tenants-table.test.tsx`. See
  [wiki/features/platform-console.md](../features/platform-console.md)'s
  "Tenant lifecycle actions" section.
- **2026-09-05** - GST-registered UI: AU "GST Registered" toggle + Receipt-vs-Tax-Invoice
  printing (issue #142, web half of restiq-backend#111, already merged). Tax Registration
  settings (`tax-registration-editor.tsx`/`-state.ts`) gained a `gstRegistered` checkbox
  (`tax-registration-gst-registered`) rendered only when the loaded `country === "AU"` -
  never for India, not even disabled, since the backend 400s a `PUT gstRegistered: false` for
  an IN tenant - wired into the existing merge-PUT exactly like `compositionScheme`. The
  printable invoice (`bill-invoice-view.tsx`) now renders the seller's `phone`/`email` and a
  nullable `footerMessage` (nothing when `null`), and when the backend sets
  `title: "Receipt"` (AU + not GST registered) it skips the tax-breakdown rows entirely and
  shows the not-registered note in its own prominent callout instead of the generic notes
  list - the existing Tax Invoice/Invoice path is unchanged. See
  [wiki/features/tenant-admin.md](../features/tenant-admin.md)'s "GST Registered toggle" note
  and [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)'s
  "GST-registered / not-registered split" section. Issue AusPosRest/restiq-web#142.
- **2026-09-05** - Tenant Admin: Tax Registration settings screen (issue
  #140, web half of restiq-backend#108). New `/admin/settings/tax-
  registration` tab (`tax-registration-editor.tsx` + `tax-registration-
  state.ts`), following `branding-editor.tsx`'s GET-then-PUT-merge pattern:
  loads `GET admin/v1/tax-registration`, renders `country`/`registrationType`
  as read-only text (never editable), and lets an owner edit
  registrationNumber (required), legalEntityName, taxProfile, fssaiLicense,
  and a compositionScheme checkbox. Save sends a merge-PUT of just those five
  fields. A 409 (registration number already used by another tenant)
  surfaces as a specific inline error on the registration-number field
  rather than the generic error toast. `api.ts` gained additive
  `fetchTaxRegistration`/`updateTaxRegistration`. See
  [wiki/features/tenant-admin.md](../features/tenant-admin.md)'s "Settings →
  Tax Registration" section. Issue AusPosRest/restiq-web#140.
- **2026-09-03** - POS: printable tax-invoice page with Print invoice entry points (issue
  #137, web half of restiq-backend#103). New `/pos/bills/[billId]/invoice` route
  (`bill-invoice-view.tsx`) renders the real, merged `GET bills/:id/invoice` `InvoiceView`
  read-only: seller/GSTIN-or-ABN/FSSAI block, line table, subtotal, discount, a
  `taxBreakdown` row per tax line (so India's CGST+SGST split and a flat AU GST render from
  the same markup), total, a "Prices include tax" line, tenders, credit notes, and
  verbatim notes, plus a `print:hidden` Print/Back row (Tailwind `print:` variant, same
  mechanism as the floor-plan QR sheet). A 409 `not_finalized` shows a plain "This bill
  isn't finalized yet." state distinct from the retryable `LoadErrorPanel` a 404 gets.
  `api.ts` gained an additive `fetchInvoice(billId)`. New "Print invoice" links added to the
  finalised-bill panels that already have a bill id: `settle/bill-settle-view.tsx`'s
  `bill-finalised-panel` and `counter/counter-view.tsx`'s `counter-settled-panel`. See
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)'s "Printable tax
  invoice (issue #137, restiq-backend#103/PR #105)" section. Issue AusPosRest/restiq-web#137.
- **2026-09-03** - Owner Reports: Payments history page with filters, totals,
  and CSV export (issue #137, web half of restiq-backend#104). New
  `/admin/reports/payments` (linked from a "Payments" card atop the Reports
  catalogue) lists every finalized bill for the outlet switcher's outlet
  over a date range that defaults to today, outlet-local (computed from the
  outlet's IANA timezone via `Intl` offset math - no date library in this
  project). A totals strip (count/subtotal/discount/tax/total/tendered/
  refunded), one row per bill (time, bill # linking to the not-yet-built
  `/pos/bills/<id>/invoice`, table/token, source, cashier, subtotal,
  discount, tax - real per-line breakdown when the backend sent one, else
  `taxMinor` - total, `method=amount` tender chips, and a refunded total
  summed from credit notes), cursor-paginated "Load more", and an "Export
  CSV" button reusing CAP-9's download helper. `src/app/admin/api.ts` gained
  `fetchPayments`/`exportPayments` against `GET /admin/v1/reports/payments`
  and `.../reports/payments/export` (restiq-backend#104, landed in
  parallel). See [wiki/features/tenant-admin.md](../features/tenant-admin.md)'s
  "Reports → Payments" section. Issue AusPosRest/restiq-web#137.
- **2026-09-02** - Floor plan: per-table self-order QR codes + printable QR
  sheet (issue #131). A QR button on every list row and canvas tile
  (canvas one is a corner button whose pointer-down `stopPropagation`s so it
  never starts a drag) opens a dialog with the table's label, its guest
  self-order URL (`/qr/t/<outletId>/<tableId>`) as copyable text, an Open
  link, and the QR itself - generated locally/offline via the new `qrcode`
  dependency's `toDataURL` (error-correction M, 200px), no network round-trip
  to a QR image service. If the outlet's `qr_ordering` capability is off, the
  dialog still shows the QR but adds a note pointing at Settings. A "Print QR
  sheet" toolbar button generates every table's QR up front, then prints an
  in-page sheet (Tailwind `print:` variant, one card per table) rather than
  routing to a dedicated page. See
  [wiki/features/tenant-admin.md](../features/tenant-admin.md)'s CAP-5
  section. Issue AusPosRest/restiq-web#131.
- **2026-09-02** - KDS: clearer Bumped view and tab explainers (issue #134).
  Owner feedback on a `/kds/bumped` screenshot: a finished ticket's ageing
  clock kept counting (167:45+), every bumped card was the same ageing-scale
  green, "Recalled Nx - <times>" read as a loud badge, and none of the four
  tabs said what it was for. `src/app/kds/(shell)/station/ticket-card.tsx`:
  a `status: "bumped"` ticket now shows a static `bumpedSummary` ("Bumped
  hh:mm · took m:ss", computed once from `firedAt`/`bumpedAt`, never ticks)
  in place of the live elapsed clock, gets a neutral `border-border bg-card`
  frame instead of `border-ticket-bumped` green (`data-ageing` omitted too),
  and its RECALLED banner is gated to `status !== "bumped"` (a done ticket
  never shows the loud banner). `src/app/kds/(shell)/bumped/bumped-view-
  state.ts`: `formatRecallTimes` (full list) replaced by
  `formatRecallSummary` (one quiet "Recalled Nx · last hh:mm" line, `null`
  when never recalled) and new `formatBumpedSummary`; both consumed by
  `bumped-view-screen.tsx` via `TicketCard`'s new `bumpedSummary`/
  `recallSummary` props (superseding `recallTimes`). `src/app/kds/(shell)/
  kds-header.tsx`: a `TAB_SUBTITLES` map (one place, not per page) renders a
  one-line muted explainer under the nav on every screen - Station/Expo/
  Bumped/All-Day each get their own sentence. No changes to ticket data,
  endpoints, or Station/Expo ageing behavior. See
  [wiki/features/kitchen-display.md](../features/kitchen-display.md)'s "K3
  clarity pass (issue #134)" section. Issue AusPosRest/restiq-web#134.
- **2026-09-02** - Floor plan: tile footprint scales with seat capacity, capacity shown on tiles, width/height editable in the list view (restiq-web#124).
- **2026-09-02** - POS order screen: removed "Split by seat" and the seat
  gate (issue #120). Product decision: seats were confusing on the order
  screen, and are becoming optional metadata rather than a fire requirement,
  paired with a backend change (restiq-backend "Make seat assignment
  optional: stop rejecting unseated lines on send-to-kitchen") that drops the
  `unseated_lines` rejection on send. Removed from
  `src/app/pos/orders/[orderId]/order-panel.tsx`: the "Split by seat" toggle
  (`split-by-seat-toggle`), per-line seat stepper rows
  (`order-line-seat-{id}`), and the "N items need a seat..." gate message
  (`send-to-kitchen-blocked`). Removed from `order-taking-state.ts`:
  `allLinesSeated`/`unseatedLineCount`; `canSendToKitchen` is now just "at
  least one line and the order hasn't already been sent." Removed the now-dead
  `assignSeat` wiring (`handleSeatIncrement`/`handleSeatDecrement`) from
  `order-taking-view.tsx` - `assignSeat` itself stays in `src/app/pos/api.ts`
  since the backend endpoint still exists, just unused here now.
  `seatNumber` stays on `OrderLineView`/`RawOrderLine` (still real wire data)
  but is no longer rendered on this screen. Left unchanged (already correct):
  `src/app/kds/(shell)/station/ticket-card.tsx`'s seat chip already rendered
  nothing for a `null` seatNumber - added the missing regression assertion
  for that case in `station-queue-screen.test.tsx`. `src/app/pos/counter/`
  and open-orders had no seat UI to remove. Updated
  `order-taking-state.test.ts`/`order-taking-view.test.tsx`: send-to-kitchen
  enabled with unseated/entirely-unseated lines, no split toggle or seat rows
  render, and a race-condition `unseated_lines` rejection from the backend
  surfaces as a plain inline error instead of a reinstated gate. See
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)'s
  CAP-4 deviation note. Issue AusPosRest/restiq-web#120.
- **2026-09-02** - Landing page: live device list with Open links + staff
  logins table (issue #121). `src/app/page.tsx` is now an async server
  component (`export const dynamic = "force-dynamic"`, so `next build`
  doesn't need the backend) that fetches every enrolled device fleet-wide via
  the ops API (`src/app/landing-devices.ts`: `POST ops/v1/auth/login` with
  server-only `DEMO_OPS_EMAIL`/`DEMO_OPS_PASSWORD` env vars, then
  `GET ops/v1/devices` with the bearer token - the token never reaches the
  client) and renders a Devices (live) table sorted by tenant, with an Open
  link per row that maps device type to its login route (`pos`/`kiosk` ->
  `/pos/login`, `kds` -> `/kds`, other types and revoked devices get no
  link). Missing env vars or an unreachable backend degrade to a calm inline
  note without breaking the rest of the page. Added a Staff logins table
  sourced from a new manifest, `src/app/demo-logins.ts` (`DEMO_STAFF`), since
  PINs are hashed server-side and can't be fetched back - reuses the
  existing `CredentialValue` copy-to-clipboard component; the POS card's
  creds now point at this table instead of duplicating the PIN numbers.
  Extended `src/app/page.test.tsx` (mocked `fetch` for the login+devices
  calls, the unavailable-note path, Open-link type mapping/revoked-skip, and
  the staff table). See
  [wiki/testing-credentials.md](../testing-credentials.md) for the env vars
  and manifest. Issue AusPosRest/restiq-web#121.

- **2026-09-02** - Settle: relies on the now-idempotent bill POST, drops the
  sessionStorage bill-id cache (issue #117). restiq-backend#98/PR #99
  (merged) made `POST orders/:orderId/bill` idempotent per order - a repeat
  call for an order that already has a bill (open or finalized) now returns
  200 with that same `BillView` instead of a bare 409 `bill_already_exists`;
  only a closed order with no bill ever created still 409s. This retired the
  workaround `src/app/pos/api.ts`'s `fetchOrCreateBill()` had carried since
  restiq-web#98's own reconciliation, when no lookup-by-order endpoint
  existed yet: the `sessionStorage` bill-id cache
  (`rememberBillId`/`recallBillId`) and the 409-then-`GET bills/:id` fallback
  are both gone - the function is now a plain POST, which `posApi()` already
  treats as success on either 200 or 201. The guest checkout client
  (`src/app/qr/checkout/checkout-api.ts`'s `createOrFetchBill()`) never held
  a `sessionStorage` cache but had its own now-dead 409-race fallback (the
  backend resolves that race atomically now too); simplified the same way,
  and removed the now-unused `fetchBill()` with it. See
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)'s
  restiq-backend#98/restiq-web#117 Reconciliation section. Issue
  AusPosRest/restiq-web#117.

- **2026-09-02** - Staff PIN: shown-once copyable chip replaces the
  auto-dismissing toast (issue #114). Issuing a POS PIN
  (`src/app/admin/(shell)/staff/staff.tsx`) put the plaintext PIN only in a
  success toast that auto-dismissed in ~1s, and the backend has no PIN
  recovery (revoke + re-issue is the only way to see it again), so owners
  routinely missed it. New `StaffPinChip`
  (`src/app/admin/(shell)/staff/pin-chip.tsx`) renders as an extra row under
  the issuing staff member in `staff-table.tsx` - large monospace PIN, the
  person's name, a copy button (`navigator.clipboard.writeText`, 1.5s
  "Copied" state, try/catch-wrapped), and an explicit "Dismiss" - staying on
  screen until dismissed, replaced if another member's PIN is issued while
  it's showing. Mirrors ops's `InviteLinkChip` show-once pattern
  (`src/app/ops/(shell)/tenants/invite-link.tsx`), reimplemented locally
  rather than imported since admin/ops never share components (AD-4). The
  toast is now just `"PIN issued for {name}."` - the PIN no longer appears in
  it. Extended `staff-table.test.tsx` and `staff.test.tsx`: chip renders with
  the mocked PIN, copy calls a mocked clipboard, dismiss removes it, and the
  toast text no longer contains the PIN. See
  [wiki/features/tenant-admin.md](../features/tenant-admin.md) (CAP-7
  section). Issue AusPosRest/restiq-web#114.
- **2026-09-02** - POS: floor/table names replace raw UUIDs on-screen (issue
  #96). The table map's floor group header, the order-taking screen's header,
  and the Bill & Settle header were all rendering the raw `floorId`/`tableId`
  (e.g. "FLOOR 01a06107-…", "TABLE 01a06108-…") instead of a name.
  restiq-backend#96 (merged) added the missing display fields -
  `TableMapEntry.floorName` and `OrderView.tableLabel` (`null` for a counter
  order) - so `table-map-state.ts`'s `groupTablesByFloor` and
  `order-taking-state.ts`'s `orderOriginLabel` (shared by the order-taking
  header, the order panel, and Bill & Settle's header) now render the real
  name, falling back to the raw id only if the field is somehow missing,
  never the other way round. `open-orders-state.ts`'s open-orders list
  follows the same rule. See
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)'s
  restiq-backend#96 Reconciliation section. Issue AusPosRest/restiq-web#96.

- **2026-09-02** - Ops console Branding tab: raw JSON textarea replaced with
  a real form (issue #108). The owner console's own Branding settings
  (`src/app/admin/(shell)/settings/branding-editor.tsx`) already shipped a
  structured form in CAP-10 - the remaining raw-JSON surface was Tenant
  Detail → Branding in the Platform Console
  (`src/app/ops/(shell)/tenants/[id]/branding-tab.tsx`, new
  `branding-tab-state.ts` for the pure logic, split out of `tabs.tsx`). Four
  color fields pair a native `<input type="color">` with a synced hex text
  input (3-/6-digit, mirrors the backend's `@IsHexColor`), a 0-64
  corner-radius slider with a numeric readout, and text fields for font/logo
  URL/receipt header+footer, plus a small live-preview tile. Reconciled
  directly against restiq-backend's actual `PUT /ops/v1/tenants/:id/
  branding` (`directory.dtos.ts`'s `UpdateBrandingDto`) - a genuinely
  different contract from the owner console's `/admin/v1/branding`: it
  **replaces** the tenant's whole `brandingTokens` map rather than merging
  it, allows arbitrary extra keys, and requires every value (including
  `cornerRadiusPx`) to be a string. `buildBrandingPayload` starts from the
  tenant's current full token map and only overwrites the fields actually
  changed, so a custom key an operator set outside this form's 9 fields is
  never silently dropped. See
  [wiki/features/tenant-admin.md](../features/tenant-admin.md) (CAP-10
  section). Issue AusPosRest/restiq-web#108.

- **2026-09-02** - Floor Plan editing: rename/delete floors and tables, edit
  seats/shape (issue #109). `src/app/admin/(shell)/floor-plan/` previously
  only supported add + drag; added the missing edit/delete affordances
  against `restiq-backend#92`'s `DELETE floors/:floorId` (landed in
  parallel, 409 when the floor still has tables) plus the existing
  `PATCH floors/:floorId` / `PATCH tables/:tableId` / `DELETE
  tables/:tableId`. Moved the floor tab strip out of `floor-plan-canvas.tsx`
  (previously hidden below 2 floors, and absent from list view entirely)
  into a new always-visible `FloorTabsBar` in `floor-plan.tsx`, which carries
  a rename pencil (inline name field, `PATCH`es `{ name }`) and a delete
  trash icon for the selected floor - disabled with a "Move or remove its
  tables first" hint whenever it still has tables, confirmed via the
  existing `ConfirmReasonDialog`, with a 409 race toasting instead of
  silently failing. `floor-plan-list-view.tsx` gained per-row Label/Shape
  editors alongside the existing X/Y/capacity fields (all funnel through the
  same optimistic `commitTable`) and a per-row delete button. `api.ts` grew
  `updateFloor`/`deleteFloor`/`deleteTable`, additive next to the existing
  floor-plan helpers; `UpdateTableInput` widened with `label`/`shape`.
  `TABLE_SHAPES` moved to `floor-plan-state.ts` so the add-table form and the
  new shape editor share one array. 11 new tests across `floor-plan.test.tsx`
  (rename/delete floor, rename/delete table, seat/shape edit) and
  `floor-plan-list-view.test.tsx` (label/shape editing, delete). See
  [wiki/features/tenant-admin.md](../features/tenant-admin.md) (CAP-5
  section). Issue AusPosRest/restiq-web#109.

- **2026-09-02** - Device enrolment page: a browser tab acts as a POS/KDS
  device (issue #99). `/device` (`src/app/device/`) - its own minimal,
  unauthenticated realm (reuses `pos-theme`) against the real, public
  `POST /device/v1/enroll` (restiq-backend PR #91, read directly -
  `src/device/enroll/*`) through a same-origin pass-through
  (`api/[...path]/route.ts`) that attaches no session cookie, unlike every
  other realm's proxy - the one-time code is the only credential. No stored
  identity: a code input (auto-uppercased XXX-XXX, filtering the alphabet's
  excluded I/O/0/1 as you type) plus an optional label;
  `hardwareKeyFingerprint` is a `web-<uuid>` generated once with
  `crypto.randomUUID()`, persisted in `localStorage`, and reused on every
  re-enrol - this browser's honestly-named "hardware" identity in the
  prototype. A stored device renders as a card (label, type, outlet,
  enrolled time, status) with a "Continue" CTA that routes by type
  (`pos` → `/pos/login`, `kds` → `/kds`, `kiosk`/`cds` → a plain
  no-web-surface-yet line) and a secondary "Un-enrol this browser" that
  clears only the local identity - server-side revocation stays an
  ops/admin job, and the microcopy says so. Errors surface the real backend
  codes with honest per-code copy (`code_invalid`/`code_expired`/
  `code_already_used`). See
  [wiki/features/tenant-admin.md](../features/tenant-admin.md) (CAP-6
  section). Issue AusPosRest/restiq-web#99.

- **2026-09-02** - POS client reconciliation sweep (restiq-web#98): every
  remaining self-authored `src/app/pos/api.ts` path verified against the
  real, merged restiq-backend and fixed. Bill & Settle (CAP-7) turned out to
  be only four endpoints (`POST orders/:orderId/bill` create,
  `GET bills/:id`, `POST bills/:id/finalize`, `POST bills/:id/refund`) with
  discount+every tender submitted together in the one finalize call, a flat
  5% tax (no CGST/SGST split), and a 20%-of-subtotal manager-approval
  threshold - `settle/bill-state.ts`/`bill-settle-view.tsx`/
  `tender-keypad.tsx`/`discount-dialog.tsx`/`bill-summary.tsx` rewritten to
  accumulate discount/tenders locally and submit once; `api.ts`'s new
  `fetchOrCreateBill()` works around the real backend having no
  lookup-by-orderId route (a 409 carries no id) via a small
  `sessionStorage` cache. Refunds (CAP-9) now target `bills/:id/refund`
  (not the order) with the real `{managerPin, reason, lines?}` shape - no
  `refundMethod` field exists at all, so that picker is gone. QSR Counter
  (CAP-6)'s `startCounterOrder` now hits the real, outlet-scoped
  `POST outlets/:outletId/counter-orders`. Device & staff attendance status
  (CAP-11) now reads `GET outlets/:outletId/attendance` (no `/today`) with
  the real shape (only currently-clocked-in staff, no `clockOutAt`, a
  top-level `printerStatus`, and no connectivity field at all - that pill is
  now a permanently-static demo prop, not a fabricated response field).
  Every touched test file (`bill-state`, `bill-settle-view`, `refund-state`,
  `refund-view`, `counter-view`, `device-status-screen`) rewritten against
  the real contracts. 924/924 tests passing repo-wide; typecheck/lint/build
  all clean. See
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)'s
  Reconciliation section. Issue AusPosRest/restiq-web#98.

- **2026-08-29** - QR self-order story 5: guest checkout and split payment,
  simulated (CAP-5). `/qr/checkout` (`src/app/qr/checkout/`) - a bill for
  the session's placed order, created-or-fetched (409 `bill_already_exists`
  converges to a `GET`) against the real, merged `POST`/`GET
  /guest/v1/orders/:orderId/bill` and `POST /guest/v1/bills/:id/{shares/
  :guestId/pay,pay-all}` (restiq-backend PR #84, read directly -
  `src/guest/bills/bills.{controller,dtos,service}.ts`). Two modes: "Split
  by guest" (each guest's own row is the only one with a Pay action) and
  "Pay for the table" (a single button that disables itself with an
  explanation the moment any share is already paid individually, mirroring
  the backend's own `partial_payment_exists` rule client-side). The payment
  step is
  explicitly demo-marked in the DOM ("Demo payment simulation … (demo)",
  same honesty convention as pos's PrinterStatusChip) with a Simulate
  success/failure choice mapped straight onto the real `simulatedOutcome`
  field; a simulated failure (UJ-5's own acceptance narrative) renders a
  calm, non-alert retry note and leaves the share outstanding, never an
  error. Settling (own action finalizing the bill) swaps straight to an
  inline "Bill settled" state from the response body; once the table's
  session actually settles, every other guest's next bill call 410s, now
  routed through a `variant="settled"` addition to the shared
  `SessionEndedView` ("Thanks for dining with us!") rather than the generic
  closed-session copy. Two new "Request bill" entry points wired in
  (`/qr/status`'s per-order card, `/qr/cart`'s placed-confirmation). 21 new
  tests (`checkout-state.test.ts`, `checkout-screen.test.tsx`) plus link
  coverage in `status-screen.test.tsx`/`cart-screen.test.tsx`; 898/898
  passing repo-wide, typecheck/lint/build all clean. See
  [wiki/features/qr-self-order.md](../features/qr-self-order.md). Issue
  AusPosRest/restiq-web#84.

- **2026-08-29** - QR self-order story 6: guest order status stepper
  (CAP-6). `/qr/status` (`src/app/qr/status/`) - every order the table's
  session has placed, newest first, each with a `StatusStepper` (Placed,
  Accepted, Preparing, Ready - amber active, green done) against the real,
  merged `GET /guest/v1/session/orders` (restiq-backend PR #83, read
  directly - `src/guest/orders/orders.{controller,dtos,service}.ts`). The
  highlight is a plain index comparison against the backend's own "furthest
  reached" `step` field, never a re-derivation from `reachedAt` - the two
  agree by construction per `buildOrderStatusView`'s own invariant. `~5s`
  polling (`STATUS_POLL_MS`) mirrors `use-cart-poll.ts` exactly: updates in
  place, a failed poll after the first keeps the last-known list with a
  quiet staleness note, a 410 flips to the existing `SessionEndedView` and
  stops the interval. Empty state ("No orders yet") links back to
  `/qr/menu`. Wired `--color-step-active`/`--color-step-done` into the
  global Tailwind theme (previously declared in `.qr-theme` by story 1 but
  never mapped to a utility class - this is the first story to use them).
  Verified story 4's "Track your order" link resolves for real now (no
  longer the documented 404-risk guess its comment carried). See
  [wiki/features/qr-self-order.md](../features/qr-self-order.md). Issue
  AusPosRest/restiq-web#82.

- **2026-08-29** - QR self-order story 4: wire Place order to the real
  placement endpoint (CAP-4). `/qr/cart` (`cart-screen.tsx`) - the "Place
  order" CTA (previously permanently disabled, a placeholder from story 3)
  now posts the real `POST /guest/v1/orders` (restiq-backend PR #79, read
  directly - `src/guest/orders/orders.{controller,dtos,service}.ts`) through
  the existing `/qr/api` pass-through: enabled only while the cart has
  items, success swaps the screen for a small un-numbered confirmation
  state (order id, "Sent to the kitchen", a per-guest line summary straight
  from the real `PlacedOrderView`, and a "Track your order" link to the
  conventional `/qr/status` path - story 6/issue #78's sibling scope, not
  yet merged, so the link may 404 until it lands; no stepper built here).
  Errors: `empty_cart` on a genuinely empty cart can't be reached (the CTA
  is disabled first), 410 `session_closed` routes to the existing
  session-ended state, `no_price` renders the backend's own message inline.
  **Concurrent placement** (EXPERIENCE.md): the real backend has no
  separate "already placed" error - a second guest's place attempt that
  races and loses gets back the identical `empty_cart` 400 a genuinely
  empty cart would, because `orders.service.ts`'s transaction has already
  deleted the winner's `CartLine`s by the time the loser's request reads
  them. The UI treats any `empty_cart` response to a tap on a
  locally-known-non-empty cart as that race, re-fetches the cart to confirm
  convergence, and - if it now reads empty - lands the loser on the same
  warm "Sent to the kitchen" outcome (without order-specific detail, since
  the loser's own request never got a `PlacedOrderView`) instead of an
  error tone. Added `placeOrder()` + `PlacedOrderView`/`PlacedOrderLineView`
  types to `cart-api.ts` and a pure `groupPlacedOrderLinesByGuest` helper to
  `cart-state.ts`. See
  [wiki/features/qr-self-order.md](../features/qr-self-order.md). Issue
  AusPosRest/restiq-web#78.

- **2026-08-29** - QR self-order story 3: shared group cart and table order
  review (CAP-3). `/qr/cart` (`src/app/qr/cart/`) - grouped by guest with
  per-guest subtotals and a combined total, own lines editable (quantity
  stepper, remove), everyone else's read-only, ~5s polling that converges
  in place with `aria-live="polite"`, a 410 session-closed state, and a
  disabled "Place order" CTA for the next story (CAP-4). Added `guestId` to
  the `guest_display` cookie (decoded from the guest JWT's `sub` claim) so
  the cart can tell "my line" from everyone else's. Corrected the guest
  realm's routing convention from nested to flat post-session paths and
  end-anchored `decideGuestRoute`'s entry regex, closing a gap where a
  nested screen route would have bypassed the session gate entirely. See
  [wiki/features/qr-self-order.md](../features/qr-self-order.md). Issue
  AusPosRest/restiq-web#68.

- **2026-08-24** - Tenant Admin story 1: owner invite acceptance (CAP-1) and
  go-live checklist UI (CAP-2). `/admin/invite/[token]`, `/admin/onboarding`,
  new `/admin` auth realm in `src/proxy.ts` (AD-10, `aud:"admin"`,
  `admin_session` cookie), `/admin/api/[...path]` pass-through. See
  [wiki/features/tenant-admin.md](../features/tenant-admin.md). Issue
  AusPosRest/restiq-web#18.

- **2026-08-24** - Tenant Admin story 2: AI-assisted menu import review UI
  (CAP-3). `/admin/menu/import` (`src/app/admin/menu-import.tsx`) - dropzone,
  per-field confidence chips, inline edit with optimistic rollback, single
  "Commit menu" gated on every row being reviewed, celebratory success state
  linking back to `/admin/onboarding`. Fixed the `/admin/api` pass-through to
  forward multipart uploads with their original boundary and raw bytes
  instead of forcing JSON. See
  [wiki/features/tenant-admin.md](../features/tenant-admin.md) for the
  contract mismatches found against the backend's actual (uncommitted)
  `feature/28-menu-import` code. Issue AusPosRest/restiq-web#20.

- **2026-08-24** - Tenant Admin story 3: menu management UI (CAP-4).
  `/admin/menu` (`src/app/admin/(shell)/menu/`) - category sidebar + item
  DataTable with search, item editor drawer (variants, modifier-group and
  allergen catalog pickers with min/max validation messaging, combos,
  per-outlet availability override), price editing that always shows the
  current price plus a "schedule a price change" action requiring a reason,
  and an optimistic 86 (availability) toggle with rollback-on-failure toast.
  Introduces the first post-go-live app shell (`src/app/admin/(shell)/`:
  sidebar nav, `ComingSoon` placeholders for Dashboard/Floor Plan/Devices/
  Staff/Reports/Settings). See
  [wiki/features/tenant-admin.md](../features/tenant-admin.md) for the
  substantial contract differences found against the backend's actual
  (uncommitted) `feature/30-menu-management` code - notably that modifier
  groups/allergens are tenant-wide catalogs, not per-item fields, and that
  there is no endpoint to list an item's scheduled future prices. Issue
  AusPosRest/restiq-web#22.

- **2026-08-24** - Tenant Admin story 4: branding & capabilities UI
  (CAP-10). `/admin/settings/branding` - color-token editor, font, corner
  radius, logo (local preview + hosted-URL field), receipt header/footer,
  with a live receipt preview pane updating on every change before Save.
  `/admin/settings/capabilities` - per-outlet capability toggles
  (QR ordering, kiosk, token queue), optimistic with rollback-on-failure
  toast. Wires the real `GET /admin/v1/outlets` into the shell's outlet
  switcher (built hidden in story 3 for lack of the endpoint). Verified
  **live** against the real backend (`feature/32-branding-capabilities`,
  both servers up together, migration already applied to the shared test
  DB) - see [wiki/features/tenant-admin.md](../features/tenant-admin.md)
  for the contract mismatches found and reconciled: `BrandingTokens` is a
  flat token set (not nested under `colors`), corner radius clamps to 0-64
  (not 0-24), `OutletView` carries `address/type/timezone` (not
  `city`/`area`), a picked logo file only ever previews locally since the
  backend's `logoUrl` is capped at 2048 chars with no upload endpoint, and
  outlet capabilities render a client-owned known-key set merged with
  whatever the backend has actually recorded. Issue
  AusPosRest/restiq-web#24.

- **2026-08-24** - Tenant Admin story 5: floor plan & stations UI (CAP-5).
  `/admin/floor-plan` - draggable-table canvas (pointer + keyboard, grid
  snap, live overlap tint) with a floor tab strip, an accessible list-view
  fallback (editable X/Y/capacity table) for non-pointer interaction, and a
  Kitchen Routing stations panel (ageing threshold, printer dropdown, and an
  explicit "no printer" acknowledgement checkbox that gates the save). See
  [wiki/features/tenant-admin.md](../features/tenant-admin.md) for the
  contract read directly from the backend's actual (concurrently-built,
  uncommitted) `feature/34-floor-plan` code - notably the overlap policy it
  settled on (reject with 409, not auto-adjust) and that one GET returns
  floors/stations/printers together rather than three separate endpoints.
  Issue AusPosRest/restiq-web#26.

- **2026-08-24** - Tenant Admin story 6: devices & printers UI (CAP-6).
  `/admin/devices` - read-only device table (name/type/role/app version/last
  seen/status), an "Enrol device" flow that generates a one-time code shown
  with a live `m:ss` countdown (mirrors Platform Console's Code Chip
  behavior, admin-themed and reimplemented rather than cross-realm imported
  per AD-4), and a printer render-mode/fallback config panel reusing story
  5's printers/stations. Verified **live** against the real backend
  (`feature/36-tenant-devices`, both servers up together against the shared
  test DB, backend's own CAP-6 and floor-plan e2e suites green) - see
  [wiki/features/tenant-admin.md](../features/tenant-admin.md) for the
  contract gap found and reconciled: the device list response omits
  `appVersion`/`lastContactAt` even though the `Device` row carries both
  columns, confirmed by seeding both fields directly and still seeing the
  UI's graceful "-"/"Never" fallback render. Issue AusPosRest/restiq-web#28.

- **2026-08-24** - Tenant Admin story 7: staff & roles UI (CAP-7).
  `/admin/staff` - staff list with a per-row role dropdown constrained to
  the six seeded system roles, an "Add staff" form, PIN issue (plaintext
  shown once via toast) and PIN revoke through a confirm-modal naming the
  affected person by name ("This removes Priya Nair's access to the till.").
  Role change is also pessimistic-with-confirm-and-reason, reusing CAP-4's
  `ConfirmReasonDialog`. Role permission matrix is a read-only reference
  table. **Not verified against a real backend**: restiq-backend#38 (the
  CAP-7 API) had no branch, controller, or Prisma model beyond the bare
  `Role` table at implementation time - see
  [wiki/features/tenant-admin.md](../features/tenant-admin.md) for the full
  provisional-contract note and the deviation this forces (the permission
  matrix is sourced from a static reference, not the roles endpoint, since
  `Role` carries no permission metadata). Covered by mocked-fetch component
  tests and pure-logic unit tests; additionally verified live in a browser
  (shell rendering, graceful load-error with no backend, and full UI
  interaction against a client-side fetch patch). Issue
  AusPosRest/restiq-web#30.

- **2026-08-24** - Tenant Admin story 8: owner dashboard UI (CAP-8).
  `/admin` (dashboard home, `src/app/admin/(shell)/dashboard/`) - real-count
  KPI tiles (outlets/staff/menu items/devices), per-outlet
  sales/margin/labour/waste tiles with an honest no-data state
  ("No sales data yet. Connect POS to see live figures.") since no
  Order/Bill/Payment model exists yet, a cross-outlet comparison table for
  multi-outlet tenants, and an "As of [time]" freshness badge. First built
  against a self-authored contract before restiq-backend#41 was checkable;
  reconciled afterward against the real response - `tenant` not `counts`,
  no `stale` field on the wire (backend computes `asOf` fresh every request),
  and all four financial metrics share one flat `{amountMinor, currency,
  hasData, message}` shape (margin is a currency amount, not a percentage -
  the original percent-based rendering was wrong and corrected). See
  [wiki/features/tenant-admin.md](../features/tenant-admin.md) for the full
  reconciliation note. 400 tests passing. Issue AusPosRest/restiq-web#32.

- **2026-08-24** - Tenant Admin story 9: reports catalogue UI (CAP-9).
  `/admin/reports` - a report card grid grouped by category (Sales
  Performance/Financial & Compliance/Menu Engineering/Operations/Inventory/
  Labour), each card either a working "Export CSV" for the two reports
  backed by real data (menu catalogue, staff roster) or an honest "Pending"
  state with the backend's own message for the rest (no fake report data,
  same `hasData`/`message` convention as CAP-8). An "Accounting tools" picker
  lists Tally/Xero/MYOB/Zoho/QuickBooks live from the backend, all honestly
  "Not connected" - no fake connected state, no OAuth flow. Extended
  `src/app/admin/api/[...path]/route.ts` to pass non-JSON upstream responses
  (the CSV export's raw `text/csv` body) through as bytes with their
  content-type/content-disposition intact, instead of forcing every response
  into a JSON envelope. Verified two ways: the backend's own e2e suite (13
  tests) run directly against real Postgres, and a live browser
  click-through against a contract-faithful local stub (the real backend's
  `dist/` was being concurrently rebuilt by the backend-building agent's own
  watch processes in the same checkout) that confirmed the real proxy
  pass-through, category grid, export click, and destinations dialog all
  work end to end. See
  [wiki/features/tenant-admin.md](../features/tenant-admin.md) for the full
  reconciliation against restiq-backend#42's actual (uncommitted at the
  time) contract - found and fixed after this story's first pass, before
  restiq-backend#42 existed, guessed a different envelope, field names, and
  export mechanism. Issue AusPosRest/restiq-web#34.

- **2026-08-24** - Tenant Admin story 10: floor, table, and station
  authoring UI (CAP-5 gap-fix). Story 5 shipped floor-plan *layout* editing
  (drag existing tables, edit existing stations) with no way to create a
  floor plan's first floor, table, station, or printer - a brand-new outlet
  could never actually reach the Go-Live Checklist's `floor_plan` step
  through the console. Closed entirely on the frontend against story 5's
  already-merged backend create endpoints (`POST .../floor-plan/{floors,
  tables,stations,printers}`, no backend changes needed): an empty state
  (icon + "No floor plan yet" + "Add your first floor", matching
  EXPERIENCE.md's empty-state formula) for zero floors; an add-floor/
  add-table toolbar sitting above the canvas/list split so both views get
  create affordances without a second implementation; add-table as a
  compact form (label/shape/seats) with a computed non-overlapping default
  position, still respecting the real `table_overlap` 409; add-station and
  add-printer forms in the stations panel, add-station reusing the existing
  printer-required-or-acknowledge gate verbatim. See
  [wiki/features/tenant-admin.md](../features/tenant-admin.md)'s CAP-5
  section for the full design notes. Verified **live**: seeded a brand-new
  tenant/outlet with zero floors and a real `OwnerInvite` directly via
  Prisma, signed in through the actual invite-accept UI flow, then drove a
  full add-floor -> add-table -> add-printer -> add-station click-through
  against real running backend and web servers - `GET /admin/v1/checklist`
  confirmed `floor_plan: completed: true` as a direct result, closing the
  exact gap this story targets. 435 tests passing. Issue
  AusPosRest/restiq-web#36.

- **2026-08-25** - POS Cashier & Waiter story 1: PIN login and shift clock
  UI (CAP-1). New fourth disjoint auth realm `/pos` (AD-13, `aud:"pos"`,
  `pos_session` cookie) wired into `src/proxy.ts` alongside `/ops`/`/admin`,
  with `/pos/api/[...path]` pass-through mirroring `/admin/api`'s. Full-
  screen PIN keypad (`/pos/login`) auto-submitting at 4 digits, with an
  inline wrong-PIN error, a live client-timed lockout countdown after 5
  wrong attempts, and an outlet picker (a dedicated `select-outlet` step
  with a backend-issued `pendingToken`) that only appears for multi-outlet
  tenants. A lightweight persistent shift bar (`src/app/pos/(shell)/
  shift-bar.tsx`) shows the staff name/outlet and a Clock Out control (the
  real backend has no clock-in toggle - clock-in is automatic on login), plus
  sign-out, reachable after login. **Verified against the real backend
  contract**: restiq-backend's `feature/44-pos-auth-clock` branch (real,
  pushed, not yet merged to `restiq-backend/dev`) was read directly -
  `auth.dtos.ts`, `auth.controller.ts`, `auth.service.ts`,
  `clock.controller.ts`, `lockout.ts` - and this story's originally-guessed
  contract (`requiresOutletSelection`, `clock/toggle`, `auth/me`, a
  server-echoed `lockedUntil`) was replaced with the real
  `tenantId`+`pin`/`pendingToken`+`outletId`/`clock/out`-only shapes. See
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)
  for the full reconciliation note. Covered by pure-logic and mocked-fetch
  component tests plus the route handlers' own tests, all rewritten against
  the real contract shapes. Issue AusPosRest/restiq-web#38.

---

**Tenant Admin: all 10 stories complete.** CAP-1 through CAP-9 plus this
story's CAP-5 gap-fix now cover the full owner console end to end: invite
acceptance and the go-live checklist (CAP-1/2), AI-assisted menu import
(CAP-3), menu management (CAP-4), floor plan authoring and layout editing
together (CAP-5), devices and printers (CAP-6), staff and roles (CAP-7), the
owner dashboard (CAP-8), and the reports catalogue (CAP-9). A brand-new
tenant can now go from an accepted invite to every Go-Live Checklist step
completable through the console alone, with no backend gap left standing on
the frontend's side. Follow-ups already on record rather than hidden:
CAP-7's permission matrix still sources from a static reference pending
`Role` gaining permission metadata, and CAP-9's non-CSV report cards remain
honest "Pending" states until their backends exist - both documented in
[wiki/features/tenant-admin.md](../features/tenant-admin.md), not silently
faked.

- **2026-08-25** - POS Cashier & Waiter story 3 (CAP-2 table map and order
  ownership/transfer), web-only build (`restiq-web`, branch
  `feature/40-table-map-ownership`, closes #40): P2 Table Map
  (`src/app/pos/table-map/`), plus the `/pos` realm plumbing that didn't exist
  yet (`src/lib/pos-session.ts`, `src/proxy.ts` gating `/pos/:path*`,
  `src/app/pos/api/[...path]/route.ts`, `.pos-theme` in `globals.css`,
  `src/app/pos/layout.tsx`). A grid of color-coded `TableTile`s
  (empty/occupied/needs_bill) grouped by floor, each always pairing its
  status color with a visible text label (Accessibility Floor: color is
  never the only signal). Tapping an empty table starts a new order; tapping
  one the current staff member already owns opens it directly; tapping one
  owned by someone else never opens it silently - it surfaces a named
  `TransferOwnershipDialog` (owner named, reason optional) per
  EXPERIENCE.md's Priya flow, and only after confirming does it open.
  Starting, opening, or transferring all land on `/pos/orders/[orderId]`, a
  deliberately minimal placeholder proving the id/table/owner round-trip -
  this is the exact route story 4 (CAP-3 order taking) should build its real
  screen into, not a second route. `restiq-backend#46` (this story's own
  backend) and `restiq-web`'s own story 1/#38 (PIN login, so no real
  `/pos/login` or `pos_session` cookie existed yet) were both unbuilt at the
  time - self-authored contract and an honest, documented auth gap, same
  discipline as the CAP-8 dashboard story above. **Resolved by story 1 above**:
  a real `/pos/login` and `pos_session` cookie now exist, so table map's own
  route guard has a working login to redirect to. 32 new tests, 467/467
  passing repo-wide; lint/typecheck/build clean. See
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)
  for the full writeup and the parallel-build dedupe note for any other
  in-flight POS story that also touches `/pos` realm plumbing.

- **2026-08-25** - POS Cashier & Waiter story: shift & cash management UI
  (CAP-10). `/pos/shift` (P11) - open-shift-with-float form, cash movement
  log with paid-out/bank-drop actions each requiring a reason.
  `/pos/shift/close` (P12) - `BlindCountKeypad` counted-amount entry, then an
  immutable counted/expected/over-short reveal, computed server-side and
  genuinely not sent to the client until after the count is submitted (a real
  two-step network flow, not a client that already holds the value). Neither
  issue #38 (base `/pos` shell/PIN login) nor restiq-backend#45 (this story's
  own backend) had landed any commits when this story started, so it built a
  self-authored standalone `/pos` auth realm and a provisional API contract,
  both explicitly flagged for reconciliation. **Reconciled** (this pass,
  rebasing #39 onto `dev` after #38, #40, and #42 all landed): the entire
  self-authored auth realm (`dev-session` route, `DevLoginButton`, the
  placeholder login page/layout copy) is deleted in favor of story 1's real,
  merged `/pos` shell (`pos_session`/`pos_staff` cookies, real PIN login,
  `src/app/pos/(shell)/shift-bar.tsx`); the shift bar now also carries a
  "Shift" nav link into `/pos/shift` (itself moved under `(shell)/` so it
  renders inside the real persistent bar), folding this story's "shift gates
  the main loop" affordance into the shared shell instead of a second
  auth-adjacent screen - the actual open/float/closed status still renders on
  `/pos/shift` itself rather than in the bar, since the bar's own test
  asserts zero client fetches on mount. The
  self-authored `api.ts` contract was replaced against restiq-backend's real
  `feature/45-shift-cash-management` branch (`shifts.controller.ts`/
  `.dtos.ts`/`.service.ts`, read directly): `openShift` now takes the
  session's `outletId` automatically instead of asking for it, movement
  logging posts to `cash-movements` (not `movements`), `closeShift`'s
  `countedMinor` request field and response shape match the real DTOs
  exactly, and `getShift(id)` was added. See
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)
  for the full reconciliation writeup. The server-side-blindness test for the
  close flow still deep-scans every response for a populated expected/over-
  short value, now against the real backend's actual wire shape (which
  carries those keys as `null` on every pre-close response, not absent
  entirely) rather than the self-authored guess. Also fixed an unrelated
  pre-existing date-dependent flaky test in the CAP-8 dashboard suite
  (missing a fake-clock pin, broke once the real calendar moved past its
  fixture date) found while getting this story's CI green. Issue
  AusPosRest/restiq-web#39.

- **2026-08-25** - POS Cashier & Waiter story 11: device and staff
  attendance status UI (CAP-11). `/pos/status` (P13), nested under the real
  `(shell)` route group from the start (built after wave 1's `/pos` shell,
  PIN login, table map, and shift management had all landed) - a read-only
  attendance list (name + real CAP-1 clock-in time, "Out {time}" once
  clocked out, a genuine empty state rather than any fabricated row) plus a
  device status panel using DESIGN.md's `PrinterStatusChip`/
  `OfflineIndicatorPill`, both rendering a literal `(demo)` text node in the
  DOM (not just a tooltip) so the mocked printer/connectivity status can
  never be mistaken for live telemetry - asserted directly in
  `device-status-screen.test.tsx`. The paired backend story
  (restiq-backend#54) had no branch yet, so this ships a self-authored `GET
  /pos/v1/outlets/:outletId/attendance/today` contract flagged for
  reconciliation, same discipline as CAP-2's table-map contract. Added a
  "Status" nav link to the persistent shift bar alongside CAP-10's "Shift"
  link. See
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)
  for the full writeup. Issue AusPosRest/restiq-web#48.

- **2026-08-25** - POS Cashier & Waiter story 6: open and held orders UI
  (CAP-5). `/pos/open-orders` (`src/app/pos/(shell)/open-orders/`), nested
  under the real shell so it gets the persistent shift bar. An outlet-wide,
  five-state list of every non-closed order (table or counter origin,
  server, status, elapsed time, item count/total shown as `—` rather than
  crashing when the backend hasn't provided them yet) with a plain "Resume"
  link to `/pos/orders/[orderId]` for the signed-in staff's own orders and a
  "Take over" button that reuses story 3's real `TransferOwnershipDialog`
  and `transferOrder()` action verbatim for everyone else's - no second
  dialog, no second transfer endpoint. A persistent "Open orders" nav link
  was added to the shift bar (`shift-bar.tsx`) and, since the table map
  isn't nested under the shell yet, directly to the table map's own header
  too, so the screen is reachable from both main-loop entry points per
  EXPERIENCE.md's IA. Self-authored contract (`GET
  /pos/v1/outlets/:outletId/orders`) - restiq-backend#53 had no branch yet
  (confirmed via `git ls-remote` against the real remote) - flagged for
  reconciliation once it lands. See
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)'s
  CAP-5 section. 22 new tests, 556/556 passing repo-wide; lint/typecheck/
  build clean. Issue AusPosRest/restiq-web#47.

- **2026-08-25** - POS Cashier & Waiter story 4 (CAP-3 order taking with
  modifiers/variants), web-only build (`restiq-web`, branch
  `feature/46-order-taking-modifiers`, closes #46): the real P3 Order Taking
  screen (`src/app/pos/orders/[orderId]/order-taking-view.tsx`), replacing
  story 3's `order-stub.tsx` placeholder in place, same route. Category-tab
  + search item grid (`POSItemTile`, 86'd items shown disabled not hidden);
  tapping an item with a variant or a modifier group opens P4's
  `ModifierSheet` (chip groups, a visible "Required - choose N"/"Optional -
  up to N" badge, confirm disabled - never hidden - until every required
  group and any variant is satisfied); an item with neither adds straight to
  the order, no sheet. A running `OrderPanel` (line items, qty +/-/remove,
  "Added by {staff}" per line, running total) updates live as lines are
  added. `restiq-backend#52` (this story's own backend) has no branch yet -
  confirmed against the real GitHub `dev` tree via `gh api` (not the local
  checkout, which was 6 commits stale and missing `src/pos` entirely on
  disk): `Order` is genuinely base-fields-only, no `OrderLine`, no `/lines`
  or `/menu` endpoint anywhere - so this story's menu-read/order-line
  contract in `order-taking-state.ts`/`api.ts` is self-authored, same
  discipline as story 3's table-map contract. Also noted, but out of this
  story's scope to fix: `restiq-backend#46` (story 3's own backend) has since
  landed and its real `Order`/table-map shape differs from
  `table-map-state.ts`'s existing self-authored guess - flagged in
  `wiki/features/pos-cashier-waiter.md`'s Integration points for whoever
  reconciles CAP-2 next. 45 new tests (28 pure-logic, 7 `ModifierSheet`
  component, 10 screen integration), 573/573 passing repo-wide;
  lint/typecheck/build clean. No live backend reachable for CAP-3
  specifically, so verification is entirely the stubbed-fetch suite above,
  same posture as every other POS story built ahead of its own backend. See
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)
  for the full writeup.

- **2026-08-25** - POS Cashier & Waiter story 5 (CAP-4 group ordering -
  seats and covers), web-only build (`restiq-web`, branch
  `feature/52-group-ordering`, closes #52): extends story 4's order-taking
  screen and panel in place, not a separate route - EXPERIENCE.md's IA calls
  this "optional seat-splitting, reached from the order panel's 'Split by
  seat' action". `OrderPanel` gains a "Split by seat" toggle that reveals a
  per-line seat stepper (reusing the existing quantity stepper's Minus/Plus
  pattern) and a new "Send to kitchen" footer action - this action didn't
  exist in the UI before this story. "Send to kitchen" is disabled, never
  hidden, while any line lacks a seat number, with an inline message naming
  the fix at the point of the violation (EXPERIENCE.md's Component/State
  Patterns), mirroring the real backend's anticipated 400 for the same rule
  (SPEC CAP-4: "unassigned items block fire"). `restiq-backend#58` (this
  story's own backend, branch `feature/58-group-ordering`) had no branch or
  commits yet when this was built (`gh api .../branches`, `gh issue view 58`
  both confirming open/unstarted - a parallel agent was building it
  concurrently) - so `assignSeat`/`sendOrderToKitchen`
  (`src/app/pos/api.ts`) target the real, already-merged CAP-3 endpoints
  (`PATCH .../lines/:lineId`, `PATCH .../status`, both verified directly off
  restiq-backend's real `dev` tree, story 4's PR #57) while anticipating the
  request/response fields (`seatNumber`, `firedAt`) issue #58 hasn't added
  yet - must be reconciled once it lands. `OrderLineView.seatNumber`/
  `OrderView.firedAt` are both optional so story 4's already-shipped
  tests/call sites keep type-checking unchanged - existing order-taking
  behavior (menu browsing, adding items, qty +/-/remove) is unaffected. 16
  new tests (12 pure-logic in `order-taking-state.test.ts`, 4 screen
  integration in `order-taking-view.test.tsx`), 611/611 passing repo-wide;
  lint/typecheck/build clean. No live backend reachable, same posture as
  every other POS story built ahead of its own backend. See
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)
  for the full writeup.

- **2026-08-25** - POS Cashier & Waiter story 7 (CAP-6 QSR counter and token
  mode), web-only build (`restiq-web`, branch `feature/56-qsr-counter-token`,
  closes #56): the real P7 QSR Counter screen (`src/app/pos/counter/`,
  routed at `/pos/counter`) composes the real, already-merged order-taking
  grid (`PosItemTile`/`ModifierSheet`/`order-taking-state.ts`, story 4/#51)
  and the real, already-merged `BillSummary`/`TenderKeypad` (story 8/#53)
  into one continuous ring-up-and-settle screen, per SPEC CAP-6's success
  criterion - no separate table/order-detail navigation hop, and no separate
  `/settle` route the way dine-in orders use. A fresh `startCounterOrder()`
  call opens a table-less order and assigns it a sequential token number
  (new `OrderView.tokenNumber`, `api.ts`), shown via a new `TokenBadge`
  (DESIGN.md) throughout ring-up and settlement. `BillSummary` gained
  additive, opt-in qty-stepper/remove props (unused by story 8's own caller,
  which renders exactly as before) so the same line-item table serves both
  the read-only dine-in settle screen and this screen's still-editable
  counter order. Once the bill finalises, a "Start next order" action opens
  a brand-new counter order with the next token number, remounting the
  screen's state fresh rather than hand-resetting it - all still on
  `/pos/counter`, matching EXPERIENCE.md's "next customer is already at the
  counter" framing. `restiq-backend#62` ("QSR counter and token mode") had no
  branch or commits at build time (confirmed via `gh issue view`/`gh api
  .../branches`) - `startCounterOrder`'s contract is self-authored from
  SPEC.md and the P7 mock, documented in full in `api.ts`'s header, including
  why this story keeps building on restiq-web's own already-shipped
  self-authored `OrderView`/`BillView` shapes rather than the real backend's
  (substantially different) merged `dev` shapes discovered while researching
  this story - reconciling CAP-3/CAP-4/CAP-7 against those is flagged as a
  separate, much larger undertaking, out of this story's scope. Also added a
  reciprocal "Switch to Counter Mode"/"Switch to Table Mode" link pair
  between `/pos/table-map` and `/pos/counter`, since neither the login flow
  nor the post-login shell route by outlet capability yet (a pre-existing
  gap, not this story's to fix). 4 new integration tests (starting a counter
  order and showing its token, a retryable start failure, a full ring-up-
  through-finalize flow with no navigation, and starting the next order
  issuing a fresh token), 630/630 passing repo-wide; lint/typecheck/build
  clean. No live backend reachable for CAP-6, so verification is the stubbed-
  fetch suite above plus a local dev-server check that the screen renders and
  error-handles cleanly with no backend behind it, same posture as every
  other POS story built ahead of its own backend. See
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)
  for the full writeup.

- **2026-08-25** - POS Cashier & Waiter story 8 (CAP-7 bill & settle),
  web-only build (`restiq-web`, branch `feature/53-bill-and-settle`, closes
  #53): the real P8 Bill & Settle screen
  (`src/app/pos/orders/[orderId]/settle/`), reached from a new "Settle"
  button on the real, already-merged order-taking screen. `BillSummary`
  (left panel) renders line items, subtotal, an optional discount line,
  CGST/SGST tax lines, round-off, and grand total; `TenderKeypad` (right
  panel) reuses the already-merged shift `AmountKeypad` for cash/UPI tender
  entry, supports multiple/split tenders, and shows a running
  remaining-to-settle figure. A discount below a 10%
  (self-documented-judgment-call) threshold takes a plain reason field;
  at/above it, the same flow instead renders the real, already-merged
  `ManagerPinDialog` (story 9/#42) with discount-specific reason codes - not
  a second PIN dialog. Finalize is disabled until tenders exactly cover the
  grand total; once finalised, the whole mutation half of the screen (discount
  button, keypad, Finalize) stops rendering outright, replaced by a read-only
  "Bill finalised" panel - no edit path survives (AD-14). `restiq-backend#59`
  (this story's own backend) had no branch or commits at build time - unlike
  CAP-3, there was no real schema to read either, since the issue itself
  calls this a greenfield Bill/Tender build - so the whole bill contract
  (`GET/POST .../bill*`) plus the CGST/SGST 2.5%+2.5% tax computation is
  self-authored, documented in full in `settle/bill-state.ts`'s header. Also
  discovered and flagged (not fixed, out of this story's scope): the
  `docs/specs/spec-pos-cashier-waiter/` and
  `docs/ux/ux-pos-cashier-waiter-2026-08-25/` paths this whole wiki doc's
  header has cited since story 1 do not exist anywhere in the real
  `restiq-design` repo (checked every branch), and story 9's `ManagerPinDialog`
  landed without a `wiki/features/pos-cashier-waiter.md` section of its own -
  both spawned as separate follow-up tasks. 15 new tests (9 pure-logic, 6
  screen integration covering tax breakdown, multi-tender remaining-to-settle,
  finalize gating, both discount paths, and post-finalisation read-only
  state), 626/626 passing repo-wide (after merging story 5's
  concurrently-landed CAP-4 work); lint/typecheck/build clean. No live
  backend reachable for CAP-7, so verification is entirely the stubbed-fetch
  suite above, same posture as every other POS story built ahead of its own
  backend. See
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)
  for the full writeup.

- **2026-08-25** - POS Cashier & Waiter story 10 (CAP-9 refunds and
  adjustments), web-only build (`restiq-web`, branch
  `feature/57-refunds-adjustments`, closes #57): the real P10 Refund &
  Adjustments screen (`src/app/pos/orders/[orderId]/refund/`), reached from a
  new "Refund…" button on the real, already-merged bill-settle screen's
  post-finalisation panel (story 8). Reuses two real, already-merged pieces
  outright rather than rebuilding either: `BillSummary` (story 8) renders the
  original, finalised bill read-only and unmodified (it already hides its
  discount affordance once `status: "finalised"`, so nothing new needed
  wiring there), and `ManagerPinDialog` (story 9/#42) gates the one and only
  path to submitting a refund - refund has no below-threshold exception
  (CAP-8 always gates it), so the mandatory reason code comes solely from the
  dialog's own reason-code select, with no plain-reason fallback the way
  CAP-7's discount has. A new `RefundConfigPanel` lets staff check items and
  adjust refund quantity (clamped to the original line's quantity) with a
  live-computed subtotal/tax-reversal/total, matching the P10 mock's own
  numbers exactly (2 x Butter Naan @ ₹60 -> ₹126 total at the same 5%
  combined CGST+SGST rate CAP-7 established). On approval, a new
  `CreditNoteResult` screen replaces the whole refund UI wholesale - the
  original bill is never re-rendered as "edited" because it was never
  written to in the first place (AD-14/CAP-9 insert-only design).
  `restiq-backend#63` (this story's own backend) had no branch or commits at
  build time (`gh api .../branches` against `AusPosRest/restiq-backend`
  checked - a parallel agent was building it concurrently, not yet pushed);
  unlike CAP-7's story, this story's `docs/specs/spec-pos-cashier-waiter/`
  SPEC.md and screens.md *were* reachable from the sibling `restiq-design`
  repo this time, so the contract and design basis is doubly grounded (SPEC
  CAP-9 + the real P10 mock), self-authored and documented in full in
  `refund-state.ts`'s and `api.ts`'s file headers. 16 new tests (10
  pure-logic in `refund-state.test.ts`, 6 screen integration in
  `refund-view.test.tsx` covering partial-selection totals, the manager-PIN
  gate blocking submission until both PIN and reason are present, a rejected
  PIN leaving the config panel untouched, a successful refund showing the
  credit note with the original bill never re-fetched or mutated, and a
  non-finalised bill showing no refund controls), 642/642 passing repo-wide;
  lint/typecheck/build clean. No live backend reachable for CAP-9, so
  verification is entirely the stubbed-fetch suite above, same posture as
  every other POS story built ahead of its own backend. See
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)
  for the full writeup.

- **2026-08-29** - QR Self-Order story 1: guest welcome and session PIN
  screens (CAP-1). New fifth auth realm `/qr` (`aud: guest`, `guest_session`
  httpOnly cookie, `src/lib/guest-session.ts`'s `decideGuestRoute` wired into
  `src/proxy.ts`) - the first RESTIQ realm whose principals aren't staff.
  Table-QR entry URL `/qr/t/[outletId]/[tableId]` resolves the `qr_ordering`
  capability gate and session-open status server-side before rendering
  anything, so a disabled outlet always gets the warm "please order with our
  staff" page (`unavailable-view.tsx`), never the menu. Q1 Welcome + Q2
  Session PIN ship as one client component (`welcome-flow.tsx`) with a
  single mode picked by live session state - name+phone "Start ordering"
  (auto-proceeding straight to a large shareable PIN, no ceremony) when no
  session is open, or name + 4-digit auto-submitting keypad "Join your
  table" when one is - plain inline errors on a wrong PIN, WCAG 2.1 AA
  basics (labeled fields, focus rings, `aria-live` convergence region).
  `src/app/qr/auth/{start,join}/route.ts` and `src/app/qr/api/[...path]/route.ts`
  mirror the POS realm's auth-exchange and pass-through patterns. Backend
  counterpart (issue #68/`feature/68-guest-session`) had no reachable branch
  at build time and this worktree has no access to the `restiq-backend`
  checkout, so the `/guest/v1/*` contract is built against
  `spec-qr-self-order/SPEC.md` alone and flagged NOT YET RECONCILED - see
  [wiki/features/qr-self-order.md](../features/qr-self-order.md)'s
  "Backend contract" section for the exact assumed shapes and the
  reconciliation action for the next Q-screen story. 39 new tests (route
  handlers, `decideGuestRoute`, pure flow-state helpers, `fetchTableStatus`,
  the server-rendered entry page's capability/not-found branches, and the
  `WelcomeFlow` component covering start-lands-on-PIN, join
  success/wrong-PIN, and a11y basics), 685/685 passing repo-wide;
  lint/typecheck/build clean. Issue AusPosRest/restiq-web#64.

- **2026-08-29** - QR Self-Order CAP-1: reconciled against the real, merged guest
  backend contract (restiq-backend PR #69). The biggest guess was wrong: there is no
  per-table session-status endpoint, only a per-outlet `GET /guest/v1/outlets/:id/
  availability` gate check - `table-status.ts` deleted, replaced with `availability.ts`.
  `welcome-flow.tsx`/`welcome-flow-state.ts` now show both "Start ordering" and "Join
  your table" affordances up front and flip modes reactively from real error codes
  (start 409 `session_already_open` -> join mode; join 404 `no_open_session` -> start
  mode), each with an explicit test. Fixed real status/code mismatches throughout
  (`types.ts`, routes, tests): wrong PIN is 403 `invalid_pin` not 401, join lockout is
  429 `locked_out` (5/30s), capability gate is `qr_ordering_disabled` not
  `capability_disabled`, `TableSessionView` matches the real richer shape. Confirmed
  permanent gap: the real contract has no outlet-name/table-label lookup pre-session, so
  the welcome screen's header and `unavailable-view.tsx`'s outlet name are gone, not
  retrofitted. Live-verified against restiq-backend's `dev` branch running locally
  (Postgres `restiq_demo`) - start, the real 409->join flip, wrong-PIN 403, successful
  join, the real 404->start flip, and the qr_ordering-disabled unavailable page all
  exercised through the browser against genuine backend responses, not mocks. See
  [wiki/features/qr-self-order.md](../features/qr-self-order.md)'s "Reconciliation"
  section for the full writeup. 6 new/changed test files, 692/692 passing repo-wide;
  lint/typecheck/build clean. PR AusPosRest/restiq-web#65 (issue #64).

- **2026-08-29** - Kitchen Display (KDS) story 2: `/kds` shell and K1 station
  queue (CAP-2). New sixth surface that reuses the `pos` auth realm verbatim
  (`src/proxy.ts` routes `/kds/:path*` through the same `decidePosRoute` as
  `/pos`, redirecting to the existing `/pos/login?next=/kds/...`;
  `sanitizePosNextPath` widened to accept `/kds`), plus
  `/kds/api/[...path]` passing through to the real, merged
  `/kitchen/v1/*` (restiq-backend PR #70, issue #67 - read directly, not
  guessed). Station picker persisted per browser (`localStorage`), a quiet
  shared header (`KdsHeader`) with Station/Expo/Bumped/All-Day nav (the
  latter three are real routes rendering `ComingSoon` placeholders for
  stories 3-5), and K1: oldest-left `TicketCard` columns on a ~5s poll,
  client-computed ageing colors (blue/yellow/red) that flip between polls,
  ADD-ON section separation, struck-through red VOID lines, a real-data
  RECALLED banner, and single-tap Bump/Recall/Refire with a per-ticket
  pending lock and one automatic retry on failure. Stale board stays on
  screen through poll failures with a "Reconnecting - last updated Xs ago"
  notice. See [wiki/features/kitchen-display.md](../features/kitchen-display.md)
  for the full shell/poll/API conventions established for K2-K4, and its Key
  decisions for the documented gaps (no second ageing threshold field in the
  real schema, no server-attribution or per-ADD-ON-batch fired time in the
  real `TicketView`, no live-backend run available in this build's
  environment). 6 new test files (pure ageing/grouping/sort logic, the
  station-picker persistence flow, the API pass-through route, and a
  fake-timer integration suite covering oldest-left rendering, ageing
  threshold crossings, ADD-ON/void rendering, bump/recall/refire wiring, and
  poll-failure stale-board behavior), 737/737 passing repo-wide;
  lint/typecheck/build clean. PR AusPosRest/restiq-web#69 (issue #66).

- **2026-08-29** - Kitchen Display story 3: bumped view and recall (CAP-4).
  `/kds/bumped` (`src/app/kds/(shell)/bumped/`) replaces the shell story's
  `ComingSoon` placeholder: bumped tickets newest-bumped-first (the real,
  merged `GET /kitchen/v1/outlets/:outletId/bumped` already returns
  `bumpedAt desc` - a defensive client re-sort, same precedent as K1's
  oldest-first), rendered through the same `TicketCard` K1 established (one
  new optional `recallTimes` prop renders a "Recalled Nx - <times>" strip
  from the real `recallHistory` the endpoint returns, K1's own rendering
  untouched), and single-tap recall with no confirmation via K1's existing
  `useTicketActions`. Same ~5s poll, stale-on-failure shape as K1. See
  [wiki/features/kitchen-display.md](../features/kitchen-display.md) for the
  full decision log (ordering, recall-history rendering vs the DESIGN.md
  mock's unavailable per-cook attribution, why the elapsed clock and RECALLED
  banner stay as-is). 3 new test files (pure sort/format logic, a
  fake-timer integration suite covering newest-first rendering, recall
  history, single-tap recall with the ticket dropping off the list on the
  next poll, and poll-failure stale-board behavior), 746/746 passing
  repo-wide; lint/typecheck/build clean. PR AusPosRest/restiq-web#74 (issue
  #71).
- **2026-08-29** - Kitchen Display (KDS) story 3: K2 Expo view (CAP-3).
  Replaces `/kds/expo`'s `ComingSoon` placeholder with the real screen,
  reusing K1's shell/poll/state-split conventions verbatim (`KdsHeader`,
  `KdsOutletProvider`, `use-kds-load.ts`'s station lookup, K1's `ageingLevel`/
  `formatElapsed`/`orderTypeLabel`/`ticketDisplayNumber`) rather than
  re-implementing them. New `expoBoard()` in `src/app/kds/api.ts`
  (`GET /kitchen/v1/outlets/:outletId/expo`, `ExpoOrderView`/
  `ExpoStationEntryView` - shapes read directly from restiq-backend's
  already-merged `src/kitchen/tickets.dtos.ts`, not guessed) and a
  `use-expo-board.ts` poll hook copying K1's stale-on-failure shape. Pure
  consolidation logic lives in `(shell)/expo/expo-state.ts`: `rollUpItems`
  (quantity-summed per-station item list, voided lines dropped),
  `readyProgress` ("X of Y ready" from the real per-station `ready` flag -
  no per-item ready state exists in the API), `oldestUnbumpedTicket` (drives
  each order row's own ageing clock, client-computed like K1), and
  `buildWaitingOnEntries` (flattens every order's authoritative `waitingOn`
  lines into panel rows, station/table/firedAt context looked up from the
  same order's station tickets). `ExpoOrderRow` renders per-station
  readiness chips (green + the word "Ready" once every ticket at that
  station is bumped, "Cooking" otherwise - color never stands alone) and the
  item roll-up; `WaitingOnPanel` lists exactly the not-yet-bumped,
  non-voided items, oldest-first, each with its own ageing-colored elapsed
  clock. No "Serve all" action was built - the real API has no such
  endpoint (CAP-3 is a read-only consolidation view; bump/recall stay
  station-scoped actions on K1), a documented simplification against
  DESIGN.md's richer mockup rather than a missed requirement. See
  [wiki/features/kitchen-display.md](../features/kitchen-display.md) for
  the updated CAP-3 entry and key decisions. 2 new test files (pure
  roll-up/progress/ageing/sort/waiting-on logic, and a fake-timer
  integration suite covering two-station consolidation, the Waiting-On
  panel, a readiness chip flipping Cooking->Ready on bump, an order going
  fully Ready, and poll-failure stale-board behavior), 762/762 passing
  repo-wide (after rebasing onto sibling story #72's K4 all-day-summary
  merge); lint/typecheck/build clean. No live-backend run available in this
  build's environment (same documented gap as K1). PR
  AusPosRest/restiq-web#75 (issue #70).
- **2026-08-29** - QR Self-Order CAP-2 (Menu browse and item detail): built
  `src/app/qr/menu/` (`/qr/menu`, Q3 category tabs/search + item cards) and
  `src/app/qr/menu/[itemId]/` (`/qr/menu/[itemId]`, Q4 variant chips, modifier groups
  with visible min/max badges, qty stepper, sticky "Add to Cart") against the real,
  merged backend contract
  (`GET /guest/v1/menu`, `GET /guest/v1/menu/items/:id`, `POST /guest/v1/cart/lines` -
  restiq-backend PRs #73/#74, read directly). An unavailable item stays visible,
  desaturated, and labeled "Unavailable today" but is never clickable/addable, matching
  the real `item_unavailable` server rule; a modifier selection violating min/max is
  blocked client-side by the same gate the server enforces
  (`modifier_selection_invalid`). Added a shared `src/app/qr/cart-summary.ts`
  (`useCartSummary`/`summarizeCart`, polling the real `GET /guest/v1/cart` every 5s) and
  `cart-pill.tsx` for the floating CartPill - a real count/total, not a fabricated stub,
  explicitly left for issue #68's concurrent Table Order screen to adopt rather than
  re-derive. Added a shared `session-ended-view.tsx` for the 410 `session_closed` case
  every CAP-2 fetch can hit. Rebased to the corrected flat QR convention: post-session
  screens live under `/qr` and use `decideGuestRoute`'s existing flat session gate,
  while the table entry regex stays end-anchored so nested `/qr/t/...` paths cannot
  bypass authentication. Honest about the schema gap: no photos, no
  bilingual names, no veg/non-veg marker, no ratings/bestseller badge, no dish
  description - all omitted, none fabricated (initial-letter tile stands in for a
  photo). 46 new tests; 738/738 passing repo-wide; lint/typecheck/build clean. PR
  AusPosRest/restiq-web#77 (issue #67).
- **2026-08-27** - POS table map and order taking, reconciled against the
  real backend (CAP-2/CAP-3, restiq-web#61 / restiq-backend#66, closes the
  spec-2-3-2-4 bugfix): table map 404'd (wrong, non-outlet-scoped URL) and
  `GET /pos/v1/menu` - the endpoint order-taking's grid has depended on since
  it was first built - never existed server-side at all, so staff couldn't
  open a table, start an order, or add a single item. Finished/verified the
  already-drafted `restiq-backend` menu module
  (`src/pos/menu/{menu.controller,menu.service,menu.dtos}.ts`,
  `test/pos-menu.e2e-spec.ts`, 8 new e2e tests; fixed one real bug the test
  run surfaced - an item/variant with no resolvable price was returned
  instead of dropped) and reconciled both `table-map-state.ts` and
  `order-taking-state.ts` against the real, merged `orders.dtos.ts` contract,
  same pattern already applied for open-orders (#60): a pure `toXEntry`-style
  mapping function per screen (`toTableMapEntry`, `toOrderView`/
  `toOrderLineView`) isolates the real flat/raw-id wire shape from the UI,
  `computeUnitTotalMinor` reused (not re-derived) for `lineTotalMinor`, and
  unresolvable names fall back to the raw id (or "You" via an
  ownership check) rather than a fabricated value. Dropped UI the real
  backend has no data for outright rather than faking it: table-map's
  `needs_bill` status and per-table elapsed time, order-taking's `firedAt`
  (replaced by the real `Order.status`) and `specialInstructions` on the read
  side (the write-side capture is left in place only because CAP-6's
  `counter-view.tsx`, out of scope here, shares the same input type). Fixed
  `startOrder`/`transferOrder` (`api.ts`) to hit the real outlet/table-scoped
  routes and send the now-required `newOwnerStaffId`. 21 web files touched,
  9 new/rewritten test files; 661/661 web tests and 388/388 backend e2e
  tests passing, tsc/lint clean in both repos. See
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)'s
  CAP-2/CAP-3 sections for the full reconciliation writeup.

- **2026-09-09** - "Print bill" before payment (issue #160). A new "Print
  bill" outline link sits next to the Charge/Finalise button in
  `counter-view.tsx`'s and `bill-settle-view.tsx`'s open-bill footer (both
  now a single `flex gap-2` row so the tender column's height doesn't grow),
  opening `/pos/bills/${bill.id}/invoice` in a new tab
  (`target="_blank" rel="noopener"`) while the bill is still open - built
  against the real, parallel `GET /pos/v1/bills/:id/invoice` contract change
  that now returns 200 for an open bill (`status: "open"`,
  `invoiceNumber: null`, `title: "Bill"`, `tenders`/`creditNotes` empty)
  instead of 409 `not_finalized`. `bill-invoice-view.tsx` reuses the same
  page for both cases: an "Unpaid" badge next to the title and no invoice
  number when `status === "open"` - the payments section already stays
  hidden on its own since `tenders` is empty, no extra logic needed. Tests:
  an href/target/rel assertion added to `counter-view.test.tsx`'s existing
  ring-up-and-settle flow, one new `bill-settle-view.test.tsx` test for the
  same link, and two new `bill-invoice-view.test.tsx` cases (open-bill Unpaid
  badge/omitted invoice number/payments section, and a finalized-bill
  control case confirming neither shows). 1134/1134 web tests passing,
  lint/typecheck/build clean. See
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)'s
  printable tax invoice section for the full writeup.
- **2026-09-09** - Floor plan QR sheet: ZIP of PNGs + customisable template
  (issue #175). "Download QR sheet" now produces `<outlet>-qr-codes.zip` with
  one 1024px PNG per table (heading/label/instruction rendered under the
  code) plus the HTML sheet; a "Customise sheet" dialog sets heading,
  instruction, per-card fields and card size, stored per outlet in
  localStorage and applied to print, HTML and PNG output. `jszip` added
  (lazy-imported). Tests: template load/save/defaults, ZIP entries per
  table, dialog round-trip, print sheet toggles. See
  [wiki/features/tenant-admin.md](../features/tenant-admin.md) CAP-5.
- **2026-09-09** - Payments W1: architecture, ADRs, task plan, client state
  modules (epic #177). Designed the real-rails payments slice the spine had
  deferred: `wiki/features/payments.md` (capabilities CAP-P1..P6, target
  architecture, Prisma additions for `payment_provider_configs` /
  `payment_intents` / `payment_events` / `payment_refunds` /
  `payment_exceptions` plus `tenders.payment_intent_id` and
  `risk_acknowledged`, the `PaymentProvider` interface with
  `SimulatedProvider` and `RazorpayProvider`, the intent lifecycle, every
  guest/pos/admin/webhook contract, flows, failure modes, testing, rollout),
  `docs/DECISIONS.md` ADR-001..012, `docs/KNOWN_ISSUES.md`,
  `docs/CHANGELOG.md`, and the phased plan in `wiki/tasks/planned.md`
  (backend epic restiq-backend#129 mirrors it). Code: five framework-free
  state modules with 51 unit tests - `src/lib/payment-intent.ts` (shared
  status machine, monotonic `mergeIntentPoll`, 2 s → 5 s poll cadence,
  countdown), `pos/…/settle/electronic-tender-state.ts` (captured electronic
  sum, remaining-to-tender, `canFinalizeWithElectronic`, FR-52 manual-UPI
  risk ack), `qr/checkout/payment-rail-state.ts` (UPI-first options, app
  deep links, share phase, intent handoff),
  `admin/(shell)/settings/payment-settings-state.ts` (write-only secrets,
  key-prefix-vs-mode rule), `admin/(shell)/reports/reconciliation-state.ts`
  (severity, queue order, resolution rule). Every module header is marked
  PROVISIONAL with the backend file it must be reconciled against. No UI
  change; screens land in W2-W6 after their backend stories merge.
- **2026-09-09** - Simulated card terminal device (issue #188 web /
  restiq-backend#130) - the first screen-level slice of the payments epic
  (#177). `terminal` device type in Tenant Admin, ops, enrolment and the
  landing page; `/pos/terminal` polls the outlet's pending payment intents
  and its Approve / Decline post the simulated provider's outcome; settle
  and counter gain a **Card terminal** tender method (`tender-keypad.tsx` →
  `use-terminal-intent.ts` → `terminal-intent-panel.tsx`) whose tender
  arrives from the server on approval and counts through
  `electronic-tender-state.ts`'s `canFinalizeWithElectronic`; a bill fully
  covered by the terminal finalises with no cashier tender.
  `BillTenderMethod` widened to the full `TenderMethod`, `PendingTender`
  narrowed to `PostableTenderMethod`. Tests: `terminal-screen.test.tsx`,
  one flow each on settle and counter, device-type cases. See
  [wiki/features/pos-cashier-waiter.md](../features/pos-cashier-waiter.md)
  (Simulated card terminal) and [wiki/features/payments.md](../features/payments.md).
- **2026-09-12** - Scan-to-enrol QR (issue #200). The owner Devices code
  chip shows a QR of `/device?code=XXX-XXX` while the code is live;
  `/device` prefills the code from `?code=`; `continueTargetFor` now takes
  the device and routes POS / printer / terminal through the tenant-bound
  PIN pad (`?device=&tenant=`, #150). Tests: `code-chip.test.tsx`,
  `device-screen.test.tsx`, `device-state.test.ts`. See
  [wiki/features/tenant-admin.md](../features/tenant-admin.md) (CAP-6).
- **2026-09-12** - Device QR follow-up (issue #202). Enrol URL wraps
  (`break-all`) instead of stretching the Enrol drawer's grid past the
  viewport; each enrolled Devices row with an "Open …" link gets a QR button
  and dialog encoding that link. Tests: `devices-table.test.tsx`.
- **2026-09-12** - Staff Reset PIN (issue #204). Active-PIN rows get
  `staff-reset-pin-<id>`, which calls the existing issue flow (backend
  `issuePin` already supersedes an active PIN) and shows the new PIN once in
  `pin-chip.tsx`. PINs stay argon2-hashed; no reveal of an existing PIN.
  Tests: `staff-table.test.tsx`.
- **2026-09-12** - POS table map mobile header (issue #206).
  `table-map.tsx` header and actions `flex-wrap`, labels `whitespace-nowrap`,
  "Signed in as" full-width below `sm`, page padding `p-4 sm:p-6`. Layout
  only; no test change.
- **2026-09-12** - Device topology (issue #210, backend restiq-backend#134 /
  #136). Owner Devices page gains `topology.tsx` (POS → linked printer /
  card terminal, shared group, other devices, live status dots, "Linked to"
  select via `setDevicePairing`) with a 30 s device refresh; POS tabs keep
  their own device id per tab (`getTabDeviceId`), send it with print jobs
  and card payments, poll with `?deviceId=`, and heartbeat every 30 s
  (`pos/device-heartbeat.tsx`). Tests: `topology.test.tsx`,
  `devices-state.test.ts` (`connectionState`), `terminal-binding.test.ts`.
- **2026-09-09** - KDS: plain-language tab names (issue #184). The header
  tabs now read Cook / Serve / Done / Counts instead of Station / Expo /
  Bumped / All-Day, and each `TAB_SUBTITLES` line leads with the kitchen
  term it replaced ("Station queue — …", "Expo — …", "Bumped tickets — …",
  "All-day summary — …") so trained staff still recognise the view. One-file
  copy change in `kds-header.tsx`; routes, `KdsMode` values and test ids
  unchanged; the four screen tests' subtitle assertions updated. See
  [wiki/features/kitchen-display.md](../features/kitchen-display.md).
- **2026-09-12** - Owner Devices: Remove a device with confirm-and-reason
  (issue #215). Per-row `device-remove-<id>` on enrolled devices →
  `ConfirmReasonDialog` → `revokeDevice` (restiq-backend#140's owner-scoped
  revoke); the row flips to Revoked in place, linked peripherals fall back
  to shared, success/error toasts. Tests on the table and the screen flow.
  See [wiki/features/tenant-admin.md](../features/tenant-admin.md)
  (Remove a device).
- **2026-09-29 - Windows app printer + drawer (#292).** `src/lib/desktop.ts`
  wraps the restiq-desktop bridge (`window.restiqDesktop`): invoice Print
  uses `printPage()` (silent print in the app, `window.print()` elsewhere),
  and both finalise paths call `openDrawerForTenders()` when a cash tender
  was taken. Tests: `src/lib/desktop.test.ts`.
- **2026-10-07 - Set up an outlet from its type, remove stations (D2).** On the
  floor-plan page an outlet with no stations shows "Set up for my outlet type"
  (`stations-starter-setup`), which builds the type's stations, tables and
  switches and reloads the plan; each station row has Remove with a confirm step.
  Tests: `stations-panel.test.tsx`.
- **2026-10-07 - Owner forgot and reset password pages (#300).** "Forgot your
  password?" on the owner sign-in; `/admin/forgot-password` always confirms the same
  way; `/admin/reset-password?token=` checks the new password, handles an expired,
  used or missing link with a way to ask again, and sends the owner to sign in with a
  notice. Tests: forgot-password-form, reset-password-form, login-form, admin-session.
- **2026-10-07 - Tenant subdomain addressing, web half (#302, D14).** Every API
  proxy (owner, POS, kitchen, guest) forwards the visitor's address in
  `X-Restiq-Tenant-Host` with the proxy secret, so the API refuses a token for a
  different restaurant. POS sign-in finds its restaurant from the address when there
  is no terminal binding and no `POS_TENANT_ID`. The owner and POS sign-in pages name
  the restaurant at its own address (`GET /public/v1/tenant`). The ops new-tenant
  wizard has an optional Subdomain field that checks availability on blur and sends
  `slug` at the top level of the submit. Tests: tenant-by-host, tenant-host-headers,
  login-form, POS login route, wizard-state, wizard.
- **2026-10-09 - POS mode toggle (#335).** Shared `PosHeader` + `ModeToggle` (pos/components/pos-header.tsx)
  replaces the counter's and table map's switch links; testids pos-mode-counter,
  pos-mode-tables. Tests: mode-toggle.
- **2026-10-09 - Item drawer closing and directory flicker (#333).** Inline
  drawer edits (variants, photo) call onSaved, which the menu page used to
  close the drawer on; the drawer now closes itself only after the main Save.
  The product directory keeps its last results visible while a new search
  loads. Tests: item-drawer, directory-dialog.
- **2026-10-09 - Owner console walkthrough bugs (#330).** Add Item requires a
  price and posts it through the same client the price-change dialog uses
  (base price, dine-in, reason "Initial price") right after the item is
  created. The Menu list's category counts now adjust on create and on a
  category move, and a price change updates the list row instead of waiting
  for a reload. The ops invite link's "No email is sent in this prototype"
  line is replaced with copy that matches the mail simulator actually
  sending it. Tests: item-drawer, menu-management.
- **2026-10-07 - API address at run time, standalone build (#304).** `src/lib/api-url.ts`
  reads `RESTIQ_API_URL` at call time, falling back to `NEXT_PUBLIC_API_URL` (which Next
  inlines at build time). All server-side reads use it (25 after merging main). `RESTIQ_STANDALONE=1` sets
  `output: "standalone"` so the Windows hub till (offline sync design) can start the
  built app with plain Node against its local POS service. Tests: api-url, POS API route.
