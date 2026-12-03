import { pool } from "@/lib/db";
import { FARMS, farmShort, farmSlug, otherFarm, type FarmCode } from "@/lib/farm";

// Two read-only lists the Sales page adds (V5 2.2):
//  - ledger "sale" / "local_sale" lines that have no sales row yet because no
//    BAFTA rate has been entered for their day (never priced with a guess); V22b: only in the farm's sale ledgers
//    (Anil farm: the big-egg ledger), since the other ledger's lines never get a row;
//  - bird sales: flock_movements of type 'sale' with a price per bird.

export interface UnpricedLedgerSale {
  entryId: number;
  date: string;
  section: string; // big / small = grade
  label: string;
  category: string;
  eggs: number;
  hasRate: boolean; // a rate exists for the day but the row has not been created yet
}

export async function listUnpricedLedgerSales(farm: FarmCode): Promise<UnpricedLedgerSale[]> {
  const { rows } = await pool.query(
    `SELECT e.id, s.date, s.section, e.label_as_written, e.category, -e.amount_eggs AS eggs,
            EXISTS (SELECT 1 FROM daily_egg_rates r WHERE r.date = s.date) AS has_rate
       FROM daily_egg_stock_entries e
       JOIN daily_egg_stock_summary s ON s.id = e.egg_stock_summary_id
      WHERE s.farm_code = $1 AND s.deleted_at IS NULL
        AND e.category IN ('sale', 'local_sale')
        AND e.linked_sale_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM sales x WHERE x.source_ledger_entry_id = e.id)
        AND s.section = ANY($2)
      ORDER BY s.date DESC, e.id`,
    [farm, FARMS[farm].saleLedgers]
  );
  return rows.map((r) => ({
    entryId: Number(r.id),
    date: r.date,
    section: r.section,
    label: r.label_as_written,
    category: r.category,
    eggs: r.eggs,
    hasRate: r.has_rate,
  }));
}

export interface BirdSale {
  id: number;
  date: string;
  flockName: string;
  registerNote: string | null;
  birds: number;
  pricePerBird: number | null;
  amount: number | null;
  buyer: string | null;
}

export async function listBirdSales(farm: FarmCode): Promise<BirdSale[]> {
  const { rows } = await pool.query(
    `SELECT m.id, m.date, f.display_label AS flock_name, m.register_note, m.birds_change,
            m.price_per_bird, m.buyer
       FROM flock_movements m JOIN flocks f USING (flock_internal_id)
      WHERE m.farm_code = $1 AND m.movement_type = 'sale'
      ORDER BY m.date DESC, m.id`,
    [farm]
  );
  return rows.map((r) => {
    const birds = Math.abs(r.birds_change);
    const price = r.price_per_bird != null ? Number(r.price_per_bird) : null;
    return {
      id: Number(r.id),
      date: r.date,
      flockName: r.flock_name,
      registerNote: r.register_note,
      birds,
      pricePerBird: price,
      amount: price != null ? birds * price : null,
      buyer: r.buyer,
    };
  });
}

export interface CrossFarmMove {
  id: number;
  date: string;
  flockName: string;
  /** signed, from the point of view of the farm on screen: negative = left this farm for the other, positive = came from it */
  birds: number;
  reason: string | null;
  /** the farm whose register (and flock) the move is written on: a move is recorded ONCE and shown on both farms */
  recordedOn: FarmCode;
}

// V22 A7: birds that moved between Yash farm and Anil farm (the family farms next door), seen from `farm`. They are TRANSFERS:
// never a sale, never a loss. A move is recorded once, on the farm whose flock it is (buyer or reason names the other farm);
// the other farm sees the same row the other way round ("from Yash farm" on Anil farm). When both registers wrote their own
// side (the same day and the same number of birds), it is shown once, from this farm's row.
export async function listCrossFarmMoves(farm: FarmCode): Promise<CrossFarmMove[]> {
  const other = otherFarm(farm);
  const { rows } = await pool.query(
    `SELECT m.id, m.date::text AS date, m.farm_code, f.display_label AS flock_name, m.birds_change, m.reason
       FROM flock_movements m JOIN flocks f USING (flock_internal_id)
      WHERE m.movement_type <> 'sale'
        AND ((m.farm_code = $1 AND (m.buyer ILIKE $3 OR m.reason ILIKE $3))
          OR (m.farm_code = $2 AND (m.buyer ILIKE $4 OR m.reason ILIKE $4)))
      ORDER BY m.date DESC, m.id DESC`,
    [farm, other, `%${farmSlug(other)}%`, `%${farmSlug(farm)}%`]
  );
  const own = rows.filter((r) => r.farm_code === farm);
  const key = (date: string, n: number) => `${date}|${Math.abs(n)}`;
  const ownKeys = new Set(own.map((r) => key(r.date, r.birds_change)));
  const out: CrossFarmMove[] = [];
  for (const r of rows) {
    const mine = r.farm_code === farm;
    if (!mine && ownKeys.has(key(r.date, r.birds_change))) continue; // both registers wrote it: shown once
    out.push({
      id: Number(r.id),
      date: r.date,
      flockName: mine ? r.flock_name : `${farmShort(other)} ${r.flock_name}`,
      birds: mine ? r.birds_change : -r.birds_change,
      reason: r.reason,
      recordedOn: mine ? farm : other,
    });
  }
  return out;
}

/** First day a young-segment flock reports (the small ledger and small-egg sales belong to the young group from then on). */
export async function youngStartDate(farm: FarmCode): Promise<string | null> {
  const { rows } = await pool.query(
    `SELECT min(d.date)::text AS d FROM daily_production d JOIN flocks f USING (flock_internal_id)
      WHERE d.farm_code = $1 AND d.deleted_at IS NULL AND f.segment = 'young'`,
    [farm]
  );
  return rows[0]?.d ?? null;
}
