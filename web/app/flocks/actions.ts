"use server";

import { writeFarm } from "@/lib/farmRequest";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { pool, withTransaction } from "@/lib/db";
import {
  type ActionState,
  errorMessage,
  formValues,
  optDate,
  optInt,
  optStr,
} from "@/lib/forms";

const STAGE_ORDER = ["chick", "grower", "pre_lay", "layer"] as const;

function done(path: string): never {
  revalidatePath("/flocks");
  redirect(path);
}

// ---------------------------------------------------------------------------
// Create flock — also opens its first flock_label_history row, so label
// resolution works from day one.
// ---------------------------------------------------------------------------
export async function createFlock(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const farm = await writeFarm();
    const displayLabel = optStr(formData, "display_label");
    if (!displayLabel) throw new Error("Display label is required");
    const placementDate = optDate(formData, "placement_date");
    const labelFrom = placementDate ?? new Date().toISOString().slice(0, 10);

    await withTransaction(async (client) => {
      // V22: a flock kept in two sheds has one row per shed (Anil farm's register: BAB-II in Shed 5 and in Shed 2), so the
      // same label is refused only in the same shed, or when a shed is missing and the two rows could not be told apart
      const shed = optStr(formData, "current_shed");
      const { rows } = await client.query(
        `SELECT current_shed FROM flocks
          WHERE farm_code = $1 AND display_label = $2 AND status = 'active'`,
        [farm, displayLabel]
      );
      if (rows.some((r) => !shed || !r.current_shed || r.current_shed === shed))
        throw new Error(
          shed && rows.every((r) => r.current_shed)
            ? `An active flock "${displayLabel}" is already in this shed. Use the renumbering form if labels are shifting.`
            : `An active flock already uses label "${displayLabel}". If it is the same flock kept in another shed, choose the shed for both rows so they can be told apart; use the renumbering form if labels are shifting.`
        );

      const inserted = await client.query(
        `INSERT INTO flocks (farm_code, display_label, breed, placement_date,
             source_hatchery, hatchery_bill_photo_url, initial_chick_count,
             current_bird_count, current_shed, current_stage, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         RETURNING flock_internal_id`,
        [
          farm,
          displayLabel,
          optStr(formData, "breed"),
          placementDate,
          optStr(formData, "source_hatchery"),
          optStr(formData, "hatchery_bill_photo_url"),
          optInt(formData, "initial_chick_count"),
          optInt(formData, "current_bird_count") ??
            optInt(formData, "initial_chick_count"),
          optStr(formData, "current_shed"),
          optStr(formData, "current_stage"),
          optStr(formData, "notes"),
        ]
      );

      await client.query(
        `INSERT INTO flock_label_history (flock_internal_id, display_label, effective_from)
         VALUES ($1, $2, $3)`,
        [inserted.rows[0].flock_internal_id, displayLabel, labelFrom]
      );
    });
  } catch (err) {
    return { error: errorMessage(err), values: formValues(formData) };
  }
  done("/flocks");
}

// ---------------------------------------------------------------------------
// Edit flock details. A changed display_label here is a same-flock correction
// (typo fix): it updates the flock AND its open label-history row in place.
// Label REASSIGNMENT between flocks must go through the renumbering form.
// ---------------------------------------------------------------------------
export async function updateFlock(
  flockId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const farm = await writeFarm();
    const displayLabel = optStr(formData, "display_label");
    if (!displayLabel) throw new Error("Display label is required");

    await withTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT display_label FROM flocks WHERE flock_internal_id = $1 AND farm_code = $2 FOR UPDATE`,
        [flockId, farm]
      );
      if (rows.length === 0) throw new Error("Flock not found");
      const oldLabel: string = rows[0].display_label;

      await client.query(
        `UPDATE flocks
            SET display_label = $2, breed = $3, placement_date = $4,
                source_hatchery = $5, hatchery_bill_photo_url = $6,
                initial_chick_count = $7, current_bird_count = $8,
                current_shed = $9, notes = $10,
                placement_is_chick_date = $11,
                placement_date_confirmed = CASE WHEN $12 THEN true ELSE placement_date_confirmed END
          WHERE flock_internal_id = $1 AND farm_code = $13`,
        [
          flockId,
          displayLabel,
          optStr(formData, "breed"),
          optDate(formData, "placement_date"),
          optStr(formData, "source_hatchery"),
          optStr(formData, "hatchery_bill_photo_url"),
          optInt(formData, "initial_chick_count"),
          optInt(formData, "current_bird_count"),
          optStr(formData, "current_shed"),
          optStr(formData, "notes"),
          formData.get("placement_is_chick_date") === "on",
          formData.get("placement_date_confirmed") === "on",
          farm,
        ]
      );

      if (displayLabel !== oldLabel) {
        await client.query(
          `UPDATE flock_label_history
              SET display_label = $2
            WHERE flock_internal_id = $1 AND effective_to IS NULL`,
          [flockId, displayLabel]
        );
      }
    });
  } catch (err) {
    return { error: errorMessage(err), values: formValues(formData) };
  }
  done(`/flocks/${flockId}`);
}

// ---------------------------------------------------------------------------
// Stage transition: forward-only (chick → grower → layer — birds never move
// back). Sets current_stage and records the date under the spec's jsonb
// shape, e.g. {"chick_to_grower": "...", "grower_to_layer": "..."}.
// ---------------------------------------------------------------------------
export async function transitionStage(
  flockId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const farm = await writeFarm();
    const newStage = optStr(formData, "new_stage");
    const transitionDate = optDate(formData, "transition_date");
    if (!newStage || !transitionDate)
      throw new Error("Both new stage and transition date are required");

    await withTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT current_stage FROM flocks WHERE flock_internal_id = $1 AND farm_code = $2 FOR UPDATE`,
        [flockId, farm]
      );
      if (rows.length === 0) throw new Error("Flock not found");
      const prev: string | null = rows[0].current_stage;

      if (prev) {
        const prevIdx = STAGE_ORDER.indexOf(prev as (typeof STAGE_ORDER)[number]);
        const newIdx = STAGE_ORDER.indexOf(newStage as (typeof STAGE_ORDER)[number]);
        if (newIdx <= prevIdx)
          throw new Error(
            `Stages only move forward (chick → grower → layer) — flock is already "${prev}"`
          );
        await client.query(
          `UPDATE flocks
              SET current_stage = $2,
                  stage_transition_dates =
                      coalesce(stage_transition_dates, '{}'::jsonb)
                      || jsonb_build_object($3::text, $4::text)
            WHERE flock_internal_id = $1 AND farm_code = $5`,
          [flockId, newStage, `${prev}_to_${newStage}`, transitionDate, farm]
        );
      } else {
        await client.query(
          `UPDATE flocks SET current_stage = $2 WHERE flock_internal_id = $1 AND farm_code = $3`,
          [flockId, newStage, farm]
        );
      }
    });
  } catch (err) {
    return { error: errorMessage(err), values: formValues(formData) };
  }
  done(`/flocks/${flockId}`);
}

// ---------------------------------------------------------------------------
// Stage CORRECTION — fixes a data-entry mistake, distinct from a transition:
// no lifecycle-order enforcement, no transition date recorded, and it never
// touches stage_transition_dates. Requires an explicit confirmation tick.
// ---------------------------------------------------------------------------
export async function correctStage(
  flockId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const farm = await writeFarm();
    const newStage = optStr(formData, "corrected_stage");
    if (!newStage || !STAGE_ORDER.includes(newStage as (typeof STAGE_ORDER)[number]))
      throw new Error("Choose the correct stage");
    if (!formData.get("confirm_correction"))
      throw new Error(
        "Tick the confirmation box — a correction rewrites the stage without recording a transition"
      );

    const res = await pool.query(
      `UPDATE flocks SET current_stage = $2
        WHERE flock_internal_id = $1 AND status = 'active' AND farm_code = $3`,
      [flockId, newStage, farm]
    );
    if (res.rowCount === 0) throw new Error("Flock not found or not active");
  } catch (err) {
    return { error: errorMessage(err), values: formValues(formData) };
  }
  done(`/flocks/${flockId}`);
}

// ---------------------------------------------------------------------------
// Depletion: flock fully sold off. Closes the open label-history row on the
// depletion date so the label stops resolving to this flock after that day
// (the freed label gets reassigned later via the renumbering form).
// ---------------------------------------------------------------------------
export async function depleteFlock(
  flockId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const farm = await writeFarm();
    const depletionDate = optDate(formData, "depletion_date");
    if (!depletionDate) throw new Error("Depletion date is required");

    await withTransaction(async (client) => {
      const res = await client.query(
        `UPDATE flocks
            SET status = 'depleted', depletion_date = $2
          WHERE flock_internal_id = $1 AND status = 'active' AND farm_code = $3`,
        [flockId, depletionDate, farm]
      );
      if (res.rowCount === 0) throw new Error("Flock not found or already depleted");
      await client.query(
        `UPDATE flock_label_history
            SET effective_to = $2
          WHERE flock_internal_id = $1 AND effective_to IS NULL`,
        [flockId, depletionDate]
      );
    });
  } catch (err) {
    return { error: errorMessage(err), values: formValues(formData) };
  }
  done(`/flocks/${flockId}`);
}

// ---------------------------------------------------------------------------
// Renumbering event: when the oldest flock is depleted, all younger flocks
// shift down one label. For every flock whose label changed: close the open
// history row the day before, open a new row from the effective date, update
// the flock's current label. This is THE mechanism that keeps old production
// rows pointing at the right flock.
// ---------------------------------------------------------------------------
export async function renumberFlocks(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const farm = await writeFarm();
    const effectiveFrom = optDate(formData, "effective_from");
    if (!effectiveFrom) throw new Error("Effective date is required");

    const newLabels = new Map<string, string>();
    for (const [key, value] of formData.entries()) {
      if (key.startsWith("label_") && typeof value === "string") {
        const label = value.trim();
        if (!label) throw new Error("Labels cannot be blank");
        newLabels.set(key.slice("label_".length), label);
      }
    }
    if (newLabels.size === 0) throw new Error("No flocks to renumber");

    const labels = [...newLabels.values()];
    if (new Set(labels).size !== labels.length)
      throw new Error("Two flocks cannot share the same label");

    await withTransaction(async (client) => {
      const { rows: active } = await client.query(
        `SELECT flock_internal_id, display_label FROM flocks
          WHERE farm_code = $1 AND status = 'active' FOR UPDATE`,
        [farm]
      );
      const currentById = new Map<string, string>(
        active.map((r) => [r.flock_internal_id, r.display_label])
      );

      for (const [flockId, newLabel] of newLabels) {
        const current = currentById.get(flockId);
        if (current === undefined)
          throw new Error("Form includes a flock that is not active — reload and retry");
        if (current === newLabel) continue;

        await client.query(
          `UPDATE flock_label_history
              SET effective_to = $2::date - 1
            WHERE flock_internal_id = $1 AND effective_to IS NULL`,
          [flockId, effectiveFrom]
        );
        await client.query(
          `INSERT INTO flock_label_history (flock_internal_id, display_label, effective_from)
           VALUES ($1, $2, $3)`,
          [flockId, newLabel, effectiveFrom]
        );
        await client.query(
          `UPDATE flocks SET display_label = $2 WHERE flock_internal_id = $1`,
          [flockId, newLabel]
        );
      }
    });
  } catch (err) {
    return { error: errorMessage(err), values: formValues(formData) };
  }
  done("/flocks");
}
