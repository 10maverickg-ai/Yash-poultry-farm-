import { pool } from "@/lib/db";
import type { FarmCode } from "@/lib/farm";
import { compareLabels } from "@/lib/naturalSort";
import { feedStockWords, isFeedStock } from "@/lib/feedStocks";

// Read-only records views (increment 5): recent rows per register so the
// owner can verify what's been entered, and the flagged queue — the seed of
// Phase 3's review queue, minus photos. Queue = flagged AND not yet
// reviewed; a flag clears by fixing the data on its entry screen (re-save
// re-validates) or by "mark reviewed" for flags that reflect a real event
// rather than a data error (e.g. a genuine mortality spike). Soft-deleted
// rows (owner request, 2026-09-28 — wrong or duplicate data cleared from
// /flagged) are excluded from every query below.

export interface DateFilter {
  from?: string; // YYYY-MM-DD, inclusive
  to?: string; // YYYY-MM-DD, inclusive
}

export interface ProductionRecord {
  id: number;
  date: string;
  display_label_as_written: string | null;
  shed_code: string | null;
  mortality: number | null;
  feed_bags: number | null;
  eggs_total: number | null;
  bird_population: number | null;
  hd_percent: string | null;
  flagged: boolean;
  flag_reason: string | null;
  reviewed_by_owner: boolean;
}

export async function listProductionRecords(farm: FarmCode, limit = 60): Promise<ProductionRecord[]> {
  const { rows } = await pool.query(
    `SELECT id, date, display_label_as_written, shed_code, mortality, feed_bags,
            eggs_total, bird_population, hd_percent, flagged, reviewed_by_owner,
            flag_reason
       FROM daily_production
      WHERE farm_code = $1 AND deleted_at IS NULL
      ORDER BY date DESC, display_label_as_written
      LIMIT $2`,
    [farm, limit]
  );
  // SQL's ORDER BY already picked the right LIMIT rows; re-sort just the
  // label tiebreak within each date to natural order (SQL string order put
  // BAB-10 between BAB-1 and BAB-2).
  return rows.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return compareLabels(a.display_label_as_written ?? "", b.display_label_as_written ?? "");
  });
}

export interface EggStockRecord {
  id: number;
  date: string;
  total_eggs_produced: number | null;
  grade_13_eggs: number | null;
  grade_14_eggs: number | null;
  grade_15_eggs: number | null;
  grade_15plus_eggs: number | null;
  closing_balance_eggs: number | null;
  closing_balance_trays: string | null;
  entry_count: number;
  flagged: boolean;
  flag_reason: string | null;
  reviewed_by_owner: boolean;
}

export async function listEggStockRecords(farm: FarmCode, limit = 60): Promise<EggStockRecord[]> {
  const { rows } = await pool.query(
    `SELECT s.id, s.date, s.total_eggs_produced, s.grade_13_eggs, s.grade_14_eggs,
            s.grade_15_eggs, s.grade_15plus_eggs, s.closing_balance_eggs,
            s.closing_balance_trays, s.flagged, s.flag_reason, s.reviewed_by_owner,
            (SELECT count(*)::int FROM daily_egg_stock_entries e
              WHERE e.egg_stock_summary_id = s.id) AS entry_count
       FROM daily_egg_stock_summary s
      WHERE s.farm_code = $1 AND s.deleted_at IS NULL
      ORDER BY s.date DESC
      LIMIT $2`,
    [farm, limit]
  );
  return rows;
}

export interface FeedStockRecord {
  id: number;
  date: string;
  material_name: string;
  opening_balance_kg: string | null;
  purchase_kg: string | null;
  consumed_kg: string | null;
  closing_balance_kg: string | null;
  flagged: boolean;
  flag_reason: string | null;
  reviewed_by_owner: boolean;
}

export async function listFeedStockRecords(farm: FarmCode, limit = 90): Promise<FeedStockRecord[]> {
  const { rows } = await pool.query(
    `SELECT id, date, material_name, opening_balance_kg, purchase_kg, consumed_kg,
            closing_balance_kg, flagged, flag_reason, reviewed_by_owner
       FROM feed_stock
      WHERE farm_code = $1
      ORDER BY date DESC, material_name
      LIMIT $2`,
    [farm, limit]
  );
  return rows;
}

// --- the flagged queue -------------------------------------------------------

export type FlaggedSource = "production" | "egg_stock" | "feed_stock" | "feed_bag_stock";

export interface FlaggedItem {
  source: FlaggedSource;
  id: number;
  date: string;
  title: string; // what the owner sees: flock label / "Egg stock" / material
  flag_reason: string | null;
  entry_href: string; // where to fix it
  source_photo_url: string | null; // set once Phase 3 extraction writes it
  // Daily Production rows written by photo extraction only — the model's
  // self-reported count of distinct flock-table blocks found in the source
  // photo. Lets the owner check a specific upload's diagnostics right here
  // instead of hunting through Vercel logs. Null for manual entries, rows
  // from before this column existed, or non-production sources.
  sections_found: number | null;
}

export async function listFlagged(farm: FarmCode, filter: DateFilter = {}): Promise<FlaggedItem[]> {
  // feed_stock (Table 6, mill-level raw material) extraction isn't wired up
  // yet (Phase 3 scope is Daily Production + the egg ledger/feed bag box —
  // owner request, 2026-10-19), so it has no deleted_at column — the date
  // filter still applies for consistent browsing, delete just isn't offered
  // for that one source.
  const [prod, egg, feed, feedBag] = await Promise.all([
    pool.query(
      `SELECT id, date, display_label_as_written AS label, flag_reason, source_photo_url, sections_found
         FROM daily_production
        WHERE farm_code = $1 AND flagged AND NOT reviewed_by_owner AND deleted_at IS NULL
          AND ($2::date IS NULL OR date >= $2) AND ($3::date IS NULL OR date <= $3)
        ORDER BY date DESC LIMIT 100`,
      [farm, filter.from ?? null, filter.to ?? null]
    ),
    pool.query(
      `SELECT id, date, section, flag_reason, source_photo_url
         FROM daily_egg_stock_summary
        WHERE farm_code = $1 AND flagged AND NOT reviewed_by_owner AND deleted_at IS NULL
          AND ($2::date IS NULL OR date >= $2) AND ($3::date IS NULL OR date <= $3)
        ORDER BY date DESC LIMIT 100`,
      [farm, filter.from ?? null, filter.to ?? null]
    ),
    pool.query(
      `SELECT id, date, material_name, flag_reason, source_photo_url
         FROM feed_stock
        WHERE farm_code = $1 AND flagged AND NOT reviewed_by_owner
          AND ($2::date IS NULL OR date >= $2) AND ($3::date IS NULL OR date <= $3)
        ORDER BY date DESC LIMIT 100`,
      [farm, filter.from ?? null, filter.to ?? null]
    ),
    pool.query(
      `SELECT id, date, flock_group, flag_reason, source_photo_url
         FROM daily_feed_bag_stock
        WHERE farm_code = $1 AND flagged AND NOT reviewed_by_owner AND deleted_at IS NULL
          AND ($2::date IS NULL OR date >= $2) AND ($3::date IS NULL OR date <= $3)
        ORDER BY date DESC LIMIT 100`,
      [farm, filter.from ?? null, filter.to ?? null]
    ),
  ]);

  const items: FlaggedItem[] = [
    ...prod.rows.map((r) => ({
      source: "production" as const,
      id: r.id,
      date: r.date,
      title: `Daily Production — ${r.label ?? "unknown flock"}`,
      flag_reason: r.flag_reason,
      entry_href: `/production?date=${r.date}`,
      source_photo_url: r.source_photo_url,
      sections_found: r.sections_found,
    })),
    ...egg.rows.map((r) => ({
      source: "egg_stock" as const,
      id: r.id,
      date: r.date,
      title: `Egg Stock Ledger (${r.section})`,
      flag_reason: r.flag_reason,
      entry_href: `/egg-stock?date=${r.date}`,
      source_photo_url: r.source_photo_url,
      sections_found: null,
    })),
    ...feed.rows.map((r) => ({
      source: "feed_stock" as const,
      id: r.id,
      date: r.date,
      title: `Feed Stock — ${r.material_name}`,
      flag_reason: r.flag_reason,
      entry_href: `/feed-stock?date=${r.date}`,
      source_photo_url: r.source_photo_url,
      sections_found: null,
    })),
    ...feedBag.rows.map((r) => ({
      source: "feed_bag_stock" as const,
      id: r.id,
      date: r.date,
      title: `Feed Bag Stock — ${isFeedStock(r.flock_group) ? feedStockWords(r.flock_group) : r.flock_group}`,
      flag_reason: r.flag_reason,
      entry_href: `/feed-bag-stock?date=${r.date}`,
      source_photo_url: r.source_photo_url,
      sections_found: null,
    })),
  ];
  return items.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export interface UnresolvedExtraction {
  id: number;
  register_type: string;
  date: string;
  display_label_as_written: string;
  shed_code: string | null;
  mortality: number | null;
  feed_bags: number | null;
  eggs_total: number | null;
  bird_population: number | null;
  hd_percent_written: string | null;
  source_photo_url: string | null;
  sections_found: number | null;
}

// Extracted rows whose label didn't match any flock active on that date,
// even after forgiving-formatting normalization (lib/extraction/flockMatch.ts)
// — raw numbers preserved, never discarded, waiting for the owner to pick
// the right flock on /flagged.
export async function listUnresolvedExtractions(
  farm: FarmCode,
  filter: DateFilter = {}
): Promise<UnresolvedExtraction[]> {
  const { rows } = await pool.query(
    `SELECT id, register_type, date, display_label_as_written, shed_code,
            mortality, feed_bags, eggs_total, bird_population, hd_percent_written,
            source_photo_url, sections_found
       FROM unresolved_extractions
      WHERE farm_code = $1 AND resolved_at IS NULL AND deleted_at IS NULL
        AND ($2::date IS NULL OR date >= $2) AND ($3::date IS NULL OR date <= $3)
      ORDER BY date DESC, display_label_as_written
      LIMIT 100`,
    [farm, filter.from ?? null, filter.to ?? null]
  );
  return rows;
}

export interface PageIssue {
  id: number;
  date: string;
  source_photo_url: string | null;
  issue_text: string;
}

// Page-level extraction checksum issues (lib/extraction/pageChecksum.ts) —
// belong to a whole upload, not any single flock, so they're not part of
// listFlagged above. Shown once as a banner at the top of /flagged rather
// than duplicated onto every flock row from that page (owner report,
// 2026-09-28).
export async function listOpenPageIssues(farm: FarmCode, filter: DateFilter = {}): Promise<PageIssue[]> {
  const { rows } = await pool.query(
    `SELECT id, date, source_photo_url, issue_text
       FROM daily_production_page_issues
      WHERE farm_code = $1 AND NOT reviewed_by_owner AND deleted_at IS NULL
        AND ($2::date IS NULL OR date >= $2) AND ($3::date IS NULL OR date <= $3)
      ORDER BY date DESC
      LIMIT 50`,
    [farm, filter.from ?? null, filter.to ?? null]
  );
  return rows;
}

// Egg-ledger/feed-box extraction failures (owner request, 2026-10-19) — the
// SEPARATE, best-effort vision call that runs after Daily Production has
// already saved. A failure here never touches Daily Production; this is
// how the owner sees "this upload's ledger/feed wasn't read, re-run it"
// without it being confused for an actual data problem — same banner
// pattern as listOpenPageIssues above, different table (migration 0020).
export async function listOpenLedgerExtractionIssues(farm: FarmCode, filter: DateFilter = {}): Promise<PageIssue[]> {
  const { rows } = await pool.query(
    `SELECT id, date, source_photo_url, issue_text
       FROM ledger_extraction_issues
      WHERE farm_code = $1 AND NOT reviewed_by_owner AND deleted_at IS NULL
        AND ($2::date IS NULL OR date >= $2) AND ($3::date IS NULL OR date <= $3)
      ORDER BY date DESC
      LIMIT 50`,
    [farm, filter.from ?? null, filter.to ?? null]
  );
  return rows;
}
