// restiq-web#517: the guest request helper's failures with no backend message read in plain words.
import { afterEach, describe, expect, it, vi } from "vitest";
import { API_FAILED_MESSAGE, API_UNREACHABLE_MESSAGE } from "@/lib/api-messages";
import { guestApi } from "./api-client";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the guest request helper", () => {
  it("says the server could not be reached when the request never gets an answer", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(guestApi("menu")).rejects.toMatchObject({ message: API_UNREACHABLE_MESSAGE, status: 0 });
  });

  it("says something went wrong on our side when a failed answer carries no message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>Bad Gateway</html>", { status: 502 })));
    await expect(guestApi("menu")).rejects.toMatchObject({ message: API_FAILED_MESSAGE, status: 502 });
  });

  it("passes the backend's own message through unchanged", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "validation_error", message: "nope" } }), { status: 400 })));
    await expect(guestApi("menu")).rejects.toMatchObject({ message: "nope", status: 400, code: "validation_error" });
  });
});
