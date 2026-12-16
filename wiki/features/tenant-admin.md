# Tenant Admin (Owner Web Console) - web

Frontend for the `/admin` realm (AD-10): the owner-facing console that
follows Platform Console. See `restiq-design/docs/specs/spec-tenant-admin/SPEC.md`
for the full capability set (CAP-1..10) and `restiq-design/docs/ux/ux-tenant-admin-2026-08-24/`
for the design system; this doc tracks what's actually built here, story by
story. Backend counterpart: `restiq-backend/wiki/features/tenant-admin.md`.

## CAP-1 - Owner invite & account setup

- **Intent:** an invited owner opens their invite link, sets a password, and
  lands in the go-live checklist with no extra login step; an expired or
  already-used invite is rejected with a clear message and no dead end.
- **Built:** `/admin/invite/[token]` (`src/app/admin/invite/[token]/page.tsx`,
  `accept-invite-form.tsx`) - password + confirm password, client-side
  validated (10+ characters, must match) before ever calling the API. Submits
  to `src/app/admin/auth/accept-invite/route.ts`, which forwards
  `{ token, password }` to the backend, and on success stores the returned
  JWT in an httpOnly `admin_session` cookie and the browser is redirected to
  `/admin/onboarding`. An `invite_invalid` / `invite_expired` /
  `invite_already_used` error (matched by the `invite` substring in the error
  code, not by status code, since the backend uses 400 and 409 for different
  cases) replaces the form with a "no dead end" message and a contact-support
  link, never a bare error.
- There is no invite-lookup endpoint in the API contract, so this screen
  doesn't try to greet the owner by name or business - it stays generic
  until CAP-1 grows one.

- **Returning-owner sign-in (issue #144, restiq-backend#118):**
  `/admin/login` now mirrors the ops email/password form, including the
  session-expired banner. `POST /admin/auth/login` forwards `{ email, password }`
  to `/admin/v1/auth/login`, stores `token` in the httpOnly `admin_session`
  cookie with the shared admin lifetime, and returns only `{ owner }`.
  The route is public in `decideAdminRoute`; successful sign-in uses
  `sanitizeAdminNextPath` for `?next=` or returns to `/admin`. Bad credentials
  (401) and ambiguous owners (409) show generic credential copy; lockout
  (429) asks the owner to try again later. The invite-link reminder remains
  below the form. The shell sidebar posts to `/admin/auth/logout`, which
  clears the cookie and redirects to `/admin/login` with 303. No backend
  logout endpoint is assumed. The landing card includes the copyable Bay Leaf
  demo email/password documented in `wiki/testing-credentials.md`.
  Contract assumed exactly as supplied for backend #118, landing in parallel;
  verification uses mocked backend responses, not a live backend.

## CAP-2 - Go-Live Checklist

- **Intent:** a new tenant sees per-step completion for outlet details, floor
  plan, menu import, devices and staff, with a progress ring, and can go live
  once every step is done; state survives a reload mid-flow.
- **Built:** `/admin/onboarding` (`src/app/admin/onboarding/page.tsx` wraps
  `src/app/admin/go-live-checklist.tsx`) - fetches `GET /admin/api/checklist`
  fresh on every mount (nothing is cached client-side, so a reload always
  shows the backend's current state), renders a progress ring (`N/5`) and one
  row per step. `outlet_details` has no dedicated screen yet, so its row gets
  a "Mark as complete" button that calls `PATCH /admin/api/checklist/outlet_details`
  directly; the other four steps link to their future routes
  (`/admin/menu/import`, `/admin/floor-plan`, `/admin/devices`, `/admin/staff`)
  - all 404 today, which is expected until stories 2, 5, 6 and 7 land. The Go
  Live button is disabled with a reason naming the first incomplete step
  (`checklist-state.ts#goLiveMessage`, both as a persistently visible line and
  a native `title` tooltip - a hover-only tooltip would be invisible to
  keyboard users) and calls `POST /admin/api/checklist/go-live` once enabled;
  success replaces the card with a celebratory "You're live!" state, a 409
  shows which steps still block it.
- **Realm:** `src/proxy.ts` now branches on `/admin` alongside the existing
  `/ops` branch (unchanged) - `src/lib/admin-session.ts` decides routing the
  same way `src/lib/ops-session.ts` does for `/ops`, sharing the JWT-expiry
  check via `src/lib/session-token.ts`. Public without a session:
  `/admin/invite/:token`, `/admin/login`, `/admin/auth/login` and the
  `/admin/auth/accept-invite` route handler. `src/app/admin/api/[...path]/route.ts` mirrors the `/ops/api`
  pass-through (attaches the `admin_session` cookie's JWT as a bearer token)
  and additionally forwards `PATCH`, which `/ops/api` doesn't need.
- No sidebar shell yet - `/admin/onboarding` renders standalone, matching the
  design's T2 note that the shell arrives with a later story.

## CAP-3 - AI-assisted menu import

- **Intent:** an owner uploads a menu (spreadsheet, photo or PDF), reviews the
  drafted items with a confidence signal on anything the extraction wasn't
  sure about, edits inline, and nothing reaches the live menu until a single
  "Commit menu" action.
- **Built:** `/admin/menu/import` (`src/app/admin/menu/import/page.tsx` wraps
  `src/app/admin/menu-import.tsx`). A dropzone (click-to-browse and
  drag-and-drop, both keyboard-operable) validates the file extension
  client-side (`menu-import-state.ts#isAcceptedMenuFile`) against exactly the
  set the backend's `resolveSourceType` recognises - `.csv`, `.xlsx`, `.jpg`,
  `.jpeg`, `.png`, `.pdf` - before ever uploading, then POSTs multipart form
  data to `/admin/api/menu-import/upload`. The response is a draft (nothing
  live yet) rendered as a table: every field (item name, kitchen name,
  category, price) is inline-editable, and a confidence chip renders per
  field when its score is medium/low (a high-confidence field stays
  uncluttered) plus one always-visible overall chip per row - chips carry
  text, never color alone. Each row has a "reviewed" checkbox; "Commit menu"
  stays disabled until every row is checked. An edit applies to local state
  immediately (optimistic), fires `PATCH /admin/api/menu-import/:importId`,
  and reconciles with the backend's returned draft on success or rolls back
  with a toast on failure - the same optimistic-edit pattern EXPERIENCE.md
  specifies for routine content edits. "Commit menu" calls
  `POST /admin/api/menu-import/:importId/commit`; success replaces the screen
  with a celebratory state and a link back to `/admin/onboarding` (the
  backend marks the checklist's `menu_import` step complete as part of the
  same call, so the checklist reflects it on return - no separate write from
  here). A draft with zero extracted items shows an empty state with a
  restart action rather than a bare table.
- **From the Menu page (issue #239):** the header's **Import** button and the
  empty state's **Import menu** open the same `MenuImport` in a dialog over
  `/admin/menu` instead of navigating away. With `onCommitted(itemCount)` set,
  commit skips the onboarding success screen. The Menu page then closes the
  dialog, refetches items and categories (an import can create categories),
  and shows a success toast.
- **Photos and PDFs (issue #246):** the backend has no vision/OCR reader, and
  used to answer every image or PDF with the same 3 sample items. It now
  refuses them (422 `extraction_unavailable`), and `isAcceptedMenuFile` only
  takes `.csv` / `.xlsx`, with copy pointing at the sample spreadsheet.
- **Clashes on commit (issue #247):** commit checks the draft against live
  menu items and against itself first, and answers 409 `duplicate_items` with
  a message naming each item plus a `duplicates` list (id, name, category,
  reason). The table flags those rows, and every row has a Remove button
  (`PATCH ... { items: [], removeIds: [id] }`).
- **Deleting items (issue #248, CAP-4):** the item drawer's Delete (with a
  confirm step) calls `DELETE /admin/api/menu/items/:id`. The backend archives
  (`menu_items.archived_at`), so past bills keep the item; menu, POS, QR and
  kiosk reads skip archived items, and the name can be reused.
- **Unsaved edits (issue #543):** closing the item drawer (dark overlay, Esc
  or the X) after changing a field the Save button sends (name, kitchen ticket name,
  category, veg mark, description; on a new item also price, portions and tags) asks "Discard your
  changes?" with "Keep editing" / "Discard changes"; no question when nothing
  changed or after a save. Allergens and modifier groups on an existing item
  save on their own and say "Saved automatically". The same question comes up
  when switching a Settings tab or the outlet with unsaved Outlet, Branding or
  Tax Registration edits, and the browser's own "leave site?" warning shows on
  reload or tab close. All in `src/app/admin/(shell)/unsaved-changes.tsx`
  (`useUnsavedChanges`, `useConfirmLeave`, `DiscardChangesDialog`).
- **Small fixes (issue #552):** a cleared or invalid import price puts the stored price back with "Enter a price" (`menu-import-row-<id>-price-error`); a failed "Mark as done" on the setup checklist says so (`admin-checklist-step-error`, inline - that page has no toast); the Settings tab row scrolls sideways on a phone; the menu list lost its drag handle (rows cannot be reordered yet); the Enrol device "Device Type" label is linked to its select.
- **Multipart uploads through the proxy:** `src/app/admin/api/[...path]/route.ts`
  previously forced every non-GET request to `application/json` and read the
  body as text, which would have silently corrupted a binary file upload. It
  now detects a `multipart/form-data` content-type and forwards the original
  content-type (boundary included) with the raw `arrayBuffer()` body instead;
  JSON requests are unaffected. Covered by
  `src/app/admin/api/[...path]/route.test.ts`.

## CAP-4 - Menu management

- **Intent:** an owner manages categories, items, variants, modifier groups
  (min/max rules), combos, allergen/dietary tags, per-outlet availability and
  per-channel/scheduled prices, and item availability (the "Available" switch,
  on = on sale, off = sold out; #234 replaced the "86'd" slang), from one screen
  that keeps list context (item editor as a drawer, not a page nav); a price
  edit creates a new version rather than rewriting the old one.
- **Built:** `/admin/menu` (`src/app/admin/(shell)/menu/`) - the first screen
  to use the post-go-live app shell (`src/app/admin/(shell)/layout.tsx`:
  sidebar with Dashboard/Menu/Floor Plan/Devices/Staff/Reports/Settings,
  mirroring `/ops`'s `(shell)` route group; every destination but Menu is a
  `ComingSoon` placeholder for now). `menu-management.tsx` fetches items,
  categories, and the tenant-wide modifier-group/allergen/combo catalogs in
  parallel, renders a category sidebar (`category-sidebar.tsx`, T4a's
  "Tandoor" filter is this same list with a category selected, one route) and
  a `MenuTable` (`menu-table.tsx`) with a search box, both filtering
  client-side (`menu-state.ts#visibleItems`). Each row has an `EightySixToggle`
  (`eighty-six-toggle.tsx`) - optimistic, rollback-on-failure toast, no reason
  prompt (routine per SPEC). Clicking a row or "Add Item" opens `ItemDrawer`
  (`item-drawer.tsx`, Radix `Dialog` styled as a right-side panel): name,
  kitchen-ticket short name, category; a Variants section that adds/removes
  variants immediately (their own endpoints, not batched); Modifier Groups and
  Allergen tags as checkbox pickers against the tenant-wide catalogs (with an
  inline "create and attach" form for a new one) rather than per-item free
  text; a per-outlet availability override section. Combos moved out of the
  drawer to their own **Combos** tab beside Items (restiq-web#264,
  `combos-panel.tsx` + `combo-editor-state.ts`): a list (name, slot summary,
  category, on sale / off, price) and an editor drawer for the name, price,
  category, on sale, and slots (name, pick count, items with an optional
  extra charge each). Saving replaces the whole combo; Delete archives it. Modifier-group
  min/max validation (`menu-state.ts#validateModifierGroup`) surfaces a
  specific message per failure (missing name, no options yet, negative
  minimum, maximum below 1, maximum below minimum, maximum above the option
  count) both while creating a group and blocking its save. Price editing
  (`price-change-dialog.tsx` + `price-schedule-state.ts`) always shows the
  current price and a "Change price" action that opens a dialog offering
  "Effective today" or "Schedule for a date"; every price change requires a
  reason (price changes are one of the SPEC's named security-relevant
  actions) and is a separate, pessimistic call from the drawer's routine
  Save - it never overwrites the price fields in place.
- **No sidebar shell existed before this story** (`src/app/admin/layout.tsx`
  previously said so explicitly) - CAP-4 is where the design's IA first needs
  one (Menu is a real nav item), so this story adds
  `src/app/admin/(shell)/` rather than building a one-off header just for
  Menu. `/admin/menu/import` (CAP-3, prior story) is untouched and still
  lives outside the shell at its original route.
- **Sidebar, table and drawer scrolling (issue #266):** the `(shell)/layout.tsx`
  sidebar is now sticky and full height on every owner page, so
  the nav and Sign out stay put instead of scrolling away with the page.
  `MenuTable` scrolls inside a viewport-high panel (min 20rem) with a sticky
  column header, so the category list stays beside it - unchanged below `md`.
  `ItemDrawer` pins its header and its Delete / Save Changes footer and
  scrolls only the form, with an always-visible scrollbar (the new
  `.scrollbar-visible` utility in `src/app/globals.css`), matching the combo
  editor.

### Devices / Topology tabs (issue #212)

`devices.tsx`'s `DevicesEditor` now shows a `role="tablist"` strip under the
page header (`devices-tab-devices`, `devices-tab-topology`; same idiom as
/ops's Tenant Detail tabs, local state only, no URL param). **Devices** holds
the table, the enrolment-code chip / empty state and the printer config
panel; **Topology** holds the map from issue #210. Every piece of state
(device list, 30 s refresh, active code, dialog) lives in `DevicesEditor`
above the tabs, so switching never refetches or drops an active code, and a
link change made on Topology is already reflected in the table. "Enrol
device" stays in the header for both. Default tab: Devices. Test:
`devices.test.tsx` "switches between the Devices and Topology tabs".

## CAP-10 - Branding & capabilities

- **Intent:** an owner sets receipt/UI branding tokens (colors, font, corner
  radius, logo, receipt header/footer) with a live receipt preview that
  updates before saving, and toggles per-outlet capabilities (QR ordering,
  kiosk, token queue) that take effect without a redeploy; the shell's
  outlet switcher (built hidden in story 3, since no outlets endpoint
  existed) now shows real outlets.
- **Built:**
  - `/admin/settings` redirects to `/admin/settings/branding`
    (`src/app/admin/(shell)/settings/page.tsx`); a shared tab-strip layout
    (`settings-tabs.tsx`, mirroring the shell's own `SidebarNav` active-link
    idiom) switches between `/admin/settings/branding` and
    `/admin/settings/capabilities`.
  - **Branding** (`branding-editor.tsx`): a `BrandingForm` seeded once from
    the landed `GET /admin/v1/branding` response (no effect needed to mirror
    it into state - the loading/failed states gate the mount, so by the time
    the form exists the data is already there) with four color-token
    swatches (native `<input type="color">`, always emits a valid hex, plus
    a read-only hex label under each), a font `<select>`, a corner-radius
    `<input type="range">`, receipt header/footer `<textarea>`s, and a
    `ReceiptPreview` (`receipt-preview.tsx`) that re-renders from the same
    draft state on every keystroke - live, before Save. Save is a plain
    pessimistic button (disabled until the draft actually differs from the
    last-saved value) - branding isn't in the SPEC's named security-relevant
    list, so no reason prompt.
  - **Capabilities** (`capabilities-editor.tsx`): scoped by the same
    `useOutlets()` selection the rest of the shell's per-outlet screens use.
    A `key={selectedOutletId}` remount (not an effect) resets the toggle
    list's local optimistic-overlay state when the outlet changes. Each row
    is a `CapabilityToggle` (`capability-toggle.tsx`) - optimistic,
    rollback-on-failure toast, same shape as Menu's `EightySixToggle`, since
    capability toggles aren't security-relevant either. A tenant with zero
    outlets gets an informational empty state (no outlet-management screen
    exists anywhere in this build to link to, matching CAP-4's precedent for
    the same gap).
  - **Outlet switcher wiring**: `outlet-context.tsx` and `outlet-switcher.tsx`
    already called `fetchOutlets()` from story 3 (built ahead of the
    endpoint, hidden with zero outlets) - this story only needed to correct
    `OutletView`'s shape (see Key decisions) once the real endpoint's
    response was readable; the switcher itself required no logic changes.
- **data-testid** on every interactive element (`branding-color-*`,
  `branding-font`, `branding-corner-radius`, `branding-logo-input`,
  `branding-logo-url`, `branding-receipt-header/footer`, `branding-save`,
  `settings-tab-branding/capabilities`, `capability-toggle-*`); keyboard
  operable throughout (native form controls plus visible focus rings on
  every custom control); receipt preview carries `role="img"` with a
  descriptive `aria-label` since it's a live visual summary, not
  interactive content.
- **Platform Console counterpart (issue #108):** the ops console's Tenant
  Detail → Branding tab (`src/app/ops/(shell)/tenants/[id]/branding-tab.tsx`,
  state split into `branding-tab-state.ts`, AD-4 - it can't import this
  console's own `branding-editor.tsx`) used to be a raw JSON `{}` textarea;
  it now gets the same structured color/font/corner-radius/logo/receipt
  fields and a small live-preview tile. It is **not** wired to
  `/admin/v1/branding` like this console is - `PUT /ops/v1/tenants/:id/
  branding` (`directory.dtos.ts`'s `UpdateBrandingDto`, read directly) is a
  free-form `Record<string, string>` that the backend **replaces wholesale**
  rather than merging, accepts arbitrary extra keys beyond the 9 this form
  knows about, and requires every value - including `cornerRadiusPx` - to be
  a string. `buildBrandingPayload` starts from the tenant's current full
  token map and only overwrites the fields the operator actually changed, so
  an unrelated custom key set earlier is never silently dropped by the
  full-replace semantics; `cornerRadiusPx` is written back as a numeric
  string for the same reason. The save still goes through the ops realm's
  usual `ConfirmReasonDialog` (branding edits are audited there, unlike this
  console's routine-edit branding).

### Settings → Tax Registration (issue #140)

- **Intent:** an owner reviews their tenant's tax registration (GSTIN for
  India, ABN for Australia) and edits the parts that legitimately change
  after provisioning - the registration number itself, legal entity name,
  tax profile, FSSAI license, and composition-scheme flag - without ever
  being able to change which country or registration type the tenant is on.
- **Built:** a third Settings tab, `/admin/settings/tax-registration`
  (`tax-registration/page.tsx` wraps `tax-registration-editor.tsx`), added to
  `settings-tabs.tsx` alongside Branding/Capabilities
  (`settings-tab-tax-registration`). `TaxRegistrationEditor` follows
  `BrandingEditor`'s exact GET-then-PUT-merge shape: `useAdminLoad
  <TaxRegistrationView>("tax-registration")` gates loading/failed states, and
  a `TaxRegistrationForm` is seeded once from the landed
  `GET /admin/v1/tax-registration` response (`tax-registration-state.ts
  #normalizeTaxRegistration` flattens its nullable text fields to `""` for
  the controlled inputs). `country` and `registrationType` render as plain
  read-only text (`tax-registration-country`, `tax-registration-type`) -
  never inputs - with the registration-number field's own label switching
  between "GSTIN Number" and "ABN Number" based on `registrationType`
  (`registrationTypeLabel`). Save is a plain pessimistic button (disabled
  until dirty, and while the registration number is blank) that PUTs only
  the five patchable fields (`buildTaxRegistrationPatch` - blank optional
  text fields go back as `null`, never `""`) and replaces the draft with the
  full record PUT returns, same reconciliation as branding's Save.
- **409 conflict is a field-level error, not a toast.** A `registrationNumber`
  that collides with another tenant surfaces inline on that field
  (`tax-registration-number-conflict-error`, "Already used by another
  tenant") by checking `AdminApiError.status === 409` in the catch block -
  every other save failure (network, 500, etc.) still falls back to the
  existing generic error toast with retry, same as branding's Save failure
  path. A required-registration-number validation error
  (`tax-registration-number-required-error`) is separate and purely
  client-side, shown live as the field is edited.
- **Format and rate checks (issue #545).** `validateTaxRegistration` blocks Save and shows the error under the field (`tax-registration-number-error`, `tax-gst-rate-error`): the number is always required, and when GST registered a GSTIN must be 15 letters/digits, an ABN 11 digits (spaces ignored), and a typed GST rate 0 to 100 (blank is allowed: the backend uses the standard rate); a 4xx save refusal with a server message shows that message under the form (`tax-registration-save-error`) instead of the generic toast.
- **data-testid** on every interactive element (`tax-registration-number`,
  `tax-registration-legal-entity-name`, `tax-registration-tax-profile`,
  `tax-registration-fssai-license`, `tax-registration-composition-scheme`,
  `tax-registration-save`, `settings-tab-tax-registration`); keyboard
  operable throughout (native form controls, visible focus rings).
- **api.ts:** added `fetchTaxRegistration`/`updateTaxRegistration` against
  `GET`/`PUT admin/v1/tax-registration` (restiq-backend#108, landed in
  parallel), same additive placement as `saveBranding`.
- Out of scope: editing `country`/`registrationType` (fixed at provisioning),
  and the buyer-side GSTIN/B2B invoice fields POS bills over in
  `wiki/features/pos-cashier-waiter.md`.
- **GST Registered toggle (issue #142, restiq-backend#111).** `gstRegistered`
  is now part of the GET/PUT record, but the checkbox
  (`tax-registration-gst-registered`) only ever renders when the loaded
  `country === "AU"` - never for India, not even disabled, since the backend
  hard-rejects a `PUT` with `gstRegistered: false` for an IN tenant (`400
  validation_failed`) and India has no "unregistered" state to represent. It
  follows the exact same controlled-checkbox/merge-PUT pattern as
  `compositionScheme`. Feeds the POS invoice's AU Tax-Invoice-vs-Receipt split
  documented in `wiki/features/pos-cashier-waiter.md`.
- **GST rate % (issue #148).** `gstRatePercent` (`number | null`) joined the
  GET/PUT record alongside `gstRegistered`. The editor shows a `GST Rate %`
  number input (`tax-gst-rate`, 0.5-step, matching the onboarding wizard's tax
  step) whenever `gstRegistered` is true - always for IN (which has no
  "unregistered" state) and only when the AU toggle is checked. `normalize
  TaxRegistration` flattens the nullable number to `""` for the controlled
  input; `buildTaxRegistrationPatch` sends back `Number(draft.gstRatePercent)`
  or `null` when the field is blank, same merge-PUT discipline as every other
  patchable field here.
- **GST split rounding (issue #369, restiq-backend#244).** `gstSplitRounding`
  (`"exact_total" | "equal_half_up" | "equal_half_even" | null`) joined the
  GET/PUT record. India tenants not on the composition scheme see a "GST split
  rounding (CGST/SGST)" radio group (`tax-gst-split-rounding`, options
  `tax-gst-split-rounding-<value>`, labels and ₹289 @5% examples in
  `GST_SPLIT_ROUNDING_OPTIONS`). A null from the backend reads as
  `exact_total`; `buildTaxRegistrationPatch` sends it only for IN tenants.
  It applies to new bills only; finalized bills keep their stored tax lines.

## CAP-5 - Floor plan & stations

- **Intent:** an owner lays out floors and tables, defines kitchen Stations
  with ageing thresholds, and maps printers to stations with a fallback
  printer; an overlapping table position is never silently saved, and every
  station carries a printer or an explicit "no printer" acknowledgement.
- **Built:** `/admin/floor-plan` (`src/app/admin/(shell)/floor-plan/`),
  per-outlet like Capabilities (`key={selectedOutletId}` remount). One
  `GET /admin/v1/outlets/:outletId/floor-plan` call loads everything -
  floors, stations, and printers together (see Data model) - into a single
  `floor-plan.tsx` orchestrator that owns two views:
  - **Canvas** (`floor-plan-canvas.tsx`): absolutely-positioned divs, not
    SVG (rects/circles with a text label needed no path drawing). A floor
    tab strip switches which floor's tables render. Each table shape is
    draggable (pointer events) and keyboard-operable (arrow keys nudge by
    `GRID_SNAP_PX`). Dragging shows a live client-side
    overlap tint (`findOverlap`, bounding-box intersection) purely as visual
    feedback - the backend remains the actual source of truth on save.
    **Infinite per floor (#237):** a native scroll viewport (`h-[70vh]`)
    over a dotted surface sized by `canvasExtent` to 480px past the farthest
    table, so dragging outward always has more room; it grows right/down
    only (backend `@Min(0)`), and `computeDragPosition` clamps at 0 only.
    Pan = scroll/trackpad/touch or mouse-drag on empty space; dragging a
    table against the edge scrolls along. Zoom 25-200% via
    `floor-plan-zoom-out/reset/in/fit` or Ctrl/⌘ + wheel (pinch), anchored
    at the cursor; pointer maths runs in canvas units so drags track at any
    zoom. Zoom and scroll are remembered per floor for the session. New
    tables still auto-place in 640-wide rows.
  - **List** (`floor-plan-list-view.tsx`): the EXPERIENCE.md-required
    non-pointer fallback - a plain table, one row per table grouped by
    floor, with editable X/Y/capacity number fields (commit on blur/Enter,
    revert silently on an invalid value). Toggled via
    `floor-plan-view-canvas`/`floor-plan-view-list`.
  - Both views funnel every edit through one `commitTable` in
    `floor-plan.tsx`: optimistic update, `PATCH .../tables/:tableId`, and on
    failure a snap-back to the pre-edit value plus an error toast naming the
    table (see Key decisions for the overlap policy this reflects). There is
    no "adjusted position" reconciliation branch, since the backend never
    returns a different position than requested on success.
  - **Stations** (`stations-panel.tsx`), alongside the canvas/list: one row
    per station with an ageing-threshold number input (validated ≥1 whole
    minute, `floor-plan-state.ts#validateAgeingThresholdMinutes`, blocked
    client-side before saving) and a printer `<select>` plus an explicit
    "This station has no printer, on purpose." checkbox
    (`validateStationPrinter` - a printer chosen or the checkbox checked,
    never neither; the checkbox is disabled while a printer is selected,
    since it's meaningless then). Picking a printer auto-saves
    `{ primaryPrinterId, noPrinterAcknowledged: false }`; checking the box
    auto-saves `{ primaryPrinterId: null, noPrinterAcknowledged: true }` -
    same auto-save-per-field pattern as `CapabilityToggle`, gated on
    validation rather than a separate Save button. A station already
    persisted with no printer starts with the checkbox pre-checked (the
    backend can't have saved that state without the acknowledgement having
    already fired once, so re-demanding it on every load would be a false
    error, not real friction).
- **data-testid** on every interactive element (`table-shape-*`,
  `floor-tab-*`, `floor-plan-view-canvas/list`, `floor-plan-list-x/y/
  capacity-*`, `station-ageing-input-*`, `station-printer-select-*`,
  `station-no-printer-ack-*`); keyboard-operable throughout with visible
  focus rings; every table shape carries an `aria-label` stating its name,
  capacity, and that arrow keys move it.
- **Gap closed - create affordances:** the above shipped layout editing only
  - dragging existing tables, tuning existing stations - with no way to
    create a floor plan's first floor, table, station, or printer, so a
    brand-new outlet could never actually satisfy the Go-Live Checklist's
    `floor_plan` step through the console. Added on top, reusing every
    existing pattern rather than inventing new ones:
  - **Empty state:** zero floors renders an icon + "No floor plan yet" + one
    "Add your first floor" action (`floor-plan-no-floors`) in place of the
    canvas/list/view-toggle, matching EXPERIENCE.md's empty-state formula
    exactly (icon, one sentence, one primary action) and the same shape as
    the pre-existing "No outlets yet" state above it in this file.
    The Kitchen Routing panel (`stations-panel`) renders below it too, so
    stations and printers can be added before any floor exists (#505).
  - **Add floor / Add table:** a toolbar (`floor-plan-toolbar`) sits above
    the canvas-or-list split, not inside either view, so both the pointer
    canvas and the accessibility list fallback get identical add affordances
    for free - no separate list-view implementation to keep in sync. "Add
    table" is a compact form (label, shape, seat count), not click-to-place:
    a brand-new floor has nothing to align a placed table against anyway, so
    typing three fields costs the owner nothing extra. Its X/Y default to
    `computeNextTablePosition` (`floor-plan-state.ts`) - the first grid cell
    clear of every existing table on the selected floor, reusing the same
    `rectsOverlap` the canvas's drag-overlap tint already uses - and stay
    editable inline with a live overlap warning before submit. The actual
    save still goes through `POST .../floor-plan/tables` and inherits the
    backend's real `table_overlap` 409 (optimistic add, rollback-and-toast on
    rejection, same shape as `commitTable`'s existing move-rollback).
  - **Add station / Add printer:** two more forms inside `stations-panel.tsx`
    below the station list. Add-station reuses `validateStationPrinter`
    verbatim - the same printer-required-or-acknowledge gate `StationRow`
    already enforces, so there's no separate rule to keep consistent with the
    update path. Add-printer is name + render mode only, matching
    `CreatePrinterDto`.
  - **Wiring:** `floor-plan.tsx` now holds `floors`/`printers` as state
    (previously only `tables`/`stations` were - `floors` and `printers` came
    straight from the initial load since nothing could mutate them yet); an
    added floor auto-selects itself so the owner lands somewhere useful
    immediately.
- **Gap closed - edit/delete affordances (issue #109):** the above covered
  add + drag only, with no way to fix a typo'd floor/table name, reshape or
  re-seat an existing table, or remove a floor/table created by mistake.
  Added on top, against `restiq-backend#92`'s `DELETE floors/:floorId` (landed
  in parallel) and the existing `PATCH floors/:floorId` / `PATCH
  tables/:tableId` / `DELETE tables/:tableId`:
  - **Floor tabs moved up:** the floor tab strip used to live inside
    `floor-plan-canvas.tsx` (hidden entirely below 2 floors), which had no
    home for a single-floor outlet's rename/delete controls and disappeared
    in list view. It now lives in `floor-plan.tsx`'s `FloorTabsBar`, always
    visible above both views regardless of floor count - the canvas itself
    lost its `floors`/`onSelectFloor` props and now only ever renders the
    already-selected floor's tables, drag/keyboard math untouched.
  - **Rename a floor:** a pencil button (`floor-plan-rename-floor-button`)
    next to the selected tab swaps it for an inline name field
    (`floor-plan-rename-floor-form`, same open/submit/cancel shape as
    `AddFloorControl`) that `PATCH`es `.../floors/:floorId` with `{ name }`.
  - **Delete a floor:** a trash button (`floor-plan-delete-floor-button`)
    next to rename, disabled with a `title` hint ("Move or remove its tables
    first") whenever the selected floor still has tables - the same rule
    `restiq-backend#92`'s `DELETE` enforces server-side with a 409, so the
    client-side gate matches what the backend would reject anyway. Confirmed
    via the shared `ConfirmReasonDialog` (the reason is UI-only ceremony
    matching the admin realm's existing destructive-action pattern - the
    delete endpoint takes no reason). On success the deleted floor drops from
    state and selection falls to another remaining floor; a race-condition
    409 (a table added between the button rendering and the confirm) toasts
    instead of silently failing.
  - **Rename/reshape/re-seat a table:** `floor-plan-list-view.tsx` gained a
    Label text field and a Shape `<select>` per row (`floor-plan-list-label-*`
    / `floor-plan-list-shape-*`), alongside the existing X/Y/capacity number
    fields - all six funnel through the same `commitTable` optimistic-write/
    rollback path already built for position edits, just widened to accept
    `label`/`shape` too. `TABLE_SHAPES` moved from a local const in
    `floor-plan.tsx` to `floor-plan-state.ts` so the add-table form and this
    new shape `<select>` share one array instead of two hand-kept copies.
  - **Delete a table:** a trash button per list row
    (`floor-plan-list-delete-*`), confirmed via the same `ConfirmReasonDialog`
    pattern as floor delete, `DELETE`s `.../tables/:tableId`.
  - **No reason on floor/table delete (issue #561):** both confirms pass
    `reasonRequired={false}`, so no reason field shows and Delete is enabled
    at once (the endpoints never stored it). Where a reason is kept (staff
    role change/revoke, device remove) the field shows "Type a reason to
    continue" while empty and a caller-specific `placeholder`.
  - **api.ts:** added `updateFloor`, `deleteFloor`, `deleteTable`; widened
    `UpdateTableInput` with `label`/`shape` - all additive, next to the
    existing floor-plan helpers.
- **Gap closed - per-table self-order QR + printable sheet (issue #131):**
  guest self-ordering has worked at `/qr/t/<outletId>/<tableId>` since
  CAP-1/CAP-2 (`src/app/qr/t/[outletId]/[tableId]/page.tsx`), but nothing in
  the owner console could show or print that URL - an owner had no way to
  actually get a table's QR onto the table. Added on top, no new route or
  backend endpoint:
  - **Per-table QR dialog** (`table-qr-dialog.tsx`): a QR icon button on
    every list row (`floor-plan-list-qr-*`) and every canvas tile
    (`table-shape-qr-*`, a small corner button whose `onPointerDown`
    `stopPropagation`s so it never starts a drag) opens `TableQrDialog` -
    same `radix-ui` `Dialog` primitive as `generate-code-dialog.tsx`. Shows
    the table label, the guest URL as copyable text (`table-qr-dialog-copy`,
    same copy-with-a-2s-"copied"-reset pattern as
    `src/app/ops/(shell)/tenants/invite-link.tsx`, reimplemented locally per
    AD-4 rather than imported across the ops/admin route trees), an "Open"
    link (`table-qr-dialog-open`, new tab), and the QR image itself.
  - **Local/offline QR generation:** the one new dependency this build adds,
    `qrcode` (+ `@types/qrcode`) - zero native bindings, generates entirely
    client-side via `toDataURL` (error-correction M, 200px,
    `table-qr-dialog.tsx#QR_OPTIONS`), no network round-trip to a QR image
    service. Fits the offline-first POS constraint the same way every other
    admin screen already does.
  - **Capability note:** if the outlet's `qr_ordering` capability
    (`../settings/capability-state.ts`) is off, the dialog still renders the
    QR (the URL still resolves - EXPERIENCE.md's unavailable-view just turns
    guests away) but adds a one-line note
    (`table-qr-dialog-capability-note`): "Self-ordering is off for this
    outlet — enable it in Settings". Fetched lazily via
    `fetchOutletCapabilities` only once a QR dialog is actually opened
    (`floor-plan.tsx#ensureQrOrderingLoaded`), not alongside the floor plan
    load - most visits to this screen never touch it.
  - **Print QR sheet** (`qr-print-sheet.tsx`): a toolbar button
    (`floor-plan-print-qr-sheet-button`) generates every table's QR up front
    (`Promise.all` over `QRCode.toDataURL`, one call per table across every
    floor on the outlet) and only then renders `QrPrintSheet` and calls
    `window.print()` - printing off a fully-rendered sheet rather than one
    still mid-generation, since each card's `<img>` gets a pre-computed
    `data:` URL as a prop, not its own async effect. An in-page print
    stylesheet (Tailwind's `print:` variant, `hidden print:block`) rather
    than a dedicated `/admin/floor-plan/qr-sheet` route - no new route,
    layout, or outlet-id-from-search-params plumbing needed. The admin
    shell's sidebar/header (`(shell)/layout.tsx`) and the floor-plan editor's
    own screen (toolbar, canvas/list, stations panel - everything but
    `QrPrintSheet`, `floor-plan.tsx`) both carry `print:hidden` so
    `window.print()` renders only the QR cards, not the console chrome
    around them (bug found and fixed post-#161: the chrome had no
    `print:hidden` at all, so it printed alongside the sheet).
  - **Download QR / Download QR sheet (issue #161):** the dialog's "Download
    PNG" button (`table-qr-dialog-download`) re-encodes the same URL at
    `QR_DOWNLOAD_PX` (1024px, ~87mm at 300dpi) and saves it as
    `<label>-qr.png` (`table-qr-state.ts#qrPngFilename`) via a synthetic
    anchor click (`downloadUrl`, same shape as reports' `downloadReportExport`).
    The toolbar's "Download QR sheet" (`floor-plan-download-qr-sheet-button`)
    reuses the print sheet's card builder (`floor-plan.tsx#buildQrCards`) and
    saves `table-qr-codes.html` - one self-contained file
    (`table-qr-state.ts#qrSheetHtml`) with a dashed cut-out card per table
    (floor, label, QR, "Scan to order", URL) on a print-friendly grid, inline
    CSS only, forced light so it reads on a dark-mode screen. Owner-entered
    labels are HTML-escaped.
  - **ZIP of PNGs + customisable sheet (issue #175):** owner feedback was
    that an HTML file is not what a print shop wants and the sheet could not
    be edited. "Download QR sheet" now saves `<outlet-slug>-qr-codes.zip`
    containing one `<floor-slug>-<table-slug>-qr.png` per table (1024px,
    `table-qr-state.ts#renderTableQrPng` - the same generator as the
    dialog's Download PNG, with the heading/label/instruction drawn under the
    code so each PNG stands alone) plus `qr-sheet.html`. `jszip` is the one
    new dependency, lazy-imported inside the handler so it never joins the
    initial bundle. A "Customise sheet" toolbar button
    (`floor-plan-customise-qr-sheet-button`) opens `qr-sheet-template-dialog.tsx`:
    heading (defaults to the outlet name), instruction line, toggles for
    table label / floor name / URL, and card size. The template is stored
    per outlet in localStorage (`qr-sheet-template.ts`,
    `qr-sheet-template:<outletId>`) and applied to the print sheet, the
    ZIP's HTML and the PNGs alike.
  - **One PDF instead of the ZIP (issue #354, PE-20 / CU-8):** the ZIP was
    replaced by a single "Print or save as PDF" button
    (`floor-plan-print-qr-sheet-button`): the print sheet sets an A4 `@page`
    with 10mm margins (several cards per page), and the page title becomes
    "<outlet> - QR codes" while printing so the browser's Save as PDF names
    the file after the outlet. `qrSheetHtml`, `qrZipPngFilename`, `slug` and
    `QR_CARD_SIZE_MM` were removed; the per-table Download PNG stays.
    `jszip` is no longer imported and was removed from package.json in #390.

## CAP-6 - Devices & printers

- **Intent:** an owner views enrolled POS/KDS devices for the current outlet,
  generates a one-time enrolment code with a live countdown, and configures
  printer render-mode and fallback - reusing Platform Console's device/
  enrolment-code backend (AD-12), scoped to their own tenant.
- **Built:** `/admin/devices` (`src/app/admin/(shell)/devices/`), per-outlet
  like Floor Plan/Capabilities (`key={selectedOutletId}` remount). `devices.tsx`
  loads devices and the floor plan's printers/stations in parallel
  (`fetchDevices` + `fetchFloorPlan`) into one shell:
  - **Device table** (`devices-table.tsx`): name/type/role (Hub badge or
    "Terminal")/app version/last seen/status ("Enrolled"/"Revoked" - warmer
    owner-facing copy over the backend's raw `active`/`revoked`). Read-only -
    enrolment and revocation stay Platform Console's job.
  - **Enrolment code** (`code-chip.tsx`, `generate-code-dialog.tsx`): mirrors
    Platform Console's Code Chip (`src/app/ops/(shell)/devices/code-chip.tsx`)
    - same live `m:ss` countdown (`secondsRemaining`/`formatCountdown`,
    pure and unit-tested, ticking via `setInterval` against real time, not
    imported since ops/admin route trees never import from each other,
    AD-4) - reimplemented here, admin-themed, under a `device-code-chip*`
    testid prefix. "Enrol device" opens a dialog with only a device-type
    picker (the outlet is already fixed by the shell, unlike the fleet-wide
    ops version's tenant/outlet pickers); the generated code also populates
    a persistent "Active enrolment code" card on the page itself, not just
    inside the dialog. While the code is live the chip also shows a
    scan-to-enrol QR (#200, `device-code-chip-qr`, reusing floor-plan's
    `useQrDataUrl`) of `<console origin>/device?code=XXX-XXX`; `/device`
    prefills the code from `?code=`, and its Continue sends POS / printer /
    terminal devices to the PIN pad bound with `?device=&tenant=`. The QR uses
    the console's origin, so a separate device needs the console opened on a
    reachable address (LAN IP / tunnel), not `localhost`. Enrolled rows with
    an "Open …" link also get a QR button (#202, `device-qr-<id>` →
    `device-qr-dialog`) encoding that same link for scan-to-open.
  - **Topology** (`topology.tsx`, #210 / restiq-backend#134, #136): above
    the table, one card per active POS with its linked printer and card
    terminal hanging off it (or "uses the outlet's shared …"), a "Shared
    with the whole outlet" group for unlinked printers/terminals, and
    "Other devices" (KDS/CDS/kiosk). Each device has a status dot from
    `devices-state.ts#connectionState` (online < 90 s since the last
    heartbeat, else offline, or never). Printer/terminal chips carry a
    "Linked to" `<select>` (`topology-link-select-<id>`) that calls
    `setDevicePairing` (`PATCH .../devices/:id/pairing`); a refusal (409
    one-per-POS) toasts the server's message. `devices.tsx` re-fetches the
    device list every 30 s. The POS side: `terminal-binding.ts#getTabDeviceId`
    (sessionStorage per tab, set by the PIN pad from `?device=`), `pos/api.ts`
    sends `deviceId` with print/intent calls and `?deviceId=` on the printer/
    terminal polls, and `pos/device-heartbeat.tsx` (in the POS layout) posts
    `devices/:id/heartbeat` every 30 s.
  - **Printer config** (`printer-config-panel.tsx`): one row per printer with
    a render-mode `<select>` (auto-saves via `PATCH .../floor-plan/printers/
    :printerId`) and a fallback-printer `<select>`. Fallback is a per-
    *station* field (`Station.fallbackPrinterId`), not a Printer field, so
    it's only editable when a printer is unambiguously the primary for
    exactly one station (`devices-state.ts#stationForPrinter`); zero or
    multiple such stations disables the selector with an inline note
    pointing to Floor Plan instead of silently no-oping.
    With no printers, the empty state (`printers-empty`) says "Printers are
    added in Floor plan, under Kitchen Routing." and links there
    (`printers-empty-floor-plan-link`, `/admin/floor-plan`) (#505).
- **data-testid** on every interactive element (`devices-generate-code`,
  `generate-code-type/submit/done/close`, `device-code-chip-*`,
  `devices-row-*`, `printer-row-*`, `printer-render-mode-*`,
  `printer-fallback-select-*`); keyboard-operable throughout with visible
  focus rings.
- **`/device` - the device-side half of enrolment (issue #99):** a browser
  tab redeems the code this section generates, turning itself into the
  terminal. Its own minimal, unauthenticated realm (`src/app/device/`, a
  sixth theme surface reusing `pos-theme`) against the real, public
  `POST /device/v1/enroll` (restiq-backend PR #91,
  `src/device/enroll/*`) through a same-origin pass-through
  (`src/app/device/api/[...path]/route.ts`) that - unlike every other
  realm's proxy - attaches no session cookie, since the code is the only
  credential. No stored identity: a code input (auto-uppercased, formatted
  XXX-XXX, filtering the alphabet's excluded I/O/0/1 as you type) plus an
  optional label; `hardwareKeyFingerprint` is a `web-<uuid>` generated once
  with `crypto.randomUUID()` and persisted in `localStorage`, reused on
  every re-enrol - this browser's "hardware" identity in the prototype,
  honestly named as such. A stored device renders as a card (label, type,
  outlet, enrolled time, status) with a "Continue" CTA that routes by type
  (`pos` → `/pos/login`, `kds` → `/kds`, `kiosk`/`cds` → a plain "this
  device type has no web surface yet" line) and a secondary "Un-enrol this
  browser" that clears only the local identity - server-side revocation
  stays this section's `devices-row-*` job, and the microcopy says so.
  Errors are the real backend codes with honest per-code copy
  (`code_invalid`/`code_expired`/`code_already_used`).

### Remove a device (issue #215 web / restiq-backend#140)

- **Intent:** an owner can retire a mis-enrolled or replaced device from the
  Devices table themselves instead of asking the Platform Console.
- **What's built:** every enrolled row of `devices-table.tsx` gets a
  `device-remove-<id>` button (kiosk / CDS rows too, which have no Open
  link); `devices.tsx` confirms it through the shared
  `ConfirmReasonDialog` ("Remove <label>?", verb "Remove device", reason
  mandatory) and calls `revokeDevice` (`POST
  admin/v1/outlets/:outletId/devices/:deviceId/revoke { reason }`). On
  success the row flips to **Revoked** in place (status badge, Open / QR /
  Remove actions gone), any peripheral linked to it loses its link (the
  topology re-draws it as shared), and a success toast names the device; a
  failure keeps the dialog open with an error toast.
- **Key decisions:** revoke, never delete - the row stays listed as Revoked
  so the enrolment history is visible, matching the ops realm's revoke
  (restiq-backend's `device.revoked` audit row with the owner as actor).
  Hard delete and un-revoke are deliberately out of scope.
- **Tests:** `devices-table.test.tsx` (Remove on enrolled rows only,
  reports the device), `devices.test.tsx` (full flow: Remove → reason →
  POST revoke → row shows Revoked).

## CAP-7 - Staff & roles

- **Intent:** an owner manages users, assigns outlet-scoped roles from the
  six seeded system roles (Owner, Manager, Cashier, Waiter, Kitchen,
  Accountant), and issues or revokes POS PINs; role change and PIN revoke
  are both security-relevant and audited with a reason.
- **Built:** `/admin/staff` (`src/app/admin/(shell)/staff/`), tenant-wide
  (not per-outlet - `Role` carries no outlet scoping in the backend's Prisma
  schema, see Key decisions). `staff.tsx` loads roles and staff in parallel
  (`fetchRoles` + `fetchStaff`) into one editor:
  - **Staff table** (`staff-table.tsx`): name/email, a per-row role
    `<select>` populated only from the tenant's actual fetched roles (a
    closed set by construction - no free-text option can ever exist), and a
    POS PIN status badge with an "Issue PIN"/"Revoke access" action. An
    active PIN also gets "Reset PIN" (#204, `staff-reset-pin-<id>`): PINs are
    argon2-hashed, so an existing one is never shown - reset re-issues
    through the same issue flow (the backend supersedes the old PIN) and the
    new one appears once in the PIN chip.
    Selecting a new role doesn't apply it directly - it requests a
    confirmation from `staff.tsx` (role change is one of SPEC's named
    security-relevant, audit-reason actions; EXPERIENCE.md lists it
    alongside PIN revoke as pessimistic-with-confirm), so the dropdown
    reverts on cancel since the row's own state hasn't changed yet.
  - **Add staff** (`add-staff-dialog.tsx`): first/last name, email, and the
    same closed-set role `<select>`. Routine (not in SPEC's audited list) -
    single submit, no reason prompt.
  - **Confirm dialogs**: both role change and PIN revoke reuse the existing
    `ConfirmReasonDialog` (built for CAP-4's price-change reason prompt,
    unused elsewhere until this story) rather than a new component - it
    already covers "pessimistic action + required audit reason". PIN
    revoke's description is composed to match EXPERIENCE.md's exact voice
    requirement: `"This removes {name}'s access to the till. They won't be
    able to sign in with their PIN."`, naming the actual person, not
    internal jargon.
  - **PIN issue**: no confirm step (only revoke is named as security-
    relevant) - a plaintext PIN is returned once. Issue #114: a toast alone
    auto-dismissed in ~1s before owners could read it, and the backend has no
    PIN recovery (revoke + re-issue is the only way to see it again), so the
    PIN now renders in `pin-chip.tsx`'s `StaffPinChip` - an extra table row
    under the issuing staff member, large monospace PIN, name, a copy button
    (`navigator.clipboard.writeText`, 1.5s "Copied" state, wrapped in
    try/catch), and an explicit "Dismiss" - staying on screen until the owner
    dismisses it or issues for someone else (which replaces it). The
    microcopy says "Copy it before you dismiss." (was "Shown once"; since #606
    Show PIN can bring the PIN back, via `POST staff/:id/reveal-pin`, with the
    note "This is their current PIN."; PINs set before restiq-backend#344
    answer 409 and need one Reset). The toast is
    now just `"PIN issued for {name}."`; the PIN itself no longer appears in
    it. Mirrors ops's `InviteLinkChip` (`src/app/ops/(shell)/tenants/invite-link.tsx`)
    show-once pattern - reimplemented locally rather than imported, since
    admin and ops never share components across the route split (AD-4).
  - **Role permission matrix** (`permission-matrix.tsx`): read-only
    reference table, one column per seeded role, one row per permission.
    Since restiq-backend#169 / web #290, each cell comes from the role's
    `permissions` in `GET /admin/v1/roles`, which is the catalog the API
    enforces on every POS/KDS action (`staff-state.ts#roleGrants`). The static
    `SYSTEM_ROLE_PERMISSIONS` is only the fallback for an older API.
  - **Not built** (out of this story's scope, T7 render shows them but
    issue #30's scope and the current data model don't support them): the
    render's per-user Outlet Access checkbox panel and per-user "Effective
    POS Permissions" list in a detail drawer - `Role` has no outlet
    dimension in the schema, so outlet-scoped role assignment isn't
    buildable yet; the list+dropdown+matrix shape here covers the actual
    issue scope.
- **data-testid** on every interactive element (`staff-add-open`,
  `staff-row-*`, `staff-role-select-*`, `staff-issue-pin-*`,
  `staff-revoke-pin-*`, `staff-pin-chip`, `staff-pin-chip-copy`,
  `staff-pin-chip-dismiss`, `add-staff-*`, `confirm-reason-dialog` and its
  fields, `permission-matrix`); keyboard-operable throughout with visible
  focus rings on every custom control.

## CAP-8 - Owner dashboard

- **Intent:** an owner sees live sales/margin/labour/waste per outlet with
  cross-outlet comparison; every figure carries an honest freshness
  indicator, never presented as current when it isn't.
- **Reality constraint:** RESTIQ has no Order/Bill/Payment model anywhere in
  the schema yet - POS Core Loop, the surface that would generate real
  transactional data, hasn't been built. `GET /admin/v1/dashboard`
  (`restiq-backend#41`) returns real counts (outlets, staff, menu items,
  devices) alongside sales/margin/labourCost/waste fields that are always
  present but carry `hasData: false` and an explicit message
  ("No sales data yet - connect POS to see live figures") instead of a fake
  zero. The frontend renders that distinction directly: count tiles always
  show a number, financial tiles show `NoFinancialData` until `hasData` is
  true.
- **Built:** `/admin` (dashboard home, `src/app/admin/(shell)/dashboard/`)
  replaces the placeholder. `dashboard.tsx` loads the one endpoint via
  `useAdminLoad`; `KpiStatCard`/`CountValue` render the four real-count
  tiles; `OutletKpiTiles` renders one `MetricValue` per outlet per financial
  metric (`sales`, `margin`, `labourCost`, `waste`); `OutletComparisonTable`
  renders whenever there's more than one outlet; `FreshnessBadge` shows
  "As of [time]".
- **Reconciliation pass (post-merge-check, both PRs #41/#33):** this story's
  first web pass was built before restiq-backend#41 existed and used a
  self-authored, unverified contract - a `stale` boolean on the wire, a
  `counts` object with frontend-invented field names, and a per-metric
  discriminated union (`{status:"unavailable"}|{status:"available",...}`)
  with margin expressed as a **percentage** and labour carrying a
  `percentOfSales` figure. None of that matches the real backend. Reading
  `restiq-backend#41`'s actual response directly found: the real key is
  `tenant` (not `counts`) with backend field names (`outletCount` etc.);
  there is no `stale` field at all - the backend computes `asOf` fresh on
  every request since no caching layer exists yet, so the badge is
  unconditionally non-stale client-side now; and all four financial metrics
  share one flat shape, `{ amountMinor, currency, hasData, message }` -
  margin is a real currency **amount**, not a percentage, and there is no
  `percentOfSales` anywhere. `dashboard-state.ts`, `dashboard.tsx`,
  `outlet-kpi-tiles.tsx`, and `outlet-comparison-table.tsx` were rewritten to
  match; `formatPercent` was deleted (no longer used by anything); the
  Margin tile's icon changed from a percent glyph to a trend-up glyph to
  match its new amount semantics. Tests were updated to the real shape (400
  passing after; two prior tests - a standalone `formatPercent` unit test
  and a "stale badge" scenario - were removed since the behavior they
  covered no longer exists on the wire).
- **Deviation:** the T8 render shows populated figures and several tiles
  with no backing data source anywhere in this codebase (orders, covers,
  sales-by-hour, top items, live tickets) - none reproduced; EXPERIENCE.md's
  own rule ("spines win on conflict with any mock") plus the no-POS-data
  constraint make the honest empty state the correct build, not a shortfall
  against the mock.

## CAP-9 - Reports catalogue

- **Intent:** an owner browses and exports Sales, Financial (GST/BAS-ready),
  Menu Engineering, Operations, Inventory, and Labour reports, and can send
  summarised journals to an accounting tool.
- **Reality constraint:** no Order/Bill/Payment model or Z-report/Document
  immutable model exists anywhere in the schema yet - POS Core Loop hasn't
  been built. `GET /admin/v1/reports` (`restiq-backend#42`) returns one entry
  per named report type; six of the eight are honestly `hasData: false` with
  an explanatory message (`"Available once POS Core Loop is live"`) and no
  export formats. Two are real, backed by tables that already exist: a menu
  catalogue export (CAP-4's `menu_items`/`item_prices`) and a staff roster
  export (CAP-7's `staff_users`/`roles`), both `hasData: true` with a working
  `csv` export.
- **Built:** `/admin/reports` (`src/app/admin/(shell)/reports/`) replaces the
  `ComingSoon` placeholder. `reports.tsx` loads the catalogue via
  `useAdminLoad<ReportDefinition[]>("reports")` and groups it by category
  (`reports-state.ts#groupReportsByCategory`, `sales`/`financial`/`menu`/
  `operations`/`inventory`/`labour`, in SPEC order) into a card grid
  (`report-card.tsx`) - a report's `message` doubles as its card body copy
  for both states; a real report (non-empty `exportFormats`) gets a working
  "Export {FORMAT}" button, a pending one shows a "Pending" badge instead. An
  "Accounting tools" button opens `export-destinations-dialog.tsx`, which
  fetches `GET /admin/v1/reports/export-destinations` live and lists every
  destination (Tally/Xero/MYOB/Zoho/QuickBooks) as honestly "Not connected" -
  no fake connected state, no OAuth flow, since none exists in the backend.
- **CSV export is a real file, not a JSON payload** -
  `GET /admin/v1/reports/:key/export?format=csv` returns a raw `text/csv`
  body with a `Content-Disposition` filename, which `src/app/admin/api/
  [...path]/route.ts`'s pass-through previously couldn't forward correctly
  (it always called `upstream.json()` and re-wrapped the result). The proxy
  now checks the upstream `content-type`: a non-JSON response is forwarded as
  raw bytes with its `content-type`/`content-disposition` intact instead of
  being forced into a JSON envelope. `api.ts#exportReport` fetches through
  that proxy, reads the body as a `Blob`, and pulls the filename from the
  response's own `Content-Disposition` header
  (`reports-state.ts#filenameFromContentDisposition`) rather than assuming
  one client-side; `downloadReportExport` then does the actual
  `URL.createObjectURL` + anchor-click browser save.
- **Reconciliation pass:** this story's first web pass was built before
  `restiq-backend#42` existed (checked `git branch -a` / `gh pr list` /
  `gh issue view 42` on the backend repo - open, unassigned, zero commits at
  the time) and used a self-authored contract: a `{ reports: [...] }`
  envelope, an `id`/`description` field pair, display-label category strings
  on the wire, a static client-side destinations list, and export returning
  `{ filename, contentType, content }` JSON. Partway through this story the
  backend branch (`feature/42-reports-catalogue`) appeared, uncommitted, in
  the sibling checkout - reading `src/admin/reports/reports.controller.ts` /
  `reports.dtos.ts` / `reports.service.ts` directly found the real contract
  differs on every one of those points: `GET /admin/v1/reports` returns a
  bare `ReportCatalogueEntry[]`; each entry uses `key` (not `id`) with no
  separate `description` (`message` covers it); `category` is a lowercase
  code, not a display label (`categoryLabel()` added to map it); the
  destinations list is a real `GET /admin/v1/reports/export-destinations`,
  not static; and both exports are per-report `GET .../reports/:key/export?
  format=csv` routes returning a raw CSV body (see above), not a generic
  POST returning JSON. `reports-state.ts`, `api.ts`, `report-card.tsx`,
  `reports.tsx`, `export-destinations-dialog.tsx`, the proxy route, and every
  test were rewritten to match. The backend's own e2e suite
  (`test/reports-catalogue.e2e-spec.ts`, 13 tests) was run directly against
  real Postgres to confirm the read contract, independent of this
  reconciliation.

### Reports → Payments (issue #137)

- **Intent:** an owner browses every finalized bill for an outlet over a date
  range, sees a totals strip (count/subtotal/discount/tax/total/tendered/
  round-off (#377: the bills' stored cash round-offs)/refunded), and can export the same filtered range as a CSV.
- **Built:** `/admin/reports/payments` (`src/app/admin/(shell)/reports/
  payments/page.tsx` wraps `payments.tsx`), linked from a "Payments" card at
  the top of `/admin/reports` (`reports-payments-link`, above the report card
  grid - this screen isn't one of CAP-9's catalogue entries, since it isn't a
  single-shot export but a filterable browse). Per-outlet, scoped by the
  shell's outlet switcher (`useOutlets`, same `key={outlet.id}` remount shape
  as Devices/Floor Plan so a filter or in-flight page for outlet A can never
  bleed into outlet B). Talks to `GET /admin/v1/reports/payments` (restiq-
  backend#104, landed in parallel with this story) via `api.ts#fetchPayments`
  - `{ outletId, from, to, cursor?, limit? }` in, `{ items, nextCursor,
  totals }` out; `.../reports/payments/export` (same filters) returns a raw
  CSV body, read through `api.ts#exportPayments` and CAP-9's existing
  `downloadReportExport` helper rather than a new one.
- **Date filter defaults to today, outlet-local** - `payments-state.ts`
  computes the outlet's local calendar date from its IANA `timezone` (`GET
  /admin/v1/outlets`'s existing field) via `Intl.DateTimeFormat` offset math,
  not a date library (none exists in this project). `outletDateStartIso`/
  `outletDateEndIso` convert the two local calendar-date inputs back to the
  UTC `from`/`to` instants the API expects; this is a same-day-offset
  approximation (recomputes the zone offset near the target instant rather
  than tracking DST transition tables), acceptable for a filter's default
  and edit inputs.
- **One row per bill**: time (outlet-local), bill number (linking to
  `/pos/bills/<billId>/invoice`, built by a parallel story - this one only
  links to it), table label or `Token #n` (`tableOrTokenLabel`), source (POS/
  QR), cashier, subtotal, discount, tax, total, tenders as `method=amount`
  chips, and a refunded total summed from the bill's credit notes
  (`refundedMinorFor`). Tax renders the real per-line breakdown
  (`taxLines` - `"GST (5%): ₹12"` per entry) when the backend sent one,
  else a single unlabelled `taxMinor` line - the contract's `taxBreakdown?`
  is explicitly optional. "Load more" appends a cursor-paginated page onto
  what's loaded (`appendPaymentsPage`) rather than replacing it; the totals
  strip always reflects the latest page's `totals` (the whole filtered
  range's totals, not just what's loaded so far - the same value on every
  page of one filter). Money has no per-row currency field on the wire, so
  this follows the admin surface's existing INR-default convention (menu-
  management.tsx, dashboard's outlet-kpi-tiles.tsx) and reuses menu-
  state.ts's `formatPriceMinor` rather than adding a new formatter.
- Five-state pattern throughout: loading skeleton, a no-outlets empty state,
  a retryable load-error panel, an in-range empty state ("No payments in
  this range"), and the loaded table.

## Data model

Owned by the backend - see `restiq-backend/wiki/features/tenant-admin.md`.
This surface talks to the API purely through the documented shapes:
`GET /admin/v1/checklist` returns `steps` as an array of
`{ step, completed, completedAt }` (snake_case step keys:
`outlet_details`, `floor_plan`, `menu_import`, `devices`, `staff`) plus
`canGoLive` and `tenantStatus` - there is no `firstIncompleteRequiredStep`
field, so `checklist-state.ts` derives it from the array's own order.

CAP-4's `ItemView` (`GET/POST/PATCH /admin/v1/menu/items`) carries only
`id, categoryId, name, shortName, available, variants, modifierGroups,
allergens` - no description, native-language name, dietary type (veg/non-veg),
or photo; none of those exist in the backend's `MenuItem` model as built, so
this UI doesn't render them (a deviation from the design renders, which show
all four - see Key decisions). A price is written with
`POST .../items/:id/prices` and read with
`GET .../items/:id/price?channel=&variantId=&outletId=` - always scoped to
exactly one `(item, variant?, channel, outlet?)` line; there is no endpoint
that returns a bulk "menu with prices" list or an item's future-scheduled
rows, which shapes several UI choices below.

CAP-5's `TableView` carries `id, floorId, label, x, y, width, height, shape,
seatCapacity` - position and size are always absolute grid-unit integers the
editor itself owns; there's no separate `rotation` or `zIndex`. `StationView`
carries `id, outletId, name, ageingThresholdMinutes, primaryPrinterId,
fallbackPrinterId` - no `noPrinterAcknowledged` (never persisted, see Key
decisions) and no printer-online/offline status (that lives with the Device
model, not `Printer`, and isn't part of this capability's read shape).

CAP-6's `GET /admin/v1/outlets/:outletId/devices` returns the same
`{ devices, nextCursor, total }` shape Platform Console's fleet view uses
(AD-12 - one `DevicesService`, two callers), scoped down by an
`AdminDevicesService` wrapper that forces `tenantId`/`outletId` from the
owner's own session rather than trusting a client-supplied value. `POST
.../devices/enrolment-codes` takes only `{ deviceType }` in the body.
`PATCH .../floor-plan/printers/:printerId` (CAP-5's own module, not a CAP-6
endpoint) takes `{ renderMode }`.

## Key decisions

- `/admin/login` supports returning owners as of issue #144 (CAP-1 note
  above), while invite acceptance remains the account-setup flow. Auth stays
  in the admin realm and the backend token never reaches client-side JS.
- The checklist's "first incomplete required step" and per-step labels/links
  are derived client-side (`checklist-state.ts`) rather than trusted from an
  API field, since the backend doesn't return one - this also means the UI
  adapts automatically if the backend ever reorders the `steps` array.
- Password minimum length (10 characters) and the field-vs-terminal error
  split for invite errors were confirmed against the backend's actual
  validation (`AcceptInviteDto`) and error codes during live verification,
  not assumed from the API contract summary alone.
- CAP-3's shapes were read directly from `restiq-backend/src/admin/menu-import/`
  (uncommitted, `feature/28-menu-import` at the time) rather than assumed -
  several things differ from the originally sketched contract: confidence is
  per-field (`{ name, shortName, category, price, overall }`), not one score
  per item; price is `priceMinor` (integer minor units) plus a `currency`
  code, not a plain number; there's a `shortName` (kitchen ticket) field with
  no equivalent in the original sketch; the PATCH body is
  `{ items: [{ id, ...partial fields }] }` and returns the full draft (same
  "no extra fetch" shape as the checklist's `PATCH .../:step`), not a single
  `{ itemId, field, value }`; and there is no `tags` field anywhere in the
  backend's draft model, so despite SPEC CAP-3 naming tags as an editable
  field, this build has no tags to edit - a real, currently-unreconciled gap
  between SPEC and the backend as actually built, not something invented
  client-side just to look complete.
- CAP-4's contract was read directly from `restiq-backend/src/admin/menu/`
  (uncommitted, `feature/30-menu-management` at the time - controllers, DTOs,
  services and the Prisma schema diff, plus its e2e spec) rather than assumed,
  and differs substantially from an initial draft built against the SPEC/
  design renders alone before that code existed:
  - Modifier groups and allergens are **tenant-wide reusable catalogs**
    (`GET/POST /admin/v1/menu/modifier-groups`, `.../allergens`) an item only
    references by id (`PUT .../items/:id/modifier-groups` /
    `.../allergens` replace the full set) - not data an item owns and edits
    inline. The drawer's pickers reflect that: checkboxes against the
    catalog, not a free-text tag editor per item.
  - There is no `description`, native-language name, dietary type (veg/
    non-veg), or photo field on `MenuItem` - the design renders show all
    four; this build only implements what the backend can actually persist
    and drops the rest rather than faking client-only fields with nowhere to
    save.
  - Combos: `GET`/`POST /admin/v1/menu/combos`, `PUT`/`DELETE .../:id`
    (restiq-backend#160) - see the Combos tab above.
  - **86 is `available: boolean`** via `PATCH .../items/:id/availability`,
    not the `is86d` + `/86` path an earlier draft of this UI guessed.
  - **Per-outlet "override" is availability, not price** -
    `PUT/DELETE .../items/:id/outlets/:outletId/availability`. Per-outlet
    *pricing* is a real, separate capability (`POST .../prices` accepts an
    optional `outletId`), but the UI here only exposes the availability
    override; per-outlet price editing is a follow-up.
  - **Price has no "list scheduled changes" endpoint** - `GET .../price`
    only ever resolves the current (non-future) row for one exact
    `(variant, channel, outlet)` combination; there is nothing that returns
    an item's future-scheduled rows. `menu-state.ts`'s `PendingPriceInfo` is
    therefore populated only from what the drawer itself just scheduled in
    that session (kept in local state), not fetched - the "current vs.
    pending" distinction the SPEC/EXPERIENCE call for holds true immediately
    after scheduling a change, but a page reload loses the pending badge
    until the backend grows a listing endpoint. Noted as a real,
    unreconciled gap, not silently dropped.
  - There was **no outlets-listing endpoint anywhere in the admin realm** as
    of this story (outlets were only ever created directly in backend test
    fixtures). `fetchOutlets()` and the sidebar outlet switcher were this
    story's own inferred guess at where that would land; with zero outlets
    returned, the switcher and every per-outlet section degrade to hidden
    rather than broken. CAP-10 (below) adds the real endpoint and confirms
    the switcher's shape guess - see that section for what changed.
  - The Menu list itself (`GET /admin/v1/menu/items`) carries no price -
    `MenuTable` fetches each row's current dine-in/delivery price
    individually after mount; a row with variants shows "Varies" rather than
    fetching every variant's price into the list view.
- **`GET /admin/v1/outlets` returns `{ id, name, address, type, timezone }`,
  not `{ id, name, area }`** - contract read directly from
  `restiq-backend/src/admin/outlets/outlets.dtos.ts`
  (`feature/32-branding-capabilities`) once it landed. An initial pass
  guessed a `city`/`area` field (matching the backend issue's loose wording)
  and added it to `OutletView`/the switcher; both were reverted once the
  real shape was readable. `OutletView` now carries the full real shape
  (`address`, `type`, `timezone`) for future stories even though the
  switcher itself only displays `name`.
- **`BrandingTokens` is flat, not nested under `colors`** -
  `{ primaryColor, secondaryColor, accentColor, surfaceColor, font,
  cornerRadiusPx, logoUrl, receiptHeader, receiptFooter }`, matching
  `branding.dtos.ts`'s `BrandingView`/`UpdateBrandingDto` exactly (read
  directly, not assumed) rather than the `{ colors: {...} }` nesting
  sketched before that code existed. `GET` returns every field `null` for a
  tenant that's never saved; `normalizeBranding` fills in this editor's
  defaults, not the backend's.
- **Corner radius clamps to 0-64, not 0-24** - the design mock's slider
  reads roughly 8-24px by eye, but the backend's actual
  `UpdateBrandingDto` validates `@Min(0) @Max(64)`; the wider, backend-
  confirmed range wins.
- **A picked logo file only ever previews locally - it is never sent to the
  backend.** `branding.dtos.ts`'s `logoUrl` is a plain string capped at
  `@MaxLength(2048)`, the same as any other token field, not an asset
  reference - there is no upload endpoint (confirmed in the backend's own
  wiki: "wiring actual file upload... is left to whichever story needs
  it"). Encoding even a small PNG as a `data:` URL runs to thousands of
  characters and the backend would reject it outright. The editor therefore
  keeps a locally-picked file's `data:` URL in ephemeral state
  (`localLogoPreview`, read via `FileReader`) that only feeds the
  `ReceiptPreview`, plus a separate "Logo URL" text field (client-validated
  against the same 2048-char cap) for pasting an already-hosted URL, which
  is the only logo value Save ever actually persists. This is a real,
  visible product gap (an owner can preview a logo but not save the file
  itself) rather than something faked to look complete - a future story
  wiring real asset storage removes it.
- **Outlet capabilities render a client-owned known-key set
  (`qr_ordering`, `kiosk`, `token_queue`), not just whatever the backend
  returns.** `outlets.service.ts`'s `listCapabilities` only returns rows
  that have been explicitly toggled at least once ("an absent key means not
  yet toggled, left for the caller to render as its platform default" - the
  service's own comment); the backend's wiki says as much too ("no
  capability-catalogue validation... a future story that needs a fixed
  catalogue... can add one without touching this write path"). Without a
  client-side known set, a fresh outlet's `[]` response would render as "no
  capabilities configured" with no way to ever turn one on.
  `capability-state.ts#mergeCapabilities` renders one row per known key
  (defaulting an absent key to disabled) plus any extra/unknown key the
  backend does return, so a future capability this build doesn't know about
  still surfaces instead of being silently dropped.
- The Settings tab strip (`settings-tabs.tsx`) reuses the exact
  `Link` + `usePathname` active-link idiom `SidebarNav` already established,
  rather than reaching for Radix's `Tabs` primitive (available via the
  `radix-ui` dependency, unused elsewhere) - two destinations sharing one
  layout didn't justify a new pattern.
- **CAP-5's overlap policy is REJECT with 409, not auto-adjust** - the
  SPEC states this was an open product question left to the builder's
  judgment, and the backend's actual `floor-plan.service.ts` (read directly,
  `feature/34-floor-plan`) settled it: `assertNoOverlap` throws a
  `ConflictException({ code: 'table_overlap' })`, with its own comment
  explaining why (a silently-relocated table is a worse surprise mid-edit
  than an immediate "that spot is taken" the UI can show right where it was
  dropped). This build's UI was written to handle *either* outcome
  generically (snap-back-and-toast on failure, reconcile-to-server-value on
  a differing success) before that code existed; once it landed, the
  "server adjusted the position" branch was removed as dead code rather than
  left in for a case that can't occur.
- **The floor-plan GET returns everything in one call, not three** -
  `admin/v1/outlets/:outletId/floor-plan` (`floor-plan.controller.ts`/
  `.dtos.ts`, read directly) returns `{ floors, stations, printers }`
  together, with each floor carrying its own `tables` nested - there are no
  separate `.../stations` or `.../printers` list endpoints. An earlier pass
  (written before that code existed, following this file's own
  outlet-nested convention) assumed three separate GETs; `api.ts#fetchFloorPlan`
  now makes one call and flattens the nested shape into the flat
  `{ floors, tables, stations, printers }` the UI components want, so a
  table update only ever needs to look up one flat array by id.
- **A station's "no printer" acknowledgement is a one-time request flag,
  never a persisted column** - `updateStation`'s `noPrinterAcknowledged` is
  read once per request and discarded; the backend's own comment: "never
  silently save an unset printer." A station's actual no-printer state is
  simply `primaryPrinterId: null`. This is why `StationsPanel` treats an
  already-null station as pre-acknowledged on load rather than demanding
  the checkbox again every time the page opens.
- POST endpoints for creating floors/tables/printers/stations exist on the
  backend but are out of this story's scope (the design's T5 screen and
  EXPERIENCE.md describe laying out an *existing* floor plan and stations,
  not authoring floors/stations from scratch) - this UI only reads and
  updates (`PATCH`) what the backend already has.
- **The device list's response omits `appVersion`/`lastContactAt` even
  though the `Device` row carries both columns** (populated by CAP-6's own
  heartbeat ingestion) - `toDeviceView` in `restiq-backend/src/ops/devices/
  devices.service.ts`, shared by both the ops fleet view and the admin
  wrapper, doesn't map them into the response. Confirmed live: seeding a
  device with both fields set directly via Prisma and loading `/admin/
  devices` still showed "-"/"Never" for that row. `AdminDeviceView` marks
  both fields optional and `devices-table.tsx`/`formatLastSeen` fall back
  gracefully rather than assuming they're present - a real, unreconciled gap
  in the shared response shape (not this story's backend module to fix),
  flagged here rather than faked.
- The design mock's Printers table also shows Connection/Paper Width/
  live Online-Offline status/"Test print" columns with no backing field or
  endpoint anywhere in the backend (`Printer` carries only `id, outletId,
  name, renderMode`). Out of scope here: "printer status" is implemented as
  *assignment* status (which station, if any, has this printer as primary),
  the only real signal the current data model supports - not a fabricated
  connectivity indicator.
- The Code Chip's countdown is mirrored, not imported, from `src/app/ops/
  (shell)/devices/code-chip.tsx` - it isn't factored into a shared location
  on the ops side (confirmed via grep: only that directory's own dialog
  imports it), and the ops/admin route trees never import from each other
  (AD-4's boundary rule) regardless. The mock's QR-code glyph next to the
  code was deliberately not built: the already-shipped ops Code Chip this
  story mirrors has no QR code either, and the repo carries no QR
  dependency - matching the real, reviewed ops behavior over the raw mock
  pixels didn't justify adding one.

- **CAP-7's API was built against a provisional contract, then reconciled.**
  restiq-backend's staff/roles work (#38) had no branch and no Prisma model
  beyond `Role` at implementation time, so this story's first pass designed
  `api.ts`'s CAP-7 section from the admin realm's REST conventions rather
  than real DTOs. Once #38/#39 landed, the actual contract was read directly
  and reconciled: `GET /admin/v1/staff` returns `{ staff: [...] }` (not a
  bare array), `CreateStaffDto`/`UpdateStaffDto` use a single `name` field
  (not `firstName`/`lastName` - the Add Staff form keeps two fields for UX,
  `api.ts` concatenates them on the wire), role changes `PATCH
  /admin/v1/staff/:id` directly (no `/role` suffix), `issuePin` returns only
  `{ pin }`, and revoke is `POST /admin/v1/staff/:id/revoke-pin` (not
  `DELETE .../pin`). `PinStatus` also gained its real third value,
  `"revoked"` (the backend never clears `pinHash` on revoke, so a revoked
  PIN is distinct from a staff member who never had one). The
  role-permission matrix still can't be sourced from `GET /admin/v1/roles`
  (`Role` carries no permission metadata) and stays a static reference
  table, matching the render's intent. `staff.tsx`/`staff-state.ts`/
  `staff-table.tsx`/`api.ts` and their tests were all updated to match; the
  reconciliation also caught and fixed a mock-routing bug in
  `staff.test.tsx` itself (a `!url.includes("/pin")` exclusion missed
  `revoke-pin`, since it contains `-pin` not `/pin`, so a revoke call was
  silently misrouted to the create-staff mock branch).

## Live verification

CAP-10 was verified **live**, both servers up together against a shared
Postgres (`restiq_test`) - the backend's half (`feature/32-branding-
capabilities`) was a finished, pushed, single-commit branch with its
migration already applied to that database (checked `_prisma_migrations`
before touching anything, so no `prisma migrate`/`test:e2e` run of my own
was needed or risked stepping on it). Seeded a real tenant/outlet/JWT
directly via Prisma (mirroring the backend's own e2e fixture helpers),
exercised all five endpoints with `curl` first to confirm exact shapes
(`GET/PUT /admin/v1/branding`, `GET /admin/v1/outlets`,
`GET/PATCH /admin/v1/outlets/:id/capabilities`), then drove the real UI in a
browser against both running servers: the outlet switcher showed the real
seeded outlet name; the branding form round-tripped saved tokens
(color/font/corner-radius identical after a reload) and the live preview
updated instantly on a color-token edit before Save; the Capabilities tab
showed `qr_ordering` on (as toggled via `curl`) with `kiosk`/`token_queue`
correctly defaulted off, and clicking Kiosk Mode persisted through a reload.
Test data was deleted from the shared database afterward. Covered by
mocked-fetch component tests (`branding-editor.test.tsx`,
`capabilities-editor.test.tsx`, `outlet-switcher.test.tsx`) plus pure-logic
unit tests (`branding-state.test.ts`, `capability-state.test.ts`).

CAP-1/CAP-2 were verified against the real backend (`restiq-backend`, `localhost:8180`) during
development: confirmed exact request/response shapes for all four endpoints
by reading `src/admin/**` there and by exercising `GET /admin/v1/checklist`,
`POST /admin/v1/auth/accept-invite` and the T1 invite page end-to-end through
the running dev server and proxy (including a real `502 upstream_unreachable`
once the backend process stopped mid-session). The full success path
(T1 -> T2 -> Go Live) is covered by mocked-fetch component tests; a live
click-through of that exact path is a good follow-up once both PRs are
merged and both servers are up together.

CAP-3 (menu import) was **not** verified live: its backend module
(`AdminMenuImportController`, wired into `AdminModule`) exists only
uncommitted on the backend's `feature/28-menu-import` working tree, and the
`localhost:8180` server actually reachable during this story predates that
branch (`POST /admin/v1/menu-import/upload` 404s against it). Verification
here is code-matched only - the request/response shapes above were read
directly from that branch's controller, service and DTOs, not from the
originally sketched contract - plus the mocked-fetch component tests in
`menu-import.test.tsx` and `menu-import-state.test.ts`. A live click-through
(upload -> review -> edit -> commit -> checklist reflects it) is a follow-up
once that backend PR lands and both servers run together.

CAP-4 (menu management) was **not** verified end-to-end against live backend
data: its module (`restiq-backend/src/admin/menu/`) existed only uncommitted
on `feature/30-menu-management` throughout this story, sharing the same
Postgres database (`restiq_test`) its own migration and e2e-test scripts
write to - starting that backend myself risked stepping on the concurrent
backend session's DB state (a `prisma migrate` or `test:e2e` run mid-session
would have reset or altered the schema out from under a manual click-through)
rather than blocking on it. Verification here is code-matched, not live: the
contract was read directly from that branch's actual controllers, DTOs,
services, Prisma schema diff, and its own `test/menu-management.e2e-spec.ts`
(see Key decisions for what differed from an earlier SPEC-only draft),
implemented against exactly that, and covered by mocked-fetch component
tests (`item-drawer.test.tsx`, `menu-management.test.tsx`,
`eighty-six-toggle.test.tsx`) plus pure-logic unit tests (`menu-state.test.ts`,
`item-drawer-state.test.ts`, `price-schedule-state.test.ts`). What *was*
verified live, in a real browser against the running frontend
(`localhost:3100`, backend unreachable by design): the new `(shell)` route
group renders correctly (sidebar, active-nav state, warm amber theme) for
`/admin` (Dashboard placeholder), `/admin/menu`, and the other `ComingSoon`
destinations; `/admin/menu` shows the loading skeleton then a graceful
`LoadErrorPanel` with Retry on a `502 upstream_unreachable` (rather than a
crash) with a synthetic-but-unexpired `admin_session` cookie, confirming the
proxy's routing/auth gate and the page's own failure state both behave
correctly with no backend present. A full click-through (create an item with
a modifier group, edit its price, schedule a future change, toggle 86) is the
right follow-up once both PRs land and both dev servers run together against
a shared, quiescent database.

CAP-5 (floor plan & stations) was **not** verified end-to-end against live
backend data: its module (`restiq-backend/src/admin/floor-plan/`) was built
concurrently on `feature/34-floor-plan` and never reached a running
`localhost:8180` during this story (the backend server available locally had
no `DATABASE_URL` migrated for the new `floors`/`dining_tables`/`printers`/
`stations` tables). Verification here is code-matched, not live: the
contract - including the overlap policy - was read directly from that
branch's actual controller, DTOs, service, and Prisma schema diff (not the
originally sketched three-endpoint guess), implemented against exactly that,
and covered by mocked-fetch component tests (`floor-plan.test.tsx`,
`floor-plan-list-view.test.tsx`, `stations-panel.test.tsx`) plus pure-logic
unit tests (`floor-plan-state.test.ts` - drag/snap/clamp math, overlap rect
detection, station printer-requirement validation, floor/table grouping).
What *was* verified live, in a real browser against the running frontend
(`localhost:3100`, backend unreachable by design): `/admin/floor-plan`
mounts with no console/runtime errors, the outlet-scoped loader hits
`GET /admin/api/outlets`, gets a `502 upstream_unreachable` from the proxy
with no backend running, and degrades to the same graceful "no outlets"
empty state a legitimately outlet-less tenant would see - no crash, no
unhandled rejection. A full click-through (drag a table into an occupied
spot and see the reject-and-snap-back, assign a station's printer, load the
list-view fallback) is the right follow-up once both PRs land, the new
migration is applied, and both dev servers run together against a shared,
seeded database.

The create-affordance follow-up above (empty state, add-floor/table/station/
printer) closed that follow-up and *was* verified **live**, both servers up
together against the shared Postgres (`restiq_test`), backend build clean.
A brand-new tenant + outlet with zero floors/tables/stations/printers was
seeded directly via Prisma (mirroring `floor-plan.e2e-spec.ts`'s fixture
helpers) along with a real `OwnerInvite`, so sign-in went through the actual
`/admin/invite/:token` accept flow rather than a synthetic session cookie.
Driving the real UI end to end: the zero-floor outlet rendered the actual
empty state ("No floor plan yet" / "Add your first floor"); adding a floor
switched it to the canvas with the add-floor/add-table toolbar and an empty
Kitchen Routing panel with its own add-station/add-printer actions; adding a
table posted a real `201` to `POST .../floor-plan/tables` and rendered on the
canvas at its computed default position; adding a printer then a station
with that printer selected both posted real `201`s, and the station's
printer `<select>` reflected the assignment on reload. `GET /admin/v1/
checklist` (via the `/admin/api/checklist` proxy) confirmed
`{"step":"floor_plan","completed":true,...}` as a direct result of the UI
flow - the exact gap this story closes. Seeded data was deleted from the
shared database afterward.

CAP-6 (devices & printers) was verified **live**, both servers up together
against the shared Postgres (`restiq_test`) - the backend's half
(`feature/36-tenant-devices`) was a finished, pushed branch with its schema
already migrated. A stray `tsconfig.tsbuildinfo` left the backend's
`deleteOutDir`+incremental-build combo unable to regenerate `dist/` on
`nest start --watch` (an environment quirk unrelated to this story's code,
not touched again once diagnosed); deleting it and building once fixed it.
Ran the backend's own `admin-devices.e2e-spec.ts` (13 tests) and
`floor-plan.e2e-spec.ts` (19 tests) against real Postgres - both green.
Seeded a real tenant/outlet/two devices/two printers/one station directly
via Prisma and a signed `admin_session` JWT (mirroring the backend's own
e2e fixture helpers), then drove the real UI in a browser against both
running servers at `localhost:3100`: the device table rendered both seeded
devices with the Hub badge and "Enrolled" status; clicking "Enrol device",
picking a type, and submitting returned a real code from the real
`enrolment_codes` table with a genuine 15-minute TTL that visibly ticked
down (14:58 -> 14:49) after clicking Done; the printer panel showed the
seeded station assignment and fallback correctly, and changing a printer's
render mode to Bitmap fired a real `PATCH`, confirmed 200 in the dev-server
log and confirmed persisted with a direct `psql` read after. Test data was
deleted from the shared database afterward. See Key decisions above for the
`appVersion`/`lastContactAt` gap this live pass confirmed (seeded both
fields directly in Postgres; the UI still showed "-"/"Never", proving the
gap is in the backend's response mapping, not a frontend bug). Covered by
mocked-fetch component tests (`devices.test.tsx`, `devices-table.test.tsx`,
`generate-code-dialog.test.tsx`, `printer-config-panel.test.tsx`) plus
pure-logic unit tests (`devices-state.test.ts` - countdown math with fake
timers, last-seen formatting, printer-to-station assignment) and
`code-chip.test.tsx` (mirrors the ops Code Chip's own test suite).

CAP-7 (staff & roles) was **not** verified against a real backend at all -
unlike every other CAP module in this doc, restiq-backend#38 had no branch,
no controller, and no Prisma model to read at implementation time (checked
`git branch -a`/`gh pr list`/`gh issue view 38` on the backend repo directly;
issue open, unassigned, zero commits). There is nothing to code-match against
yet, so this is mocked-only: `staff.test.tsx` (loading/error states, add
staff, role-change confirm-and-persist, PIN revoke's plain-language modal
naming the person, cancel leaves state unchanged), `staff-table.test.tsx`,
`add-staff-dialog.test.tsx`, `permission-matrix.test.tsx`, and pure-logic
`staff-state.test.ts` (form validation incl. the closed-role-set rule,
`roleHasPermission`). Additionally verified live in a real browser against
the running frontend (`localhost:3100`, backend unreachable by design, a
synthetic-but-unexpired `admin_session` cookie): the shell renders `/admin/
staff` with the Staff nav item active and a graceful `LoadErrorPanel` on the
real `502 upstream_unreachable` with no backend present; then, with
`window.fetch` patched client-side to return fixture roles/staff (proving
only the browser rendering/interaction, not the network contract), the full
staff table, revoke-PIN confirm dialog (confirmed the exact required copy:
"This removes Priya Nair's access to the till. They won't be able to sign in
with their PIN."), and Add staff dialog all rendered correctly against the
DESIGN.md dark/amber tokens with visible focus rings. Reconciling the actual
request/response shapes against restiq-backend#38's real code once it lands
is required follow-up before this can be called verified, not optional
polish - flagged as this story's primary open risk.

CAP-9 (reports catalogue) was verified against the real backend contract two
ways. First, its own e2e suite (`test/reports-catalogue.e2e-spec.ts`, 13
tests) was run directly against real Postgres from this checkout - all
green, confirming the catalogue's honest `hasData`/`message` behavior, both
real CSV exports (including cross-tenant isolation and the empty-price/
unsupported-format edge cases), and the destinations list, independent of
anything this story wrote. Second, a real browser click-through against the
actual frontend code (`localhost:3100`) was driven through a local stub HTTP
server replaying the exact response shapes read from
`reports.controller.ts`/`reports.dtos.ts` - not the live NestJS binary
itself, since the backend's shared `dist/` directory was being concurrently
rebuilt and wiped by the backend-building agent's own watch processes in the
same checkout, making a same-directory NestJS instance unreliable to hold
still. That click-through confirmed: the category grid renders correctly
against the dark/amber theme (Sales Performance/Financial & Compliance/Menu
Engineering sections, matching the T9 render); the pending message and
"Export CSV" button render correctly per report; clicking Export CSV fires a
real `GET /admin/api/reports/menu-catalogue/export?format=csv` request that
returns `200 OK` (proving the proxy's new non-JSON pass-through works, not
just its unit tests); the Accounting Tools dialog fetches
`GET /admin/api/reports/export-destinations` live and lists all five
destinations as "Not connected"; and Escape closes the dialog. Covered by
mocked-fetch component tests (`reports.test.tsx`,
`export-destinations-dialog.test.tsx`) plus pure-logic unit tests
(`reports-state.test.ts`).

#### Table footprint & capacity (2026-09-02, restiq-web#124)

- A table's default footprint is derived from its seat capacity: side = clamp(40 + 12·seats, 56, 160) px, rectangles 1.5× as wide (`sizeForSeats` in `floor-plan-state.ts`), so a 2-top is visibly smaller than a 6-top on the canvas.
- Every canvas tile shows its label and "N seats"; width/height are editable per table in the list view (`PATCH .../floor-plan/tables/:id` already accepted them).

## Settings ▸ Agreement - read and sign the platform agreement (issue #192)

- **Intent:** the owner reads the current platform agreement in full, signs
  it by typing their name and confirming consent, and can always see what
  they signed and when; a newly published version re-opens signing without
  losing the earlier record.
- **Built:** `/admin/settings/agreement` (`settings/agreement/page.tsx` wraps
  `settings/agreement-signer.tsx`; fourth `SettingsTabs` entry,
  `settings-tab-agreement`). Loads `GET /admin/api/agreement`
  (restiq-backend#133's `OwnerAgreementView`: `current` with body,
  `signature` for the current version, `history` of every signature). The
  current version renders as title, "Version N · published …" and the text
  in a `whitespace-pre-wrap` block (`agreement-body`) - no markdown
  rendering, owners see exactly what the operator entered. When unsigned,
  a form (`agreement-sign-form`) asks for the full name
  (`agreement-signer-name`) and a consent checkbox (`agreement-accept`);
  `agreement-sign` stays disabled until both are present and while the
  request is in flight (pessimistic - legal record). `POST
  /admin/api/agreement/:versionId/sign` with `{ signerName, accepted: true }`
  replaces the form with the signed panel (`agreement-signed`: signer,
  time, email, full SHA-256 evidence hash) and toasts. A 409
  (`already_signed` / `stale_version`) means the server's view moved on, so
  the screen shows the backend's message and reloads instead of guessing;
  any other failure keeps the form with a retry toast. Signatures on older
  versions list under "Previously signed" (`agreement-history-N`); the
  current signature is never repeated there. Empty state
  (`agreement-empty`) when nothing has been published.
- **Not built:** a pending-agreement banner elsewhere in the shell, gating
  go-live on a signature, PDF download.

## List pagination (issue #255)

- Client-side, 20 rows per page: `src/lib/pagination.ts#paginate` (pure,
  clamps the page, reports `from–to of total`) and
  `src/components/pagination.tsx` (`usePagination(list, resetKey)` +
  `PaginationControls`). The controls render only when there is more than one
  page; a change of `resetKey` (the Menu passes `category|search`) returns
  to page 1. Applied to the Menu items table (`menu-pagination`), Staff
  (`staff-pagination`) and Devices (`devices-pagination`). Lists that already
  page through a backend cursor (Reports ▸ Payments) keep their Load more.
## Menu ▸ Browse directory - import from the product directory (issue #245)

- **Intent:** an owner picks ready-made products from the platform directory
  instead of typing every item, then edits the copies freely.
- **Built:** a "Browse directory" button beside Import on `/admin/menu` (and
  in the empty state) opens `src/app/admin/(shell)/menu/directory-dialog.tsx`:
  search (`useDeferredValue`, no debounce library), tag chips from
  `GET menu/directory/tags`, a checkbox list with photo/initial, name,
  category, veg marker, tags and suggested price, and an "Import N items"
  button. The backend scopes the list to the tenant's currency, so an Indian
  tenant never sees AUD products. On success the menu drops its local
  item/category overrides and refetches, so new categories appear in the
  sidebar; a name collision inside a category surfaces the backend's 409
  message as an error toast and keeps the dialog open.
- **API:** `GET admin/v1/menu/directory?q=&tag=`, `GET .../tags`,
  `POST .../import { productIds[] }` (`api.ts`: `directoryPath`,
  `importDirectoryProducts`).
- **Tests:** `directory-dialog.test.tsx` (search + tag filter, ticking,
  import payload and count callback; 409 keeps the dialog open).
## Menu photos + Menu Photos setting (issue #230)

- **Upload:** Menu ▸ item drawer ▸ Upload photo (browser-resized JPEG, see #218).
- **Where they show:** owner Menu table (thumbnail, initial when none), POS
  order-taking and counter tiles, QR menu + item detail, kiosk tiles.
- **Turn off:** Settings ▸ Capabilities ▸ **Menu Photos** (`menu_photos`, per outlet,
  on by default). Off = the backend returns `photoUrl: null` on POS and guest menus
  (restiq-backend#148), so staff and guests see names only. The owner Menu table
  keeps its thumbnails so photos can still be managed.

## First-run fixes (issue #312, 2026-10-08)

- **Go-live checklist.**
  - Floor plan and menu have no automatic "done" signal (only devices and staff do), so each link step also has **Mark as done**.
  - A tenant that is already live sees "You're live"; it goes live on its first sale (restiq-backend#189).
  - The sidebar's **Setup** item returns to the checklist.
- **Agreement banner.** It shows on every console page until the current agreement version is signed.
- **Dashboard.** Only **Sales today** is shown, because margin, labour and waste have no data source. "As of" uses the viewer's clock.
- **Branding.** The logo is saved as a URL; the backend stores no uploaded files.

## Service mode - an operator inside the console (issue #449)

- **Getting in:** `POST /admin/auth/service` (public, form body `code`) swaps the Platform Console's handoff code for a 1-hour admin token via `POST /admin/v1/auth/service-session`, sets `admin_session` (same flags as sign-in, max-age at most 3600) and redirects to `/admin`. Any failure goes to `/admin/login?service=expired` with no cookie.
- **The bar:** `admin/service-mode.tsx`. `AdminTenantProvider` loads `GET tenant` once per page and shares it; `ServiceModeBar` shows when `service` is set: restaurant, operator email, "Ends in N min" (refreshed every minute) and **Exit service mode**. Mounted in the shell layout (above sidebar and top bar) and on the setup checklist (`onboarding/page.tsx`), not on the public login, invite or reset pages. Hidden in print. Not pinned on scroll, so the sticky sidebar is untouched.
- **Owner-only actions:** the agreement can be read but not signed (`agreement-owner-only`), card readers can't be ordered (`reader-order-owner-only`), and the "please sign" strip is hidden. The API refuses these and logout with 403 `service_mode_forbidden` anyway.
- **Leaving:** the bar's button and the sidebar's (relabelled) Sign out post to `/admin/auth/logout`. For an `svc: true` token it skips the API logout (that would end the owner's sessions), clears the cookie and shows "Service mode ended. You can close this tab."

- **Finishing setup later (issue #557):** until the restaurant is live, the Dashboard shows "Finish setting up (N of 5 done)" with **Continue setup** (`dashboard-setup-banner`, `dashboard/setup-banner.tsx`, one extra `GET checklist`), and every checklist step link carries `?from=setup` so Outlet details, Floor plan, Devices and Staff show **Back to setup** (`back-to-setup-link`, `(shell)/back-to-setup-link.tsx`).

## Phone tables, quick date ranges, switches, plain words (issue #572)

- **Staff on a phone:** below 640px Email and the POS PIN column step aside; the PIN status shows under the name (`staff-pin-status-phone-<id>`) and Reset PIN / Revoke access stack, so the actions fit at 390px. The "Swipe the table sideways" hint (`staff-scroll-hint`) shows only when the Outlets column appears (more than one outlet).
- **Devices on a phone:** below 640px App Version and Last Seen step aside, with the same scroll hint (`devices-scroll-hint`).
- **Reports date range:** Payments and Top items have **Today**, **Yesterday**, **Last 7 days** (counts today) and **This month** buttons (`report-range-today`, `-yesterday`, `-7d`, `-month`) above the From/To inputs. They set both dates in the outlet's time zone (`quickRange` in `reports/date-range-filter.tsx`).
- **Switches:** the menu "Available" switch and the Capabilities switch keep their small track but the button is at least 44px tall, and the state is in words: "Available" / "Sold out" under the menu switch (`item-86-state-<id>`), "On" / "Off" beside the capability switch (`capability-state-<key>`).
- **Plain words:** a tax number already on file elsewhere says "Already registered to another business"; the checklist step reads "Add your staff"; the menu import button reads "Add to menu".
