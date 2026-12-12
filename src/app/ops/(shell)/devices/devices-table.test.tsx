// Fleet-wide DevicesTable: five-state pattern, the O6a revoke confirmation
// (with its DLQ-routing warning), and hub designation displacing the prior
// hub (EXPERIENCE.md).
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DeviceListItem } from "../api";
import { ToastProvider } from "../toast";
import { DevicesTable } from "./devices-table";

const replace = vi.fn();
const push = vi.fn();
let search = "";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push }),
  usePathname: () => "/ops/devices",
  useSearchParams: () => new URLSearchParams(search),
}));

function device(overrides: Partial<DeviceListItem>): DeviceListItem {
  return {
    id: "0193dddd-0000-7000-8000-000000000001",
    tenantId: "0193tttt-0000-7000-8000-000000000001",
    tenantName: "Spice Route Hospitality",
    outletId: "0193oooo-0000-7000-8000-000000000001",
    outletName: "Indiranagar",
    label: "Terminal 1",
    type: "pos",
    role: "terminal",
    status: "active",
    enrolledAt: "2026-08-20T10:00:00.000Z",
    revokedAt: null,
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function deviceListResponse(devices: DeviceListItem[]): Response {
  return jsonResponse({ devices, nextCursor: null, total: devices.length });
}

function renderTable(devices: DeviceListItem[], extraRoutes?: (url: string, init?: RequestInit) => Response | undefined) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const extra = extraRoutes?.(url, init);
    if (extra) return Promise.resolve(extra);
    if (url.includes("/ops/api/devices?")) return Promise.resolve(deviceListResponse(devices));
    if (url.includes("/ops/api/tenants?")) return Promise.resolve(jsonResponse({ tenants: [], nextCursor: null, total: 0 }));
    return Promise.resolve(jsonResponse({}));
  });
  vi.stubGlobal("fetch", fetchMock);
  render(
    <ToastProvider>
      <DevicesTable />
    </ToastProvider>,
  );
  return fetchMock;
}

describe("DevicesTable", () => {
  beforeEach(() => {
    replace.mockReset();
    push.mockReset();
    search = "";
    vi.unstubAllGlobals();
  });
  afterEach(cleanup);

  it("shows skeleton rows while loading", () => {
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise(() => undefined)));
    render(
      <ToastProvider>
        <DevicesTable />
      </ToastProvider>,
    );
    expect(screen.getByTestId("devices-loading")).toBeTruthy();
  });

  it("shows the true-empty state with a Generate code CTA when nothing exists", async () => {
    renderTable([]);
    expect(await screen.findByTestId("devices-empty")).toBeTruthy();
    expect(screen.getByTestId("devices-empty-generate")).toBeTruthy();
  });

  it("generate code drawer: a failed tenant list says so and Retry loads it again (#558)", async () => {
    let tenantsFail = true;
    const fetchMock = renderTable([], (url) => {
      if (url.includes("/ops/api/tenants?")) {
        return tenantsFail ? jsonResponse({}, 403) : jsonResponse({ tenants: [{ id: "t1", name: "Spice Route" }], nextCursor: null, total: 1 });
      }
      return undefined;
    });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("devices-empty-generate"));
    expect((await screen.findByTestId("generate-code-tenants-error")).textContent).toContain("Tenants could not be loaded");
    expect(screen.queryByText("No tenants yet - onboard one first")).toBeNull();
    tenantsFail = false;
    await user.click(screen.getByTestId("generate-code-tenants-retry"));
    expect(await screen.findByRole("option", { name: "Spice Route" })).toBeTruthy();
    expect(fetchMock.mock.calls.filter(([url]) => String(url).includes("/ops/api/tenants?")).length).toBe(2);
  });

  it("generate code drawer: a failed outlet list says so, Retry, then an empty list is named (#558)", async () => {
    let outletsFail = true;
    renderTable([], (url) => {
      if (url.includes("/ops/api/tenants?")) return jsonResponse({ tenants: [{ id: "t1", name: "Spice Route" }], nextCursor: null, total: 1 });
      if (url.endsWith("/ops/api/tenants/t1")) {
        if (outletsFail) return jsonResponse({}, 403);
        return jsonResponse({ outlets: [] });
      }
      return undefined;
    });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("devices-empty-generate"));
    await screen.findByRole("option", { name: "Spice Route" });
    await user.selectOptions(screen.getByTestId("generate-code-tenant"), "t1");
    expect((await screen.findByTestId("generate-code-outlets-error")).textContent).toContain("Outlets could not be loaded");
    outletsFail = false;
    await user.click(screen.getByTestId("generate-code-outlets-retry"));
    expect(await screen.findByRole("option", { name: "This tenant has no outlets" })).toBeTruthy();
  });

  it("renders fleet rows with tenant, outlet, type and status", async () => {
    renderTable([device({})]);
    const row = await screen.findByTestId("devices-row-0193dddd-0000-7000-8000-000000000001");
    expect(row.textContent).toContain("Terminal 1");
    expect(row.textContent).toContain("Spice Route Hospitality");
    expect(row.textContent).toContain("Indiranagar");
  });

  it("names the device type in words, falling back to the raw code (#553)", async () => {
    renderTable([device({}), device({ id: "0193dddd-0000-7000-8000-000000000002", type: "mystery" })]);
    const row = await screen.findByTestId("devices-row-0193dddd-0000-7000-8000-000000000001");
    expect(row.textContent).toContain("POS (Point of Sale)");
    expect(screen.getByTestId("devices-row-0193dddd-0000-7000-8000-000000000002").textContent).toContain("mystery");
  });

  it("revoke: warns that queued ops route to the DLQ and posts the reason", async () => {
    const target = device({});
    const fetchMock = renderTable([target], (url) => {
      if (url.endsWith(`/ops/api/devices/${target.id}/revoke`)) return jsonResponse({ device: { ...target, status: "revoked" } });
      return undefined;
    });
    await screen.findByTestId(`devices-row-${target.id}`);

    await userEvent.click(screen.getByTestId(`device-revoke-${target.id}`));
    expect(screen.getByTestId("confirm-dialog").textContent).toContain(`Revoke device ${target.label}`);
    expect(screen.getByTestId("revoke-dlq-warning").textContent).toContain("moved to Failed syncs for review");
    // Destructive action stays disabled until a reason is entered.
    expect((screen.getByTestId("confirm-submit") as HTMLButtonElement).disabled).toBe(true);

    await userEvent.type(screen.getByTestId("confirm-reason"), "Device reported stolen by outlet manager");
    await userEvent.click(screen.getByTestId("confirm-submit"));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) => (url as string).endsWith(`/ops/api/devices/${target.id}/revoke`));
      expect(call).toBeTruthy();
    });
    const call = fetchMock.mock.calls.find(([url]) => (url as string).endsWith(`/ops/api/devices/${target.id}/revoke`))!;
    const init = call[1] as RequestInit;
    expect(JSON.parse(init.body as string)).toEqual({ reason: "Device reported stolen by outlet manager" });
    expect(await screen.findByTestId("toast-success")).toBeTruthy();
  });

  it("hub designation: shows and displaces the prior hub in the same outlet", async () => {
    const hub = device({ id: "0193dddd-0000-7000-8000-000000000002", label: "Terminal 1", role: "hub" });
    const candidate = device({ id: "0193dddd-0000-7000-8000-000000000003", label: "Terminal 2", role: "terminal" });
    const fetchMock = renderTable([hub, candidate], (url) => {
      if (url.endsWith(`/ops/api/devices/${candidate.id}/hub`)) {
        return jsonResponse({ device: { ...candidate, role: "hub" }, displacedDeviceId: hub.id });
      }
      return undefined;
    });
    await screen.findByTestId(`devices-row-${candidate.id}`);

    // The current hub has no "Designate hub" action - it already is one.
    expect(screen.queryByTestId(`device-hub-${hub.id}`)).toBeNull();

    await userEvent.click(screen.getByTestId(`device-hub-${candidate.id}`));
    expect(screen.getByTestId("confirm-dialog").textContent).toContain("Terminal 1");
    expect(screen.getByTestId("confirm-dialog").textContent).toContain("moved to Terminal");

    await userEvent.type(screen.getByTestId("confirm-reason"), "Moved counter");
    await userEvent.click(screen.getByTestId("confirm-submit"));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) => (url as string).endsWith(`/ops/api/devices/${candidate.id}/hub`));
      expect(call).toBeTruthy();
    });
    const toast = await screen.findByTestId("toast-success");
    expect(toast.textContent).toContain("previous hub moved to Terminal");
  });
});

describe("DevicesTable URL state (#492)", () => {
  beforeEach(() => {
    replace.mockReset();
    search = "";
    vi.unstubAllGlobals();
  });
  afterEach(cleanup);

  function renderPaged(tenantId?: string) {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        if (url.includes("/ops/api/devices?")) return Promise.resolve(jsonResponse({ devices: [device({})], nextCursor: "c2", total: 30 }));
        return Promise.resolve(jsonResponse({ tenants: [], nextCursor: null, total: 0 }));
      }),
    );
    render(
      <ToastProvider>
        <DevicesTable tenantId={tenantId} tenantName={tenantId ? "Spice Route Hospitality" : undefined} />
      </ToastProvider>,
    );
  }

  it("embedded in a tenant: filtering and paging keep tab=devices", async () => {
    search = "tab=devices";
    renderPaged("0193tttt-0000-7000-8000-000000000001");
    await userEvent.selectOptions(await screen.findByTestId("devices-filter-type"), "kds");
    expect(replace).toHaveBeenLastCalledWith("/ops/devices?type=kds&tab=devices");

    await userEvent.click(await screen.findByTestId("devices-next-page"));
    expect(replace).toHaveBeenLastCalledWith("/ops/devices?cursor=c2&tab=devices");
  });

  it("standalone fleet page: the URL never gains a tab param", async () => {
    renderPaged();
    await userEvent.selectOptions(await screen.findByTestId("devices-filter-type"), "kds");
    expect(replace).toHaveBeenLastCalledWith("/ops/devices?type=kds");

    await userEvent.click(await screen.findByTestId("devices-next-page"));
    expect(replace).toHaveBeenLastCalledWith("/ops/devices?cursor=c2");
  });
});
