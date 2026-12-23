// Payments > Card readers (#553): say why Register reader is off when there are no outlets,
// and offer a simulated reader only on the Stripe sandbox.
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../toast";
import { CardReadersCard } from "./card-readers-card";

const OUTLET = { id: "o1", name: "Indiranagar", address: "1 MG Road" };

function renderCard(outlets: (typeof OUTLET)[], sandbox: boolean, sandboxAvailable = sandbox) {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(new Response(JSON.stringify({ readers: [] }), { status: 200, headers: { "content-type": "application/json" } }))),
  );
  render(
    <ToastProvider>
      <CardReadersCard tenantId="t1" outlets={outlets} stripeActive sandbox={sandbox} sandboxAvailable={sandboxAvailable} />
    </ToastProvider>,
  );
}

describe("CardReadersCard", () => {
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(cleanup);

  it("explains that an outlet is needed before a reader can be registered", async () => {
    renderCard([], false);
    await screen.findByTestId("card-readers-empty");
    expect((screen.getByTestId("card-readers-register") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("card-readers-no-outlets").textContent).toBe("Add an outlet first.");
  });

  it("says which mode's readers are listed (restiq-web#591)", async () => {
    for (const [sandbox, available, heading] of [[true, true, "Sandbox card readers"], [false, true, "Live card readers"], [false, false, "Card readers"]] as const) {
      renderCard([OUTLET], sandbox, available);
      await screen.findByTestId("card-readers-empty");
      expect(screen.getByRole("heading").textContent).toBe(heading);
      expect(screen.queryByTestId("card-readers-world") !== null).toBe(available);
      cleanup();
    }
  });

  it("does not offer a simulated reader on a live Stripe account", async () => {
    renderCard([OUTLET], false);
    expect(screen.queryByTestId("card-readers-no-outlets")).toBeNull();
    await userEvent.click(screen.getByTestId("card-readers-register"));
    expect(screen.getByTestId("register-reader-dialog")).toBeTruthy();
    expect(screen.queryByTestId("register-reader-simulated")).toBeNull();
  });

  it("offers a simulated reader, ticked, on the sandbox", async () => {
    renderCard([OUTLET], true);
    await userEvent.click(screen.getByTestId("card-readers-register"));
    expect((screen.getByTestId("register-reader-simulated") as HTMLInputElement).checked).toBe(true);
  });
});
