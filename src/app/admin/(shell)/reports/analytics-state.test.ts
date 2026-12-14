import { describe, expect, it } from "vitest";
import {
  bucketLabel,
  busiestBucket,
  formatMinutes,
  formatMoneyExact,
  formatSeconds,
  isAnalyticsReportKey,
  lastDaysRange,
  methodLabel,
  overShortLabel,
  reportPreview,
  shareOf,
} from "./analytics-state";

describe("analytics-state", () => {
  it("knows which catalogue keys have a report page", () => {
    expect(isAnalyticsReportKey("sales-summary")).toBe(true);
    expect(isAnalyticsReportKey("z-report")).toBe(true);
    expect(isAnalyticsReportKey("menu-catalogue")).toBe(false);
    expect(isAnalyticsReportKey("toString")).toBe(false);
  });

  it("labels hourly and daily buckets", () => {
    expect(bucketLabel("00", "hour")).toBe("12am");
    expect(bucketLabel("13", "hour")).toBe("1pm");
    expect(bucketLabel("2026-09-15", "day")).toBe("15 Sep");
  });

  it("finds the busiest bucket, or none when nothing sold", () => {
    expect(busiestBucket([{ key: "a", grossMinor: 5 }, { key: "b", grossMinor: 9 }, { key: "c", grossMinor: 2 }])?.key).toBe("b");
    expect(busiestBucket([{ key: "a", grossMinor: 0 }])).toBeNull();
  });

  it("formats durations", () => {
    expect(formatSeconds(null)).toBe("—");
    expect(formatSeconds(45)).toBe("45s");
    expect(formatSeconds(750)).toBe("12m 30s");
    expect(formatSeconds(3900)).toBe("1h 5m");
    expect(formatMinutes(42)).toBe("42 min");
    expect(formatMinutes(70)).toBe("1h 10m");
  });

  it("formats exact tax money and over/short", () => {
    expect(formatMoneyExact(150050, "INR")).toBe("₹1,500.50");
    expect(formatMoneyExact(150050, "AUD")).toBe("$1,500.50");
    expect(overShortLabel(null, "INR")).toBe("—");
    expect(overShortLabel(0, "INR")).toBe("Balanced");
    expect(overShortLabel(-500, "INR")).toBe("Short ₹5");
    expect(overShortLabel(1200, "INR")).toBe("Over ₹12");
  });

  it("labels tender methods and shares", () => {
    expect(methodLabel("upi_manual")).toBe("UPI (manual)");
    expect(methodLabel("something_new")).toBe("something_new");
    expect(shareOf(1, 3)).toBe(33);
    expect(shareOf(1, 0)).toBe(0);
  });

  it("builds the last-N-days range in outlet-local dates", () => {
    const now = new Date("2026-09-03T10:00:00.000Z");
    expect(lastDaysRange(1, now, "Asia/Kolkata")).toEqual({ fromDate: "2026-09-03", toDate: "2026-09-03" });
    expect(lastDaysRange(7, now, "Asia/Kolkata")).toEqual({ fromDate: "2026-08-28", toDate: "2026-09-03" });
  });

  it("reportPreview picks two headline figures and a trend per report", () => {
    const sales = reportPreview("sales-summary", { currency: "INR", netMinor: 397600, billCount: 6, granularity: "day", series: [{ key: "2026-09-15", billCount: 6, grossMinor: 400000 }] });
    expect(sales.stats.map((s) => s.value)).toEqual(["₹3976", "6"]);
    expect(sales.series).toEqual([{ label: "15 Sep", value: 400000 }]);
    const menu = reportPreview("menu-engineering", { currency: "INR", totalQuantity: 9, items: [{ name: "Dal", quantity: 2 }, { name: "Naan", quantity: 7 }] });
    expect(menu.stats[0]).toEqual({ label: "Top seller", value: "Naan" });
    expect(menu.series.map((p) => p.label)).toEqual(["Naan", "Dal"]);
    const z = reportPreview("z-report", { currency: "INR", totals: { takingsMinor: 120000, overShortMinor: 0 }, shifts: [] });
    expect(z.stats[1]).toEqual({ label: "Over/short", value: "Balanced" });
    const ops = reportPreview("operations-summary", { currency: "INR", kitchen: { averageSeconds: 95 }, tables: { averageMinutes: null }, stations: [] });
    expect(ops.stats.map((s) => s.value)).toEqual(["1m 35s", "—"]);
  });
});
