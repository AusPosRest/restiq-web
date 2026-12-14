import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OutletProvider } from "../outlet-context";
import { ToastProvider } from "../toast";
import { GstBasBody, MenuEngineeringBody, OperationsBody, SalesSummaryPage, ZReportBody } from "./analytics-reports";
import type { GstBasReport, MenuEngineeringReport, OperationsReport, SalesSummaryReport, ZReport } from "./analytics-state";

const OUTLETS = [{ id: "outlet-1", name: "Indiranagar", address: "100 Ft Road", type: "dine_in", timezone: "Asia/Kolkata" }];

// "Today" in Asia/Kolkata for this system time is 2026-09-03 (same fixture as payments.test.tsx).
const SYSTEM_TIME = "2026-09-03T10:00:00.000Z";
const TODAY_FROM_ISO = "2026-09-02T18:30:00.000Z";
const TODAY_TO_ISO = "2026-09-03T18:29:59.999Z";
const SEVEN_DAYS_FROM_ISO = "2026-08-27T18:30:00.000Z";

const SALES: SalesSummaryReport = {
  currency: "INR",
  billCount: 3,
  grossMinor: 36750,
  discountMinor: 0,
  taxMinor: 1750,
  refundCount: 1,
  refundMinor: 5250,
  netMinor: 31500,
  averageBillMinor: 12250,
  byMethod: [
    { method: "upi_manual", amountMinor: 21000 },
    { method: "cash", amountMinor: 15750 },
  ],
  bySource: [
    { source: "pos", billCount: 3, grossMinor: 36750 },
    { source: "qr", billCount: 0, grossMinor: 0 },
  ],
  granularity: "hour",
  series: Array.from({ length: 24 }, (_, hour) => ({ key: String(hour).padStart(2, "0"), billCount: hour === 13 ? 3 : 0, grossMinor: hour === 13 ? 36750 : 0 })),
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function stubFetch() {
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/admin/api/outlets")) return Promise.resolve(jsonResponse(OUTLETS));
    if (url.includes("/reports/sales-summary/export")) {
      return Promise.resolve(new Response("hour,bills,gross\r\n", { headers: { "content-type": "text/csv", "content-disposition": 'attachment; filename="sales-summary.csv"' } }));
    }
    if (url.includes("/reports/sales-summary")) return Promise.resolve(jsonResponse(SALES));
    return Promise.resolve(jsonResponse({ error: { code: "not_found", message: "unhandled" } }, 404));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  sessionStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(SYSTEM_TIME));
  // recharts' ResponsiveContainer measures with ResizeObserver, which jsdom lacks.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("SalesSummaryPage", () => {
  it("loads today's outlet-local range and renders the KPIs, busiest hour and payment mix", async () => {
    const fetchMock = stubFetch();
    render(
      <ToastProvider>
        <OutletProvider>
          <SalesSummaryPage />
        </OutletProvider>
      </ToastProvider>,
    );

    expect(await screen.findByTestId("sales-summary-net-value")).toHaveProperty("textContent", "₹315");
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(`/reports/sales-summary?outletId=outlet-1&from=${encodeURIComponent(TODAY_FROM_ISO)}&to=${encodeURIComponent(TODAY_TO_ISO)}`),
      expect.anything(),
    );
    expect(screen.getByTestId("sales-summary-busiest-value").textContent).toBe("1pm");
    expect(screen.getByTestId("sales-summary-methods-table-row-0").textContent).toContain("UPI (manual)");
    expect(screen.getByTestId("sales-summary-methods-table-row-0").textContent).toContain("57%");
    expect(screen.getByTestId("report-range-1").getAttribute("aria-pressed")).toBe("true");
  });

  it("refetches for a quick range and exports the same range as CSV", async () => {
    const fetchMock = stubFetch();
    Object.assign(URL, { createObjectURL: vi.fn(() => "blob:report"), revokeObjectURL: vi.fn() });
    render(
      <ToastProvider>
        <OutletProvider>
          <SalesSummaryPage />
        </OutletProvider>
      </ToastProvider>,
    );
    await screen.findByTestId("sales-summary-net-value");

    await userEvent.click(screen.getByTestId("report-range-7"));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining(`from=${encodeURIComponent(SEVEN_DAYS_FROM_ISO)}`), expect.anything()));
    await screen.findByTestId("sales-summary-net-value");

    await userEvent.click(screen.getByTestId("report-export"));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining(`/reports/sales-summary/export?outletId=outlet-1&from=${encodeURIComponent(SEVEN_DAYS_FROM_ISO)}`)),
    );
    expect(await screen.findByTestId("toast-success")).toBeTruthy();
  });
});

describe("report bodies", () => {
  it("GST/BAS shows exact tax and the Australian BAS labels", () => {
    const report: GstBasReport = {
      currency: "AUD",
      country: "AU",
      billCount: 1,
      salesInclTaxMinor: 11000,
      taxableMinor: 10000,
      taxMinor: 1000,
      lines: [{ label: "GST", ratePercent: 10, taxMinor: 1000 }],
      refundInclTaxMinor: 1100,
      refundTaxMinor: 100,
      netSalesInclTaxMinor: 9900,
      netTaxMinor: 900,
      bas: { g1Minor: 9900, gstOnSales1AMinor: 900 },
    };
    render(<GstBasBody data={report} />);
    expect(screen.getByTestId("gst-bas-net-tax-value").textContent).toBe("$9.00");
    expect(screen.getByTestId("gst-bas-bas-table").textContent).toContain("G1 Total sales (incl. GST)");
    expect(screen.getByTestId("gst-bas-bas-table").textContent).toContain("$99.00");
  });

  it("the Z report shows each shift's over/short and an open shift", () => {
    const report: ZReport = {
      currency: "INR",
      shifts: [
        {
          shiftId: "s1",
          openedAt: "2026-09-03T03:30:00.000Z",
          closedAt: null,
          openedBy: "Asha",
          closedBy: null,
          floatMinor: 50000,
          expectedMinor: null,
          countedMinor: null,
          overShortMinor: null,
          paidOutMinor: 2000,
          bankDropMinor: 0,
          billCount: 3,
          takingsMinor: 36750,
          byMethod: [{ method: "cash", amountMinor: 15750 }],
        },
        {
          shiftId: "s2",
          openedAt: "2026-09-02T03:30:00.000Z",
          closedAt: "2026-09-02T15:30:00.000Z",
          openedBy: "Vikram",
          closedBy: "Vikram",
          floatMinor: 50000,
          expectedMinor: 60000,
          countedMinor: 59500,
          overShortMinor: -500,
          paidOutMinor: 0,
          bankDropMinor: 0,
          billCount: 1,
          takingsMinor: 10000,
          byMethod: [],
        },
      ],
      totals: { billCount: 4, takingsMinor: 46750, paidOutMinor: 2000, bankDropMinor: 0, overShortMinor: -500 },
    };
    render(<ZReportBody data={report} timeZone="Asia/Kolkata" />);
    expect(screen.getByTestId("z-report-over-short-value").textContent).toBe("Short ₹5");
    expect(screen.getByTestId("z-report-shifts-table-row-0").textContent).toContain("Still open");
    expect(screen.getByTestId("z-report-shifts-table-row-1").textContent).toContain("Short ₹5");
  });

  it("the Z report explains where shifts come from when there are none", () => {
    render(<ZReportBody data={{ currency: "INR", shifts: [], totals: { billCount: 0, takingsMinor: 0, paidOutMinor: 0, bankDropMinor: 0, overShortMinor: 0 } }} timeZone="Asia/Kolkata" />);
    expect(screen.getByTestId("z-report-shifts").textContent).toContain("opened and closed from the POS till");
  });

  it("Menu Engineering flags popular and slow items", () => {
    const report: MenuEngineeringReport = {
      currency: "INR",
      totalQuantity: 4,
      totalRevenueMinor: 35000,
      lineCount: 3,
      modifierAttachPercent: 0,
      popularityThresholdPercent: 35,
      items: [
        { itemId: "a", name: "Dosa", category: "Mains", quantity: 3, revenueMinor: 30000, mixPercent: 75, revenuePercent: 85.7, popularity: "high" },
        { itemId: "b", name: "Lassi", category: "Drinks", quantity: 1, revenueMinor: 5000, mixPercent: 25, revenuePercent: 14.3, popularity: "low" },
      ],
      categories: [{ name: "Mains", quantity: 3, revenueMinor: 30000, revenuePercent: 85.7 }],
    };
    render(<MenuEngineeringBody data={report} />);
    expect(screen.getByTestId("menu-engineering-popularity-a").textContent).toBe("Popular");
    expect(screen.getByTestId("menu-engineering-popularity-b").textContent).toBe("Slow");
  });

  it("Operations shows ticket times per station and cash movements", () => {
    const station = { stationId: "s1", station: "Grill", ticketCount: 2, bumpedCount: 2, averageSeconds: 450, p90Seconds: 600, recalls: 1 };
    const report: OperationsReport = {
      currency: "INR",
      kitchen: { ...station, stationId: null, station: "All stations" },
      stations: [station],
      tables: { billCount: 3, averageMinutes: 42, p90Minutes: 55 },
      discounts: { count: 0, amountMinor: 0 },
      refunds: { count: 1, amountMinor: 5250 },
      cash: { paidOutCount: 1, paidOutMinor: 2000, bankDropCount: 1, bankDropMinor: 10000 },
    };
    render(<OperationsBody data={report} />);
    expect(screen.getByTestId("operations-ticket-average-value").textContent).toBe("7m 30s");
    expect(screen.getByTestId("operations-table-time-value").textContent).toBe("42 min");
    expect(screen.getByTestId("operations-stations-table-row-0").textContent).toContain("Grill");
    expect(screen.getByTestId("operations-cash-table-row-1").textContent).toContain("₹100");
  });
});
