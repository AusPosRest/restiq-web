import { Staff } from "./staff";
import { BackToSetupLink } from "../back-to-setup-link";

export default async function AdminStaffPage({ searchParams }: Readonly<{ searchParams: Promise<{ from?: string }> }>) {
  const { from } = await searchParams;
  return (
    <>
      <BackToSetupLink from={from} />
      <Staff />
    </>
  );
}
