import Link from "next/link";
import { getFarm } from "@/lib/farmRequest";
import { FARMS, forFarm } from "@/lib/farm";
import { ChooseFarm } from "@/components/ChooseFarm";
import { FarmTag } from "@/components/FarmTag";
import { BoosterForm, BoosterRemove } from "@/components/BoosterForm";
import { entryByKey, lastEntries, pickNames, tickableFlocks } from "@/lib/medicines/boosterLines";
import { todayIST } from "@/lib/weather/openMeteo";
import { dmy } from "@/lib/format";

// V23 B2: "Booster / top dressing given" (owner, 4 Dec 2026: "if any top dressing or booster is given it needs to be added").
// The form, then the last 10 entries with Edit and "Remove (entered by mistake)" (hidden, never deleted).
export const metadata = { title: "Booster / top dressing given" };
export const dynamic = "force-dynamic";

const KIND = { vaccine: "booster", medicine: "top dressing" } as const;

export default async function BoosterPage({ searchParams }: { searchParams: Promise<{ edit?: string; removed?: string }> }) {
  const farm = await getFarm();
  if (!farm) return <ChooseFarm title={metadata.title} back="/medicines/booster" what="A booster or top dressing is recorded for one farm at a time." />;
  const sp = await searchParams;
  const today = todayIST();
  const [names, flocks, entries, editing] = await Promise.all([
    pickNames(farm),
    tickableFlocks(farm),
    lastEntries(farm, 10),
    sp.edit && /^[gl]:[0-9a-f-]{1,40}$/i.test(sp.edit) ? entryByKey(farm, sp.edit) : Promise.resolve(null),
  ]);
  const editable = (e: (typeof entries)[number]) => !e.hasExtras && !e.flocks.some((f) => f.id.startsWith("shed:"));

  return (
    <>
      <p className="md-back"><Link href="/medicines">← Meds</Link></p>
      <h1><FarmTag farm={farm} />Booster / top dressing given</h1>
      {editing && !editable(editing) ? (
        <p className="flag-banner">
          This entry has a quantity, a cost or a shed: change it under <Link href={`/medicines/line/${editing.ids[0]}`}>Older medicine tools</Link>, so nothing it holds is lost.
        </p>
      ) : (
        <BoosterForm names={names} flocks={flocks} today={today} editing={editing} farmShort={FARMS[farm].short} />
      )}

      <section className="card stack" aria-labelledby="bk-last-h">
        <h2 id="bk-last-h" style={{ margin: 0 }}>The last 10 on {FARMS[farm].short}</h2>
        {sp.removed && (
          <p className="saved-banner" role="status" style={{ margin: 0 }}>
            {forFarm(farm, `${sp.removed.slice(0, 80)} removed from the list (it is kept, hidden, in case it was right after all).`)}
          </p>
        )}
        {entries.length === 0 && <p className="muted" style={{ margin: 0 }}>Nothing recorded yet.</p>}
        <ol className="bk-list">
          {entries.map((e) => (
            <li key={e.key} className="bk-entry">
              <div className="bk-entry-main">
                <b>{e.item}</b> <span className="bk-kind">{KIND[e.kind]}</span>
              </div>
              <div className="bk-entry-sub">
                {dmy(e.date)} · {e.wholeFarm ? "whole farm" : e.flocks.map((f) => f.label).join(", ") || "farm"}
                {e.note ? <> · {e.note}</> : null}
              </div>
              <div className="bk-entry-buttons">
                {editable(e) ? (
                  <Link href={`/medicines/booster?edit=${encodeURIComponent(e.key)}#form`} className="btn btn-secondary bk-small">Edit</Link>
                ) : (
                  <Link href={`/medicines/line/${e.ids[0]}`} className="btn btn-secondary bk-small">Edit (older tools)</Link>
                )}
                <BoosterRemove entryKey={e.key} item={e.item} />
              </div>
            </li>
          ))}
        </ol>
      </section>
      <p className="md-older muted">
        <Link href="/medicines/older">Older medicine tools</Link>
      </p>
    </>
  );
}
