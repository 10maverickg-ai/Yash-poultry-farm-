// V24 Section 5: the Week, Month, Year and Dates views open with the same three answers as the day board: the verdict, Needs
// you (as of the period's last day with figures) and money and stock, with the same meaning lines. The period's own blocks
// (charts, tables, per flock) follow unchanged.
import Link from "next/link";
import type { PeriodBoard } from "@/lib/analytics/periodBoard";
import { dmy, inr, n0, n2 } from "@/lib/format";
import { MeaningLine } from "./parts";
import { LedgerStockBox, NeedsBlock, VerdictBlock, needAnchor } from "./Blocks";

export function PeriodTop({ pb, title, returnTo, verdicts, current }: { pb: PeriodBoard; title?: string; returnTo: string; verdicts?: Map<string, string>; /** the period has not ended yet */ current?: boolean }) {
  const r = pb.range;
  const span = r.kind === "custom" ? "these days" : current ? `this ${r.kind} so far` : `in ${r.label}`;
  const m = pb.all.money;
  const blank = m.neverEntered.length ? "not entered" : null;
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
        {pb.money.stocks.map((x, i) => (
          <LedgerStockBox
            key={`${x.segment}-${x.facts.section}`}
            s={x}
            needs={pb.needs}
            heading={`${x.facts.what} at the end${last ? ` (${dmy(last).slice(0, 6)})` : ""}`}
            rate={i === 0 ? <div><dt>Egg rate, last 7 days</dt><dd>{x.facts.rate ? `₹${n2(x.facts.rate.first)} → ₹${n2(x.facts.rate.last)}` : "not entered"}</dd></div> : null}
          />
        ))}
        <p className="an-tiny muted" style={{ marginBottom: 0 }}>The full cost, line by line, is under Details at the bottom.</p>
      </section>
    </>
  );
}
