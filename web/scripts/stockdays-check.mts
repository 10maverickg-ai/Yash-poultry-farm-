// V24 fix: egg stock in days = a ledger's closing balance ÷ the eggs added to THAT SAME ledger a day (its "produced" figure,
// average of the last 7 days up to the day). Not the eggs of a group's flocks: on Yash farm the young flock BAB-11 lays into the
// big ledger since 14 Dec, so "big stock ÷ the main flocks' eggs" read 9.4 days on 25 Dec instead of about 6.4.
// The big and the small ledger are never added; a ledger with fewer than 3 days of "produced" figures is "not enough days to tell".
//   npx tsx scripts/stockdays-check.mts [<yash-fixture-dir>] [<anil-fixture-dir>]
import { buildCtx, addDays, alertsFor, dayTotals, ledgerStock, ledgerStocks, LEDGER_MIN_ADDED_DAYS, type EngineInput, type ProdRow, type FlockRef } from "../lib/analytics/engine.ts";
import { attachRealistic } from "../lib/analytics/realistic.ts";
import { attachHeat } from "../lib/analytics/heat.ts";
import { allSegmentPanels } from "../lib/analytics/segments.ts";
import { stockMeaning, stockShort, STOCK_MIN_ADDED_DAYS } from "../lib/analytics/meaning.ts";
import { buildBoard, missingInputs } from "../lib/analytics/board.ts";
import { buildShare, readShareChoice } from "../lib/export/analytics.ts";
import { loadInput, loadCostFixture } from "./fixtureInput.mts";

let failed = 0;
const ok = (n: string, c: boolean, x = "") => { if (!c) failed++; console.log(`${c ? "PASS" : "FAIL"}  ${n}${c ? "" : "  " + x}`); };
const near = (a: number | null | undefined, b: number, d = 0.01) => a != null && Math.abs(a - b) <= d;
const noExtras = { sales: [], deductions: [], birdSales: [] };

ok("the engine and the meaning use the same 3-day minimum", LEDGER_MIN_ADDED_DAYS === 3 && STOCK_MIN_ADDED_DAYS === 3);

// ---- made-up farm: one main flock lays 8,000 a day; the big ledger takes 12,000 a day (another flock lays into it too)
const START = "2026-10-01";
const LAST = addDays(START, 39);
const std = Array.from({ length: 80 }, (_, i) => ({ age: 20 + i, hdp: 90, feedG: 100, cumDepl: 0.1 * (i + 1) }));
type Led = { produced?: (i: number) => number | null; closing?: (i: number) => number | null; row?: (i: number) => boolean };
function farm(big: Led, small: Led = {}): EngineInput {
  const fl: FlockRef[] = [{ id: "A", label: "F-A", breed: "BV300", placementDate: "2025-12-01", placementConfirmed: true, segment: "main" }];
  const prod: ProdRow[] = [];
  for (let i = 0; i < 40; i++) prod.push({ id: i + 1, date: addDays(START, i), flockId: "A", label: "F-A", mort: 2, feed: 40, eggs: 8000, pop: 10000, hd: 80, flagged: false, reviewed: false });
  const egg = [];
  for (let i = 0; i < 40; i++) {
    for (const [k, section, l] of [[0, "big", big], [1, "small", small]] as const) {
      if (l.row && !l.row(i)) continue;
      egg.push({ id: 9000 + i * 2 + k, date: addDays(START, i), section, produced: l.produced ? l.produced(i) : 0, opening: 0, closing: l.closing ? l.closing(i) : 0, reviewed: false });
    }
  }
  return { flocks: fl, prod, movements: [], egg, feedBoxes: [], chick: [], farmfreshDates: [], moulting: [], std, realisticOverrides: [] };
}
const ctxOf = (i: EngineInput) => { const c = buildCtx(i); attachRealistic(c); return c; };

{
  const c = ctxOf(farm({ produced: () => 12000, closing: () => 72000 }));
  const l = ledgerStock(c, LAST, "big");
  ok("days = the ledger's closing ÷ the eggs added to that ledger (72,000 ÷ 12,000 = 6), not ÷ the flocks' 8,000 (= 9)", near(l.days, 6) && near(l.perDay, 12000) && l.addedDays === 7, `${l.days} ${l.perDay} ${l.addedDays}`);
  const a = alertsFor(c, LAST).find((x) => x.kind === "egg_buildup");
  ok("the build-up alert uses the same days and says 'added a day'", !!a && /12,000 added a day = 6 days \(limit 5\)/.test(a.reason) && a.facts?.days === 6, a?.reason);
  const p = allSegmentPanels(c, noExtras, LAST).find((x) => x.segment === "main")!;
  ok("the group panel carries the same ledger line", p.eggLedgers.length === 1 && near(p.eggLedgers[0].days, 6));
  const m = stockMeaning({ days: l.days, eggs: l.closing, perDay: l.perDay, addedDays: l.addedDays, what: "Big egg stock", section: "big" });
  ok("the meaning line says the days, the eggs and what goes into the ledger a day", m.tone === "act" && m.text.startsWith("Big egg stock is about 6 days of eggs: 72,000 eggs (2,400 trays), and about 12,000 eggs go into it a day. Normal is 1 to 3 days."), m.text);
  ok("the meaning says how the days are counted, ledgers apart", /÷ the eggs added to the same ledger a day/.test(m.why) && /never added/.test(m.why), m.why);
}
{
  const c = ctxOf(farm({ produced: () => 12000, closing: () => 48000 }));
  ok("4 days of the ledger's own eggs is under the alert (by the flocks' eggs it would have read 6 days)", near(ledgerStock(c, LAST, "big").days, 4) && !alertsFor(c, LAST).some((x) => x.kind === "egg_buildup" && /added a day/.test(x.reason)));
}
{
  // only 2 days of "produced" in the last 7 (the rest not written)
  const c = ctxOf(farm({ produced: (i) => (i >= 38 ? 12000 : null), closing: () => 72000 }));
  const l = ledgerStock(c, LAST, "big");
  ok("fewer than 3 days of 'produced' figures: no days (never a guess)", l.days == null && l.addedDays === 2 && l.closing === 72000, `${l.days} ${l.addedDays}`);
  const m = stockMeaning({ days: l.days, eggs: l.closing, perDay: l.perDay, addedDays: l.addedDays, what: "Big egg stock" });
  ok("…and it says 'not enough days to tell'", m.text === "Big egg stock: 72,000 eggs (2,400 trays), not enough days to tell how many days of eggs this is." && /on at least 3 of the last 7 days; it has 2/.test(m.why), `${m.text} | ${m.why}`);
  ok("…the short line too", stockShort({ days: l.days, eggs: l.closing, what: "Big egg stock" }).text === "72,000 eggs: not enough days to tell.");
  ok("…and no build-up alert is made from it", !alertsFor(c, LAST).some((x) => x.kind === "egg_buildup"));
}
{
  // a small ledger with a balance: shown on its own line, its own days; never added to the big one
  const c = ctxOf(farm({ produced: () => 12000, closing: () => 36000 }, { produced: () => 3000, closing: () => 6000 }));
  const ls = ledgerStocks(c, LAST);
  ok("a small ledger with a balance is its own line: big 3 days, small 2 days", ls.length === 2 && ls[0].section === "big" && near(ls[0].days, 3) && ls[1].section === "small" && near(ls[1].days, 2), ls.map((x) => `${x.section} ${x.days}`).join(", "));
  ok("the two closings are never added (no 42,000 anywhere)", !ls.some((x) => x.closing === 42000));
}
{
  const c = ctxOf(farm({ produced: () => 12000, closing: () => 36000 }, { produced: () => 0, closing: () => 0 }));
  ok("a small ledger with no balance is not shown", ledgerStocks(c, LAST).map((x) => x.section).join() === "big");
}
{
  const c = ctxOf(farm({ produced: () => 12000, closing: () => 36000 }, { produced: () => 0, closing: () => 2940 }));
  const s = ledgerStocks(c, LAST).find((x) => x.section === "small")!;
  const m = stockMeaning({ days: s.days, eggs: s.closing, perDay: s.perDay, addedDays: s.addedDays, what: "Small egg stock" });
  ok("a balance with nothing added in 7 days: no days, and it says why", s.days == null && /^Small egg stock: 2,940 eggs \(98 trays\), not enough days to tell/.test(m.text) && /No eggs were added to this ledger/.test(m.why), `${m.text} | ${m.why}`);
}
{
  const c = ctxOf(farm({ produced: () => 12000, closing: () => 36000, row: (i) => i !== 39 }));
  const l = ledgerStock(c, LAST, "big");
  ok("no big-ledger row that day: 'not entered', never 0", !l.entered && l.closing == null && l.days == null && stockMeaning({ days: null, eggs: null, what: "Big egg stock" }).text === "Big egg stock: not entered for this day. Enter the egg stock page.", `${l.entered} ${l.closing} ${l.days}`);
}

// ---- the real cases (the local copy of the data to 25 Dec 2026)
const real = (dir: string | undefined, name: string, f: (dir: string) => void) => {
  if (!dir) return console.log(`SKIP  ${name}: no fixture directory given`);
  f(dir);
};
real(process.argv[2], "Yash farm", (dir) => {
  const ctx = buildCtx(loadInput(dir));
  attachRealistic(ctx);
  attachHeat(ctx);
  const D = "2026-12-25";
  if (!ctx.dates.includes(D)) return console.log("SKIP  Yash farm: the fixture does not reach 25 Dec 2026");
  const l = ledgerStock(ctx, D, "big");
  const main7 = Array.from({ length: 7 }, (_, i) => dayTotals(ctx, addDays(D, -i), "main")?.eggs ?? 0).reduce((s, x) => s + x, 0) / 7;
  console.log(`      Yash 25 Dec: big ledger ${l.closing} ÷ ${Math.round(l.perDay ?? 0)} added a day = ${l.days?.toFixed(2)} days (÷ the main flocks' ${Math.round(main7)} a day it read ${((l.closing ?? 0) / main7).toFixed(2)})`);
  ok("Yash 25 Dec: 4,58,970 eggs ÷ the big ledger's 72,133 a day = 6.36 days (was 9.42 by the main flocks' eggs)", l.closing === 458970 && near(l.perDay, 72132.86, 0.1) && near(l.days, 6.363, 0.005) && near((l.closing ?? 0) / main7, 9.42, 0.01));
  const cost = loadCostFixture(dir);
  const board = buildBoard(ctx, noExtras, cost, D, { rates: [], today: D, flags: null, missing: missingInputs(cost, [], D) });
  const st = board.money.stocks;
  ok("Yash 25 Dec board: one stock line, the big ledger, 'about 6.4 days'", st.length === 1 && st[0].facts.section === "big" && /^Big egg stock is about 6\.4 days of eggs: 4,58,970 eggs \(15,299 trays\), and about 72,133 eggs go into it a day\./.test(st[0].meaning.text), st.map((x) => x.meaning.text).join(" | "));
  const need = board.needs.find((n) => n.cause === "egg-stock");
  ok("Yash 25 Dec Needs you: 'Big eggs are piling up' with 6.4 days, and its alert says the same", !!need && need.title === "Big eggs are piling up" && /about 6\.4 days/.test(need.text) && need.alerts.some((a) => /72,133 added a day = 6\.36 days/.test(a.reason)) && !/9\.4/.test(need.text + need.alerts.map((a) => a.reason).join()), `${need?.text} | ${need?.alerts.map((a) => a.reason).join()}`);
  ok("Yash 25 Dec: the small ledger has no row that day, so no small stock line (and no 'not entered' stock line)", !board.groups.some((g) => g.stocks.some((x) => x.facts.section === "small")));
  const file = buildShare(ctx, cost, noExtras, readShareChoice(ctx, { view: "board", from: addDays(D, -6), to: D }, D), new Date("2026-12-25T08:00:00Z"), { rates: [], today: D });
  const rows = file.sheets[0]?.rows ?? [];
  const sr = rows.filter((r) => String(r.block).startsWith("3 Money") && /egg stock/i.test(String(r.about)));
  ok("Share file 25 Dec: the stock row says 4,58,970 eggs, about 6.4 days, and points to Needs you", sr.length === 1 && /^4,58,970 eggs, about 6\.4 days of eggs: see Needs you/.test(String(sr[0].text)), sr.map((r) => r.text).join(" | "));
  ok("Share file 25 Dec: no 9.4 anywhere in the Answer sheet", !rows.some((r) => /\b9\.4/.test(`${r.text} ${r.why}`)));

  // before 14 Dec the small ledger was its own stock: shown apart, never added
  const E = "2026-12-10";
  const b10 = buildBoard(ctx, noExtras, cost, E, { rates: [], today: D, flags: null, missing: missingInputs(cost, [], E) });
  const s10 = b10.money.stocks.map((x) => ({ sec: x.facts.section, eggs: x.facts.eggs, days: x.days }));
  ok("Yash 10 Dec: big and small shown apart (big 2,83,980 = 4.3 days; small 75,240 = 9.8 days)", s10.length === 2 && s10[0].sec === "big" && s10[0].eggs === 283980 && near(s10[0].days, 4.294, 0.005) && s10[1].sec === "small" && s10[1].eggs === 75240 && near(s10[1].days, 9.835, 0.005), JSON.stringify(s10));
  const all10 = JSON.stringify(b10) + JSON.stringify(buildShare(ctx, cost, noExtras, readShareChoice(ctx, { view: "board", from: addDays(E, -6), to: E }, E), new Date("2026-12-10T08:00:00Z"), { rates: [], today: E }).sheets[0]?.rows);
  ok("Yash 10 Dec: the two are never added (no 3,59,220 anywhere on the board or in the Share file)", !/3,59,220|359220/.test(all10));
  const r10 = (buildShare(ctx, cost, noExtras, readShareChoice(ctx, { view: "board", from: addDays(E, -6), to: E }, E), new Date("2026-12-10T08:00:00Z"), { rates: [], today: E }).sheets[0]?.rows ?? []).filter((r) => String(r.block).startsWith("3 Money") && /egg stock/i.test(String(r.about)));
  ok("Share file 10 Dec: one stock row per ledger", r10.length === 2 && r10[0].about === "Big egg stock" && r10[1].about === "Small egg stock", r10.map((r) => `${r.about}: ${r.text}`).join(" | "));
});
real(process.argv[3], "Anil farm", (dir) => {
  const ctx = buildCtx(loadInput(dir));
  attachRealistic(ctx);
  const D = "2026-12-25";
  if (!ctx.dates.includes(D)) return console.log("SKIP  Anil farm: the fixture does not reach 25 Dec 2026");
  const l = ledgerStock(ctx, D, "big");
  ok("Anil 25 Dec: 2,03,130 eggs ÷ the big ledger's 33,137 a day = 6.1 days (unchanged)", l.closing === 203130 && near(l.days, 6.13, 0.005), `${l.closing} ${l.perDay} ${l.days}`);
  ok("Anil 25 Dec: the small ledger has no balance, so one line", ledgerStocks(ctx, D).length === 1);
  const s = ledgerStocks(ctx, "2026-12-10").find((x) => x.section === "small");
  ok("Anil 10 Dec: the small ledger's 2,940 eggs with nothing added: shown on its own, 'not enough days to tell'", !!s && s.closing === 2940 && s.days == null && /not enough days to tell/.test(stockMeaning({ days: s.days, eggs: s.closing, perDay: s.perDay, addedDays: s.addedDays, what: "Small egg stock" }).text));
});

console.log(failed ? `\n${failed} FAILED` : "\nall stock-days checks passed");
process.exit(failed ? 1 : 0);
