// V24: the day board for one farm, answer first and then proof. One place builds every block from the engine, so the
// screen, the Both view and the shared file show the same numbers, in the same order, with the same meaning lines.
// Pure (no database): the caller loads the engine input, costs, sales, the egg rates and the open flags.
import {
  addDays,
  breedKey,
  dayTotals,
  flockCards,
  HEALTH_RULE,
  isActiveFlock,
  lastDayOfData,
  ledgerSegment,
  segmentName,
  segmentOn,
  SEGMENTS,
  stdFor,
  wholeFarmLedgers,
  type Ctx,
  type FlockCard,
  type Segment,
} from "./engine";
import { bandAgeWeeks, findBand, seasonOf } from "./realistic";
import { allSegmentPanels, type SegmentPanel } from "./segments";
import type { PeriodExtras } from "./period";
import { dayEconomics, rangeEconomics, costsNeverEntered, type CostInput, type DayEconomics } from "../costs/engine";
import { deathsMeaning, feedMeaning, groupEggsMeaning, stockMeaning, costMeaning, verdictSentence, worstTone, rateWords, type Meaning, type StockIn, type Tone } from "./meaning";
import { dmy, n0, n1 } from "../format";
import { needsYou, needsCount, flockDeathMeaning, flockEggsMeaning, type NeedItem, type NeedsExtra } from "./needsYou";

export interface RatePoint { date: string; rate: number }

/** The egg rate over the 7 days ending `asOf`: the first, the highest and the last known (one rate for both farms). */
export function rateWindow(rates: readonly RatePoint[], asOf: string, days = 7): StockIn["rate"] {
  const w = rates.filter((r) => r.date <= asOf && r.date > addDays(asOf, -days)).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (w.length < 2) return null;
  const hi = w.reduce((a, b) => (b.rate > a.rate ? b : a));
  return { first: w[0].rate, firstDate: w[0].date, high: hi.rate, highDate: hi.date, last: w[w.length - 1].rate, lastDate: w[w.length - 1].date };
}

/** The longest run of days in the last 7 with no sale of a group's eggs (at least 2 days), or null. */
export function noSaleRun(ctx: Ctx, extras: PeriodExtras, asOf: string, seg: Segment, days = 7): { from: string; to: string; days: number } | null {
  const whole = wholeFarmLedgers(ctx);
  const sold = new Set(
    extras.sales
      .filter((s) => s.eggs > 0 && (whole || ledgerSegment(ctx, s.grade === "small" ? "small" : "big", s.date) === seg))
      .map((s) => s.date)
  );
  let best: { from: string; to: string; days: number } | null = null;
  let run: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(asOf, -i);
    if (!sold.has(d)) run.push(d);
    if (sold.has(d) || i === 0) {
      if (run.length >= 2 && (!best || run.length >= best.days)) best = { from: run[0], to: run[run.length - 1], days: run.length };
      run = [];
    }
  }
  return best;
}

/** The stock lines shown with a group, one per egg ledger (V24 fix: each ledger's closing ÷ the eggs added to that same
 * ledger; the big and the small ledger are never added), with the rate and the days without a sale. Empty when the group
 * keeps no egg ledger (Anil farm's young flocks: both ledgers are shown with the main group). */
export function stockFacts(ctx: Ctx, extras: PeriodExtras, rates: readonly RatePoint[], p: SegmentPanel): StockIn[] {
  return p.eggLedgers.map((l) => ({
    section: l.section,
    days: l.days,
    eggs: l.closing,
    perDay: l.perDay,
    addedDays: l.addedDays,
    what: l.section === "big" ? "Big egg stock" : "Small egg stock",
    noSale: noSaleRun(ctx, extras, p.asOf, p.segment),
    rate: rateWindow(rates, p.asOf),
  }));
}

/** A group's deaths this week per 1,000 birds, against its own 4 weeks before (deaths, birds: the same day totals as the panel). */
export function groupDeaths(ctx: Ctx, asOf: string, seg: Segment): { per1000: number | null; deaths: number; normalPer1000: number | null; highDays: { date: string; deaths: number }[] } {
  const days = (from: number, n: number) => {
    const out: { date: string; deaths: number; birds: number }[] = [];
    for (let i = from; i < from + n; i++) {
      const d = addDays(asOf, -i);
      const t = dayTotals(ctx, d, seg);
      if (t) out.push({ date: d, deaths: t.mort, birds: t.birds });
    }
    return out;
  };
  const rate = (xs: { deaths: number; birds: number }[]) => {
    if (xs.length < 5) return null;
    const birds = xs.reduce((s, x) => s + x.birds, 0) / xs.length;
    return birds > 0 ? ((xs.reduce((s, x) => s + x.deaths, 0) / xs.length) * 7 * 1000) / birds : null;
  };
  const week = days(0, 7);
  const before = days(7, 28);
  const normal = before.length >= 14 ? rate(before) : null;
  const per1000 = rate(week);
  // a day is above usual by the flock-health rule's own day test (1.5× the usual, and at least 3 more)
  const highDays = normal == null ? [] : week.filter((x) => { const u = (normal / 7 / 1000) * x.birds; return x.deaths > Math.max(u * HEALTH_RULE.deathMultiple, u + HEALTH_RULE.minExtraDeaths); }).map((x) => ({ date: x.date, deaths: x.deaths })).reverse();
  return { per1000, deaths: week.reduce((s, x) => s + x.deaths, 0), normalPer1000: normal, highDays };
}

/** This farm's own normal feed for a flock's age (g per bird a day): the book × the learned feed ratio, like the realistic HD. */
export function feedNormalFor(ctx: Ctx, flockId: string, date: string): number | null {
  const flock = ctx.flockById.get(flockId);
  const model = ctx.realistic;
  if (!flock || !model || breedKey(flock.breed) !== "BV300") return null;
  const group = segmentOn(ctx, flockId, date);
  const age = stdFor(ctx, flock, date).age;
  const bandAge = bandAgeWeeks(flock, date);
  if (!group || age == null || bandAge == null || bandAge < 0) return null;
  const book = ctx.input.std.find((s) => s.age === age)?.feedG ?? null;
  const band = findBand(model, group, "feed", bandAge, seasonOf(date));
  return book != null && band?.ratio != null ? book * band.ratio : null;
}

export interface GroupVerdict {
  segment: Segment;
  name: string;
  hasData: boolean;
  panel: SegmentPanel;
  eggs: { value: number | null; meaning: Meaning };
  deaths: { per1000: number | null; meaning: Meaning };
  /** one per egg ledger shown with the group (big, and small when it has a balance) */
  stocks: StockLine[];
}
export interface StockLine { segment: Segment; days: number | null; meaning: Meaning; facts: StockIn }

export interface FlockRow {
  card: FlockCard;
  eggs: Meaning;
  deaths: Meaning | null;
  deathsPer1000: number | null;
  feed: Meaning;
  /** in the Needs-you list (its rank), so the row can say "see above" instead of repeating the reason */
  need: NeedItem | null;
  worst: Tone;
}

export interface Board {
  asOf: string;
  latest: boolean;
  verdict: { tone: Tone; text: string };
  groups: GroupVerdict[];
  needs: NeedItem[];
  /** the day, the last 7 days (money at risk is judged on the 7 days, as the old board's watch line was), the per-tray line */
  money: { day: DayEconomics; week: ReturnType<typeof rangeEconomics>; neverEntered: string[]; cost: Meaning; stocks: StockLine[] };
  flocks: { segment: Segment; name: string; rows: FlockRow[] }[];
  gone: FlockCard[];
}

export function buildBoard(ctx: Ctx, extras: PeriodExtras, cost: CostInput, asOf: string, more: { rates: readonly RatePoint[]; today: string } & Omit<NeedsExtra, "stock" | "money" | "today">): Board {
  const panels = allSegmentPanels(ctx, extras, asOf);
  const latest = lastDayOfData(ctx);
  const all = flockCards(ctx, asOf);
  const isLive = (c: FlockCard) => c.status !== "left" && (asOf < latest || isActiveFlock(ctx, c.flockId));
  const live = all.filter(isLive);
  const day = dayEconomics(cost, asOf);
  const never = costsNeverEntered(cost);
  const week = rangeEconomics(cost, addDays(asOf, -6), asOf);
  const money = { revenuePerEgg: week.revenuePerEgg, costPerEgg: week.costPerEgg, eggsSold: week.eggsSold, missing: [...never, ...day.missing.filter((m) => !never.includes(m))], unpricedEggs: week.unpricedEggsSold, days: week.days, eggsLaid: week.eggsProduced };
  const stock: { segment: Segment; facts: StockIn }[] = panels.flatMap((p) => (p.hasData ? stockFacts(ctx, extras, more.rates, p).map((facts) => ({ segment: p.segment, facts })) : []));
  const needs = needsYou(ctx, asOf, { ...more, today: more.today, stock, money });

  const groups: GroupVerdict[] = panels.map((p) => {
    const mine = live.filter((c) => c.segment === p.segment);
    const eggs = groupEggsMeaning({ now: p.hd7, prev: p.hdPrev7, wellBelow: mine.filter((c) => c.status === "red").map((c) => c.label), below: mine.filter((c) => c.status === "amber").map((c) => c.label), ramping: mine.filter((c) => c.status === "ramping").length, figures: Object.fromEntries(mine.map((c) => [c.label, { hd: c.hd7, ours: c.realisticHd, book: c.stdHd }])) });
    const gd = groupDeaths(ctx, asOf, p.segment);
    const deaths = deathsMeaning({ per1000: gd.per1000, deaths: gd.deaths, normalPer1000: gd.normalPer1000, normalFrom: gd.normalPer1000 != null ? "own4weeks" : null, bookPer1000: null, highDays: gd.highDays, birdCost: null });
    return {
      segment: p.segment,
      name: segmentName(ctx, p.segment),
      hasData: p.hasData,
      panel: p,
      eggs: { value: p.hd7, meaning: eggs },
      deaths: { per1000: gd.per1000, meaning: deaths },
      stocks: stock.filter((x) => x.segment === p.segment).map(({ facts }) => ({ segment: p.segment, days: facts.days, meaning: stockMeaning(facts), facts })),
    };
  });
  const shown = groups.filter((g) => g.hasData);
  const c = needsCount(needs);
  const verdict = verdictSentence({ eggs: shown.map((g) => g.eggs.meaning.tone), deaths: shown.map((g) => g.deaths.meaning.tone), stock: shown.flatMap((g) => g.stocks.filter((x) => x.days != null).map((x) => x.meaning.tone)), needs: c.total, needsTone: worstTone(needs.map((n) => n.tone)), when: asOf === latest ? "today" : `on ${dmy(asOf).slice(0, 6)}` });

  const needFor = new Map<string, NeedItem>();
  for (const n of needs) if (n.flockId && !needFor.has(n.flockId)) needFor.set(n.flockId, n);
  const ORDER: Record<string, number> = { red: 0, amber: 1, moult: 2, ramping: 3, green: 4, no_reference: 5, left: 6 };
  const flocks = SEGMENTS.map((g) => {
    const rows: FlockRow[] = live.filter((x) => x.segment === g).map((card) => {
      const eggs = flockEggsMeaning(ctx, card, asOf);
      const deaths = flockDeathMeaning(ctx, card, asOf);
      const fw = card.feed.week;
      const feed = feedMeaning({ g: fw.gPerBird, normalG: feedNormalFor(ctx, card.flockId, asOf), daysRecorded: fw.daysRecorded, daysInWindow: fw.days });
      const need = needFor.get(card.flockId) ?? null;
      return { card, eggs, deaths, deathsPer1000: card.death?.weekPct != null ? card.death.weekPct * 10 : null, feed, need, worst: worstTone([eggs.tone, deaths?.tone, need?.tone]) };
    });
    const tr = (t: Tone) => (t === "act" ? 0 : t === "watch" ? 1 : 2);
    const ratio = (r: FlockRow) => (r.card.hd7 != null && (r.card.realisticHd ?? r.card.stdHd) ? r.card.hd7 / (r.card.realisticHd ?? r.card.stdHd)! : 9);
    rows.sort((a, b) => (a.need ? a.need.rank : 9) - (b.need ? b.need.rank : 9) || tr(a.worst) - tr(b.worst) || ORDER[a.card.status] - ORDER[b.card.status] || ratio(a) - ratio(b) || a.card.label.localeCompare(b.card.label, undefined, { numeric: true }));
    return { segment: g, name: segmentName(ctx, g), rows };
  }).filter((x) => x.rows.length > 0);

  return {
    asOf,
    latest: asOf === latest,
    verdict,
    groups,
    needs,
    money: { day, week, neverEntered: never, cost: costMeaning(money), stocks: groups.flatMap((g) => g.stocks) },
    flocks,
    gone: all.filter((x) => !isLive(x)),
  };
}

// ---- Block 5: four small charts over 14 days ----------------------------------------------------------------------------------
export interface Trends {
  dates: string[];
  hd: { segment: Segment; name: string; values: (number | null)[] }[];
  deaths: (number | null)[];
  laid: (number | null)[];
  sold: (number | null)[];
  rate: (number | null)[];
  meaning: { hd: string; deaths: string; eggs: string; rate: string };
}

const avg = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };

export function boardTrends(ctx: Ctx, extras: PeriodExtras, rates: readonly RatePoint[], asOf: string, days = 14): Trends {
  const dates = Array.from({ length: days }, (_, i) => addDays(asOf, i - days + 1));
  const hd = SEGMENTS.map((g) => ({ segment: g, name: segmentName(ctx, g), values: dates.map((d) => dayTotals(ctx, d, g)?.hd ?? null) })).filter((x) => x.values.some((v) => v != null));
  const all = dates.map((d) => dayTotals(ctx, d, "all"));
  const deaths = all.map((t) => (t ? t.mort : null));
  const laid = all.map((t) => (t ? t.eggs : null));
  const soldBy = new Map<string, number>();
  for (const s of extras.sales) if (s.date >= dates[0] && s.date <= asOf) soldBy.set(s.date, (soldBy.get(s.date) ?? 0) + s.eggs);
  // a day with figures and no sale sold 0 eggs (a sale is written when it happens); a day with no figures at all is a gap
  const sold = dates.map((d, i) => (all[i] ? soldBy.get(d) ?? 0 : soldBy.get(d) ?? null));
  const rateBy = new Map(rates.map((r) => [r.date, r.rate]));
  const rate = dates.map((d) => rateBy.get(d) ?? null);

  const hdWords = hd.map((x) => {
    const a = avg(x.values.slice(0, 7));
    const b = avg(x.values.slice(7));
    if (a == null || b == null) return `${x.name}: not enough days to compare.`;
    const dlt = b - a;
    return `${x.name}: ${Math.abs(dlt) < 1 ? `about the same (${n1(a)} then ${n1(b)})` : `${dlt < 0 ? "down" : "up"} from ${n1(a)} to ${n1(b)}`} eggs per 100 birds, first week against the last.`;
  });
  const dv = deaths.map((v, i) => ({ v, d: dates[i] })).filter((x): x is { v: number; d: string } => x.v != null);
  const top = dv.length ? dv.reduce((a, b) => (b.v > a.v ? b : a)) : null;
  const dAvg = avg(deaths);
  const laidT = laid.reduce<number>((s, v) => s + (v ?? 0), 0);
  const soldT = sold.reduce<number>((s, v) => s + (v ?? 0), 0);
  const rw = rateWindow(rates, asOf, days);
  return {
    dates,
    hd,
    deaths,
    laid,
    sold,
    rate,
    meaning: {
      hd: hdWords.join(" "),
      deaths: top && dAvg != null ? `Most deaths in a day: ${n0(top.v)} on ${dmy(top.d).slice(0, 6)}. On average ${n1(dAvg)} a day over these days.` : "Deaths are not entered for these days.",
      eggs: laidT > 0 ? `${n0(laidT)} eggs laid and ${n0(soldT)} sold in these days: ${soldT >= laidT ? `${n0(soldT - laidT)} more sold than laid, so the stock went down` : `${n0(laidT - soldT)} more laid than sold, so the stock grew`}.` : "Eggs are not entered for these days.",
      rate: rw ? `The egg rate ${rateWords(rw).text}. One rate for both farms.` : "Not enough egg rates entered to draw a line.",
    },
  };
}

// ---- inputs for Needs you that come from other screens ----------------------------------------------------------------------
/** The open items of the Review flags screen as one count; egg-ledger lines and sales are named, an assumed price first. */
export function openFlags(r: { days: { items: ({ kind: string; date: string } & ({ kind: "egg_entry"; reason: string } | { kind: string }))[] }[]; otherOpen: { unresolved: number; ledgerIssues: number } }): NonNullable<NeedsExtra["flags"]> {
  const items = r.days.flatMap((d) => d.items);
  const named = items
    .filter((x): x is { kind: "egg_entry"; date: string; reason: string } => x.kind === "egg_entry" && typeof (x as { reason?: unknown }).reason === "string")
    .map((x) => ({ date: x.date, text: x.reason.trim().replace(/([^.!?])$/, "$1."), assumed: /pric|assum|confirm/i.test(x.reason) }))
    .sort((a, b) => Number(b.assumed) - Number(a.assumed) || b.date.localeCompare(a.date))
    .map(({ date, text }) => ({ date, text }));
  return { count: items.length + r.otherOpen.unresolved + r.otherOpen.ledgerIssues, named };
}

/** What is not entered for the board day (only facts that can be checked): its egg rate, eggs sold without a rate, costs. */
export function missingInputs(cost: CostInput, rates: readonly RatePoint[], asOf: string): NonNullable<NeedsExtra["missing"]> {
  const out: NonNullable<NeedsExtra["missing"]> = [];
  const day = dayEconomics(cost, asOf);
  const never = costsNeverEntered(cost);
  if (!rates.some((r) => r.date === asOf)) out.push({ text: `No egg rate has been entered for ${dmy(asOf)}.`, href: "/sales/rates", cta: "Enter the rate" });
  if (day.unpricedEggsSold > 0) out.push({ text: `${n0(day.unpricedEggsSold)} eggs sold on ${dmy(asOf)} have no rate, so the money for that day is left out.`, href: "/sales/rates", cta: "Enter the rate" });
  if (never.length) out.push({ text: `Profit is left blank: ${never.join(", ")} ${never.length === 1 ? "has" : "have"} never been entered for this farm.`, href: "/purchases", cta: "Open Costs and enter them" });
  else if (day.missing.length) out.push({ text: `The cost is incomplete, so profit is not final: ${day.missing.join(", ")} not entered.`, href: "/purchases", cta: "Open Costs and fill them in" });
  return out;
}
