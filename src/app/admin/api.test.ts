// restiq-web#371: the owner console's request helper sends an ended session to sign-in (see src/lib/session-ended.ts).
import { afterEach, describe, expect, it, vi } from "vitest";
import { ADMIN_API_FAILED_MESSAGE, ADMIN_API_UNREACHABLE_MESSAGE, AdminApiError, adminApi } from "./api";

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

describe("the owner console's request helper", () => {
  it("goes to sign-in when the API says the session is over, and still rejects", async () => {
    const assign = stubPage("/admin/staff");
    stubRefusal(401, "session_revoked");
    await expect(adminApi("staff")).rejects.toThrow("This session has ended");
    expect(assign).toHaveBeenCalledWith("/admin/login?next=%2Fadmin%2Fstaff&expired=1");
  });

  it("goes to sign-in when an expired cookie got the request redirected to the sign-in page, instead of reading it as an empty answer", async () => {
    const assign = stubPage("/admin/staff");
    // What fetch hands back after following src/proxy.ts's redirect: the sign-in page's HTML, 200.
    const html = { ok: true, status: 200, redirected: true, url: "http://localhost/admin/login?next=%2Fapi", json: () => Promise.reject(new SyntaxError("not JSON")) };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(html));
    await expect(adminApi("staff")).rejects.toThrow("This session has ended");
    expect(assign).toHaveBeenCalledWith("/admin/login?next=%2Fadmin%2Fstaff&expired=1");
  });

  // restiq-web#502: failures with no backend message read in plain words.
  it("says the server could not be reached when the request never gets an answer", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const error = await adminApi("outlets").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AdminApiError);
    expect(error).toMatchObject({ message: ADMIN_API_UNREACHABLE_MESSAGE, status: 0 });
    expect(ADMIN_API_UNREACHABLE_MESSAGE).toBe("Couldn't reach the server. Check your internet connection and try again.");
  });

  it("says something went wrong on our side when a failed answer carries no message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>Bad Gateway</html>", { status: 502 })));
    const error = await adminApi("outlets").catch((e: unknown) => e);
    expect(error).toMatchObject({ message: ADMIN_API_FAILED_MESSAGE, status: 502 });
    expect(ADMIN_API_FAILED_MESSAGE).toBe("Something went wrong on our side. Please try again.");
  });

  it("passes the backend's own message through unchanged", async () => {
    stubRefusal(400, "validation_error");
    await expect(adminApi("outlets")).rejects.toMatchObject({ message: "nope", status: 400, code: "validation_error" });
  });
});
