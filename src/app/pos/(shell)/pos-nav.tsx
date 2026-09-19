"use client";

// One nav shell for every (shell) screen (restiq-web#268): a vertical rail on
// md+ (icon over label), a fixed bottom tab bar below md - same items either
// way, active item highlighted via usePathname (mirrors admin's sidebar-nav).
import { ClipboardList, LayoutGrid, MonitorSmartphone, Receipt, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const navItems = [
  { key: "floor", href: "/pos/table-map", label: "Floor", icon: LayoutGrid },
  { key: "counter", href: "/pos/counter", label: "Counter", icon: Receipt },
  { key: "orders", href: "/pos/open-orders", label: "Orders", icon: ClipboardList },
  { key: "shift", href: "/pos/shift", label: "Shift", icon: Wallet },
  { key: "status", href: "/pos/status", label: "Status", icon: MonitorSmartphone },
];

export function PosNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="POS sections" className="print:hidden">
      {/* md+: vertical rail */}
      <div className="hidden h-full w-16 shrink-0 flex-col items-center gap-1 border-r border-border/40 bg-card py-3 md:flex lg:w-20">
        {navItems.map((item) => (
          <PosNavLink key={item.key} item={item} active={pathname.startsWith(item.href)} className="flex-col gap-1 py-2 text-[10px] lg:text-[11px]" />
        ))}
      </div>

      {/* below md: fixed bottom tab bar */}
      <div className="fixed inset-x-0 bottom-0 z-10 flex border-t border-border/40 bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
        {navItems.map((item) => (
          <PosNavLink key={item.key} item={item} active={pathname.startsWith(item.href)} className="flex-1 flex-col gap-0.5 py-1.5 text-[10px]" />
        ))}
      </div>
    </nav>
  );
}

function PosNavLink({
  item,
  active,
  className,
}: Readonly<{ item: (typeof navItems)[number]; active: boolean; className: string }>) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      data-testid={`pos-nav-${item.key}`}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-11 min-w-11 items-center justify-center rounded-lg font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${className} ${
        active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground"
      }`}
    >
      <Icon className="size-5" aria-hidden="true" />
      {item.label}
    </Link>
  );
}
