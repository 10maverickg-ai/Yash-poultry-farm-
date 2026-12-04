import { SavedBanner } from "@/components/SavedBanner";
import { getFarm } from "@/lib/farmRequest";
import { FARMS, farmShort, otherFarm } from "@/lib/farm";
import { listEggsBetweenFarms } from "@/lib/eggsBetweenFarms";
import { ChooseFarm } from "@/components/ChooseFarm";
import Link from "next/link";
import { Fragment } from "react";
import { listSales } from "@/lib/eggstock";
import type { SaleRow } from "@/lib/eggstock-types";
import { listUnpricedLedgerSales, listBirdSales, listCrossFarmMoves, youngStartDate } from "@/lib/salesExtra";
import { classifySale, sizeRuleWords } from "@/lib/rates/parse";
import { setBirdSaleBuyer } from "./actions";
import { ExportLinks } from "@/components/ExportLinks";
import { dmy } from "@/lib/format";
import { recipientLabel, RECIPIENTS } from "@/lib/sales/recipients";

export const dynamic = "force-dynamic";

function monthKey(date: string): string {
  return date.slice(0, 7); // YYYY-MM
}

function monthLabel(key: string): string {
  const [y, m] = key.split("-");
  return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

function num(v: string | number | null): number {
  if (v === null) return 0;
  return typeof v === "number" ? v : Number(v);
}

function inr(n: number): string {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

// Owner request, 2026-10-19: day and month totals, grouped from whatever
// listSales() already returned (newest first) — no separate query, so the
// totals always match exactly what's shown in the table below them.
function groupTotals(sales: SaleRow[]) {
  const byDay = new Map<string, { eggs: number; amount: number }>();
  const byMonth = new Map<string, { eggs: number; amount: number }>();
  for (const s of sales) {
    const eggs = s.eggs_quantity ?? 0;
    const amount = num(s.amount);
    const day = byDay.get(s.date) ?? { eggs: 0, amount: 0 };
    day.eggs += eggs;
    day.amount += amount;
    byDay.set(s.date, day);
    const mk = monthKey(s.date);
    const month = byMonth.get(mk) ?? { eggs: 0, amount: 0 };
    month.eggs += eggs;
    month.amount += amount;
    byMonth.set(mk, month);
  }
  return { byDay, byMonth };
}

export const metadata = { title: "Sales" };

export default async function SalesPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const farm = await getFarm();
  if (!farm) return <ChooseFarm title={metadata.title} back="/sales" />;
  const { saved } = await searchParams;
  const [sales, unpriced, birdSales, anil, youngFrom, eggMoves] = await Promise.all([listSales(farm, 5000), listUnpricedLedgerSales(farm), listBirdSales(farm), listCrossFarmMoves(farm), youngStartDate(farm), listEggsBetweenFarms(farm, "2000-01-01", "2999-12-31")]);
  // V22b: a farm whose flocks can move between the pages (Anil farm) does not split its sales into main and young
  const whole = FARMS[farm].eggLedgers === "farm";
  const sizeRule = sizeRuleWords(farm); // V22c: Anil farm's rule for a new sales row (null on Yash farm)
  // big eggs = main flocks; small eggs = young flocks from the day they start, before that the main flocks' graded small eggs
  const groupOf = (s: SaleRow): "main" | "young" => (!whole && s.grade === "small" && youngFrom != null && s.date >= youngFrom ? "young" : "main");
  const localByMonth = new Map<string, { eggs: number; amount: number }>();
  for (const s of sales) {
    if (s.transaction_type === "sale_farmfresh") continue;
    const l = localByMonth.get(monthKey(s.date)) ?? { eggs: 0, amount: 0 };
    l.eggs += s.eggs_quantity ?? 0;
    l.amount += num(s.amount);
    localByMonth.set(monthKey(s.date), l);
  }
  const byMonthGroup = new Map<string, { main: { eggs: number; amount: number }; young: { eggs: number; amount: number } }>();
  for (const s of sales) {
    const m = byMonthGroup.get(monthKey(s.date)) ?? { main: { eggs: 0, amount: 0 }, young: { eggs: 0, amount: 0 } };
    const g = m[groupOf(s)];
    g.eggs += s.eggs_quantity ?? 0;
    g.amount += num(s.amount);
    byMonthGroup.set(monthKey(s.date), m);
  }
  // V22c: a whole-farm register (Anil farm) shows big and small eggs sold apart (both are revenue), not main / young
  const byMonthGrade = new Map<string, { big: { eggs: number; amount: number }; small: { eggs: number; amount: number } }>();
  for (const s of sales) {
    const m = byMonthGrade.get(monthKey(s.date)) ?? { big: { eggs: 0, amount: 0 }, small: { eggs: 0, amount: 0 } };
    const g = m[s.grade === "small" ? "small" : "big"];
    g.eggs += s.eggs_quantity ?? 0;
    g.amount += num(s.amount);
    byMonthGrade.set(monthKey(s.date), m);
  }
  const anilOut = anil.filter((m) => m.birds < 0).reduce((t, m) => t - m.birds, 0);
  const anilIn = anil.filter((m) => m.birds > 0).reduce((t, m) => t + m.birds, 0);
  const other = farmShort(otherFarm(farm));
  const { byDay, byMonth } = groupTotals(sales);
  const unpricedByMonth = new Map<string, number>();
  for (const u of unpriced) unpricedByMonth.set(monthKey(u.date), (unpricedByMonth.get(monthKey(u.date)) ?? 0) + u.eggs);
  const months = [...new Set([...byMonth.keys(), ...unpricedByMonth.keys()])].sort().reverse();
  const birdTotal = birdSales.reduce((t, b) => t + (b.amount ?? 0), 0);

  return (
    <>
      <h1>Sales</h1>
      <p className="muted">
        Generated from Egg Stock ledger lines categorised “sale” (Farmfresh/wholesaler) or “local sale” —
        there is no separate sales register. Open a row to set type, grade, or the optional price (never
        on paper).
      </p>
      {saved && <SavedBanner farm={farm}>Sale details saved.</SavedBanner>}

      {months.length > 0 && (
        <div className="card">
          <ExportLinks kind="sales" month={months[0]} label="Egg sales" />
        </div>
      )}
      <div className="actions-bar">
        <Link href="/sales/rates" className="btn">
          Enter BAFTA rates
        </Link>
      </div>

      {sales.length === 0 ? (
        <p className="card muted">
          No sales yet. They appear automatically when a ledger line on the Egg Stock page is categorised
          as a sale or a local sale.
        </p>
      ) : (
        <>
          <h2>Month totals</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Month</th>
                  {whole && (
                    <>
                      <th>Big eggs</th>
                      <th>Big: INR</th>
                      <th>Small eggs</th>
                      <th>Small: INR</th>
                    </>
                  )}
                  {!whole && (
                    <>
                      <th>Main: big eggs</th>
                      <th>Main: INR</th>
                      <th>Young: small eggs</th>
                      <th>Young: INR</th>
                    </>
                  )}
                  <th>Whole farm: eggs</th>
                  <th>Whole farm: INR</th>
                  <th>of which local: eggs</th>
                  <th>of which local: INR</th>
                  <th>Eggs waiting for a rate</th>
                </tr>
              </thead>
              <tbody>
                {months.map((mk) => {
                  const t = byMonth.get(mk) ?? { eggs: 0, amount: 0 };
                  const waiting = unpricedByMonth.get(mk) ?? 0;
                  const g = byMonthGroup.get(mk) ?? { main: { eggs: 0, amount: 0 }, young: { eggs: 0, amount: 0 } };
                  const same = g.main.eggs + g.young.eggs === t.eggs && Math.abs(g.main.amount + g.young.amount - t.amount) < 0.5;
                  return (
                    <tr key={mk}>
                      <td>{monthLabel(mk)}</td>
                      {whole && (() => {
                        const gr = byMonthGrade.get(mk) ?? { big: { eggs: 0, amount: 0 }, small: { eggs: 0, amount: 0 } };
                        return (
                          <>
                            <td>{gr.big.eggs ? gr.big.eggs.toLocaleString("en-IN") : "—"}</td>
                            <td>{gr.big.amount ? inr(gr.big.amount) : "—"}</td>
                            <td>{gr.small.eggs ? gr.small.eggs.toLocaleString("en-IN") : "—"}</td>
                            <td>{gr.small.amount ? inr(gr.small.amount) : "—"}</td>
                          </>
                        );
                      })()}
                      {!whole && (
                        <>
                          <td>{g.main.eggs.toLocaleString("en-IN")}</td>
                          <td>{g.main.amount ? inr(g.main.amount) : "—"}</td>
                          <td>{g.young.eggs ? g.young.eggs.toLocaleString("en-IN") : "—"}</td>
                          <td>{g.young.amount ? inr(g.young.amount) : "—"}</td>
                        </>
                      )}
                      <td>{t.eggs.toLocaleString("en-IN")}{same ? "" : " ⚠"}</td>
                      <td>{t.amount ? inr(t.amount) : "—"}</td>
                      <td>{localByMonth.get(mk)?.eggs ? localByMonth.get(mk)!.eggs.toLocaleString("en-IN") : "—"}</td>
                      <td>{localByMonth.get(mk)?.amount ? inr(localByMonth.get(mk)!.amount) : "—"}</td>
                      <td>{waiting ? waiting.toLocaleString("en-IN") : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {whole ? (
            <p className="muted an-sub">
              On this farm a flock&apos;s eggs go to the big or the small egg ledger by the page it is written on, and a flock can move between the pages, so sales are not split into main and young flocks. Big and small eggs sold are shown apart, and both are revenue (whole farm = big + small).
            </p>
          ) : (
          <p className="muted an-sub">
            Big eggs are sold from the main flocks, small eggs from the young flocks (from {youngFrom ?? "the day a young flock starts"}; before that the small eggs were the main flocks&apos; graded small eggs). Check: main + young = whole farm in every month{months.every((mk) => { const t = byMonth.get(mk) ?? { eggs: 0, amount: 0 }; const g = byMonthGroup.get(mk); return !g || (g.main.eggs + g.young.eggs === t.eggs && Math.abs(g.main.amount + g.young.amount - t.amount) < 0.5); }) ? " ✓" : " — ⚠ a month does not add up"}.
          </p>
          )}

          <h2>Who got the eggs</h2>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Recipient</th><th>Sales</th><th>Eggs</th><th>Amount</th><th>Average price per egg</th></tr></thead>
              <tbody>
                {RECIPIENTS.map((r) => {
                  const mine = sales.filter((x) => x.recipient === r.key);
                  if (mine.length === 0) return null;
                  const eggs = mine.reduce((t, x) => t + (x.eggs_quantity ?? 0), 0);
                  const amt = mine.reduce((t, x) => t + num(x.amount), 0);
                  return (
                    <tr key={r.key}><td>{r.label}</td><td>{mine.length}</td><td>{eggs.toLocaleString("en-IN")}</td><td>{inr(amt)}</td><td>{eggs ? (amt / eggs).toFixed(2) : "—"}</td></tr>
                  );
                })}
                {sales.some((x) => !x.recipient) && (
                  <tr><td>Not set</td><td>{sales.filter((x) => !x.recipient).length}</td><td colSpan={3} className="muted">open a sale and choose who got the eggs</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="muted an-sub">The recipient never changes a price. {sizeRule ? `A saved sale keeps the kind and price stored with it. ${sizeRule}` : whole ? "Each sale's kind (Farmfresh or local) is the one stored with it; Farmfresh = the day's rate − ₹0.03 an egg, local = the rate + ₹0.01." : <>A sale to a Yash P.F. farm is priced like a Farmfresh sale: the day&apos;s selling price.</>} If the day&apos;s rate changes later (for example when a subsidy arrives), use <Link href="/sales/reprice">Re-price a day</Link>.</p>

          <h2>Sales</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Who got the eggs</th>
                  <th>Kind</th>
                  <th>Grade</th>
                  <th>Eggs</th>
                  <th>Trays</th>
                  <th>Price/egg</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((s, i) => {
                  const isLastOfDay = i === sales.length - 1 || sales[i + 1].date !== s.date;
                  const dayTotal = byDay.get(s.date);
                  return (
                    <Fragment key={s.id}>
                      <tr>
                        <td>
                          <Link href={`/sales/${s.id}`}>{dmy(s.date)}</Link>
                        </td>
                        <td>{recipientLabel(s.recipient)}{s.buyer_or_recipient && !["Farmfresh", "Local"].includes(s.buyer_or_recipient) ? <span className="muted"> · {s.buyer_or_recipient}</span> : null} <Link href={`/sales/${s.id}`} className="muted an-tiny">change</Link></td>
                        <td>{s.transaction_type === "sale_farmfresh" ? "Farmfresh" : s.transaction_type === "other" || s.transaction_type === "local" ? "Local" : (s.transaction_type?.replaceAll("_", " ") ?? "—")}</td>
                        <td>{s.grade ?? "—"}</td>
                        <td>{s.eggs_quantity?.toLocaleString("en-IN") ?? "—"}</td>
                        <td>{s.trays_quantity ?? "—"}</td>
                        <td>{s.price_per_unit ?? "—"}</td>
                        <td>{s.amount ? inr(num(s.amount)) : "—"}</td>
                      </tr>
                      {isLastOfDay && dayTotal && (
                        <tr className="muted">
                          <td colSpan={4} style={{ textAlign: "right" }}>
                            Day total:
                          </td>
                          <td>{dayTotal.eggs.toLocaleString("en-IN")}</td>
                          <td></td>
                          <td></td>
                          <td>{inr(dayTotal.amount)}</td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      {unpriced.length > 0 && (
        <>
          <h2>Sale lines waiting for a rate ({unpriced.length})</h2>
          <p className="muted">
            These ledger lines are sales, but no BAFTA rate has been entered for their day, so no price or
            amount is shown — nothing is guessed. Enter the rate: the sales rows are created and priced the moment it is saved.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Buyer (as written)</th>
                  <th>Type</th>
                  <th>Grade</th>
                  <th>Eggs</th>
                  <th>Rate</th>
                </tr>
              </thead>
              <tbody>
                {unpriced.map((u) => (
                  <tr key={u.entryId}>
                    <td>{dmy(u.date)}</td>
                    <td>{u.label}</td>
                    <td>{sizeRule ? (classifySale({ category: u.category, label: u.label, eggs: u.eggs, farm }) === "local" ? "local" : "Farmfresh") : u.category === "local_sale" ? "local" : "Farmfresh / wholesaler"}</td>
                    <td>{u.section}</td>
                    <td>{u.eggs.toLocaleString("en-IN")}</td>
                    <td>{u.hasRate ? "entered — open Rates to create the row" : "not entered"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <h2>Bird sales</h2>
      {birdSales.length === 0 ? (
        <p className="card muted">No bird sales recorded.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Flock</th>
                <th>Birds</th>
                <th>₹ / bird</th>
                <th>Amount (INR)</th>
                <th>Buyer</th>
              </tr>
            </thead>
            <tbody>
              {birdSales.map((b) => (
                <tr key={b.id}>
                  <td>{dmy(b.date)}</td>
                  <td>{b.flockName}</td>
                  <td>{b.birds.toLocaleString("en-IN")}</td>
                  <td>{b.pricePerBird ?? "—"}</td>
                  <td>{b.amount != null ? inr(b.amount) : "—"}</td>
                  <td>
                    <form action={setBirdSaleBuyer.bind(null, b.id)} className="buyer-form">
                      <input type="text" name="buyer" defaultValue={b.buyer ?? ""} placeholder="not recorded" aria-label={`Buyer for ${b.flockName} ${b.date}`} maxLength={80} />
                      <button type="submit" className="btn-secondary an-small">Save</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th colSpan={2}>Total</th>
                <th>{birdSales.reduce((t, b) => t + b.birds, 0).toLocaleString("en-IN")}</th>
                <th></th>
                <th>{inr(birdTotal)}</th>
                <th></th>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <h2>Moved between {farmShort(farm)} and {other}</h2>
      <p className="muted an-sub">
        Birds that moved between Yash farm and Anil farm (the family farms next door). These are <b>transfers</b> — not sales and not losses — so they are not in the sales or revenue figures above. A move is written once, on the farm whose register shows it, and appears on both farms (out of one, into the other).
      </p>
      {anil.length === 0 ? (
        <p className="card muted">No movements to or from {other} recorded.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Date</th><th>Flock</th><th>Birds</th><th>Direction</th><th>Written on</th></tr>
            </thead>
            <tbody>
              {anil.map((m) => (
                <tr key={m.id}>
                  <td>{dmy(m.date)}</td>
                  <td>{m.flockName}</td>
                  <td>{Math.abs(m.birds).toLocaleString("en-IN")}</td>
                  <td>{m.birds < 0 ? `to ${other}` : `from ${other}`}</td>
                  <td>{m.recordedOn === farm ? "this farm's register" : `${farmShort(m.recordedOn)}'s register`}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th colSpan={2}>Total</th>
                <th colSpan={3}>{anilOut.toLocaleString("en-IN")} to {other}{anilIn ? ` · ${anilIn.toLocaleString("en-IN")} from ${other}` : ""}</th>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {eggMoves.length > 0 && (
        <details className="card" style={{ marginTop: "0.8rem" }}>
          <summary>Eggs moved between {farmShort(farm)} and {other} ({eggMoves.length} ledger line{eggMoves.length === 1 ? "" : "s"})</summary>
          <p className="muted an-tiny">A move is written once, in the egg ledger of the farm that wrote it, and is shown in both farms&apos; books. It is a transfer, not a sale: it is not in the sales or revenue figures above, and a line in {other}&apos;s ledger is not added to this farm&apos;s ledger.</p>
          <ul className="an-list">{eggMoves.map((m) => (<li key={m.entryId}>{m.text}</li>))}</ul>
        </details>
      )}
    </>
  );
}
