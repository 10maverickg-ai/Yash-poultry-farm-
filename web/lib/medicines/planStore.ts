// V23 B1: the chick vaccination plan checklist, read from and written to the database. The plan is the owner's own
// (vaccination_schedule_template, migration 0051, of the farm named in lib/farm.ts vaccinePlanFrom); a step is stored in
// vaccination_schedule (one row per batch and plan step, made the first time something is recorded for it). Nothing is invented.
import type { PoolClient } from "pg";
import { pool, withTransaction } from "@/lib/db";
import { FARMS, isFarmCode, type FarmCode } from "@/lib/farm";
import { routeLabel } from "./catalogue";
import { batchOnPlanList, checklist, countSteps, type ChecklistCounts, type CheckStep, type PlanTemplateStep, type RecordedStep } from "./checklist";
import { hasMeds0056, NEEDS_0056 } from "./v23Columns";

type Db = Pick<PoolClient, "query">;
const D = (v: unknown) => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

export async function planTemplate(farm: FarmCode, db: Db = pool): Promise<PlanTemplateStep[]> {
  const { rows } = await db.query(
    `SELECT t.id, t.day_from, t.day_to, t.catalogue_id, t.note, t.sort_order, c.name, c.kind, c.disease_or_purpose, c.needs_confirmation
       FROM vaccination_schedule_template t JOIN medicine_catalogue c ON c.id = t.catalogue_id
      WHERE t.farm_code = $1 AND t.active ORDER BY t.day_from, t.sort_order, t.id`,
    [FARMS[farm].vaccinePlanFrom]
  );
  return rows.map((r) => ({ templateId: Number(r.id), catalogueId: Number(r.catalogue_id), name: String(r.name), kind: r.kind, purpose: r.disease_or_purpose ?? null, dayFrom: Number(r.day_from), dayTo: r.day_to == null ? null : Number(r.day_to), note: r.note ?? null, needsConfirmation: Boolean(r.needs_confirmation), sort: Number(r.sort_order) }));
}

async function recorded(farm: FarmCode, batchIds: number[], db: Db = pool): Promise<Map<number, RecordedStep[]>> {
  const out = new Map<number, RecordedStep[]>();
  if (!batchIds.length) return out;
  const { rows } = await db.query(
    `SELECT v.id, v.chick_batch_id, v.template_id, v.given_date, to_jsonb(v) ->> 'not_given_reason' AS not_given_reason
       FROM vaccination_schedule v WHERE v.farm_code = $1 AND v.chick_batch_id = ANY($2::bigint[]) AND v.template_id IS NOT NULL`,
    [farm, batchIds]
  );
  for (const r of rows) {
    const k = Number(r.chick_batch_id);
    (out.get(k) ?? out.set(k, []).get(k)!).push({ templateId: Number(r.template_id), rowId: Number(r.id), givenDate: D(r.given_date), notGivenReason: r.not_given_reason ?? null });
  }
  return out;
}

export interface PlanBatch { id: number; farm: FarmCode; arrival: string; count: number; status: string; note: string | null; flockLabel: string | null; steps: CheckStep[]; counts: ChecklistCounts }

async function batchesOf(farm: FarmCode, db: Db = pool) {
  const { rows } = await db.query(
    `SELECT b.id, b.arrival_date, b.starting_count, b.status, b.note, f.display_label
       FROM chick_batches b LEFT JOIN flocks f ON f.flock_internal_id = b.resulting_flock_id
      WHERE b.farm_code = $1 ORDER BY b.arrival_date DESC, b.id DESC`,
    [farm]
  );
  return rows.map((r) => ({ id: Number(r.id), arrival: D(r.arrival_date)!, count: Number(r.starting_count ?? 0), status: String(r.status ?? ""), note: (r.note as string) ?? null, flockLabel: (r.display_label as string) ?? null }));
}

/** The farm's batches for the plan list (in the chick or grower stage), newest first; `all` shows every batch. */
export async function loadPlanBatches(farm: FarmCode, today: string, all = false): Promise<{ template: PlanTemplateStep[]; batches: PlanBatch[]; hidden: number }> {
  const [template, list] = await Promise.all([planTemplate(farm), batchesOf(farm)]);
  const lastDay = template.reduce((m, t) => Math.max(m, t.dayTo ?? t.dayFrom), 0);
  const shown = all ? list : list.filter((b) => batchOnPlanList(b, lastDay, today));
  const rec = await recorded(farm, shown.map((b) => b.id));
  const batches = shown.map((b) => {
    const steps = checklist(template, b.arrival, rec.get(b.id) ?? [], today);
    return { ...b, farm, steps, counts: countSteps(steps) };
  });
  return { template, batches, hidden: list.length - shown.length };
}

/** One batch (of any farm: the page says whose it is), or null. */
export async function loadPlanBatch(id: number, today: string): Promise<PlanBatch | null> {
  const { rows } = await pool.query(`SELECT farm_code FROM chick_batches WHERE id = $1`, [id]);
  const farm = rows[0]?.farm_code;
  if (!isFarmCode(farm)) return null;
  const [template, list] = await Promise.all([planTemplate(farm), batchesOf(farm)]);
  const b = list.find((x) => x.id === id);
  if (!b) return null;
  const rec = await recorded(farm, [id]);
  const steps = checklist(template, b.arrival, rec.get(id) ?? [], today);
  return { ...b, farm, steps, counts: countSteps(steps) };
}

export interface StepMark { given: string | null; reason: string | null }

/**
 * Records a step of a batch of `farm`: given on a date, or not given with a reason, or (undo / take back) back to nothing.
 * Returns what was there before, so the screen can undo it. The batch must be this farm's; the step must be in its plan.
 */
export async function recordStep(farm: FarmCode, batchId: number, templateId: number, mark: StepMark): Promise<{ ok: true; name: string; before: StepMark } | { ok: false; message: string }> {
  return withTransaction(async (c) => {
    const b = await c.query(`SELECT arrival_date FROM chick_batches WHERE id = $1 AND farm_code = $2`, [batchId, farm]);
    if (!b.rows[0]) return { ok: false as const, message: "That chick batch is not on this farm. Nothing was saved." };
    const t = (await planTemplate(farm, c)).find((x) => x.templateId === templateId);
    if (!t) return { ok: false as const, message: "That step is not in the plan. Nothing was saved." };
    const cols = await hasMeds0056(c);
    if (mark.reason != null && !cols) return { ok: false as const, message: NEEDS_0056 };
    const arrival = D(b.rows[0].arrival_date)!;
    if (mark.given != null && mark.given < arrival) return { ok: false as const, message: `That date is before the chicks arrived (${arrival.split("-").reverse().join("-")}). Choose the date it was given.` };
    const old = await c.query(
      `SELECT id, given_date, to_jsonb(v) ->> 'not_given_reason' AS reason FROM vaccination_schedule v WHERE chick_batch_id = $1 AND template_id = $2 AND farm_code = $3 FOR UPDATE`,
      [batchId, templateId, farm]
    );
    const before: StepMark = { given: D(old.rows[0]?.given_date), reason: old.rows[0]?.reason ?? null };
    if (old.rows[0]) {
      if (cols) await c.query(`UPDATE vaccination_schedule SET given_date = $2, not_given_reason = $3, not_given_at = CASE WHEN $3::text IS NULL THEN NULL ELSE now() END WHERE id = $1`, [old.rows[0].id, mark.given, mark.reason]);
      else await c.query(`UPDATE vaccination_schedule SET given_date = $2 WHERE id = $1`, [old.rows[0].id, mark.given]);
    } else {
      const due = new Date(Date.parse(arrival + "T00:00:00Z") + (t.dayFrom - 1) * 86400000).toISOString().slice(0, 10);
      const end = t.dayTo == null ? null : new Date(Date.parse(arrival + "T00:00:00Z") + (t.dayTo - 1) * 86400000).toISOString().slice(0, 10);
      const route = await c.query(`SELECT route FROM medicine_catalogue WHERE id = $1`, [t.catalogueId]);
      const vals = [farm, batchId, t.name, due, end, routeLabel(route.rows[0]?.route) || null, t.note, t.catalogueId, t.templateId, mark.given];
      if (cols) await c.query(`INSERT INTO vaccination_schedule (farm_code, chick_batch_id, vaccine, due_date, window_end, route, note, catalogue_id, template_id, given_date, not_given_reason, not_given_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, CASE WHEN $11::text IS NULL THEN NULL ELSE now() END)`, [...vals, mark.reason]);
      else await c.query(`INSERT INTO vaccination_schedule (farm_code, chick_batch_id, vaccine, due_date, window_end, route, note, catalogue_id, template_id, given_date) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, vals);
    }
    return { ok: true as const, name: t.name, before };
  });
}
