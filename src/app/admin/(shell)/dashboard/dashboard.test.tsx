import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OutletProvider } from "../outlet-context";
import { Dashboard } from "./dashboard";
import { formatAsOf, type DashboardView } from "./dashboard-state";

const NO_DATA = { amountMinor: 0, currency: "INR", hasData: false, message: "No sales data yet - connect POS to see live figures" };
const QUIET_DAY = { billCount: 0, grossMinor: 0, refundedMinor: 0, netMinor: 0, averageBillMinor: 0, openOrderCount: 0, byMethod: [] };
const BUSY_DAY = {
  billCount: 3,
  grossMinor: 8462000,
  refundedMinor: 30000,
  netMinor: 8432000,
  averageBillMinor: 2820667,
  openOrderCount: 4,
  byMethod: [
    { method: "card_terminal", amountMinor: 6000000 },
    { method: "upi_manual", amountMinor: 2462000 },
  ],
};

const MULTI_OUTLET: DashboardView = {
  asOf: "2026-08-24T09:05:00.000Z",
  tenant: { outletCount: 2, staffCount: 12, menuItemCount: 84, deviceCount: 7 },
  outlets: [
    {
      outletId: "o1",
      outletName: "Indiranagar",
      today: BUSY_DAY,
      sales: { amountMinor: 8432000, currency: "INR", hasData: true, message: "" },
      margin: { amountMinor: 2396288, currency: "INR", hasData: true, message: "" },
      labourCost: { amountMinor: 1200000, currency: "INR", hasData: true, message: "" },
      waste: { amountMinor: 124000, currency: "INR", hasData: true, message: "" },
    },
    {
      outletId: "o2",
      outletName: "Koramangala",
      today: QUIET_DAY,
      sales: NO_DATA,
      margin: NO_DATA,
      labourCost: NO_DATA,
      waste: NO_DATA,
    },
  ],
};

const SINGLE_OUTLET: DashboardView = {
  asOf: "2026-08-24T09:05:00.000Z",
  tenant: { outletCount: 1, staffCount: 3, menuItemCount: 20, deviceCount: 2 },
  outlets: [
    {
      outletId: "o1",
      outletName: "Whitefield",
      today: QUIET_DAY,
      sales: NO_DATA,
      margin: NO_DATA,
      labourCost: NO_DATA,
      waste: NO_DATA,
    },
  ],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function stubFetch(view: DashboardView) {
  const fetchMock = vi.fn(() => Promise.resolve(jsonResponse(view)));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

// Pre-existing, unrelated-to-CAP-10 fix (found while working issue #39): the
// "same day" branch of formatAsOf() compares the asOf fixture against the
// real system clock, so this test silently broke the day the calendar moved
// past the fixture's hardcoded 2026-08-24 - not a CAP-8 regression, just a
// missing clock pin. Fixed the same way devices.test.tsx already pins Date
// for its own fixture-relative assertions.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-08-24T12:00:00.000Z"));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Dashboard", () => {
  it("shows a loading skeleton, then real counts for outlets/staff/menu items/devices", async () => {
    stubFetch(MULTI_OUTLET);
    render(<Dashboard />);
    expect(screen.getByTestId("dashboard-loading")).toBeTruthy();

    expect((await screen.findByTestId("dashboard-count-outlets-value")).textContent).toBe("2");
    expect(screen.getByTestId("dashboard-count-staff-value").textContent).toBe("12");
    expect(screen.getByTestId("dashboard-count-menu-items-value").textContent).toBe("84");
    expect(screen.getByTestId("dashboard-count-devices-value").textContent).toBe("7");
  });

  it("shows a retryable error panel when loading fails", async () => {
    const fetchMock = vi.fn(() => Promise.resolve(jsonResponse({ error: { code: "error", message: "nope" } }, 500)));
    vi.stubGlobal("fetch", fetchMock);
    render(<Dashboard />);

    await screen.findByTestId("dashboard-load-error");
    await userEvent.click(screen.getByTestId("dashboard-load-error-retry"));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("renders real figures for an outlet with sales data, and the honest no-data state for one without", async () => {
    stubFetch(MULTI_OUTLET);
    render(<Dashboard />);
    await screen.findByTestId("dashboard-count-outlets-value");

    expect(screen.getByTestId("outlet-kpi-o1-sales-value").textContent).toBe("₹84,320.00");
    // Only Sales has a data source; margin/labour/waste tiles are not shown (walkthrough fix).
    expect(screen.queryByTestId("outlet-kpi-o1-margin-value")).toBeNull();
    expect(screen.queryByTestId("outlet-kpi-o1-sales-empty")).toBeNull();

    const noDataTile = screen.getByTestId("outlet-kpi-o2-sales-empty");
    expect(noDataTile.textContent).toBe("No sales yet today.");
    expect(screen.queryByTestId("outlet-kpi-o2-margin-empty")).toBeNull();
    expect(screen.queryByTestId("outlet-kpi-o2-sales-value")).toBeNull();
  });

  it("CU-7/PE-33: shows the day at a glance - bills, average, refunds, open orders, payment split - linked to the payments report", async () => {
    stubFetch(MULTI_OUTLET);
    render(<Dashboard />);

    expect((await screen.findByTestId("outlet-kpi-o1-bills-value")).textContent).toBe("3");
    expect(screen.getByTestId("outlet-kpi-o1-average-bill").textContent).toBe("Average ₹28,206.67");
    expect(screen.getByTestId("outlet-kpi-o1-refunds-value").textContent).toBe("₹300.00");
    expect(screen.getByTestId("outlet-kpi-o1-open-orders-value").textContent).toBe("4");
    expect(screen.getByTestId("outlet-kpi-o1-by-method-card_terminal").textContent).toBe("Card terminal₹60,000.00");
    expect(screen.getByTestId("outlet-kpi-o1-by-method-upi_manual").textContent).toBe("UPI₹24,620.00");
    expect(screen.getByTestId("outlet-kpi-o1-sales").getAttribute("href")).toBe("/admin/reports/payments");
  });

  it("renders a cross-outlet comparison table with real and honest no-data cells side by side", async () => {
    stubFetch(MULTI_OUTLET);
    render(<Dashboard />);
    const table = await screen.findByTestId("dashboard-comparison-table");

    const row1 = within(table).getByTestId("dashboard-comparison-row-o1");
    expect(within(row1).getByTestId("dashboard-comparison-o1-sales").textContent).toBe("₹84,320.00");
    const row2 = within(table).getByTestId("dashboard-comparison-row-o2");
    expect(within(row2).getByTestId("dashboard-comparison-o2-sales").textContent).toBe("No sales yet today");
  });

  it("does not render the comparison table for a single-outlet tenant", async () => {
    stubFetch(SINGLE_OUTLET);
    render(<Dashboard />);
    await screen.findByTestId("dashboard-count-outlets-value");

    expect(screen.queryByTestId("dashboard-comparison-table")).toBeNull();
  });

  it("formats the freshness badge as-of time - always live, since the backend computes it fresh on every request", async () => {
    // formatAsOf's bare-time vs. dated format depends on whether `asOf` is
    // "today" - pin the clock to the fixture's own day so this doesn't
    // silently flip format (and fail) once the real date moves on.
    // Fake only Date, not timers - RTL's findBy*/waitFor polling relies on
    // real setTimeout/setInterval and would hang under a fully-faked clock.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-08-24T12:00:00.000Z"));
    try {
      stubFetch(MULTI_OUTLET);
      render(<Dashboard />);

      const badge = await screen.findByTestId("dashboard-freshness-badge");
      // The viewer's own clock, so the expected text follows the runner's zone.
      expect(badge.textContent).toContain(`As of ${formatAsOf("2026-08-24T09:05:00.000Z")}`);
      expect(badge.getAttribute("data-stale")).toBe("false");
    } finally {
      vi.useRealTimers();
    }
  });

  it("formats the as-of time in the selected outlet's timezone, not the browser's (#409)", async () => {
    sessionStorage.clear();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-08-24T12:00:00.000Z"));
    try {
      vi.stubGlobal(
        "fetch",
        vi.fn((input: RequestInfo | URL) =>
          Promise.resolve(
            String(input).includes("/outlets")
              ? jsonResponse([{ id: "o1", name: "Sydney", address: "1 George St", type: "dine_in", timezone: "Australia/Sydney" }])
              : jsonResponse(MULTI_OUTLET),
          ),
        ),
      );
      render(
        <OutletProvider>
          <Dashboard />
        </OutletProvider>,
      );
      await screen.findByTestId("dashboard-freshness-badge");
      // 09:05 UTC is 7:05pm in Sydney (AEST, UTC+10)
      await waitFor(() => expect(screen.getByTestId("dashboard-freshness-badge").textContent).toContain("As of 7:05pm"));
    } finally {
      vi.useRealTimers();
    }
  });
  describe("setup banner (#557)", () => {
    function stubWithChecklist(tenantStatus: string) {
      const steps = ["outlet_details", "menu_import", "floor_plan", "devices", "staff"].map((step, i) => ({ step, completed: i < 3, completedAt: null }));
      vi.stubGlobal(
        "fetch",
        vi.fn((input: RequestInfo | URL) =>
          Promise.resolve(String(input).endsWith("/checklist") ? jsonResponse({ steps, canGoLive: false, tenantStatus }) : jsonResponse(SINGLE_OUTLET)),
        ),
      );
    }

    it("asks an owner with setup unfinished to continue it, with the step count", async () => {
      stubWithChecklist("provisioning");
      render(<Dashboard />);
      const banner = await screen.findByTestId("dashboard-setup-banner");
      expect(banner.textContent).toContain("Finish setting up (3 of 5 done)");
      expect(screen.getByTestId("dashboard-setup-banner-link").getAttribute("href")).toBe("/admin/onboarding");
    });

    it("shows no banner once the restaurant is live", async () => {
      stubWithChecklist("active");
      render(<Dashboard />);
      await screen.findByTestId("dashboard-count-outlets-value");
      await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([u]) => String(u).endsWith("/checklist"))).toBe(true));
      await new Promise((r) => setTimeout(r, 0));
      expect(screen.queryByTestId("dashboard-setup-banner")).toBeNull();
    });
  });
});
