// V22 A4: the two farms side by side and the total (Today, Analytics and Records when the switch is on "Both").
// Read-only. A blank ("–") means the figure cannot be worked out for that farm; the line under the table says why.
import Link from "next/link";
import { FARMS, CHOOSE_FARM_FIRST, type FarmCode } from "@/lib/farm";
import type { FarmFigures } from "@/lib/bothFarms";
import { inr, n0, dmy } from "@/lib/format";

const head = (f: FarmFigures) => (f.farm === "ALL" ? "Total" : FARMS[f.farm].short);
const colour = (f: FarmFigures) => (f.farm === "ALL" ? undefined : FARMS[f.farm].colour);

export function BothFarmsTable({ caption, figures, total, notes }: { caption: string; figures: FarmFigures[]; total: FarmFigures; notes?: string[] }) {
  const cols = [...figures, total];
  const row = (label: string, v: (f: FarmFigures) => string, strong = false) => (
    <tr>
      <th scope="row">{label}</th>
      {cols.map((f) => (
        <td key={f.farm} className="num" style={strong ? { fontWeight: 700 } : undefined}>{f.days === 0 && f.farm !== "ALL" ? "no figures" : v(f)}</td>
      ))}
    </tr>
  );
  const why = figures.flatMap((f) => [
    ...(f.days > 0 && f.missing.length ? [`${head(f)}: profit left blank, not entered: ${f.missing.join(", ")}.`] : []),
    ...(f.days > 0 && f.unpricedEggs > 0 ? [`${head(f)}: ${n0(f.unpricedEggs)} eggs sold have no rate, so their money and the profit are left blank.`] : []),
  ]);
  return (
    <section className="card both-farms" aria-label={caption}>
      <table className="no-stack both-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <td />
            {cols.map((f) => (
              <th key={f.farm} scope="col" style={{ color: colour(f) }}>{head(f)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {row("Birds", (f) => n0(f.birds))}
          {row("Deaths", (f) => n0(f.deaths))}
          {row("Eggs", (f) => n0(f.eggs))}
          {row("Trays", (f) => n0(f.trays))}
          {row("Revenue (egg sales)", (f) => inr(f.revenue))}
          {row("Costs", (f) => (f.cost == null ? "–" : inr(f.cost)))}
          {row("Profit", (f) => (f.profit == null ? "–" : inr(f.profit)), true)}
        </tbody>
      </table>
      {[...(notes ?? []), ...why].map((n) => (
        <p key={n} className="muted an-tiny" style={{ margin: "0.3rem 0 0" }}>{n}</p>
      ))}
    </section>
  );
}

/** The explanation at the top of every "Both" screen. */
export function BothIntro({ day, latest }: { day: string | null; latest: { farm: FarmCode; date: string | null }[] }) {
  return (
    <p className="muted an-sub">
      Both farms, side by side, with the total. Read-only: to enter or change anything, {CHOOSE_FARM_FIRST.charAt(0).toLowerCase() + CHOOSE_FARM_FIRST.slice(1)} at the top.
      {day ? <> The day shown is <b>{dmy(day)}</b>, the last day both farms have figures for.</> : null}{" "}
      {latest.map((l) => (
        <span key={l.farm}>{FARMS[l.farm].short}: {l.date ? `figures up to ${dmy(l.date)}` : "no figures yet"}. </span>
      ))}
      Birds or chicks moved from one farm to the other are a move, not a loss: they leave one farm&apos;s count and join the other&apos;s. <Link href="/changes">What changed →</Link>
    </p>
  );
}
