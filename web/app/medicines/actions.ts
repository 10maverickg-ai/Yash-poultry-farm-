"use server";

import { getFarm } from "@/lib/farmRequest";
import { CHOOSE_FARM_FIRST, forFarm } from "@/lib/farm";

import { pool, withTransaction } from "@/lib/db";
import { assertFlocksOnFarm } from "@/lib/flocks";
import { isPlaceholderDate } from "@/lib/ageWeeks";
import { randomUUID } from "node:crypto";
import { validateLine, IMPORT_TAG } from "@/lib/medicines/lines";
import { importDates, parseImport, type ImportReport } from "@/lib/medicines/import";
import { birdsForDates, birdsOn, deleteEntryGroup, deleteLine, existingKeys, insertLine, listEntryFlocks, matchLinesByName, setMonthNone, updateLine } from "@/lib/medicines/store";
import { createItem, isClash, listCatalogue } from "@/lib/medicines/catalogueStore";
import { listRules, listLayingFlocks } from "@/lib/medicines/boosterStore";
import { describeSplit, planEntry, validateEntry } from "@/lib/medicines/entry";
import { uploadRegisterPhoto } from "@/lib/storage";
import { tableFromFile } from "@/lib/import/file";
import { withTransaction as tx } from "@/lib/db";
import { lineLive, NEEDS_0056 } from "@/lib/medicines/v23Columns";

const iso = /^\d{4}-\d{2}-\d{2}$/;

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic"];
const PHOTO_MAX = 15 * 1024 * 1024;
const STR = (f: FormData, k: string) => (typeof f.get(k) === "string" ? (f.get(k) as string) : "");

/** The register page photo, if one was chosen: type and size are checked here, then it goes to the register-photos bucket (prefix medicines/). */
async function photoFrom(f: FormData, date: string): Promise<{ url: string | null; problem: string | null }> {
  const file = f.get("photo");
  if (!(file instanceof File) || file.size === 0) return { url: null, problem: null };
  if (!PHOTO_TYPES.includes(file.type)) return { url: null, problem: "The photo must be a JPEG, PNG, WebP or HEIC picture." };
  if (file.size > PHOTO_MAX) return { url: null, problem: "The photo is bigger than 15 MB. Take it again at a lower quality." };
  try {
    return { url: await uploadRegisterPhoto(file, "medicines", date), problem: null };
  } catch {
    return { url: null, problem: "The photo could not be stored just now, but the line was saved. Add the photo later by editing the line." };
  }
}

export interface LineState {
  ok: boolean;
  message: string;
  savedId?: number; // changes with every save, so the form can start fresh
  photoUrl?: string | null; // the register page photo, kept for the next line of the same page
  keep?: { date: string; kind: string; target: string; supplier: string };
  deleted?: boolean;
}
export interface EntryState {
  ok: boolean;
  message: string;
  savedId?: string; // changes with every save, so the form can start fresh
  photoUrl?: string | null;
  keep?: { date: string; flockIds: string[]; supplier: string };
}
const fieldsOf = (f: FormData) => ({ date: STR(f, "date"), kind: STR(f, "kind"), item: STR(f, "item"), target: STR(f, "target"), quantity: STR(f, "quantity"), unit: STR(f, "unit"), cost: STR(f, "cost"), supplier: STR(f, "supplier"), note: STR(f, "note") });

// One entry of the register: an item picked from the list, one or more flocks ticked. One line is saved PER FLOCK (so per-flock reports are
// exact); a total quantity or cost is split by the birds in each flock on that date and the screen says so. The answer is shown on the same
// screen, and the next entry keeps the date, flocks, shop and the register-page photo.
export async function saveEntry(_prev: EntryState | null, formData: FormData): Promise<EntryState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}. Nothing was saved.` };
  try {
    const [items, flocks] = await Promise.all([listCatalogue(farm), listEntryFlocks(farm)]);
    const v = validateEntry(
      { date: STR(formData, "date"), catalogue_id: STR(formData, "catalogue_id"), new_name: STR(formData, "new_name"), new_kind: STR(formData, "new_kind"), new_purpose: STR(formData, "new_purpose"), flock_ids: formData.getAll("flock_id").map(String), quantity: STR(formData, "quantity"), unit: STR(formData, "unit"), cost: STR(formData, "cost"), supplier: STR(formData, "supplier"), note: STR(formData, "note") },
      items,
      flocks.map((f) => ({ id: f.id, label: f.label, birds: f.birds }))
    );
    if (!v.ok) return { ok: false, message: v.errors.join(" ") };
    const e = v.entry;
    const across = await assertFlocksOnFarm(pool, farm, e.flockIds).then(() => null, (err: Error) => err.message);
    if (across) return { ok: false, message: across };
    const birds = await birdsOn(farm, e.date, e.flockIds);
    const plan = planEntry(e, flocks.map((f) => ({ id: f.id, label: f.label, birds: birds.get(f.id) ?? f.birds })));
    const photo = await photoFrom(formData, e.date);
    const photoUrl = photo.url ?? (STR(formData, "keep_photo") || null);
    const group = plan.parts.length > 1 ? randomUUID() : null;
    let name = "";
    let created = false;
    await tx(async (c) => {
      let item = e.choice.item ? { id: e.choice.item.id, name: e.choice.item.name, kind: e.choice.item.kind } : null;
      if (!item && e.choice.create) {
        const cr = e.choice.create;
        const id = await createItem(farm, c, { name: cr.name, kind: cr.kind, purpose: cr.purpose, route: null, dose: null, brand: null, unit: null, note: null }, true);
        item = { id, name: cr.name, kind: cr.kind };
        created = true;
      }
      if (!item) throw new Error("no item");
      name = item.name;
      for (const part of plan.parts) {
        await insertLine( farm,
          c,
          { scope: "flock", flockId: part.flockId, shedCode: null, date: e.date, kind: item.kind as "medicine" | "vaccine", item: item.name, quantity: part.quantity, unit: e.unit, cost: part.cost, supplier: e.supplier, note: e.note, catalogueId: item.id, entryGroup: group, costTotal: plan.costTotal, quantityTotal: plan.quantityTotal, splitBasis: plan.basis },
          photoUrl,
          "hand entry"
        );
      }
    });
    const where = plan.parts.map((p) => p.label).join(", ");
    const split = describeSplit(plan, e.unit);
    return {
      ok: true,
      savedId: group ?? `${Date.now()}`,
      photoUrl,
      keep: { date: e.date, flockIds: e.flockIds, supplier: e.supplier ?? "" },
      message: forFarm(farm, [`Saved: ${name} for ${where}.`, created ? "It was added to the Medicines list and is marked “to confirm”." : "", e.choice.note ?? "", split, photo.problem ?? "", STR(formData, "intent") === "done" ? "" : "Add the next one."].filter(Boolean).join(" ")),
    };
  } catch (err) {
    return { ok: false, message: isClash(err) ? "That name is already in the Medicines list. Pick it from the list." : "The entry could not be saved just now. Nothing was lost on your screen; try again in a moment." };
  }
}

export async function saveLineEdit(id: number, _prev: LineState | null, formData: FormData): Promise<LineState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}. Nothing was saved.` };
  try {
    const f = fieldsOf(formData);
    // the name comes from the list: a picked item decides the name and the type; an old line not matched to the list keeps its typed name
    const cid = Number(STR(formData, "catalogue_id"));
    let catalogueId: number | null = null;
    if (Number.isInteger(cid) && cid > 0) {
      const item = (await listCatalogue(farm)).find((i) => i.id === cid);
      if (!item || item.kind === "management") return { ok: false, message: "Pick a medicine or vaccine from the list." };
      f.item = item.name;
      f.kind = item.kind;
      catalogueId = item.id;
    }
    const v = validateLine(f);
    if (!v.ok) return { ok: false, message: v.errors.join(" ") };
    const photo = await photoFrom(formData, v.line.date);
    const ok = await updateLine(farm, id, { ...v.line, catalogueId }, photo.url);
    return ok ? { ok: true, savedId: id, message: forFarm(farm, `Changed: ${v.line.item}.${photo.problem ? ` ${photo.problem}` : ""}`) } : { ok: false, message: "That line no longer exists." };
  } catch {
    return { ok: false, message: "The change could not be saved just now. Try again in a moment." };
  }
}

// Delete needs the owner to tick the confirmation box (nothing is deleted from a single tap).
export async function removeLine(id: number, _prev: LineState | null, formData: FormData): Promise<LineState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}.` };
  if (STR(formData, "confirm") !== "yes") return { ok: false, message: "Tick “Yes, remove this line” first." };
  try {
    await deleteLine(farm, id);
    return { ok: true, deleted: true, message: forFarm(farm, "The line was removed from the screens (it is kept, hidden, never deleted).") };
  } catch (e) {
    return { ok: false, message: e instanceof Error && e.message === NEEDS_0056 ? NEEDS_0056 : "The line could not be removed just now. Try again in a moment." };
  }
}

// Delete every line that was saved together (one entry for several flocks); also needs the tick.
export async function removeEntry(group: string, _prev: LineState | null, formData: FormData): Promise<LineState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}.` };
  if (STR(formData, "confirm") !== "yes") return { ok: false, message: "Tick “Yes, remove the whole entry” first." };
  try {
    const n = await deleteEntryGroup(farm, group);
    return { ok: true, deleted: true, message: forFarm(farm, `The entry was removed from the screens (${n} line${n === 1 ? "" : "s"}, kept hidden, never deleted).`) };
  } catch (e) {
    return { ok: false, message: e instanceof Error && e.message === NEEDS_0056 ? NEEDS_0056 : "The entry could not be removed just now. Try again in a moment." };
  }
}

// One tap: every old line typed with this name gets the picked list item.
export async function matchUnmatched(itemText: string, _prev: LineState | null, formData: FormData): Promise<LineState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}.` };
  const id = Number(STR(formData, "catalogue_id"));
  if (!Number.isInteger(id) || id <= 0) return { ok: false, message: "Pick the list item these lines mean." };
  try {
    const n = await matchLinesByName(farm, itemText, id);
    return n > 0 ? { ok: true, message: forFarm(farm, `Matched ${n} line${n === 1 ? "" : "s"}.`) } : { ok: false, message: "Nothing to match: those lines were already matched, or that item cannot be used." };
  } catch {
    return { ok: false, message: "That could not be saved just now. Try again in a moment." };
  }
}

// "None this month" for medicines and vaccines (monthly_input_status), and taking it back. The answer is shown on the same screen.
export async function markMonthNone(month: string, _prev: LineState | null, formData: FormData): Promise<LineState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}.` };
  if (!/^\d{4}-\d{2}$/.test(month)) return { ok: false, message: "Unknown month." };
  const undo = STR(formData, "undo") === "1";
  try {
    await setMonthNone(farm, month, !undo);
    return { ok: true, message: forFarm(farm, undo ? "Taken back: the month is open again." : "Saved: no medicines or vaccines this month.") };
  } catch {
    return { ok: false, message: "Could not save just now. Try again in a moment." };
  }
}

export interface MedImportState { mode: "preview" | "imported" | "error"; message: string; report?: ImportReport; mapping?: Record<string, string>; catalogue?: { id: number; name: string; kind: string }[] }

// Import from CSV / Excel with a dry run. The name must be in the Medicines list (or an other spelling of an item); names the list does not
// know are shown with a choice (match, add as a new "to confirm" item, leave out): nothing is created silently. Flock cells can name several
// flocks, main, young or all: one line per flock, a total cost or quantity split by birds on that date. Lines already in the register are
// skipped, never doubled.
export async function importMedicines(_prev: MedImportState | null, formData: FormData): Promise<MedImportState> {
  const farm = await getFarm();
  if (!farm) return { mode: "error", message: `${CHOOSE_FARM_FIRST}. Nothing was saved.` };
  try {
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return { mode: "error", message: "Choose a CSV or Excel file first." };
    const table = await tableFromFile(file);
    const mapping: Record<string, string> = {};
    for (const [k, v] of formData.entries()) if (k.startsWith("map|") && typeof v === "string" && v) mapping[k.slice(4)] = v;
    const [items, flocks, existing] = await Promise.all([listCatalogue(farm), listEntryFlocks(farm), existingKeys(farm)]);
    const dates = importDates(table);
    const birds = await birdsForDates(dates, flocks.map((f) => f.id));
    const ctx = {
      items,
      flocks: flocks.map((f) => ({ id: f.id, label: f.label, segment: f.segment, shed: null as string | null })),
      birds: (date: string, flockId: string) => birds.get(`${date}|${flockId}`) ?? null,
      existing,
      mapping,
      today: new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10),
    };
    const report = parseImport(table, ctx);
    const choices = items.filter((i) => i.kind !== "management" && i.active).map((i) => ({ id: i.id, name: i.name, kind: i.kind }));
    if (report.columnProblems.length) return { mode: "error", message: report.columnProblems.join(" "), report };
    if (STR(formData, "intent") !== "import") return { mode: "preview", message: report.counts.unknown > 0 ? "Dry run: nothing was saved. Some names are not in the Medicines list: choose what to do with each." : "Dry run: nothing was saved.", report, mapping, catalogue: choices };
    if (report.counts.unknown > 0) return { mode: "preview", message: "Some names are not in the Medicines list yet. Choose what to do with each one below, then import.", report, mapping, catalogue: choices };
    if (report.counts.error > 0 && formData.get("skip_errors") !== "on") return { mode: "preview", message: "Some lines have errors. Fix the file, or tick “import the good lines and skip the others”.", report, mapping, catalogue: choices };
    let written = 0;
    let created = 0;
    await tx(async (c) => {
      const made = new Map<string, number>(); // new items, once per name
      for (const r of report.rows) {
        if (r.state !== "ok" || !r.item || !r.plan || !r.date) continue;
        let id = r.item.id;
        if (r.item.create) {
          const k = `${r.item.kind}|${r.item.name.toLowerCase()}`;
          if (!made.has(k)) {
            made.set(k, await createItem(farm, c, { name: r.item.name, kind: r.item.kind, purpose: null, route: null, dose: null, brand: null, unit: null, note: "Added by an import: to confirm." }, true));
            created++;
          }
          id = made.get(k)!;
        }
        const group = r.plan.parts.length > 1 ? randomUUID() : null;
        for (const part of r.plan.parts) {
          await insertLine(farm, c, { scope: "flock", flockId: part.flockId, shedCode: null, date: r.date, kind: r.item.kind, item: r.item.name, quantity: part.quantity, unit: r.unit, cost: part.cost, supplier: r.supplier, note: r.note, catalogueId: id, entryGroup: group, costTotal: r.plan.costTotal, quantityTotal: r.plan.quantityTotal, splitBasis: r.plan.basis }, null, IMPORT_TAG);
          written++;
        }
      }
    });
    return { mode: "imported", message: forFarm(farm, `Imported ${written} line${written === 1 ? "" : "s"} from ${report.counts.ok} row${report.counts.ok === 1 ? "" : "s"}${created ? `; ${created} new item${created === 1 ? "" : "s"} added to the Medicines list and marked “to confirm”` : ""}; skipped ${report.rows.length - report.counts.ok} row${report.rows.length - report.counts.ok === 1 ? "" : "s"}. They are tagged “${IMPORT_TAG}”. Lines with a cost now count on the Costs screen.`), report };
  } catch (e) {
    return { mode: "error", message: e instanceof Error ? e.message : "Could not read the file." };
  }
}


// target = "flock:<uuid>" or "batch:<id>"
function parseTarget(t: string): { flock: string | null; batch: number | null } | null {
  if (t.startsWith("flock:") && t.length > 6) return { flock: t.slice(6), batch: null };
  if (t.startsWith("batch:") && Number.isInteger(Number(t.slice(6)))) return { flock: null, batch: Number(t.slice(6)) };
  return null;
}

export async function addVaccination(_prev: LineState | null, formData: FormData): Promise<LineState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}.` };
  const target = parseTarget(String(formData.get("target") ?? ""));
  const vaccine = String(formData.get("vaccine") ?? "").trim();
  const due = String(formData.get("due_date") ?? "");
  if (!target) return { ok: false, message: "Choose the flock or batch." };
  if (!vaccine) return { ok: false, message: "Say which vaccine." };
  if (!iso.test(due)) return { ok: false, message: "Choose the due date." };
  await pool.query(
    `INSERT INTO vaccination_schedule (farm_code, flock_internal_id, chick_batch_id, vaccine, due_date, route, note) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [farm, target.flock, target.batch, vaccine, due, String(formData.get("route") ?? "") || null, String(formData.get("note") ?? "") || null]
  );
  return { ok: true, message: forFarm(farm, "Vaccination added to the schedule.") };
}

export async function markVaccinationGiven(id: number, _prev: LineState | null, formData: FormData): Promise<LineState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}.` };
  const given = String(formData.get("given_date") ?? "");
  if (!iso.test(given)) return { ok: false, message: "Choose the date it was given." };
  await pool.query(`UPDATE vaccination_schedule SET given_date = $2 WHERE id = $1 AND farm_code = $3`, [id, given, farm]);
  return { ok: true, message: forFarm(farm, "Marked as given.") };
}

// Fills a schedule for one batch or flock from a knowledge-library entry whose
// standards are "vaccine:<name>" at an age in weeks. Due date = start + weeks.
// Nothing is added twice (same target + vaccine + due date).
export async function fillScheduleFromLibrary(_prev: LineState | null, formData: FormData): Promise<LineState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}.` };
  const target = parseTarget(String(formData.get("target") ?? ""));
  const entryId = Number(formData.get("entry"));
  if (!target) return { ok: false, message: "Choose the flock or batch." };
  if (!Number.isInteger(entryId)) return { ok: false, message: "Choose a library entry." };
  const start: string | null = await (async () => {
    if (target!.batch) {
      const { rows } = await pool.query(`SELECT arrival_date FROM chick_batches WHERE id = $1 AND farm_code = $2`, [target!.batch, farm]);
      return rows[0] ? String(rows[0].arrival_date).slice(0, 10) : null;
    }
    const { rows } = await pool.query(`SELECT placement_date, placement_date_confirmed FROM flocks WHERE flock_internal_id = $1 AND farm_code = $2`, [target!.flock, farm]);
    const r = rows[0];
    if (!r?.placement_date) return null;
    const d = String(r.placement_date).slice(0, 10);
    return isPlaceholderDate(d, r.placement_date_confirmed) ? null : d;
  })();
  if (!start) return { ok: false, message: "That flock has no real placement date yet, so due dates cannot be worked out." };
  let added = 0;
  await withTransaction(async (client) => {
    const { rows } = await client.query(`SELECT metric, age_weeks, unit FROM knowledge_standards WHERE entry_id = $1 AND metric LIKE 'vaccine:%' ORDER BY age_weeks`, [entryId]);
    const { rows: src } = await client.query(
      `SELECT d.company, d.title, e.notes FROM knowledge_entries e JOIN knowledge_documents d ON d.id = e.document_id WHERE e.id = $1`,
      [entryId]
    );
    const example = /example/i.test(String(src[0]?.title ?? "")) || /example program/i.test(String(src[0]?.notes ?? ""));
    // The stored age is the EARLIEST week of a printed range; ranges and the
    // caveat go in the note so the owner/vet can adjust the date.
    const note = `From the library: ${src[0]?.company ?? ""} — ${src[0]?.title ?? ""}. ${example ? "EXAMPLE PROGRAMME, not a prescription: confirm every date with your vet. " : ""}Due date = the earliest week of the printed range; change it if needed.`;
    for (const r of rows) {
      const due = new Date(Date.parse(start! + "T00:00:00Z") + r.age_weeks * 7 * 86400000).toISOString().slice(0, 10);
      const name = String(r.metric).slice("vaccine:".length);
      const res = await client.query(
        `INSERT INTO vaccination_schedule (farm_code, flock_internal_id, chick_batch_id, vaccine, due_date, route, source_entry_id, note)
         SELECT $1,$2,$3,$4,$5,$6,$7,$8
          WHERE NOT EXISTS (SELECT 1 FROM vaccination_schedule v WHERE v.farm_code = $1 AND v.vaccine = $4 AND v.due_date = $5
                              AND v.flock_internal_id IS NOT DISTINCT FROM $2 AND v.chick_batch_id IS NOT DISTINCT FROM $3)`,
        [farm, target!.flock, target!.batch, name, due, r.unit ?? null, entryId, note]
      );
      added += res.rowCount ?? 0;
    }
  });
  return { ok: added > 0, message: added ? `Added ${added} vaccination${added === 1 ? "" : "s"} from the library.` : "Nothing new to add: that entry has no vaccine rows, or they are already scheduled." };
}

// The owner or the vet can move a due date (library dates are only a starting point).
export async function changeVaccinationDue(id: number, _prev: LineState | null, formData: FormData): Promise<LineState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}.` };
  const due = String(formData.get("due_date") ?? "");
  if (!iso.test(due)) return { ok: false, message: "Choose the new due date." };
  await pool.query(`UPDATE vaccination_schedule SET due_date = $2 WHERE id = $1 AND farm_code = $3`, [id, due, farm]);
  return { ok: true, message: forFarm(farm, "Due date changed.") };
}


// "Enter last date": one tap on a flock's booster when no date is recorded (or to add a newer one). It writes a normal register line for
// that flock with the rule's own list item and no cost, so it counts exactly like any other entry. A date is always typed, never assumed.
export async function enterLastBooster(flockId: string, ruleCode: string, _prev: LineState | null, formData: FormData): Promise<LineState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}.` };
  const date = STR(formData, "date");
  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  if (!iso.test(date)) return { ok: false, message: "Choose the date it was given." };
  if (date > today) return { ok: false, message: "That date is in the future. Choose the date it was given." };
  if (date < "2015-01-01") return { ok: false, message: "That date looks wrong. Check the year." };
  try {
    const [rules, flocks, items] = await Promise.all([listRules(farm), listLayingFlocks(farm), listCatalogue(farm)]);
    const rule = rules.find((r) => r.code === ruleCode);
    const flock = flocks.find((f) => f.id === flockId);
    const item = items.find((i) => i.id === rule?.mainItemId);
    if (!rule || !flock || !item) return { ok: false, message: "That flock or booster is not in the app." };
    const dup = await pool.query(`SELECT 1 FROM medicine_lines l WHERE l.farm_code = $1 AND l.flock_internal_id = $2 AND l.catalogue_id = $3 AND l.date = $4 AND ${lineLive("l")}`, [farm, flockId, item.id, date]);
    if (dup.rows.length) return { ok: false, message: `${flock.label} already has ${rule.label} on that date.` };
    await tx((c) => insertLine(farm, c, { scope: "flock", flockId, shedCode: null, date, kind: "vaccine", item: item.name, quantity: null, unit: null, cost: null, supplier: null, note: "Last date entered from the booster screen", catalogueId: item.id }, null, "booster last date"));
    return { ok: true, message: forFarm(farm, `Saved: ${rule.label} for ${flock.label} on ${date}.`) };
  } catch {
    return { ok: false, message: "That could not be saved just now. Try again in a moment." };
  }
}
