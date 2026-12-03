import { pool } from "@/lib/db";
import { farmShort, otherFarm, type FarmCode } from "@/lib/farm";

// Bird movements the day-to-day count chain (or a margin note the reader
// found) couldn't explain on its own, open for the owner's one-tap review —
// see migration 0021 for the full column meanings and db/DECISIONS.md for
// why "another flock / Anil farm / sold / culled" are the resolution
// choices (ground rules: a margin note with no written destination must
// never be silently guessed at, and Anil farm is a real destination, never
// treated as a loss).

export interface OpenFlockMovement {
  id: number;
  date: string;
  flock_internal_id: string;
  flock_label: string;
  birds_change: number;
  movement_type: string;
  register_note: string | null;
  source: string;
}

export async function listOpenFlockMovements(farm: FarmCode): Promise<OpenFlockMovement[]> {
  const { rows } = await pool.query<OpenFlockMovement>(
    `SELECT fm.id, fm.date, fm.flock_internal_id, f.display_label AS flock_label,
            fm.birds_change, fm.movement_type, fm.register_note, fm.source
       FROM flock_movements fm
       JOIN flocks f ON f.flock_internal_id = fm.flock_internal_id
      WHERE fm.farm_code = $1 AND fm.needs_review = true AND fm.reviewed_by_owner = false
      ORDER BY fm.date DESC, fm.id`,
    [farm]
  );
  return rows;
}

// Every resolution function below only ever updates the ONE row being
// resolved — never the counterpart flock's own side of a transfer, even
// when one might plausibly exist. Guessing which (if any) of the
// counterpart's own rows this matches would be exactly the kind of silent
// assumption the ground rules rule out; if the counterpart flock has its
// own open movement, the owner resolves that separately, the same way.

export async function resolveFlockMovementAsTransfer(
  farm: FarmCode,
  id: number,
  counterpartFlockId: string
): Promise<void> {
  await pool.query(
    `UPDATE flock_movements
        SET movement_type = CASE WHEN birds_change < 0 THEN 'transfer_out' ELSE 'transfer_in' END,
            counterpart_flock_id = $2,
            reason = 'Moved to/from another flock (owner confirmed)',
            needs_review = false,
            reviewed_by_owner = true
      WHERE id = $1 AND farm_code = $3`,
    [id, counterpartFlockId, farm]
  );
}

// The other farm (Anil farm seen from Yash farm, Yash farm seen from Anil farm) is a sister farm, not a flock row — named in
// `buyer` (reused generically for "the counterpart's name when it isn't a flock", whichever the direction), per the ground
// rules: never a loss, never a sale, never an invented flock row. V22: it works both ways, and the move is recorded ONCE: the
// other farm's screens show it from this row (lib/salesExtra.ts listCrossFarmMoves).
export async function resolveFlockMovementAsOtherFarm(farm: FarmCode, id: number): Promise<void> {
  const other = farmShort(otherFarm(farm));
  await pool.query(
    `UPDATE flock_movements
        SET movement_type = CASE WHEN birds_change < 0 THEN 'transfer_out' ELSE 'transfer_in' END,
            buyer = $3,
            reason = 'Shifted to/from ' || $3 || ' (owner confirmed)',
            needs_review = false,
            reviewed_by_owner = true
      WHERE id = $1 AND farm_code = $2`,
    [id, farm, other]
  );
}

// A sale is always an outflow — guarded by birds_change < 0 so this can
// never silently "sell in" birds that arrived.
export async function resolveFlockMovementAsSale(
  farm: FarmCode,
  id: number,
  pricePerBird: number | null
): Promise<void> {
  await pool.query(
    `UPDATE flock_movements
        SET movement_type = 'sale',
            price_per_bird = $2,
            reason = 'Sold (owner confirmed)',
            needs_review = false,
            reviewed_by_owner = true
      WHERE id = $1 AND farm_code = $3 AND birds_change < 0`,
    [id, pricePerBird, farm]
  );
}

// A purchase is always an inflow — birds bought from outside (not another
// flock, not Anil farm). Owner request, 2026-10-16 — named explicitly for
// BAB-4's own +800 case (2026-08-17), one of the one-tap choices alongside
// "another flock" and "Anil farm". Guarded by birds_change > 0, the mirror
// of the sale/cull guard below.
export async function resolveFlockMovementAsPurchased(farm: FarmCode, id: number): Promise<void> {
  await pool.query(
    `UPDATE flock_movements
        SET movement_type = 'unexplained_in',
            buyer = 'Purchased',
            reason = 'Purchased from outside (owner confirmed)',
            needs_review = false,
            reviewed_by_owner = true
      WHERE id = $1 AND farm_code = $2 AND birds_change > 0`,
    [id, farm]
  );
}

// Culling is always an outflow too — same guard as a sale.
export async function resolveFlockMovementAsCull(farm: FarmCode, id: number): Promise<void> {
  await pool.query(
    `UPDATE flock_movements
        SET movement_type = 'cull',
            reason = 'Culled (owner confirmed)',
            needs_review = false,
            reviewed_by_owner = true
      WHERE id = $1 AND farm_code = $2 AND birds_change < 0`,
    [id, farm]
  );
}

// The fifth, schema-supported option this task's own one-tap list didn't
// name but the existing data already uses (see BAB-2, 2026-08-22, -5,
// backfilled before this PR): the owner is confirming the written count
// itself is correct and nothing actually moved — the chain mismatch is
// just how the numbers landed, not evidence of a real bird movement. Never
// auto-applied; only ever a human's explicit answer, same as every other
// resolution here.
export async function resolveFlockMovementAsCountAdjustment(farm: FarmCode, id: number): Promise<void> {
  await pool.query(
    `UPDATE flock_movements
        SET movement_type = 'count_adjustment',
            reason = 'Confirmed correct as written — nothing moved (owner)',
            needs_review = false,
            reviewed_by_owner = true
      WHERE id = $1 AND farm_code = $2`,
    [id, farm]
  );
}
