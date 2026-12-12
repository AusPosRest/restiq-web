import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DateRangeFilter, quickRange } from "./date-range-filter";
import type { DateRangeQuery } from "./payments-state";

const KOLKATA = "Asia/Kolkata";
// 20:00 UTC is already 01:30 the next day in Kolkata.
const NOW = new Date("2026-09-03T20:00:00.000Z");

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("quickRange", () => {
  it("uses the outlet-local calendar day", () => {
    expect(quickRange("today", NOW, KOLKATA)).toEqual({ fromDate: "2026-09-04", toDate: "2026-09-04" });
    expect(quickRange("yesterday", NOW, KOLKATA)).toEqual({ fromDate: "2026-09-03", toDate: "2026-09-03" });
    expect(quickRange("7d", NOW, KOLKATA)).toEqual({ fromDate: "2026-08-29", toDate: "2026-09-04" });
    expect(quickRange("month", NOW, KOLKATA)).toEqual({ fromDate: "2026-09-01", toDate: "2026-09-04" });
  });

  it("crosses month and year ends", () => {
    const newYear = new Date("2027-01-01T06:00:00.000Z");
    expect(quickRange("yesterday", newYear, KOLKATA)).toEqual({ fromDate: "2026-12-31", toDate: "2026-12-31" });
    expect(quickRange("7d", newYear, KOLKATA)).toEqual({ fromDate: "2026-12-26", toDate: "2027-01-01" });
  });
});

function Harness() {
  const [range, setRange] = useState<DateRangeQuery>({ fromDate: "2026-01-01", toDate: "2026-01-02" });
  return <DateRangeFilter idPrefix="payments" range={range} timeZone={KOLKATA} onChange={setRange} />;
}

describe("DateRangeFilter quick buttons", () => {
  it("set both date inputs", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    render(<Harness />);
    const from = screen.getByTestId("payments-filter-from") as HTMLInputElement;
    const to = screen.getByTestId("payments-filter-to") as HTMLInputElement;

    fireEvent.click(screen.getByTestId("report-range-7d"));
    expect([from.value, to.value]).toEqual(["2026-08-29", "2026-09-04"]);
    fireEvent.click(screen.getByTestId("report-range-yesterday"));
    expect([from.value, to.value]).toEqual(["2026-09-03", "2026-09-03"]);
    fireEvent.click(screen.getByTestId("report-range-month"));
    expect([from.value, to.value]).toEqual(["2026-09-01", "2026-09-04"]);
    fireEvent.click(screen.getByTestId("report-range-today"));
    expect([from.value, to.value]).toEqual(["2026-09-04", "2026-09-04"]);
  });
});
