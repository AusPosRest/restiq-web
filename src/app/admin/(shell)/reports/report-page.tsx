"use client";

// Shared shell for the analytics report pages (issue #243): scoped by the
// shell's outlet switcher with the same key={outlet.id} remount as Payments,
// an outlet-local date range (payments-state.ts's helpers, plus quick
// ranges), load/error/retry, and Export CSV. Each report only supplies its
// body - see analytics-reports.tsx.
import { ArrowLeft, BarChart3, Download, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { AdminApiError, exportRangeReport, fetchRangeReport } from "../../api";
import { LoadErrorPanel, Skeleton } from "../data-states";
import type { OutletView } from "../menu/menu-state";
import { useOutlets } from "../outlet-context";
import { useToast } from "../toast";
import { ANALYTICS_REPORTS, lastDaysRange, type AnalyticsReportKey } from "./analytics-state";
import { defaultDateRange, toIsoRange, type DateRangeQuery } from "./payments-state";
import { downloadReportExport } from "./reports-state";

const DATE_INPUT_CLASS =
  "h-9 rounded-lg border border-border bg-input px-2.5 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const FILTER_LABEL_CLASS = "font-label mb-1 block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground";
const QUICK_RANGES = [
  { days: 1, label: "Today" },
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
] as const;

type RenderReport<T> = (data: T, outlet: OutletView) => ReactNode;

function LoadingShell() {
  return (
    <div className="space-y-6" data-testid="report-loading">
      <Skeleton className="h-8 w-56" />
      <BodySkeleton />
    </div>
  );
}

function BodySkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}

export function ReportPage<T>({ reportKey, children }: Readonly<{ reportKey: AnalyticsReportKey; children: RenderReport<T> }>) {
  const { outlets, loading, selectedOutletId } = useOutlets();

  if (loading) return <LoadingShell />;

  if (outlets.length === 0) {
    return (
      <div data-testid="report-no-outlets" className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border/60 bg-card/50 px-8 py-16 text-center">
        <BarChart3 className="size-8 text-muted-foreground" aria-hidden="true" />
        <p className="font-headline text-lg font-medium">No outlets yet</p>
        <p className="max-w-md text-sm text-muted-foreground">Once your outlets are trading, their reports will show up here.</p>
      </div>
    );
  }

  const outlet = outlets.find((candidate) => candidate.id === selectedOutletId);
  if (!outlet) return <LoadingShell />;

  return (
    <OutletReport key={outlet.id} reportKey={reportKey} outlet={outlet}>
      {children}
    </OutletReport>
  );
}

// Same landed/key shape as payments.tsx's usePaymentsData: a response only
// counts if it's for the outlet/range/attempt currently on screen.
function useReportData<T>(reportKey: AnalyticsReportKey, outletId: string, timeZone: string, range: DateRangeQuery) {
  const [attempt, setAttempt] = useState(0);
  const [landed, setLanded] = useState<{ key: string; failed: boolean; data: T | null } | null>(null);
  const key = `${reportKey}|${outletId}|${range.fromDate}|${range.toDate}|${attempt}`;

  useEffect(() => {
    let cancelled = false;
    fetchRangeReport<T>(reportKey, { outletId, ...toIsoRange(range, timeZone) })
      .then((data) => {
        if (!cancelled) setLanded({ key, failed: false, data });
      })
      .catch(() => {
        if (!cancelled) setLanded({ key, failed: true, data: null });
      });
    return () => {
      cancelled = true;
    };
    // key is derived from exactly these - listing them (not key) keeps the effect re-running when one changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportKey, outletId, range.fromDate, range.toDate, attempt, timeZone]);

  const current = landed?.key === key ? landed : null;
  return { loading: current === null, failed: current?.failed ?? false, data: current?.data ?? null, retry: () => setAttempt((n) => n + 1) };
}

function OutletReport<T>({ reportKey, outlet, children }: Readonly<{ reportKey: AnalyticsReportKey; outlet: OutletView; children: RenderReport<T> }>) {
  const toast = useToast();
  const { title, description } = ANALYTICS_REPORTS[reportKey];
  const [range, setRange] = useState<DateRangeQuery>(() => defaultDateRange(new Date(), outlet.timezone));
  const { loading, failed, data, retry } = useReportData<T>(reportKey, outlet.id, outlet.timezone, range);
  const [exporting, setExporting] = useState(false);

  async function handleExport() {
    setExporting(true);
    try {
      const result = await exportRangeReport(reportKey, { outletId: outlet.id, ...toIsoRange(range, outlet.timezone) });
      downloadReportExport(result);
      toast({ kind: "success", message: `${result.filename} downloaded.` });
    } catch (error) {
      toast({ kind: "error", message: error instanceof AdminApiError ? error.message : `Couldn't export ${title}.` });
    } finally {
      setExporting(false);
    }
  }

  function isQuickRange(days: number): boolean {
    const quick = lastDaysRange(days, new Date(), outlet.timezone);
    return quick.fromDate === range.fromDate && quick.toDate === range.toDate;
  }

  return (
    <div className="flex flex-1 flex-col gap-6" data-testid={`report-${reportKey}`}>
      <Link
        href="/admin/reports"
        data-testid="report-back"
        className="inline-flex w-fit items-center gap-1 rounded-md text-sm text-muted-foreground hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Reports
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-headline text-2xl font-semibold">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {outlet.name} · {description}
          </p>
        </div>
        <Button variant="secondary" size="sm" data-testid="report-export" disabled={exporting || !data} onClick={() => void handleExport()}>
          {exporting ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
          {exporting ? "Exporting..." : "Export CSV"}
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border/40 bg-card p-4">
        <div>
          <label htmlFor="report-filter-from" className={FILTER_LABEL_CLASS}>
            From
          </label>
          <input
            id="report-filter-from"
            data-testid="report-filter-from"
            type="date"
            value={range.fromDate}
            max={range.toDate}
            onChange={(event) => setRange((current) => ({ ...current, fromDate: event.target.value }))}
            className={DATE_INPUT_CLASS}
          />
        </div>
        <div>
          <label htmlFor="report-filter-to" className={FILTER_LABEL_CLASS}>
            To
          </label>
          <input
            id="report-filter-to"
            data-testid="report-filter-to"
            type="date"
            value={range.toDate}
            min={range.fromDate}
            onChange={(event) => setRange((current) => ({ ...current, toDate: event.target.value }))}
            className={DATE_INPUT_CLASS}
          />
        </div>
        <div className="flex gap-1 rounded-lg border border-border bg-input p-1" role="group" aria-label="Quick ranges">
          {QUICK_RANGES.map(({ days, label }) => {
            const active = isQuickRange(days);
            return (
              <button
                key={days}
                type="button"
                aria-pressed={active}
                data-testid={`report-range-${days}`}
                onClick={() => setRange(lastDaysRange(days, new Date(), outlet.timezone))}
                className={`rounded-md px-2.5 py-1 text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {failed && <LoadErrorPanel testId="report-load-error" message={`${title} couldn't be loaded.`} onRetry={retry} />}
      {loading && !failed && <BodySkeleton />}
      {!loading && !failed && data && children(data, outlet)}
    </div>
  );
}
