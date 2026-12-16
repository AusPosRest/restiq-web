"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { posLandingPath } from "@/lib/pos-session";
import { usePosSession } from "../pos-session";

// Landing destination after PIN login (and the default `next`). The signed-in
// outlet's type picks the screen: counter-service outlets get /pos/counter,
// everything else (and older backends with no type) the table map.
// restiq-web#608: done in the browser, so the same page works in the app build (no server to redirect).
export default function PosHomePage() {
  const router = useRouter();
  const target = posLandingPath(usePosSession()?.outlet.type);
  useEffect(() => {
    router.replace(target);
  }, [router, target]);
  return null;
}
