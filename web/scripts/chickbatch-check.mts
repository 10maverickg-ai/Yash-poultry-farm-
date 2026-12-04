// V22b: chick deaths by batch, not by the written name (lib/chickBatchRuns.ts).  npx tsx scripts/chickbatch-check.mts
// Pure: no database. The rows follow the real Anil farm register's pattern (made-up numbers): an older "Grower" batch
// with no card until 5 Nov, the batch that arrived 14 Sep written "Chicks" until 16 Nov and "Grower" (with a note) from 17 Nov.
import { chickRuns, deathsByBatch, noBatchRuns, chooseRuns, writtenAs, latestInShed, type ChickDeathRow, type ChickBatchInfo } from "../lib/chickBatchRuns.ts";

let failed = 0;
const ok = (n: string, c: boolean, x = "") => { if (!c) failed++; console.log(`${c ? "PASS" : "FAIL"}  ${n}${c ? "" : "  " + x}`); };

const day = (iso: string, k: number) => new Date(Date.parse(iso) + k * 86400000).toISOString().slice(0, 10);
const span = (from: string, to: string) => { const out: string[] = []; for (let d = from; d <= to; d = day(d, 1)) out.push(d); return out; };
let id = 0;
const row = (date: string, position: number, label: string, deaths: number, note: string | null = null, batchId: number | null = null): ChickDeathRow => ({ id: ++id, date, position, label, deaths, note, batchId });

const ANIL_BATCHES: ChickBatchInfo[] = [{ id: 5, arrival: "2026-09-14", status: "in_chick_shed", movedToLayer: null }];
const NOTE = "Chicks of 14 Sep batch (written Grower)";
// the register: line 1 "Grower" (old batch, no card) 1 Sep – 5 Nov; line 2 "Chicks" 14 Sep – 16 Nov; line 1 "Grower" with a note from 17 Nov
const apfRows = (): ChickDeathRow[] => [
  ...span("2026-09-01", "2026-11-05").map((d) => row(d, 1, "Grower", 2)),
  ...span("2026-09-14", "2026-11-16").map((d) => row(d, 2, "Chicks", 5)),
  ...span("2026-11-17", "2026-12-02").map((d) => row(d, 1, "Grower", 3, NOTE)),
];

{
  const runs = chickRuns(apfRows(), ANIL_BATCHES);
  ok("Anil: 3 lines → 3 runs", runs.length === 3, JSON.stringify(runs.map((r) => [r.label, r.from, r.to])));
  const old = runs.find((r) => r.label === "Grower" && r.from === "2026-09-01");
  const chicks = runs.find((r) => r.label === "Chicks");
  const grower = runs.find((r) => r.label === "Grower" && r.from === "2026-11-17");
  ok("the older Grower line (from 1 Sep) has no batch card: no suggestion", old?.suggestedId == null && old?.batchId == null, JSON.stringify(old));
  ok("“Chicks” from 14 Sep → suggested: the batch that arrived 14 Sep", chicks?.suggestedId === 5, JSON.stringify(chicks));
  ok("“Grower” with a note from 17 Nov → suggested: the same batch (not the older Grower)", grower?.suggestedId === 5, JSON.stringify(grower));
  ok("nothing is counted for a batch before the owner links it", deathsByBatch(runs, ANIL_BATCHES)[0].linked === 0 && deathsByBatch(runs, ANIL_BATCHES)[0].suggested === (64 * 5 + 16 * 3));
  ok("the older Grower deaths are listed under “no batch card”", noBatchRuns(runs).length === 1 && noBatchRuns(runs)[0].deaths === 66 * 2);
  const total = runs.reduce((s, r) => s + r.deaths, 0);
  ok("the register's numbers are kept: runs add up to every row", total === apfRows().reduce((s, r) => s + r.deaths, 0));
}

{
  // after the owner confirms: rows carry chick_batch_id
  const rows = apfRows().map((r) => (r.date >= "2026-09-14" && (r.label === "Chicks" || r.note) ? { ...r, batchId: 5 } : r));
  const runs = chickRuns(rows, ANIL_BATCHES);
  const d = deathsByBatch(runs, ANIL_BATCHES)[0];
  ok("linked: batch deaths = Chicks (64 days × 5) + Grower from 17 Nov (16 days × 3)", d.linked === 64 * 5 + 16 * 3 && d.suggested === 0, JSON.stringify(d));
  ok("written as “Chicks” then “Grower”", writtenAs(d.linkedRuns) === "“Chicks” 2026-09-14 to 2026-11-16, then “Grower” 2026-11-17 to 2026-12-02", writtenAs(d.linkedRuns));
  ok("rows with no batch do not break anything", noBatchRuns(runs).length === 1);
}

{
  // the same, but the Grower line has no note from 17 Nov and the old Grower ended 5 Nov (12 days gap) → a new run
  const rows = apfRows().map((r) => ({ ...r, note: null }));
  const runs = chickRuns(rows, ANIL_BATCHES);
  ok("no note: the gap of 11 days still starts a new “Grower” run, suggested for the 14 Sep batch", runs.find((r) => r.label === "Grower" && r.from === "2026-11-17")?.suggestedId === 5);
  // a day with no deaths left out of a line (blank) does not split it
  const gap = apfRows().filter((r) => !(r.position === 1 && r.date === "2026-10-01"));
  const g = chickRuns(gap, ANIL_BATCHES);
  ok("a line blank for one day stays one run (still no batch card for the older Grower)", g.filter((r) => r.label === "Grower" && r.from < "2026-11-17").length === 1 && g.find((r) => r.label === "Grower" && r.from === "2026-09-01")?.suggestedId == null);
  // the register renumbers the lines after the old Grower leaves: "Chicks" moves to row 1 on 6 Nov
  const moved = apfRows().map((r) => (r.label === "Chicks" && r.date >= "2026-11-06" ? { ...r, position: 1 } : r));
  const m = chickRuns(moved, ANIL_BATCHES);
  ok("a line that moves to another row keeps its batch suggestion", m.filter((r) => r.label === "Chicks").every((r) => r.suggestedId === 5) && m.filter((r) => r.label === "Chicks").length === 2);
  // Grower without a note right after Chicks on the same row (the name changes as the birds grow)
  const renamed = [...span("2026-09-14", "2026-11-16").map((d) => row(d, 2, "Chicks", 5)), ...span("2026-11-17", "2026-11-20").map((d) => row(d, 2, "Grower", 1))];
  ok("same row, new name the next day → the same batch", chickRuns(renamed, ANIL_BATCHES).every((r) => r.suggestedId === 5));
}

{
  // Yash farm-like history: the older batch (arrived 23 May) on rows 1–3 from 12 Aug, written "Grower" from 19 Sep;
  // the batch that arrived 18 Sep on row 4 "Chicks" from 19 Sep
  const Y: ChickBatchInfo[] = [
    { id: 1, arrival: "2026-05-23", status: "moved_to_layer", movedToLayer: "2026-10-01" },
    { id: 3, arrival: "2026-09-18", status: "in_chick_shed", movedToLayer: null },
  ];
  const rows = [
    ...span("2026-08-12", "2026-09-18").flatMap((d) => [row(d, 1, "Left", 1), row(d, 2, "Right", 1)]),
    ...span("2026-09-19", "2026-09-30").flatMap((d) => [row(d, 1, "Grower", 1), row(d, 2, "Grower", 1), row(d, 4, "Chicks", 4)]),
  ];
  const runs = chickRuns(rows, Y);
  ok("Yash-like: rows 1–2 from 12 Aug → the batch that arrived 23 May", runs.filter((r) => r.from === "2026-08-12").every((r) => r.suggestedId === 1));
  ok("Yash-like: rows 1–2 renamed “Grower” on 19 Sep stay with the 23 May batch", runs.filter((r) => r.label === "Grower").every((r) => r.suggestedId === 1), JSON.stringify(runs.map((r) => [r.label, r.position, r.suggestedId])));
  ok("Yash-like: row 4 “Chicks” from 19 Sep → the batch that arrived 18 Sep", runs.find((r) => r.label === "Chicks")?.suggestedId === 3);
  ok("latestInShed skips a batch already moved to the layer cages", latestInShed(Y, "2026-10-05")?.id === 3 && latestInShed(Y, "2026-09-01")?.id === 1);
}

{
  // Yash farm's real shape: two batches in the shed together in July (23 May and 6 Jun, the second later split), lines
  // "1 Chicks" / "2 Chicks"; then rows 1–3 "Chicks" until 18 Sep, row 4 "Chicks" from 19 Sep (the batch of 18 Sep);
  // on 14 Oct a new batch arrives: row 3 "Chicks I" starts (new row), row 4 goes on as "Chicks II".
  const Y: ChickBatchInfo[] = [
    { id: 1, arrival: "2026-05-23", status: "moved_to_layer", movedToLayer: "2026-10-01" },
    { id: 2, arrival: "2026-06-06", status: "mixed", movedToLayer: null },
    { id: 3, arrival: "2026-09-18", status: "in_chick_shed", movedToLayer: null },
    { id: 4, arrival: "2026-10-14", status: "in_chick_shed", movedToLayer: null },
  ];
  const rows = [
    ...span("2026-07-02", "2026-07-31").flatMap((d) => [row(d, 1, "1 Chicks", 3, "batch dated 24-5-26"), row(d, 2, "2 Chicks", 1, "batch dated 6-6-26")]),
    ...span("2026-09-01", "2026-09-18").flatMap((d) => [row(d, 1, "Chicks", 2), row(d, 2, "Chicks", 1), row(d, 3, "Chicks", 1)]),
    ...span("2026-09-19", "2026-10-13").map((d) => row(d, 4, "Chicks", 20)),
    ...span("2026-10-14", "2026-10-20").flatMap((d) => [row(d, 3, "Chicks I", 8), row(d, 4, "Chicks II", 30)]),
  ];
  const runs = chickRuns(rows, Y);
  const july = runs.filter((r) => r.from === "2026-07-02");
  ok("Yash July: two batches in the shed → nothing preselected, the owner chooses (both listed)", july.length === 2 && july.every((r) => r.suggestedId == null && r.candidates.join() === "1,2"), JSON.stringify(july.map((r) => [r.label, r.suggestedId, r.candidates, r.why])));
  ok("…those lines are under “choose”, not “no batch card”, and not in any batch's suggested deaths", chooseRuns(runs).length >= 2 && noBatchRuns(runs).length === 0 && deathsByBatch(runs, Y).every((d) => d.suggestedRuns.every((r) => r.from !== "2026-07-02")));
  const r4 = runs.find((r) => r.position === 4 && r.label === "Chicks");
  ok("Yash: a new row 4 “Chicks” the day after the 18 Sep batch arrived → that batch (not the older rows' “Chicks”)", r4?.suggestedId === 3, JSON.stringify(r4));
  ok("Yash: on 14 Oct the new row 3 “Chicks I” → the batch that arrived that day", runs.find((r) => r.label === "Chicks I")?.suggestedId === 4);
  ok("Yash: row 4 going on as “Chicks II” → still the 18 Sep batch", runs.find((r) => r.label === "Chicks II")?.suggestedId === 3);
  ok("“Link all” only ever takes lines with one suggested batch", deathsByBatch(runs, Y).flatMap((d) => d.suggestedRuns).every((r) => r.suggestedId != null && r.candidates.length === 0));
}

ok("no rows: no runs", chickRuns([], ANIL_BATCHES).length === 0);
ok("no batch cards at all: every run is “no batch card”", noBatchRuns(chickRuns(apfRows(), [])).length === 3);

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
