import { getFarm } from "@/lib/farmRequest";
import { ChooseFarm } from "@/components/ChooseFarm";
import Link from "next/link";
import { listRates } from "@/lib/rates/store";
import { RatesForm } from "@/components/RatesForm";
import { pool } from "@/lib/db";
import { datesNeedingReprice } from "@/lib/rates/repriceStore";
import { dmy } from "@/lib/format";
import { sizeRuleWords } from "@/lib/rates/parse";

export const dynamic = "force-dynamic";

export const metadata = { title: "Egg rates" };

export default async function RatesPage() {
  const farm = await getFarm();
  if (!farm) return <ChooseFarm title={metadata.title} back="/sales/rates" />;
  const [rates, mismatched] = await Promise.all([listRates(45), datesNeedingReprice(farm, 10)]);
  // Days that have ledger sale lines but no rate of their own.
  const { rows: missing } = await pool.query(
    `SELECT s.date, count(*)::int AS lines
       FROM daily_egg_stock_entries e
       JOIN daily_egg_stock_summary s ON s.id = e.egg_stock_summary_id
      WHERE s.farm_code = $1 AND s.deleted_at IS NULL AND e.category IN ('sale','local_sale')
        AND NOT EXISTS (SELECT 1 FROM daily_egg_rates r WHERE r.date = s.date)
      GROUP BY s.date ORDER BY s.date`,
    [farm]
  );
  return (
    <>
      <h1>BAFTA egg rate</h1>
      <p className="muted">
        Paste the daily SMS. The number after RS. is the price per 100 eggs (560 → ₹5.60 per egg).{" "}
        {sizeRuleWords(farm) ?? <>Farmfresh pays the rate − ₹0.03 for big and small eggs; local sales go at the rate + ₹0.01 (a person&apos;s name, “local”, or any lot up to about 150 eggs).</>}{" "}
        A day without its own rate reuses the previous day&apos;s for up to 3 days and says “rate not updated”. With no rate at all, a sale is saved with no price (nothing is guessed) and listed below. <b>Saving a rate prices every sale still waiting for one</b> (both farms; that day and the next 3 days without a rate of their own). A price already there is never changed: if you correct a rate, you are asked before the sales priced with the old one are re-priced.
      </p>
      <RatesForm />

      {mismatched.length > 0 && (
        <div className="flag-banner">
          <b>Some saved sales are not at the day&apos;s rate</b> (for example after a rate was corrected): {mismatched.map((d) => dmy(d.date)).join(", ")}. Saving a rate never changes old sales by itself.{" "}
          <Link href={`/sales/reprice?date=${mismatched[0].date}`}>Look at them and re-price →</Link>
        </div>
      )}

      {missing.length > 0 && (
        <>
          <h2>Days with sales but no rate ({missing.length})</h2>
          <p className="card muted" style={{ lineHeight: 1.7 }}>
            {missing.map((m) => `${m.date} (${m.lines})`).join(" · ")}
          </p>
        </>
      )}

      <h2>Saved rates</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Date</th><th>Rate</th><th>Farmfresh</th><th>Local</th><th>Subsidy</th><th>Source</th></tr>
          </thead>
          <tbody>
            {rates.map((r) => (
              <tr key={r.date}>
                <td>{r.date}</td>
                <td>{r.bafta.toFixed(2)}</td>
                <td>{(r.bafta - 0.03).toFixed(2)}</td>
                <td>{(r.bafta + 0.01).toFixed(2)}</td>
                <td>{r.subsidyPaise ? `${r.subsidyPaise} p` : "0"}</td>
                <td className="muted">{r.source ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p><Link href="/sales">← Sales</Link></p>
    </>
  );
}
