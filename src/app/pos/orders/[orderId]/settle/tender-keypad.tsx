"use client";

// TenderKeypad (DESIGN.md's component name: "large numeric keypad + tender
// buttons"). Reuses shift's AmountKeypad + digit-buffer helpers directly
// (appendEntryKey/entryToMinor/formatMinor from shift-state.ts) rather than a
// second digit-grid implementation - same component EXPERIENCE.md's
// Interaction Primitives rule (numeric entry always via an on-screen keypad,
// never the OS numeric keyboard) already governs everywhere else in /pos.
// Supports split/multiple tenders (task: "a running remaining to settle
// figure as tenders are added").
//
// RECONCILED (2026-09-02, restiq-web#98): the real backend has no per-tender
// endpoint - every tender rides inside the single `POST bills/:id/finalize`
// call (see bill-state.ts's file header), so "Add tender" now only appends
// to a local, in-memory list (`onAddTender`) that the caller submits
// wholesale on Finalize. Each pending tender is removable (a new
// affordance this needs that the old always-committed-server-side tenders
// never did) since a mis-entered amount has to be fixable before that one
// finalize call, not undone after the fact.
//
// Card terminal (issue #188, restiq-backend#130 - ADR-001): a third method
// that is NOT a pending tender. "Send to terminal" hands the keyed amount to
// `onSendToTerminal`; the caller creates a payment intent and, once the
// terminal approves, the server-written tender arrives in `bill.tenders` and
// is listed here as captured (`capturedTenders`) - never removable, since
// the money already moved.
//
// Issue #406: the keypad keys whole rupees/dollars (issue #306) while the
// shift float and blind count key cents, so a cashier can type 6000 meaning
// 60.00. Cash more than 10x what is still due asks first, catching that.
// restiq-web#542: "Different amount" now has a "." key too (A$18.75 on card).
//
// Stripe readers (restiq-web#429): with readers, Card terminal names the one
// it sends to, and several get a compact picker (offline ones unavailable).
//
// restiq-web#469: nothing is preselected - one tap on the old "Exact
// remaining" recorded cash when the guest wanted card. The cashier picks a
// method, then ONE button names what happens with the money in it ("Take
// A$37.50 cash"); the keypad for part payments / cash over the total sits
// behind "Different amount" since nearly every bill is paid exactly.
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AmountKeypad } from "../../../(shell)/shift/amount-keypad";
import { appendEntryKey, entryToMinor, formatMinor } from "../../../(shell)/shift/shift-state";
import { cashRoundOffMinor, hasUpi } from "@/lib/money";
import type { CardReaderView } from "../../../api";
import { canSendToReader, isReaderAvailable, readerUnavailableText } from "./card-reader-state";
import { TENDER_METHOD_LABEL, type BillTenderView, type PendingTender, type PostableTenderMethod } from "./bill-state";

type KeypadMethod = PostableTenderMethod | "card_terminal";

export interface TenderKeypadProps {
  currency: string;
  remainingMinor: number;
  tenders: PendingTender[];
  /** Server-written electronic tenders already on the bill (isElectronicMethod) - shown as captured, never removable. */
  capturedTenders?: BillTenderView[];
  /** `reference` is set only for an external tender (issue #224). */
  onAddTender: (method: PostableTenderMethod, amountMinor: number, reference?: string) => void;
  onRemoveTender: (index: number) => void;
  /** Present when the outlet can send an amount to the card terminal. */
  onSendToTerminal?: (amountMinor: number) => void;
  terminalBusy?: boolean;
  /** The outlet's Stripe readers (restiq-web#429); empty keeps the simulated terminal. */
  readers?: CardReaderView[];
  /** The reader list hasn't landed yet - a send now would go to no reader (restiq-web#468). */
  readersLoading?: boolean;
  readerId?: string | null;
  onSelectReader?: (readerId: string) => void;
  /** Cash over the total, to hand back (issue #306). */
  changeMinor?: number;
  /** No shift is open at this outlet - cash can't be taken until one is (restiq-web#341). */
  cashLocked?: boolean;
  /** The total is being re-read after a change to the order (restiq-web#548) - nothing can be recorded until it lands. */
  updating?: boolean;
}

// External (issue #224): paid outside RESTIQ - a standalone EFTPOS machine, a
// delivery app, a bank transfer - recorded with that system's reference.
// restiq-web#469: Card first, the button words the owner uses ("Other" for External).
const METHODS: KeypadMethod[] = ["card_terminal", "cash", "upi_manual", "external"];
const METHOD_BUTTON_LABEL: Record<KeypadMethod, string> = { card_terminal: "Card", cash: "Cash", upi_manual: "UPI", external: "Other" };

/** Cash over this multiple of what is still due asks before it is added (issue #406). */
const LARGE_CASH_MULTIPLE = 10;

// CU-11: one tap for the notes a customer usually hands over.
const QUICK_NOTES_MINOR: Record<string, number[]> = { INR: [20000, 50000, 100000, 200000], AUD: [2000, 5000, 10000] };

/** restiq-web#469: what the record button does, money included - the same words for the exact amount and a keyed one. */
function actionLabel(method: KeypadMethod, money: string, readerLabel: string): string {
  if (method === "card_terminal") return `Send ${money} to ${readerLabel}`;
  if (method === "cash") return `Take ${money} cash`;
  if (method === "upi_manual") return `Record ${money} UPI`;
  return `Record ${money} paid elsewhere`;
}

export function TenderKeypad({
  currency,
  remainingMinor,
  tenders,
  capturedTenders = [],
  onAddTender,
  onRemoveTender,
  onSendToTerminal,
  terminalBusy = false,
  readers = [],
  readersLoading = false,
  readerId = null,
  onSelectReader,
  changeMinor = 0,
  cashLocked = false,
  updating = false,
}: Readonly<TenderKeypadProps>) {
  // restiq-web#469: null until the cashier picks - nothing can be recorded before that.
  const [chosenMethod, setChosenMethod] = useState<KeypadMethod | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [digits, setDigits] = useState("");
  const [reference, setReference] = useState("");
  const [largeCashMinor, setLargeCashMinor] = useState<number | null>(null);
  // Whole rupees / dollars (issue #306) with an optional "." for paise / cents (restiq-web#542), like the shift keypads.
  const amountMinor = entryToMinor(digits);
  // Card terminal can drop out mid-sale (issue #407) - back to choosing a method.
  const method: KeypadMethod | null = chosenMethod === "card_terminal" && !onSendToTerminal ? null : chosenMethod;
  const isTerminal = method === "card_terminal";
  const terminalReady = !terminalBusy && !readersLoading && (readers.length === 0 || canSendToReader(readers, readerId));
  // restiq-web#468: say why Send is greyed out rather than leave a dead button.
  const terminalWaitLabel = terminalBusy ? "Sending…" : readersLoading ? "Finding card readers…" : null;
  const readerLabel = readers.find((reader) => reader.id === readerId)?.label ?? "card terminal";
  const isExternal = method === "external";
  const referenceReady = !isExternal || reference.trim() !== "";
  const blocked = updating || (cashLocked && method === "cash");
  const shiftRequired = cashLocked && method === "cash";
  // restiq-web#470: carry this screen with us so the shift page can offer "Back to bill". Null outside the app router (unit tests).
  const pathname = usePathname();
  const query = useSearchParams()?.toString();
  const shiftHref = pathname ? `/pos/shift?returnTo=${encodeURIComponent(query ? `${pathname}?${query}` : pathname)}` : "/pos/shift";
  const canAdd = !blocked && amountMinor > 0 && referenceReady && (!isTerminal || (amountMinor <= remainingMinor && terminalReady));
  const methods = METHODS.filter((m) => (m === "card_terminal" ? Boolean(onSendToTerminal) : m !== "upi_manual" || hasUpi(currency)));
  // CU-11 / restiq-web#377: cash is collected to the nearest rupee / 5 cents; finalize stores the round-off on the bill.
  const isCash = method === "cash";
  const roundOffMinor = isCash ? cashRoundOffMinor(remainingMinor, currency) : 0;
  const fillMinor = remainingMinor + roundOffMinor;
  const quickNotes = isCash ? (QUICK_NOTES_MINOR[currency] ?? []).filter((note) => note >= fillMinor) : [];
  const anyRecorded = capturedTenders.length > 0 || tenders.length > 0;

  function changeDigits(next: (current: string) => string) {
    setLargeCashMinor(null);
    setDigits(next);
  }

  function submit(minor: number, confirmed = false) {
    if (!method || blocked || minor <= 0 || !referenceReady) return;
    if (isCash && !confirmed && minor > remainingMinor * LARGE_CASH_MULTIPLE) {
      setLargeCashMinor(minor);
      return;
    }
    setLargeCashMinor(null);
    if (isTerminal) onSendToTerminal?.(minor);
    else onAddTender(method, minor, isExternal ? reference.trim() : undefined);
    setDigits("");
    setReference("");
    // A part payment leaves the rest to pay - the cashier picks its method again (restiq-web#469).
    setChosenMethod(null);
    setCustomOpen(false);
  }

  return (
    <section data-testid="tender-keypad" className="flex min-h-fit flex-1 flex-col gap-3 p-4">
      <div className="text-center">
        <p className="font-label text-xs font-semibold uppercase tracking-wider text-muted-foreground">{anyRecorded ? "Still due" : "Amount due"}</p>
        <p data-testid="tender-remaining" className="font-headline text-3xl font-bold tabular-nums text-foreground">
          {updating ? "Updating total..." : formatMinor(remainingMinor, currency)}
        </p>
        {roundOffMinor !== 0 && remainingMinor > 0 && (
          <p data-testid="tender-cash-rounded" className="mt-1 text-sm text-muted-foreground">
            Cash to collect <span className="font-semibold tabular-nums text-foreground">{formatMinor(fillMinor, currency)}</span> · round off{" "}
            {roundOffMinor < 0 ? "-" : "+"}
            {formatMinor(Math.abs(roundOffMinor), currency)}
          </p>
        )}
        {changeMinor > 0 && (
          <p data-testid="tender-change-due" className="mt-1 text-lg font-semibold tabular-nums text-status-available">
            Change due {formatMinor(changeMinor, currency)}
          </p>
        )}
      </div>

      {anyRecorded && (
        <ul data-testid="tender-captured-list" className="flex flex-col gap-1.5">
          {capturedTenders.map((tender) => (
            <li
              key={tender.id}
              data-testid={`tender-captured-server-${tender.id}`}
              className="flex items-center justify-between rounded-lg bg-muted px-3 py-2 text-sm"
            >
              <span className="text-status-available">
                {TENDER_METHOD_LABEL[tender.method]} <span className="text-muted-foreground">· captured</span>
              </span>
              <span className="tabular-nums font-semibold text-foreground">{formatMinor(tender.amountMinor, currency)}</span>
            </li>
          ))}
          {tenders.map((tender, index) => (
            <li
              key={index}
              data-testid={`tender-captured-${index}`}
              className="flex items-center justify-between rounded-lg bg-muted px-3 py-2 text-sm"
            >
              <span className="text-status-available">
                {TENDER_METHOD_LABEL[tender.method]}
                {tender.reference && <span className="text-muted-foreground"> #{tender.reference}</span>}
              </span>
              <span className="flex items-center gap-2">
                <span className="tabular-nums font-semibold text-foreground">{formatMinor(tender.amountMinor, currency)}</span>
                <button
                  type="button"
                  data-testid={`tender-remove-${index}`}
                  aria-label="Remove this tender"
                  onClick={() => onRemoveTender(index)}
                  className="flex size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-status-alert"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* Nothing left to pay (the bill is closing, or its close failed): no method to pick. */}
      {remainingMinor > 0 && (
        <>
          <div>
            <p className="font-label mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">How is the guest paying?</p>
            {/* Fits as many >=6.5rem buttons as the column holds (issue #240) - two in the
                counter's narrow tender column, one row on the wide settle screen. */}
            <div data-testid="tender-method-group" className="grid auto-rows-fr grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] gap-2">
              {methods.map((option) => (
                <button
                  key={option}
                  type="button"
                  data-testid={`tender-method-${option}`}
                  aria-pressed={method === option}
                  onClick={() => {
                    setChosenMethod(option);
                    setLargeCashMinor(null);
                  }}
                  className={`rounded-lg border px-3 py-3 text-sm leading-tight font-semibold transition-colors ${
                    method === option ? "border-primary bg-primary text-primary-foreground" : "border-border text-foreground hover:bg-accent"
                  }`}
                >
                  {METHOD_BUTTON_LABEL[option]}
                </button>
              ))}
            </div>
          </div>

          {isTerminal && readers.length > 0 && (
            <div data-testid="tender-reader-group">
              <p className="font-label mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Card reader</p>
              {readers.length === 1 ? (
                <p data-testid="tender-reader-single" className="text-sm text-foreground">
                  {readers[0].label}
                  {!isReaderAvailable(readers[0]) && <span className="text-status-alert"> · {readerUnavailableText(readers[0])}</span>}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {readers.map((reader) => {
                    const unavailable = !isReaderAvailable(reader);
                    return (
                      <button
                        key={reader.id}
                        type="button"
                        data-testid={`tender-reader-${reader.id}`}
                        aria-pressed={readerId === reader.id}
                        disabled={unavailable}
                        onClick={() => onSelectReader?.(reader.id)}
                        className={`max-md:min-h-10 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                          readerId === reader.id ? "border-primary bg-primary text-primary-foreground" : "border-border text-foreground hover:bg-accent"
                        }`}
                      >
                        {reader.label}
                        {unavailable && <span className="font-normal"> · {readerUnavailableText(reader)}</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {isExternal && (
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-xs font-semibold uppercase tracking-wider text-muted-foreground">Reference / bill no.</span>
              <input
                data-testid="tender-external-reference"
                value={reference}
                maxLength={64}
                placeholder="e.g. EFTPOS receipt 004512"
                onChange={(event) => setReference(event.target.value)}
                className="rounded-lg border border-border bg-transparent px-3 py-2.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
          )}

          {shiftRequired && (
            <div role="alert" data-testid="tender-shift-required" className="rounded-lg border border-status-alert/40 px-3 py-2 text-sm text-status-alert">
              Open your shift with the starting cash float before taking cash.{" "}
              <Link href={shiftHref} data-testid="tender-open-shift" className="inline-flex max-md:min-h-10 items-center font-semibold underline underline-offset-4">
                Open shift
              </Link>
            </div>
          )}

          {method && (
            <>
              <Button
                type="button"
                size="lg"
                className="max-md:min-h-10"
                data-testid="tender-fill-remaining"
                disabled={blocked || !referenceReady || (isTerminal && !terminalReady)}
                onClick={() => submit(fillMinor)}
              >
                {(updating && "Updating total...") || (isTerminal && terminalWaitLabel) || actionLabel(method, formatMinor(fillMinor, currency), readerLabel)}
              </Button>
              <button
                type="button"
                data-testid="tender-different-amount"
                aria-expanded={customOpen}
                onClick={() => setCustomOpen((open) => !open)}
                className="inline-flex min-h-10 items-center justify-center self-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
              >
                Different amount
              </button>
            </>
          )}

          {method && customOpen && (
            <>
              <div className="flex min-h-fit flex-col items-center justify-center gap-2">
                <AmountKeypad
                  testId="tender-keypad-amount"
                  digits={digits}
                  currency={currency}
                  display={formatMinor(amountMinor, currency)}
                  onDigit={(digit) => changeDigits((current) => appendEntryKey(current, digit))}
                  onDecimal={() => changeDigits((current) => appendEntryKey(current, "."))}
                  onBackspace={() => changeDigits((current) => current.slice(0, -1))}
                  onClear={() => changeDigits(() => "")}
                />
                {quickNotes.length > 0 && (
                  <div data-testid="tender-quick-notes" className="flex flex-wrap justify-center gap-2">
                    {quickNotes.map((note) => (
                      <Button key={note} type="button" variant="outline" size="sm" data-testid={`tender-quick-note-${note}`} className="h-10" disabled={updating} onClick={() => submit(note)}>
                        {formatMinor(note, currency)}
                      </Button>
                    ))}
                  </div>
                )}
              </div>

              {largeCashMinor !== null && (
                <div role="alert" data-testid="tender-large-cash-confirm" className="flex flex-col gap-2 rounded-lg border border-status-alert/40 px-3 py-2 text-sm">
                  <p>
                    <span className="font-semibold tabular-nums">{formatMinor(largeCashMinor, currency)}</span> cash is more than {LARGE_CASH_MULTIPLE}× the{" "}
                    {formatMinor(remainingMinor, currency)} still due. Is that right?
                  </p>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" className="h-10" data-testid="tender-large-cash-accept" disabled={updating} onClick={() => submit(largeCashMinor, true)}>
                      Yes, add {formatMinor(largeCashMinor, currency)}
                    </Button>
                    <Button type="button" size="sm" variant="outline" className="h-10" data-testid="tender-large-cash-cancel" onClick={() => changeDigits(() => "")}>
                      Re-enter
                    </Button>
                  </div>
                </div>
              )}

              <Button size="lg" variant="outline" data-testid={isTerminal ? "tender-send-terminal" : "tender-add"} disabled={!canAdd} onClick={() => submit(amountMinor)}>
                {(updating && "Updating total...") || (isTerminal && terminalWaitLabel) || actionLabel(method, formatMinor(amountMinor, currency), readerLabel)}
              </Button>
            </>
          )}
        </>
      )}
    </section>
  );
}
