// The load-bearing component of the whole KDS surface (DESIGN.md: "the
// TicketCard is the load-bearing component... one component, whole
// contract"). Established here (issue #66/CAP-2); K2's expo consolidation
// and K3's bumped/recall view are expected to reuse this component's line
// rendering, not re-implement it.
//
// Issue #281 redesign: the header band carries the ageing state (tint + a
// progress bar toward "urgent"), lines are read-from-a-distance size, and
// the next step is the one big target. Issue #283: two plain steps instead of
// "bump" - START (cooking begins, card reads COOKING) then READY (done, goes to
// Expo). READY is also a small button on a NEW ticket, to skip START.
// (`onBump`/`-bump` are the API's internal name for READY.) The card has no width of its own - the board
// (a responsive grid) sizes it, so it fits a phone and a wall screen alike.
//
// Color never stands alone (EXPERIENCE.md Accessibility Floor): the ageing
// state is also carried by the elapsed-time figure itself (it's the number
// that's growing) plus a LATE word once urgent, and RECALLED/ADD-ON/VOID are
// always rendered as words.
import { Check, Flame, Play, ShoppingBag, UtensilsCrossed } from "lucide-react";
import type { LineProgress } from "./line-progress";
import { ageingLevel, formatElapsed, groupLinesByBatch, orderTypeLabel, ticketDisplayNumber, type AgeingLevel } from "./station-queue-state";
import type { TicketLineView, TicketView } from "../../api";

/** Exported so Expo's order cards use the same blue / yellow / red vocabulary. */
export const LEVEL_STYLE: Record<AgeingLevel, { frame: string; band: string; text: string; bar: string }> = {
  new: { frame: "border-ticket-new/70", band: "bg-ticket-new/15", text: "text-ticket-new", bar: "bg-ticket-new" },
  ageing: { frame: "border-ticket-ageing", band: "bg-ticket-ageing/20", text: "text-ticket-ageing", bar: "bg-ticket-ageing" },
  urgent: { frame: "border-ticket-urgent", band: "bg-ticket-urgent/25", text: "text-ticket-urgent", bar: "bg-ticket-urgent" },
};

// A bumped (done) ticket carries no urgency, so it gets a neutral card
// border rather than a spot on the ageing scale (issue #134: "every card is
// the same green" read as an ageing color that never resolved anything).
const BUMPED_FRAME_CLASSES = "border-border";

// Issue #287: one item at a time. Tapping a line marks it cooking, tapping
// again marks it done; a done line dims so what's left to cook reads at a
// glance. A voided line is not a job, so it stays untappable.
function TicketLineRow({ line, progress, onTapLine }: Readonly<{ line: TicketLineView; progress: LineProgress; onTapLine?: () => void }>) {
  const tappable = onTapLine !== undefined && !line.voided;
  const body = (
    <>
      <div className={`flex items-start gap-3 ${line.voided ? "line-through decoration-2" : ""}`}>
        <span className="flex h-8 min-w-8 items-center justify-center rounded-md bg-accent px-1.5 font-headline text-lg font-bold tabular-nums">{line.quantity}</span>
        <span className="flex-1 pt-0.5 text-lg leading-snug font-semibold">
          {line.itemName}
          {line.variantName ? ` (${line.variantName})` : ""}
        </span>
        {line.comboName && (
          <span data-testid={`kds-line-${line.id}-combo`} className="mt-1 rounded bg-primary/15 px-1.5 py-0.5 text-xs font-semibold uppercase text-primary">
            {line.comboName}
          </span>
        )}
        {line.seatNumber != null && (
          <span data-testid={`kds-line-${line.id}-seat`} className="mt-1 rounded bg-accent px-1.5 py-0.5 text-xs font-semibold text-muted-foreground">
            S{line.seatNumber}
          </span>
        )}
        {line.voided && (
          <span data-testid={`kds-line-${line.id}-void`} className="mt-1.5 text-xs font-bold tracking-wide">
            VOID
          </span>
        )}
        {!line.voided && progress !== "waiting" && (
          <span
            data-testid={`kds-line-${line.id}-progress`}
            className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold tracking-wide ${
              progress === "done" ? "bg-ticket-bumped/20 text-ticket-bumped" : "bg-primary/20 text-primary"
            }`}
          >
            {progress === "done" ? <Check className="size-3.5" aria-hidden="true" /> : <Flame className="size-3.5" aria-hidden="true" />}
            {progress === "done" ? "DONE" : "COOKING"}
          </span>
        )}
      </div>
      {line.modifiers.length > 0 && (
        <ul className="mt-1 ml-11 space-y-0.5 border-l-2 border-primary/60 pl-2 text-base text-foreground/85">
          {line.modifiers.map((modifier) => (
            <li key={modifier.id}>{modifier.name}</li>
          ))}
        </ul>
      )}
    </>
  );
  return (
    <li data-testid={`kds-line-${line.id}`} data-progress={progress} className={line.voided ? "text-ticket-urgent" : "text-foreground"}>
      {tappable ? (
        <button
          type="button"
          data-testid={`kds-line-${line.id}-tap`}
          aria-pressed={progress !== "waiting"}
          onClick={onTapLine}
          className={`w-full rounded-lg px-1 py-0.5 text-left transition-colors hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${progress === "done" ? "opacity-50" : ""}`}
        >
          {body}
        </button>
      ) : (
        body
      )}
    </li>
  );
}

export function TicketCard({
  ticket,
  ageingThresholdMinutes,
  nowMs,
  pending,
  errorMessage,
  lineProgress,
  onTapLine,
  onStart,
  onBump,
  onRecall,
  onRefire,
  bumpedSummary,
  recallSummary,
}: Readonly<{
  ticket: TicketView;
  ageingThresholdMinutes: number;
  nowMs: number;
  pending: boolean;
  errorMessage: string | null;
  /** Per-line marks for this ticket (issue #287); {} when nothing is tapped yet. */
  lineProgress?: Record<string, LineProgress>;
  /** Tap a line: waiting -> cooking -> done. Omitted on the bumped view, where lines are history. */
  onTapLine?: (lineId: string) => void;
  /** START: cooking began (queued -> preparing). */
  onStart: () => void;
  /** READY: the ticket is done. */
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
}>) {
  const isBumped = ticket.status === "bumped";
  const level = ageingLevel(ticket.firedAt, ageingThresholdMinutes, nowMs);
  const style = LEVEL_STYLE[level];
  const batches = groupLinesByBatch(ticket.lines);
  // Fills as the ticket ages toward "urgent" (2x the station threshold, see ageingLevel).
  const ageingPercent = Math.min(100, Math.max(0, ((nowMs - Date.parse(ticket.firedAt)) / 60_000 / (ageingThresholdMinutes * 2)) * 100));
  const TypeIcon = ticket.tableLabel ? UtensilsCrossed : ShoppingBag;

  return (
    <article
      data-testid={`kds-ticket-${ticket.id}`}
      data-ageing={isBumped ? undefined : level}
      className={`flex flex-col overflow-hidden rounded-xl border-2 bg-card ${isBumped ? BUMPED_FRAME_CLASSES : style.frame}`}
    >
      {ticket.recalled && !isBumped && (
        <div data-testid={`kds-ticket-${ticket.id}-recalled-banner`} className="bg-ticket-recalled px-3 py-1 text-center text-xs font-bold tracking-wide text-white">
          REOPENED
        </div>
      )}

      <header className={`flex items-start justify-between gap-3 px-4 py-3 ${isBumped ? "" : style.band}`}>
        <div className="min-w-0">
          <p data-testid={`kds-ticket-${ticket.id}-number`} className="font-headline text-2xl leading-none font-bold text-foreground">
            {ticketDisplayNumber(ticket)}
          </p>
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-muted-foreground">
            <TypeIcon className="size-4" aria-hidden="true" />
            {orderTypeLabel(ticket)}
          </p>
          {!isBumped &&
            (ticket.status === "preparing" ? (
              <p data-testid={`kds-ticket-${ticket.id}-state`} className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-primary/20 px-2.5 py-0.5 text-xs font-bold tracking-wide text-primary">
                <Flame className="size-3.5" aria-hidden="true" />
                COOKING
              </p>
            ) : (
              <p data-testid={`kds-ticket-${ticket.id}-state`} className="mt-2 inline-flex items-center rounded-full bg-ticket-new/20 px-2.5 py-0.5 text-xs font-bold tracking-wide text-ticket-new">
                NEW
              </p>
            ))}
        </div>
        {isBumped ? (
          <p data-testid={`kds-ticket-${ticket.id}-bumped-summary`} className="text-right text-xs font-medium text-muted-foreground">
            {bumpedSummary}
          </p>
        ) : (
          <div className="text-right">
            <p data-testid={`kds-ticket-${ticket.id}-elapsed`} className={`font-headline text-4xl leading-none font-bold tabular-nums ${style.text}`}>
              {formatElapsed(ticket.firedAt, nowMs)}
            </p>
            {level === "urgent" && <p className="mt-1.5 text-xs font-bold tracking-widest text-ticket-urgent">LATE</p>}
          </div>
        )}
      </header>

      {!isBumped && (
        <div aria-hidden="true" className="h-1.5 bg-border/40">
          <div className={`h-full ${style.bar}`} style={{ width: `${ageingPercent}%` }} />
        </div>
      )}

      {recallSummary && (
        <p data-testid={`kds-ticket-${ticket.id}-recall-history`} className="mx-4 mt-2 text-xs font-medium text-muted-foreground">
          {recallSummary}
        </p>
      )}

      <div className="flex-1 space-y-4 px-4 py-4">
        {batches.map(({ batch, lines }) => (
          <div key={batch}>
            {batch > 0 && (
              <p data-testid={`kds-ticket-${ticket.id}-addon-${batch}`} className="mb-2 flex items-center gap-2 text-xs font-bold tracking-wide text-ticket-new">
                <span className="h-px flex-1 bg-ticket-new/40" aria-hidden="true" />
                ADD-ON
                <span className="h-px flex-1 bg-ticket-new/40" aria-hidden="true" />
              </p>
            )}
            <ul className="space-y-3">
              {lines.map((line) => (
                <TicketLineRow
                  key={line.id}
                  line={line}
                  progress={lineProgress?.[line.id] ?? "waiting"}
                  onTapLine={isBumped || !onTapLine ? undefined : () => onTapLine(line.id)}
                />
              ))}
            </ul>
          </div>
        ))}
      </div>

      {errorMessage && (
        <p role="alert" data-testid={`kds-ticket-${ticket.id}-error`} className="px-4 pb-2 text-sm font-medium text-ticket-urgent">
          {errorMessage} - retrying
        </p>
      )}

      <div className="flex gap-2 p-3 pt-0">
        {isBumped ? (
          <button
            type="button"
            data-testid={`kds-ticket-${ticket.id}-recall`}
            disabled={pending}
            onClick={onRecall}
            className="flex min-h-14 flex-1 items-center justify-center rounded-xl border border-border text-sm font-bold text-foreground transition-colors hover:bg-accent disabled:opacity-50"
          >
            REOPEN
          </button>
        ) : ticket.status === "preparing" ? (
          <>
            <button
              type="button"
              data-testid={`kds-ticket-${ticket.id}-bump`}
              disabled={pending}
              onClick={onBump}
              className="flex min-h-16 flex-[3] items-center justify-center gap-2 rounded-xl bg-ticket-bumped text-xl font-bold text-black transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Check className="size-6" aria-hidden="true" />
              READY
            </button>
            <button
              type="button"
              data-testid={`kds-ticket-${ticket.id}-refire`}
              disabled={pending}
              onClick={onRefire}
              className="flex min-h-16 flex-1 items-center justify-center rounded-xl border border-border text-sm font-semibold text-foreground transition-colors hover:bg-accent disabled:opacity-50"
            >
              REMAKE
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              data-testid={`kds-ticket-${ticket.id}-start`}
              disabled={pending}
              onClick={onStart}
              className="flex min-h-16 flex-[3] items-center justify-center gap-2 rounded-xl bg-ticket-new text-xl font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Play className="size-5" aria-hidden="true" />
              START
            </button>
            <button
              type="button"
              data-testid={`kds-ticket-${ticket.id}-bump`}
              disabled={pending}
              onClick={onBump}
              className="flex min-h-16 flex-1 items-center justify-center rounded-xl border border-border text-sm font-semibold text-foreground transition-colors hover:bg-accent disabled:opacity-50"
            >
              READY
            </button>
          </>
        )}
      </div>
    </article>
  );
}
