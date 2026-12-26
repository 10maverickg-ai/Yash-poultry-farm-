// V24 Section 4: the blocks of the "Both" board (read-only). The verdict of each farm side by side (stacked on a phone) with
// which farm to look at first, a fair per-bird comparison, money and stock of both, and the four 14-day charts with a line
// per farm (the second line is dashed with square dots, so the two never depend on colour).
import type { ReactNode } from "react";
import { FarmTag } from "@/components/FarmTag";
import { FARMS, type FarmCode } from "@/lib/farm";
import type { Side, CompareRow, BothTrends } from "@/lib/analytics/bothBoard";
import type { Change } from "@/lib/analytics/period";
import { dmy, inr, n0, n1, n2 } from "@/lib/format";
import { ToneChip, TrendChart } from "./parts";
import { VerdictBlock } from "./Blocks";
import { stockShort } from "@/lib/analytics/meaning";

export function SidesBlock({ sides, first, when, span }: { sides: Side[]; first: { farm: FarmCode | null; text: string }; when: (s: Side) => string; span?: string }) {
  return (
    <>
      <section className={`card bd-first ${first.farm ? "bd-watch" : "bd-ok"}`} aria-label="Which farm first">
        <p className="bd-sentence" style={{ margin: 0 }}>
          {first.farm ? <FarmTag farm={first.farm} /> : <span aria-hidden="true">✔ </span>}
          {first.text}
        </p>
      </section>
      <div className="bd-sides">
        {sides.map((s) => s.verdict ? (
          <VerdictBlock key={s.farm} id={`bd-verdict-${s.farm}`} verdict={s.verdict} groups={s.groups} span={span} title={<><FarmTag farm={s.farm} /> {when(s)}</>} />
        ) : (
          <section key={s.farm} className="card"><h2 className="bd-h"><FarmTag farm={s.farm} /></h2><p className="muted">No figures for these days: not entered.</p></section>
        ))}
      </div>
    </>
  );
}

/** The fair comparison. Four narrow columns that fit 360 px (the measure wraps; numbers are short). */
export function CompareBlock({ sides, rows, notes, caption }: { sides: Side[]; rows: CompareRow[]; notes: string[]; caption: string }) {
  return (
    <section className="card" aria-labelledby="bd-cmp-h">
      <h2 id="bd-cmp-h" className="bd-h">The two farms, per bird</h2>
      <p className="muted an-tiny" style={{ marginTop: 0 }}>Each number is per bird or per egg, so a big farm and a small farm compare. {caption}</p>
      <table className="no-stack bd-cmp-table">
        <thead>
          <tr>
            <th scope="col" style={{ textAlign: "left" }}>Measure</th>
            {sides.map((s) => <th key={s.farm} scope="col"><FarmTag farm={s.farm} /></th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">
                {r.label}
                <div className="muted an-tiny" style={{ fontWeight: 400 }}>{r.better === "higher" ? "higher is better" : "lower is better"} · {r.diff}{r.unfair ? <> · <b>⚠ not a fair comparison</b></> : null}</div>
              </th>
              {r.values.map((v, i) => <td key={i}>{v == null ? <span className="muted">not entered</span> : r.fmt(v)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {notes.length > 0 && (
        <ul className="an-list an-tiny" style={{ marginBottom: 0 }}>
          {notes.map((n, i) => <li key={i}><span aria-hidden="true">⚠</span> {n}</li>)}
        </ul>
      )}
    </section>
  );
}

/** Money and stock of both farms: the totals (the existing table), each farm's egg stock, the one shared rate. */
export function BothMoneyBlock({ sides, children, rate }: { sides: Side[]; children: ReactNode; rate: { first: number; firstDate: string; last: number; lastDate: string } | null }) {
  return (
    <section className="card" aria-labelledby="bd-bmoney-h">
      <h2 id="bd-bmoney-h" className="bd-h">Money and stock <span className="badge badge-flagged">estimate</span></h2>
      {children}
      <h3 className="bd-group-h" style={{ marginTop: "0.6rem" }}>Egg stock</h3>
      {sides.map((s) => (
        <div key={s.farm} className="bd-stock" style={{ borderTop: "none", paddingTop: 0 }}>
          {s.stocks.length === 0 && <p className="an-tiny" style={{ margin: "0.2rem 0" }}><FarmTag farm={s.farm} /> egg stock: not entered</p>}
          {/* one line per egg ledger: its own days (closing ÷ the eggs added to that ledger), the two ledgers never added */}
          {s.stocks.map((x) => {
            const st = x.facts;
            return (
              <p key={`${x.segment}-${st.section}`} className="an-tiny" style={{ margin: "0.2rem 0" }}>
                <FarmTag farm={s.farm} /> <ToneChip tone={stockShort(st).tone} small /> {st.what.replace(/ egg stock$/, " eggs")}:{" "}
                {st.eggs != null ? <><b>{n0(st.eggs)}</b> eggs = <b>{n0(st.eggs / 30)}</b> trays = {st.days != null ? <>about <b>{n1(st.days)}</b> days of eggs</> : "not enough days to tell"}</> : "not entered"}
              </p>
            );
          })}
        </div>
      ))}
      <p className="an-tiny" style={{ marginBottom: 0 }}>
        <b>Egg rate:</b> one rate for both farms. {rate ? <>₹{n2(rate.first)} on {dmy(rate.firstDate).slice(0, 6)} → ₹{n2(rate.last)} on {dmy(rate.lastDate).slice(0, 6)}.</> : "Not entered for these days."}
      </p>
    </section>
  );
}

/** "Against the week before": each farm's rates against the period of the same length just before. */
export function BeforeBlock({ sides, changes, words }: { sides: Side[]; changes: Change[][]; words: string }) {
  const KEYS = ["eggsPerDay", "hd", "deathsPct", "feedG", "profitDay"];
  const fmt = (c: Change, v: number) => (c.key === "profitDay" ? inr(v) : c.key === "eggsPerDay" ? n0(v) : c.key === "deathsPct" ? v.toFixed(2) : n1(v));
  const LABEL: Record<string, string> = { eggsPerDay: "Eggs a day", hd: "Eggs per 100 birds", deathsPct: "Deaths, % of birds", feedG: "Feed per bird a day (g)", profitDay: "Profit a day (estimate)" };
  return (
    <section className="card" aria-labelledby="bd-before-h">
      <h2 id="bd-before-h" className="bd-h">Against {words}</h2>
      <div className="bd-sides">
        {sides.map((s, i) => (
          <div key={s.farm}>
            <h3 className="bd-group-h"><FarmTag farm={s.farm} /></h3>
            <ul className="an-list" style={{ margin: 0 }}>
              {changes[i].filter((c) => KEYS.includes(c.key)).map((c) => (
                <li key={c.key} className="an-tiny">
                  <b>{LABEL[c.key]}:</b> {c.now == null ? "not entered" : fmt(c, c.now)}
                  {c.before != null && c.now != null ? <> (before {fmt(c, c.before)}{c.good == null ? ", the same" : <>, {c.good ? "✔ better" : "⚠ worse"}</>})</> : c.now != null ? " (nothing to compare: no figures before)" : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

export function BothTrendsBlock({ sides, t }: { sides: Side[]; t: BothTrends }) {
  const mark = t.dates.length - 1;
  const lines = (vals: (number | null)[][]) => sides.map((s, i) => ({ name: FARMS[s.farm].short, short: FARMS[s.farm].short.split(" ")[0], values: vals[i] }));
  return (
    <section className="card bd-trends" aria-labelledby="bd-btrends-h">
      <h2 id="bd-btrends-h" className="bd-h">The last 14 days, both farms</h2>
      <div className="bd-trend-grid">
        <TrendChart title="Eggs per 100 birds, main flocks" unit="each day" dates={t.dates} mark={mark} lines={lines(t.hd)} meaning={t.meaning.hd} fmt={(v) => n1(v)} />
        <TrendChart title="Deaths per 1,000 birds" unit="a day" dates={t.dates} mark={mark} zero lines={lines(t.deaths)} meaning={t.meaning.deaths} fmt={(v) => n2(v)} />
        <TrendChart title="Eggs sold for every 100 laid" unit="7 days to each day" dates={t.dates} mark={mark} zero lines={lines(t.soldPer100)} meaning={t.meaning.sold} fmt={(v) => n0(v)} />
        <TrendChart title="Egg rate" unit="₹ an egg, both farms" dates={t.dates} mark={mark} lines={[{ name: "Rate", short: "Rate", values: t.rate }]} meaning={t.meaning.rate} fmt={(v) => n2(v)} />
      </div>
    </section>
  );
}

