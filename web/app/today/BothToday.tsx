// V22 A4: Today with the switch on "Both": the last day both farms have figures, side by side, and the total. Read-only.
import Link from "next/link";
import { BothFarmsTable, BothIntro } from "@/components/BothFarms";
import { commonLatest, figuresFor, loadBothFarms, totalOf } from "@/lib/bothFarms";
import { addDays } from "@/lib/analytics/engine";
import { dmy } from "@/lib/format";

export async function BothToday() {
  const data = await loadBothFarms();
  const day = commonLatest(data);
  const latest = data.map((d) => ({ farm: d.farm, date: d.latest }));
  if (!day) {
    return (
      <>
        <h1>Today: both farms</h1>
        <BothIntro day={null} latest={latest} />
        <p className="card muted">Neither farm has figures yet.</p>
      </>
    );
  }
  const one = data.map((d) => figuresFor(d, day, day));
  const from7 = addDays(day, -6);
  const seven = data.map((d) => figuresFor(d, from7, day));
  return (
    <>
      <h1>Today: both farms</h1>
      <BothIntro day={day} latest={latest} />
      <BothFarmsTable caption={dmy(day)} figures={one} total={totalOf(one)} notes={["Birds: the count at the end of the day. Revenue: priced egg sales; the egg rate is the same for both farms."]} />
      <BothFarmsTable caption={`The last 7 days (${dmy(from7)} to ${dmy(day)})`} figures={seven} total={totalOf(seven)} notes={["Birds: on the last of these days."]} />
      <p className="actions-bar">
        <Link href="/analytics?view=week" className="btn btn-secondary">This week</Link>
        <Link href="/analytics?view=month" className="btn btn-secondary">This month</Link>
        <Link href="/records" className="btn btn-secondary">Records</Link>
      </p>
    </>
  );
}
