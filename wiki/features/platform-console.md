# Platform Console (internal ops) - web

The cross-tenant operator surface at `/ops` (separate `ops` JWT auth realm -
see [testing-credentials.md](../testing-credentials.md#1-platform-console-internal-ops--ops)
for the demo login). Every mutation on this surface goes through the reusable
confirm-modal-with-required-reason (`ConfirmReasonDialog`) so the reason lands
in the audit trail.

## Capabilities

- **O2** Dashboard - KPI tiles that load, fail and retry independently.
- **O3** Tenant directory - server-side sort/filter/pagination DataTable.
- **CAP-2 / O4** Tenant onboarding wizard.
- **O5** Tenant detail - tab-bar page (overview, outlets, devices,
  subscription, capabilities, branding, owners) plus lifecycle actions
  (activate/deactivate/reactivate/delete).
- **CAP-4** Device fleet - fleet-wide and tenant-scoped views.
- **CAP-5 / O7** Subscription operations - plan/invoices/arrears, suspend/
  reactivate.
- **CAP-6 / O8** Sync health monitor - severity-sorted fleet table.
- **CAP-7 / O9** Dead-letter queue - filterable browse of permanently-
  rejected ops with replay.

## What's built

- `src/app/ops/(shell)/tenants/tenants-table.tsx` - O3 directory, filterable
  by status (`provisioning` / `active` / `inactive`), country, plan, health.
- `src/app/ops/(shell)/tenants/[id]/detail.tsx` - O5 detail page.
- `src/app/ops/(shell)/confirm-reason-dialog.tsx` - the shared confirm-with-
  reason modal every mutation on this surface uses.

### Tenant lifecycle actions (issue #146)

The tenant status enum is `provisioning | active | inactive`, plus a soft
delete (`deletedAt` set, hidden from the directory). Detail-page actions,
each behind the reason dialog and calling `restiq-backend`'s `ops/v1/tenants/
:id/*` routes:

| Status shown | Action available | Route |
|---|---|---|
| `provisioning` | Activate tenant | `POST /activate` |
| `active` | Deactivate | `POST /deactivate` |
| `inactive` | Reactivate | `POST /reactivate` |
| any (non-deleted) | Delete tenant | `DELETE /:id` (soft delete) |

Delete additionally requires an "I understand this is permanent" checkbox
(`ConfirmReasonDialog`'s optional `confirmCheckboxLabel`) before the submit
button enables - a plain reason is not enough for an irreversible action. On
success the console navigates back to `/ops/tenants` since the tenant no
longer belongs on its own detail page. A `409 tenant_has_open_activity` (open
orders/bills) or `invalid_transition` from the backend surfaces as an error
toast with the backend's own message; the page and dialog state are left as
they were so the operator can read the reason and retry or cancel.

### GST applicable + rate (issue #148)

The O4 wizard's Tax & Compliance step (`steps.tsx#TaxStep`) gained a `GST
applicable` toggle (`onb-gst-applicable`, the same `ToggleField` composition
scheme already used) placed above the Tax profile fields. Turning it off
hides both the `GST rate %` number input (`onb-gst-rate`, 0-100, 0.5 step)
and the India-only Composition scheme toggle - there is no rate to seed and
nothing to enable a scheme against. Switching country resets the rate to that
country's default (`DEFAULT_GST_RATE`: 5% for IN, 10% for AU), same as the
existing tax-profile/registration-number reset. `validateTax` requires a
numeric 0-100 rate only when applicable; `toSubmitPayload` sends
`tax.gstRegistered` always, and `tax.gstRatePercent` (as a `number`) only when
applicable - matching `restiq-backend`'s wizard submit contract.

O5 Tenant Detail's Overview tab (`tabs.tsx#OverviewTab`) gained a fifth stat
card, `overview-gst`, reading the first `taxRegistrations` entry: "Applicable
· `<rate>`%" when `gstRegistered` is true and a rate is set, "Applicable" when
registered with no rate on file, otherwise "Not applicable". Same shape as the
owner console's tax registration editor - see
[Tenant Admin's Tax Registration section](tenant-admin.md#settings--tax-registration-issue-140)
for the `gstRatePercent` GET/PUT field this reads from.

### Agreements (issue #192, restiq-backend#133)

`/ops/agreements` (`src/app/ops/(shell)/agreements/agreements-index.tsx`,
nav item `ops-nav-agreements`): the platform's agreement versions newest
first (version, title, publisher, published-at, signature count; the newest
row carries a "current" marker), each row expanding (`agreement-expand-N`)
to lazily load `GET ops/v1/agreements/:id` and show the full text. Above the
table, a publish form (`agreement-title`, `agreement-body`,
`agreement-publish` - disabled until both are non-blank) whose submit opens
`ConfirmReasonDialog`; the reason travels in the `POST ops/v1/agreements`
body with title and text and lands in the control-plane audit trail. On
success the form clears, the list refetches, and a toast names the new
version; on failure the dialog and form stay so the operator can read the
backend's message. There is deliberately no edit or delete - a published
version is immutable and stays signable-history forever.

O5 Tenant Detail gains an eighth tab, **Agreements**
(`tenants/[id]/agreements-tab.tsx`, `tenant-tab-agreements`), reading
`GET ops/v1/tenants/:id/agreements`: a `StatusBadge` for
`signed` / `pending` / `no_agreement` against the current version
(`agreement-status`, `agreement-current`) and a read-only signature table
(`agreement-signature-N`: version, signer name + email, signed-at, and the
first 12 characters of the SHA-256 evidence hash with the full hash in the
`title`). Only the owner can sign, from their own console.

## First-run polish (issue #310, 2026-10-08)

- **Dashboard.** It shows real KPIs: devices heard from in the last hour, and failed syncs (restiq-backend#189). An empty tenant list offers "Onboard your first tenant".
- **Navigation.**
  - Subscriptions is removed; use the tenant's Subscription tab.
  - "Dead-Letter Queue" is now **Failed syncs**.
  - Catalog's page title matches the menu item.
- **Tenant detail.**
  - The Capabilities tab is a read-only view of each outlet's real switches (restiq-backend#191). The owner sets them.
  - The Branding tab is gone; the owner has the same editor.
  - Delete tenant lives in a Danger zone at the bottom.
  - Region reads "India (Mumbai)".
- **Wizard.**
  - Plan prices follow the tenant's market. India shows "Price on quote" until ₹ prices are set in `wizard-state.ts`'s `PLAN_MONTHLY_PRICE`.
  - Standard is recommended for one outlet and Enterprise for more.
  - Fixed fields lose their errors as you type.
  - The owner step starts from the primary contact.
  - The success screen's main button opens the new tenant ("Open <name>", `/ops/tenants/<id>`). If the backend sends no tenant id, only "Go to Tenants" and "Onboard another tenant" show (#504).

## Integration points for later stories

- `ConfirmReasonDialog`'s `confirmCheckboxLabel` prop is reusable for any
  future irreversible action that shouldn't rely on the reason field alone.

## Key decisions

- Deactivate/reactivate/delete share one `lifecycleAction` union + one dialog
  instance in `detail.tsx` (mirrors `subscription-tab.tsx`'s
  suspend/reactivate `confirmKind` pattern) rather than one dialog per
  action, so there is exactly one place that renders the confirm modal.

## List pagination (issue #255)

- Sync Health (`sync-health-pagination`, resets on the rejections filter) and
  Subscriptions (`subscriptions-pagination`) page client-side, 20 per page,
  through the shared `src/components/pagination.tsx`. Tenants, Devices and
  the DLQ already page through the backend cursor and are unchanged.
## Catalog - the product directory tenants copy from (issue #245)

- **Intent:** operators keep one platform-wide list of products; a tenant
  owner searches it and imports copies into their own menu, then edits them
  like any other item. Nothing links back, so a tenant's edits never touch
  the directory and a directory edit never changes a tenant's menu.
- **Built:** `/ops/catalog` (`src/app/ops/(shell)/catalog/catalog-index.tsx`,
  nav entry `ops-nav-catalog`). Search box (`q` matches name, category or an
  exact tag), market select (All / India / Australia - a product's currency
  is its market), tag chips from `GET catalog/products/tags`, and a table
  with photo thumbnail, category, suggested price, tags and market. "Add
  product" and "Edit" open a centred dialog (`catalog-product-dialog`);
  `catalog-state.ts` shapes the form to the API (`validateProductForm`,
  `parseTags` lower-cases and de-duplicates comma-separated tags). "Delete"
  goes through the shared `ConfirmReasonDialog`; the reason travels as
  `?reason=` on the DELETE and lands in the control-plane audit row.
- **API:** `ops/v1/catalog/products` (list, POST, PATCH `:id`, DELETE `:id`)
  and `.../tags`, via the `/ops/api` pass-through. See restiq-backend's
  wiki (`platform-console.md` ▸ Product directory) for the contract.
- **Tests:** `catalog-state.test.ts` (form round-trip, validation, query
  string) and `catalog-index.test.tsx` (list + tag filter, add through the
  dialog with normalised payload, delete with reason).
- **Not built (by design):** photo upload (https URL only, until the item
  photo upload from #142 lands and the same regex can be shared), bulk CSV
  import into the directory, "which tenants imported this" counts.

## Tenant Payments tab - what Stripe still needs (issue #441)

The Stripe account card (`tenants/[id]/stripe-account-card.tsx`) shows the outstanding Stripe requirements as one collapsible line: total, how many are overdue and who they wait on. Opening it lists one row per title with a count (`groupRequirements` in `payments-state.ts`); a list of three rows or fewer starts open. Anything Stripe rejected is shown above the list so it is never hidden. Grouping is done in the web from the `requirements` array the API already returns.

## Open as store - service mode (issue #449)

An operator can open one restaurant's owner console for support, without the owner's password.

- **Where:** **Open as store** in the tenants list (Service column, outline amber) and in the tenant page header (before Activate/Deactivate/Reactivate). Disabled for an inactive tenant. In the list the button stops click and Enter from reaching the row.
- **Flow:** the confirm dialog asks for a reason (audited). On confirm the console opens a blank tab straight away (so popup blockers allow it), calls `POST tenants/:id/service-session { reason }` for a 60-second code, then POSTs the code in a hidden form to `/admin/auth/service` in that tab. The code is never put in a URL. On failure the blank tab closes and a toast explains (409: "This tenant is inactive. Reactivate it first.").
- **Where the form goes:** `serviceHandoffUrl` uses `https://<slug>.<NEXT_PUBLIC_BASE_DOMAIN>/admin/auth/service` only when the slug and base domain are valid and this console is itself served on the base domain; otherwise (localhost, a dev host, no slug) the same-origin path.
- **Ends:** after 1 hour, when the operator exits service mode in the owner tab, or when they sign out of the Platform Console (enforced by the API).

- **Address that does not answer (issue #451):** before posting the code, the console probes the restaurant's address (`fetch` in `no-cors` mode, 4 s). If it cannot be reached (no DNS or certificate, as on dev unless the address is set up by hand), the code is posted to the console's own `/admin/auth/service` instead.

## Small fixes (issue #553, 2026-12-12)

- A failed Switch to Live/Test keeps the dialog open with the reason kept; a cleared Business details field shows "Required"; Card readers says "Add an outlet first" when there are no outlets and offers a simulated reader only on the Stripe sandbox (`view.mode === "test"`); the Devices table names types in words (`DEVICE_TYPE_LABELS`); the Generate code drawer's labels are linked to their selects; Agreements and Mail inbox errors use `status-critical` (the only status red in `.ops-theme`).
- **Issue #558:** the new-tenant wizard's "Start over" asks "Discard the saved draft?" (Keep draft / Discard draft, `ConfirmReasonDialog` with `reasonRequired={false}`) and keeps the resume prompt with a toast if the delete fails; the Generate code drawer shows "Tenants could not be loaded" / "Outlets could not be loaded" with Retry, a disabled "Loading outlets..." while outlets load, and "This tenant has no outlets".
- **Issue #570 - Sync Health:** a background poll that changed no rows moves "Updated ... ago" silently (no chip); a failed poll shows "Updating paused" with `sync-health-retry` until a later poll works. The age reads "Ns ago", then "N min ago", then "N h ago" (`formatAge` in `sync-health/format.ts`).
- **Issue #570 - Stripe account card:** the Payments tab reloads its view when the console tab becomes visible again (back from "Continue on Stripe"), unless a save is in flight (`payments-tab.tsx`).
- **Issue #570 - Failed syncs:** the replay dialogs, error panel, empty state and device revoke warning say "Failed syncs" and "Changes that were already applied are skipped, never applied twice."; the rejection text shows as a second line in the Reason cell (`dlq-row-<id>-reason-text`) instead of a hover title.
