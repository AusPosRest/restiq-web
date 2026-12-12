"use client";

// Branding / Capabilities tab strip (T10 render). Same active-link idiom as
// the shell's own SidebarNav (Link + usePathname), not a new tab primitive -
// this is two destinations, not a generic tabs component the app needs
// elsewhere yet.
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { hasUnsavedChanges, useConfirmLeave } from "../unsaved-changes";

const TABS = [
  { href: "/admin/settings/outlet", label: "Outlet", testId: "settings-tab-outlet" },
  { href: "/admin/settings/branding", label: "Branding", testId: "settings-tab-branding" },
  { href: "/admin/settings/tax-registration", label: "Tax Registration", testId: "settings-tab-tax-registration" },
  { href: "/admin/settings/capabilities", label: "Capabilities", testId: "settings-tab-capabilities" },
  { href: "/admin/settings/card-readers", label: "Card readers", testId: "settings-tab-card-readers" },
  { href: "/admin/settings/agreement", label: "Agreement", testId: "settings-tab-agreement" },
];

export function SettingsTabs() {
  const pathname = usePathname();
  const router = useRouter();
  // Issue #543: a tab switch with an unsaved form asks before leaving.
  const { guard, dialog } = useConfirmLeave();
  return (
    <>
      <nav aria-label="Settings sections" className="flex gap-6 overflow-x-auto border-b border-border/40">
        {TABS.map(({ href, label, testId }) => {
          const active = pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              data-testid={testId}
              aria-current={active ? "page" : undefined}
              onClick={(event) => {
                if (active || !hasUnsavedChanges()) return;
                event.preventDefault();
                guard(() => router.push(href));
              }}
              className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-1 pb-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </Link>
          );
        })}
      </nav>
      {dialog}
    </>
  );
}
