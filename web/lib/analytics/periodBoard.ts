// V24 Section 5: the same answer-first blocks for a week, a month, a year or chosen dates. The numbers come from the period
// engine (summarizePeriod), compared with the period of the same length just before; "Needs you" and the egg stock are the
// board's, as of the period's last day with figures (for the current period that is the latest day). Pure, like board.ts.
import { SEGMENTS, segmentName, lastDayOfData, type Ctx, type Segment } from "./engine";
import { precedingRange, summarizePeriod, type PeriodExtras, type PeriodRange, type PeriodSummary } from "./period";
import type { CostInput } from "../costs/engine";
import { costMeaning, deathsMeaning, groupEggsMeaning, stockMeaning, verdictSentence, worstTone, type Meaning, type StockIn, type Tone } from "./meaning";
import { buildBoard, type Board, type RatePoint } from "./board";
import { needsCount, type NeedItem, type NeedsExtra } from "./needsYou";
import { dmy } from "../format";

export interface VerdictGroup {
  segment: Segment;
  name: string;
  hasData: boolean;
  eggs: { meaning: Meaning };
  deaths: { meaning: Meaning };
  /** one per egg ledger shown with the group, at the period's last day with figures */
  stocks: { segment: Segment; days: number | null; facts: StockIn; meaning: Meaning }[];
}

export interface PeriodBoard {
  range: PeriodRange;
  before: PeriodRange;
  /** the last day of the period with figures (null = none) */
  lastDate: string | null;
  verdict: { tone: Tone; text: string };
  groups: (VerdictGroup & { now: PeriodSummary; prev: PeriodSummary | null; deathsPerWeek: number | null })[];
  all: PeriodSummary;
  allPrev: PeriodSummary | null;
  needs: NeedItem[];
  /** the board of the last day (its stock and Needs you) */
  board: Board | null;
  money: { cost: Meaning; stocks: Board["money"]["stocks"] };
}

/** deaths per 1,000 birds a week, averaged over the period's days with figures (the period engine's own rate, scaled to 7 days) */
export function perWeek(s: PeriodSummary | null): number | null {
  if (!s || s.birds.deathsPer1000 == null || s.daysWithData === 0) return null;
  return (s.birds.deathsPer1000 / s.daysWithData) * 7;
}

const periodWords = (r: PeriodRange) => (r.kind === "week" ? "the week before" : r.kind === "month" ? "the month before" : r.kind === "year" ? "the year before" : "the same number of days before");

export function periodBoard(ctx: Ctx, extras: PeriodExtras, cost: CostInput, range: PeriodRange, more: { rates: readonly RatePoint[]; today: string } & Omit<NeedsExtra, "stock" | "money" | "today">): PeriodBoard {
  const before = precedingRange(range);
  const all = summarizePeriod(ctx, cost, extras, range, "all");
  const allPrev0 = summarizePeriod(ctx, cost, extras, before, "all");
  const allPrev = allPrev0.daysWithData > 0 ? allPrev0 : null;
  const lastDate = all.lastDate;
  // the open flags are today's list, so they belong only to a period that reaches the latest day
  const reachesLatest = !!lastDate && ctx.dates.length > 0 && lastDate === lastDayOfData(ctx);
  const board = lastDate ? buildBoard(ctx, extras, cost, lastDate, reachesLatest ? more : { ...more, flags: null }) : null;
  const prevWord = periodWords(range).replace(/^the/, "The");
  const span = range.kind === "week" && all.daysWithData === 7 ? "this week" : `a week on average over these ${all.daysWithData} days`;

  const groups = SEGMENTS.map((g) => {
    const now = summarizePeriod(ctx, cost, extras, range, g);
    const p0 = summarizePeriod(ctx, cost, extras, before, g);
    const prev = p0.daysWithData > 0 ? p0 : null;
    const fl = now.flocks;
    const eggs = groupEggsMeaning({ now: now.eggs.hdPooled, prev: prev?.eggs.hdPooled ?? null, wellBelow: fl.filter((f) => f.status === "red").map((f) => f.label), below: fl.filter((f) => f.status === "amber").map((f) => f.label), ramping: fl.filter((f) => f.status === "ramping").length, prevWord, figures: Object.fromEntries(fl.map((f) => [f.label, { hd: f.hd, ours: f.realisticHd, book: f.stdHd }])) });
    const dpw = perWeek(now);
    const deaths = deathsMeaning({ per1000: dpw, deaths: now.daysWithData ? now.birds.deaths : null, normalPer1000: perWeek(prev), normalFrom: prev ? "prevPeriod" : null, bookPer1000: null, birdCost: null, span });
    const bg = board?.groups.find((x) => x.segment === g);
    return { segment: g, name: segmentName(ctx, g), hasData: now.daysWithData > 0, now, prev, deathsPerWeek: dpw, eggs: { meaning: eggs }, deaths: { meaning: deaths }, stocks: (bg?.stocks ?? []).map((x) => ({ segment: g, days: x.days, facts: x.facts, meaning: stockMeaning(x.facts) })) };
  });

  const shown = groups.filter((g) => g.hasData);
  const needs = board?.needs ?? [];
  const latest = ctx.dates.length ? lastDayOfData(ctx) : null;
  const when = !lastDate ? "in these days" : lastDate === latest ? "today" : `on ${dmy(lastDate).slice(0, 6)}`;
  const c = needsCount(needs);
  const verdict = verdictSentence({ eggs: shown.map((g) => g.eggs.meaning.tone), deaths: shown.map((g) => g.deaths.meaning.tone), stock: shown.flatMap((g) => g.stocks.filter((x) => x.days != null).map((x) => x.meaning.tone)), needs: c.total, needsTone: worstTone(needs.map((n) => n.tone)), when });
  const m = all.money;
  const over = range.kind === "custom" ? `From ${dmy(range.from).slice(0, 6)} to ${dmy(range.to).slice(0, 6)}` : range.kind === "week" ? `In the week ${range.label}` : `In ${range.label}`;
  const perTray = costMeaning({ revenuePerEgg: m.revenuePerEgg, costPerEgg: m.costPerEgg, eggsSold: m.eggsSold, missing: [...m.neverEntered, ...m.missing.filter((x) => !m.neverEntered.includes(x))], unpricedEggs: m.unpricedEggs, eggsLaid: all.eggs.total, over });
  return { range, before, lastDate, verdict, groups, all, allPrev, needs, board, money: { cost: perTray, stocks: board?.money.stocks ?? [] } };
}
