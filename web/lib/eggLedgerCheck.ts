import type { PoolClient } from "pg";
import { FARMS, type FarmCode } from "@/lib/farm";

// V22b: a farm whose flocks can move between the pages (FARMS[farm].eggLedgers === "farm", Anil farm) is not checked ledger
// by ledger against a fixed list of "its own page's" flocks, which is Yash farm's layout. Each flock row has ONE egg figure,
// the flock's total (daily_production.eggs_total); its eggs go to the ledger of the page the flock is written on (right page
// = big ledger, left page = small ledger; V22c: corrected, the rows are not "eggs I / eggs II"). So: the sum of all the day's
// flock totals = big ledger production + small ledger production. Run after a ledger is saved.
//  - The SQL check's per-ledger reason ("ledger and flock rows disagree …") is removed from both ledgers of the day; every
//    other reason (the ledger's own arithmetic, opening vs yesterday, trays of 30) stays.
//  - When both ledgers have a laid figure and they do not add up to the rows, both are flagged with one plain reason.
// Yash farm (eggLedgers "page") is never touched here.

export const WHOLE_FARM_PREFIX = "big + small ledgers";
const PER_LEDGER_PREFIX = "ledger and flock rows disagree";

export interface WholeFarmEggCheck {
  big: number | null;
  small: number | null;
  rows: number; // eggs on all the day's flock rows
  ok: boolean | null; // null = a ledger or its laid figure is missing, nothing compared
}

/** The day's figures for the whole-farm check (read only). */
export async function wholeFarmEggCheck(db: Pick<PoolClient, "query">, farm: FarmCode, date: string): Promise<WholeFarmEggCheck> {
  const [led, rows] = await Promise.all([
    db.query(`SELECT section, total_eggs_produced FROM daily_egg_stock_summary WHERE farm_code = $1 AND date = $2 AND deleted_at IS NULL`, [farm, date]),
    db.query(`SELECT coalesce(sum(eggs_total), 0)::int AS eggs FROM daily_production WHERE farm_code = $1 AND date = $2 AND deleted_at IS NULL`, [farm, date]),
  ]);
  const laid = (sec: string) => {
    const r = led.rows.find((x) => x.section === sec);
    return r && r.total_eggs_produced != null ? Number(r.total_eggs_produced) : null;
  };
  const big = laid("big");
  const small = laid("small");
  const eggs = Number(rows.rows[0].eggs);
  return { big, small, rows: eggs, ok: big == null || small == null ? null : big + small === eggs };
}

export const wholeFarmEggWords = (c: WholeFarmEggCheck): string =>
  `${WHOLE_FARM_PREFIX}: big ${c.big?.toLocaleString("en-IN")} + small ${c.small?.toLocaleString("en-IN")} = ${((c.big ?? 0) + (c.small ?? 0)).toLocaleString("en-IN")} eggs laid, but the flock rows add up to ${c.rows.toLocaleString("en-IN")} (difference ${(c.big ?? 0) + (c.small ?? 0) - c.rows > 0 ? "+" : "−"}${Math.abs((c.big ?? 0) + (c.small ?? 0) - c.rows).toLocaleString("en-IN")})`;

export async function applyWholeFarmEggCheck(client: PoolClient, farm: FarmCode, date: string): Promise<WholeFarmEggCheck | null> {
  if (FARMS[farm].eggLedgers !== "farm") return null;
  const c = await wholeFarmEggCheck(client, farm, date);
  const extra = c.ok === false ? wholeFarmEggWords(c) : null;
  await client.query(
    `UPDATE daily_egg_stock_summary s
        SET flagged = cardinality(v.reasons) > 0,
            flag_reason = nullif(array_to_string(v.reasons, '; '), '')
       FROM (SELECT x.id,
                    array(SELECT r FROM unnest(string_to_array(coalesce(x.flag_reason, ''), '; ')) AS r
                           WHERE r <> '' AND r NOT LIKE $3 || '%' AND r NOT LIKE $4 || '%')
                    || CASE WHEN $5::text IS NULL THEN '{}'::text[] ELSE ARRAY[$5::text] END AS reasons
               FROM daily_egg_stock_summary x
              WHERE x.farm_code = $1 AND x.date = $2 AND x.deleted_at IS NULL) v
      WHERE s.id = v.id`,
    [farm, date, PER_LEDGER_PREFIX, WHOLE_FARM_PREFIX, extra]
  );
  return c;
}
