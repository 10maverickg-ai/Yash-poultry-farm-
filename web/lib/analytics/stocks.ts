// V22b: Anil farm's feed stocks, one line each (Layer | New bird | Grower | Chick, the register's order): days of feed left
// and FCR per stock. PURE. Which flocks eat a stock comes ONLY from daily_feed_bag_stock_flocks (the box row's links),
// never from a fixed list.
//
// FCR of a stock = the bags that stock used (its box's "used" figure) × BAG_KG ÷ the egg kg of the flocks linked to it, over
// the last 7 days that stock has a "used" figure. The box is used rather than the flock rows' feed column because the rows
// do not always carry feed (the grower flock's feed is often blank on the page). A day is left out, on both sides, when the
// stock has no linked flock that day or a linked flock has no egg weight; the reason is given. A stock whose flocks laid no
// eggs (Chick feed goes to the chick batch) has no FCR and says why.
import { BAG_KG } from "../costs/engine";
import { feedDaysLeftByStock, feedStocksOn, flockName, isFeedStock, rowOn, type Ctx, type FeedDaysLeft } from "./engine";
import { eggWeightFor } from "./fcr";

export interface StockFcr {
  fcr: number | null;
  feedKg: number; // the counted days' bags × BAG_KG
  eggKg: number;
  eggs: number;
  days: number; // days counted
  from: string | null;
  to: string | null;
  leftOut: string | null; // days left out and why
  why: string | null; // plain reason when fcr is null
}
export interface StockLine {
  stock: string;
  flocks: string[]; // names of the flocks linked on the latest day with a box of this stock
  daysLeft: FeedDaysLeft | null;
  usedPerDay: number | null; // average "used" over the last 7 days with a figure
  fcr: StockFcr;
}

const WINDOW = 7;

/** The last `n` dates on or before `asOf` with a "used" figure for this stock, newest first. */
function datesWithUse(ctx: Ctx, asOf: string, stock: string, n: number): string[] {
  const out: string[] = [];
  const dates = [...ctx.boxByDate.keys()].filter((d) => d <= asOf).sort().reverse();
  for (const d of dates) {
    if ((ctx.boxByDate.get(d) ?? []).some((b) => b.group === stock && b.consumed != null)) out.push(d);
    if (out.length >= n) break;
  }
  return out;
}

export function stockFcr(ctx: Ctx, asOf: string, stock: string): StockFcr {
  const dates = datesWithUse(ctx, asOf, stock, WINDOW);
  let feedKg = 0;
  let eggKg = 0;
  let eggs = 0;
  let days = 0;
  const left = new Map<string, number>();
  const leave = (why: string) => left.set(why, (left.get(why) ?? 0) + 1);
  for (const d of dates) {
    const boxes = (ctx.boxByDate.get(d) ?? []).filter((b) => b.group === stock && b.consumed != null);
    const ids = [...new Set(boxes.flatMap((b) => b.flockIds))];
    if (ids.length === 0) { leave("no flock linked to this feed that day"); continue; }
    let dayEggKg = 0;
    let dayEggs = 0;
    let missing: string | null = null;
    for (const id of ids) {
      const e = rowOn(ctx, id, d)?.eggs ?? 0;
      if (e <= 0) continue;
      const w = eggWeightFor(ctx, id, d);
      if (w.grams == null) { missing = `${flockName(ctx, id)}: ${w.why ?? "no egg weight"}`; break; }
      dayEggKg += (e * w.grams) / 1000;
      dayEggs += e;
    }
    if (missing) { leave(missing); continue; }
    feedKg += boxes.reduce((s, b) => s + (b.consumed ?? 0), 0) * BAG_KG;
    eggKg += dayEggKg;
    eggs += dayEggs;
    days++;
  }
  const leftOut = left.size ? [...left].map(([why, n]) => `${n} day${n === 1 ? "" : "s"} left out (${why})`).join("; ") : null;
  let why: string | null = null;
  if (dates.length === 0) why = "no “used” figure for this feed yet";
  else if (days === 0) why = leftOut ?? "no day could be counted";
  else if (eggKg <= 0) why = "the flocks that eat this feed laid no eggs (growing birds or chicks), so there is no FCR";
  return { fcr: why ? null : feedKg / eggKg, feedKg, eggKg, eggs, days, from: dates[dates.length - 1] ?? null, to: dates[0] ?? null, leftOut: why ? null : leftOut, why };
}

/** One line per stock the farm's boxes hold on the latest day with boxes (on or before `asOf`), in the register's order. */
export function stockLines(ctx: Ctx, asOf: string): StockLine[] {
  const last = [...ctx.boxByDate.keys()].filter((d) => d <= asOf).sort().pop();
  if (!last) return [];
  const stocks = feedStocksOn(ctx, last).filter((s): s is string => s != null && isFeedStock(s));
  const left = new Map(feedDaysLeftByStock(ctx, last).map((x) => [x.stock, x]));
  return stocks.map((stock) => {
    const ids = [...new Set((ctx.boxByDate.get(last) ?? []).filter((b) => b.group === stock).flatMap((b) => b.flockIds))];
    const used = datesWithUse(ctx, last, stock, WINDOW).map((d) => (ctx.boxByDate.get(d) ?? []).filter((b) => b.group === stock).reduce((s, b) => s + (b.consumed ?? 0), 0));
    return {
      stock,
      flocks: ids.map((id) => flockName(ctx, id, "a flock")),
      daysLeft: left.get(stock) ?? null,
      usedPerDay: used.length ? used.reduce((s, x) => s + x, 0) / used.length : null,
      fcr: stockFcr(ctx, last, stock),
    };
  });
}
