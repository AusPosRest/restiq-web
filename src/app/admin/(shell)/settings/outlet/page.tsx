import { OutletDetailsEditor } from "../outlet-details-editor";
import { BackToSetupLink } from "../../back-to-setup-link";

export default async function AdminSettingsOutletPage({ searchParams }: Readonly<{ searchParams: Promise<{ from?: string }> }>) {
  const { from } = await searchParams;
  return (
    <>
      <BackToSetupLink from={from} />
      <OutletDetailsEditor />
    </>
  );
}
