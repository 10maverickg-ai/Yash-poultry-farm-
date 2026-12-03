import { pool } from "@/lib/db";
import type { FarmCode } from "@/lib/farm";
import { sortByLabel } from "@/lib/naturalSort";
import { sortByFeedStock } from "@/lib/feedStocks";

export interface FeedBagGroupRow {
  id: number;
  flock_group: string;
  opening_balance_bags: number | null;
  opening_balance_bags_original: number | null;
  produced_bags: number | null;
  produced_bags_original: number | null;
  total_bags: number | null;
  total_bags_original: number | null;
  consumed_bags: number | null;
  consumed_bags_original: number | null;
  mill_inventory_bags: number | null;
  mill_inventory_bags_original: number | null;
  shed_inventory_bags: number | null;
  shed_inventory_bags_original: number | null;
  closing_balance_bags: number | null;
  closing_balance_bags_original: number | null;
  auto_correction_note: string | null;
  flagged: boolean;
  flag_reason: string | null;
  linked_flock_ids: string[];
}

// Flocks whose label is effective on the date, each with that date's
// feed_bags (if a Daily Production row exists) — lets the entry form show a
// live "linked flocks total" preview against consumed_bags before saving.
export interface ActiveFlockOption {
  flock_internal_id: string;
  display_label: string;
  feed_bags: number | null;
}

export interface FeedBagStockDay {
  groups: FeedBagGroupRow[];
  activeFlocks: ActiveFlockOption[];
  knownGroupNames: string[];
}

export async function getFeedBagStockDay(farm: FarmCode, date: string): Promise<FeedBagStockDay> {
  const [groupsRes, flocksRes, namesRes] = await Promise.all([
    pool.query(
      `SELECT g.id, g.flock_group,
              g.opening_balance_bags, g.opening_balance_bags_original,
              g.produced_bags, g.produced_bags_original,
              g.total_bags, g.total_bags_original,
              g.consumed_bags, g.consumed_bags_original,
              g.mill_inventory_bags, g.mill_inventory_bags_original,
              g.shed_inventory_bags, g.shed_inventory_bags_original,
              g.closing_balance_bags, g.closing_balance_bags_original,
              g.auto_correction_note, g.flagged, g.flag_reason,
              coalesce(
                array_agg(l.flock_internal_id) FILTER (WHERE l.flock_internal_id IS NOT NULL),
                '{}'
              ) AS linked_flock_ids
         FROM daily_feed_bag_stock g
         LEFT JOIN daily_feed_bag_stock_flocks l ON l.feed_bag_stock_id = g.id
        WHERE g.farm_code = $1 AND g.date = $2 AND g.deleted_at IS NULL
        GROUP BY g.id
        ORDER BY g.flock_group`,
      [farm, date]
    ),
    pool.query(
      `SELECT h.display_label, f.flock_internal_id, dp.feed_bags
         FROM flock_label_history h
         JOIN flocks f USING (flock_internal_id)
         LEFT JOIN daily_production dp
           ON dp.flock_internal_id = f.flock_internal_id AND dp.date = $2
          AND dp.deleted_at IS NULL
        WHERE f.farm_code = $1
          AND h.effective_from <= $2
          AND (h.effective_to IS NULL OR h.effective_to >= $2)`,
      [farm, date]
    ),
    pool.query(
      `SELECT DISTINCT flock_group FROM daily_feed_bag_stock
        WHERE farm_code = $1 AND deleted_at IS NULL ORDER BY flock_group`,
      [farm]
    ),
  ]);

  return {
    // V22b: the register's order (Layer | New bird | Grower | Chick), any other group after them by name
    groups: sortByFeedStock(groupsRes.rows as FeedBagGroupRow[], (g) => g.flock_group),
    activeFlocks: sortByLabel(flocksRes.rows, (r) => r.display_label),
    knownGroupNames: sortByFeedStock(namesRes.rows.map((r) => String(r.flock_group)), (g) => g),
  };
}
