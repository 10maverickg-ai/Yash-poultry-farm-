// V24 Section 5: the Week, Month, Year and Dates views open with the same three answers as the day board: the verdict, Needs
// you (as of the period's last day with figures) and money and stock, with the same meaning lines. The period's own blocks
// (charts, tables, per flock) follow unchanged.
import Link from "next/link";
import type { PeriodBoard } from "@/lib/analytics/periodBoard";
import { dmy, inr, n0, n1, n2 } from "@/lib/format";
import { MeaningLine } from "./parts";
import { NeedsBlock, VerdictBlock, needAnchor } from "./Blocks";

export function PeriodTop({ pb, title, returnTo, verdicts, current }: { pb: PeriodBoard; title?: string; returnTo: string; verdicts?: Map<string, string>; /** the period has not ended yet */ current?: boolean }) {
  const r = pb.range;
  const span = r.kind === "custom" ? "these days" : current ? `this ${r.kind} so far` : `in ${r.label}`;
  const m = pb.all.money;
  const blank = m.neverEntered.length ? "not entered" : null;
  const st = pb.money.stock?.facts;
  const stockNeed = pb.needs.find((n) => n.cause === "egg-stock") ?? null;
  const moneyNeeds = pb.needs.filter((n) => n.from.includes("missing") && (n.href === "/purchases" || n.href === "/sales/rates"));
  const last = pb.lastDate;
  return (
    <>
      <VerdictBlock verdict={pb.verdict} groups={pb.groups} title={title ?? `The farm ${span}`} span={span} />
      <NeedsBlock
        items={pb.needs}
        returnTo={returnTo}
        verdicts={verdicts}
        when={last ? `on ${dmy(last).slice(0, 6)}` : "in these days"}
        lead={last ? <p className="an-tiny" style={{ margin: "0 0 0.3rem" }}>As of <b>{dmy(last)}</b>, the last day of this period with figures. <Link href={`/analytics?date=${last}`}>Open that day →</Link></p> : null}
      />
      <section className="card bd-money" aria-labelledby="bd-pmoney-h">
        <h2 id="bd-pmoney-h" className="bd-h">Money and stock <span className="badge badge-flagged">estimate</span></h2>
        <table className="no-stack bd-money-table">
          <caption className="sr-only">Egg revenue, cost and profit for the period</caption>
          <tbody>
            <tr><th scope="row">Egg revenue</th><td>{m.revenue ? inr(m.revenue) : "—"}</td></tr>
            <tr><th scope="row">{m.costComplete ? "Cost" : "Cost so far"}</th><td>{inr(m.cost.total)}</td></tr>
            <tr className="bd-strong"><th scope="row">Profit (estimate)</th><td>{blank ? <span className="muted">{blank}</span> : m.profit != null ? inr(m.profit) : "—"}</td></tr>
          </tbody>
        </table>
        <p className="an-tiny muted" style={{ margin: "0.3rem 0 0.5rem" }}>{pb.all.dataNote}. {n0(m.eggsSold)} eggs sold of {n0(pb.all.eggs.total)} laid.</p>
        <MeaningLine label="Money per tray (30 eggs)" m={pb.money.cost} />
        {moneyNeeds.map((n) => <p key={n.id} className="an-tiny bd-uplink"><span aria-hidden="true">⚠</span> {n.text} <a href={`#${needAnchor(n)}`}>In Needs you ↑</a></p>)}
        {st && (
          <div className="bd-stock">
            <h3 className="bd-group-h">{st.what} at the end{last ? ` (${dmy(last).slice(0, 6)})` : ""}</h3>
            <dl className="bd-stock-nums">
              <div><dt>Eggs</dt><dd>{st.eggs != null ? n0(st.eggs) : "not entered"}</dd></div>
              <div><dt>Trays</dt><dd>{st.eggs != null ? n0(st.eggs / 30) : "–"}</dd></div>
              <div><dt>Days of eggs</dt><dd>{st.days != null ? n1(st.days) : "–"}</dd></div>
              <div><dt>Egg rate, last 7 days</dt><dd>{st.rate ? `₹${n2(st.rate.first)} → ₹${n2(st.rate.last)}` : "not entered"}</dd></div>
            </dl>
            {stockNeed ? <p className="an-tiny"><a href={`#${needAnchor(stockNeed)}`}>This needs you: see “{stockNeed.title}” above ↑</a></p> : <MeaningLine m={pb.money.stock!.meaning} />}
          </div>
        )}
        <p className="an-tiny muted" style={{ marginBottom: 0 }}>The full cost, line by line, is under Details at the bottom.</p>
      </section>
    </>
  );
}
