import Link from "next/link";
import { getFarmChoice } from "@/lib/farmRequest";
import { CHOOSE_FARM_FIRST, FARMS, farmsOf, type FarmCode } from "@/lib/farm";
import { FarmTag } from "@/components/FarmTag";
import { loadPlanBatches, type PlanBatch } from "@/lib/medicines/planStore";
import { dayOfAge, shortDate } from "@/lib/medicines/checklist";
import { todayIST } from "@/lib/weather/openMeteo";
import { n0 } from "@/lib/format";

// V23 B (owner, 4 Dec 2026): Meds is two things only, with big buttons and one idea per screen.
//   1. The chick vaccination plan: one big button per chick batch in the chick or grower stage, opening its checklist.
//   2. "Booster / top dressing given": one short form.
// Everything the screen had before (the searchable list, the group buttons, the per-flock booster cards, the month register,
// the Excel import) is kept, unchanged, under the small "Older medicine tools" link at the bottom. Nothing was deleted.
export const metadata = { title: "Meds" };
export const dynamic = "force-dynamic";

function ageWords(b: PlanBatch, today: string): string {
  const age = dayOfAge(b.arrival, today);
  if (age < 1) return age === 0 ? "arrives tomorrow" : `arrives in ${1 - age} days`;
  return `day ${age}`;
}

function BatchButton({ b, today, showFarm }: { b: PlanBatch; today: string; showFarm: boolean }) {
  const c = b.counts;
  return (
    <Link href={`/medicines/plan/${b.id}`} className={`md-batch${c.overdue ? " md-batch-red" : c.due ? " md-batch-amber" : ""}`}>
      <span className="md-batch-title">
        {showFarm && <FarmTag farm={b.farm} />}
        Chicks batch {shortDate(b.arrival, today)} · {ageWords(b, today)} · {c.done} of {c.total} done
      </span>
      <span className="md-batch-sub">
        {n0(b.count)} chicks{b.flockLabel ? ` · now ${b.flockLabel}` : ""}
      </span>
      {(c.overdue > 0 || c.due > 0 || c.notRecorded > 0 || c.notGiven > 0) && (
        <span className="md-batch-chips">
          {c.overdue > 0 && <span className="ck-pill ck-pill-overdue">{c.overdue} overdue</span>}
          {c.due > 0 && <span className="ck-pill ck-pill-due">{c.due} due now</span>}
          {c.notRecorded > 0 && <span className="ck-pill ck-pill-not_recorded">{c.notRecorded} not recorded</span>}
          {c.notGiven > 0 && <span className="ck-pill ck-pill-not_given">{c.notGiven} not given</span>}
        </span>
      )}
    </Link>
  );
}

export default async function MedsPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const choice = await getFarmChoice();
  const farms: FarmCode[] = farmsOf(choice);
  const both = farms.length > 1;
  const all = (await searchParams).all === "1";
  const today = todayIST();
  const lists = await Promise.all(farms.map(async (f) => ({ farm: f, ...(await loadPlanBatches(f, today, all)) })));

  return (
    <>
      <h1>Meds</h1>
      {both && (
        <p className="flag-banner" role="status">
          <b>{CHOOSE_FARM_FIRST}</b> (at the top) to record a vaccine or a booster. &ldquo;Both&rdquo; only shows the two farms&apos; chick batches.
        </p>
      )}

      <section className="card stack" aria-labelledby="md-plan-h">
        <h2 id="md-plan-h" style={{ margin: 0 }}>Chick vaccination plan</h2>
        <p className="muted" style={{ margin: 0 }}>Tap a batch to see its vaccines in date order and tick them off.</p>
        {lists.map((l) => (
          <div key={l.farm} className="stack" style={{ gap: "0.6rem" }}>
            {both && <h3 style={{ margin: "0.4rem 0 0" }}><FarmTag farm={l.farm} /> {FARMS[l.farm].name}</h3>}
            {l.batches.length === 0 && (
              <p className="muted" style={{ margin: 0 }}>
                No chick batch is in the chick or grower stage on {FARMS[l.farm].short}. A new batch is added under <Link href="/flocks/batches">Flocks → Chick batches</Link>.
              </p>
            )}
            {l.batches.map((b) => (
              <BatchButton key={b.id} b={b} today={today} showFarm={both} />
            ))}
            {!all && l.hidden > 0 && (
              <p className="muted" style={{ margin: 0 }}>
                <Link href="/medicines?all=1">Show older batches too ({l.hidden})</Link>
              </p>
            )}
          </div>
        ))}
        {all && (
          <p className="muted" style={{ margin: 0 }}>
            <Link href="/medicines">Show only chicks and growers</Link>
          </p>
        )}
      </section>

      <section className="card stack" aria-labelledby="md-booster-h">
        <h2 id="md-booster-h" style={{ margin: 0 }}>Booster or top dressing</h2>
        <Link href="/medicines/booster" className="btn md-big-link">Booster / top dressing given</Link>
        <p className="muted" style={{ margin: 0 }}>What was given, to which flocks, and the date. The last 10 are listed there, with Edit.</p>
      </section>

      <p className="md-older muted">
        <Link href="/medicines/older">Older medicine tools</Link>
      </p>
    </>
  );
}
