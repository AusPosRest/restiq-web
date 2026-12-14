import { ArrowLeft } from "lucide-react";
import Link from "next/link";

// restiq-web#557: the go-live checklist links its steps with ?from=setup; this is the way back
// (same look as the menu import page's back link). Renders nothing without it.
export function BackToSetupLink({ from }: Readonly<{ from?: string }>) {
  if (from !== "setup") return null;
  return (
    <Link
      href="/admin/onboarding"
      data-testid="back-to-setup-link"
      className="mb-6 inline-flex min-h-11 w-fit items-center gap-1.5 text-sm font-medium text-primary underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-0"
    >
      <ArrowLeft className="size-4" aria-hidden="true" /> Back to setup
    </Link>
  );
}
