import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PaymentsView } from "../../api";
import { ToastProvider } from "../../toast";
import { PaymentsTab } from "./payments-tab";

const VIEW: PaymentsView = {
  tenantId: "t1",
  stripeAccountId: "acct_1",
  status: "onboarding",
  requirementsDue: 0,
  cardPaymentsActive: false,
  payoutsActive: false,
  detailsSubmitted: false,
  requirements: [],
  allowedMethods: ["card"],
  feePercentBps: 0,
  feeFixedMinor: "0",
  currency: "AUD",
};

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}

describe("PaymentsTab", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("reloads the Stripe status when the console tab becomes visible again (#570)", async () => {
    let status: PaymentsView["status"] = "onboarding";
    const fetchMock = vi.fn((url: string) => {
      if (url.endsWith("/tenants/t1/payments")) return Promise.resolve(json({ payments: { ...VIEW, status } }));
      if (url.includes("card-readers")) return Promise.resolve(json({ readers: [] }));
      return Promise.resolve(json({ orders: [] }));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <PaymentsTab tenantId="t1" outlets={[]} testMode={false} />
      </ToastProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("payments-status").textContent).toMatch(/onboarding/i));

    status = "active";
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(screen.getByTestId("payments-status").textContent).toMatch(/active/i));
  });
});
