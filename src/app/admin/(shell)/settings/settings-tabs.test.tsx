import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OutletProvider } from "../outlet-context";
import { OutletSwitcher } from "../outlet-switcher";
import { ToastProvider } from "../toast";
import { OutletDetailsEditor } from "./outlet-details-editor";
import { SettingsTabs } from "./settings-tabs";

const push = vi.fn();
vi.mock("next/navigation", () => ({ usePathname: () => "/admin/settings/outlet", useRouter: () => ({ push }) }));

const OUTLETS = [{ id: "outlet-1", name: "MG Road", address: "12 MG Road", type: "dine_in", timezone: "Asia/Kolkata" }];

beforeEach(() => {
  sessionStorage.clear();
  push.mockReset();
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(OUTLETS), { status: 200, headers: { "content-type": "application/json" } }))),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function renderDirtyOutletForm() {
  render(
    <ToastProvider>
      <OutletProvider>
        <SettingsTabs />
        <OutletDetailsEditor />
      </OutletProvider>
    </ToastProvider>,
  );
  const name = await screen.findByTestId("outlet-details-name");
  await userEvent.clear(name);
  await userEvent.type(name, "MG Road East");
}

describe("SettingsTabs with unsaved edits (#543)", () => {
  it("asks before switching tab; Keep editing stays with the typed text", async () => {
    await renderDirtyOutletForm();

    await userEvent.click(screen.getByTestId("settings-tab-branding"));
    expect(await screen.findByText("Discard your changes?")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();

    await userEvent.click(screen.getByTestId("discard-changes-keep"));
    expect(screen.queryByTestId("discard-changes-dialog")).toBeNull();
    expect(push).not.toHaveBeenCalled();
    expect((screen.getByTestId("outlet-details-name") as HTMLInputElement).value).toBe("MG Road East");
  });

  it("Discard changes goes to the other tab", async () => {
    await renderDirtyOutletForm();

    await userEvent.click(screen.getByTestId("settings-tab-branding"));
    await userEvent.click(await screen.findByTestId("discard-changes-confirm"));
    expect(push).toHaveBeenCalledWith("/admin/settings/branding");
  });

  it("asks before switching outlet", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          new Response(JSON.stringify([...OUTLETS, { ...OUTLETS[0], id: "outlet-2", name: "Indiranagar" }]), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
        ),
      ),
    );
    render(
      <ToastProvider>
        <OutletProvider>
          <OutletSwitcher />
          <OutletDetailsEditor />
        </OutletProvider>
      </ToastProvider>,
    );
    const name = await screen.findByTestId("outlet-details-name");
    await userEvent.type(name, "!");

    await userEvent.selectOptions(screen.getByTestId("outlet-switcher"), "outlet-2");
    expect(await screen.findByText("Discard your changes?")).toBeTruthy();
    expect((screen.getByTestId("outlet-switcher") as HTMLSelectElement).value).toBe("outlet-1");

    await userEvent.click(screen.getByTestId("discard-changes-keep"));
    expect((screen.getByTestId("outlet-details-name") as HTMLInputElement).value).toBe("MG Road!");
  });

  it("warns the browser before a reload while the form is dirty, and not once it is clean", async () => {
    await renderDirtyOutletForm();
    const dirtyEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirtyEvent);
    expect(dirtyEvent.defaultPrevented).toBe(true);

    cleanup();
    const cleanEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(cleanEvent);
    expect(cleanEvent.defaultPrevented).toBe(false);
  });
});

// #552: six tabs do not fit a 390px phone; the row scrolls sideways instead of cutting the last ones off.
it("lets the tab row scroll sideways on a narrow screen", () => {
  render(<SettingsTabs />);
  expect(screen.getByRole("navigation", { name: "Settings sections" }).className).toContain("overflow-x-auto");
  expect(screen.getByTestId("settings-tab-agreement").className).toContain("whitespace-nowrap");
});
