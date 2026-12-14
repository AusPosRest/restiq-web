// Public account deletion page (issue #604). Static server component, no auth,
// no client JS. The proxy matcher only covers /ops /admin /pos /kds /qr, so this
// path is reachable on tenant subdomains too.
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Delete your account · NiftyPOS",
  description: "How to ask NiftyPOS to delete your account and its data.",
};

const EMAIL = "info@niftypos.com.au";

const H2 = "mt-10 text-xl font-semibold text-white";
const UL = "mt-3 list-disc space-y-2 pl-5";
const LINK = "text-amber-400 underline underline-offset-2";

export default function DeleteAccountPage() {
  return (
    <div className="flex-1 bg-[#131315] text-stone-300 antialiased">
      <header className="border-b border-white/10">
        <div className="mx-auto flex h-16 max-w-3xl items-center px-4 sm:px-6">
          <Link href="/" data-testid="delete-account-home" className="rounded-md text-lg font-extrabold tracking-tight text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
            NiftyPOS
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-12 text-base leading-relaxed sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Delete your NiftyPOS account</h1>
        <p className="mt-3">
          This page explains how to ask NiftyPOS (the NiftyPOS Restaurant POS app and niftypos.com.au) to delete an account and its data.
        </p>

        <section aria-labelledby="how">
          <h2 id="how" className={H2}>How to ask</h2>
          <ul className={UL}>
            <li>
              Owners: email{" "}
              <a href={`mailto:${EMAIL}`} data-testid="delete-account-email" className={LINK}>{EMAIL}</a>{" "}
              from the email address on the account. Include the restaurant name and the words &quot;Delete my account&quot;.
            </li>
            <li>
              Staff who sign in with a PIN have no email on file. Ask your restaurant owner or manager, who can remove you in the owner console. Or email us and name the restaurant.
            </li>
            <li>
              Guests who ordered by QR code or kiosk have no account. Email us with the restaurant, date and table to ask for the name on the order to be removed.
            </li>
          </ul>
        </section>

        <section aria-labelledby="delete">
          <h2 id="delete" className={H2}>What we delete</h2>
          <ul className={UL}>
            <li>The owner or staff account: name, email, phone number if given, and PIN hash.</li>
            <li>When an owner closes the whole restaurant account: menus, photos, devices and staff records.</li>
          </ul>
        </section>

        <section aria-labelledby="keep">
          <h2 id="keep" className={H2}>What we keep</h2>
          <p className="mt-3">
            Bills, tax invoices, refunds and shift reports that tax law requires the restaurant to keep, and the audit records tied to them. We keep these for the legally required period, then delete or de-identify them.
          </p>
          <p className="mt-3">NiftyPOS never stores card details. Stripe handles them.</p>
        </section>

        <section aria-labelledby="time">
          <h2 id="time" className={H2}>How long it takes</h2>
          <p className="mt-3">We confirm your request by email and complete it within 30 days.</p>
        </section>

        <p className="mt-10">
          Read our{" "}
          <Link href="/privacy" data-testid="delete-account-privacy" className={LINK}>privacy policy</Link>.
        </p>
      </main>
    </div>
  );
}
