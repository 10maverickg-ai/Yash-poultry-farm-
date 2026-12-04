// V22 A4: "Both" on the farm switch. Read-only: each farm's own figures, worked out by the same engines the one-farm screens
// use (nothing is merged before it is worked out), then shown side by side with a total. A figure a farm cannot give
// (no cost row for something, eggs sold without a rate) stays blank, never 0, and the total of a blank is blank too.
import { buildFarmCtx } from "@/lib/analytics/ctx";
import { loadEngineInput } from "@/lib/analytics/load";
import { dayTotals, lastDayOfData, type Ctx } from "@/lib/analytics/engine";
import { loadCostInput } from "@/lib/costs/load";
import { periodEconomics, type DayEconomics } from "@/lib/costs/engine";
import type { CostInput } from "@/lib/costs/engine";
import { FARM_CODES, type FarmCode } from "@/lib/farm";

export interface FarmFigures {
  farm: FarmCode | "ALL";
  /** days with register figures in the range */
  days: number;
  /** birds on the last day of the range that has figures */
  birds: number | null;
  deaths: number;
  eggs: number;
  trays: number;
  /** priced egg sales */
  revenue: number;
  /** eggs sold without a rate: their money is not in `revenue` */
  unpricedEggs: number;
  /** null when a cost is not entered (see `missing`) */
  cost: number | null;
  /** null when the cost is not complete or some eggs sold have no rate */
  profit: number | null;
  missing: string[];
}

export interface FarmData {
  farm: FarmCode;
  ctx: Ctx;
  cost: CostInput;
  latest: string | null;
}

export async function loadFarmData(farm: FarmCode): Promise<FarmData> {
  const [input, cost] = await Promise.all([loadEngineInput(farm), loadCostInput(farm)]);
  const { ctx } = buildFarmCtx(input);
  return { farm, ctx, cost, latest: ctx.dates.length ? lastDayOfData(ctx) : null };
}

export async function loadBothFarms(): Promise<FarmData[]> {
  return Promise.all(FARM_CODES.map((f) => loadFarmData(f)));
}

/** The last day every farm that has figures has figures for (so a total adds the same day), or null. */
export function commonLatest(data: readonly FarmData[]): string | null {
  const lasts = data.map((d) => d.latest).filter((x): x is string => !!x);
  if (!lasts.length) return null;
  return lasts.reduce((a, b) => (a < b ? a : b));
}

/** One farm's figures for from..to (a single day when from = to). */
export function figuresFor(d: FarmData, from: string, to: string): FarmFigures {
  const dates = d.ctx.dates.filter((x) => x >= from && x <= to);
  let deaths = 0;
  let eggs = 0;
  let trays = 0;
  for (const date of dates) {
    const t = dayTotals(d.ctx, date);
    if (!t) continue;
    deaths += t.mort;
    eggs += t.eggs;
    trays += t.trays;
  }
  const last = dates.length ? dayTotals(d.ctx, dates[dates.length - 1]) : null;
  const econ: DayEconomics[] = dates.length ? periodEconomics(d.cost, from, to, dates) : [];
  const missing = [...new Set(econ.flatMap((e) => e.missing))];
  const revenue = econ.reduce((s, e) => s + e.revenue, 0);
  const unpricedEggs = econ.reduce((s, e) => s + e.unpricedEggsSold, 0);
  const costTotal = econ.reduce((s, e) => s + e.cost.total, 0);
  const cost = dates.length && !missing.length ? costTotal : null;
  return {
    farm: d.farm,
    days: dates.length,
    birds: last ? last.birds : null,
    deaths,
    eggs,
    trays,
    revenue,
    unpricedEggs,
    cost,
    profit: cost != null && unpricedEggs === 0 ? revenue - cost : null,
    missing,
  };
}

/** The total column: a sum only where every farm with figures gave the number. */
export function totalOf(list: readonly FarmFigures[]): FarmFigures {
  const withDays = list.filter((f) => f.days > 0);
  const all = <K extends "birds" | "cost" | "profit">(k: K): number | null => (withDays.length && withDays.every((f) => f[k] != null) ? withDays.reduce((s, f) => s + (f[k] as number), 0) : null);
  return {
    farm: "ALL",
    days: Math.max(0, ...list.map((f) => f.days)),
    birds: all("birds"),
    deaths: list.reduce((s, f) => s + f.deaths, 0),
    eggs: list.reduce((s, f) => s + f.eggs, 0),
    trays: list.reduce((s, f) => s + f.trays, 0),
    revenue: list.reduce((s, f) => s + f.revenue, 0),
    unpricedEggs: list.reduce((s, f) => s + f.unpricedEggs, 0),
    cost: all("cost"),
    profit: all("profit"),
    missing: [],
  };
}
