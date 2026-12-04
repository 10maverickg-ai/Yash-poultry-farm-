// V23 B2 (owner, 4 Dec 2026): "if any top dressing or booster is given it needs to be added." One short form: what, which
// flocks (the whole farm, or ticked flocks), the date, a note. Stored in the existing register table medicine_lines (V12):
// the whole farm = one line with scope 'farm'; ticked flocks = one line per flock sharing an entry_group. No cost and no
// quantity are asked: medicines and vaccines are inside the feed price (Dr Bhaskar's feed formulas). A line entered by
// mistake is hidden (deleted_at, migration 0056), never deleted.
import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { pool, withTransaction } from "@/lib/db";
import { FARMS, type FarmCode } from "@/lib/farm";
import { hasMeds0056, lineLive, NEEDS_0056 } from "./v23Columns";

type Db = Pick<PoolClient, "query">;
const D = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

export type LineKind = "vaccine" | "medicine";
export interface PickName { name: string; kind: LineKind }
export interface BoosterEntry {
  key: string; // "g:<entry_group>" or "l:<line id>"
  ids: number[];
  item: string;
  kind: LineKind;
  date: string;
  note: string | null;
  wholeFarm: boolean;
  flocks: { id: string; label: string }[];
  /** a line from the older screen with a quantity or a cost: edited there, so nothing it holds is lost */
  hasExtras: boolean;
}

/** The short pick list: the names this farm already wrote (latest first), then the layer boosters of the plan's rules. */
export async function pickNames(farm: FarmCode, limit = 10): Promise<PickName[]> {
  const [used, rules] = await Promise.all([
    pool.query(
      `SELECT btrim(l.item) AS item, l.kind, max(l.date) AS last FROM medicine_lines l WHERE l.farm_code = $1 AND ${lineLive("l")}
        GROUP BY btrim(l.item), l.kind ORDER BY max(l.date) DESC, count(*) DESC LIMIT 40`,
      [farm]
    ),
    pool.query(`SELECT c.name FROM vaccine_repeat_rules r JOIN medicine_catalogue c ON c.id = r.main_catalogue_id WHERE r.farm_code = $1 AND r.active ORDER BY r.id`, [FARMS[farm].vaccinePlanFrom]),
  ]);
  const out: PickName[] = [];
  const seen = new Set<string>();
  const add = (name: string, kind: LineKind) => {
    const k = name.toLowerCase().replace(/\s+/g, " ").trim();
    if (!k || seen.has(k)) return;
    seen.add(k);
    out.push({ name: name.trim(), kind });
  };
  for (const r of used.rows) if (out.length < limit) add(String(r.item), r.kind === "vaccine" ? "vaccine" : "medicine");
  for (const r of rules.rows) add(String(r.name), "vaccine");
  return out;
}

/** The latest entries (a group of lines saved together is one entry), newest first. */
export async function lastEntries(farm: FarmCode, limit = 10): Promise<BoosterEntry[]> {
  const { rows } = await pool.query(
    `SELECT l.id, l.entry_group, l.item, l.kind, l.date, l.note, l.scope, l.shed_code, l.flock_internal_id, f.display_label, l.quantity, l.amount_inr, l.cost_total_inr
       FROM medicine_lines l LEFT JOIN flocks f ON f.flock_internal_id = l.flock_internal_id
      WHERE l.farm_code = $1 AND ${lineLive("l")}
      ORDER BY l.date DESC, l.created_at DESC, l.id DESC LIMIT 300`,
    [farm]
  );
  const byKey = new Map<string, BoosterEntry>();
  for (const r of rows) {
    const key = r.entry_group ? `g:${r.entry_group}` : `l:${r.id}`;
    let e = byKey.get(key);
    if (!e) {
      if (byKey.size >= limit) continue;
      e = { key, ids: [], item: String(r.item), kind: r.kind === "vaccine" ? "vaccine" : "medicine", date: D(r.date), note: r.note ?? null, wholeFarm: false, flocks: [], hasExtras: false };
      byKey.set(key, e);
    }
    e.ids.push(Number(r.id));
    if (r.scope === "farm") e.wholeFarm = true;
    else if (r.scope === "shed") e.flocks.push({ id: `shed:${r.shed_code}`, label: `shed ${r.shed_code}` });
    else if (r.flock_internal_id) e.flocks.push({ id: String(r.flock_internal_id), label: String(r.display_label ?? "a flock") });
    if (r.quantity != null || r.amount_inr != null || r.cost_total_inr != null) e.hasExtras = true;
  }
  return [...byKey.values()];
}

export async function entryByKey(farm: FarmCode, key: string): Promise<BoosterEntry | null> {
  return (await lastEntries(farm, 400)).find((e) => e.key === key) ?? null;
}

export interface BoosterInput { item: string; kind: LineKind; wholeFarm: boolean; flockIds: string[]; date: string; note: string | null }

async function insertEntry(c: Db, farm: FarmCode, x: BoosterInput): Promise<number> {
  const cat = await c.query(`SELECT id FROM medicine_catalogue WHERE farm_code = $1 AND lower(btrim(name)) = lower(btrim($2)) AND kind = $3 LIMIT 1`, [farm, x.item, x.kind]);
  const catalogueId = cat.rows[0]?.id ?? null;
  if (x.wholeFarm) {
    await c.query(`INSERT INTO medicine_lines (farm_code, date, kind, item, scope, note, source_tag, catalogue_id) VALUES ($1,$2,$3,$4,'farm',$5,'hand entry',$6)`, [farm, x.date, x.kind, x.item, x.note, catalogueId]);
    return 1;
  }
  const group = x.flockIds.length > 1 ? randomUUID() : null;
  for (const id of x.flockIds) await c.query(`INSERT INTO medicine_lines (farm_code, date, kind, item, scope, flock_internal_id, note, source_tag, catalogue_id, entry_group) VALUES ($1,$2,$3,$4,'flock',$5,$6,'hand entry',$7,$8)`, [farm, x.date, x.kind, x.item, id, x.note, catalogueId, group]);
  return x.flockIds.length;
}

/** Saves an entry; with `replace`, the old entry is hidden (never deleted) in the same step, so an edit is one change. */
export async function saveBoosterEntry(farm: FarmCode, x: BoosterInput, replace: string | null): Promise<{ ok: true; lines: number } | { ok: false; message: string }> {
  return withTransaction(async (c) => {
    if (!x.wholeFarm) {
      const ok = await c.query(`SELECT count(*)::int AS n FROM flocks WHERE farm_code = $1 AND flock_internal_id = ANY($2::uuid[])`, [farm, x.flockIds]);
      if (Number(ok.rows[0].n) !== x.flockIds.length) return { ok: false as const, message: "A flock you ticked is not on this farm. Nothing was saved." };
    }
    if (replace) {
      const old = await entryByKey(farm, replace);
      if (!old) return { ok: false as const, message: "The entry you were changing is no longer there. Nothing was saved." };
      if (old.hasExtras) return { ok: false as const, message: "This entry has a quantity or a cost: change it under Older medicine tools so nothing is lost. Nothing was saved." };
      if (!(await hasMeds0056(c))) return { ok: false as const, message: NEEDS_0056 };
      await c.query(`UPDATE medicine_lines SET deleted_at = now(), updated_at = now() WHERE farm_code = $1 AND id = ANY($2::bigint[])`, [farm, old.ids]);
    }
    return { ok: true as const, lines: await insertEntry(c, farm, x) };
  });
}

/** "Entered by mistake": the entry's lines are hidden (deleted_at), never deleted. */
export async function hideEntry(farm: FarmCode, key: string): Promise<{ ok: true; item: string } | { ok: false; message: string }> {
  if (!(await hasMeds0056())) return { ok: false, message: NEEDS_0056 };
  const e = await entryByKey(farm, key);
  if (!e) return { ok: false, message: "That entry is no longer there." };
  await pool.query(`UPDATE medicine_lines SET deleted_at = now(), updated_at = now() WHERE farm_code = $1 AND id = ANY($2::bigint[])`, [farm, e.ids]);
  return { ok: true, item: e.item };
}

/** The flocks to tick: this farm's flocks on the register now (active). */
export async function tickableFlocks(farm: FarmCode): Promise<{ id: string; label: string; shed: string | null; young: boolean }[]> {
  const { rows } = await pool.query(
    `SELECT flock_internal_id, display_label, current_shed, segment FROM flocks WHERE farm_code = $1 AND status = 'active' ORDER BY placement_date NULLS LAST, display_label`,
    [farm]
  );
  return rows.map((r) => ({ id: String(r.flock_internal_id), label: String(r.display_label), shed: r.current_shed ?? null, young: r.segment === "young" }));
}
