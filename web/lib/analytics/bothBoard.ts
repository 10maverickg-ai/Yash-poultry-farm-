// V24 Section 4: the "Both" board. Each farm is worked out on its own by the same builders as its own screen (buildBoard for a
// day, periodBoard for a period); this file only puts the two side by side: which farm to look at first, one Needs-you list
// with the farm on each item, a fair per-bird comparison (and when it is NOT fair), and the 14-day lines of both farms.
// Pure: no database. Read-only on screen.
import { addDays, dayTotals, type Ctx } from "./engine";
import { makeRange, summarizeRange, type PeriodExtras, type PeriodSummary } from "./period";
import type { CostInput } from "../costs/engine";
import { firstReason, RANK_WORDS, type NeedItem } from "./needsYou";
import type { Board, RatePoint } from "./board";
import type { VerdictGroup } from "./periodBoard";
import { worstTone, type Tone } from "./meaning";
import { FARMS, type FarmCode } from "../farm";
import { n0, n1, n2 } from "../format";

export interface Side {
  farm: FarmCode;
  ctx: Ctx;
  extras: PeriodExtras;
  /** the day the side is about (day view) or the period's last day with figures */
  asOf: string | null;
  verdict: { tone: Tone; text: string } | null;
  groups: VerdictGroup[];
  needs: NeedItem[];
  stock: Board["money"]["stock"];
  /** the numbers compared: the board's last 7 days (day view) or the period */
  main: PeriodSummary | null;
  all: PeriodSummary | null;
  allPrev: PeriodSummary | null;
  /** main flocks' average age in weeks (weighted by birds), from the flock rows */
  mainAge: number | null;
}

export type Tagged = NeedItem & { farm: FarmCode };

const toneRank = (t: Tone) => (t === "act" ? 0 : t === "watch" ? 1 : 2);
export const byNeed = (a: NeedItem, b: NeedItem) => a.rank - b.rank || toneRank(a.tone) - toneRank(b.tone);

/** One list for both farms, each item tagged with its farm, in the Needs-you order (rank, then Act before Watch). */
export function combinedNeeds(sides: readonly Side[]): Tagged[] {
  const out: (Tagged & { i: number })[] = [];
  for (const s of sides) s.needs.forEach((n, i) => out.push({ ...n, farm: s.farm, i }));
  out.sort((a, b) => byNeed(a, b) || a.i - b.i);
  return out.map((x) => { const { i, ...rest } = x; void i; return rest; });
}

/** "Look at Anil farm first because feed is running out (money at risk)." — the farm whose top item ranks first. */
export function firstLook(sides: readonly Side[]): { farm: FarmCode | null; text: string } {
  const withNeeds = sides.filter((s) => s.needs.length > 0);
  if (!withNeeds.length) return { farm: null, text: "Nothing needs you on either farm." };
  const best = [...withNeeds].sort((a, b) => byNeed(a.needs[0], b.needs[0]) || b.needs.filter((n) => n.rank === a.needs[0].rank).length - a.needs.filter((n) => n.rank === a.needs[0].rank).length || b.needs.length - a.needs.length)[0];
  const other = sides.find((s) => s !== best);
  const tie = other && other.needs[0] && byNeed(best.needs[0], other.needs[0]) === 0;
  const why = firstReason(best.needs) ?? "";
  return {
    farm: best.farm,
    text: `Look at ${FARMS[best.farm].short} first because ${why}.${tie && other ? ` ${FARMS[other.farm].short} also has ${RANK_WORDS[other.needs[0].rank].toLowerCase()}: ${other.needs[0].title.replace(/^[A-Z][a-z]/, (x) => x.toLowerCase())}.` : ""}`,
  };
}

/** The numbers both screens compare for the day view: the 7 days that end on the day, for the main flocks and the farm. */
export function sevenDays(ctx: Ctx, cost: CostInput, extras: PeriodExtras, asOf: string): { main: PeriodSummary; all: PeriodSummary; allPrev: PeriodSummary | null } {
  const r = makeRange(addDays(asOf, -6), asOf);
  const p = makeRange(addDays(asOf, -13), addDays(asOf, -7));
  const prev = summarizeRange(ctx, cost, extras, p, { segment: "all" });
  return { main: summarizeRange(ctx, cost, extras, r, { segment: "main" }), all: summarizeRange(ctx, cost, extras, r, { segment: "all" }), allPrev: prev.daysWithData ? prev : null };
}

/** Main flocks' average age in weeks, weighted by birds. */
export function mainAge(board: Board | null): number | null {
  const rows = board?.flocks.find((g) => g.segment === "main")?.rows ?? [];
  const w = rows.filter((r) => r.card.ageWeeks != null && (r.card.birds ?? 0) > 0);
  const birds = w.reduce((s, r) => s + (r.card.birds ?? 0), 0);
  return birds > 0 ? w.reduce((s, r) => s + r.card.ageWeeks! * (r.card.birds ?? 0), 0) / birds : null;
}

export interface CompareRow {
  key: string;
  label: string;
  /** what a bigger number means */
  better: "higher" | "lower";
  values: (number | null)[];
  fmt: (v: number) => string;
  /** the difference first farm − second, in words, or why there is none */
  diff: string;
  /** the comparison is not fair (see the notes) */
  unfair: boolean;
}

/** A farm's per-bird numbers (all from the period engine), each per bird or per egg so a small farm and a big one compare. */
export function fairCompare(sides: readonly Side[]): { rows: CompareRow[]; notes: string[] } {
  const [a, b] = sides;
  const notes: string[] = [];
  const name = (s: Side) => FARMS[s.farm].short;
  const ageGap = a?.mainAge != null && b?.mainAge != null ? Math.abs(a.mainAge - b.mainAge) : null;
  const AGE_FAIR_WEEKS = 10;
  const agesUnfair = ageGap != null && ageGap >= AGE_FAIR_WEEKS;
  if (agesUnfair) notes.push(`Not a fair comparison of eggs: ${name(a)}'s main birds are on average ${n0(a.mainAge!)} weeks old and ${name(b)}'s ${n0(b.mainAge!)} weeks. Older birds lay fewer eggs and eat more.`);
  else if (a?.mainAge == null || b?.mainAge == null) notes.push("The birds' ages are not known on one farm, so the eggs line may not be a fair comparison.");
  const feedPart = (s: Side) => (s.all && s.all.daysWithData > 0 && (!s.all.feed.recorded || s.all.feed.daysRecorded < s.all.daysWithData) ? `${name(s)} has feed on ${s.all.feed.daysRecorded} of ${s.all.daysWithData} days` : null);
  const feedGaps = sides.map(feedPart).filter((x): x is string => !!x);
  if (feedGaps.length) notes.push(`Feed is not recorded every day (${feedGaps.join("; ")}), so feed per bird is not a fair comparison.`);
  const never = sides.filter((s) => s.all && s.all.money.neverEntered.length);
  if (never.length) notes.push(`Costs never entered on ${never.map((s) => `${name(s)} (${s.all!.money.neverEntered.join(", ")})`).join(" and ")}, so cost and profit are not a fair comparison.`);
  const unpriced = sides.filter((s) => s.all && s.all.money.unpricedEggs > 0);
  if (unpriced.length) notes.push(`Some eggs sold have no rate on ${unpriced.map(name).join(" and ")}, so money per egg leaves them out.`);

  const row = (key: string, label: string, better: "higher" | "lower", get: (s: Side) => number | null, fmt: (v: number) => string, unfair: boolean, unit: string): CompareRow => {
    const values = sides.map(get);
    const [x, y] = values;
    let diff = "–";
    if (x != null && y != null) {
      const d = x - y;
      // a gap under 2% of the number is no real difference (one gram of feed, a tenth of an egg)
      if (Math.abs(d) < 1e-9 || fmt(Math.abs(d)) === fmt(0)) diff = "the same";
      else if (Math.abs(d) < 0.02 * Math.max(Math.abs(x), Math.abs(y))) diff = "about the same";
      else {
        const ahead = (better === "higher") === d > 0 ? a : b;
        diff = `${fmt(Math.abs(d))}${unit} ${d > 0 ? "more" : "less"} on ${name(a)}: ${name(ahead)} is better`;
      }
    } else diff = x == null && y == null ? "not entered on either farm" : `not entered on ${name(x == null ? a : b)}`;
    return { key, label, better, values, fmt, diff, unfair };
  };
  const rows: CompareRow[] = [
    row("hd", "Eggs per 100 birds (main flocks)", "higher", (s) => s.main?.eggs.hdPooled ?? null, n1, agesUnfair, ""),
    row("deaths", "Deaths per 1,000 birds a week (all birds)", "lower", (s) => (s.all && s.all.birds.deathsPer1000 != null && s.all.daysWithData ? (s.all.birds.deathsPer1000 / s.all.daysWithData) * 7 : null), n1, agesUnfair, ""),
    row("feed", "Feed per bird a day (g)", "lower", (s) => s.all?.feed.gPerBirdDay ?? null, n0, feedGaps.length > 0 || agesUnfair, " g"),
    row("rev", "Money from each egg sold (₹)", "higher", (s) => s.all?.money.revenuePerEgg ?? null, n2, unpriced.length > 0, ""),
    row("cost", "Cost of each egg laid (₹, estimate)", "lower", (s) => s.all?.money.costPerEgg ?? null, n2, never.length > 0, ""),
    row("tray", "Money left per tray sold (₹, estimate)", "higher", (s) => (s.all?.money.revenuePerEgg != null && s.all.money.costPerEgg != null ? (s.all.money.revenuePerEgg - s.all.money.costPerEgg) * 30 : null), n0, never.length > 0 || unpriced.length > 0, ""),
  ];
  return { rows, notes };
}

// ---- the four charts, one line per farm ------------------------------------------------------------------------------------
export interface BothTrends {
  dates: string[];
  hd: (number | null)[][];
  deaths: (number | null)[][];
  soldPer100: (number | null)[][];
  rate: (number | null)[];
  meaning: { hd: string; deaths: string; sold: string; rate: string };
}

const avg = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };

export function bothTrends(sides: readonly Side[], rates: readonly RatePoint[], asOf: string, days = 14): BothTrends {
  const dates = Array.from({ length: days }, (_, i) => addDays(asOf, i - days + 1));
  const hd = sides.map((s) => dates.map((d) => dayTotals(s.ctx, d, "main")?.hd ?? null));
  // deaths per 1,000 birds a day: the farms are not the same size, so the count alone would not compare
  const deaths = sides.map((s) => dates.map((d) => { const t = dayTotals(s.ctx, d, "all"); return t && t.birds > 0 ? (t.mort / t.birds) * 1000 : null; }));
  // eggs sold for every 100 laid over the 7 days that end on each day (a sale is lumpy; 100 = selling all that is laid)
  const soldPer100 = sides.map((s) => dates.map((d) => {
    let laid = 0;
    let sold = 0;
    let rows = 0;
    for (let i = 0; i < 7; i++) {
      const day = addDays(d, -i);
      const t = dayTotals(s.ctx, day, "all");
      if (t) { laid += t.eggs; rows++; }
    }
    for (const x of s.extras.sales) if (x.date > addDays(d, -7) && x.date <= d) sold += x.eggs;
    return rows >= 5 && laid > 0 ? (sold / laid) * 100 : null;
  }));
  const rateBy = new Map(rates.map((r) => [r.date, r.rate]));
  const rate = dates.map((d) => rateBy.get(d) ?? null);
  const word = (vals: (number | null)[], f: (v: number) => string) => {
    const a = avg(vals.slice(0, 7));
    const b = avg(vals.slice(7));
    if (a == null || b == null) return "not enough days";
    return Math.abs(b - a) < 0.05 * Math.max(Math.abs(a), 1) ? `about the same (${f(a)} then ${f(b)})` : `${b < a ? "down" : "up"} from ${f(a)} to ${f(b)}`;
  };
  const nm = (i: number) => FARMS[sides[i].farm].short;
  const lastSold = soldPer100.map((v) => { for (let i = v.length - 1; i >= 0; i--) if (v[i] != null) return v[i]; return null; });
  const rv = rate.filter((x): x is number => x != null);
  return {
    dates,
    hd,
    deaths,
    soldPer100,
    rate,
    meaning: {
      hd: sides.map((_, i) => `${nm(i)}: ${word(hd[i], n1)}`).join(". ") + ", first week against the last.",
      deaths: sides.map((_, i) => `${nm(i)}: ${word(deaths[i], (v) => n2(v))}`).join(". ") + " deaths per 1,000 birds a day.",
      sold: sides.map((_, i) => (lastSold[i] == null ? `${nm(i)}: not enough days` : `${nm(i)} sold ${n0(lastSold[i]!)} of every 100 eggs laid in the last 7 days${lastSold[i]! < 90 ? ", so its stock is growing" : lastSold[i]! > 110 ? ", so its stock is going down" : ""}`)).join(". ") + ".",
      rate: rv.length >= 2 ? `One rate for both farms: ₹${n2(rv[0])} on the first day with a rate, ₹${n2(rv[rv.length - 1])} on the last.` : "Not enough egg rates entered to draw a line.",
    },
  };
}

export const sidesTone = (sides: readonly Side[]) => worstTone(sides.map((s) => s.verdict?.tone ?? "ok"));
