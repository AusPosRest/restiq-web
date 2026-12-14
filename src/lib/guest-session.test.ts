import { describe, expect, it } from "vitest";
import { decideGuestRoute, parseGuestSessionDisplay } from "./guest-session";

describe("decideGuestRoute", () => {
  it("always allows the table entry point, with or without a session", () => {
    expect(decideGuestRoute("/qr/t/o1/t1", "", undefined)).toEqual({ allow: true });
    expect(decideGuestRoute("/qr/t/o1/t1", "", "some-token")).toEqual({ allow: true });
  });

  it("always allows bare /qr, the redirect target, with no token or an expired token (#489)", () => {
    const expired = `x.${Buffer.from(JSON.stringify({ exp: 1 })).toString("base64")}.x`;
    for (const path of ["/qr", "/qr/"]) {
      expect(decideGuestRoute(path, "", undefined)).toEqual({ allow: true });
      expect(decideGuestRoute(path, "", expired)).toEqual({ allow: true });
    }
  });

  it("never redirects a blocked path to a target that is itself blocked, so the redirect cannot loop (#489)", () => {
    const expired = `x.${Buffer.from(JSON.stringify({ exp: 1 })).toString("base64")}.x`;
    for (const path of ["/qr/menu", "/qr/cart", "/qr/checkout", "/qr/status", "/qr/t/o1/t1/cart"]) {
      for (const token of [undefined, expired]) {
        const decision = decideGuestRoute(path, "", token);
        expect(decision.allow).toBe(false);
        if (!decision.allow) expect(decideGuestRoute(decision.redirectTo, "", token)).toEqual({ allow: true });
      }
    }
  });

  it("always allows the auth route handlers", () => {
    expect(decideGuestRoute("/qr/auth/start", "", undefined)).toEqual({ allow: true });
    expect(decideGuestRoute("/qr/auth/join", "", undefined)).toEqual({ allow: true });
  });

  it("gates a path nested under the entry point, not just flat future paths - the entry regex is end-anchored", () => {
    expect(decideGuestRoute("/qr/t/o1/t1/cart", "", undefined)).toEqual({ allow: false, redirectTo: "/qr" });
  });

  it("redirects to /qr when a future gated path has no session token", () => {
    expect(decideGuestRoute("/qr/menu", "", undefined)).toEqual({ allow: false, redirectTo: "/qr" });
  });

  it("redirects to /qr when a future gated path has an expired token", () => {
    const expired = `x.${Buffer.from(JSON.stringify({ exp: 1 })).toString("base64")}.x`;
    expect(decideGuestRoute("/qr/menu", "", expired)).toEqual({ allow: false, redirectTo: "/qr" });
  });

  it("allows a future gated path with a live token", () => {
    const live = `x.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64")}.x`;
    expect(decideGuestRoute("/qr/menu", "", live)).toEqual({ allow: true });
  });

  it("keeps nested table menu routes behind the generic QR session gate", () => {
    expect(decideGuestRoute("/qr/t/o1/t1/menu", "", undefined)).toEqual({ allow: false, redirectTo: "/qr" });
  });

  it("redirects a nested table menu route to /qr when the token is expired", () => {
    const expired = `x.${Buffer.from(JSON.stringify({ exp: 1 })).toString("base64")}.x`;
    expect(decideGuestRoute("/qr/t/o1/t1/menu", "", expired)).toEqual({ allow: false, redirectTo: "/qr" });
  });

  it("allows flat menu and item-detail routes with a live session token", () => {
    const live = `x.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64")}.x`;
    expect(decideGuestRoute("/qr/menu", "", live)).toEqual({ allow: true });
    expect(decideGuestRoute("/qr/menu/item-9", "", live)).toEqual({ allow: true });
  });
});

describe("parseGuestSessionDisplay", () => {
  it("round-trips a well-formed cookie value, including guestId", () => {
    const display = { outletId: "o1", tableId: "t1", guestName: "Priya", pin: "2481", guestId: "g1" };
    expect(parseGuestSessionDisplay(JSON.stringify(display))).toEqual(display);
  });

  it("returns null for a value missing guestId", () => {
    expect(parseGuestSessionDisplay(JSON.stringify({ outletId: "o1", tableId: "t1", guestName: "Priya", pin: "2481" }))).toBeNull();
  });

  it("returns null for undefined or malformed input", () => {
    expect(parseGuestSessionDisplay(undefined)).toBeNull();
    expect(parseGuestSessionDisplay("not-json")).toBeNull();
  });
});
