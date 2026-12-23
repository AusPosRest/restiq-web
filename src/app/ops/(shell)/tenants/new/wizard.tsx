"use client";

// O4 Tenant Onboarding Wizard (CAP-2). Behavior per EXPERIENCE.md: step
// indicator clickable backwards only, per-field validation on blur, step
// validation on Next, every step auto-saved as a resumable draft, and a
// provisioning failure keeps the draft - nothing partial is ever created.
import { AlertTriangle, Check, MailCheck } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmReasonDialog } from "../../confirm-reason-dialog";
import { useToast } from "../../toast";
import { InviteLinkChip } from "../invite-link";
import { BusinessStep, OutletsStep, OwnerInviteStep, SubscriptionStep, TaxStep } from "./steps";
import { STEP_COUNT, STEPS, StepErrors, StepKey, TaxData, WizardData, dataFromDraft, normalizedTaxNumber, emptyWizardData, firstIncompleteStep, toSubmitPayload, validateStep, keepUnfixedErrors, prefillOwner } from "./wizard-state";
import { DATE_LOCALE, formatDate, formatDateTime } from "@/lib/datetime";
import { fetchRetry } from "@/lib/fetch-retry";

const AUTOSAVE_DEBOUNCE_MS = 800;

type Phase =
  | { name: "loading" }
  | { name: "resume-prompt"; draftUpdatedAt: string; draftData: WizardData }
  | { name: "editing" }
  | { name: "success"; tenantId?: string; tenantName: string; inviteEmail: string; inviteExpiresAt: string; inviteToken: string };

type DraftStatus = { state: "idle" } | { state: "saved"; at: string } | { state: "error" };

interface ApiError {
  error?: { code?: string; message?: string };
}

async function api(path: string, init?: RequestInit): Promise<Response> {
  return fetchRetry(`/ops/api/${path}`, { ...init, headers: { "content-type": "application/json", ...init?.headers } });
}

function stepPayload(data: WizardData, step: number): object {
  return data[STEPS[step - 1].key];
}

// PE-6: a GSTIN / ABN another tenant already uses is caught on step 2, not
// only at submit. A failed check lets the operator carry on; submit checks again.
async function taxNumberTaken(tax: TaxData): Promise<boolean> {
  try {
    const query = new URLSearchParams({ country: tax.country, number: normalizedTaxNumber(tax.registrationNumber) });
    const res = await api(`tenants/tax-number-available?${query}`);
    if (!res.ok) return false;
    return ((await res.json()) as { reason: string | null }).reason === "taken";
  } catch {
    return false;
  }
}

function taxNumberTakenMessage(tax: TaxData): string {
  return `Another restaurant on NiftyPOS already uses this ${tax.country === "IN" ? "GSTIN" : "ABN"}.`;
}

export function OnboardingWizard() {
  const toast = useToast();
  const [confirmStartOver, setConfirmStartOver] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [phase, setPhase] = useState<Phase>({ name: "loading" });
  const [data, setData] = useState<WizardData>(emptyWizardData);
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState<StepErrors>({});
  const [draftStatus, setDraftStatus] = useState<DraftStatus>({ state: "idle" });
  const [submitting, setSubmitting] = useState(false);
  const [checkingTax, setCheckingTax] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dataRef = useRef(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await api("tenants/draft");
        if (cancelled) return;
        // PE-6: no draft is { draft: null }, not a 404.
        const body = res.ok ? ((await res.json()) as { draft: { steps: Record<string, unknown>; updatedAt: string } | null }) : null;
        if (cancelled) return;
        if (body?.draft) {
          setPhase({ name: "resume-prompt", draftUpdatedAt: body.draft.updatedAt, draftData: dataFromDraft(body.draft.steps) });
          return;
        }
      } catch {
        // fall through to a fresh wizard - drafts are a convenience
      }
      if (!cancelled) setPhase({ name: "editing" });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const saveStep = useCallback(async (stepToSave: number): Promise<void> => {
    try {
      const res = await api(`tenants/draft/steps/${stepToSave}`, {
        method: "PUT",
        body: JSON.stringify(stepPayload(dataRef.current, stepToSave)),
      });
      if (!res.ok) throw new Error();
      const body = (await res.json()) as { updatedAt: string };
      setDraftStatus({ state: "saved", at: body.updatedAt });
    } catch {
      setDraftStatus({ state: "error" });
    }
  }, []);

  // Debounced auto-save as fields change; immediate save happens on step change.
  const scheduleAutosave = useCallback(
    (stepToSave: number) => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        void saveStep(stepToSave);
      }, AUTOSAVE_DEBOUNCE_MS);
    },
    [saveStep],
  );

  useEffect(() => () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
  }, []);

  function updateSection<K extends StepKey>(key: K, value: WizardData[K]): void {
    setData((current) => ({ ...current, [key]: value }));
    // A fixed field loses its error as you type, instead of waiting for Next.
    setErrors((current) => (Object.keys(current).length === 0 ? current : keepUnfixedErrors(current, validateStep(step, { ...dataRef.current, [key]: value }))));
    scheduleAutosave(step);
  }

  function onFieldBlur(field: string): void {
    const stepErrors = validateStep(step, dataRef.current);
    setErrors((current) => {
      const next = { ...current };
      if (stepErrors[field]) next[field] = stepErrors[field];
      else delete next[field];
      return next;
    });
    if (step === 2 && field === "registrationNumber" && !stepErrors.registrationNumber) {
      const tax = dataRef.current.tax;
      void taxNumberTaken(tax).then((taken) => {
        // Ignore an answer for a number that has since been edited.
        if (taken && dataRef.current.tax.registrationNumber === tax.registrationNumber) {
          setErrors((current) => ({ ...current, registrationNumber: taxNumberTakenMessage(tax) }));
        }
      });
    }
  }

  function goToStep(target: number): void {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    void saveStep(step);
    setErrors({});
    setSubmitError(null);
    // The owner is usually step 1's primary contact - start the invite from there.
    if (target === 5) setData((current) => ({ ...current, ownerInvite: prefillOwner(current.ownerInvite, current.business) }));
    setStep(target);
  }

  async function onNext(): Promise<void> {
    const stepErrors = validateStep(step, data);
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length > 0) return;
    if (step === 2) {
      setCheckingTax(true);
      const taken = await taxNumberTaken(data.tax);
      setCheckingTax(false);
      if (taken) {
        setErrors({ registrationNumber: taxNumberTakenMessage(data.tax) });
        return;
      }
    }
    goToStep(step + 1);
  }

  function onBack(): void {
    goToStep(step - 1);
  }

  function onResume(): void {
    if (phase.name !== "resume-prompt") return;
    // PE-5: the owner invite is never saved as its own step until it is edited - start it from the step 1 contact, as a fresh run does.
    const resumed = { ...phase.draftData, ownerInvite: prefillOwner(phase.draftData.ownerInvite, phase.draftData.business) };
    setData(resumed);
    setStep(firstIncompleteStep(resumed));
    setPhase({ name: "editing" });
  }

  async function onStartOver(): Promise<void> {
    setDiscarding(true);
    try {
      const res = await api("tenants/draft", { method: "DELETE" });
      if (!res.ok) throw new Error(`draft delete ${res.status}`);
    } catch {
      toast({ kind: "error", message: "The saved draft could not be discarded. Try again." });
      return;
    } finally {
      setDiscarding(false);
      setConfirmStartOver(false);
    }
    setData(emptyWizardData());
    setStep(1);
    setPhase({ name: "editing" });
  }

  async function onSubmit(): Promise<void> {
    const stepErrors = validateStep(STEP_COUNT, data);
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length > 0) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await api("tenants", { method: "POST", body: JSON.stringify(toSubmitPayload(data)) });
      if (res.ok) {
        const body = (await res.json()) as {
          // id is optional: an older backend may not return it (#504).
          tenant: { id?: string; name: string; status: string };
          invite: { email: string; expiresAt: string; inviteToken: string };
        };
        setPhase({
          name: "success",
          tenantId: body.tenant.id || undefined,
          tenantName: body.tenant.name,
          inviteEmail: body.invite.email,
          inviteExpiresAt: body.invite.expiresAt,
          inviteToken: body.invite.inviteToken,
        });
        return;
      }
      const body = (await res.json().catch(() => null)) as ApiError | null;
      setSubmitError(body?.error?.message ?? "Provisioning failed. Check the API connection and try again.");
    } catch {
      setSubmitError("Provisioning failed. Check the API connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (phase.name === "loading") {
    return (
      <div data-testid="onb-loading" className="mx-auto w-full max-w-3xl">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-muted" />
        <div className="mt-8 h-96 animate-pulse rounded-lg bg-muted" />
      </div>
    );
  }

  if (phase.name === "success") {
    return (
      <section data-testid="onb-success" className="mx-auto w-full max-w-2xl pt-8 text-center">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-status-healthy/15">
          <Check className="size-8 text-status-healthy" aria-hidden="true" />
        </span>
        <h1 className="font-headline mt-6 text-3xl font-semibold">{phase.tenantName} is provisioned</h1>
        <p className="mt-3 text-muted-foreground">
          Tenant, outlets, system roles, tax profile and a sample menu were created together. The restaurant stays in{" "}
          <span className="font-semibold text-status-pending">provisioning</span> until it opens for trading: on its first sale, or when the owner presses Go live.
        </p>
        <div className="mx-auto mt-8 flex max-w-md items-start gap-4 rounded-lg border border-border bg-card p-5 text-left">
          <MailCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
          {/* min-w-0 lets the long invite link truncate inside the card instead of pushing past it. */}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Owner invite pending</p>
            <p className="mt-1 text-sm text-muted-foreground" data-testid="onb-success-invite-email">
              {phase.inviteEmail}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Expires {formatDate(phase.inviteExpiresAt)}
            </p>
            <InviteLinkChip token={phase.inviteToken} />
          </div>
        </div>
        <div className="mt-10 flex items-center justify-center gap-4">
          {phase.tenantId && (
            <Button asChild data-testid="wizard-open-tenant">
              <Link href={`/ops/tenants/${encodeURIComponent(phase.tenantId)}`}>Open {phase.tenantName}</Link>
            </Button>
          )}
          <Button asChild variant={phase.tenantId ? "outline" : "default"} data-testid="onb-success-tenants-link">
            <Link href="/ops/tenants">Go to Tenants</Link>
          </Button>
          <Button
            variant="outline"
            data-testid="onb-success-new"
            onClick={() => {
              setData(emptyWizardData());
              setStep(1);
              setErrors({});
              setDraftStatus({ state: "idle" });
              setPhase({ name: "editing" });
            }}
          >
            Onboard another tenant
          </Button>
        </div>
      </section>
    );
  }

  if (phase.name === "resume-prompt") {
    return (
      <section data-testid="onb-resume-prompt" className="mx-auto w-full max-w-xl pt-16">
        <h1 className="font-headline text-2xl font-semibold">Resume onboarding draft?</h1>
        <p className="mt-3 text-muted-foreground">
          You have an unfinished tenant onboarding draft, last saved{" "}
          {formatDateTime(phase.draftUpdatedAt)}. Drafts never create a tenant until final submit.
        </p>
        <div className="mt-8 flex items-center gap-4">
          <Button data-testid="onb-resume" onClick={onResume}>
            Resume draft
          </Button>
          <Button variant="outline" data-testid="onb-start-over" onClick={() => setConfirmStartOver(true)}>
            Start over
          </Button>
        </div>
        <ConfirmReasonDialog
          open={confirmStartOver}
          title="Discard the saved draft?"
          description="Everything filled in so far is deleted and the wizard starts again from step 1."
          verb="Discard draft"
          cancelLabel="Keep draft"
          destructive
          reasonRequired={false}
          busy={discarding}
          onCancel={() => setConfirmStartOver(false)}
          onConfirm={() => void onStartOver()}
        />
      </section>
    );
  }

  const active = STEPS[step - 1];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:flex-row md:gap-10">
      {/* Step indicator - backward-clickable only (EXPERIENCE.md wizard pattern). Stacks above the form below md (issue #228). */}
      <nav aria-label="Onboarding progress" className="w-full shrink-0 pt-2 md:w-56">
        <p className="font-label text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Onboarding progress
        </p>
        <ol className="mt-5 space-y-1">
          {STEPS.map(({ id, title, caption }) => {
            const isDone = id < step;
            const isActive = id === step;
            const marker = isDone ? (
              <Check className="size-3.5" aria-hidden="true" />
            ) : (
              <span className="text-xs font-semibold">{id}</span>
            );
            const markerClasses = isDone
              ? "bg-status-healthy/20 text-status-healthy"
              : isActive
                ? "bg-primary text-primary-foreground"
                : "bg-accent text-muted-foreground";
            const inner = (
              <span className="flex items-start gap-3">
                <span className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full ${markerClasses}`}>
                  {marker}
                </span>
                <span>
                  <span className={`block text-sm ${isActive ? "font-semibold text-primary" : isDone ? "text-foreground" : "text-muted-foreground"}`}>
                    {title}
                  </span>
                  <span className="block text-xs text-muted-foreground">{caption}</span>
                </span>
              </span>
            );
            return (
              <li key={id}>
                {isDone ? (
                  <button
                    type="button"
                    data-testid={`onb-step-${id}`}
                    aria-label={`Back to step ${id}: ${title}`}
                    onClick={() => goToStep(id)}
                    className="w-full rounded-lg p-2 text-left transition-colors hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {inner}
                  </button>
                ) : (
                  <span
                    data-testid={`onb-step-${id}`}
                    aria-current={isActive ? "step" : undefined}
                    className="block w-full p-2"
                  >
                    {inner}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      <section className="min-w-0 flex-1 rounded-lg border border-border/60 bg-card p-8">
        <header className="flex items-start justify-between gap-6 border-b border-border/60 pb-6">
          <div>
            <h1 className="font-headline text-2xl font-semibold">{active.title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{active.caption}</p>
          </div>
          <span data-testid="onb-draft-status" className="font-label shrink-0 rounded-md bg-accent px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {draftStatus.state === "saved"
              ? `Draft · saved ${new Date(draftStatus.at).toLocaleTimeString(DATE_LOCALE, { hour: "2-digit", minute: "2-digit" })}`
              : draftStatus.state === "error"
                ? "Draft · not saved"
                : "Draft"}
          </span>
        </header>

        {submitError ? (
          <div
            role="alert"
            data-testid="onb-error-panel"
            className="mt-6 flex items-start gap-3 rounded-lg border border-status-critical/40 bg-status-critical/10 p-4"
          >
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-status-critical" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-status-critical">Provisioning failed - nothing was created</p>
              <p className="mt-1 text-sm text-foreground">{submitError}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Your draft is kept. Fix the issue and submit again.
              </p>
            </div>
          </div>
        ) : null}

        <div className="mt-6">
          {step === 1 ? (
            <BusinessStep data={data.business} errors={errors} onChange={(value) => updateSection("business", value)} onFieldBlur={onFieldBlur} />
          ) : step === 2 ? (
            <TaxStep data={data.tax} errors={errors} onChange={(value) => updateSection("tax", value)} onFieldBlur={onFieldBlur} />
          ) : step === 3 ? (
            <OutletsStep
              data={data.brandsOutlets}
              errors={errors}
              country={data.tax.country}
              onChange={(value) => updateSection("brandsOutlets", value)}
              onFieldBlur={onFieldBlur}
            />
          ) : step === 4 ? (
            <SubscriptionStep
              data={data.subscription}
              errors={errors}
              country={data.tax.country}
              outletCount={data.brandsOutlets.outlets.length}
              onChange={(value) => updateSection("subscription", value)}
            />
          ) : (
            <OwnerInviteStep data={data.ownerInvite} errors={errors} onChange={(value) => updateSection("ownerInvite", value)} onFieldBlur={onFieldBlur} />
          )}
        </div>

        <footer className="mt-10 flex items-center justify-between border-t border-border/60 pt-6">
          <div>
            {step > 1 ? (
              <Button type="button" variant="outline" data-testid="onb-back" onClick={onBack}>
                Back
              </Button>
            ) : null}
          </div>
          <div className="flex items-center gap-4">
            {step < STEP_COUNT ? (
              <Button type="button" data-testid="onb-next" disabled={checkingTax} onClick={() => void onNext()}>
                {step === 1 ? "Next Step" : `Continue to ${STEPS[step].title}`}
              </Button>
            ) : (
              <>
                <span className="text-sm text-muted-foreground">Tenant creation ready</span>
                <Button type="button" data-testid="onb-submit" disabled={submitting} onClick={() => void onSubmit()}>
                  {submitting ? "Provisioning..." : "Send Invite & Finish"}
                </Button>
              </>
            )}
          </div>
        </footer>
      </section>
    </div>
  );
}
