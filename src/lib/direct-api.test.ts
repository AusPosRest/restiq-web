// restiq-web#608: one codebase, two builds - the switch between them.
import { afterEach, describe, expect, it, vi } from "vitest";
import { withoutTrailingSlash } from "./direct-api";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

/** The flag and the API address are read once, when the module loads - as Next inlines them at build time. */
async function load(env: Record<string, string>) {
  vi.resetModules();
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  return import("./direct-api");
}

describe("direct-api", () => {
  it("is the hosted build unless NEXT_PUBLIC_DIRECT_API is exactly 1: requests go to this site's own routes", async () => {
    for (const flag of ["", "0", "true"]) {
      const hosted = await load({ NEXT_PUBLIC_DIRECT_API: flag, NEXT_PUBLIC_API_URL: "https://api.example.test" });
      expect(hosted.DIRECT_API).toBe(false);
      expect(hosted.apiEndpoint("/pos/api/menu", "/pos/v1/menu")).toBe("/pos/api/menu");
    }
  });

  it("is the app build with NEXT_PUBLIC_DIRECT_API=1: requests go to the API itself", async () => {
    const direct = await load({ NEXT_PUBLIC_DIRECT_API: "1", NEXT_PUBLIC_API_URL: "https://api.example.test/" });
    expect(direct.DIRECT_API).toBe(true);
    // One slash between the origin and the path, however the address was written.
    expect(direct.apiEndpoint("/kds/api/tickets/t1/bump", "/kitchen/v1/tickets/t1/bump")).toBe("https://api.example.test/kitchen/v1/tickets/t1/bump");
  });

  it("compares the app build's folder paths without their last slash", () => {
    expect(withoutTrailingSlash("/pos/login/")).toBe("/pos/login");
    expect(withoutTrailingSlash("/pos/login")).toBe("/pos/login");
    expect(withoutTrailingSlash("/")).toBe("/");
  });
});
