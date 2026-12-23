// restiq-web#608: `pnpm build:app` - the app build. A static export of only the till (/pos), the
// kitchen display (/kds) and device enrolment (/device), which calls the API directly
// (NEXT_PUBLIC_DIRECT_API=1) and is bundled inside the Android app. Result: out-app/.
//
// `output: "export"` cannot build the whole site: the route handlers, src/proxy.ts, the icon and
// manifest routes and the other surfaces all need a server. So this makes a pruned copy of the
// project in .app-build/ holding only what the three surfaces use, and builds that. The copy's
// source is the same files - nothing is rewritten on the way.
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const work = path.join(root, ".app-build");
const out = path.join(root, "out-app");

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "";
if (!/^https?:\/\/[^/\s]+/.test(apiUrl)) {
  console.error(
    "build:app needs NEXT_PUBLIC_API_URL, the API the app will call (it is built into the bundle).\n" +
      "For a release run `pnpm build:app:release`. Otherwise: NEXT_PUBLIC_API_URL=http://127.0.0.1:8180 pnpm build:app",
  );
  process.exit(1);
}

// Route handlers and tests stay behind; everything else in a copied folder comes along.
const keep = (source) => !/(^|\/)route\.ts$|\.test\.tsx?$/.test(source);
const copy = (relative) => cpSync(path.join(root, relative), path.join(work, relative), { recursive: true, filter: keep });

rmSync(work, { recursive: true, force: true });
mkdirSync(work);
for (const file of ["package.json", "tsconfig.json", "next.config.ts", "postcss.config.mjs"]) copy(file);
// The root layout and what it imports, then the three surfaces and the shared code they use.
for (const file of ["layout.tsx", "globals.css", "favicon.ico", "brand-icon.tsx", "install-banner.tsx", "install-state.ts"]) copy(`src/app/${file}`);
for (const folder of ["src/app/pos", "src/app/kds", "src/app/device", "src/components", "src/lib"]) copy(folder);
writeFileSync(path.join(work, "src/app/page.tsx"), 'export { AppStart as default } from "./device/app-start";\n');
symlinkSync(path.join(root, "node_modules"), path.join(work, "node_modules"), "dir");

try {
  execFileSync(path.join(root, "node_modules/.bin/next"), ["build"], {
    cwd: work,
    stdio: "inherit",
    env: { ...process.env, NEXT_PUBLIC_DIRECT_API: "1" },
  });
} catch {
  // Next has already printed why. The copy stays in .app-build/ to look at; the next run replaces it.
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
renameSync(path.join(work, "out"), out);
rmSync(work, { recursive: true, force: true });
console.log(`\nApp build ready in out-app/ (API: ${apiUrl})`);
