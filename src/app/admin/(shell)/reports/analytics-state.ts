// Pure logic for the analytics report pages (issue #243, the web half of
// restiq-backend#152): the wire shapes of the five reports, which catalogue
// keys open a page instead of a bare CSV, and display helpers - free of
// React so they're unit-tested without a DOM, same split as payments-state.ts.
//
// Every response carries its own `currency` (the backend derives it from
// the tenant's country), so these pages format money with it rather than
// the local INR constant older admin pages use.
import { formatPriceMinor } from "../menu/menu-state";
import { outletLocalDate, type DateRangeQuery } from "./payments-state";

export type AnalyticsReportKey = "sales-summary" | "gst-bas" | "z-report" | "menu-engineering" | "operations-summary";

export const ANALYTICS_REPORTS: Record<AnalyticsReportKey, { title: string; description: string }> = {
  "sales-summary": { title: "Sales Summary", description: "Net sales, bills, payment mix and your busiest times." },
  "gst-bas": { title: "GST/BAS Report", description: "Tax collected by rate, less refunds issued in the period." },
  "z-report": { title: "End-of-day (Z) Report", description: "Each shift's float, cash count, over/short and takings." },
  "menu-engineering": { title: "Menu Engineering", description: "What sells: units, revenue and share of sales by item." },
  "operations-summary": { title: "Operations Summary", description: "Kitchen ticket times, table times, discounts, refunds and cash movements." },
};

export function isAnalyticsReportKey(key: string): key is AnalyticsReportKey {
  return (Object.keys(ANALYTICS_REPORTS) as string[]).includes(key);
}

// --- Wire shapes (restiq-backend src/admin/reports/analytics.ts).

export interface MethodTotal {
  method: string;
  amountMinor: number;
}

export type Granularity = "hour" | "day";

interface Priced {
  currency: string;
}

export interface SalesSummaryReport extends Priced {
  billCount: number;
  grossMinor: number;
  discountMinor: number;
  taxMinor: number;
  refundCount: number;
  refundMinor: number;
  netMinor: number;
  averageBillMinor: number;
  byMethod: MethodTotal[];
  bySource: { source: "pos" | "qr"; billCount: number; grossMinor: number }[];
  granularity: Granularity;
  series: { key: string; billCount: number; grossMinor: number }[];
}

export interface GstBasReport extends Priced {
  country: string;
  billCount: number;
  salesInclTaxMinor: number;
  taxableMinor: number;
  taxMinor: number;
  lines: { label: string; ratePercent: number; taxMinor: number }[];
  refundInclTaxMinor: number;
  refundTaxMinor: number;
  netSalesInclTaxMinor: number;
  netTaxMinor: number;
  bas: { g1Minor: number; gstOnSales1AMinor: number } | null;
}

export interface ZShift {
  shiftId: string;
  openedAt: string;
  closedAt: string | null;
  openedBy: string;
  closedBy: string | null;
  floatMinor: number;
  expectedMinor: number | null;
  countedMinor: number | null;
  overShortMinor: number | null;
  paidOutMinor: number;
  bankDropMinor: number;
  billCount: number;
  takingsMinor: number;
  byMethod: MethodTotal[];
}

export interface ZReport extends Priced {
  shifts: ZShift[];
  totals: { billCount: number; takingsMinor: number; paidOutMinor: number; bankDropMinor: number; overShortMinor: number };
}

export interface MenuItemRow {
  itemId: string;
  name: string;
  category: string;
  quantity: number;
  revenueMinor: number;
  mixPercent: number;
  revenuePercent: number;
  popularity: "high" | "low";
}

export interface MenuEngineeringReport extends Priced {
  totalQuantity: number;
  totalRevenueMinor: number;
  lineCount: number;
  modifierAttachPercent: number;
  popularityThresholdPercent: number;
  items: MenuItemRow[];
  categories: { name: string; quantity: number; revenueMinor: number; revenuePercent: number }[];
}

export interface StationTimes {
  stationId: string | null;
  station: string;
  ticketCount: number;
  bumpedCount: number;
  averageSeconds: number | null;
  p90Seconds: number | null;
  recalls: number;
}

export interface OperationsReport extends Priced {
  kitchen: StationTimes;
  stations: StationTimes[];
  tables: { billCount: number; averageMinutes: number | null; p90Minutes: number | null };
  discounts: { count: number; amountMinor: number };
  refunds: { count: number; amountMinor: number };
  cash: { paidOutCount: number; paidOutMinor: number; bankDropCount: number; bankDropMinor: number };
}

// --- Display helpers.

const METHOD_LABELS: Record<string, string> = {
  cash: "Cash",
  upi_manual: "UPI (manual)",
  upi_intent: "UPI",
  upi_qr: "UPI QR",
  card_online: "Card (online)",
  card_terminal: "Card (terminal)",
  external: "External",
};

export function methodLabel(method: string): string {
  return METHOD_LABELS[method] ?? method;
}

// Spelled out rather than Intl's "short" month, which varies by ICU build ("Sep" vs "Sept").
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Chart label for a series bucket: "13" -> "1pm", "2026-09-15" -> "15 Sep". */
export function bucketLabel(key: string, granularity: Granularity): string {
  if (granularity === "hour") {
    const hour = Number(key);
    return `${hour % 12 === 0 ? 12 : hour % 12}${hour >= 12 ? "pm" : "am"}`;
  }
  const [, month, day] = key.split("-").map(Number);
  return `${day ?? ""} ${MONTHS[(month ?? 1) - 1] ?? ""}`;
}

/** The bucket with the most sales, or null when nothing sold. */
export function busiestBucket<T extends { grossMinor: number }>(series: readonly T[]): T | null {
  return series.reduce<T | null>((best, bucket) => (bucket.grossMinor > (best?.grossMinor ?? 0) ? bucket : best), null);
}

export function formatSeconds(seconds: number | null): string {
  if (seconds === null) return "—";
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes}m ${seconds % 60}s` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function formatMinutes(minutes: number | null): string {
  if (minutes === null) return "—";
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** Two-decimal money for tax figures, where formatPriceMinor's whole-unit rounding would misstate a return. */
export function formatMoneyExact(minor: number, currency: string): string {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-AU", { style: "currency", currency }).format(minor / 100);
}

export function overShortLabel(minor: number | null, currency: string): string {
  if (minor === null) return "—";
  if (minor === 0) return "Balanced";
  return `${minor > 0 ? "Over" : "Short"} ${formatPriceMinor(Math.abs(minor), currency)}`;
}

/** `part` as a whole-number percentage of `whole`; 0 when whole is 0. */
export function shareOf(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 100);
}

export function formatShiftTime(iso: string, timeZone: string): string {
  return new Date(iso).toLocaleString("en-GB", { timeZone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** The last `days` outlet-local days ending today - the page's quick-range buttons. */
export function lastDaysRange(days: number, now: Date, timeZone: string): DateRangeQuery {
  return { fromDate: outletLocalDate(new Date(now.getTime() - (days - 1) * 86_400_000), timeZone), toDate: outletLocalDate(now, timeZone) };
}

// --- Catalogue previews: the at-a-glance figures each report card shows
// for the last 7 days, so the catalogue reads as a dashboard and the card
// itself opens the full report.

export interface ReportPreview {
  stats: { label: string; value: string }[];
  /** Small trend to sparkline; empty when the report has no natural series. */
  series: { label: string; value: number }[];
}

export function reportPreview(key: AnalyticsReportKey, data: unknown): ReportPreview {
  switch (key) {
    case "sales-summary": {
      const report = data as SalesSummaryReport;
      return {
        stats: [
          { label: "Net sales", value: formatPriceMinor(report.netMinor, report.currency) },
          { label: "Bills", value: String(report.billCount) },
        ],
        series: report.series.map((bucket) => ({ label: bucketLabel(bucket.key, report.granularity), value: bucket.grossMinor })),
      };
    }
    case "gst-bas": {
      const report = data as GstBasReport;
      return {
        stats: [
          { label: "Net tax", value: formatMoneyExact(report.netTaxMinor, report.currency) },
          { label: "Sales incl. tax", value: formatPriceMinor(report.netSalesInclTaxMinor, report.currency) },
        ],
        series: report.lines.map((line) => ({ label: `${line.label} ${line.ratePercent}%`, value: line.taxMinor })),
      };
    }
    case "z-report": {
      const report = data as ZReport;
      return {
        stats: [
          { label: "Takings", value: formatPriceMinor(report.totals.takingsMinor, report.currency) },
          { label: "Over/short", value: overShortLabel(report.totals.overShortMinor, report.currency) },
        ],
        series: report.shifts.map((shift) => ({ label: shift.openedBy, value: shift.takingsMinor })),
      };
    }
    case "menu-engineering": {
      const report = data as MenuEngineeringReport;
      const top = [...report.items].sort((a, b) => b.quantity - a.quantity).slice(0, 7);
      return {
        stats: [
          { label: "Top seller", value: top[0]?.name ?? "—" },
          { label: "Units sold", value: String(report.totalQuantity) },
        ],
        series: top.map((item) => ({ label: item.name, value: item.quantity })),
      };
    }
    case "operations-summary": {
      const report = data as OperationsReport;
      return {
        stats: [
          { label: "Avg ticket", value: formatSeconds(report.kitchen.averageSeconds) },
          { label: "Avg table", value: formatMinutes(report.tables.averageMinutes) },
        ],
        series: report.stations.map((station) => ({ label: station.station, value: station.ticketCount })),
      };
    }
  }
}
