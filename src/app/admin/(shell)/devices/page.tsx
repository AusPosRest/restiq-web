import { Devices } from "./devices";
import { BackToSetupLink } from "../back-to-setup-link";

export default async function AdminDevicesPage({ searchParams }: Readonly<{ searchParams: Promise<{ from?: string }> }>) {
  const { from } = await searchParams;
  return (
    <>
      <BackToSetupLink from={from} />
      <Devices />
    </>
  );
}
