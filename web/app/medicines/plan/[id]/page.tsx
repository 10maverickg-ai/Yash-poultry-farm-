import Link from "next/link";
import { notFound } from "next/navigation";
import { getFarmChoice } from "@/lib/farmRequest";
import { CHOOSE_FARM_FIRST, FARMS } from "@/lib/farm";
import { chooseFarm } from "@/app/farm-actions";
import { FarmTag } from "@/components/FarmTag";
import { ChickChecklist } from "@/components/ChickChecklist";
import { loadPlanBatch } from "@/lib/medicines/planStore";
import { dayOfAge, shortDate } from "@/lib/medicines/checklist";
import { todayIST } from "@/lib/weather/openMeteo";
import { dmy, n0 } from "@/lib/format";

// V23 B1: one chick batch's vaccination plan as a checklist (the owner's own plan, migration 0051: nothing invented).
// Recording is for the batch's own farm only: in "Both", or with the other farm chosen, the page is look-only and says why.
export const metadata = { title: "Chick vaccination plan" };
export const dynamic = "force-dynamic";

export default async function PlanBatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  const today = todayIST();
  const [choice, b] = await Promise.all([getFarmChoice(), loadPlanBatch(Number(id), today)]);
  if (!b) notFound();
  const canWrite = choice === b.farm;
  const c = b.counts;
  const age = dayOfAge(b.arrival, today);
  const lastDay = b.steps.reduce((m, s) => Math.max(m, s.dayTo ?? s.dayFrom), 0);

  return (
    <>
      <p className="md-back"><Link href="/medicines">← Meds</Link></p>
      <h1 className="md-plan-h1">
        <FarmTag farm={b.farm} />
        Chicks batch {shortDate(b.arrival, today)}
      </h1>
      <p className="md-plan-facts">
        {age >= 1 ? <>Day <b>{age}</b> today</> : <>Arrives {dmy(b.arrival)}</>} · {n0(b.count)} chicks · arrived {dmy(b.arrival)}
        {b.flockLabel ? <> · now {b.flockLabel}</> : null}
        <br />
        <b>{c.done} of {c.total} done</b>
        {c.overdue > 0 && <> · <span className="ck-pill ck-pill-overdue">{c.overdue} overdue</span></>}
        {c.due > 0 && <> · <span className="ck-pill ck-pill-due">{c.due} due now</span></>}
        {c.notRecorded > 0 && <> · <span className="ck-pill ck-pill-not_recorded">{c.notRecorded} not recorded</span></>}
      </p>

      {!canWrite && (
        <div className="flag-banner md-lookonly" role="status">
          {choice === "ALL" ? (
            <p style={{ margin: 0 }}><b>{CHOOSE_FARM_FIRST}</b> to record a step. This batch is on {FARMS[b.farm].name}: you can look, but not change it, while &ldquo;Both&rdquo; is chosen.</p>
          ) : (
            <p style={{ margin: 0 }}>This batch is on <b>{FARMS[b.farm].name}</b>, and {FARMS[choice].name} is chosen. Look only.</p>
          )}
          <form action={chooseFarm} className="choose-farm-buttons" style={{ marginTop: "0.6rem" }}>
            <input type="hidden" name="back" value={`/medicines/plan/${b.id}`} />
            <button type="submit" name="farm" value={b.farm} style={{ background: FARMS[b.farm].colour, borderColor: FARMS[b.farm].colour }}>
              Switch to {FARMS[b.farm].short} to record
            </button>
          </form>
        </div>
      )}

      <ChickChecklist batchId={b.id} steps={b.steps} today={today} canWrite={canWrite} />

      <p className="muted an-tiny md-plan-note">
        Dates count from the arrival day (day 1 = {dmy(b.arrival)}). The plan is {FARMS[FARMS[b.farm].vaccinePlanFrom].name}&apos;s own list
        ({b.steps.length} steps, day 1 to day {lastDay}). Green = done · amber = due now (from 3 days before to 3 days after) · red = overdue
        (4 to 7 days late) · grey = not recorded (older steps) or not given.
      </p>
    </>
  );
}
