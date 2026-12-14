// Wizard behavior against a mocked API: step navigation + validation, draft
// auto-save/resume, and the atomic-failure error panel that keeps the draft.
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../toast";
import { OnboardingWizard } from "./wizard";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

type FetchCall = { path: string; method: string; body: unknown };

let fetchCalls: FetchCall[] = [];
// PE-6: the API answers { draft: null } when there is no draft (it used to 404).
let draftResponse: { status: number; body: unknown } = { status: 200, body: { draft: null } };
let slugAnswer: (slug: string) => unknown = (slug) => ({ slug, available: true, reason: null });
let taxAnswer: { status: number; body: unknown } = { status: 200, body: { available: true, reason: null } };
let deleteStatus = 204;
let submitResponse: { status: number; body: unknown } = { status: 201, body: null };

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body ?? {}), { status, headers: { "content-type": "application/json" } });
}

beforeEach(() => {
  fetchCalls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      const method = init?.method ?? "GET";
      fetchCalls.push({ path, method, body: init?.body ? JSON.parse(init.body as string) : undefined });
      if (path === "/ops/api/tenants/draft" && method === "GET") return jsonResponse(draftResponse.status, draftResponse.body);
      if (path === "/ops/api/tenants/draft" && method === "DELETE") return new Response(null, { status: deleteStatus });
      if (path.startsWith("/ops/api/tenants/draft/steps/") && method === "PUT") {
        return jsonResponse(200, { updatedAt: new Date().toISOString() });
      }
      if (path.startsWith("/ops/api/tenants/tax-number-available?")) return jsonResponse(taxAnswer.status, taxAnswer.body);
      if (path.startsWith("/ops/api/tenant-slugs/")) return jsonResponse(200, slugAnswer(path.split("/").pop() ?? ""));
      if (path === "/ops/api/tenants" && method === "POST") return jsonResponse(submitResponse.status, submitResponse.body);
      throw new Error(`Unexpected fetch: ${method} ${path}`);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  draftResponse = { status: 200, body: { draft: null } };
  deleteStatus = 204;
  taxAnswer = { status: 200, body: { available: true, reason: null } };
});

async function renderFresh() {
  render(<OnboardingWizard />, { wrapper: ToastProvider });
  await screen.findByTestId("onb-company-name");
}

async function fillStep1(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByTestId("onb-company-name"), "Spice Route Hospitality");
  await user.type(screen.getByTestId("onb-registered-address"), "12 MG Road, Bengaluru");
  await user.type(screen.getByTestId("onb-contact-name"), "Arjun Mehta");
  await user.type(screen.getByTestId("onb-contact-email"), "arjun@spiceroute.example");
  await user.type(screen.getByTestId("onb-contact-phone"), "+91 98765 43210");
}

async function reachStep2WithGstin(user: ReturnType<typeof userEvent.setup>, gstin: string) {
  await fillStep1(user);
  await user.click(screen.getByTestId("onb-next"));
  await screen.findByRole("heading", { name: "Tax & Compliance" });
  await user.type(screen.getByTestId("onb-registration-number"), gstin);
  await user.type(screen.getByTestId("onb-legal-entity-name"), "Spice Route Pvt Ltd");
}

describe("OnboardingWizard tax number check (PE-6)", () => {
  it("stops on step 2 when another tenant already uses the GSTIN, without naming it", async () => {
    taxAnswer = { status: 200, body: { available: false, reason: "taken" } };
    const user = userEvent.setup();
    await renderFresh();
    await reachStep2WithGstin(user, "29abcde1234f1z5");
    await user.click(screen.getByTestId("onb-next"));

    expect((await screen.findByTestId("onb-registration-number-error")).textContent).toBe("Another restaurant on NiftyPOS already uses this GSTIN.");
    expect(screen.getByRole("heading", { name: "Tax & Compliance" })).toBeDefined();
    const check = fetchCalls.find((call) => call.path.startsWith("/ops/api/tenants/tax-number-available?"));
    expect(check?.path).toBe("/ops/api/tenants/tax-number-available?country=IN&number=29ABCDE1234F1Z5");
  });

  it("flags a taken number as soon as the field is left", async () => {
    taxAnswer = { status: 200, body: { available: false, reason: "taken" } };
    const user = userEvent.setup();
    await renderFresh();
    await fillStep1(user);
    await user.click(screen.getByTestId("onb-next"));
    await screen.findByRole("heading", { name: "Tax & Compliance" });
    await user.type(screen.getByTestId("onb-registration-number"), "29ABCDE1234F1Z5");
    await user.tab();
    expect((await screen.findByTestId("onb-registration-number-error")).textContent).toContain("already uses this GSTIN");
  });

  it("moves on to step 3 when the number is free, or when the check cannot be made", async () => {
    const user = userEvent.setup();
    await renderFresh();
    await reachStep2WithGstin(user, "29ABCDE1234F1Z5");
    await user.click(screen.getByTestId("onb-next"));
    await screen.findByRole("heading", { name: "Brands & Outlets" });
    cleanup();

    taxAnswer = { status: 500, body: { error: { code: "error", message: "down" } } };
    await renderFresh();
    await reachStep2WithGstin(user, "29ABCDE1234F1Z5");
    await user.click(screen.getByTestId("onb-next"));
    await screen.findByRole("heading", { name: "Brands & Outlets" });
  });
});

describe("OnboardingWizard", () => {
  it("checks the subdomain on blur and says whether it is free, taken or not allowed (D14)", async () => {
    const user = userEvent.setup();
    await renderFresh();
    expect(screen.getByTestId("onb-slug-note").textContent).toContain("Leave blank");

    await user.type(screen.getByTestId("onb-slug"), "BayLeaf");
    expect((screen.getByTestId("onb-slug") as HTMLInputElement).value).toBe("bayleaf");
    await user.tab();
    await waitFor(() => expect(screen.getByTestId("onb-slug-note").textContent).toContain("bayleaf.idelta.com.au is available"));
    expect(fetchCalls.some((c) => c.path === "/ops/api/tenant-slugs/bayleaf")).toBe(true);

    slugAnswer = (slug) => ({ slug, available: false, reason: "taken" });
    await user.clear(screen.getByTestId("onb-slug"));
    await user.type(screen.getByTestId("onb-slug"), "spice");
    await user.tab();
    await waitFor(() => expect(screen.getByTestId("onb-slug-note").textContent).toContain("already used by another restaurant"));

    // A badly formed name is refused on the spot and never sent to the API.
    const before = fetchCalls.length;
    await user.clear(screen.getByTestId("onb-slug"));
    await user.type(screen.getByTestId("onb-slug"), "a");
    await user.tab();
    expect(screen.getByTestId("onb-slug-error").textContent).toContain("3 to 32");
    expect(fetchCalls.length).toBe(before);
    slugAnswer = (slug) => ({ slug, available: true, reason: null });
  });

  it("renders step 1 fresh when no draft exists", async () => {
    await renderFresh();
    expect(screen.getByRole("heading", { name: "Business Details" })).toBeDefined();
    expect(screen.getByTestId("onb-step-1").getAttribute("aria-current")).toBe("step");
  });

  it("blocks Next on an invalid step and shows field errors", async () => {
    const user = userEvent.setup();
    await renderFresh();
    await user.click(screen.getByTestId("onb-next"));
    expect(screen.getByTestId("onb-company-name-error").textContent).toContain("required");
    expect(screen.getByRole("heading", { name: "Business Details" })).toBeDefined();
  });

  it("validates a field on blur", async () => {
    const user = userEvent.setup();
    await renderFresh();
    await user.type(screen.getByTestId("onb-contact-email"), "not-an-email");
    await user.tab();
    await screen.findByTestId("onb-contact-email-error");
  });

  it("advances on a valid step and auto-saves the draft step", async () => {
    const user = userEvent.setup();
    await renderFresh();
    await fillStep1(user);
    await user.click(screen.getByTestId("onb-next"));
    await screen.findByRole("heading", { name: "Tax & Compliance" });
    await waitFor(() => {
      const save = fetchCalls.find((call) => call.path === "/ops/api/tenants/draft/steps/1" && call.method === "PUT");
      expect(save).toBeDefined();
      expect((save?.body as { companyName: string }).companyName).toBe("Spice Route Hospitality");
    });
  });

  it("hides the GST rate and composition-scheme fields when GST applicable is turned off", async () => {
    const user = userEvent.setup();
    await renderFresh();
    await fillStep1(user);
    await user.click(screen.getByTestId("onb-next"));
    await screen.findByRole("heading", { name: "Tax & Compliance" });

    expect(screen.getByTestId("onb-gst-rate")).toBeDefined();
    expect(screen.getByTestId("onb-composition-scheme")).toBeDefined();

    await user.click(screen.getByTestId("onb-gst-applicable"));
    expect(screen.queryByTestId("onb-gst-rate")).toBeNull();
    expect(screen.queryByTestId("onb-composition-scheme")).toBeNull();

    await user.click(screen.getByTestId("onb-gst-applicable"));
    expect(screen.getByTestId("onb-gst-rate")).toBeDefined();
  });

  it("lets the step indicator navigate backwards but never forwards", async () => {
    const user = userEvent.setup();
    await renderFresh();
    await fillStep1(user);
    await user.click(screen.getByTestId("onb-next"));
    await screen.findByRole("heading", { name: "Tax & Compliance" });

    // Future steps are not buttons at all.
    expect(screen.getByTestId("onb-step-3").tagName).toBe("SPAN");
    // Completed steps are clickable and go back.
    expect(screen.getByTestId("onb-step-1").tagName).toBe("BUTTON");
    await user.click(screen.getByTestId("onb-step-1"));
    await screen.findByRole("heading", { name: "Business Details" });
    expect(screen.getByDisplayValue("Spice Route Hospitality")).toBeDefined();
  });

  it("offers resume when a draft exists and loads its data", async () => {
    draftResponse = {
      status: 200,
      body: {
        draft: {
          steps: { "1": { companyName: "Drafted Co", registeredAddress: "x", contactName: "y", contactEmail: "d@e.example", contactPhone: "1" } },
          updatedAt: new Date().toISOString(),
        },
      },
    };
    const user = userEvent.setup();
    render(<OnboardingWizard />, { wrapper: ToastProvider });
    await screen.findByTestId("onb-resume-prompt");
    await user.click(screen.getByTestId("onb-resume"));
    // Step 1 validates, so resume lands on step 2.
    await screen.findByRole("heading", { name: "Tax & Compliance" });
    await user.click(screen.getByTestId("onb-step-1"));
    expect(await screen.findByDisplayValue("Drafted Co")).toBeDefined();
  });

  it("starts over by deleting the draft", async () => {
    draftResponse = {
      status: 200,
      body: { draft: { steps: { "1": { companyName: "Drafted Co" } }, updatedAt: new Date().toISOString() } },
    };
    const user = userEvent.setup();
    render(<OnboardingWizard />, { wrapper: ToastProvider });
    await screen.findByTestId("onb-resume-prompt");
    await user.click(screen.getByTestId("onb-start-over"));
    // #558: asks first - nothing is deleted until the operator confirms.
    expect((await screen.findByTestId("confirm-dialog")).textContent).toContain("Discard the saved draft?");
    expect(screen.getByTestId("confirm-cancel").textContent).toBe("Keep draft");
    expect(fetchCalls.some((call) => call.method === "DELETE")).toBe(false);
    await user.click(screen.getByTestId("confirm-submit"));
    await screen.findByTestId("onb-company-name");
    expect(fetchCalls.some((call) => call.path === "/ops/api/tenants/draft" && call.method === "DELETE")).toBe(true);
    expect((screen.getByTestId("onb-company-name") as HTMLInputElement).value).toBe("");
  });

  it("keeps the draft when the operator chooses Keep draft", async () => {
    draftResponse = { status: 200, body: { draft: { steps: { "1": { companyName: "Drafted Co" } }, updatedAt: new Date().toISOString() } } };
    const user = userEvent.setup();
    render(<OnboardingWizard />, { wrapper: ToastProvider });
    await user.click(await screen.findByTestId("onb-start-over"));
    await user.click(await screen.findByTestId("confirm-cancel"));
    expect(screen.queryByTestId("confirm-dialog")).toBeNull();
    expect(screen.getByTestId("onb-resume-prompt")).toBeTruthy();
    expect(fetchCalls.some((call) => call.method === "DELETE")).toBe(false);
  });

  it("keeps the resume prompt and says so when the draft cannot be discarded", async () => {
    draftResponse = { status: 200, body: { draft: { steps: { "1": { companyName: "Drafted Co" } }, updatedAt: new Date().toISOString() } } };
    deleteStatus = 500;
    const user = userEvent.setup();
    render(<OnboardingWizard />, { wrapper: ToastProvider });
    await user.click(await screen.findByTestId("onb-start-over"));
    await user.click(await screen.findByTestId("confirm-submit"));
    expect(await screen.findByText("The saved draft could not be discarded. Try again.")).toBeTruthy();
    expect(screen.getByTestId("onb-resume-prompt")).toBeTruthy();
    expect(screen.queryByTestId("onb-company-name")).toBeNull();
  });

  it("shows the atomic-failure panel on submit failure and keeps the draft", async () => {
    draftResponse = {
      status: 200,
      body: {
        draft: {
          steps: {
            "1": { companyName: "Spice Route", registeredAddress: "a", contactName: "b", contactEmail: "c@d.example", contactPhone: "1" },
            "2": { country: "IN", registrationNumber: "29ABCDE1234F1Z5", legalEntityName: "L", taxProfile: "India GST - CGST/SGST split" },
            "3": { brandName: "SR", outlets: [{ name: "O1", address: "A", type: "dine_in", timezone: "Asia/Kolkata" }] },
            "4": { plan: "standard", billingPeriod: "monthly" },
            "5": { email: "owner@d.example", firstName: "F", lastName: "L" },
          },
          updatedAt: new Date().toISOString(),
        },
      },
    };
    submitResponse = { status: 409, body: { error: { code: "conflict", message: "A tenant with this tax registration number already exists" } } };

    const user = userEvent.setup();
    render(<OnboardingWizard />, { wrapper: ToastProvider });
    await screen.findByTestId("onb-resume-prompt");
    await user.click(screen.getByTestId("onb-resume"));
    await screen.findByTestId("onb-submit");
    await user.click(screen.getByTestId("onb-submit"));

    const panel = await screen.findByTestId("onb-error-panel");
    expect(panel.textContent).toContain("nothing was created");
    expect(panel.textContent).toContain("draft is kept");
    // The wizard never deletes the draft on failure.
    expect(fetchCalls.some((call) => call.method === "DELETE")).toBe(false);
  });

  it("shows the success screen with the pending invite after submit", async () => {
    draftResponse = {
      status: 200,
      body: {
        draft: {
          steps: {
            "1": { companyName: "Spice Route", registeredAddress: "a", contactName: "b", contactEmail: "c@d.example", contactPhone: "1" },
            "2": { country: "IN", registrationNumber: "29ABCDE1234F1Z5", legalEntityName: "L", taxProfile: "India GST - CGST/SGST split" },
            "3": { brandName: "SR", outlets: [{ name: "O1", address: "A", type: "dine_in", timezone: "Asia/Kolkata" }] },
            "4": { plan: "enterprise", billingPeriod: "monthly" },
            "5": { email: "owner@d.example", firstName: "F", lastName: "L" },
          },
          updatedAt: new Date().toISOString(),
        },
      },
    };
    submitResponse = {
      status: 201,
      body: {
        tenant: { id: "t-1", name: "Spice Route", status: "provisioning" },
        invite: { email: "owner@d.example", expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(), inviteToken: "a".repeat(64) },
      },
    };

    const user = userEvent.setup();
    render(<OnboardingWizard />, { wrapper: ToastProvider });
    await screen.findByTestId("onb-resume-prompt");
    await user.click(screen.getByTestId("onb-resume"));
    await screen.findByTestId("onb-submit");
    await user.click(screen.getByTestId("onb-submit"));

    await screen.findByTestId("onb-success");
    expect(screen.getByTestId("onb-success-invite-email").textContent).toBe("owner@d.example");
    // Issue #85: the accept link must be visible and carry the raw token.
    expect(screen.getByTestId("invite-link-url").textContent).toContain(`/admin/invite/${"a".repeat(64)}`);
    expect(screen.getByTestId("onb-success-tenants-link").getAttribute("href")).toBe("/ops/tenants");
    // #504: the new restaurant can be opened straight away.
    const open = screen.getByTestId("wizard-open-tenant");
    expect(open.textContent).toBe("Open Spice Route");
    expect(open.getAttribute("href")).toBe("/ops/tenants/t-1");
    expect(screen.getByTestId("onb-success-new")).toBeTruthy();
  });

  const STEPS_1_TO_3 = {
    "1": { companyName: "Spice Route", registeredAddress: "a", contactName: "Asha Rao", contactEmail: "asha@d.example", contactPhone: "1" },
    "2": { country: "IN", registrationNumber: "29ABCDE1234F1Z5", legalEntityName: "L", taxProfile: "India GST - CGST/SGST split" },
    "3": { brandName: "SR", outlets: [{ name: "O1", address: "A", type: "dine_in", timezone: "Asia/Kolkata" }] },
  };

  // PE-5: a resumed draft never saved step 5 - the owner invite starts from the step 1 contact, like a fresh run.
  it("prefills the owner invite from the primary contact when a draft is resumed", async () => {
    draftResponse = { status: 200, body: { draft: { steps: { ...STEPS_1_TO_3, "4": { plan: "standard", billingPeriod: "monthly" } }, updatedAt: new Date().toISOString() } } };
    const user = userEvent.setup();
    render(<OnboardingWizard />, { wrapper: ToastProvider });
    await screen.findByTestId("onb-resume-prompt");
    await user.click(screen.getByTestId("onb-resume"));
    await screen.findByTestId("onb-submit");
    expect((screen.getByTestId("onb-owner-email") as HTMLInputElement).value).toBe("asha@d.example");
    expect((screen.getByTestId("onb-owner-first-name") as HTMLInputElement).value).toBe("Asha");
    expect((screen.getByTestId("onb-owner-last-name") as HTMLInputElement).value).toBe("Rao");
  });

  // restiq-backend#213: the "Test tenant" switch on the plan step goes out as testMode on submit.
  it("provisions a Test tenant when the Test tenant switch is on", async () => {
    draftResponse = { status: 200, body: { draft: { steps: STEPS_1_TO_3, updatedAt: new Date().toISOString() } } };
    submitResponse = {
      status: 201,
      body: { tenant: { id: "t-1", name: "Spice Route", status: "provisioning" }, invite: { email: "asha@d.example", expiresAt: new Date().toISOString(), inviteToken: "a".repeat(64) } },
    };
    const user = userEvent.setup();
    render(<OnboardingWizard />, { wrapper: ToastProvider });
    await screen.findByTestId("onb-resume-prompt");
    await user.click(screen.getByTestId("onb-resume"));
    await user.click(await screen.findByTestId("onb-plan-standard"));
    const toggle = screen.getByTestId("onb-test-mode");
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    await user.click(toggle);
    await user.click(screen.getByTestId("onb-next"));
    await user.click(await screen.findByTestId("onb-submit"));
    await screen.findByTestId("onb-success");
    const submit = fetchCalls.find((call) => call.path === "/ops/api/tenants" && call.method === "POST");
    expect(submit?.body).toMatchObject({ testMode: true, subscription: { plan: "standard", billingPeriod: "monthly" } });
    expect((submit?.body as { subscription: Record<string, unknown> }).subscription).not.toHaveProperty("testMode");
  });

  // #504: an older backend that returns no tenant id keeps the old buttons.
  it("falls back to the Tenants list when the response has no tenant id", async () => {
    draftResponse = { status: 200, body: { draft: { steps: STEPS_1_TO_3, updatedAt: new Date().toISOString() } } };
    submitResponse = {
      status: 201,
      body: { tenant: { name: "Spice Route", status: "provisioning" }, invite: { email: "asha@d.example", expiresAt: new Date().toISOString(), inviteToken: "a".repeat(64) } },
    };
    const user = userEvent.setup();
    render(<OnboardingWizard />, { wrapper: ToastProvider });
    await screen.findByTestId("onb-resume-prompt");
    await user.click(screen.getByTestId("onb-resume"));
    await user.click(await screen.findByTestId("onb-plan-standard"));
    await user.click(screen.getByTestId("onb-next"));
    await user.click(await screen.findByTestId("onb-submit"));
    await screen.findByTestId("onb-success");
    expect(screen.queryByTestId("wizard-open-tenant")).toBeNull();
    expect(screen.getByTestId("onb-success-tenants-link").getAttribute("href")).toBe("/ops/tenants");
    expect(screen.getByTestId("onb-success-new")).toBeTruthy();
  });
});
