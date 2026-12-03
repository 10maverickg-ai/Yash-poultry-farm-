import { pool } from "@/lib/db";
import type { FarmCode } from "@/lib/farm";

// Two read-only lists the Sales page adds (V5 2.2):
//  - ledger "sale" / "local_sale" lines that have no sales row yet because no
//    BAFTA rate has been entered for their day (never priced with a guess);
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
      ORDER BY s.date DESC, e.id`,
    [farm]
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

export interface AnilMovement {
  id: number;
  date: string;
  flockName: string;
  birds: number; // signed: negative = left Yash farm for Anil farm, positive = came from Anil farm
  reason: string | null;
}

// Birds that went to (or came from) Anil farm — the family farm next door.
// They are TRANSFERS: never counted as a sale and never as a loss. A movement
// counts as Anil farm when its buyer/counterpart text or the owner's reason says so.
export async function listAnilMovements(farm: FarmCode): Promise<AnilMovement[]> {
  const { rows } = await pool.query(
    `SELECT m.id, m.date, f.display_label AS flock_name, m.birds_change, m.reason
       FROM flock_movements m JOIN flocks f USING (flock_internal_id)
      WHERE m.farm_code = $1 AND m.movement_type <> 'sale'
        AND (m.buyer ILIKE '%anil%' OR m.reason ILIKE '%anil%')
      ORDER BY m.date DESC, m.id DESC`,
    [farm]
  );
  return rows.map((r) => ({ id: Number(r.id), date: r.date, flockName: r.flock_name, birds: r.birds_change, reason: r.reason }));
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
