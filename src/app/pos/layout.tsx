import type { Metadata } from "next";
import { Hanken_Grotesk, Inter, Public_Sans } from "next/font/google";
import { cookies } from "next/headers";
import { DIRECT_API } from "@/lib/direct-api";
import { parsePosStaffDisplay, POS_STAFF_COOKIE } from "@/lib/pos-session";
import { DeviceHeartbeat } from "./device-heartbeat";
import { HubStatusProvider } from "./hub-status";
import { PosSessionProvider } from "./pos-session";

const hankenGrotesk = Hanken_Grotesk({
  variable: "--font-hanken-grotesk",
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const publicSans = Public_Sans({
  variable: "--font-public-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "NiftyPOS",
  description: "Cashier and waiter POS - PIN login, shift clock, table map, order taking, and settlement",
  robots: { index: false, follow: false },
};

// POS's own theme wraps everything under /pos (SPEC's AD-13, a fourth
// disjoint realm alongside /ops and /admin) - mirrors admin/layout.tsx. PIN
// login and the post-login shift-bar shell (story 1/#38) live under
// src/app/pos/login and src/app/pos/(shell); table-map and every screen
// after it live in their own route folders since this realm has no shared
// sidebar chrome (EXPERIENCE.md: tablet-width, top-bar-per-screen, not a desk
// console sidebar).
//
// restiq-web#608: reads the pos_staff cookie once, here, for every screen below (they used to read
// it one by one) and hands it down through PosSessionProvider. restiq-backend has no
// `/pos/v1/auth/me`, so the cookie - exactly what the sign-in response said - is still the
// reload-safe source. The app build has no server and no cookie: its provider reads storage instead.
export default async function PosLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const display = DIRECT_API ? null : parsePosStaffDisplay((await cookies()).get(POS_STAFF_COOKIE)?.value);

  return (
    <div
      className={`${hankenGrotesk.variable} ${inter.variable} ${publicSans.variable} pos-theme flex min-h-screen flex-1 flex-col bg-background text-foreground antialiased`}
    >
      <DeviceHeartbeat />
      <PosSessionProvider initial={display}>
        <HubStatusProvider>{children}</HubStatusProvider>
      </PosSessionProvider>
    </div>
  );
}
