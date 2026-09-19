"use client";

// P3 Order Taking (CAP-3). Replaces story 3's order-stub.tsx placeholder -
// see that file's former header (and wiki/features/pos-cashier-waiter.md's
// "Integration points") for why this route (/pos/orders/[orderId]) is the
// right place to build into, not a new route. EXPERIENCE.md IA: "Order
// Taking -> P3, with Modifier Selection -> P4 as an in-flow bottom sheet."
//
// Two independent GETs land this screen: the order itself (line items,
// owner, table) and the outlet's menu (categories/items/modifier groups).
// Both use the same five-state pattern (skeleton/error/loaded) as every
// other /pos screen (usePosLoad).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ComboPicker, type ComboPickerConfirmValue } from "@/components/combo-picker";
import { combosFor, type ComboMenuView } from "@/lib/combo";
import { addComboLine, addOrderLine, PosApiError, posApi, releaseOrder, removeOrderLine, sendOrderToKitchen, updateOrderLineQuantity } from "../../api";
import { LoadErrorPanel, Skeleton } from "../../data-states";
import { usePosLoad } from "../../use-pos-load";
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
  toOrderView,
  withLineQuantity,
  type OrderLineView,
  type OrderView,
  type PosMenuItemView,
  type PosMenuView,
  type RawOrder,
} from "./order-taking-state";

export function OrderTakingView({ orderId, currentStaffId }: Readonly<{ orderId: string; currentStaffId: string }>) {
  const orderLoad = usePosLoad<RawOrder>(`orders/${orderId}`);
  const menuLoad = usePosLoad<PosMenuView>("menu");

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
      initialOrder={toOrderView(orderLoad.data, menuLoad.data)}
      menu={menuLoad.data}
    />
  );
}

function OrderTakingLoaded({
  orderId,
  currentStaffId,
  initialOrder,
  menu,
}: Readonly<{ orderId: string; currentStaffId: string; initialOrder: OrderView; menu: PosMenuView }>) {
  const [order, setOrder] = useState(initialOrder);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [activeItem, setActiveItem] = useState<PosMenuItemView | null>(null);
  const [activeCombo, setActiveCombo] = useState<ComboMenuView | null>(null);
  const [addingLine, setAddingLine] = useState(false);
  const inFlight = useRef(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [sendingToKitchen, setSendingToKitchen] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const router = useRouter();
  const closed = order.status === "closed";
  const canRelease = order.tableId !== null && order.status === "open" && order.lines.length === 0 && order.ownerStaffName === currentStaffId;

  const sortedCategories = useMemo(() => [...menu.categories].sort((a, b) => a.sortOrder - b.sortOrder), [menu.categories]);
  const effectiveCategoryId = selectedCategoryId ?? sortedCategories[0]?.id ?? null;
  const visibleItems = useMemo(() => filterMenuItems(menu.items, effectiveCategoryId, query), [menu.items, effectiveCategoryId, query]);
  const visibleCombos = useMemo(() => combosFor(menu.combos, effectiveCategoryId, query), [menu.combos, effectiveCategoryId, query]);
  const itemsById = useMemo(() => new Map(menu.items.map((item) => [item.id, item])), [menu.items]);
  const activeCategory = sortedCategories.find((category) => category.id === effectiveCategoryId) ?? null;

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
        specialInstructions: value.specialInstructions || undefined,
      },
      menu,
    )
      .then((updated) => {
        setOrder(updated);
        onSettled();
      })
      .catch((error: unknown) => setActionError(errorMessage(error, "Couldn't add that item to the order.")))
      .finally(() => setAddingLine(false));
  }

  function handleTapItem(item: PosMenuItemView) {
    if (addingLine) return;
    if (itemNeedsModifierSheet(item)) {
      setActiveItem(item);
      return;
    }
    // A plain item (no variant, no modifiers) already on the order just gets
    // its quantity bumped - the same effect as pressing the line's own "+"
    // stepper - rather than a second, redundant line for the same item
    // (restiq-web#63: repeat taps were always POSTing a brand-new line).
    const existingLine = order.lines.find((line) => line.itemId === item.id && line.variantId === null && line.modifiers.length === 0);
    if (existingLine) {
      handleIncrement(existingLine);
      return;
    }
    // No variant to pick, no modifier group to configure - add it straight
    // to the order, no sheet needed (task framing: "adding an item with no
    // required modifiers works directly").
    submitLine(item.id, { variantId: null, modifierIds: [], quantity: 1, specialInstructions: "" }, () => undefined);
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
      .catch((error: unknown) => setActionError(errorMessage(error, "Couldn't add that combo to the order.")))
      .finally(() => setAddingLine(false));
  }

  /**
   * A +/-/remove tap updates the screen at once and the request runs behind
   * it (issue #278) - no disabled/dimmed controls, and repeat taps are never
   * dropped. Taps send absolute quantities, so the last one wins on the
   * server; the server's answer only replaces local state once the last
   * in-flight request lands, and a failure reloads the real order.
   */
  function changeLine(lineId: string, quantity: number, request: Promise<OrderView>, fallback: string) {
    setActionError(null);
    setOrder((current) => withLineQuantity(current, lineId, quantity));
    inFlight.current += 1;
    request
      .then((updated) => {
        if (inFlight.current === 1) setOrder(updated);
      })
      .catch((error: unknown) => {
        setActionError(errorMessage(error, fallback));
        return posApi<RawOrder>(`orders/${orderId}`)
          .then((raw) => setOrder(toOrderView(raw, menu)))
          .catch(() => undefined);
      })
      .finally(() => {
        inFlight.current -= 1;
      });
  }

  function handleIncrement(line: OrderLineView) {
    changeLine(line.id, line.quantity + 1, updateOrderLineQuantity(orderId, line.id, line.quantity + 1, menu), "Couldn't update that line.");
  }

  function handleDecrement(line: OrderLineView) {
    const quantity = line.quantity - 1;
    const request = quantity <= 0 ? removeOrderLine(orderId, line.id, menu) : updateOrderLineQuantity(orderId, line.id, quantity, menu);
    changeLine(line.id, quantity, request, "Couldn't update that line.");
  }

  function handleRemove(line: OrderLineView) {
    changeLine(line.id, 0, removeOrderLine(orderId, line.id, menu), "Couldn't remove that line.");
  }

  function handleSendToKitchen() {
    // Defensive re-check mirroring the button's own disabled state.
    if (!canSendToKitchen(order)) return;
    setSendingToKitchen(true);
    setActionError(null);
    sendOrderToKitchen(orderId, menu)
      .then(setOrder)
      .catch((error: unknown) => setActionError(errorMessage(error, "Couldn't send this order to the kitchen.")))
      .finally(() => setSendingToKitchen(false));
  }

  function handleRelease() {
    setReleasing(true);
    setActionError(null);
    releaseOrder(orderId)
      .then(() => router.push("/pos/table-map"))
      .catch((error: unknown) => {
        setActionError(errorMessage(error, "Couldn't release this table."));
        setReleasing(false);
      });
  }

  return (
    <div data-testid="order-taking-view" className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border/60 px-4 py-3 sm:px-6">
        <div>
          <p className="font-label text-xs font-semibold uppercase tracking-wider text-muted-foreground">{orderOriginLabel(order)}</p>
        </div>
        {closed ? (
          <span data-testid="order-paid-chip" className="rounded-full bg-status-available/15 px-2.5 py-0.5 text-xs font-semibold text-status-available">
            Paid
          </span>
        ) : (
          <Link href="/pos/table-map" data-testid="back-to-table-map" className="text-sm text-primary underline-offset-4 hover:underline">
            ← Back to table map
          </Link>
        )}
        {canRelease && (
          <Button data-testid="release-table" variant="outline" size="sm" disabled={releasing} onClick={handleRelease}>
            Release table
          </Button>
        )}
        {!closed && (
          <div className="relative ml-auto w-80 max-w-full">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              type="search"
              data-testid="menu-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search menu"
              className="w-full rounded-lg border border-border bg-input py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        )}
        <p data-testid="order-owner" className={`text-sm text-muted-foreground ${closed ? "ml-auto" : ""}`}>
          Owned by <span className="font-semibold text-foreground">{order.ownerStaffName === currentStaffId ? "You" : order.ownerStaffName}</span>
        </p>
      </header>

      {actionError && (
        <div role="alert" data-testid="order-taking-action-error" className="mx-6 mt-4 rounded-lg border border-status-alert/40 bg-card px-4 py-3 text-sm text-status-alert">
          {actionError}{" "}
          <button type="button" className="underline" onClick={() => setActionError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {/* Below lg (issue #229): categories become a scrolling row and the menu and
          order panel stack, the whole column scrolling; three columns from lg up. */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        {closed ? (
          <div data-testid="order-paid-notice" className="flex flex-1 flex-col items-center justify-center gap-1 p-6 text-center">
            <p className="font-headline text-base font-semibold text-foreground">This table is paid</p>
            <p className="max-w-xs text-sm text-muted-foreground">Orders can&apos;t be changed after payment. Pick the next table from Floor.</p>
          </div>
        ) : (
          <>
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
                className={`shrink-0 whitespace-nowrap rounded-md px-3 py-2 text-left text-sm font-semibold transition-colors lg:whitespace-normal ${
                  category.id === effectiveCategoryId ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                {category.name}
              </button>
            ))}
          </nav>

          <main className="p-4 lg:min-w-0 lg:flex-1 lg:overflow-y-auto">
            <h2 className="mb-3 font-headline text-base font-semibold text-foreground">
              {query.trim() ? "Search results" : activeCategory?.name} <span className="font-normal text-muted-foreground">· {visibleItems.length} items</span>
            </h2>
            {visibleItems.length === 0 && visibleCombos.length === 0 ? (
              <p data-testid="menu-empty" className="text-sm text-muted-foreground">
                No items match.
              </p>
            ) : (
              <div data-testid="item-grid" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {visibleCombos.map((combo) => (
                  <PosComboTile key={combo.id} combo={combo} itemsById={itemsById} currency={menu.currency} onTap={() => !addingLine && setActiveCombo(combo)} />
                ))}
                {visibleItems.map((item) => (
                  <PosItemTile key={item.id} item={item} currency={menu.currency} onTap={() => item.available && handleTapItem(item)} />
                ))}
              </div>
            )}
          </main>

          </>
        )}
        <OrderPanel
          orderId={order.id}
          tableId={order.tableId}
          tableLabel={order.tableLabel}
          currency={menu.currency}
          lines={order.lines}
          status={order.status}
          currentStaffId={currentStaffId}
          onIncrement={handleIncrement}
          onDecrement={handleDecrement}
          onRemove={handleRemove}
          sendingToKitchen={sendingToKitchen}
          onSendToKitchen={handleSendToKitchen}
        />
      </div>

      {activeCombo && (
        <ComboPicker
          combo={activeCombo}
          itemsById={itemsById}
          formatPrice={(minor) => formatPriceMinor(minor, menu.currency)}
          themeClass="pos-theme"
          busy={addingLine}
          onCancel={() => setActiveCombo(null)}
          onConfirm={handleConfirmCombo}
        />
      )}

      {activeItem && (
        <ModifierSheet item={activeItem} currency={menu.currency} busy={addingLine} onCancel={() => setActiveItem(null)} onConfirm={handleConfirmModifiers} />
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
