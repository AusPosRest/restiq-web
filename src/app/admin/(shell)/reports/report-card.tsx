"use client";

// A single report tile (DESIGN.md "Report card grid"). Real reports
// (exportFormats non-empty) get a working Export CSV action; pending ones
// show the backend's honest message instead of a fake preview - `message`
// doubles as the card's body copy for both states (see reports-state.ts's
// file header). Live analytics reports (#243) are different: the whole card
// is a link to the report's own page, and it carries a 7-day preview (two
// headline figures and a sparkline) so the catalogue reads at a glance.
import { ArrowRight, Download, Loader2 } from "lucide-react";
import Link from "next/link";
import { Bar, BarChart, ResponsiveContainer } from "recharts";
import { Button } from "@/components/ui/button";
import { Skeleton } from "../data-states";
import type { OutletView } from "../menu/menu-state";
import { useAdminLoad } from "../use-admin-load";
import { isAnalyticsReportKey, lastDaysRange, reportPreview, type AnalyticsReportKey } from "./analytics-state";
import { toIsoRange } from "./payments-state";
import type { ReportDefinition } from "./reports-state";

const PREVIEW_DAYS = 7;

export function ReportCard({
  report,
  outlet,
  exporting,
  onExport,
}: Readonly<{
  report: ReportDefinition;
  /** The shell's selected outlet - scopes the analytics preview; undefined while outlets load. */
  outlet?: OutletView;
  exporting: boolean;
  onExport: (reportKey: string, format: string) => void;
}>) {
  const testId = `report-card-${report.key}`;
  const format = report.exportFormats[0];

  if (report.hasData && isAnalyticsReportKey(report.key)) {
    return (
      <Link
        href={`/admin/reports/${report.key}`}
        data-testid={`${testId}-open`}
        className="flex flex-col gap-3 rounded-lg border border-border/40 bg-card p-5 transition-colors hover:border-primary/50 hover:bg-accent/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div data-testid={testId}>
          <p className="font-headline font-semibold">{report.name}</p>
          <p data-testid={`${testId}-message`} className="mt-1 text-sm text-muted-foreground">
            {report.message}
          </p>
        </div>
        {outlet && <ReportPreviewPanel reportKey={report.key} outlet={outlet} testId={`${testId}-preview`} />}
        <span className="mt-auto flex items-center gap-1 text-sm font-medium text-primary">
          Open report <ArrowRight className="size-4" aria-hidden="true" />
        </span>
      </Link>
    );
  }

  return (
    <div data-testid={testId} className="flex flex-col gap-3 rounded-lg border border-border/40 bg-card p-5">
      <div>
        <p className="font-headline font-semibold">{report.name}</p>
        <p data-testid={`${testId}-message`} className="mt-1 text-sm text-muted-foreground">
          {report.message}
        </p>
      </div>

      {format ? (
        <Button
          size="sm"
          variant="secondary"
          data-testid={`${testId}-export`}
          disabled={exporting}
          onClick={() => onExport(report.key, format)}
        >
          {exporting ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
          {exporting ? "Exporting..." : `Export ${format.toUpperCase()}`}
        </Button>
      ) : (
        <p data-testid={`${testId}-pending`} className="text-xs font-medium uppercase tracking-wide text-status-pending">
          Pending
        </p>
      )}
    </div>
  );
}

function ReportPreviewPanel({ reportKey, outlet, testId }: Readonly<{ reportKey: AnalyticsReportKey; outlet: OutletView; testId: string }>) {
  const range = toIsoRange(lastDaysRange(PREVIEW_DAYS, new Date(), outlet.timezone), outlet.timezone);
  const params = new URLSearchParams({ outletId: outlet.id, ...range }).toString();
  const { loading, failed, data } = useAdminLoad<unknown>(`reports/${reportKey}?${params}`);

  if (loading) {
    return (
      <div data-testid={`${testId}-loading`} className="grid grid-cols-2 gap-3">
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>
    );
  }
  if (failed || data === null) {
    return (
      <p data-testid={`${testId}-unavailable`} className="text-xs text-muted-foreground">
        Preview unavailable
      </p>
    );
  }

  const preview = reportPreview(reportKey, data);
  const hasSeries = preview.series.some((point) => point.value > 0);
  return (
    <div data-testid={testId} className="space-y-2">
      <div className="grid grid-cols-2 gap-3">
        {preview.stats.map((stat) => (
          <div key={stat.label} className="min-w-0">
            <p className="font-label text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{stat.label}</p>
            <p className="truncate text-lg font-semibold tabular-nums" data-testid={`${testId}-stat-${stat.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>
              {stat.value}
            </p>
          </div>
        ))}
      </div>
      <div className="h-10" aria-hidden="true">
        {hasSeries && (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={preview.series} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
              <Bar dataKey="value" fill="var(--primary)" radius={[2, 2, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
      <p className="text-[11px] text-muted-foreground">Last {PREVIEW_DAYS} days · {outlet.name}</p>
    </div>
  );
}
