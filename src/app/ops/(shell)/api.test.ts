// restiq-web#371: the Platform Console's request helper sends an ended session to sign-in (see src/lib/session-ended.ts).
import { afterEach, describe, expect, it, vi } from "vitest";
import { API_FAILED_MESSAGE, API_UNREACHABLE_MESSAGE } from "@/lib/api-messages";
import { opsApi } from "./api";

function stubPage(pathname: string) {
  const assign = vi.fn();
  vi.stubGlobal("location", { pathname, search: "", assign, href: `http://localhost${pathname}` });
  return assign;
}

function stubRefusal(status: number, code: string) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code, message: "nope" } }), { status })));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the Platform Console's request helper", () => {
  it("goes to sign-in when the API says the session is over, and still rejects", async () => {
    const assign = stubPage("/ops/tenants");
    stubRefusal(401, "session_revoked");
    await expect(opsApi("tenants")).rejects.toThrow("This session has ended");
    expect(assign).toHaveBeenCalledWith("/ops/login?next=%2Fops%2Ftenants&expired=1");
  });

  it("goes to sign-in when an expired cookie got the request redirected to the sign-in page, instead of reading it as an empty answer", async () => {
    const assign = stubPage("/ops/tenants");
    // What fetch hands back after following src/proxy.ts's redirect: the sign-in page's HTML, 200.
    const html = { ok: true, status: 200, redirected: true, url: "http://localhost/ops/login?next=%2Fapi", json: () => Promise.reject(new SyntaxError("not JSON")) };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(html));
    await expect(opsApi("tenants")).rejects.toThrow("This session has ended");
    expect(assign).toHaveBeenCalledWith("/ops/login?next=%2Fops%2Ftenants&expired=1");
  });

  // restiq-web#517: failures with no backend message read in plain words.
  it("says the server could not be reached when the request never gets an answer", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(opsApi("tenants")).rejects.toMatchObject({ message: API_UNREACHABLE_MESSAGE, status: 0 });
  });

  it("says something went wrong on our side when a failed answer carries no message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>Bad Gateway</html>", { status: 502 })));
    await expect(opsApi("tenants")).rejects.toMatchObject({ message: API_FAILED_MESSAGE, status: 502 });
  });
});
