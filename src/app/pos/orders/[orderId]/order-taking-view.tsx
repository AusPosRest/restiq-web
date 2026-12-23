"use client";

// P3 Order Taking (CAP-3). Replaces story 3's order-stub.tsx placeholder -
// see that file's former header (and wiki/features/pos-cashier-waiter.md's
// "Integration points") for why this route (/pos/orders?orderId=) is the
// right place to build into, not a new route. EXPERIENCE.md IA: "Order
// Taking -> P3, with Modifier Selection -> P4 as an in-flow bottom sheet."
//
// Two independent GETs land this screen: the order itself (line items,
// owner, table) and the outlet's menu (categories/items/modifier groups).
// Both use the same five-state pattern (skeleton/error/loaded) as every
// other /pos screen (usePosLoad).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ComboPicker, type ComboPickerConfirmValue } from "@/components/combo-picker";
import { combosFor, type ComboMenuView } from "@/lib/combo";
import {
  addComboLine,
  addOrderLine,
  discardOrder,
  PosApiError,
  removeOrderLine,
  sendOrderToKitchen,
  transferOrder,
  updateOrderLineQuantity,
  voidOrderLine,
} from "../../api";
import { DEFAULT_MANAGER_REASON_CODES, ManagerPinDialog, type ManagerApprovalResult } from "../../components/manager-pin-dialog";
import { LoadErrorPanel, SavedDataNotice, Skeleton } from "../../data-states";
import { usePosLoad } from "../../use-pos-load";
import { useMenuRefresh } from "../../use-menu-refresh";
import { useQueuedTaps } from "../../use-queued-taps";
import { ModifierSheet, type ModifierSheetConfirmValue } from "./modifier-sheet";
import { OrderPanel } from "./order-panel";
import { PosComboTile } from "./pos-combo-tile";
import { PosItemTile } from "./pos-item-tile";
import {
  canSendToKitchen,
  filterMenuItems,
  formatPriceMinor,
  itemNeedsModifierSheet,
  orderOriginLabel,
  staffLabel,
  toOrderView,
  unsentLineCount,
  type OrderLineView,
  type PosMenuItemView,
  type PosMenuView,
  type RawOrder,
} from "./order-taking-state";

export function OrderTakingView({ orderId, currentStaffId }: Readonly<{ orderId: string; currentStaffId: string }>) {
  const orderLoad = usePosLoad<RawOrder>(`orders/${orderId}`, { keepLast: true });
  const menuLoad = usePosLoad<PosMenuView>("menu", { keepLast: true });
  // restiq-web#374: keep sold-out flags current. OrderTakingLoaded only takes over
  // rawOrder when that read lands again, so a refreshed menu never resets the order on screen.
  useMenuRefresh(menuLoad.refresh);

  if (orderLoad.loading || menuLoad.loading) return <LoadingShell />;

  if (orderLoad.failed || !orderLoad.data) {
    return <LoadErrorPanel testId="order-taking-error" message="Couldn't load this order." onRetry={orderLoad.retry} />;
  }
  if (menuLoad.failed || !menuLoad.data) {
    return <LoadErrorPanel testId="order-taking-menu-error" message="Couldn't load the menu." onRetry={menuLoad.retry} />;
  }

  return (
    <OrderTakingLoaded
      orderId={orderId}
      currentStaffId={currentStaffId}
      rawOrder={orderLoad.data}
      savedAt={orderLoad.savedAt === null ? menuLoad.savedAt : Math.min(orderLoad.savedAt, menuLoad.savedAt ?? Infinity)}
      menu={menuLoad.data}
      onMenuStale={menuLoad.refresh}
    />
  );
}

function OrderTakingLoaded({
  orderId,
  currentStaffId,
  rawOrder,
  savedAt,
  menu,
  onMenuStale,
}: Readonly<{ orderId: string; currentStaffId: string; rawOrder: RawOrder; savedAt: number | null; menu: PosMenuView; onMenuStale: () => void }>) {
  const [order, setOrder] = useState(() => toOrderView(rawOrder, menu));
  // restiq-web#610: the order is read again only when the server comes back - then the live one takes over.
  const [seenOrder, setSeenOrder] = useState(rawOrder);
  if (seenOrder !== rawOrder) {
    setSeenOrder(rawOrder);
    setOrder(toOrderView(rawOrder, menu));
  }
  const viewOnly = savedAt !== null;
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [activeItem, setActiveItem] = useState<PosMenuItemView | null>(null);
  const [activeCombo, setActiveCombo] = useState<ComboMenuView | null>(null);
  const [addingLine, setAddingLine] = useState(false);
  const [busyLineId, setBusyLineId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [sendingToKitchen, setSendingToKitchen] = useState(false);
  const [voidLine, setVoidLine] = useState<OrderLineView | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const [takingOver, setTakingOver] = useState(false);
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  const router = useRouter();
  // SE-22: only the owner (or anyone, on an unclaimed QR order) changes an order - everyone else sees it read-only with a Take over action.
  const isMine = order.ownerStaffId === null || order.ownerStaffId === currentStaffId;
  const editable = isMine && order.status !== "closed" && !viewOnly;
  // restiq-web#473: only someone who can send the lines is asked about leaving them behind.
  const unsent = editable ? unsentLineCount(order) : 0;

  const sortedCategories = useMemo(() => [...menu.categories].sort((a, b) => a.sortOrder - b.sortOrder), [menu.categories]);
  const effectiveCategoryId = selectedCategoryId ?? sortedCategories[0]?.id ?? null;
  const visibleItems = useMemo(() => filterMenuItems(menu.items, effectiveCategoryId, query), [menu.items, effectiveCategoryId, query]);
  const visibleCombos = useMemo(() => combosFor(menu.combos, effectiveCategoryId, query), [menu.combos, effectiveCategoryId, query]);
  const itemsById = useMemo(() => new Map(menu.items.map((item) => [item.id, item])), [menu.items]);
  const activeCategory = sortedCategories.find((category) => category.id === effectiveCategoryId) ?? null;

  // restiq-web#374: a sold-out refusal re-reads the menu so the tile turns Sold out at once.
  function handleAddError(error: unknown, fallback: string) {
    if (error instanceof PosApiError && error.code === "item_unavailable") onMenuStale();
    setActionError(errorMessage(error, fallback));
  }

  function submitLine(itemId: string, value: ModifierSheetConfirmValue, onSettled: () => void) {
    setAddingLine(true);
    setActionError(null);
    addOrderLine(
      orderId,
      {
        itemId,
        variantId: value.variantId ?? undefined,
        quantity: value.quantity,
        modifierIds: value.modifierIds,
        note: value.specialInstructions || undefined,
      },
      menu,
    )
      .then((updated) => {
        setOrder(updated);
        onSettled();
      })
      .catch((error: unknown) => handleAddError(error, "Couldn't add that item to the order."))
      .finally(() => setAddingLine(false));
  }

  const busy = addingLine || busyLineId !== null;
  const queueTap = useQueuedTaps<PosMenuItemView>(!busy, actionError !== null, (item, count) => {
    if (editable) addPlainItem(item, count);
  });

  function handleTapItem(item: PosMenuItemView) {
    if (!editable) return; // issue #306: a paid order takes no new lines; SE-22: nor someone else's
    if (itemNeedsModifierSheet(item)) {
      if (!busy) {
        setActionError(null); // #546: an older add error must not show inside the new sheet
        setActiveItem(item);
      }
      return;
    }
    if (busy) {
      queueTap(item); // restiq-web#473
      return;
    }
    addPlainItem(item, 1);
  }

  function addPlainItem(item: PosMenuItemView, count: number) {
    // A plain item (no variant, no modifiers) already on the order just gets
    // its quantity bumped - the same effect as pressing the line's own "+"
    // stepper - rather than a second, redundant line for the same item
    // (restiq-web#63: repeat taps were always POSTing a brand-new line).
    // A line the kitchen already has can't change (409 line_sent), so a
    // reorder gets its own new line (restiq-web#442).
    const existingLine = order.lines.find(
      (line) => line.itemId === item.id && line.variantId === null && line.modifiers.length === 0 && !line.sentToKitchen,
    );
    if (existingLine) {
      handleIncrement(existingLine, count);
      return;
    }
    // No variant to pick, no modifier group to configure - add it straight
    // to the order, no sheet needed (task framing: "adding an item with no
    // required modifiers works directly").
    submitLine(item.id, { variantId: null, modifierIds: [], quantity: count, specialInstructions: "" }, () => undefined);
  }

  function handleConfirmModifiers(value: ModifierSheetConfirmValue) {
    if (!activeItem) return;
    submitLine(activeItem.id, value, () => setActiveItem(null));
  }

  function handleConfirmCombo(value: ComboPickerConfirmValue) {
    if (!activeCombo) return;
    setAddingLine(true);
    setActionError(null);
    addComboLine(orderId, { comboId: activeCombo.id, ...value }, menu)
      .then((updated) => {
        setOrder(updated);
        setActiveCombo(null);
      })
      .catch((error: unknown) => handleAddError(error, "Couldn't add that combo to the order."))
      .finally(() => setAddingLine(false));
  }

  function handleIncrement(line: OrderLineView, by = 1) {
    setBusyLineId(line.id);
    setActionError(null);
    updateOrderLineQuantity(orderId, line.id, line.quantity + by, menu)
      .then(setOrder)
      .catch((error: unknown) => setActionError(errorMessage(error, "Couldn't update that line.")))
      .finally(() => setBusyLineId(null));
  }

  function handleDecrement(line: OrderLineView) {
    setBusyLineId(line.id);
    setActionError(null);
    const request = line.quantity <= 1 ? removeOrderLine(orderId, line.id, menu) : updateOrderLineQuantity(orderId, line.id, line.quantity - 1, menu);
    request
      .then(setOrder)
      .catch((error: unknown) => setActionError(errorMessage(error, "Couldn't update that line.")))
      .finally(() => setBusyLineId(null));
  }

  function handleRemove(line: OrderLineView) {
    setBusyLineId(line.id);
    setActionError(null);
    removeOrderLine(orderId, line.id, menu)
      .then(setOrder)
      .catch((error: unknown) => setActionError(errorMessage(error, "Couldn't remove that line.")))
      .finally(() => setBusyLineId(null));
  }

  function handleVoid(pin: string, reasonCode: string): Promise<ManagerApprovalResult> {
    if (!voidLine) return Promise.resolve({ ok: false, error: "Nothing to void." });
    const reason = DEFAULT_MANAGER_REASON_CODES.find((option) => option.value === reasonCode)?.label ?? reasonCode;
    return voidOrderLine(orderId, voidLine.id, pin, reason, menu).then(
      (updated) => {
        setOrder(updated);
        return { ok: true };
      },
      (error: unknown) => ({ ok: false, error: errorMessage(error, "Couldn't void that item.") }),
    );
  }

  function handleDiscard() {
    setDiscarding(true);
    setActionError(null);
    discardOrder(orderId)
      .then(() => router.push("/pos/table-map"))
      .catch((error: unknown) => {
        setActionError(errorMessage(error, "Couldn't discard this order."));
        setDiscarding(false);
      });
  }

  function handleTakeOver() {
    setTakingOver(true);
    setActionError(null);
    transferOrder(orderId, currentStaffId)
      .then((raw) => setOrder(toOrderView(raw, menu)))
      .catch((error: unknown) => setActionError(errorMessage(error, "Couldn't take over this order.")))
      .finally(() => setTakingOver(false));
  }

  function handleSendToKitchen(onSent?: () => void) {
    // Defensive re-check mirroring the button's own disabled state.
    if (!canSendToKitchen(order)) return;
    setSendingToKitchen(true);
    setActionError(null);
    sendOrderToKitchen(orderId, menu)
      .then((updated) => {
        setOrder(updated);
        onSent?.();
      })
      .catch((error: unknown) => setActionError(errorMessage(error, "Couldn't send this order to the kitchen.")))
      .finally(() => setSendingToKitchen(false));
  }

  return (
    // restiq-web#471: the screen is exactly one viewport tall; only the menu and the
    // order's lines scroll, so the total and both action buttons never leave the screen.
    <div data-testid="order-taking-view" className="flex h-dvh flex-col overflow-hidden">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border/60 px-4 py-3 sm:px-6">
        <div>
          <p className="font-headline text-lg font-bold text-primary">NiftyPOS</p>
          <p className="font-label text-xs font-semibold uppercase tracking-wider text-muted-foreground">{orderOriginLabel(order)}</p>
        </div>
        <Link
          href="/pos/table-map"
          data-testid="back-to-table-map"
          onClick={(event) => {
            if (unsent === 0) return;
            event.preventDefault();
            setConfirmingLeave(true);
          }}
          className="inline-flex min-h-10 items-center text-sm text-primary underline-offset-4 hover:underline"
        >
          ← Back to table map
        </Link>
        {/* restiq-web#473: unsent items are easy to forget once the screen is gone. */}
        {confirmingLeave && unsent > 0 && (
          <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/60 bg-card px-3 py-2 text-sm">
            <span className="font-semibold text-primary">
              {unsent} item{unsent === 1 ? "" : "s"} not sent to the kitchen
            </span>
            <Button size="sm" autoFocus data-testid="leave-unsent-send" disabled={sendingToKitchen} onClick={() => handleSendToKitchen(() => router.push("/pos/table-map"))}>
              {sendingToKitchen ? "Sending…" : "Send to kitchen"}
            </Button>
            <Button size="sm" variant="outline" data-testid="leave-unsent-leave" onClick={() => router.push("/pos/table-map")}>
              Leave anyway
            </Button>
          </div>
        )}
        <div className="relative ml-auto w-80 max-w-full">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            data-testid="menu-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search menu"
            className="max-md:min-h-10 w-full rounded-lg border border-border bg-input py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <p data-testid="order-owner" className="text-sm text-muted-foreground">
          Owned by <span className="font-semibold text-foreground">{staffLabel(order.ownerStaffId, order.ownerName, currentStaffId)}</span>
        </p>
      </header>
      <SavedDataNotice savedAt={savedAt} />

      {!isMine && order.status !== "closed" && (
        <div data-testid="order-not-yours" className="mx-6 mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm text-foreground">
          <span>
            This order belongs to <span className="font-semibold">{order.ownerName ?? "another staff member"}</span>. Take it over to add or change items.
          </span>
          <Button size="sm" data-testid="order-take-over" disabled={takingOver || viewOnly} onClick={handleTakeOver}>
            {takingOver ? "Taking over…" : "Take over"}
          </Button>
        </div>
      )}

      {actionError && (
        <div role="alert" data-testid="order-taking-action-error" className="mx-6 mt-4 rounded-lg border border-status-alert/40 bg-card px-4 py-3 text-sm text-status-alert">
          {actionError}{" "}
          <button type="button" className="inline-flex min-h-10 min-w-10 items-center justify-center underline" onClick={() => setActionError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {/* Below lg (issue #229): categories become a scrolling row and the menu sits above
          the order panel, each scrolling on its own (restiq-web#471); three columns from lg up. */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <nav
          data-testid="category-tabs"
          className="flex shrink-0 gap-1 overflow-x-auto border-b border-border/60 p-3 lg:w-36 lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r"
        >
          {sortedCategories.map((category) => (
            <button
              key={category.id}
              type="button"
              data-testid={`category-tab-${category.id}`}
              aria-pressed={category.id === effectiveCategoryId}
              onClick={() => {
                setSelectedCategoryId(category.id);
                setQuery("");
              }}
              title={category.name}
              className={`max-md:min-h-10 shrink-0 max-w-48 truncate rounded-md px-3 py-2 text-left text-sm font-semibold transition-colors lg:max-w-none lg:whitespace-normal lg:line-clamp-2 lg:[overflow-wrap:anywhere] ${
                category.id === effectiveCategoryId ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              {category.name}
            </button>
          ))}
        </nav>

        <main className="min-h-0 flex-1 overflow-y-auto p-4 lg:min-w-0">
          <h2 className="mb-3 line-clamp-2 font-headline text-base font-semibold text-foreground [overflow-wrap:anywhere]">
            {query.trim() ? "Search results" : activeCategory?.name} <span className="font-normal text-muted-foreground">· {visibleItems.length} items</span>
          </h2>
          {visibleItems.length === 0 && visibleCombos.length === 0 ? (
            <p data-testid="menu-empty" className="text-sm text-muted-foreground">
              No items match.
            </p>
          ) : (
            <div data-testid="item-grid" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {visibleCombos.map((combo) => (
                <PosComboTile key={combo.id} combo={combo} itemsById={itemsById} currency={menu.currency} onTap={() => {
                    if (!(!addingLine && editable)) return;
                    setActionError(null);
                    setActiveCombo(combo);
                  }} />
              ))}
              {visibleItems.map((item) => (
                <PosItemTile key={item.id} item={item} currency={menu.currency} onTap={() => item.available && handleTapItem(item)} />
              ))}
            </div>
          )}
        </main>

        <OrderPanel
          orderId={order.id}
          tableId={order.tableId}
          tableLabel={order.tableLabel}
          currency={menu.currency}
          lines={order.lines}
          status={order.status}
          currentStaffId={currentStaffId}
          busyLineId={busyLineId}
          onIncrement={handleIncrement}
          onDecrement={handleDecrement}
          onRemove={handleRemove}
          onVoid={setVoidLine}
          editable={editable}
          viewOnly={viewOnly}
          onDiscard={handleDiscard}
          discarding={discarding}
          sendingToKitchen={sendingToKitchen}
          onSendToKitchen={() => handleSendToKitchen()}
        />
      </div>

      {activeCombo && (
        <ComboPicker
          combo={activeCombo}
          itemsById={itemsById}
          formatPrice={(minor) => formatPriceMinor(minor, menu.currency)}
          themeClass="pos-theme"
          busy={addingLine}
          error={actionError}
          onCancel={() => {
            setActiveCombo(null);
            setActionError(null);
          }}
          onConfirm={handleConfirmCombo}
        />
      )}

      <ManagerPinDialog
        open={voidLine !== null}
        onOpenChange={(open) => !open && setVoidLine(null)}
        actionTitle={`Void ${voidLine?.itemName ?? "item"}`}
        onApprove={handleVoid}
      />

      {activeItem && (
        <ModifierSheet
          item={activeItem}
          currency={menu.currency}
          busy={addingLine}
          error={actionError}
          onCancel={() => {
            setActiveItem(null);
            setActionError(null);
          }}
          onConfirm={handleConfirmModifiers}
        />
      )}
    </div>
  );
}

function LoadingShell() {
  return (
    <div data-testid="order-taking-loading" className="flex flex-1 flex-col gap-4 p-6">
      <Skeleton className="h-8 w-64" />
      <div className="grid grid-cols-4 gap-3">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof PosApiError ? error.message : fallback;
}
