"use client";

// The outlet-local From/To date filter shared by the Payments and Top items
// reports (payments-state.ts's DateRangeQuery/toIsoRange do the date math).
import { outletLocalDate, type DateRangeQuery } from "./payments-state";

const DATE_INPUT_CLASS =
  "h-9 rounded-lg border border-border bg-input px-2.5 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const QUICK_BUTTON_CLASS =
  "h-11 rounded-lg border border-border bg-input px-3 text-sm font-medium text-foreground hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-9";
const FILTER_LABEL_CLASS = "font-label mb-1 block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground";

export type QuickRange = "today" | "yesterday" | "7d" | "month";

const QUICK_RANGES: readonly { key: QuickRange; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "7d", label: "Last 7 days" },
  { key: "month", label: "This month" },
];

/** `dateStr` ("YYYY-MM-DD") moved by `days` calendar days. */
function shiftDate(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days)).toISOString().slice(0, 10);
}

/** The outlet-local From/To for a quick-range button; "Last 7 days" counts today. */
export function quickRange(kind: QuickRange, now: Date, timeZone: string): DateRangeQuery {
  const today = outletLocalDate(now, timeZone);
  if (kind === "yesterday") {
    const yesterday = shiftDate(today, -1);
    return { fromDate: yesterday, toDate: yesterday };
  }
  if (kind === "7d") return { fromDate: shiftDate(today, -6), toDate: today };
  if (kind === "month") return { fromDate: `${today.slice(0, 8)}01`, toDate: today };
  return { fromDate: today, toDate: today };
}

export function DateRangeFilter({
  idPrefix,
  range,
  timeZone,
  onChange,
}: Readonly<{
  idPrefix: string;
  range: DateRangeQuery;
  timeZone: string;
  onChange: (update: (current: DateRangeQuery) => DateRangeQuery) => void;
}>) {
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border/40 bg-card p-4">
      <div className="flex w-full flex-wrap gap-2">
        {QUICK_RANGES.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            data-testid={`report-range-${key}`}
            onClick={() => onChange(() => quickRange(key, new Date(), timeZone))}
            className={QUICK_BUTTON_CLASS}
          >
            {label}
          </button>
        ))}
      </div>
      <div>
        <label htmlFor={`${idPrefix}-filter-from`} className={FILTER_LABEL_CLASS}>
          From
        </label>
        <input
          id={`${idPrefix}-filter-from`}
          data-testid={`${idPrefix}-filter-from`}
          type="date"
          value={range.fromDate}
          max={range.toDate}
          onChange={(event) => onChange((current) => ({ ...current, fromDate: event.target.value }))}
          className={DATE_INPUT_CLASS}
        />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-filter-to`} className={FILTER_LABEL_CLASS}>
          To
        </label>
        <input
          id={`${idPrefix}-filter-to`}
          data-testid={`${idPrefix}-filter-to`}
          type="date"
          value={range.toDate}
          min={range.fromDate}
          onChange={(event) => onChange((current) => ({ ...current, toDate: event.target.value }))}
          className={DATE_INPUT_CLASS}
        />
      </div>
    </div>
  );
}
