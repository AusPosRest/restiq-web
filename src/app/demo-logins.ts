// Demo staff PIN logins shown on the landing page. PINs are bcrypt-hashed
// server-side and can never be fetched back from the API once issued, so
// this manifest - not the backend - is the source of truth for what a
// tester can type into /pos/login.
export interface DemoStaffLogin {
  tenant: string;
  name: string;
  role: string;
  pin: string;
  email?: string;
}

// ponytail: local live stack only (DB restiq_walkthrough) - the repo copy lists the Bay Leaf seed.
export const DEMO_STAFF: DemoStaffLogin[] = [
  { tenant: "Spice Garden Hospitality", name: "Asha Rao", role: "Cashier", pin: "0354" },
];

// The owner console login shown on /demo. Like DEMO_STAFF, shown only while its tenant is in Test mode (PE-30).
export const DEMO_OWNER = { tenant: "Bay Leaf Kitchens", email: "anita@bayleaf.example", password: "BayLeaf#2026Demo" };
