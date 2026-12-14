"use client";

// restiq-web#557: an owner who left setup half-done lands here on sign-in; point them back
// to the checklist until the restaurant is live (same test the checklist itself uses).
import Link from "next/link";
import { countComplete, type ChecklistState } from "../../checklist-state";
import { useAdminLoad } from "../use-admin-load";

export function SetupBanner() {
  const { data } = useAdminLoad<ChecklistState>("checklist");
  if (!data || !Array.isArray(data.steps) || data.tenantStatus === "active") return null;
  return (
    <div role="status" data-testid="dashboard-setup-banner" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/10 px-4 py-2.5 text-sm">
      <span>
        Finish setting up ({countComplete(data.steps)} of {data.steps.length} done)
      </span>
      <Link href="/admin/onboarding" data-testid="dashboard-setup-banner-link" className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline md:min-h-0">
        Continue setup
      </Link>
    </div>
  );
}
