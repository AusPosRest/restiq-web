import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShiftScreen } from "./shift-screen";

const OUTLET_ID = "outlet-1";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

let currentShift: unknown = null;

function stubFetch() {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";

    if (url.includes("/pos/api/shifts/current?outletId=") && method === "GET") {
      return Promise.resolve(currentShift ? jsonResponse(currentShift) : jsonResponse({ error: { code: "not_found" } }, 404));
    }
    if (url.endsWith("/pos/api/shifts") && method === "POST") {
      const body = JSON.parse(String(init?.body)) as { outletId: string; floatMinor: number };
      currentShift = {
        id: "shift-1",
        outletId: body.outletId,
        openedAt: "2026-08-25T09:00:00.000Z",
        floatMinor: body.floatMinor,
        cashMovements: [],
      };
      return Promise.resolve(jsonResponse(currentShift));
    }
    if (url.endsWith("/pos/api/shifts/shift-1/cash-movements") && method === "POST") {
      const body = JSON.parse(String(init?.body)) as { type: string; amountMinor: number; reason: string };
      const shift = currentShift as { cashMovements: unknown[] };
      shift.cashMovements = [
        ...shift.cashMovements,
        { id: "movement-1", type: body.type, amountMinor: body.amountMinor, reason: body.reason, createdAt: "2026-08-25T10:00:00.000Z" },
      ];
      return Promise.resolve(jsonResponse(currentShift));
    }
    if (url.endsWith("/pos/api/menu") && menuCurrency) return Promise.resolve(jsonResponse({ currency: menuCurrency, categories: [], items: [] }));
    return Promise.resolve(jsonResponse({ error: { code: "not_found", message: "unhandled" } }, 404));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

let menuCurrency: string | null = null;

beforeEach(() => {
  currentShift = null;
  menuCurrency = null;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ShiftScreen - open shift", () => {
  it("shows the open-shift form when there's no shift, with submit disabled until a float is entered", async () => {
    stubFetch();
    render(<ShiftScreen outletId={OUTLET_ID} />);

    expect(await screen.findByTestId("open-shift-form")).toBeTruthy();
    expect(screen.getByTestId("open-shift-submit")).toHaveProperty("disabled", true);

    await userEvent.click(screen.getByTestId("open-shift-keypad-digit-5"));
    await userEvent.click(screen.getByTestId("open-shift-keypad-digit-0"));
    await userEvent.click(screen.getByTestId("open-shift-keypad-digit-0"));
    expect(screen.getByTestId("open-shift-keypad-display").textContent).toBe("₹500.00");
    expect(screen.getByTestId("open-shift-submit")).toHaveProperty("disabled", false);
  });

  it("PE-10: an Australian till counts its float in A$", async () => {
    menuCurrency = "AUD";
    stubFetch();
    render(<ShiftScreen outletId="outlet-1" />);
    await screen.findByTestId("open-shift-form");
    await userEvent.click(screen.getByTestId("open-shift-keypad-digit-5"));
    await waitFor(() => expect(screen.getByTestId("open-shift-keypad-display").textContent).toBe("A$5.00"));
    // restiq-web#370: cents go after the decimal point.
    await userEvent.click(screen.getByTestId("open-shift-keypad-decimal"));
    await userEvent.click(screen.getByTestId("open-shift-keypad-digit-0"));
    await userEvent.click(screen.getByTestId("open-shift-keypad-digit-5"));
    expect(screen.getByTestId("open-shift-keypad-display").textContent).toBe("A$5.05");
    await userEvent.click(screen.getByTestId("open-shift-keypad-clear"));
    expect(screen.getByTestId("open-shift-keypad-display").textContent).toBe("A$0.00");
  });

  it("opens a shift with the entered float and shows the dashboard", async () => {
    stubFetch();
    render(<ShiftScreen outletId={OUTLET_ID} />);

    await screen.findByTestId("open-shift-form");
    await userEvent.click(screen.getByTestId("open-shift-keypad-digit-2"));
    await userEvent.click(screen.getByTestId("open-shift-keypad-digit-0"));
    await userEvent.click(screen.getByTestId("open-shift-keypad-digit-0"));
    await userEvent.click(screen.getByTestId("open-shift-keypad-digit-0"));
    await userEvent.click(screen.getByTestId("open-shift-submit"));

    expect(await screen.findByTestId("shift-dashboard")).toBeTruthy();
    expect(screen.getByTestId("shift-opening-float").textContent).toBe("₹2,000.00");
    expect(screen.getByTestId("movement-log-empty")).toBeTruthy();
  });
});

describe("ShiftScreen - back to bill (restiq-web#470)", () => {
  it("offers Back to bill once a shift is open, and not without returnTo", async () => {
    currentShift = { id: "shift-1", outletId: OUTLET_ID, openedAt: "2026-08-25T09:00:00.000Z", floatMinor: 100, cashMovements: [] };
    stubFetch();
    const { unmount } = render(<ShiftScreen outletId={OUTLET_ID} returnTo="/pos/orders/settle?orderId=o1" />);
    expect((await screen.findByTestId("shift-return")).getAttribute("href")).toBe("/pos/orders/settle?orderId=o1");
    unmount();
    render(<ShiftScreen outletId={OUTLET_ID} />);
    await screen.findByTestId("shift-dashboard");
    expect(screen.queryByTestId("shift-return")).toBeNull();
  });
});

describe("ShiftScreen - cash movements", () => {
  async function openAShift() {
    render(<ShiftScreen outletId={OUTLET_ID} />);
    await screen.findByTestId("open-shift-form");
    await userEvent.click(screen.getByTestId("open-shift-keypad-digit-1"));
    await userEvent.click(screen.getByTestId("open-shift-submit"));
    await screen.findByTestId("shift-dashboard");
  }

  it("requires a positive amount and a reason before the movement can be logged", async () => {
    stubFetch();
    await openAShift();

    await userEvent.click(screen.getByTestId("log-movement-open"));
    expect(screen.getByTestId("movement-submit")).toHaveProperty("disabled", true);

    await userEvent.click(screen.getByTestId("movement-amount-keypad-digit-5"));
    expect(screen.getByTestId("movement-submit")).toHaveProperty("disabled", true);

    await userEvent.type(screen.getByTestId("movement-reason"), "Change for the bank");
    expect(screen.getByTestId("movement-submit")).toHaveProperty("disabled", false);
  });

  it("shows no red errors when the dialog opens, only once a field is touched (restiq-web#551)", async () => {
    stubFetch();
    await openAShift();

    await userEvent.click(screen.getByTestId("log-movement-open"));
    expect(screen.queryByTestId("movement-amount-error")).toBeNull();
    expect(screen.queryByTestId("movement-reason-error")).toBeNull();

    await userEvent.click(screen.getByTestId("movement-reason"));
    await userEvent.tab();
    // Leaving the reason box also explains the missing amount (it comes first), so the greyed-out button is never a mystery.
    expect(screen.getByTestId("movement-reason-error")).toBeTruthy();
    expect(screen.getByTestId("movement-amount-error")).toBeTruthy();
  });

  it("logs a cash movement and appends it to the log with its reason", async () => {
    stubFetch();
    await openAShift();

    await userEvent.click(screen.getByTestId("log-movement-open"));
    await userEvent.click(screen.getByTestId("movement-amount-keypad-digit-5"));
    await userEvent.click(screen.getByTestId("movement-amount-keypad-digit-0"));
    await userEvent.click(screen.getByTestId("movement-amount-keypad-digit-0"));
    await userEvent.type(screen.getByTestId("movement-reason"), "Petty cash for supplies");
    await userEvent.click(screen.getByTestId("movement-submit"));

    expect(await screen.findByTestId("movement-row-movement-1")).toBeTruthy();
    expect(screen.getByTestId("movement-row-movement-1").textContent).toContain("Petty cash for supplies");
    expect(screen.getByTestId("movement-row-movement-1").textContent).toContain("₹500.00");
    expect(screen.queryByTestId("log-movement-dialog")).toBeNull();
  });
});
