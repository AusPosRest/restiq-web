// restiq-web#608: the hosted build keeps the session in httpOnly cookies. Nothing here may store a
// token or send one from the browser. The app build's side of this file is covered in
// src/app/pos/app-build.test.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseStoredPosSession, posAuthHeaders, posSignOut, readStoredPosSessionRaw, saveStoredPosSession } from "./pos-stored-session";

const SESSION = { token: "jwt-1", staff: { id: "s1", name: "Priya" }, outlet: { id: "o1", name: "Spice Route" } };

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("pos-stored-session in the hosted build", () => {
  it("stores nothing, even when handed a session", () => {
    saveStoredPosSession(SESSION);
    expect(window.localStorage.length).toBe(0);
  });

  it("reads nothing and sends no token, even if something is in storage", () => {
    window.localStorage.setItem("pos:session", JSON.stringify(SESSION));
    expect(readStoredPosSessionRaw()).toBeNull();
    expect(posAuthHeaders()).toEqual({});
  });

  it("signs out through this site's own route, which clears the cookies", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    await posSignOut();
    expect(fetchMock.mock.calls).toEqual([["/pos/auth/logout", { method: "POST" }]]);
  });

  it("signing out never throws, whatever the network does", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(posSignOut()).resolves.toBeUndefined();
  });
});

describe("parseStoredPosSession", () => {
  it("accepts a stored session and keeps only its three fields", () => {
    expect(parseStoredPosSession(JSON.stringify({ ...SESSION, extra: 1 }))).toEqual(SESSION);
  });

  it("is null for anything missing, malformed or without a token", () => {
    expect(parseStoredPosSession(null)).toBeNull();
    expect(parseStoredPosSession("not json")).toBeNull();
    expect(parseStoredPosSession(JSON.stringify({ staff: SESSION.staff, outlet: SESSION.outlet }))).toBeNull();
    expect(parseStoredPosSession(JSON.stringify({ ...SESSION, token: "" }))).toBeNull();
    expect(parseStoredPosSession(JSON.stringify({ token: "jwt-1", staff: { id: "s1" }, outlet: SESSION.outlet }))).toBeNull();
  });
});
