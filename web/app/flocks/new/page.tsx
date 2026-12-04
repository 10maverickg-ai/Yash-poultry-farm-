import { getFarm } from "@/lib/farmRequest";
import { ChooseFarm } from "@/components/ChooseFarm";
import { listSheds } from "@/lib/flocks";
import { FlockNewForm } from "@/components/FlockNewForm";

export const dynamic = "force-dynamic";

export const metadata = { title: "New flock" };

export default async function NewFlockPage() {
  const farm = await getFarm();
  if (!farm) return <ChooseFarm title={metadata.title} back="/flocks/new" />;
  const sheds = await listSheds(farm);

  return (
    <>
      <h1>New flock</h1>
      <FlockNewForm shedCodes={sheds.map((s) => s.shed_code)} />
    </>
  );
}
