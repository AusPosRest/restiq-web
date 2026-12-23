// restiq-web#608: who is signed in, for every /pos and /kds screen - the hosted build. The app
// build's provider (storage and the guard) is covered in ./app-build.test.tsx.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PosSessionProvider, usePosSession, usePosSignIn } from "./pos-session";

const PRIYA = { staff: { id: "s1", name: "Priya" }, outlet: { id: "o1", name: "Spice Route", type: "qsr" } };
const ARJUN = { staff: { id: "s2", name: "Arjun" }, outlet: { id: "o2", name: "Spice Route - Airport" } };

function Who() {
  const session = usePosSession();
  const signIn = usePosSignIn();
  return (
    <>
      <p data-testid="who">{session ? `${session.staff.name} @ ${session.outlet.name}` : "signed out"}</p>
      {/* The API's own answer carries a token; even handed one, the hosted build must not keep it. */}
      <button type="button" data-testid="sign-in-arjun" onClick={() => signIn({ ...ARJUN, token: "jwt-must-not-be-kept" })}>
        Sign in
      </button>
    </>
  );
}

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

describe("PosSessionProvider in the hosted build", () => {
  it("gives every screen the staff and outlet the layout read from the pos_staff cookie", () => {
    render(
      <PosSessionProvider initial={PRIYA}>
        <Who />
      </PosSessionProvider>,
    );
    expect(screen.getByTestId("who").textContent).toBe("Priya @ Spice Route");
  });

  it("is signed out with no cookie, and outside any provider", () => {
    render(
      <PosSessionProvider initial={null}>
        <Who />
      </PosSessionProvider>,
    );
    expect(screen.getByTestId("who").textContent).toBe("signed out");
    cleanup();
    render(<Who />);
    expect(screen.getByTestId("who").textContent).toBe("signed out");
  });

  it("takes the PIN pad's sign-in over the cookie the layout saw, and writes nothing to storage", () => {
    render(
      <PosSessionProvider initial={PRIYA}>
        <Who />
      </PosSessionProvider>,
    );
    fireEvent.click(screen.getByTestId("sign-in-arjun"));
    expect(screen.getByTestId("who").textContent).toBe("Arjun @ Spice Route - Airport");
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });
});
