import type { PoolClient } from "pg";
import { pool, withTransaction } from "@/lib/db";
import { FARM_CODES, type FarmCode } from "@/lib/farm";
import { rateNumbers } from "./parse";
import { syncSaleForEntry } from "@/lib/salesSync";
import { rateFor } from "./lookup";
import { addCount, countAtOldRate, noCount, priceWaitingSales, type FarmCount } from "./autoPrice";
import type { EntryCategory, EggStockSection } from "@/lib/eggstock-types";

export interface StoredRate {
  date: string;
  bafta: number; // effective per-egg rate as stored (after subsidy)
  per100: number | null;
  subsidyPaise: number;
  original: string | null;
  source: string | null;
}

export { rateFor, CARRY_DAYS } from "./lookup";
export type { RateForDay } from "./lookup";

export async function listRates(limit = 60): Promise<StoredRate[]> {
  const { rows } = await pool.query(
    `SELECT date, bafta_rate, rate_per_100, subsidy_paise, original_text, source
       FROM daily_egg_rates ORDER BY date DESC LIMIT $1`,
    [limit]
  );
  return rows.map((r) => ({
    date: r.date,
    bafta: Number(r.bafta_rate),
    per100: r.rate_per_100 != null ? Number(r.rate_per_100) : null,
    subsidyPaise: r.subsidy_paise ?? 0,
    original: r.original_text,
    source: r.source,
  }));
}

export async function existingRateDates(dates: string[]): Promise<Map<string, number>> {
  if (dates.length === 0) return new Map();
  const { rows } = await pool.query(`SELECT date, bafta_rate FROM daily_egg_rates WHERE date = ANY($1::date[])`, [dates]);
  return new Map(rows.map((r) => [r.date, Number(r.bafta_rate)]));
}

export interface RateToSave {
  date: string;
  per100: number;
  subsidyPaise: number;
  original: string;
  dateInMessage: string | null;
  source?: string; // where the numbers came from (pasted BAFTA message, or the owner's own net price list)
}

/** V23 C: a rate that replaced another one (own or carried) for a day, with the sales still at the old rate's price. */
export interface RateCorrection { date: string; oldRate: number; newRate: number; atOld: FarmCount }

/**
 * Saves rates (replacing the same day's rate if there is one), creates the missing sales rows for those days from the ledger
 * lines, and (V23 C) gives a price to every sale of those days that is still waiting for one (both farms; the next 3 days
 * too while they have no rate of their own). A price already there is never changed: when a rate is corrected, the sales
 * priced with the old rate are only counted (`corrections`), and the owner decides.
 */
export async function saveRates(entries: RateToSave[]): Promise<{ saved: number; salesCreated: number; priced: FarmCount; corrections: RateCorrection[] }> {
  let salesCreated = 0;
  const priced = noCount();
  const corrections: RateCorrection[] = [];
  await withTransaction(async (client) => {
    const before = new Map<string, number>();
    for (const e of entries) {
      const r = await rateFor(client, e.date);
      if (r) before.set(e.date, r.rate);
    }
    for (const e of entries) {
      const n = rateNumbers(e.per100, e.subsidyPaise);
      await client.query(
        `INSERT INTO daily_egg_rates
           (date, bafta_rate, source, rate_per_100, subsidy_paise, original_text, date_in_message, carried_forward)
         VALUES ($1,$2,$7,$3,$4,$5,$6,false)
         ON CONFLICT (date) DO UPDATE SET
           bafta_rate = EXCLUDED.bafta_rate,
           source = EXCLUDED.source, rate_per_100 = EXCLUDED.rate_per_100, subsidy_paise = EXCLUDED.subsidy_paise,
           original_text = EXCLUDED.original_text, date_in_message = EXCLUDED.date_in_message, carried_forward = false`,
        [e.date, n.effective, e.per100, e.subsidyPaise, e.original, e.dateInMessage, e.source ?? "pasted rate message"]
      );
    }
    // V22: one rate for both farms, so both farms' ledger sales of that day get their price
    for (const e of entries)
      for (const farm of FARM_CODES) {
        const made = await createMissingSalesForDate(farm, client, e.date);
        salesCreated += made.created;
        addCount(priced, farm, made.priced);
      }
    // V23 C: sales already saved without a price (no rate then) get it now
    for (const e of entries) {
      const p = await priceWaitingSales(client, e.date);
      for (const farm of FARM_CODES) addCount(priced, farm, p.byFarm[farm]);
    }
    for (const e of entries) {
      const old = before.get(e.date);
      const now = rateNumbers(e.per100, e.subsidyPaise).effective;
      if (old == null || Math.abs(old - now) < 0.005) continue;
      const atOld = await countAtOldRate(client, e.date, old);
      if (atOld.total > 0) corrections.push({ date: e.date, oldRate: old, newRate: now, atOld });
    }
  });
  return { saved: entries.length, salesCreated, priced, corrections };
}

/** Creates a sales row for every ledger sale/local_sale line of `date` that has none yet (big and small egg ledgers); `priced` = rows made with a price. */
export async function createMissingSalesForDate(farm: FarmCode, client: PoolClient, date: string): Promise<{ created: number; priced: number }> {
  const { rows } = await client.query(
    `SELECT e.id, e.category, e.label_as_written, e.amount_eggs, e.linked_sale_id, s.section
       FROM daily_egg_stock_entries e
       JOIN daily_egg_stock_summary s ON s.id = e.egg_stock_summary_id
      WHERE s.farm_code = $1 AND s.date = $2 AND s.deleted_at IS NULL
        AND e.category IN ('sale','local_sale') AND e.linked_sale_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM sales x WHERE x.source_ledger_entry_id = e.id)
      ORDER BY e.id`,
    [farm, date]
  );
  for (const r of rows) {
    await syncSaleForEntry(
      client,
      { id: Number(r.id), category: r.category as EntryCategory, labelAsWritten: r.label_as_written, amountEggsSigned: r.amount_eggs, linkedSaleId: null },
      date,
      r.section as EggStockSection,
      farm
    );
  }
  if (rows.length === 0) return { created: 0, priced: 0 };
  const p = await client.query(`SELECT count(*)::int AS n FROM sales WHERE source_ledger_entry_id = ANY($1::bigint[]) AND price_per_unit IS NOT NULL`, [rows.map((r) => Number(r.id))]);
  return { created: rows.length, priced: Number(p.rows[0].n) };
}
