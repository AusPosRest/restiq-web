import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../toast";
import { TaxRegistrationEditor } from "./tax-registration-editor";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

// Matches restiq-backend#108/#111's actual GET admin/v1/tax-registration shape.
const TAX_REGISTRATION = {
  country: "IN",
  registrationType: "gstin",
  registrationNumber: "27ABCDE1234F1Z5",
  legalEntityName: "Acme Foods Pvt Ltd",
  taxProfile: "restaurant",
  fssaiLicense: "12345678901234",
  compositionScheme: false,
  gstRegistered: true,
  gstRatePercent: 5,
  gstSplitRounding: null,
};

function stubFetch({ get = TAX_REGISTRATION, putStatus = 200 }: { get?: unknown; putStatus?: number } = {}) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url.includes("/admin/api/tax-registration") && method === "GET") return Promise.resolve(jsonResponse(get));
    if (url.includes("/admin/api/tax-registration") && method === "PUT") {
      if (putStatus === 409) {
        return Promise.resolve(jsonResponse({ error: { code: "conflict", message: "Already used by another tenant" } }, 409));
      }
      if (putStatus !== 200) {
        return Promise.resolve(jsonResponse({ error: { code: "error", message: "nope" } }, putStatus));
      }
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return Promise.resolve(jsonResponse({ ...(get as Record<string, unknown>), ...body }));
    }
    return Promise.resolve(jsonResponse({ error: { code: "not_found", message: "unhandled" } }, 404));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderEditor() {
  return render(
    <ToastProvider>
      <TaxRegistrationEditor />
    </ToastProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("TaxRegistrationEditor", () => {
  it("shows a loading skeleton, then the form seeded from the backend's record", async () => {
    stubFetch();
    renderEditor();
    expect(screen.getByTestId("tax-registration-loading")).toBeTruthy();

    await screen.findByTestId("tax-registration-form");
    expect(screen.getByTestId("tax-registration-country").textContent).toBe("India");
    expect(screen.getByTestId("tax-registration-type").textContent).toBe("GSTIN");
    expect((screen.getByTestId("tax-registration-number") as HTMLInputElement).value).toBe("27ABCDE1234F1Z5");
    expect((screen.getByTestId("tax-registration-legal-entity-name") as HTMLInputElement).value).toBe("Acme Foods Pvt Ltd");
    expect((screen.getByTestId("tax-registration-composition-scheme") as HTMLInputElement).checked).toBe(false);
    // GST Registered is an AU-only concept - never rendered for IN, not even disabled.
    expect(screen.queryByTestId("tax-registration-gst-registered")).toBeNull();
    // But the GST rate shows for IN too, since IN is always gstRegistered.
    expect((screen.getByTestId("tax-gst-rate") as HTMLInputElement).value).toBe("5");
  });

  it("PE-10: an Australian business sees no FSSAI or composition-scheme fields", async () => {
    stubFetch({ get: { ...TAX_REGISTRATION, country: "AU", registrationType: "abn", registrationNumber: "51824753556", fssaiLicense: null } });
    renderEditor();
    await screen.findByTestId("tax-registration-form");
    expect(screen.getByTestId("tax-registration-country").textContent).toBe("Australia");
    expect(screen.queryByTestId("tax-registration-fssai-license")).toBeNull();
    expect(screen.queryByTestId("tax-registration-composition-scheme")).toBeNull();
  });

  it("round-trips the GST rate through a merge-PUT and hides it once GST Registered is unchecked", async () => {
    const fetchMock = stubFetch({
      get: { ...TAX_REGISTRATION, country: "AU", registrationType: "abn", registrationNumber: "51824753556", gstRatePercent: 10 },
    });
    renderEditor();
    await screen.findByTestId("tax-registration-form");

    const rateInput = screen.getByTestId("tax-gst-rate") as HTMLInputElement;
    expect(rateInput.value).toBe("10");
    await userEvent.clear(rateInput);
    await userEvent.type(rateInput, "12.5");
    await userEvent.click(screen.getByTestId("tax-registration-save"));
    await waitFor(() => expect(screen.getByTestId("tax-registration-save")).toHaveProperty("disabled", true));

    const putCall = fetchMock.mock.calls.find(([, init]) => (init as RequestInit | undefined)?.method === "PUT");
    const sentBody = JSON.parse((putCall?.[1] as RequestInit).body as string) as Record<string, unknown>;
    expect(sentBody).toMatchObject({ gstRatePercent: 12.5 });
    expect((screen.getByTestId("tax-gst-rate") as HTMLInputElement).value).toBe("12.5");

    await userEvent.click(screen.getByTestId("tax-registration-gst-registered"));
    expect(screen.queryByTestId("tax-gst-rate")).toBeNull();
  });

  it("sends a null GST rate when the field is cleared", async () => {
    const fetchMock = stubFetch();
    renderEditor();
    await screen.findByTestId("tax-registration-form");

    await userEvent.clear(screen.getByTestId("tax-gst-rate"));
    await userEvent.click(screen.getByTestId("tax-registration-save"));
    await waitFor(() => expect(screen.getByTestId("tax-registration-save")).toHaveProperty("disabled", true));

    const putCall = fetchMock.mock.calls.find(([, init]) => (init as RequestInit | undefined)?.method === "PUT");
    const sentBody = JSON.parse((putCall?.[1] as RequestInit).body as string) as Record<string, unknown>;
    expect(sentBody).toMatchObject({ gstRatePercent: null });
  });

  it("#545: an invalid GSTIN shows the error under the field and nothing is sent", async () => {
    const fetchMock = stubFetch();
    renderEditor();
    await screen.findByTestId("tax-registration-form");

    const numberInput = screen.getByTestId("tax-registration-number");
    await userEvent.clear(numberInput);
    await userEvent.type(numberInput, "27ABC-123");
    expect((await screen.findByTestId("tax-registration-number-error")).textContent).toBe("A GSTIN is 15 letters and numbers.");
    await userEvent.click(screen.getByTestId("tax-registration-save"));
    expect(fetchMock.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === "PUT")).toBe(false);
  });

  it("#545: a 4xx with a message shows the server's message under the form, not the generic toast", async () => {
    stubFetch({ putStatus: 400 });
    renderEditor();
    await screen.findByTestId("tax-registration-form");

    await userEvent.type(screen.getByTestId("tax-registration-legal-entity-name"), "!");
    await userEvent.click(screen.getByTestId("tax-registration-save"));

    expect((await screen.findByTestId("tax-registration-save-error")).textContent).toBe("nope");
    expect(screen.queryByTestId("toast-error")).toBeNull();
  });

  it("labels the registration number field ABN when registrationType is abn", async () => {
    stubFetch({ get: { ...TAX_REGISTRATION, country: "AU", registrationType: "abn", registrationNumber: "51824753556" } });
    renderEditor();

    await screen.findByTestId("tax-registration-form");
    expect(screen.getByTestId("tax-registration-type").textContent).toBe("ABN");
    expect(screen.getByLabelText("ABN Number")).toBeTruthy();
  });

  it("shows the GST Registered toggle only for AU tenants, seeded from the loaded value", async () => {
    stubFetch({ get: { ...TAX_REGISTRATION, country: "AU", registrationType: "abn", registrationNumber: "51824753556", gstRegistered: false } });
    renderEditor();

    await screen.findByTestId("tax-registration-form");
    const toggle = screen.getByTestId("tax-registration-gst-registered") as HTMLInputElement;
    expect(toggle.checked).toBe(false);
  });

  it("saves the GST Registered toggle via the merge-PUT", async () => {
    const fetchMock = stubFetch({ get: { ...TAX_REGISTRATION, country: "AU", registrationType: "abn", registrationNumber: "51824753556", gstRegistered: true } });
    renderEditor();
    await screen.findByTestId("tax-registration-form");

    await userEvent.click(screen.getByTestId("tax-registration-gst-registered"));
    await userEvent.click(screen.getByTestId("tax-registration-save"));
    await waitFor(() => expect(screen.getByTestId("tax-registration-save")).toHaveProperty("disabled", true));

    const putCall = fetchMock.mock.calls.find(([, init]) => (init as RequestInit | undefined)?.method === "PUT");
    const sentBody = JSON.parse((putCall?.[1] as RequestInit).body as string) as Record<string, unknown>;
    expect(sentBody).toMatchObject({ gstRegistered: false });
  });

  it("#369: an India CGST/SGST tenant picks the GST split rounding and saves it as gstSplitRounding", async () => {
    const fetchMock = stubFetch();
    renderEditor();
    await screen.findByTestId("tax-registration-form");

    expect(screen.getByTestId("tax-gst-split-rounding").textContent).toContain("CGST ₹7.22 + SGST ₹7.23 = ₹14.45");
    // null from the backend reads as the default, exact_total.
    expect((screen.getByTestId("tax-gst-split-rounding-exact_total") as HTMLInputElement).checked).toBe(true);
    await userEvent.click(screen.getByTestId("tax-gst-split-rounding-equal_half_even"));
    expect((screen.getByTestId("tax-gst-split-rounding-equal_half_even") as HTMLInputElement).checked).toBe(true);
    await userEvent.click(screen.getByTestId("tax-registration-save"));
    await waitFor(() => expect(screen.getByTestId("tax-registration-save")).toHaveProperty("disabled", true));

    const putCall = fetchMock.mock.calls.find(([, init]) => (init as RequestInit | undefined)?.method === "PUT");
    const sentBody = JSON.parse((putCall?.[1] as RequestInit).body as string) as Record<string, unknown>;
    expect(sentBody).toMatchObject({ gstSplitRounding: "equal_half_even" });
  });

  it("#369: hides GST split rounding for composition-scheme and Australian tenants", async () => {
    stubFetch({ get: { ...TAX_REGISTRATION, compositionScheme: true } });
    renderEditor();
    await screen.findByTestId("tax-registration-form");
    expect(screen.queryByTestId("tax-gst-split-rounding")).toBeNull();
    cleanup();

    const fetchMock = stubFetch({ get: { ...TAX_REGISTRATION, country: "AU", registrationType: "abn", registrationNumber: "51824753556" } });
    renderEditor();
    await screen.findByTestId("tax-registration-form");
    expect(screen.queryByTestId("tax-gst-split-rounding")).toBeNull();
    await userEvent.click(screen.getByTestId("tax-registration-gst-registered"));
    await userEvent.click(screen.getByTestId("tax-registration-save"));
    await waitFor(() => expect(screen.getByTestId("tax-registration-save")).toHaveProperty("disabled", true));
    const putCall = fetchMock.mock.calls.find(([, init]) => (init as RequestInit | undefined)?.method === "PUT");
    expect(JSON.parse((putCall?.[1] as RequestInit).body as string)).not.toHaveProperty("gstSplitRounding");
  });

  it("shows a retryable error panel when the load fails", async () => {
    const fetchMock = vi.fn(() => Promise.resolve(jsonResponse({ error: { code: "error", message: "nope" } }, 500)));
    vi.stubGlobal("fetch", fetchMock);
    renderEditor();

    await screen.findByTestId("tax-registration-load-error");
    await userEvent.click(screen.getByTestId("tax-registration-load-error-retry"));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("keeps Save disabled until something changes, then saves via a merge-PUT and toasts success", async () => {
    const fetchMock = stubFetch();
    renderEditor();
    await screen.findByTestId("tax-registration-form");

    const save = screen.getByTestId("tax-registration-save");
    expect(save).toHaveProperty("disabled", true);

    const legalName = screen.getByTestId("tax-registration-legal-entity-name");
    await userEvent.clear(legalName);
    await userEvent.type(legalName, "Acme Foods LLP");
    expect(save).toHaveProperty("disabled", false);

    await userEvent.click(save);
    await waitFor(() => expect(save).toHaveProperty("disabled", true));
    expect((await screen.findByTestId("toast-success")).textContent).toContain("Tax registration saved");

    const putCall = fetchMock.mock.calls.find(([, init]) => (init as RequestInit | undefined)?.method === "PUT");
    const sentBody = JSON.parse((putCall?.[1] as RequestInit).body as string) as Record<string, unknown>;
    // country/registrationType are read-only and must never be sent back.
    expect(sentBody).not.toHaveProperty("country");
    expect(sentBody).not.toHaveProperty("registrationType");
    expect(sentBody).toMatchObject({ registrationNumber: "27ABCDE1234F1Z5", legalEntityName: "Acme Foods LLP" });
  });

  it("surfaces a 409 as a specific inline error on the registration number field, not a generic toast", async () => {
    stubFetch({ putStatus: 409 });
    renderEditor();
    await screen.findByTestId("tax-registration-form");

    const numberInput = screen.getByTestId("tax-registration-number");
    await userEvent.clear(numberInput);
    await userEvent.type(numberInput, "29ABCDE1234F1Z5");
    await userEvent.click(screen.getByTestId("tax-registration-save"));

    expect((await screen.findByTestId("tax-registration-number-conflict-error")).textContent).toBe("Already registered to another business");
    expect(screen.queryByTestId("toast-error")).toBeNull();
    // Save stays enabled (still dirty) so the owner can fix the number and retry.
    expect(screen.getByTestId("tax-registration-save")).toHaveProperty("disabled", false);
  });

  it("rolls back to a generic error toast with retry on a non-conflict save failure", async () => {
    stubFetch({ putStatus: 500 });
    renderEditor();
    await screen.findByTestId("tax-registration-form");

    await userEvent.type(screen.getByTestId("tax-registration-legal-entity-name"), "!");
    await userEvent.click(screen.getByTestId("tax-registration-save"));

    expect((await screen.findByTestId("toast-error")).textContent).toContain("Couldn't save your tax registration");
    expect(screen.queryByTestId("tax-registration-number-conflict-error")).toBeNull();
  });

  it("requires a non-empty registration number and blocks Save", async () => {
    stubFetch();
    renderEditor();
    await screen.findByTestId("tax-registration-form");

    const numberInput = screen.getByTestId("tax-registration-number");
    await userEvent.clear(numberInput);

    expect((await screen.findByTestId("tax-registration-number-error")).textContent).toBe("GSTIN number is required.");
    expect(screen.getByTestId("tax-registration-save")).toHaveProperty("disabled", true);
  });
});
