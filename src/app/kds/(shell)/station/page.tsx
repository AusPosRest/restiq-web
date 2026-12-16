"use client";

// restiq-web#608: was station/[stationId]/page.tsx. The station rides in the query string
// (/kds/station?stationId=...) so the app build can be a static export - there is no page per
// station to write to disk. next.config.ts redirects the old address in the hosted build.
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { StationQueueScreen } from "./station-queue-screen";

function Station() {
  return <StationQueueScreen stationId={useSearchParams().get("stationId") ?? ""} />;
}

export default function KdsStationPage() {
  return (
    <Suspense>
      <Station />
    </Suspense>
  );
}
