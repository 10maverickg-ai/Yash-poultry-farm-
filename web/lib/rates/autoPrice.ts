// V23 C (owner, 4 Dec 2026): prices fill in by themselves. When a daily egg rate is saved (typed, pasted from the SMS or read
// from a screenshot), every sale that is still waiting for a price gets one at once, on both farms, big and small eggs, with
// the usual rule (Farmfresh = rate − 0.03, local = rate + 0.01; the kind stored on the sale decides, so Anil farm's size and
// Javed rules stay as they were when the sale was saved). Only EMPTY prices are filled: a price already there (made by the
// app, or typed by hand on the sale's page) is never changed. When a rate is CORRECTED, the sales priced with the old rate
// are counted and the owner is asked before anything is re-priced.
import type { PoolClient } from "pg";
import { FARM_CODES, FARMS, type FarmCode } from "@/lib/farm";
import { rateFor, CARRY_DAYS } from "./lookup";
import { salePrice, type SaleKind } from "./parse";

type Q = Pick<PoolClient, "query">;

/** The kinds of sales row the app prices (gifts, staff eggs and wholesaler rows have no rate rule and are never priced). */
export const PRICED_TYPES = ["sale_farmfresh", "local", "other"] as const;
const kindOf = (t: string): SaleKind => (t === "sale_farmfresh" ? "farmfresh" : "local");
const addDays = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const r2 = (x: number) => Math.round(x * 100) / 100;

export interface FarmCount { total: number; byFarm: Record<FarmCode, number> }
export const noCount = (): FarmCount => ({ total: 0, byFarm: Object.fromEntries(FARM_CODES.map((f) => [f, 0])) as Record<FarmCode, number> });
export function addCount(a: FarmCount, farm: FarmCode, n = 1): void {
  a.total += n;
  a.byFarm[farm] = (a.byFarm[farm] ?? 0) + n;
}

/** "Yash farm 7, Anil farm 5" (farms with none are left out). */
export function farmCountWords(c: FarmCount): string {
  return FARM_CODES.filter((f) => c.byFarm[f] > 0).map((f) => `${FARMS[f].short} ${c.byFarm[f]}`).join(", ");
}

/** The days a rate saved for `rateDate` prices: that day, and the next CARRY_DAYS days that have no rate of their own. */
async function daysOfRate(db: Q, rateDate: string): Promise<{ date: string; rate: number }[]> {
  const out: { date: string; rate: number }[] = [];
  for (let k = 0; k <= CARRY_DAYS; k++) {
    const d = addDays(rateDate, k);
    const r = await rateFor(db, d);
    if (r && r.rateDate === rateDate) out.push({ date: d, rate: r.rate });
  }
  return out;
}

/** Gives a price to every sale of the rate's days that has none (no price and no amount). Returns how many, per farm. */
export async function priceWaitingSales(db: Q, rateDate: string): Promise<FarmCount> {
  const count = noCount();
  for (const { date, rate } of await daysOfRate(db, rateDate)) {
    const { rows } = await db.query(
      `SELECT id, farm_code, transaction_type::text AS t, eggs_quantity FROM sales
        WHERE date = $1 AND price_per_unit IS NULL AND amount IS NULL AND eggs_quantity > 0 AND transaction_type::text = ANY($2)
        ORDER BY id`,
      [date, PRICED_TYPES]
    );
    for (const s of rows) {
      const price = salePrice(rate, kindOf(s.t));
      const res = await db.query(`UPDATE sales SET price_per_unit = $2, amount = $3 WHERE id = $1 AND price_per_unit IS NULL AND amount IS NULL`, [s.id, price, r2(Number(s.eggs_quantity) * price)]);
      if (res.rowCount) addCount(count, s.farm_code as FarmCode);
    }
  }
  return count;
}

/** Sales of the rate's days whose price is exactly what the OLD rate gave (a price typed by hand that differs is not one). */
async function atOldRate(db: Q, rateDate: string, oldRate: number): Promise<{ id: number; farm: FarmCode; kind: SaleKind; eggs: number }[]> {
  const out: { id: number; farm: FarmCode; kind: SaleKind; eggs: number }[] = [];
  for (const { date } of await daysOfRate(db, rateDate)) {
    const { rows } = await db.query(
      `SELECT id, farm_code, transaction_type::text AS t, eggs_quantity, price_per_unit FROM sales
        WHERE date = $1 AND price_per_unit IS NOT NULL AND eggs_quantity > 0 AND transaction_type::text = ANY($2) ORDER BY id`,
      [date, PRICED_TYPES]
    );
    for (const s of rows) {
      const kind = kindOf(s.t);
      if (Math.abs(Number(s.price_per_unit) - salePrice(oldRate, kind)) < 0.005) out.push({ id: Number(s.id), farm: s.farm_code as FarmCode, kind, eggs: Number(s.eggs_quantity) });
    }
  }
  return out;
}

export async function countAtOldRate(db: Q, rateDate: string, oldRate: number): Promise<FarmCount> {
  const c = noCount();
  for (const s of await atOldRate(db, rateDate, oldRate)) addCount(c, s.farm);
  return c;
}

/** The owner pressed "Re-price them": the sales still at the old rate's price get the corrected rate's price. Nothing else moves. */
export async function repriceFromOldRate(db: Q, rateDate: string, oldRate: number): Promise<{ ok: true; count: FarmCount } | { ok: false; message: string }> {
  const own = await rateFor(db, rateDate);
  if (!own || own.carried) return { ok: false, message: "There is no rate saved for that day any more, so nothing was re-priced." };
  if (Math.abs(own.rate - oldRate) < 0.005) return { ok: false, message: "The rate is the same as before, so nothing needs re-pricing." };
  const count = noCount();
  for (const s of await atOldRate(db, rateDate, oldRate)) {
    const price = salePrice(own.rate, s.kind);
    await db.query(`UPDATE sales SET price_per_unit = $2, amount = $3 WHERE id = $1`, [s.id, price, r2(s.eggs * price)]);
    addCount(count, s.farm);
  }
  return { ok: true, count };
}
