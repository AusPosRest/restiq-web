import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

// Next evaluates this file before it loads .env, so load it here. Built into Node.
try {
  process.loadEnvFile(".env.local");
} catch {
  // no .env.local in CI or on Vercel - the platform supplies the variables
}

// The dev server is reached through Caddy under a real domain, not localhost.
const devOrigins = (process.env.DEV_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

// restiq-web#608: `pnpm build:app` (scripts/build-app.mjs) builds the till, kitchen display and
// device screens as a static folder for the Android app. Pages become folders (trailingSlash) so
// any static host - or the app's own asset loader - finds /pos/login/index.html.
const appBuild = process.env.NEXT_PUBLIC_DIRECT_API === "1";

// restiq-web#608: these screens used to take their id from the path. A till open on the old
// address when a release lands (or a saved link) is sent to the new one.
const movedPages = [
  // Not "settle"/"refund": those are now pages of their own under /pos/orders.
  { source: "/pos/orders/:orderId((?!settle$|refund$)[^/]+)", destination: "/pos/orders?orderId=:orderId" },
  { source: "/pos/orders/:orderId/settle", destination: "/pos/orders/settle?orderId=:orderId" },
  { source: "/pos/orders/:orderId/refund", destination: "/pos/orders/refund?orderId=:orderId" },
  { source: "/pos/bills/:billId/invoice", destination: "/pos/bills/invoice?billId=:billId" },
  { source: "/kds/station/:stationId", destination: "/kds/station?stationId=:stationId" },
].map((moved) => ({ ...moved, permanent: false }));

const nextConfig: NextConfig = {
  allowedDevOrigins: devOrigins,

  // Stops Next writing AGENTS.md and CLAUDE.md into the repo on every dev run.
  agentRules: false,

  // restiq-web#304: the Windows hub till runs a standalone build pointed at
  // its own local POS service via RESTIQ_API_URL, set at start - not build.
  // Opt-in so plain `next build` is unchanged; OpenNext forces standalone on its own.
  ...(process.env.RESTIQ_STANDALONE === "1" && { output: "standalone" as const }),

  // A static export has no server to redirect with, and nothing in the field has its old addresses.
  ...(appBuild ? { output: "export" as const, trailingSlash: true } : { redirects: async () => movedPages }),
};

export default nextConfig;

// Gives `next dev` the Cloudflare bindings (getCloudflareContext) - OpenNext setup.
initOpenNextCloudflareForDev();
