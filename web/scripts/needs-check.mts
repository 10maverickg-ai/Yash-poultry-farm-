// V24 Block 2: one ranked, de-duplicated "Needs you" list.   npx tsx scripts/needs-check.mts <fixture-dir>
// 1. The real case: Yash farm BAB-4 on 20 Dec 2026 (deaths 14 and 12 on 19 and 20 Dec, eggs down) was on the old board in
//    four or more places (two alert cards, its flock card's deaths line, Today's "wrong now" list ...). Now it is ONE item,
//    which still carries every alert behind it (so "This was real / noise" and "Reviewed" keep working).
// 2. Small made-up farms: a healthy flock gives "nothing needs you"; the rank order is animals, money, eggs, data.
import { buildCtx, addDays, alertsFor, flockCards, watchList, type EngineInput, type ProdRow, type FlockRef } from "../lib/analytics/engine.ts";
import { attachRealistic, slipItems } from "../lib/analytics/realistic.ts";
import { attachHeat } from "../lib/analytics/heat.ts";
import { buildToday } from "../lib/analytics/today.ts";
import { needsYou, needsCount, firstReason } from "../lib/analytics/needsYou.ts";
import { loadInput, loadCostFixture } from "./fixtureInput.mts";
import { buildBoard, missingInputs } from "../lib/analytics/board.ts";
import { buildShare, readShareChoice } from "../lib/export/analytics.ts";

let failed = 0;
const ok = (n: string, c: boolean, x = "") => { if (!c) failed++; console.log(`${c ? "PASS" : "FAIL"}  ${n}${c ? "" : "  " + x}`); };
const fx = process.argv[2];

if (fx) {
  const input = loadInput(fx);
  const ctx = buildCtx(input);
  attachRealistic(ctx);
  attachHeat(ctx);
  const D = "2026-12-20";
  const bab4 = [...ctx.flockById.values()].find((f) => f.label === "BAB-4");
  if (!bab4 || !ctx.dates.includes(D)) {
    console.log("SKIP  the fixture has no BAB-4 on 20 Dec 2026 (needs the copy of the data to 25 Dec)");
  } else {
    // where the same fact used to appear
    const places: string[] = [];
    for (const a of alertsFor(ctx, D)) if (a.flockId === bab4.id) places.push(`alert card: ${a.kind}`);
    const card = flockCards(ctx, D).find((c) => c.flockId === bab4.id)!;
    if (card.death && (card.death.status === "red" || card.death.status === "amber")) places.push(`flock card deaths: ${card.death.status}`);
    if (card.status === "red" || card.status === "amber") places.push(`flock card colour: ${card.status}`);
    for (const w of watchList(ctx, D)) if (w.flockId === bab4.id) places.push(`what can go wrong: ${w.kind}`);
    const t = buildToday(ctx, { sales: [], deductions: [], birdSales: [] }, loadCostFixture(fx), D, [], D);
    for (const x of [...t.wrong, ...t.soon]) if (x.title.includes("BAB-4")) places.push(`Today: ${x.id.split("-")[0]}`);
    for (let i = 1; i <= 6; i++) for (const a of alertsFor(ctx, addDays(D, -i))) if (a.flockId === bab4.id) { places.push(`earlier this week: ${a.kind} ${addDays(D, -i)}`); break; }
    console.log(`      BAB-4 on 20 Dec was in ${places.length} places: ${places.join("; ")}`);
    ok("BAB-4 on 20 Dec appeared in at least 4 places on the old screens", places.length >= 4, String(places.length));

    const list = needsYou(ctx, D);
    const mine = list.filter((x) => x.flockId === bab4.id);
    ok("now BAB-4 is ONE item in Needs you", mine.length === 1, mine.map((x) => x.id).join(", "));
    const it = mine[0];
    ok("it is the top rank: animals at risk, Act", it?.rank === 1 && it.tone === "act" && list[0].id === it.id, `${it?.rank} ${it?.tone} first=${list[0]?.id}`);
    ok("it names the deaths with their days (14 on 19 Dec and 12 on 20 Dec), the usual and the egg fall", !!it && /14 on 19 Dec and 12 on 20 Dec/.test(it.text) && /usual is about \d+ a day/.test(it.text) && /eggs fell \d+%/.test(it.text), it?.text);
    ok("the next step is 'worth a vet look' (no diagnosis)", !!it && /^Worth a vet look/.test(it.next ?? "") && !/disease|infection|virus/i.test(it.text + it.next), it?.next ?? "");
    const kinds = new Set(it?.alerts.map((a) => a.kind));
    ok("it carries both of the day's alerts (flock health AND production drop) for the feedback buttons", kinds.has("flock_health") && kinds.has("production_drop"), [...kinds].join(","));
    ok("its sources are listed once each", !!it && new Set(it.from).size === it.from.length && it.from.includes("alert"), it?.from.join(","));
    ok("its link goes to the flock's own page", it?.href === `/flocks/${bab4.id}`, it?.href);
    // no other item repeats the same (who, cause)
    ok("no two items share (who, cause)", new Set(list.map((x) => x.id)).size === list.length);
    ok("ranked: every rank is ≥ the one before", list.every((x, i) => i === 0 || x.rank >= list[i - 1].rank), list.map((x) => x.rank).join(","));
    ok("every item has a reason with a number and a place to tap", list.every((x) => /\d/.test(x.text) && x.href.startsWith("/")), list.filter((x) => !/\d/.test(x.text)).map((x) => x.title).join(" | "));
    ok("the Both view's 'look here first' reason comes from the top item (flock names keep their capitals)", firstReason(list) === "BAB-4 may be sick (animals at risk)", firstReason(list) ?? "");
    const c = needsCount(list);
    ok("counts: total and animals at risk", c.total === list.length && c.animals >= 1);
    // the slip items, if any, are in the list once (they used to be a separate "what can go wrong" line)
    for (const s of slipItems(ctx)) ok(`slip ${s.id} is in the list once`, list.filter((x) => x.flockId === s.id).length === 1);
  
  // V24 share / export: the file opens with the same answer as the screen, in the same order
  if (bab4 && ctx.dates.includes(D)) {
    const cost = loadCostFixture(fx);
    const extras = { sales: [], deductions: [], birdSales: [] };
    const board = buildBoard(ctx, extras, cost, D, { rates: [], today: D, flags: null, missing: missingInputs(cost, [], D) }); // as the screen builds it
    const file = buildShare(ctx, cost, extras, readShareChoice(ctx, { view: "board", from: addDays(D, -6), to: D }, D), new Date("2026-12-20T08:00:00Z"), { rates: [], today: D });
    const ans = file.sheets[0];
    ok("share: the first sheet is the Answer", ans?.name === "Answer", file.sheets.map((x) => x.name).join(", "));
    const rows = ans?.rows ?? [];
    ok("share: the first row is the screen's verdict", rows[0]?.text === board.verdict.text, String(rows[0]?.text));
    const needRows = rows.filter((r) => String(r.block).startsWith("2 Needs you"));
    ok("share: Needs you in the screen's order, each once", needRows.length === board.needs.length && needRows.every((r, k) => String(r.text).startsWith(board.needs[k].title)), needRows.map((r) => r.text).join(" | ").slice(0, 200));
    ok("share: BAB-4 is one row, with its dated deaths", needRows.filter((r) => String(r.about).includes("BAB-4")).length === 1 && needRows.some((r) => /14 on 19 Dec and 12 on 20 Dec/.test(String(r.text))));
    ok("share: a next step is in its own column, not also in the sentence", rows.every((r) => !r.next || !String(r.text).endsWith(String(r.next))));
    ok("share: money and stock come last", String(rows[rows.length - 1]?.block).startsWith("3 Money"));
  }
}
} else {
  console.log("SKIP  no fixture directory given: the BAB-4 case is not checked (made-up farms below still run)");
}

// ---- small made-up farms
const std = Array.from({ length: 80 }, (_, i) => ({ age: 20 + i, hdp: 90, feedG: 100, cumDepl: 0.1 * (i + 1) }));
const START = "2026-10-01";
let id = 0;
function farm(flocks: { id: string; deaths?: (i: number) => number; hd?: (i: number) => number }[], days = 40): EngineInput {
  const fl: FlockRef[] = flocks.map((f) => ({ id: f.id, label: `F-${f.id}`, breed: "BV300", placementDate: "2025-12-01", placementConfirmed: true, segment: "main" }));
  const prod: ProdRow[] = [];
  for (const f of flocks) {
    let pop = 10000;
    for (let i = 0; i < days; i++) {
      const hd = f.hd?.(i) ?? 80;
      const mort = f.deaths?.(i) ?? 4;
      pop -= mort; // the bird count goes down by the deaths, so the bird-count chain adds up
      prod.push({ id: ++id, date: addDays(START, i), flockId: f.id, label: `F-${f.id}`, mort, feed: 40, eggs: Math.round((hd / 100) * pop), pop, hd, flagged: false, reviewed: false });
    }
  }
  // one big-egg ledger row a day, with a small stock (sold every day), so the ledger is complete
  const egg = Array.from({ length: days }, (_, i) => ["big", "small"].map((section, k) => ({ id: 9000 + i * 2 + k, date: addDays(START, i), section, produced: section === "big" ? 16000 : 0, opening: section === "big" ? 16000 : 0, closing: section === "big" ? 16000 : 0, reviewed: false }))).flat();
  return { flocks: fl, prod, movements: [], egg, feedBoxes: [], chick: [], farmfreshDates: [], moulting: [], std, realisticOverrides: [] };
}
const run = (i: EngineInput, extra = {}) => { const c = buildCtx(i); attachRealistic(c); return needsYou(c, addDays(START, 39), extra); };

ok("a healthy farm: nothing needs you", run(farm([{ id: "A" }])).length === 0, run(farm([{ id: "A" }])).map((x) => `${x.title}: ${x.text}`).join(" | "));
{
  const sick = farm([{ id: "A", deaths: (i) => (i === 38 ? 14 : i === 39 ? 16 : 4), hd: (i) => (i >= 32 ? 80 - (i - 31) * 1.3 : 80) }, { id: "B" }]);
  const l = run(sick, { flags: { count: 2, named: [{ date: "2026-11-08", text: "Sukha small sale: price assumed 6.17, please confirm." }] }, money: { revenuePerEgg: 4.5, costPerEgg: 5.2, eggsSold: 1000, missing: [], unpricedEggs: 0 } });
  const a = l.filter((x) => x.flockId === "A");
  ok("made-up sick flock: one item, rank 1", a.length === 1 && a[0].rank === 1, l.map((x) => `${x.rank}:${x.title}`).join(" | "));
  const ranks = l.map((x) => x.rank);
  ok("rank order animals → money → data", JSON.stringify(ranks) === JSON.stringify([...ranks].sort()), ranks.join(","));
  ok("a loss per tray is money at risk (rank 2)", l.some((x) => x.cause === "money" && x.rank === 2));
  const f = l.find((x) => x.cause === "flags");
  ok("open flags are rank 4 and name the assumed price", f?.rank === 4 && /price assumed 6\.17/.test(f.text) && f.href === "/flagged", f?.text);
  ok("the healthy flock B is not in the list", !l.some((x) => x.flockId === "B"));
}

console.log(failed ? `\n${failed} FAILED` : "\nall needs-you checks passed");
process.exit(failed ? 1 : 0);
