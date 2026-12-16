"use client";

// restiq-web#608: the app build's start page ("/"). The hosted site's own "/" is the marketing
// page, which the app does not carry - scripts/build-app.mjs writes a page.tsx that renders this.
// A set-up till goes to the POS (the session guard asks for a PIN first), a set-up kitchen display
// to the KDS, and a device that was never enrolled to the enrolment screen.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getTerminalBinding } from "../pos/terminal-binding";
import { readStoredDevice } from "./device-state";

export function appStartPath(): string {
  if (!getTerminalBinding()) return "/device";
  return readStoredDevice()?.type === "kds" ? "/kds" : "/pos";
}

export function AppStart() {
  const router = useRouter();
  useEffect(() => {
    router.replace(appStartPath());
  }, [router]);
  return null;
}
