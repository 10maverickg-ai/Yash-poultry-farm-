import { getFarm } from "@/lib/farmRequest";
import { ChooseFarm } from "@/components/ChooseFarm";
import { listFlocks } from "@/lib/flocks";
import { RenumberForm } from "@/components/RenumberForm";

export const dynamic = "force-dynamic";

export const metadata = { title: "Renumber flocks" };

export default async function RenumberPage() {
  const farm = await getFarm();
  if (!farm) return <ChooseFarm title={metadata.title} back="/flocks/renumber" />;
  const active = (await listFlocks(farm)).filter((f) => f.status === "active");

  return (
    <>
      <h1>Renumbering event</h1>
      <p className="muted">
        Use this when labels shift — typically after the oldest flock is
        depleted and all younger flocks move down one number. Old production
        entries keep pointing at the right flock via the label history; from
        the effective date, each label refers to its newly assigned flock.
      </p>

      {active.length === 0 ? (
        <p className="card muted">No active flocks to renumber.</p>
      ) : (
        <RenumberForm
          rows={active.map((f) => ({
            flockId: f.flock_internal_id,
            label: f.display_label,
            placed: f.placement_date,
          }))}
        />
      )}
    </>
  );
}
