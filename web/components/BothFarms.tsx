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
  const cell = (f: FarmFigures, v: (f: FarmFigures) => string) => (f.days === 0 && f.farm !== "ALL" ? "no figures" : v(f));
  const MEASURES: { label: string; v: (f: FarmFigures) => string; strong?: boolean }[] = [
    { label: "Birds", v: (f) => n0(f.birds) },
    { label: "Deaths", v: (f) => n0(f.deaths) },
    { label: "Eggs", v: (f) => n0(f.eggs) },
    { label: "Trays", v: (f) => n0(f.trays) },
    { label: "Revenue (egg sales)", v: (f) => inr(f.revenue) },
    { label: "Costs", v: (f) => (f.cost == null ? "–" : inr(f.cost)) },
    { label: "Profit", v: (f) => (f.profit == null ? "–" : inr(f.profit)), strong: true },
  ];
  const why = figures.flatMap((f) => [
    ...(f.days > 0 && f.missing.length ? [`${head(f)}: profit left blank, not entered: ${f.missing.join(", ")}.`] : []),
    ...(f.days > 0 && f.unpricedEggs > 0 ? [`${head(f)}: ${n0(f.unpricedEggs)} eggs sold have no rate, so their money and the profit are left blank.`] : []),
  ]);
  // V23 A1: on a phone the side-by-side table did not fit (headings and money ran into each other). Phones get one small card
  // per measure, each with three lines (Yash farm, Anil farm, Total), the number on the right, wrapping allowed, no fixed
  // widths. Wider screens (the iPad) keep the table, laid out by its content so nothing can overlap. Only one of the two is
  // shown (the other is display: none, so it is not read out twice).
  return (
    <section className="card both-farms" aria-label={caption}>
      <h3 className="both-caption">{caption}</h3>
      <div className="both-cards">
        {MEASURES.map((m) => (
          <div key={m.label} className="both-card">
            <h4>{m.label}</h4>
            <dl>
              {cols.map((f) => (
                <div key={f.farm} className={f.farm === "ALL" ? "both-line both-line-total" : "both-line"}>
                  <dt style={{ color: colour(f) }}>{head(f)}</dt>
                  <dd style={m.strong ? { fontWeight: 700 } : undefined}>{cell(f, m.v)}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
      <div className="both-table-wrap">
        <table className="no-stack both-table">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              <td />
              {cols.map((f) => (
                <th key={f.farm} scope="col" style={{ color: colour(f) }}>{head(f)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MEASURES.map((m) => (
              <tr key={m.label}>
                <th scope="row">{m.label}</th>
                {cols.map((f) => (
                  <td key={f.farm} className="num" style={m.strong ? { fontWeight: 700 } : undefined}>{cell(f, m.v)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {[...(notes ?? []), ...why].map((n) => (
        <p key={n} className="muted an-tiny" style={{ margin: "0.3rem 0 0" }}>{n}</p>
      ))}
    </section>
  );
}

/** The explanation at the top of every "Both" screen. */
export function BothIntro({ day, latest, short }: { day: string | null; latest: { farm: FarmCode; date: string | null }[]; /** V24 Analytics: one line, the rest is on "How to read this page" */ short?: boolean }) {
  if (short)
    return (
      <p className="muted an-sub">
        Read-only: to enter or change anything, {CHOOSE_FARM_FIRST.charAt(0).toLowerCase() + CHOOSE_FARM_FIRST.slice(1)} at the top.{" "}
        {latest.map((l) => (
          <span key={l.farm}>{FARMS[l.farm].short}: {l.date ? `figures up to ${dmy(l.date)}` : "no figures yet"}. </span>
        ))}
      </p>
    );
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
