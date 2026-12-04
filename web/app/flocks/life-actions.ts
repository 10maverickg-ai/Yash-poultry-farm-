"use server";

import { writeFarm } from "@/lib/farmRequest";

import { createPlanForBatch } from "@/lib/medicines/chickStore";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { pool, withTransaction } from "@/lib/db";
import { hasChickBatchColumn } from "@/lib/flocklife/load";

const iso = /^\d{4}-\d{2}-\d{2}$/;
const STAGES = ["chick", "grower", "pre_lay", "layer", "moulting", "sold", "depleted"];
const ENUM_STAGES = ["chick", "grower", "pre_lay", "layer", "moulting"];

function back(path: string, msg: string, ok = false): never {
  revalidatePath(path.split("?")[0]);
  redirect(`${path}${path.includes("?") ? "&" : "?"}${ok ? "saved" : "error"}=${encodeURIComponent(msg)}`);
}

// Lifecycle: appends a dated stage event and closes the previous open one.
// Stages that exist in the flocks.current_stage enum also update that column.
export async function addStageEvent(flockId: string, formData: FormData) {
  const farm = await writeFarm();
  const path = `/flocks/${flockId}`;
  const stage = String(formData.get("stage") ?? "");
  const from = String(formData.get("from_date") ?? "");
  if (!STAGES.includes(stage)) back(path, "Choose a stage.");
  if (!iso.test(from)) back(path, "Choose the date it started.");
  await withTransaction(async (client) => {
    await client.query(`UPDATE flock_stage_history SET to_date = $2 WHERE flock_internal_id = $1 AND to_date IS NULL AND from_date <= $2`, [flockId, from]);
    await client.query(`INSERT INTO flock_stage_history (flock_internal_id, stage, from_date, note) VALUES ($1,$2,$3,$4)`, [flockId, stage, from, String(formData.get("note") ?? "") || null]);
    if (ENUM_STAGES.includes(stage)) {
      await client.query(`UPDATE flocks SET current_stage = $2::flock_stage WHERE flock_internal_id = $1 AND farm_code = $3`, [flockId, stage, farm]);
    }
  });
  back(path, "Stage saved.", true);
}

export async function addMoultPeriod(formData: FormData) {
  const farm = await writeFarm();
  const flockId = String(formData.get("flock") ?? "");
  const start = String(formData.get("start_date") ?? "");
  const end = String(formData.get("end_date") ?? "");
  const path = "/flocks/moulting";
  if (!flockId) back(path, "Choose the flock.");
  if (!iso.test(start)) back(path, "Choose the start date.");
  if (end && (!iso.test(end) || end < start)) back(path, "The end date must be after the start date.");
  // only a flock of the farm on screen (V22): the row is not written for a flock of the other farm
  const r = await pool.query(
    `INSERT INTO moulting_periods (flock_internal_id, start_date, end_date, confirmed_by_owner, note)
     SELECT $1, $2, $3, true, $4 WHERE EXISTS (SELECT 1 FROM flocks WHERE flock_internal_id = $1 AND farm_code = $5)`,
    [flockId, start, end || null, String(formData.get("note") ?? "") || null, farm]
  );
  if (!r.rowCount) back(path, "That flock is not on this farm. Nothing was saved.");
  back(path, "Moulting period saved.", true);
}

export async function confirmMoult(id: number, formData: FormData) {
  const farm = await writeFarm();
  const start = String(formData.get("start_date") ?? "");
  const end = String(formData.get("end_date") ?? "");
  const path = "/flocks/moulting";
  if (!iso.test(start)) back(path, "Choose the start date.");
  if (end && (!iso.test(end) || end < start)) back(path, "The end date must be after the start date.");
  await pool.query(
    `UPDATE moulting_periods m SET start_date = $2, end_date = $3, confirmed_by_owner = true
      WHERE m.id = $1 AND EXISTS (SELECT 1 FROM flocks f WHERE f.flock_internal_id = m.flock_internal_id AND f.farm_code = $4)`,
    [id, start, end || null, farm]
  );
  back(path, "Moulting dates confirmed.", true);
}

export async function addBatch(formData: FormData) {
  const farm = await writeFarm();
  const path = "/flocks/batches";
  const arrival = String(formData.get("arrival_date") ?? "");
  const count = Number(formData.get("starting_count"));
  if (!iso.test(arrival)) back(path, "Choose the arrival date.");
  if (!Number.isInteger(count) || count <= 0) back(path, "Enter how many chicks arrived.");
  const { rows } = await pool.query(
    `INSERT INTO chick_batches (farm_code, arrival_date, source, starting_count, shed_side, status, note) VALUES ($1,$2,$3,$4,$5,'in_chick_shed',$6) RETURNING id`,
    [farm, arrival, String(formData.get("source") ?? "") || null, count, String(formData.get("shed_side") ?? "") || null, String(formData.get("note") ?? "") || null]
  );
  // a batch registered from now on gets its vaccination plan (day 1 = arrival); if that fails the batch is still saved
  const made = await withTransaction((c) => createPlanForBatch(farm, c, Number(rows[0].id))).catch(() => 0);
  back(path, made > 0 ? "Batch saved. Its vaccination plan was made (see Medicines, Chick vaccination plan)." : "Batch saved.", true);
}

export async function updateBatch(id: number, formData: FormData) {
  const farm = await writeFarm();
  const path = "/flocks/batches";
  const status = String(formData.get("status") ?? "");
  const moved = String(formData.get("moved_to_layer_date") ?? "");
  const flock = String(formData.get("resulting_flock_id") ?? "");
  if (!["in_chick_shed", "moved_to_layer", "to_anil_farm", "mixed"].includes(status)) back(path, "Choose a status.");
  if (moved && !iso.test(moved)) back(path, "Check the move date.");
  await withTransaction(async (client) => {
    await client.query(
      `UPDATE chick_batches SET status = $2, moved_to_layer_date = $3, resulting_flock_id = $4 WHERE id = $1 AND farm_code = $5`,
      [id, status, moved || null, flock || null, farm]
    );
    if (flock) await client.query(`UPDATE flocks SET chick_batch_id = $2 WHERE flock_internal_id = $1`, [flock, id]);
  });
  back(path, "Batch updated.", true);
}

// ---- V22b: link chick death rows to their batch (Flocks → Chick batches) ----
// Only the link is written (chick_daily_mortality.chick_batch_id, migration 0055); the death numbers are never changed.
// A run is the rows of one line (row + written name, note or not) between two dates; only rows not linked yet are linked.

interface RunRef { p: number; l: string; f: string; t: string; n: boolean; b: number }
function parseRun(raw: unknown): RunRef | null {
  try {
    const v = JSON.parse(String(raw ?? ""));
    if (!Number.isInteger(v.p) || typeof v.l !== "string" || !iso.test(v.f) || !iso.test(v.t) || typeof v.n !== "boolean" || !Number.isInteger(v.b)) return null;
    return v as RunRef;
  } catch {
    return null;
  }
}
const NEEDS_0055 = "Linking deaths to a batch needs database update 0055 (one new column, chick_batch_id). Ask Claude to apply it; nothing was changed.";

async function linkRuns(runs: RunRef[], batchOverride: number | null): Promise<{ rows: number; runs: number }> {
  const farm = await writeFarm();
  let rows = 0;
  let done = 0;
  await withTransaction(async (client) => {
    for (const r of runs) {
      const batch = batchOverride ?? r.b;
      const res = await client.query(
        `UPDATE chick_daily_mortality c SET chick_batch_id = $6
          WHERE c.farm_code = $1 AND c.row_position = $2 AND lower(trim(c.label_as_written)) = lower(trim($3)) AND c.date BETWEEN $4 AND $5
            AND (c.chick_batch_note IS NOT NULL) = $7 AND c.chick_batch_id IS NULL
            AND EXISTS (SELECT 1 FROM chick_batches b WHERE b.id = $6 AND b.farm_code = $1)`,
        [farm, r.p, r.l, r.f, r.t, batch, r.n]
      );
      rows += res.rowCount ?? 0;
      if (res.rowCount) done++;
    }
  });
  return { rows, runs: done };
}

/** One run: link it to the batch chosen in the form. */
export async function linkChickRun(formData: FormData) {
  const path = "/flocks/batches";
  if (!(await hasChickBatchColumn())) back(path, NEEDS_0055);
  const run = parseRun(formData.get("run"));
  const batch = Number(formData.get("batch"));
  if (!run) back(path, "That line could not be read. Reload the page and try again; nothing was changed.");
  if (!Number.isInteger(batch) || batch <= 0) back(path, "Choose the batch these deaths belong to.");
  const r = await linkRuns([run], batch);
  back(path, r.rows ? `${r.rows} day${r.rows === 1 ? "" : "s"} of “${run.l}” linked to the batch. The death numbers are unchanged.` : "Nothing was linked (those days are already linked, or the batch is not on this farm).", r.rows > 0);
}

/** Every suggestion shown on the page, in one go (the owner has looked at the list first). */
export async function linkAllSuggested(formData: FormData) {
  const path = "/flocks/batches";
  if (!(await hasChickBatchColumn())) back(path, NEEDS_0055);
  const runs = formData.getAll("run").map(parseRun).filter((r): r is RunRef => r != null);
  if (runs.length === 0) back(path, "There was no suggestion to link.");
  const r = await linkRuns(runs, null);
  back(path, `${r.rows} day${r.rows === 1 ? "" : "s"} in ${r.runs} line${r.runs === 1 ? "" : "s"} linked to their batch. The death numbers are unchanged.`, r.rows > 0);
}

/** Undo a link (the rows go back to "not linked"). */
export async function unlinkChickRun(formData: FormData) {
  const farm = await writeFarm();
  const path = "/flocks/batches";
  if (!(await hasChickBatchColumn())) back(path, NEEDS_0055);
  const run = parseRun(formData.get("run"));
  if (!run) back(path, "That line could not be read. Reload the page and try again; nothing was changed.");
  const res = await pool.query(
    `UPDATE chick_daily_mortality c SET chick_batch_id = NULL
      WHERE c.farm_code = $1 AND c.row_position = $2 AND lower(trim(c.label_as_written)) = lower(trim($3)) AND c.date BETWEEN $4 AND $5
        AND (c.chick_batch_note IS NOT NULL) = $7 AND c.chick_batch_id = $6`,
    [farm, run.p, run.l, run.f, run.t, run.b, run.n]
  );
  back(path, `${res.rowCount ?? 0} day${res.rowCount === 1 ? "" : "s"} of “${run.l}” are no longer linked to a batch. The death numbers are unchanged.`, true);
}
