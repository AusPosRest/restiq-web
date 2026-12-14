// Screen and hook tests check what the app does with one answer from the server. The read retry
// (restiq-web#486) would swallow a single mocked failure, so it is switched off here; its own rules,
// and that the request helpers use it, are covered in src/lib/fetch-retry.test.ts.
import { vi } from "vitest";

vi.mock("@/lib/fetch-retry", () => ({
  fetchRetry: (...args: Parameters<typeof fetch>) => fetch(...args),
}));
