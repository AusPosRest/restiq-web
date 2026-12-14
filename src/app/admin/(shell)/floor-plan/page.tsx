import { FloorPlan } from "./floor-plan";
import { BackToSetupLink } from "../back-to-setup-link";

export default async function AdminFloorPlanPage({ searchParams }: Readonly<{ searchParams: Promise<{ from?: string }> }>) {
  const { from } = await searchParams;
  return (
    <>
      <BackToSetupLink from={from} />
      <FloorPlan />
    </>
  );
}
