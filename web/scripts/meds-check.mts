// V23 B: tests of the simple Meds screen.   npx tsx scripts/meds-check.mts
// Part 1 is pure (no database): the checklist colours and words, which batches are listed, the only medicine alert left.
// Part 2 reads and writes the database in DATABASE_URL (default: the local copy): a test chick batch on Anil farm is ticked off,
// taken back, refused for the other farm, and a booster / top dressing entry is saved, changed and hidden. Everything the test
// made is removed at the end (only its own rows). It is SKIPPED (not failed) when the database cannot be reached.
import { ANIL, FARMS, YASH } from "../lib/farm.ts";
import { addDays, batchOnPlanList, checklist, checkStatus, chickOverdueAlerts, countSteps, dayOfAge, shortDate, type PlanTemplateStep } from "../lib/medicines/checklist.ts";

let failed = 0;
const ok = (n: string, c: boolean, x = "") => {
  if (!c) failed++;
  console.log(`${c ? "PASS" : "FAIL"}  ${n}${c ? "" : "  " + x}`);
};
const TODAY = "2026-12-04";
const st = (due: string, windowEnd: string | null = null, givenDate: string | null = null, notGivenReason: string | null = null) => checkStatus({ due, windowEnd, givenDate, notGivenReason }, TODAY);

// ============================== the colour rules =========================================================================
ok("given (with a date) = Done, whatever the day", st("2026-12-20", null, "2026-12-01") === "done" && st("2026-01-01", null, "2026-01-02") === "done");
ok("not given with a reason = Not given", st("2026-12-01", null, null, "vet said not needed") === "not_given");
ok("more than 3 days ahead = Coming", st("2026-12-08") === "coming" && st("2027-01-01") === "coming");
ok("from 3 days before to 3 days after = Due now (amber)", ["2026-12-07", "2026-12-04", "2026-12-01"].every((d) => st(d) === "due"), ["2026-12-07", "2026-12-04", "2026-12-01"].map((d) => st(d)).join(","));
ok("4 to 7 days after = Overdue (red)", ["2026-11-30", "2026-11-27"].every((d) => st(d) === "overdue"));
ok("more than 7 days after, nothing recorded = Not recorded (grey, no wall of red)", st("2026-11-26") === "not_recorded" && st("2026-06-01") === "not_recorded");
ok("a step with a window counts from its LAST day (day 18 to 20)", st("2026-11-25", "2026-11-28") === "overdue" && st("2026-11-26", "2026-12-01") === "due");

// ============================== the checklist ===========================================================================
const T = (id: number, name: string, dayFrom: number, dayTo: number | null = null, kind: PlanTemplateStep["kind"] = "vaccine"): PlanTemplateStep => ({ templateId: id, catalogueId: id, name, kind, purpose: null, dayFrom, dayTo, note: null, needsConfirmation: false, sort: id });
const tpl = [T(3, "Fowlpox", 27), T(1, "MD", 1), T(2, "ND-Variant", 18, 20), T(4, "Debeaking", 9, null, "management"), T(5, "R6", 95)];
const arrival = "2026-11-04"; // day 31 on 4 Dec
const steps = checklist(tpl, arrival, [{ templateId: 1, rowId: 9, givenDate: "2026-11-04", notGivenReason: null }, { templateId: 4, rowId: 10, givenDate: null, notGivenReason: "done by hand later" }], TODAY);
ok("in date order (day 1, 9, 18, 27, 95)", steps.map((s) => s.dayFrom).join(",") === "1,9,18,27,95", steps.map((s) => s.dayFrom).join(","));
ok("dates come from the arrival day (day 1 = arrival)", steps[0].due === arrival && steps[2].due === addDays(arrival, 17) && steps[2].windowEnd === addDays(arrival, 19) && steps[3].due === addDays(arrival, 26));
ok("statuses: MD done, Debeaking not given, ND-Variant not recorded, Fowlpox overdue, R6 coming", steps.map((s) => s.status).join(",") === "done,not_given,not_recorded,overdue,coming", steps.map((s) => s.status).join(","));
const c = countSteps(steps);
ok("counts: 1 of 5 done, 1 not given, 1 overdue, 1 not recorded, 1 coming", c.total === 5 && c.done === 1 && c.notGiven === 1 && c.overdue === 1 && c.notRecorded === 1 && c.coming === 1, JSON.stringify(c));
ok("day of age: arrival day is day 1; 4 Dec is day 31", dayOfAge(arrival, arrival) === 1 && dayOfAge(arrival, TODAY) === 31);
ok("short date: '14 Sep' this year, with the year otherwise", shortDate("2026-09-14", TODAY) === "14 Sep" && shortDate("2025-09-14", TODAY) === "14 Sep 2025");

// ============================== which batches are listed ================================================================
ok("a batch still in the chick shed is always listed", batchOnPlanList({ arrival: "2025-01-01", status: "in_chick_shed" }, 105, TODAY));
ok("a batch moved to the layer shed is listed until 30 days after the plan's last day", batchOnPlanList({ arrival: "2026-08-25", status: "moved_to_layer" }, 105, TODAY) && !batchOnPlanList({ arrival: "2026-05-23", status: "moved_to_layer" }, 105, TODAY));
ok("a batch registered more than 30 days ahead is not listed yet", !batchOnPlanList({ arrival: "2027-02-01", status: "in_chick_shed" }, 105, TODAY) && batchOnPlanList({ arrival: "2026-12-20", status: "in_chick_shed" }, 105, TODAY));

// ============================== the only medicine alert left ============================================================
const al = chickOverdueAlerts([{ id: 16, arrival, steps }], TODAY, FARMS[ANIL].short);
ok("an alert only for OVERDUE steps (not for 'due now', 'not recorded' or 'coming')", al.length === 1 && al[0].title.includes("1 vaccination step overdue") && al[0].detail.includes("Fowlpox") && !al[0].detail.includes("ND-Variant") && al[0].href === "/medicines/plan/16", JSON.stringify(al));
ok("the alert names the farm", al[0].detail.includes("Anil farm"));
const quiet = checklist(tpl, "2026-03-01", [], TODAY); // an old batch with nothing recorded: every step long past
ok("an old batch with nothing recorded raises no alert (grey 'Not recorded', no wall of red)", chickOverdueAlerts([{ id: 1, arrival: "2026-03-01", steps: quiet }], TODAY, "x").length === 0 && quiet.every((s) => s.status === "not_recorded"));

// ============================== the database (local copy) ===============================================================
const MARK = "v23-meds-check";
let db: typeof import("../lib/db.ts") | null = null;
try {
  db = await import("../lib/db.ts");
  await db.pool.query("SELECT 1");
} catch (e) {
  console.log(`SKIP  database part: the database cannot be reached (${(e as Error).message})`);
  db = null;
}
if (db) {
  const { pool } = db;
  const { planTemplate, loadPlanBatches, loadPlanBatch, recordStep } = await import("../lib/medicines/planStore.ts");
  const { saveBoosterEntry, lastEntries, hideEntry, entryByKey, pickNames } = await import("../lib/medicines/boosterLines.ts");
  const { hasMeds0056, NEEDS_0056 } = await import("../lib/medicines/v23Columns.ts");
  const { todayIST } = await import("../lib/weather/openMeteo.ts");
  const today = todayIST();
  const has56 = await hasMeds0056();
  console.log(`(database: migration 0056 is ${has56 ? "applied" : "NOT applied"} here)`);
  let batchId = 0;
  try {
    const yt = await planTemplate(YASH);
    const at = await planTemplate(ANIL);
    ok("the plan is the owner's own (Yash farm's template, migration 0051) and Anil farm uses the same one", yt.length > 0 && JSON.stringify(yt.map((s) => s.templateId)) === JSON.stringify(at.length ? at.map((s) => s.templateId) : yt.map((s) => s.templateId)), `${yt.length} / ${at.length}`);
    const arr = addDays(today, -30);
    batchId = Number((await pool.query(`INSERT INTO chick_batches (farm_code, arrival_date, starting_count, status, note) VALUES ($1, $2, 1234, 'in_chick_shed', $3) RETURNING id`, [ANIL, arr, MARK])).rows[0].id);
    const list = await loadPlanBatches(ANIL, today);
    const mine = list.batches.find((b) => b.id === batchId);
    ok("the new Anil farm batch is listed on Anil farm's Meds", !!mine && mine.steps.length === yt.length);
    ok("it is not listed on Yash farm's Meds", !(await loadPlanBatches(YASH, today)).batches.some((b) => b.id === batchId));
    const first = yt[0];
    const r1 = await recordStep(ANIL, batchId, first.templateId, { given: arr, reason: null });
    ok("tick a step done on the arrival day", r1.ok && r1.before.given === null, JSON.stringify(r1));
    const b1 = await loadPlanBatch(batchId, today);
    ok("the step now reads Done with its date", b1?.steps.find((s) => s.templateId === first.templateId)?.status === "done" && b1?.counts.done === 1);
    const r2 = await recordStep(YASH, batchId, first.templateId, { given: today, reason: null });
    ok("the same batch cannot be written from Yash farm", !r2.ok && /not on this farm/.test(r2.message), JSON.stringify(r2));
    const r3 = await recordStep(ANIL, batchId, first.templateId, { given: addDays(arr, -2), reason: null });
    ok("a date before the chicks arrived is refused", !r3.ok && /before the chicks arrived/.test(r3.message));
    const r4 = await recordStep(ANIL, batchId, 999999, { given: today, reason: null });
    ok("a step that is not in the plan is refused", !r4.ok);
    const undo = await recordStep(ANIL, batchId, first.templateId, { given: null, reason: null });
    ok("Undo takes it back (nothing recorded), and says what was there before", undo.ok && undo.before.given === arr && (await loadPlanBatch(batchId, today))?.counts.done === 0);
    const second = yt[1];
    const ng = await recordStep(ANIL, batchId, second.templateId, { given: null, reason: "vaccine not available" });
    if (has56) ok("Not given, with a short reason, is kept", ng.ok && (await loadPlanBatch(batchId, today))?.steps.find((s) => s.templateId === second.templateId)?.status === "not_given");
    else ok("Not given before migration 0056: refused in plain words, nothing changed", !ng.ok && ng.message === NEEDS_0056);
    const rows = (await pool.query(`SELECT count(*)::int AS n FROM vaccination_schedule WHERE chick_batch_id = $1`, [batchId])).rows[0].n;
    ok("one stored row per batch and step (made the first time something is recorded)", rows === (has56 ? 2 : 1), String(rows));

    // booster / top dressing
    const flock = (await pool.query(`SELECT flock_internal_id FROM flocks WHERE farm_code = $1 AND status = 'active' LIMIT 1`, [ANIL])).rows[0]?.flock_internal_id;
    const yflock = (await pool.query(`SELECT flock_internal_id FROM flocks WHERE farm_code = $1 LIMIT 1`, [YASH])).rows[0]?.flock_internal_id;
    const s1 = await saveBoosterEntry(ANIL, { item: "V23 test tonic", kind: "medicine", wholeFarm: true, flockIds: [], date: today, note: MARK }, null);
    const e1 = (await lastEntries(ANIL, 10)).find((e) => e.note === MARK);
    ok("Booster / top dressing for the whole farm: one line, at the top of the last 10", s1.ok && !!e1 && e1.wholeFarm && e1.ids.length === 1 && e1.item === "V23 test tonic");
    ok("the names this farm used are offered first in the pick list", (await pickNames(ANIL)).some((n) => n.name === "V23 test tonic"));
    if (yflock) {
      const bad = await saveBoosterEntry(ANIL, { item: "x", kind: "vaccine", wholeFarm: false, flockIds: [yflock], date: today, note: MARK }, null);
      ok("a Yash farm flock cannot be ticked on Anil farm", !bad.ok);
    }
    if (flock && e1) {
      const s2 = await saveBoosterEntry(ANIL, { item: "V23 test tonic", kind: "medicine", wholeFarm: false, flockIds: [flock], date: today, note: MARK }, e1.key);
      if (has56) {
        const left = (await lastEntries(ANIL, 400)).filter((e) => e.note === MARK);
        ok("Edit: the new entry is saved and the old one hidden (kept, not deleted)", s2.ok && left.length === 1 && !left[0].wholeFarm && (await pool.query(`SELECT count(*)::int AS n FROM medicine_lines WHERE note = $1`, [MARK])).rows[0].n === 2);
        const h = await hideEntry(ANIL, left[0].key);
        ok("Remove (entered by mistake): hidden from the list, still stored", h.ok && !(await entryByKey(ANIL, left[0].key)) && (await pool.query(`SELECT count(*)::int AS n FROM medicine_lines WHERE note = $1 AND deleted_at IS NOT NULL`, [MARK])).rows[0].n === 2);
      } else {
        ok("Edit before migration 0056: refused in plain words, the entry unchanged", !s2.ok && (s2 as { message: string }).message === NEEDS_0056);
        const h = await hideEntry(ANIL, e1.key);
        ok("Remove before migration 0056: refused in plain words, nothing changed", !h.ok && (await entryByKey(ANIL, e1.key)) !== null);
      }
    }
  } catch (e) {
    ok("database part ran without an error", false, (e as Error).stack ?? String(e));
  } finally {
    // only the rows this test made
    await pool.query(`DELETE FROM medicine_lines WHERE note = $1`, [MARK]);
    if (batchId) {
      await pool.query(`DELETE FROM vaccination_schedule WHERE chick_batch_id = $1`, [batchId]);
      await pool.query(`DELETE FROM chick_batches WHERE id = $1 AND note = $2`, [batchId, MARK]);
    }
    const left = (await pool.query(`SELECT (SELECT count(*) FROM medicine_lines WHERE note = $1) + (SELECT count(*) FROM chick_batches WHERE note = $1) AS n`, [MARK])).rows[0].n;
    ok("the test left nothing behind", Number(left) === 0);
    await pool.end();
  }
}
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
