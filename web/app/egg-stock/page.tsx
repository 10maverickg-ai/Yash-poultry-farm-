import { SavedBanner } from "@/components/SavedBanner";
import { getFarm } from "@/lib/farmRequest";
import { ChooseFarm } from "@/components/ChooseFarm";
import { getEggStockDay } from "@/lib/eggstock";
import { EggStockForm } from "@/components/EggStockForm";
import { pool } from "@/lib/db";
import { FARMS } from "@/lib/farm";
import { listEggsBetweenFarms } from "@/lib/eggsBetweenFarms";
import { rateFor } from "@/lib/rates/lookup";
import { dmy } from "@/lib/format";
import Link from "next/link";

export const dynamic = "force-dynamic";

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export const metadata = { title: "Egg stock ledger" };

export default async function EggStockPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; saved?: string }>;
}) {
  const farm = await getFarm();
  if (!farm) return <ChooseFarm title={metadata.title} back="/egg-stock" />;
  const sp = await searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : todayISO();
  const day = await getEggStockDay(farm, date);
  // The two ledgers belong to the two groups: big = main flocks, small = young flocks (docs/DECISIONS.md).
  const seg = await pool.query(
    `SELECT coalesce(f.segment, 'none') AS segment, coalesce(sum(d.eggs_total), 0)::int AS eggs
       FROM daily_production d JOIN flocks f USING (flock_internal_id)
      WHERE d.farm_code = $1 AND d.date = $2 AND d.deleted_at IS NULL GROUP BY 1`,
    [farm, date]
  );
  const eggsOf = (k: string) => Number(seg.rows.find((r) => r.segment === k)?.eggs ?? 0);
  // V22b: a farm whose flocks can move between the pages (Anil farm) has no fixed "own flocks" per ledger: each flock row has one
  // egg figure (its total) and its eggs go to the ledger of the page it is written on (V22c: corrected; not "eggs I / II").
  // Only the whole farm is compared: big laid + small laid = the sum of all the flock totals.
  const whole = FARMS[farm].eggLedgers === "farm";
  const groups = whole
    ? [
        { name: "Big egg ledger (right page flocks)", sec: day.sections.find((s) => s.section === "big")?.summary ?? null, flocks: null as number | null },
        { name: "Small egg ledger (left page flocks)", sec: day.sections.find((s) => s.section === "small")?.summary ?? null, flocks: null as number | null },
      ]
    : [
        { name: "Main flocks (big ledger)", sec: day.sections.find((s) => s.section === "big")?.summary ?? null, flocks: eggsOf("main") as number | null },
        { name: "Young flocks (small ledger)", sec: day.sections.find((s) => s.section === "small")?.summary ?? null, flocks: eggsOf("young") as number | null },
      ];
  const moves = await listEggsBetweenFarms(farm, date);
  // V22c: a sale saved on a day with no rate has no price (nothing is guessed); say so plainly, big or small eggs alike
  const [noPrice, rate] = await Promise.all([
    pool.query(`SELECT grade, sum(eggs_quantity)::int AS eggs FROM sales WHERE farm_code = $1 AND date = $2 AND amount IS NULL GROUP BY grade ORDER BY grade`, [farm, date]),
    rateFor(pool, date),
  ]);
  const noPriceWords = noPrice.rows.map((r) => `${Number(r.eggs).toLocaleString("en-IN")} ${r.grade === "small" ? "small" : "big"} eggs`).join(" and ");
  const n0 = (x: number | null | undefined) => (x == null ? "–" : x.toLocaleString("en-IN"));
  const sumOf = (f: (g: (typeof groups)[number]) => number | null | undefined) => groups.reduce((t, g) => t + (f(g) ?? 0), 0);
  const allFlocks = seg.rows.reduce((t, r) => t + Number(r.eggs), 0);

  return (
    <>
      <h1>Egg Stock Ledger</h1>

      <form method="get" className="card actions-bar" style={{ alignItems: "end" }}>
        <label className="field" style={{ flex: 1 }}>
          <span>Date</span>
          <input type="date" name="date" defaultValue={date} />
        </label>
        <button type="submit" className="btn-secondary">
          Load
        </button>
      </form>

      {sp.saved && (
        <SavedBanner farm={farm}>
          Saved. Sale lines have matching rows on the Sales page; any balance
          mismatch shows as a flag above the form.
        </SavedBanner>
      )}

      {noPrice.rows.length > 0 && (
        <div className="flag-banner" aria-label="Sales with no price">
          {rate
            ? <>The sale of {noPriceWords} on {dmy(date)} was saved before the day&apos;s rate, so it has no price yet and adds no money. <Link href={`/sales/reprice?date=${date}`}>Re-price this day →</Link></>
            : <>No egg rate for {dmy(date)} (nor the 3 days before): the sale of {noPriceWords} is saved with no price, so it adds no money yet. Nothing is guessed. <Link href="/sales/rates">Enter the rate</Link>, then <Link href={`/sales/reprice?date=${date}`}>re-price this day</Link>.</>}
        </div>
      )}

      <section className="card" aria-label="Ledger by group">
        <h2 style={{ marginTop: 0 }}>The two ledgers, by group</h2>
        <div className="an-scroll" style={{ padding: 0 }}>
          <table className="an-table" style={{ minWidth: 0 }}>
            <thead><tr><th>Group</th><th className="num">Opening</th><th className="num">Laid (ledger)</th><th className="num">Laid (flock rows)</th><th className="num">Closing</th></tr></thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.name}>
                  <td>{g.name}</td>
                  <td className="num">{n0(g.sec?.opening_balance_eggs)}</td>
                  <td className="num">{n0(g.sec?.total_eggs_produced)}</td>
                  <td className="num">{n0(g.flocks)}</td>
                  <td className="num">{n0(g.sec?.closing_balance_eggs)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><th>Whole farm</th><th className="num">{n0(sumOf((g) => g.sec?.opening_balance_eggs))}</th><th className="num">{n0(sumOf((g) => g.sec?.total_eggs_produced))}</th><th className="num">{n0(allFlocks)}</th><th className="num">{n0(sumOf((g) => g.sec?.closing_balance_eggs))}</th></tr>
            </tfoot>
          </table>
        </div>
        <p className="muted an-foot" style={{ marginBottom: 0 }}>
          Check: {!groups.every((g) => g.sec) ? "one of the two ledgers is not saved for this day."
            : whole ? (
              groups.some((g) => g.sec!.total_eggs_produced == null)
                ? "a ledger has no laid figure, so the two ledgers are not compared with the flock rows."
                : sumOf((g) => g.sec?.total_eggs_produced) === allFlocks
                  ? "big laid + small laid equals the eggs on all the flock rows ✓ (a flock's eggs go to the ledger of the page it is written on, and a flock can move between the pages, so the two ledgers are checked together)."
                  : `big laid + small laid is ${n0(sumOf((g) => g.sec?.total_eggs_produced))} but the flock rows add up to ${n0(allFlocks)} (difference ${n0(Math.abs(sumOf((g) => g.sec?.total_eggs_produced) - allFlocks))}). It is flagged for review.`
            ) : (
            groups.every((g) => g.sec!.total_eggs_produced == null || g.sec!.total_eggs_produced === g.flocks)
              ? "each ledger's laid figure equals its own flocks' rows, and the whole farm is the sum of the two ✓."
              : "a ledger's laid figure differs from its own flocks' rows (before 4 Oct the small ledger held graded small eggs of the main flocks, so it will not match its rows then)."
          )}
        </p>
        {moves.length > 0 && (
          <div style={{ marginTop: "0.5rem" }}>
            <b>Eggs moved between the farms this day</b>
            <ul className="an-list" style={{ margin: 0 }}>
              {moves.map((m) => (<li key={m.entryId}>{m.text}</li>))}
            </ul>
          </div>
        )}
      </section>

      <EggStockForm key={date} date={date} day={day} wholeFarm={FARMS[farm].eggLedgers === "farm"} />
    </>
  );
}
