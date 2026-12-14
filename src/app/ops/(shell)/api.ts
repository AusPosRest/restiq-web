// Typed client-side access to the console API via the /ops/api pass-through.
import { leaveIfSessionEnded, SESSION_ENDED_MESSAGE } from "@/lib/session-ended";
import { fetchRetry } from "@/lib/fetch-retry";
import { API_FAILED_MESSAGE, API_UNREACHABLE_MESSAGE } from "@/lib/api-messages";

export class OpsApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

export async function opsApi<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetchRetry(`/ops/api/${path}`, {
      ...init,
      headers: { "content-type": "application/json", ...init?.headers },
    });
  } catch {
    throw new OpsApiError(API_UNREACHABLE_MESSAGE, 0);
  }
  const body: unknown = await res.json().catch(() => null);
  if (leaveIfSessionEnded(res, body, "/ops/login")) throw new OpsApiError(SESSION_ENDED_MESSAGE, 401, "unauthorized");
  if (!res.ok) {
    const error = (body as { error?: { code?: string; message?: string } } | null)?.error;
    throw new OpsApiError(error?.message ?? API_FAILED_MESSAGE, res.status, error?.code);
  }
  return body as T;
}

// --- Response shapes served by the backend directory endpoints.

export interface TenantListItem {
  id: string;
  name: string;
  country: string;
  status: string;
  plan: string;
  outletCount: number;
  health: string;
  /** restiq-backend#213 */
  testMode: boolean;
  createdAt: string;
}

export interface TenantListResult {
  tenants: TenantListItem[];
  nextCursor: string | null;
  total: number;
}

export interface OwnerInvite {
  email: string;
  firstName: string;
  lastName: string;
  status: "pending" | "expired";
  expiresAt: string;
  createdAt: string;
}

export interface TenantDetail {
  tenant: {
    id: string;
    name: string;
    registeredAddress: string;
    contactName: string;
    contactEmail: string;
    contactPhone: string;
    country: string;
    status: string;
    plan: string;
    billingPeriod: string;
    /** restiq-backend#213: Test mode - simulated payments and email, left out of the platform figures. */
    testMode: boolean;
    liveSince: string | null;
    brandingTokens: Record<string, string>;
    region: string;
    createdAt: string;
  };
  taxRegistrations: Array<{
    registrationType: string;
    registrationNumber: string;
    legalEntityName: string;
    taxProfile: string;
    fssaiLicense: string | null;
    compositionScheme: boolean;
    gstRegistered: boolean;
    gstRatePercent: number | null;
  }>;
  brands: Array<{ id: string; name: string }>;
  outlets: Array<{
    id: string;
    name: string;
    brandId: string;
    brandName: string;
    address: string;
    type: string;
    timezone: string;
    /** The outlet's real switches (restiq-backend#191) - the owner sets them, guests and devices obey them. */
    capabilities: Array<{ key: string; enabled: boolean }>;
  }>;
  rolesCount: number;
  ownerInvite: OwnerInvite | null;
}

// --- CAP-4 device fleet.

export interface DeviceView {
  id: string;
  tenantId: string;
  outletId: string | null;
  label: string;
  type: string;
  role: string;
  status: string;
  enrolledAt: string;
  revokedAt: string | null;
}

export interface DeviceListItem extends DeviceView {
  tenantName: string;
  outletName: string | null;
}

export interface DeviceListResult {
  devices: DeviceListItem[];
  nextCursor: string | null;
  total: number;
}

export interface EnrolmentCode {
  code: string;
  deviceType: string;
  expiresAt: string;
}

// --- CAP-5 subscription operations.

export interface SubscriptionView {
  tenantId: string;
  status: string;
  plan: string;
  billingPeriod: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  suspendedAt: string | null;
  graceWindowHours: number;
  /** restiq-backend#282: card billing on the platform's Stripe account. */
  cardBilling: {
    status: "not_set_up" | "pending" | "active" | "past_due" | "canceled";
    /** What each period charges; null when no price is set. */
    amountMinor: string | null;
    currency: "AUD" | "INR";
  };
}

/** restiq-web#433: per-restaurant billing contract; amounts per billing period, minor units. */
export interface ContractItemInput {
  description: string;
  quantity: number;
  unitAmountMinor: number;
  kind: "recurring" | "one_time";
}

export interface ContractItemView extends ContractItemInput {
  id: string;
  billedAt: string | null;
}

export interface ContractView {
  currency: "AUD" | "INR";
  billingPeriod: "monthly" | "annual";
  /** sortOrder, billed one-time items last. */
  items: ContractItemView[];
  source: "contract" | "plan";
  recurringTotalMinor: string | null;
  nextInvoiceOneTimeMinor: string;
  /** The plan's period amount, for "Start from plan price"; null when no plan price is set. */
  planAmountMinor: string | null;
  /** Card billing is active: changes apply from the next invoice. */
  appliesFromNextInvoice: boolean;
}

export function saveContract(tenantId: string, body: { items: ContractItemInput[]; reason: string }): Promise<ContractView> {
  return opsApi<ContractView>(`tenants/${tenantId}/subscription/contract`, { method: "PUT", body: JSON.stringify(body) });
}

export interface InvoiceView {
  id: string;
  period: string;
  amountMinor: string;
  status: string;
  createdAt: string;
}

// --- CAP-6 fleet sync health monitor.

export type Severity = "healthy" | "lagging" | "silent";

export interface SyncHealthRow {
  deviceId: string;
  tenantId: string;
  tenantName: string;
  outletId: string | null;
  outletName: string | null;
  deviceLabel: string;
  deviceType: string;
  lastContactAt: string | null;
  lagSeconds: number;
  outboxDepth: number | null;
  appVersion: string | null;
  clockSkewSeconds: number | null;
  recentRejectionCount: number | null;
  severity: Severity;
}

export interface SyncHealthResult {
  devices: SyncHealthRow[];
  summary: Record<Severity, number>;
  generatedAt: string;
}

// --- CAP-7 platform dead-letter queue.

export interface DeadLetterView {
  id: string;
  tenantId: string;
  tenantName: string;
  deviceId: string;
  deviceLabel: string;
  opId: string;
  reasonCode: string;
  reasonText: string;
  payloadMeta: Record<string, unknown>;
  createdAt: string;
  resolvedAt: string | null;
}

export interface DeadLetterListResult {
  deadLetters: DeadLetterView[];
  nextCursor: string | null;
  total: number;
}

export type ReplayStatus = "applied" | "duplicate" | "rejected-again";

export interface ReplayResult {
  id: string;
  status: ReplayStatus;
}

// --- Agreements (issue #192; contract reconciled against restiq-backend#133's
// src/ops/agreements/agreements.dtos.ts).

export interface AgreementVersionSummary {
  id: string;
  version: number;
  title: string;
  /** False for a version published as text before the PDF rework: nothing to open or sign. */
  hasFile: boolean;
  fileName: string | null;
  sizeBytes: number | null;
  fileSha256: string;
  publishedBy: string;
  publishedAt: string;
  signatureCount: number;
}

export type AgreementVersionView = AgreementVersionSummary;

export interface AgreementSignatureView {
  agreementVersionId: string;
  version: number;
  title: string;
  signerName: string;
  signerEmail: string;
  signedAt: string;
  evidenceSha256: string;
}

/** Publishing is multipart (title, reason, the PDF), so it cannot go through opsApi, which forces JSON. */
export async function publishAgreement(title: string, file: File, reason: string): Promise<{ version: AgreementVersionView }> {
  const body = new FormData();
  body.append("title", title);
  body.append("reason", reason);
  body.append("file", file);
  let res: Response;
  try {
    res = await fetch("/ops/api/agreements", { method: "POST", body });
  } catch {
    throw new OpsApiError(API_UNREACHABLE_MESSAGE, 0);
  }
  const payload: unknown = await res.json().catch(() => null);
  if (leaveIfSessionEnded(res, payload, "/ops/login")) throw new OpsApiError(SESSION_ENDED_MESSAGE, 401, "unauthorized");
  if (!res.ok) {
    const error = (payload as { error?: { code?: string; message?: string } } | null)?.error;
    throw new OpsApiError(error?.message ?? "The agreement could not be published.", res.status, error?.code);
  }
  return payload as { version: AgreementVersionView };
}

export type TenantAgreementStatus = "signed" | "pending" | "no_agreement";

export interface TenantAgreementsView {
  current: Omit<AgreementVersionSummary, "signatureCount"> | null;
  status: TenantAgreementStatus;
  signatures: AgreementSignatureView[];
}

// --- Plan prices (restiq-backend#201): list prices per country, edited on the Plans page.

export interface PlanPriceView {
  country: "AU" | "IN";
  plan: "standard" | "enterprise";
  /** Per outlet per month in minor units; null = on quote. */
  monthlyPriceMinor: number | null;
  annualDiscountPercent: number;
  currency: "AUD" | "INR";
  updatedAt: string;
}

// --- Stripe payments for a restaurant (restiq-backend#282).

export type PaymentMethod = "card" | "apple_pay" | "google_pay";

export interface PaymentsView {
  tenantId: string;
  stripeAccountId: string | null;
  status: "not_connected" | "onboarding" | "restricted" | "active";
  requirementsDue: number;
  /** restiq-backend#284 onboarding UX: what Stripe has switched on and what it still needs. */
  cardPaymentsActive: boolean;
  payoutsActive: boolean;
  /** The owner has been through Stripe's form at least once. */
  detailsSubmitted: boolean;
  requirements: StripeRequirement[];
  allowedMethods: PaymentMethod[];
  /** Platform fee in basis points (250 = 2.5%). */
  feePercentBps: number;
  /** Platform fixed fee per payment, minor units. */
  feeFixedMinor: string;
  currency: "AUD" | "INR";
  /** restiq-web#475 (restiq-backend#331): the Stripe world the account above is in; 'test' = the sandbox. Absent from older servers = live. */
  mode?: "live" | "test";
  /** restiq-web#475: the server has sandbox keys, so a Test-mode tenant onboards on the sandbox. Absent = false. */
  sandboxAvailable?: boolean;
}

/** One thing Stripe still needs before it switches a capability on. */
export interface StripeRequirement {
  code: string;
  title: string;
  problem: string | null;
  urgency: "past_due" | "currently_due" | "eventually_due";
  blocks: Array<"card_payments" | "payouts">;
  waitingOn: "owner" | "stripe";
}

/** A single-use Stripe link ops copies to the owner. */
export interface StripeLink {
  url: string;
  expiresAt: string;
}
