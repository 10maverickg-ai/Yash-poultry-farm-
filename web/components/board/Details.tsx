// V24 Block 6 "Details" (closed by default): the proof under the answers. The month table (moved from the old board; the
// eggs-per-100-birds and deaths columns are left out because the flock rows above show them, the money and feed columns stay),
// the group figures (the old group panels without the numbers the verdict already shows), and the alerts of earlier days.
import Link from "next/link";
import type { ReactNode } from "react";
import { monthView } from "@/lib/analytics/engine";
import type { monthEconomics } from "@/lib/costs/engine";
import type { FeedEff } from "@/lib/analytics/feedEfficiency";
import type { FcrResult } from "@/lib/analytics/fcr";
import { n0 } from "@/lib/format";

const n2 = (x: number) => x.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function MonthEff({ e }: { e: FeedEff | undefined }) {
  if (!e) return <>–</>;
  if (e.eggsPerKg == null) return <span className="muted an-tiny">feed not recorded</span>;
  return <>{n2(e.eggsPerKg)}{e.daysWithFeed < e.days ? <span className="muted an-tiny"> ({e.daysWithFeed} of {e.days} days)</span> : null}</>;
}

function MonthFcr({ f }: { f: FcrResult | undefined }) {
  if (!f) return <>–</>;
  if (f.fcr == null) return <span className="muted an-tiny">{f.why?.startsWith("feed not recorded") ? "feed not recorded" : f.why?.startsWith("past the end") ? "beyond the book's egg weights" : "–"}</span>;
  return <>{n2(f.fcr)}{f.standardFcr != null ? <span className="muted an-tiny"> (book {n2(f.standardFcr)})</span> : null}</>;
}

function Card({ head, sub, cells }: { head: ReactNode; sub?: ReactNode; cells: [string, ReactNode][] }) {
  return (
    <div className="bd-mcard">
      <div className="bd-mcard-h">{head}{sub}</div>
      <dl>{cells.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </div>
  );
}

type FlockMoney = Map<string, { profit: number; feed: number; feedMissing: boolean }>;

/** The month table. On a phone (under 560 px) each flock is a small card instead of a row, so nothing scrolls sideways. */
export function MonthTable({ mv, monthMoney, flockMoney, totalOnly, effByFlock, effTotal, fcrByFlock, fcrTotal, noProfit }: { noProfit?: boolean; mv: ReturnType<typeof monthView>; monthMoney: ReturnType<typeof monthEconomics>; flockMoney: FlockMoney; totalOnly?: boolean; effByFlock: Map<string, FeedEff>; effTotal: FeedEff; fcrByFlock: Map<string, FcrResult>; fcrTotal: FcrResult }) {
  const feedCost = (r: (typeof mv.rows)[number]) => { const fm = r.flockId ? flockMoney.get(r.flockId) : undefined; return r.feedDays === 0 || !fm ? "–" : fm.feedMissing ? <span className="badge badge-flagged">not entered</span> : n0(fm.feed); };
  const feedBags = (r: { feedDays: number; feed: number; days: number }) => (r.feedDays === 0 ? "not recorded" : `${n0(r.feed)}${r.feedDays < r.days ? ` (feed on ${r.feedDays} of ${r.days} days)` : ""}`);
  const profit = (r: (typeof mv.rows)[number]) => (!noProfit && r.flockId && monthMoney.revenue && flockMoney.get(r.flockId) ? n0(flockMoney.get(r.flockId)!.profit) : "–");
  const totalFeedCost = (() => {
    if (mv.total.feedDays === 0) return "–";
    if (mv.total.label === "Farm total") return monthMoney.missing.includes("feed price per kg") ? "not entered" : n0(monthMoney.cost.feed);
    const fms = mv.rows.map((r) => (r.flockId ? flockMoney.get(r.flockId) : undefined)).filter((x): x is NonNullable<typeof x> => !!x);
    return fms.some((x) => x.feedMissing) ? "not entered" : n0(fms.reduce((t, x) => t + x.feed, 0));
  })();
  const totalProfit = !noProfit && monthMoney.revenue && mv.total.label === "Farm total" ? n0(monthMoney.profit) : "–";
  const rows = totalOnly ? [] : mv.rows;
  const cellsOf = (r: (typeof mv.rows)[number]): [string, ReactNode][] => [
    ["Days", r.days], ["Eggs", n0(r.eggs)], ["Feed bags", feedBags(r)], ["Feed cost ₹", feedCost(r)], ["Est. profit ₹", profit(r)],
    ["Eggs per kg feed", <MonthEff key="e" e={r.flockId ? effByFlock.get(r.flockId) : undefined} />], ["FCR, est.", <MonthFcr key="f" f={r.flockId ? fcrByFlock.get(r.flockId) : undefined} />],
  ];
  const totalCells: [string, ReactNode][] = [["Days", mv.total.days], ["Eggs", n0(mv.total.eggs)], ["Feed bags", feedBags(mv.total)], ["Feed cost ₹", totalFeedCost], ["Est. profit ₹", totalProfit], ["Eggs per kg feed", <MonthEff key="e" e={effTotal} />], ["FCR, est.", <MonthFcr key="f" f={fcrTotal} />]];
  return (
    <>
      <div className="bd-mcards">
        {rows.map((r) => <Card key={r.flockId} head={<strong>{r.label}</strong>} sub={r.labels.length > 1 ? <div className="muted an-tiny">{r.labels.join(" → ")}</div> : null} cells={cellsOf(r)} />)}
        <Card head={<strong>{mv.total.label}</strong>} cells={totalCells} />
      </div>
      <div className="card an-scroll bd-mtable">
        <table className="an-table">
          <thead>
            <tr>
              <th>Flock</th>
              <th className="num">Days</th>
              <th className="num">Eggs</th>
              <th className="num">Feed bags (month total)</th>
              <th className="num">Feed cost ₹ (month, each shed&apos;s price)</th>
              <th className="num">Est. profit ₹</th>
              <th className="num">Eggs per kg feed (month)</th>
              <th className="num">FCR, est. (month)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.flockId}>
                <td>
                  <strong>{r.label}</strong>
                  {r.labels.length > 1 && <div className="muted an-tiny">{r.labels.join(" → ")}</div>}
                  {r.note && <div className="muted an-tiny">{r.note}</div>}
                </td>
                <td className="num">{r.days}</td>
                <td className="num">{n0(r.eggs)}</td>
                <td className="num">{feedBags(r)}</td>
                <td className="num">{feedCost(r)}</td>
                <td className="num">{profit(r)}</td>
                <td className="num"><MonthEff e={r.flockId ? effByFlock.get(r.flockId) : undefined} /></td>
                <td className="num"><MonthFcr f={r.flockId ? fcrByFlock.get(r.flockId) : undefined} /></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th>{mv.total.label}</th>
              <th className="num">{mv.total.days}</th>
              <th className="num">{n0(mv.total.eggs)}</th>
              <th className="num">{feedBags(mv.total)}</th>
              <th className="num">{totalFeedCost}</th>
              <th className="num">{totalProfit}</th>
              <th className="num"><MonthEff e={effTotal} /></th>
              <th className="num"><MonthFcr f={fcrTotal} /></th>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}

export function MonthLinks({ months, month, asOf }: { months: string[]; month: string; asOf: string }) {
  return (
    <div className="actions-bar">
      {months.map((m) => (
        <Link key={m} href={`/analytics?date=${asOf}&month=${m}#details`} className={m === month ? "btn" : "btn-secondary btn"}>
          {new Date(m + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" })}
        </Link>
      ))}
    </div>
  );
}
