// The load-bearing component of the whole KDS surface (DESIGN.md: "the
// TicketCard is the load-bearing component... one component, whole
// contract"). Established here (issue #66/CAP-2); K2's expo consolidation
// and K3's bumped/recall view are expected to reuse this component's line
// rendering, not re-implement it.
//
// Color never stands alone (EXPERIENCE.md Accessibility Floor): the ageing
// state is also carried by the elapsed-time figure itself (it's the number
// that's growing), and RECALLED/ADD-ON/VOID are always rendered as words.
import { ageingLevel, formatElapsed, groupLinesByBatch, orderTypeLabel, splitTicketLines, ticketDisplayNumber, type AgeingLevel } from "./station-queue-state";
import type { TicketLineView, TicketView } from "../../api";

const FRAME_CLASSES: Record<AgeingLevel, string> = {
  new: "border-ticket-new bg-ticket-new/10",
  ageing: "border-ticket-ageing bg-ticket-ageing/10",
  urgent: "border-ticket-urgent bg-ticket-urgent/10",
};

// A bumped (done) ticket carries no urgency, so it gets a neutral card
// border rather than a spot on the ageing scale (issue #134: "every card is
// the same green" read as an ageing color that never resolved anything).
const BUMPED_FRAME_CLASSES = "border-border bg-card";

function TicketLineRow({ line }: Readonly<{ line: TicketLineView }>) {
  return (
    <li data-testid={`kds-line-${line.id}`} className={line.voided ? "text-ticket-urgent" : "text-foreground"}>
      {/* CU-19: dish names read from a couple of metres away. */}
      <div className={`flex items-baseline gap-2 text-lg font-semibold ${line.voided ? "line-through decoration-2" : ""}`}>
        <span className="font-headline font-bold tabular-nums">{line.quantity}</span>
        <span className="flex-1">
          {line.itemName}
          {line.variantName ? ` (${line.variantName})` : ""}
        </span>
        {line.comboName && (
          <span data-testid={`kds-line-${line.id}-combo`} className="rounded bg-primary/15 px-1.5 py-0.5 text-xs font-semibold uppercase text-primary">
            {line.comboName}
          </span>
        )}
        {line.seatNumber != null && (
          <span data-testid={`kds-line-${line.id}-seat`} className="rounded bg-accent px-1.5 py-0.5 text-xs font-semibold text-muted-foreground">
            S{line.seatNumber}
          </span>
        )}
        {line.voided && (
          <span data-testid={`kds-line-${line.id}-void`} className="text-xs font-bold tracking-wide">
            VOID
          </span>
        )}
      </div>
      {line.note && (
        <p data-testid={`kds-line-${line.id}-note`} className="mt-0.5 ml-6 text-sm font-semibold text-ticket-urgent">
          Note: {line.note}
        </p>
      )}
      {line.modifiers.length > 0 && (
        <ul data-testid={`kds-line-${line.id}-modifiers`} className="mt-0.5 ml-6 space-y-0.5 text-base text-foreground">
          {line.modifiers.map((modifier) => (
            <li key={modifier.id}>- {modifier.name}</li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function TicketCard({
  ticket,
  ageingThresholdMinutes,
  nowMs,
  isNew = false,
  pending,
  errorMessage,
  onBump,
  onRecall,
  onRefire,
  bumpedSummary,
  recallSummary,
  showStation = false,
}: Readonly<{
  ticket: TicketView;
  ageingThresholdMinutes: number;
  nowMs: number;
  /** Issue #533: the ticket just arrived on this screen - show a NEW badge and pulse ring. */
  isNew?: boolean;
  pending: boolean;
  errorMessage: string | null;
  onBump: () => void;
  onRecall: () => void;
  onRefire: () => void;
  /**
   * K3-only (bumped view, CAP-4/issue #134): the static "Bumped hh:mm ·
   * took m:ss" line that replaces the live ageing clock once a ticket is
   * done. Omitted everywhere else (only a `status: "bumped"` ticket ever
   * needs it) - undefined renders nothing, same TicketCard either way.
   */
  bumpedSummary?: string;
  /**
   * K3-only: one quiet "Recalled Nx · last hh:mm" line from the `/bumped`
   * endpoint's `recallHistory`, or null for a ticket never recalled.
   */
  recallSummary?: string | null;
  /** Issue #549: the Done tab mixes every station, so name the station on the card. */
  showStation?: boolean;
}>) {
  const isBumped = ticket.status === "bumped";
  const level = ageingLevel(ticket.firedAt, ageingThresholdMinutes, nowMs);
  const pages = splitTicketLines(ticket.lines);
  const total = pages.length;

  // One <article> per page, side by side in the rail (issue #388): part 1 is
  // today's card; later parts repeat the header and carry BUMP/REFIRE on the last.
  return pages.map((pageLines, index) => {
    const part = index + 1;
    const isFirst = part === 1;
    const isLast = part === total;
    const partId = isFirst ? `kds-ticket-${ticket.id}` : `kds-ticket-${ticket.id}-part-${part}`;

    return (
      <article
        key={part}
        data-testid={partId}
        data-ageing={isBumped ? undefined : level}
        className={`flex w-72 shrink-0 flex-col overflow-hidden rounded-lg border-2 bg-card ${isBumped ? BUMPED_FRAME_CLASSES : FRAME_CLASSES[level]} ${isNew ? "ring-4 ring-ticket-new motion-safe:animate-pulse" : ""}`}
      >
        {isFirst && ticket.recalled && !isBumped && (
          <div data-testid={`kds-ticket-${ticket.id}-recalled-banner`} className="bg-ticket-recalled px-3 py-1 text-center text-xs font-bold tracking-wide text-white">
            RECALLED
          </div>
        )}

        <header className="flex items-start justify-between gap-2 px-3 pt-3">
          <div>
            <p data-testid={`${partId}-number`} className="font-headline text-xl font-bold text-foreground">
              {ticketDisplayNumber(ticket)}
            </p>
            {isFirst && isNew && (
              <span data-testid={`kds-ticket-${ticket.id}-new`} className="inline-block rounded bg-ticket-new px-1.5 py-0.5 text-xs font-bold tracking-wide text-white">
                NEW
              </span>
            )}
            {total > 1 && (
              <p data-testid={`kds-ticket-${ticket.id}-part-${part}-label`} className="text-sm font-bold uppercase text-foreground">
                {isFirst ? `${part}/${total}` : `cont. ${part}/${total}`}
              </p>
            )}
            {showStation && ticket.stationName && (
              <p data-testid={`${partId}-station`} className="text-sm font-bold uppercase text-foreground">
                {ticket.stationName}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              {orderTypeLabel(ticket)}
            </p>
          </div>
          {isBumped ? (
            isFirst && (
              <p data-testid={`kds-ticket-${ticket.id}-bumped-summary`} className="text-right text-xs font-medium text-muted-foreground">
                {bumpedSummary}
              </p>
            )
          ) : (
            <p data-testid={`${partId}-elapsed`} className="font-headline text-3xl font-bold tabular-nums text-foreground">
              {formatElapsed(ticket.firedAt, nowMs)}
            </p>
          )}
        </header>

        {isFirst && recallSummary && (
          <p data-testid={`kds-ticket-${ticket.id}-recall-history`} className="mx-3 mt-2 text-xs font-medium text-muted-foreground">
            {recallSummary}
          </p>
        )}

        <div className="flex-1 space-y-3 px-3 py-3">
          {groupLinesByBatch(pageLines).map(({ batch, lines }) => (
            <div key={batch}>
              {batch > 0 && (
                <p data-testid={`${partId}-addon-${batch}`} className="mb-1 flex items-center gap-2 text-xs font-bold tracking-wide text-ticket-new">
                  <span className="h-px flex-1 bg-ticket-new/40" aria-hidden="true" />
                  ADD-ON
                  <span className="h-px flex-1 bg-ticket-new/40" aria-hidden="true" />
                </p>
              )}
              <ul className="space-y-2">
                {lines.map((line) => (
                  <TicketLineRow key={line.id} line={line} />
                ))}
              </ul>
            </div>
          ))}
        </div>

        {isLast && errorMessage && (
          <p role="alert" data-testid={`kds-ticket-${ticket.id}-error`} className="px-3 pb-1 text-sm font-medium text-ticket-urgent">
            {/* #537: the one automatic retry is already spent when this shows, so say it failed, not "retrying". */}
            Didn&apos;t go through: {errorMessage}
          </p>
        )}

        {isLast && (
          <div className="flex gap-2 p-3 pt-0">
            {ticket.status === "queued" ? (
              <>
                <button
                  type="button"
                  data-testid={`kds-ticket-${ticket.id}-bump`}
                  disabled={pending}
                  onClick={onBump}
                  className="flex min-h-14 flex-[2] items-center justify-center rounded-lg bg-ticket-bumped text-lg font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  BUMP
                </button>
                <button
                  type="button"
                  data-testid={`kds-ticket-${ticket.id}-refire`}
                  disabled={pending}
                  onClick={onRefire}
                  className="flex min-h-14 flex-1 items-center justify-center rounded-lg border border-border text-sm font-semibold text-foreground transition-colors hover:bg-accent disabled:opacity-50"
                >
                  REFIRE
                </button>
              </>
            ) : (
              <button
                type="button"
                data-testid={`kds-ticket-${ticket.id}-recall`}
                disabled={pending}
                onClick={onRecall}
                className="flex min-h-14 flex-1 items-center justify-center rounded-lg border border-ticket-recalled text-sm font-bold text-ticket-recalled transition-colors hover:bg-ticket-recalled/10 disabled:opacity-50"
              >
                RECALL
              </button>
            )}
          </div>
        )}
      </article>
    );
  });
}
