// Shared pieces of the five-state pattern (EXPERIENCE.md): skeletons that
// match content geometry and the inline load-error panel with retry. Mirrors
// /admin's data-states.tsx, restyled to the pos realm's status-alert token
// (DESIGN.md's red = alert/void/overdue).
import { AlertTriangle, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { showingSavedMessage } from "@/lib/api-messages";

export function Skeleton({ className, ...props }: Readonly<React.ComponentProps<"div">>) {
  return <div aria-hidden="true" {...props} className={`animate-pulse rounded-md bg-accent ${className ?? ""}`} />;
}

export function LoadErrorPanel({
  message,
  onRetry,
  testId,
}: Readonly<{ message: string; onRetry: () => void; testId: string }>) {
  return (
    <div
      data-testid={testId}
      role="alert"
      className="flex flex-col items-center gap-3 rounded-lg border border-status-alert/40 bg-card px-6 py-10 text-center"
    >
      <AlertTriangle className="size-6 text-status-alert" aria-hidden="true" />
      <p className="text-sm text-muted-foreground">{message}</p>
      <Button variant="secondary" size="sm" data-testid={`${testId}-retry`} onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

/** restiq-web#610: the line above saved data, with the time it was loaded. Nothing while the screen is live. */
export function SavedDataNotice({ savedAt }: Readonly<{ savedAt: number | null }>) {
  if (savedAt === null) return null;
  return (
    <p role="status" data-testid="pos-saved-data-notice" className="flex items-center gap-2 bg-status-alert/15 px-4 py-2 text-sm font-medium text-foreground sm:px-6">
      <WifiOff className="size-4 shrink-0 text-status-alert" aria-hidden="true" />
      {showingSavedMessage(savedAt)}
    </p>
  );
}
