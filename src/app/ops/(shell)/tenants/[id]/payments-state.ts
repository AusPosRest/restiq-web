// Payments tab (issue #425): form <-> API shaping. Percent is typed as %, sent as basis
// points; the fixed fee is typed in major units, sent as a minor-unit string. Parsed from
// the text (no float maths) so 0.07 never becomes 6.999.
import type { PaymentMethod, PaymentsView, StripeRequirement } from "../../api";

export interface PaymentsForm {
  methods: PaymentMethod[];
  /** Percent as typed, e.g. "2.5". */
  percent: string;
  /** Major units as typed, e.g. "0.30". */
  fixed: string;
}

export const METHOD_LABELS: Record<PaymentMethod, string> = { card: "Card", apple_pay: "Apple Pay", google_pay: "Google Pay" };
export const ALL_METHODS: PaymentMethod[] = ["card", "apple_pay", "google_pay"];

/** restiq-backend#284: the wallets are card payments underneath. */
export const CARD_REQUIRED = "Apple Pay and Google Pay run on card payments, so Card must stay on";

const DECIMAL = /^(\d+)(?:\.(\d{1,2}))?$/;

/** "2.5" -> 250; null when not a number from 0 to 100 with at most 2 decimals. */
export function percentToBps(text: string): number | null {
  const m = DECIMAL.exec(text.trim());
  if (!m) return null;
  const bps = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return bps <= 10000 ? bps : null;
}

/** "0.30" -> "30"; null when not a non-negative amount with at most 2 decimals. */
export function majorToMinor(text: string): string | null {
  const m = DECIMAL.exec(text.trim());
  if (!m) return null;
  return `${m[1]}${(m[2] ?? "").padEnd(2, "0")}`.replace(/^0+(?=\d)/, "");
}

export function bpsToPercent(bps: number): string {
  return String(bps / 100);
}

export function minorToMajor(minor: string): string {
  const padded = minor.padStart(3, "0");
  const whole = padded.slice(0, -2);
  const cents = padded.slice(-2);
  return cents === "00" ? whole : `${whole}.${cents}`;
}

export function formFromPayments(view: PaymentsView): PaymentsForm {
  return { methods: view.allowedMethods, percent: bpsToPercent(view.feePercentBps), fixed: minorToMajor(view.feeFixedMinor) };
}

export interface PaymentsPatch {
  allowedMethods: PaymentMethod[];
  feePercentBps: number;
  feeFixedMinor: string;
}

export function validatePaymentsForm(form: PaymentsForm): PaymentsPatch | { error: string } {
  if (!form.methods.includes("card")) return { error: CARD_REQUIRED };
  const feePercentBps = percentToBps(form.percent);
  if (feePercentBps === null) return { error: "The percentage fee is a number from 0 to 100 with up to 2 decimals." };
  const feeFixedMinor = majorToMinor(form.fixed);
  if (feeFixedMinor === null) return { error: "The fixed fee is an amount of 0 or more with up to 2 decimals." };
  return { allowedMethods: ALL_METHODS.filter((m) => form.methods.includes(m)), feePercentBps, feeFixedMinor };
}

export function isDirty(form: PaymentsForm, view: PaymentsView): boolean {
  const original = formFromPayments(view);
  const methods = (list: PaymentMethod[]) => [...list].sort().join();
  return methods(form.methods) !== methods(original.methods) || form.percent.trim() !== original.percent || form.fixed.trim() !== original.fixed;
}

/**
 * restiq-web#475: which Stripe world the account card works on, in plain words, so ops never
 * mistakes the sandbox account for the live one. A Test-mode tenant on a server without sandbox
 * keys comes back as mode live (the backend falls back), so the tenant's own mode decides that case.
 */
export function stripeModeText(view: PaymentsView, testMode: boolean): string {
  if (view.mode === "test") return "Stripe sandbox (test payments, no real money). Live has its own Stripe account.";
  if (testMode) return "Test mode: card payments are simulated. Sandbox payments are not available on this server.";
  // A live tenant with no live account yet, on a server that has a sandbox: any sandbox setup stays behind.
  const again = view.sandboxAvailable && view.status === "not_connected" ? " The sandbox setup doesn't carry over - the restaurant onboards again for live payments." : "";
  const separate = view.sandboxAvailable && !again ? " The sandbox has its own Stripe account." : "";
  return `Stripe live (real money).${again}${separate}`;
}

// --- Stripe account progress (restiq-backend#284 onboarding UX).

export type StepState = "done" | "current" | "waiting";

export interface StripeStep {
  key: "created" | "details" | "card_payments" | "payouts";
  title: string;
  detail: string;
  state: StepState;
}

/** The four steps from "no account" to "money reaches the bank". The first step not done is current. */
export function stripeSteps(view: PaymentsView): StripeStep[] {
  const blocks = (capability: StripeRequirement["blocks"][number]) => view.requirements.some((r) => r.blocks.includes(capability));
  const held = (capability: StripeRequirement["blocks"][number], what: string) =>
    !view.detailsSubmitted
      ? "Turns on once the owner's details are in"
      : blocks(capability)
        ? `Stripe holds ${what} until the items below are fixed`
        : "Stripe is checking the details";
  const created = view.status !== "not_connected";
  const steps: Array<Omit<StripeStep, "state"> & { done: boolean }> = [
    {
      key: "created",
      title: "Stripe account created",
      done: created,
      detail: created ? "The restaurant has its own Stripe account" : "The first button press below creates it",
    },
    {
      key: "details",
      title: "Owner details sent to Stripe",
      done: view.detailsSubmitted,
      detail: view.detailsSubmitted ? "The owner has been through Stripe's form" : "The owner fills in business, identity and bank details on Stripe",
    },
    {
      key: "card_payments",
      title: "Card payments",
      done: view.cardPaymentsActive,
      detail: view.cardPaymentsActive ? "Guests can pay by card" : held("card_payments", "card payments"),
    },
    {
      key: "payouts",
      title: "Payouts to the bank",
      done: view.payoutsActive,
      detail: view.payoutsActive ? "Stripe pays takings into the owner's bank" : held("payouts", "payouts"),
    },
  ];
  const current = steps.findIndex((s) => !s.done);
  return steps.map(({ done, ...step }, i) => ({ ...step, state: done ? "done" : i === current ? "current" : "waiting" }));
}

export const URGENCY_LABELS: Record<StripeRequirement["urgency"], string> = {
  past_due: "Overdue",
  currently_due: "Due now",
  eventually_due: "Later",
};

const URGENCY_ORDER: StripeRequirement["urgency"][] = ["past_due", "currently_due", "eventually_due"];

/** Most urgent first; the owner's items ahead of Stripe's within the same urgency. */
export function sortRequirements(requirements: StripeRequirement[]): StripeRequirement[] {
  const rank = (r: StripeRequirement) => URGENCY_ORDER.indexOf(r.urgency) * 2 + (r.waitingOn === "owner" ? 0 : 1);
  return [...requirements].sort((a, b) => rank(a) - rank(b));
}

/** Requirements that share a title and who they wait on, shown as one row (issue #441). */
export interface RequirementGroup {
  /** The first requirement's code: a stable key for the row. */
  code: string;
  title: string;
  count: number;
  urgency: StripeRequirement["urgency"];
  waitingOn: StripeRequirement["waitingOn"];
  blocks: StripeRequirement["blocks"];
  problems: string[];
}

/** Merges repeats. Takes sortRequirements output, so a group's first row is its most urgent. */
export function groupRequirements(sorted: StripeRequirement[]): RequirementGroup[] {
  const groups = new Map<string, RequirementGroup>();
  for (const r of sorted) {
    const key = `${r.title}|${r.waitingOn}`;
    const group = groups.get(key);
    if (!group) {
      groups.set(key, { code: r.code, title: r.title, count: 1, urgency: r.urgency, waitingOn: r.waitingOn, blocks: [...r.blocks], problems: r.problem ? [r.problem] : [] });
      continue;
    }
    group.count += 1;
    for (const b of r.blocks) if (!group.blocks.includes(b)) group.blocks.push(b);
    if (r.problem && !group.problems.includes(r.problem)) group.problems.push(r.problem);
  }
  return [...groups.values()];
}

/** "Stripe still needs 19 things · 19 overdue · waiting on the owner". */
export function requirementsSummary(requirements: StripeRequirement[]): string {
  const total = requirements.length;
  const overdue = requirements.filter((r) => r.urgency === "past_due").length;
  const who = requirements.some((r) => r.waitingOn === "owner") ? "waiting on the owner" : "Stripe is reviewing";
  return [`Stripe still needs ${total} ${total === 1 ? "thing" : "things"}`, ...(overdue ? [`${overdue} overdue`] : []), who].join(" · ");
}

/** "Blocks card payments and payouts"; null when it blocks nothing yet. */
export function blocksLabel(blocks: StripeRequirement["blocks"]): string | null {
  const names = (["card_payments", "payouts"] as const).filter((b) => blocks.includes(b)).map((b) => (b === "card_payments" ? "card payments" : "payouts"));
  return names.length ? `Blocks ${names.join(" and ")}` : null;
}

export function waitingOnLabel(waitingOn: StripeRequirement["waitingOn"]): string {
  return waitingOn === "owner" ? "Owner" : "Stripe is reviewing";
}

// --- Test / Live switch (restiq-backend#213, #331): what the confirmation says.

export type Mode = "test" | "live";

/** `view` is the payments read for the mode being left; null while it loads or when it can't be read. */
export function modeDialogText(target: Mode, name: string, view: PaymentsView | null) {
  if (target === "live") {
    // While on the sandbox the API doesn't say how far the live account is.
    const stripe = !view
      ? "Live payments use the restaurant's live Stripe account - check it on the Payments tab."
      : view.mode === "test"
        ? "The sandbox account and readers don't carry over: unless a live Stripe account is already active, card payments won't work until the owner finishes live onboarding (Payments tab)."
        : view.status !== "active"
          ? "No active live Stripe account yet - card payments won't work until the owner finishes live onboarding (Payments tab)."
          : "";
    return {
      title: `Switch ${name} to Live`,
      description: [
        `Test card and QR payments (simulated or sandbox) stop for ${name} - only real payments from then on.`,
        stripe,
        "Its emails go to the real owner and staff addresses, and it starts counting in the platform figures.",
      ].filter(Boolean).join(" "),
      verb: "Switch to Live",
      confirmCheckboxLabel: `I understand ${name} will take real payments only.`,
    };
  }
  // Sandbox payments start only once that account (and, at the till, a reader) is set up; until then the simulator answers.
  const money = view?.sandboxAvailable
    ? `No real money moves: card and QR payments for ${name} use the Stripe sandbox (test cards) once it is set up on the Payments tab, and are simulated until then. The live Stripe account and readers are kept for when it goes Live again.`
    : view
      ? `Card and QR payments for ${name} become simulated - no money moves.`
      : `No real money moves on card and QR payments for ${name}.`;
  return {
    title: `Switch ${name} to Test`,
    description: `${money} Its emails go to the operators' inbox instead of real addresses, and it drops out of the platform figures. A restaurant with real sales can't be switched back to Test.`,
    verb: "Switch to Test",
    confirmCheckboxLabel: `I understand ${name} will not take real card payments.`,
  };
}
