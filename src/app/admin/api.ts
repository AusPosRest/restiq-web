// Typed client-side access to the backend API via the /admin/api pass-through.
import type { ChecklistState } from "./checklist-state";
import type { MenuImportDraft, MenuImportEditableField } from "./menu-import-state";
import type {
  AllergenView,
  CategoryView,
  ComboView,
  CurrentPriceView,
  ItemView,
  ModifierGroupView,
  OutletView,
  PriceChannel,
} from "./(shell)/menu/menu-state";
import type { BrandingTokens } from "./(shell)/settings/branding-state";
import type { OutletCapabilityView } from "./(shell)/settings/capability-state";
import type { TaxRegistrationPatch, TaxRegistrationView } from "./(shell)/settings/tax-registration-state";
import type { DiningTableView, FloorPlanView, FloorView, PrinterRenderMode, PrinterView, StationView, TableShape } from "./(shell)/floor-plan/floor-plan-state";
import type { AdminDeviceView, DeviceType, EnrolmentCodeResult } from "./(shell)/devices/devices-state";
import type { RoleView, StaffView } from "./(shell)/staff/staff-state";
import { filenameFromContentDisposition, type ReportExport } from "./(shell)/reports/reports-state";
import type { PaymentsResponse } from "./(shell)/reports/payments-state";
import type { TopItemsResponse } from "./(shell)/reports/top-items-state";
import { leaveIfSessionEnded, SESSION_ENDED_MESSAGE } from "@/lib/session-ended";
import { fetchRetry } from "@/lib/fetch-retry";
import { API_FAILED_MESSAGE, API_UNREACHABLE_MESSAGE } from "@/lib/api-messages";

export class AdminApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    /** The whole error envelope, for errors that carry detail next to code/message (e.g. duplicate_items' `duplicates`). */
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

// restiq-web#502: what owners read when a request fails without a backend message.
export const ADMIN_API_UNREACHABLE_MESSAGE = API_UNREACHABLE_MESSAGE;
export const ADMIN_API_FAILED_MESSAGE = API_FAILED_MESSAGE;

export async function adminApi<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetchRetry(`/admin/api/${path}`, {
      ...init,
      headers: { "content-type": "application/json", ...init?.headers },
    });
  } catch {
    throw new AdminApiError(ADMIN_API_UNREACHABLE_MESSAGE, 0);
  }
  const body: unknown = res.status === 204 ? null : await res.json().catch(() => null);
  if (leaveIfSessionEnded(res, body, "/admin/login")) throw new AdminApiError(SESSION_ENDED_MESSAGE, 401, "unauthorized");
  if (!res.ok) {
    const error = (body as { error?: { code?: string; message?: string } & Record<string, unknown> } | null)?.error;
    throw new AdminApiError(error?.message ?? ADMIN_API_FAILED_MESSAGE, res.status, error?.code, error);
  }
  return body as T;
}

export function fetchChecklist(): Promise<ChecklistState> {
  return adminApi<ChecklistState>("checklist");
}

export function completeStep(step: string): Promise<ChecklistState> {
  return adminApi<ChecklistState>(`checklist/${step}`, { method: "PATCH", body: JSON.stringify({ completed: true }) });
}

export interface GoLiveOutcome {
  ok: boolean;
  tenantStatus?: string;
  missingSteps?: string[];
}

// go-live's failure shape carries missingSteps inside the error envelope, so
// this can't reuse adminApi's throw-on-!ok helper without losing that detail.
export async function goLive(): Promise<GoLiveOutcome> {
  let res: Response;
  try {
    res = await fetch("/admin/api/checklist/go-live", { method: "POST", headers: { "content-type": "application/json" } });
  } catch {
    return { ok: false };
  }
  const body: unknown = await res.json().catch(() => null);
  if (res.ok) {
    const tenant = (body as { tenant?: { status?: string } } | null)?.tenant;
    return { ok: true, tenantStatus: tenant?.status };
  }
  const error = (body as { error?: { missingSteps?: string[] } } | null)?.error;
  return { ok: false, missingSteps: error?.missingSteps };
}

// uploadMenuImport can't reuse adminApi: it must send a FormData body and let
// the browser set its own multipart content-type (with boundary) - adminApi
// always forces application/json.
export async function uploadMenuImport(file: File): Promise<MenuImportDraft> {
  const body = new FormData();
  body.append("file", file);
  let res: Response;
  try {
    res = await fetch("/admin/api/menu-import/upload", { method: "POST", body });
  } catch {
    throw new AdminApiError(ADMIN_API_UNREACHABLE_MESSAGE, 0);
  }
  const payload: unknown = await res.json().catch(() => null);
  if (leaveIfSessionEnded(res, payload, "/admin/login")) throw new AdminApiError(SESSION_ENDED_MESSAGE, 401, "unauthorized");
  if (!res.ok) {
    const error = (payload as { error?: { code?: string; message?: string } } | null)?.error;
    throw new AdminApiError(error?.message ?? "The upload failed", res.status, error?.code);
  }
  return payload as MenuImportDraft;
}

// PE-11: the open (uncommitted) draft the owner left, so the import page can resume it.
export function fetchLatestMenuImport(): Promise<{ draft: MenuImportDraft | null }> {
  return adminApi<{ draft: MenuImportDraft | null }>("menu-import/latest");
}

// The backend's PATCH takes a batch of per-item edits and returns the full,
// re-authoritative draft (same "no extra fetch needed" shape as the
// checklist's completeStep) - one field on one item is just a batch of one.
export function updateMenuImportItem(
  importId: string,
  itemId: string,
  field: MenuImportEditableField,
  value: string | number,
): Promise<MenuImportDraft> {
  return adminApi<MenuImportDraft>(`menu-import/${importId}`, {
    method: "PATCH",
    body: JSON.stringify({ items: [{ id: itemId, [field]: value }] }),
  });
}

// Drops a draft row before commit, e.g. one already on the menu (issue #247).
export function removeMenuImportItem(importId: string, itemId: string): Promise<MenuImportDraft> {
  return adminApi<MenuImportDraft>(`menu-import/${importId}`, {
    method: "PATCH",
    body: JSON.stringify({ items: [], removeIds: [itemId] }),
  });
}

export interface MenuImportCommitResult {
  importId: string;
  committedAt: string;
  categories: Array<{ id: string; name: string }>;
  items: Array<{ id: string; name: string; shortName: string; categoryId: string; price: { id: string; priceMinor: number; currency: string } }>;
}

export function commitMenuImport(importId: string): Promise<MenuImportCommitResult> {
  return adminApi<MenuImportCommitResult>(`menu-import/${importId}/commit`, { method: "POST" });
}

// --- CAP-4 Menu Management. Verified against restiq-backend's actual
// admin/v1/menu working tree (feature/30-menu-management, read directly -
// src/admin/menu/*.controller.ts/*.dtos.ts - not a summarized contract).
// Notably: modifier groups and allergens are tenant-wide catalogs an item
// only references by id; a price is written and read per (item, variant?,
// channel, outlet?) - there is no bulk "menu with prices" or "list an item's
// scheduled prices" endpoint, so this client fetches price per line and
// tracks a just-scheduled change locally (see menu-state.ts's file header
// and PendingPriceInfo) rather than pretending the backend can list it. There
// is also no outlets-listing endpoint anywhere in the admin realm yet (not
// just this story) - fetchOutlets calls the path CAP-10 lands it at
// (`GET /admin/v1/outlets`, verified directly against
// src/admin/outlets/outlets.controller.ts on feature/32-branding-
// capabilities); the outlet switcher and per-outlet features degrade to "no
// outlets" until that story merges.

export function fetchOutlets(): Promise<OutletView[]> {
  return adminApi<OutletView[]>("outlets");
}

export function fetchCategories(): Promise<CategoryView[]> {
  return adminApi<CategoryView[]>("menu/categories");
}

export function createMenuCategory(name: string): Promise<CategoryView> {
  return adminApi<CategoryView>("menu/categories", { method: "POST", body: JSON.stringify({ name }) });
}

export function fetchItems(categoryId?: string): Promise<ItemView[]> {
  return adminApi<ItemView[]>(categoryId ? `menu/items?categoryId=${encodeURIComponent(categoryId)}` : "menu/items");
}

export interface NewVariantInput {
  name: string;
  /** restiq-backend#211: the variant is created with its price (every channel). */
  priceMinor?: number;
  currency?: string;
  /** On an item's first variant: the name its existing price is kept under (default "Regular"). */
  basePortionName?: string;
}

export interface CreateItemInput {
  categoryId: string;
  name: string;
  shortName: string;
  vegMarker?: "veg" | "non_veg";
  /** Max 300 chars; shown to guests on the QR menu. */
  description?: string;
  stationId?: string;
  variants?: NewVariantInput[];
  modifierGroupIds?: string[];
  allergenIds?: string[];
}

export function createMenuItem(input: CreateItemInput): Promise<ItemView> {
  return adminApi<ItemView>("menu/items", { method: "POST", body: JSON.stringify(input) });
}

export interface UpdateItemInput {
  name?: string;
  shortName?: string;
  categoryId?: string;
  /** null removes the photo (restiq-backend#142). */
  photoUrl?: string | null;
  vegMarker?: "veg" | "non_veg" | null;
  /** null clears it. */
  description?: string | null;
}

export function updateMenuItem(itemId: string, input: UpdateItemInput): Promise<ItemView> {
  return adminApi<ItemView>(`menu/items/${itemId}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function setItemAvailability(itemId: string, available: boolean): Promise<ItemView> {
  return adminApi<ItemView>(`menu/items/${itemId}/availability`, { method: "PATCH", body: JSON.stringify({ available }) });
}

// Issue #248: the backend archives rather than deletes, so past bills keep the item.
export function deleteMenuItem(itemId: string): Promise<null> {
  return adminApi<null>(`menu/items/${itemId}`, { method: "DELETE" });
}

export function addVariant(itemId: string, input: NewVariantInput): Promise<ItemView> {
  return adminApi<ItemView>(`menu/items/${itemId}/variants`, { method: "POST", body: JSON.stringify(input) });
}

/** PE-21: which kitchen station gets this item's tickets; null = the outlet's first station. */
export function setItemStation(itemId: string, stationId: string | null): Promise<ItemView> {
  return adminApi<ItemView>(`menu/items/${itemId}/station`, { method: "PATCH", body: JSON.stringify(stationId ? { stationId } : {}) });
}

export function removeVariant(itemId: string, variantId: string): Promise<ItemView> {
  return adminApi<ItemView>(`menu/items/${itemId}/variants/${variantId}`, { method: "DELETE" });
}

export function replaceItemModifierGroups(itemId: string, modifierGroupIds: string[]): Promise<ItemView> {
  return adminApi<ItemView>(`menu/items/${itemId}/modifier-groups`, { method: "PUT", body: JSON.stringify({ modifierGroupIds }) });
}

export function replaceItemAllergens(itemId: string, allergenIds: string[]): Promise<ItemView> {
  return adminApi<ItemView>(`menu/items/${itemId}/allergens`, { method: "PUT", body: JSON.stringify({ allergenIds }) });
}

export function setOutletAvailability(itemId: string, outletId: string, available: boolean): Promise<{ itemId: string; outletId: string; available: boolean }> {
  return adminApi(`menu/items/${itemId}/outlets/${outletId}/availability`, { method: "PUT", body: JSON.stringify({ available }) });
}

export function clearOutletAvailability(itemId: string, outletId: string): Promise<void> {
  return adminApi<void>(`menu/items/${itemId}/outlets/${outletId}/availability`, { method: "DELETE" });
}

export interface CreatePriceInput {
  variantId?: string;
  /** Omitted = every channel (the owner console sets one price per item). */
  channel?: PriceChannel;
  outletId?: string;
  priceMinor: number;
  currency: string;
  effectiveAt?: string;
  reason: string;
}

export interface ItemPriceView extends CurrentPriceView {
  id: string;
  createdAt: string;
}

export function createItemPrice(itemId: string, input: CreatePriceInput): Promise<ItemPriceView> {
  return adminApi<ItemPriceView>(`menu/items/${itemId}/prices`, { method: "POST", body: JSON.stringify(input) });
}

export function fetchModifierGroups(): Promise<ModifierGroupView[]> {
  return adminApi<ModifierGroupView[]>("menu/modifier-groups");
}

export interface CreateModifierGroupInput {
  name: string;
  minSelections: number;
  maxSelections: number;
  modifiers?: Array<{ name: string; priceMinor?: number }>;
}

export function createModifierGroup(input: CreateModifierGroupInput): Promise<ModifierGroupView> {
  return adminApi<ModifierGroupView>("menu/modifier-groups", { method: "POST", body: JSON.stringify(input) });
}

export function addModifier(groupId: string, name: string, priceMinor: number): Promise<ModifierGroupView> {
  return adminApi<ModifierGroupView>(`menu/modifier-groups/${groupId}/modifiers`, { method: "POST", body: JSON.stringify({ name, priceMinor }) });
}

export function fetchAllergens(): Promise<AllergenView[]> {
  return adminApi<AllergenView[]>("menu/allergens");
}

export function createAllergen(name: string): Promise<AllergenView> {
  return adminApi<AllergenView>("menu/allergens", { method: "POST", body: JSON.stringify({ name }) });
}

export function fetchCombos(): Promise<ComboView[]> {
  return adminApi<ComboView[]>("menu/combos");
}

// restiq-backend#160: a combo is saved whole - fields and every slot.
export interface SaveComboInput {
  name: string;
  categoryId?: string;
  priceMinor: number;
  currency: string;
  photoUrl?: string;
  available: boolean;
  slots: Array<{ name: string; pickCount: number; options: Array<{ itemId: string; variantId?: string; upchargeMinor?: number }> }>;
}

export function saveCombo(comboId: string | null, input: SaveComboInput): Promise<ComboView> {
  return comboId
    ? adminApi<ComboView>(`menu/combos/${comboId}`, { method: "PUT", body: JSON.stringify(input) })
    : adminApi<ComboView>("menu/combos", { method: "POST", body: JSON.stringify(input) });
}

export function archiveCombo(comboId: string): Promise<void> {
  return adminApi<void>(`menu/combos/${comboId}`, { method: "DELETE" });
}

// --- CAP-10 Branding & capabilities. Verified against restiq-backend's
// actual admin/v1/branding and admin/v1/outlets working tree
// (feature/32-branding-capabilities, read directly - not a summarized
// contract, same discipline as CAP-3/CAP-4). Notably: branding.dtos.ts's
// BrandingView is a *flat* token set (primaryColor/secondaryColor/
// accentColor/surfaceColor/font/cornerRadiusPx/logoUrl/receiptHeader/
// receiptFooter), not the `{ colors: {...} }` nesting assumed before that
// code existed, and PUT merges whatever fields are sent into the tenant's
// existing branding_tokens JSON rather than replacing it wholesale - see
// branding-state.ts's file header. Outlet capabilities live in a new,
// outlet-scoped `outlet_capabilities` table (distinct from the pre-existing,
// tenant-wide `TenantCapability`) and only ever return rows that have been
// explicitly toggled - see capability-state.ts's mergeCapabilities for how
// the UI fills in the rest as disabled-by-default.

// GET is read via useAdminLoad("branding") directly (that hook exists
// precisely for this GET-and-render shape and had no caller yet).

export function saveBranding(tokens: BrandingTokens): Promise<BrandingTokens> {
  return adminApi<BrandingTokens>("branding", { method: "PUT", body: JSON.stringify(tokens) });
}

export function fetchOutletCapabilities(outletId: string): Promise<OutletCapabilityView[]> {
  return adminApi<OutletCapabilityView[]>(`outlets/${outletId}/capabilities`);
}

export function setOutletCapability(outletId: string, key: string, enabled: boolean): Promise<OutletCapabilityView> {
  return adminApi<OutletCapabilityView>(`outlets/${outletId}/capabilities/${key}`, {
    method: "PATCH",
    body: JSON.stringify({ enabled }),
  });
}

// Issue #329: owner-editable outlet name/address/timezone. Outlet type is
// set at provisioning and never sent here.
export interface UpdateOutletInput {
  name?: string;
  address?: string;
  timezone?: string;
}

export function updateOutlet(outletId: string, input: UpdateOutletInput): Promise<OutletView> {
  return adminApi<OutletView>(`outlets/${outletId}`, { method: "PATCH", body: JSON.stringify(input) });
}

// --- CAP-5 Floor plan & stations. Verified against restiq-backend's actual
// admin/v1/floor-plan working tree (feature/34-floor-plan,
// src/admin/floor-plan/floor-plan.controller.ts / .dtos.ts, read directly -
// not a summarized contract, same discipline as CAP-4/CAP-10). Notably: the
// single GET returns floors, stations AND printers together in one payload
// (no separate stations/printers list endpoints exist) with each floor
// carrying its own tables nested - fetchFloorPlan flattens that into the
// {floors, tables, stations, printers} shape floor-plan-state.ts's UI
// components want, so a table move only ever needs to look up one flat
// array by id. See floor-plan-state.ts's file header for the overlap-policy
// (reject, not auto-adjust) and no-printer-acknowledgement facts this
// contract carries.

interface FloorPlanApiFloor extends FloorView {
  tables: DiningTableView[];
}

interface FloorPlanApiResponse {
  floors: FloorPlanApiFloor[];
  stations: StationView[];
  printers: PrinterView[];
}

export async function fetchFloorPlan(outletId: string): Promise<FloorPlanView> {
  const data = await adminApi<FloorPlanApiResponse>(`outlets/${outletId}/floor-plan`);
  return {
    floors: data.floors.map(({ id, name, sortOrder }) => ({ id, name, sortOrder })),
    tables: data.floors.flatMap((floor) => floor.tables),
    stations: data.stations,
    printers: data.printers,
  };
}

export interface UpdateTableInput {
  label?: string;
  x?: number;
  y?: number;
  shape?: TableShape;
  seatCapacity?: number;
  width?: number;
  height?: number;
}

export function updateTable(outletId: string, tableId: string, input: UpdateTableInput): Promise<DiningTableView> {
  // The backend nests floor-plan mutations under .../floor-plan/ - the create*
  // calls below already do; this one and updateStation had dropped it, so every
  // table move 404'd (issue #106).
  return adminApi<DiningTableView>(`outlets/${outletId}/floor-plan/tables/${tableId}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

// issue #109: rename/delete affordances for floors and tables, against
// restiq-backend#92's UpdateFloorDto/DELETE (landing in parallel) - a rename
// is just UpdateFloorDto{name}, and both deletes return 204 with no body.
export function updateFloor(outletId: string, floorId: string, input: { name?: string }): Promise<FloorView> {
  return adminApi<FloorView>(`outlets/${outletId}/floor-plan/floors/${floorId}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteFloor(outletId: string, floorId: string): Promise<void> {
  return adminApi<void>(`outlets/${outletId}/floor-plan/floors/${floorId}`, { method: "DELETE" });
}

export function deleteTable(outletId: string, tableId: string): Promise<void> {
  return adminApi<void>(`outlets/${outletId}/floor-plan/tables/${tableId}`, { method: "DELETE" });
}

export interface UpdateStationInput {
  ageingThresholdMinutes?: number;
  primaryPrinterId?: string | null;
  fallbackPrinterId?: string | null;
  /** Required (true) whenever this request would leave primaryPrinterId null - the backend's own printer_required rule, see floor-plan-state.ts. */
  noPrinterAcknowledged?: boolean;
}

export function updateStation(outletId: string, stationId: string, input: UpdateStationInput): Promise<StationView> {
  return adminApi<StationView>(`outlets/${outletId}/floor-plan/stations/${stationId}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteStation(outletId: string, stationId: string): Promise<void> {
  return adminApi<void>(`outlets/${outletId}/floor-plan/stations/${stationId}`, { method: "DELETE" });
}

export interface StarterSetupResult {
  type: string;
  stationsCreated: string[];
  tablesCreated: number;
  capabilitiesSet: string[];
}

/** Builds the outlet type's starting stations, tables and switches; safe to repeat - it only adds what is missing. */
export function applyStarterSetup(outletId: string): Promise<StarterSetupResult> {
  return adminApi<StarterSetupResult>(`outlets/${outletId}/starter-setup`, { method: "POST" });
}

export function updatePrinter(outletId: string, printerId: string, renderMode: PrinterRenderMode): Promise<PrinterView> {
  return adminApi<PrinterView>(`outlets/${outletId}/floor-plan/printers/${printerId}`, {
    method: "PATCH",
    body: JSON.stringify({ renderMode }),
  });
}

// --- Floor/table/station/printer creation. Same create endpoints
// as the rest of this section (feature/34-floor-plan's
// AdminFloorPlanController, read directly) - thin POST wrappers, no new
// response shape to reconcile.

export function createFloor(outletId: string, input: { name: string; sortOrder?: number }): Promise<FloorView> {
  return adminApi<FloorView>(`outlets/${outletId}/floor-plan/floors`, { method: "POST", body: JSON.stringify(input) });
}

export interface CreateTableInput {
  floorId: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  shape: TableShape;
  seatCapacity: number;
}

export function createTable(outletId: string, input: CreateTableInput): Promise<DiningTableView> {
  return adminApi<DiningTableView>(`outlets/${outletId}/floor-plan/tables`, { method: "POST", body: JSON.stringify(input) });
}

export interface CreateStationInput {
  name: string;
  ageingThresholdMinutes: number;
  primaryPrinterId?: string | null;
  fallbackPrinterId?: string | null;
  /** Required (true) whenever this request would leave primaryPrinterId null - see UpdateStationInput above. */
  noPrinterAcknowledged?: boolean;
}

export function createStation(outletId: string, input: CreateStationInput): Promise<StationView> {
  return adminApi<StationView>(`outlets/${outletId}/floor-plan/stations`, { method: "POST", body: JSON.stringify(input) });
}

export function createPrinter(outletId: string, input: { name: string; renderMode: PrinterRenderMode }): Promise<PrinterView> {
  return adminApi<PrinterView>(`outlets/${outletId}/floor-plan/printers`, { method: "POST", body: JSON.stringify(input) });
}

// --- CAP-6 Devices & printers. Verified against restiq-backend's actual
// admin/v1/outlets/:outletId/devices working tree (feature/36-tenant-
// devices, src/admin/devices/devices.controller.ts, read directly - not a
// summarized contract, same discipline as CAP-4/CAP-5/CAP-10). Per AD-12,
// AdminDevicesService is a thin tenant-forced wrapper around the same
// DevicesService Platform Console's device fleet uses - GET returns the same
// {devices, nextCursor, total} shape ops's fleet view does (list items carry
// lastContactAt/appVersion since restiq-backend#136, and pairedPosId since
// #134); POST enrolment-codes takes only {deviceType} since tenantId and
// outletId come from the owner's session and the URL, never the body.
// updatePrinter reuses CAP-5's floor-plan module (PATCH .../floor-plan/
// printers/:printerId, {renderMode}) - printer render-mode isn't part of
// CAP-6's own backend surface.

export function fetchDevices(outletId: string): Promise<AdminDeviceView[]> {
  return adminApi<{ devices: AdminDeviceView[] }>(`outlets/${outletId}/devices`).then((res) => res.devices);
}

export function generateEnrolmentCode(outletId: string, deviceType: DeviceType): Promise<EnrolmentCodeResult> {
  return adminApi<EnrolmentCodeResult>(`outlets/${outletId}/devices/enrolment-codes`, {
    method: "POST",
    body: JSON.stringify({ deviceType }),
  });
}

// Device topology (issue #210 / restiq-backend#134): link a printer or card
// terminal to one POS, or back to the whole outlet with null. 409
// pos_already_linked when that POS already has one of that type.
export function setDevicePairing(outletId: string, deviceId: string, posDeviceId: string | null): Promise<{ id: string; pairedPosId: string | null }> {
  return adminApi<{ id: string; pairedPosId: string | null }>(`outlets/${outletId}/devices/${deviceId}/pairing`, {
    method: "PATCH",
    body: JSON.stringify({ posDeviceId }),
  });
}

// Owner-side removal (issue #215 / restiq-backend#140): POST
// .../devices/:deviceId/revoke { reason } -> { id, status: "revoked",
// revokedAt }. Revoke, never delete - the row stays listed as Revoked for
// the audit trail. 409 conflict when it is already revoked.
export interface DeviceRevokeResult {
  id: string;
  status: "revoked";
  revokedAt: string;
}

export function revokeDevice(outletId: string, deviceId: string, reason: string): Promise<DeviceRevokeResult> {
  return adminApi<DeviceRevokeResult>(`outlets/${outletId}/devices/${deviceId}/revoke`, { method: "POST", body: JSON.stringify({ reason }) });
}

// --- CAP-7 Staff & roles. Reconciled against the real restiq-backend#38/#39
// DTOs (GET /admin/v1/staff returns { staff: [...] }, not a bare array;
// CreateStaffDto/UpdateStaffDto take a single `name`, not firstName/lastName;
// role changes PATCH the staff resource directly, no /role suffix; issuePin
// returns only { pin }; revoke is POST .../revoke-pin, not DELETE .../pin).

export function fetchRoles(): Promise<RoleView[]> {
  return adminApi<RoleView[]>("roles");
}

export function fetchStaff(): Promise<StaffView[]> {
  return adminApi<{ staff: StaffView[] }>("staff").then((res) => res.staff);
}

export interface CreateStaffInput {
  firstName: string;
  lastName: string;
  email: string;
  roleId: string;
  outletIds?: string[];
}

export function createStaff(input: CreateStaffInput): Promise<StaffView> {
  const name = `${input.firstName} ${input.lastName}`.trim();
  // CU-3: a blank email is left out (the API takes no email, but rejects an empty one).
  const email = input.email.trim() || undefined;
  return adminApi<StaffView>("staff", { method: "POST", body: JSON.stringify({ name, email, roleId: input.roleId, outletIds: input.outletIds ?? [] }) });
}

/** restiq-backend#197: where this person may sign in (empty = every outlet). Ends their open till sessions. */
export function updateStaffOutlets(staffId: string, outletIds: string[]): Promise<StaffView> {
  return adminApi<StaffView>(`staff/${staffId}`, { method: "PATCH", body: JSON.stringify({ outletIds }) });
}

// Role change is security-relevant (SPEC constraints: audited with actor +
// reason, EXPERIENCE.md: pessimistic with a confirm step) - same reason
// requirement as a price change. Backend only requires (and only audits) the
// reason when roleId actually changes value - a name-only PATCH is routine.
export function updateStaffRole(staffId: string, roleId: string, reason: string): Promise<StaffView> {
  return adminApi<StaffView>(`staff/${staffId}`, { method: "PATCH", body: JSON.stringify({ roleId, reason }) });
}

export interface IssuedPin {
  pin: string;
}

export function issueStaffPin(staffId: string): Promise<IssuedPin> {
  return adminApi<IssuedPin>(`staff/${staffId}/pin`, { method: "POST" });
}

// Shows the current PIN. PINs set before restiq-backend#344 have no readable copy and answer 409.
export function revealStaffPin(staffId: string): Promise<IssuedPin> {
  return adminApi<IssuedPin>(`staff/${staffId}/reveal-pin`, { method: "POST" });
}

// PIN revoke is security-relevant (SPEC constraints; EXPERIENCE.md: confirm-
// modal-with-plain-language-consequence) - carries the same audit reason.
export function revokeStaffPin(staffId: string, reason: string): Promise<StaffView> {
  return adminApi<StaffView>(`staff/${staffId}/revoke-pin`, { method: "POST", body: JSON.stringify({ reason }) });
}

// --- CAP-8 Owner dashboard. Reconciled against the real restiq-backend#41
// response (see dashboard-state.ts's file header for what changed). GET is
// read via useAdminLoad("dashboard") directly, same shape as branding's GET.

// fetchDashboard is not exported separately - useAdminLoad("dashboard")
// covers the one read this view needs.

// --- CAP-9 Reports catalogue. Verified against restiq-backend's actual
// admin/v1/reports working tree (feature/42-reports-catalogue, read directly
// - see reports-state.ts's file header for what changed from this story's
// first-pass assumption). Both GET /admin/v1/reports and GET .../reports/
// export-destinations are read via useAdminLoad directly (bare arrays, same
// shape as dashboard's/branding's GET) - only the export action, which
// returns a raw file body rather than JSON, needs a dedicated function here.

// adminApi always parses the response as JSON, which a CSV export body is
// not - this fetches and reads the blob directly instead, same reasoning as
// uploadMenuImport's FormData special-case.
// Shared by every CSV export below: fetch, surface the backend's error
// envelope on failure, and name the download from Content-Disposition.
async function fetchExport(path: string, fallbackFilename: string): Promise<ReportExport> {
  let res: Response;
  try {
    res = await fetchRetry(`/admin/api/${path}`);
  } catch {
    throw new AdminApiError(ADMIN_API_UNREACHABLE_MESSAGE, 0);
  }
  if (leaveIfSessionEnded(res, null, "/admin/login")) throw new AdminApiError(SESSION_ENDED_MESSAGE, 401, "unauthorized");
  if (!res.ok) {
    const body: unknown = await res.json().catch(() => null);
    if (leaveIfSessionEnded(res, body, "/admin/login")) throw new AdminApiError(SESSION_ENDED_MESSAGE, 401, "unauthorized");
    const error = (body as { error?: { code?: string; message?: string } } | null)?.error;
    throw new AdminApiError(error?.message ?? "The export failed", res.status, error?.code);
  }
  const blob = await res.blob();
  const filename = filenameFromContentDisposition(res.headers.get("content-disposition")) ?? fallbackFilename;
  return { filename, blob };
}

export function exportReport(reportKey: string, format: string): Promise<ReportExport> {
  return fetchExport(`reports/${reportKey}/export?format=${encodeURIComponent(format)}`, `${reportKey}.${format}`);
}

// --- Payments history (issue #137, web half; restiq-backend#104, landing in
// parallel). GET /admin/v1/reports/payments takes outletId/from/to plus an
// optional cursor/limit and returns { items, nextCursor, totals } - a bare
// envelope, same shape discipline as the rest of this file's reconciled
// endpoints. Export is the same filters against .../reports/payments/export,
// returning a raw CSV body exactly like exportReport above (not reused
// directly - that one is keyed by reportKey/format, this one by
// outletId/from/to - but filenameFromContentDisposition/ReportExport are).

export interface FetchPaymentsParams {
  outletId: string;
  from: string;
  to: string;
  cursor?: string;
  limit?: number;
}

function paymentsSearchParams({ outletId, from, to, cursor, limit }: FetchPaymentsParams): URLSearchParams {
  const search = new URLSearchParams({ outletId, from, to });
  if (cursor) search.set("cursor", cursor);
  if (limit) search.set("limit", String(limit));
  return search;
}

export function fetchPayments(params: FetchPaymentsParams): Promise<PaymentsResponse> {
  return adminApi<PaymentsResponse>(`reports/payments?${paymentsSearchParams(params).toString()}`);
}

export function exportPayments(params: Omit<FetchPaymentsParams, "cursor" | "limit">): Promise<ReportExport> {
  return fetchExport(`reports/payments/export?${paymentsSearchParams(params).toString()}`, "payments.csv");
}

// --- Top-selling items (restiq-web#431 item 4, restiq-backend#288). Same
// outletId/from/to filter as payments, no pagination: { currency, items }.

export function fetchTopItems(params: Omit<FetchPaymentsParams, "cursor" | "limit">): Promise<TopItemsResponse> {
  return adminApi<TopItemsResponse>(`reports/top-items?${paymentsSearchParams(params).toString()}`);
}

export function exportTopItems(params: Omit<FetchPaymentsParams, "cursor" | "limit">): Promise<ReportExport> {
  return fetchExport(`reports/top-items/export?${paymentsSearchParams(params).toString()}`, "top-items.csv");
}

// --- Tax registration (issue #140, web half; restiq-backend#108, landing in
// parallel). GET/PUT admin/v1/tax-registration - country/registrationType are
// set at provisioning and never sent in the PUT body; PUT merges the given
// fields into the stored record and returns the full record back, same
// merge-PUT discipline as saveBranding above. GET is read via
// useAdminLoad("tax-registration") directly, same shape as branding's GET.

export function fetchTaxRegistration(): Promise<TaxRegistrationView> {
  return adminApi<TaxRegistrationView>("tax-registration");
}

export function updateTaxRegistration(patch: TaxRegistrationPatch): Promise<TaxRegistrationView> {
  return adminApi<TaxRegistrationView>("tax-registration", { method: "PUT", body: JSON.stringify(patch) });
}

// --- Agreement (issue #192; contract reconciled against restiq-backend#133's
// src/ops/agreements/agreements.dtos.ts OwnerAgreementView / SignAgreementDto).

export interface AgreementSignatureView {
  agreementVersionId: string;
  version: number;
  title: string;
  signerName: string;
  signerEmail: string;
  signedAt: string;
  evidenceSha256: string;
}

export interface OwnerAgreementView {
  /** The agreement is a PDF: read it at /admin/api/agreement/{id}/file. hasFile is false for a version published as text. */
  current: { id: string; version: number; title: string; hasFile: boolean; fileName: string | null; sizeBytes: number | null; fileSha256: string; publishedAt: string } | null;
  signature: AgreementSignatureView | null;
  history: AgreementSignatureView[];
}

/** fileSha256 is the hash of the file the owner was shown; the server refuses if the current file has changed. */
export function signAgreement(versionId: string, signerName: string, fileSha256: string): Promise<{ signature: AgreementSignatureView }> {
  return adminApi(`agreement/${versionId}/sign`, { method: "POST", body: JSON.stringify({ signerName, accepted: true, fileSha256 }) });
}

export const agreementFileUrl = (versionId: string): string => `/admin/api/agreement/${versionId}/file`;

// --- Product directory (issue #245): the platform catalog, scoped by the
// backend to this tenant's currency. Import copies the chosen products into
// the tenant's own menu (same result shape as a menu-import commit).

export interface DirectoryProduct {
  id: string;
  name: string;
  shortName: string;
  nameHindi: string | null;
  vegMarker: "veg" | "non_veg" | null;
  photoUrl: string | null;
  category: string;
  suggestedPriceMinor: number;
  currency: string;
  tags: string[];
}

export function directoryPath(q: string, tag: string): string {
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  if (tag) params.set("tag", tag);
  const search = params.toString();
  return `menu/directory${search ? `?${search}` : ""}`;
}

export function importDirectoryProducts(productIds: string[]): Promise<MenuImportCommitResult> {
  return adminApi<MenuImportCommitResult>("menu/directory/import", { method: "POST", body: JSON.stringify({ productIds }) });
}
