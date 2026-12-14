"use client";

// The five analytics report pages (issue #243): each is ReportPage (the
// shared outlet/date/export shell) plus a body of KPI tiles, one recharts
// bar chart and plain tables. Bodies are exported on their own so tests
// render them from fixture data without a fetch.
import type { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { KpiStatCard } from "../dashboard/kpi-stat-card";
import { formatPriceMinor } from "../menu/menu-state";
import {
  bucketLabel,
  busiestBucket,
  formatMinutes,
  formatMoneyExact,
  formatSeconds,
  formatShiftTime,
  methodLabel,
  overShortLabel,
  shareOf,
  type GstBasReport,
  type MenuEngineeringReport,
  type OperationsReport,
  type SalesSummaryReport,
  type ZReport,
} from "./analytics-state";
import { ReportPage } from "./report-page";

const AXIS_TICK = { fill: "var(--muted-foreground)", fontSize: 11 };
const TOOLTIP_STYLE = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--foreground)" };
const TH = "font-label h-10 px-4 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground";
const TH_NUM = "font-label h-10 px-4 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground";

// --- Building blocks.

function Panel({ title, testId, children }: Readonly<{ title: string; testId: string; children: ReactNode }>) {
  return (
    <section data-testid={testId} className="rounded-lg border border-border/40 bg-card p-5">
      <h2 className="font-headline text-base font-semibold">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Kpi({ testId, label, value, hint }: Readonly<{ testId: string; label: string; value: string; hint?: string }>) {
  return (
    <KpiStatCard testId={testId} label={label}>
      <p data-testid={`${testId}-value`} className="text-2xl font-semibold tabular-nums">
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </KpiStatCard>
  );
}

function KpiGrid({ testId, children }: Readonly<{ testId: string; children: ReactNode }>) {
  return (
    <div data-testid={testId} className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
      {children}
    </div>
  );
}

function Empty({ children }: Readonly<{ children: ReactNode }>) {
  return <p className="py-10 text-center text-sm text-muted-foreground">{children}</p>;
}

/** A plain table; columns listed in `numeric` are right-aligned and tabular. */
function DataTable({ testId, head, rows, numeric = [] }: Readonly<{ testId: string; head: string[]; rows: ReactNode[][]; numeric?: number[] }>) {
  return (
    <div className="-mx-5 overflow-x-auto">
      <table data-testid={testId} className="w-full text-sm">
        <thead>
          <tr className="border-b border-border/40">
            {head.map((label, column) => (
              <th key={label} className={numeric.includes(column) ? TH_NUM : TH}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, index) => (
            <tr key={index} data-testid={`${testId}-row-${index}`} className="h-12 border-b border-border/20 last:border-b-0">
              {cells.map((cell, column) => (
                <td key={column} className={numeric.includes(column) ? "px-4 text-right tabular-nums" : "px-4"}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface BarDatum {
  label: string;
  value: number;
}

/** One bar chart per page. `vertical` lays bars out sideways (long category names, e.g. menu items). */
function BarChartPanel({ title, testId, data, format, vertical = false }: Readonly<{ title: string; testId: string; data: BarDatum[]; format: (value: number) => string; vertical?: boolean }>) {
  const hasValues = data.some((datum) => datum.value !== 0);
  return (
    <Panel title={title} testId={testId}>
      {hasValues ? (
        <div className={vertical ? "h-80" : "h-64"} data-testid={`${testId}-chart`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout={vertical ? "vertical" : "horizontal"} margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={!vertical} vertical={vertical} />
              <XAxis
                type={vertical ? "number" : "category"}
                dataKey={vertical ? undefined : "label"}
                tickFormatter={vertical ? (value: number) => format(value) : undefined}
                tick={AXIS_TICK}
                stroke="var(--border)"
                interval="preserveStartEnd"
              />
              <YAxis
                type={vertical ? "category" : "number"}
                dataKey={vertical ? "label" : undefined}
                tickFormatter={vertical ? undefined : (value: number) => format(value)}
                tick={AXIS_TICK}
                stroke="var(--border)"
                width={vertical ? 128 : 72}
              />
              <Tooltip formatter={(value) => [format(Number(value)), title]} cursor={{ fill: "var(--accent)", opacity: 0.4 }} contentStyle={TOOLTIP_STYLE} />
              <Bar dataKey="value" fill="var(--primary)" radius={vertical ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={40} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <Empty>Nothing to chart in this range yet.</Empty>
      )}
    </Panel>
  );
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

// --- Sales Summary.

export function SalesSummaryBody({ data }: Readonly<{ data: SalesSummaryReport }>) {
  const money = (minor: number) => formatPriceMinor(minor, data.currency);
  const busiest = busiestBucket(data.series);
  const byHour = data.granularity === "hour";

  return (
    <div className="flex flex-col gap-6">
      <KpiGrid testId="sales-summary-kpis">
        <Kpi testId="sales-summary-net" label="Net sales" value={money(data.netMinor)} hint="Incl. tax, after refunds" />
        <Kpi testId="sales-summary-bills" label="Bills" value={data.billCount.toLocaleString()} />
        <Kpi testId="sales-summary-average" label="Average bill" value={money(data.averageBillMinor)} />
        <Kpi testId="sales-summary-discounts" label="Discounts" value={money(data.discountMinor)} />
        <Kpi testId="sales-summary-refunds" label="Refunds" value={money(data.refundMinor)} hint={plural(data.refundCount, "credit note")} />
        <Kpi
          testId="sales-summary-busiest"
          label={byHour ? "Busiest hour" : "Busiest day"}
          value={busiest ? bucketLabel(busiest.key, data.granularity) : "—"}
          hint={busiest ? money(busiest.grossMinor) : undefined}
        />
      </KpiGrid>

      <BarChartPanel
        title={byHour ? "Sales by hour" : "Sales by day"}
        testId="sales-summary-series"
        data={data.series.map((bucket) => ({ label: bucketLabel(bucket.key, data.granularity), value: bucket.grossMinor }))}
        format={money}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Payment mix" testId="sales-summary-methods">
          {data.byMethod.length === 0 ? (
            <Empty>No payments in this range.</Empty>
          ) : (
            <DataTable
              testId="sales-summary-methods-table"
              head={["Method", "Amount", "Share"]}
              numeric={[1, 2]}
              rows={data.byMethod.map((method) => [
                methodLabel(method.method),
                money(method.amountMinor),
                `${shareOf(method.amountMinor, data.byMethod.reduce((sum, m) => sum + m.amountMinor, 0))}%`,
              ])}
            />
          )}
        </Panel>
        <Panel title="Where orders came from" testId="sales-summary-sources">
          <DataTable
            testId="sales-summary-sources-table"
            head={["Source", "Bills", "Sales"]}
            numeric={[1, 2]}
            rows={data.bySource.map((source) => [source.source === "qr" ? "QR self-order" : "POS", source.billCount.toLocaleString(), money(source.grossMinor)])}
          />
        </Panel>
      </div>
    </div>
  );
}

// --- GST/BAS.

export function GstBasBody({ data }: Readonly<{ data: GstBasReport }>) {
  const money = (minor: number) => formatMoneyExact(minor, data.currency);

  return (
    <div className="flex flex-col gap-6">
      <KpiGrid testId="gst-bas-kpis">
        <Kpi testId="gst-bas-sales" label="Sales incl. tax" value={money(data.salesInclTaxMinor)} hint={plural(data.billCount, "bill")} />
        <Kpi testId="gst-bas-taxable" label="Taxable value" value={money(data.taxableMinor)} />
        <Kpi testId="gst-bas-tax" label="Tax collected" value={money(data.taxMinor)} />
        <Kpi testId="gst-bas-refund-tax" label="Tax on refunds" value={money(data.refundTaxMinor)} />
        <Kpi testId="gst-bas-net-tax" label="Net tax" value={money(data.netTaxMinor)} hint="Collected less refunds" />
        <Kpi testId="gst-bas-net-sales" label="Net sales incl. tax" value={money(data.netSalesInclTaxMinor)} />
      </KpiGrid>

      <BarChartPanel title="Tax by rate" testId="gst-bas-lines" data={data.lines.map((line) => ({ label: `${line.label} ${line.ratePercent}%`, value: line.taxMinor }))} format={money} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Tax summary" testId="gst-bas-summary">
          <DataTable
            testId="gst-bas-summary-table"
            head={["Line", "Amount"]}
            numeric={[1]}
            rows={[
              ...data.lines.map((line) => [`${line.label} @ ${line.ratePercent}%`, money(line.taxMinor)]),
              ["Tax collected", money(data.taxMinor)],
              ["Less tax on refunds", money(-data.refundTaxMinor)],
              [<span key="net" className="font-semibold">Net tax</span>, <span key="net-amount" className="font-semibold">{money(data.netTaxMinor)}</span>],
            ]}
          />
        </Panel>
        {data.bas ? (
          <Panel title="BAS labels" testId="gst-bas-bas">
            <DataTable
              testId="gst-bas-bas-table"
              head={["Label", "Amount"]}
              numeric={[1]}
              rows={[
                ["G1 Total sales (incl. GST)", money(data.bas.g1Minor)],
                ["1A GST on sales", money(data.bas.gstOnSales1AMinor)],
              ]}
            />
            <p className="mt-3 text-xs text-muted-foreground">Both are net of refunds issued in this period. Check with your accountant before lodging.</p>
          </Panel>
        ) : (
          <Panel title="About these figures" testId="gst-bas-notes">
            <p className="text-sm text-muted-foreground">
              Tax is taken exactly as it was recorded on each finalised bill. Refunds count in the period the credit note was issued, not the period of the
              original bill. Check with your accountant before filing.
            </p>
          </Panel>
        )}
      </div>
    </div>
  );
}

// --- End-of-day (Z) report.

export function ZReportBody({ data, timeZone }: Readonly<{ data: ZReport; timeZone: string }>) {
  const money = (minor: number) => formatPriceMinor(minor, data.currency);
  const moneyOrDash = (minor: number | null) => (minor === null ? "—" : money(minor));

  return (
    <div className="flex flex-col gap-6">
      <KpiGrid testId="z-report-kpis">
        <Kpi testId="z-report-takings" label="Takings" value={money(data.totals.takingsMinor)} hint={plural(data.shifts.length, "shift")} />
        <Kpi testId="z-report-bills" label="Bills" value={data.totals.billCount.toLocaleString()} />
        <Kpi testId="z-report-over-short" label="Over / short" value={overShortLabel(data.totals.overShortMinor, data.currency)} hint="Closed shifts" />
        <Kpi testId="z-report-paid-out" label="Paid out" value={money(data.totals.paidOutMinor)} />
        <Kpi testId="z-report-bank-drops" label="Bank drops" value={money(data.totals.bankDropMinor)} />
      </KpiGrid>

      {data.shifts.length === 0 ? (
        <Panel title="Shifts" testId="z-report-shifts">
          <Empty>No shifts were opened in this range. Shifts are opened and closed from the POS till.</Empty>
        </Panel>
      ) : (
        <>
          <BarChartPanel
            title="Takings by shift"
            testId="z-report-chart"
            data={data.shifts.map((shift) => ({ label: formatShiftTime(shift.openedAt, timeZone), value: shift.takingsMinor }))}
            format={money}
          />
          <Panel title="Shifts" testId="z-report-shifts">
            <DataTable
              testId="z-report-shifts-table"
              head={["Opened", "Closed", "Staff", "Float", "Expected", "Counted", "Over / short", "Paid out", "Bank drop", "Bills", "Takings", "Tenders"]}
              numeric={[3, 4, 5, 7, 8, 9, 10]}
              rows={data.shifts.map((shift) => [
                formatShiftTime(shift.openedAt, timeZone),
                shift.closedAt ? formatShiftTime(shift.closedAt, timeZone) : <span className="text-status-warning">Still open</span>,
                shift.closedBy && shift.closedBy !== shift.openedBy ? `${shift.openedBy} → ${shift.closedBy}` : shift.openedBy,
                money(shift.floatMinor),
                moneyOrDash(shift.expectedMinor),
                moneyOrDash(shift.countedMinor),
                <span key="over-short" className={shift.overShortMinor !== null && shift.overShortMinor < 0 ? "text-status-critical" : undefined}>
                  {overShortLabel(shift.overShortMinor, data.currency)}
                </span>,
                money(shift.paidOutMinor),
                money(shift.bankDropMinor),
                shift.billCount.toLocaleString(),
                money(shift.takingsMinor),
                shift.byMethod.map((method) => `${methodLabel(method.method)} ${money(method.amountMinor)}`).join(", ") || "—",
              ])}
            />
          </Panel>
        </>
      )}
    </div>
  );
}

// --- Menu Engineering.

const TOP_ITEMS = 10;

export function MenuEngineeringBody({ data }: Readonly<{ data: MenuEngineeringReport }>) {
  const money = (minor: number) => formatPriceMinor(minor, data.currency);

  return (
    <div className="flex flex-col gap-6">
      <KpiGrid testId="menu-engineering-kpis">
        <Kpi testId="menu-engineering-units" label="Items sold" value={data.totalQuantity.toLocaleString()} hint={plural(data.items.length, "menu item")} />
        <Kpi testId="menu-engineering-revenue" label="Item revenue" value={money(data.totalRevenueMinor)} hint="At menu prices" />
        <Kpi testId="menu-engineering-attach" label="Add-on rate" value={`${data.modifierAttachPercent}%`} hint="Lines with a modifier" />
        <Kpi testId="menu-engineering-threshold" label="Popular from" value={`${data.popularityThresholdPercent}%`} hint="Share of units sold" />
      </KpiGrid>

      <BarChartPanel
        title={`Top ${Math.min(TOP_ITEMS, data.items.length)} by units sold`}
        testId="menu-engineering-top"
        data={data.items.slice(0, TOP_ITEMS).map((item) => ({ label: item.name, value: item.quantity }))}
        format={(value) => value.toLocaleString()}
        vertical
      />

      <Panel title="Items" testId="menu-engineering-items">
        {data.items.length === 0 ? (
          <Empty>No items were sold in this range.</Empty>
        ) : (
          <DataTable
            testId="menu-engineering-items-table"
            head={["Item", "Category", "Sold", "Revenue", "Mix", "Revenue share", "Popularity"]}
            numeric={[2, 3, 4, 5]}
            rows={data.items.map((item) => [
              item.name,
              <span key="category" className="text-muted-foreground">{item.category}</span>,
              item.quantity.toLocaleString(),
              money(item.revenueMinor),
              `${item.mixPercent}%`,
              `${item.revenuePercent}%`,
              <span
                key="popularity"
                data-testid={`menu-engineering-popularity-${item.itemId}`}
                className={`inline-flex rounded-[6px] px-2 py-0.5 text-xs font-medium ${item.popularity === "high" ? "bg-primary/15 text-primary" : "bg-accent text-muted-foreground"}`}
              >
                {item.popularity === "high" ? "Popular" : "Slow"}
              </span>,
            ])}
          />
        )}
        <p className="mt-4 text-xs text-muted-foreground">
          This is the popularity half of menu engineering. Profitability needs item costs, which Restiq doesn&apos;t record yet.
        </p>
      </Panel>

      <Panel title="Categories" testId="menu-engineering-categories">
        {data.categories.length === 0 ? (
          <Empty>No categories to show.</Empty>
        ) : (
          <DataTable
            testId="menu-engineering-categories-table"
            head={["Category", "Sold", "Revenue", "Revenue share"]}
            numeric={[1, 2, 3]}
            rows={data.categories.map((category) => [category.name, category.quantity.toLocaleString(), money(category.revenueMinor), `${category.revenuePercent}%`])}
          />
        )}
      </Panel>
    </div>
  );
}

// --- Operations.

export function OperationsBody({ data }: Readonly<{ data: OperationsReport }>) {
  const money = (minor: number) => formatPriceMinor(minor, data.currency);

  return (
    <div className="flex flex-col gap-6">
      <KpiGrid testId="operations-kpis">
        <Kpi testId="operations-ticket-average" label="Avg ticket time" value={formatSeconds(data.kitchen.averageSeconds)} hint="Fired to bumped" />
        <Kpi testId="operations-ticket-p90" label="Slowest 10%" value={formatSeconds(data.kitchen.p90Seconds)} hint="90th percentile" />
        <Kpi testId="operations-tickets" label="Tickets" value={data.kitchen.ticketCount.toLocaleString()} hint={`${data.kitchen.bumpedCount} bumped · ${plural(data.kitchen.recalls, "recall")}`} />
        <Kpi testId="operations-table-time" label="Avg table time" value={formatMinutes(data.tables.averageMinutes)} hint={plural(data.tables.billCount, "table bill")} />
        <Kpi testId="operations-discounts" label="Discounts" value={money(data.discounts.amountMinor)} hint={plural(data.discounts.count, "bill")} />
        <Kpi testId="operations-refunds" label="Refunds" value={money(data.refunds.amountMinor)} hint={plural(data.refunds.count, "credit note")} />
      </KpiGrid>

      <BarChartPanel
        title="Average ticket time by station"
        testId="operations-stations-chart"
        data={data.stations.map((station) => ({ label: station.station, value: station.averageSeconds ?? 0 }))}
        format={(value) => formatSeconds(Math.round(value))}
        vertical
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Kitchen stations" testId="operations-stations">
          {data.stations.length === 0 ? (
            <Empty>No kitchen tickets were fired in this range.</Empty>
          ) : (
            <DataTable
              testId="operations-stations-table"
              head={["Station", "Tickets", "Bumped", "Average", "Slowest 10%", "Recalls"]}
              numeric={[1, 2, 3, 4, 5]}
              rows={data.stations.map((station) => [
                station.station,
                station.ticketCount.toLocaleString(),
                station.bumpedCount.toLocaleString(),
                formatSeconds(station.averageSeconds),
                formatSeconds(station.p90Seconds),
                station.recalls.toLocaleString(),
              ])}
            />
          )}
        </Panel>
        <Panel title="Cash movements" testId="operations-cash">
          <DataTable
            testId="operations-cash-table"
            head={["Type", "Count", "Amount"]}
            numeric={[1, 2]}
            rows={[
              ["Paid out", data.cash.paidOutCount.toLocaleString(), money(data.cash.paidOutMinor)],
              ["Bank drops", data.cash.bankDropCount.toLocaleString(), money(data.cash.bankDropMinor)],
            ]}
          />
        </Panel>
      </div>
    </div>
  );
}

// --- Pages (see each app/admin/(shell)/reports/<key>/page.tsx).

export function SalesSummaryPage() {
  return <ReportPage<SalesSummaryReport> reportKey="sales-summary">{(data) => <SalesSummaryBody data={data} />}</ReportPage>;
}

export function GstBasPage() {
  return <ReportPage<GstBasReport> reportKey="gst-bas">{(data) => <GstBasBody data={data} />}</ReportPage>;
}

export function ZReportPage() {
  return <ReportPage<ZReport> reportKey="z-report">{(data, outlet) => <ZReportBody data={data} timeZone={outlet.timezone} />}</ReportPage>;
}

export function MenuEngineeringPage() {
  return <ReportPage<MenuEngineeringReport> reportKey="menu-engineering">{(data) => <MenuEngineeringBody data={data} />}</ReportPage>;
}

export function OperationsPage() {
  return <ReportPage<OperationsReport> reportKey="operations-summary">{(data) => <OperationsBody data={data} />}</ReportPage>;
}
