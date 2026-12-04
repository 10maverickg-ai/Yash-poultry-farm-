import { getFarm } from "@/lib/farmRequest";
import { ChooseFarm } from "@/components/ChooseFarm";
import Link from "next/link";
import { buildFarmCtx } from "@/lib/analytics/ctx";
import { loadEngineInput } from "@/lib/analytics/load";
import { loadPeriodExtras } from "@/lib/analytics/periodLoad";
import { lastDayOfData } from "@/lib/analytics/engine";
import { loadCostInput } from "@/lib/costs/load";
import { todayIST } from "@/lib/weather/openMeteo";
import { CompareView } from "@/components/CompareView";
import { DataStamp } from "@/components/DataStamp";
import type { Param } from "@/lib/analytics/rangeParams";
import { compareHref, readCompare } from "@/lib/analytics/compare";
import { ShareMenu } from "@/components/ShareMenu";
import { shareQuery } from "@/lib/export/shareOptions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Compare flocks" };

// Read-only. ?a=BAB-3&af=2026-09-01&at=2026-09-15&b=BAB-5&bf=2026-10-01&bt=2026-10-15&age=0
export default async function ComparePage({ searchParams }: { searchParams: Promise<Record<string, Param>> }) {
  const farm = await getFarm();
  if (!farm) return <ChooseFarm title={metadata.title} back="/analytics/compare" />;
  const sp = await searchParams;
  const [input, cost, extras] = await Promise.all([loadEngineInput(farm), loadCostInput(farm), loadPeriodExtras(farm)]);
  const { ctx } = buildFarmCtx(input);
  return (
    <>
      <h1>Compare flocks</h1>
      <p className="muted an-sub" style={{ marginTop: 0 }}>
        Two columns, each with its own flock (or all flocks) and its own dates. <Link href="/analytics">← Back to Analytics</Link>
      </p>
      {ctx.dates.length === 0 ? (
        <p className="card muted">No days have been entered for this farm yet. <Link href="/upload">Upload the first register photo</Link>, or <Link href="/day/enter">enter a day by hand</Link>.</p>
      ) : (
        <>
          <DataStamp latest={lastDayOfData(ctx)} today={new Date().toISOString().slice(0, 10)} />
          {(() => {
            const st = readCompare(ctx, sp, todayIST());
            const params = Object.fromEntries(new URL(compareHref(st), "http://farm.local").searchParams);
            return <ShareMenu query={shareQuery({ view: "compare", compare: params })} what={`The Compare table: A ${st.a.flockLabel}, ${st.a.range.label} against B ${st.b.flockLabel}, ${st.b.range.label}.`} />;
          })()}
          <CompareView input={input} cost={cost} extras={extras} sp={sp} today={todayIST()} />
        </>
      )}
    </>
  );
}
