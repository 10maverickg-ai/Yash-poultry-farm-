// V24 section 3: what each number MEANS, in plain words. Pure functions: numbers in, one sentence out.
// Every function returns { tone, text, why }:
//   tone  ok | watch | act   (shown with an icon AND a word, never colour alone)
//   text  one or two short sentences with the numbers, ending with the next step when there is one
//   why   what the number was compared with, and where that reference comes from
// Rules: only numbers the engine or the database already has; a missing number stays "not entered" (never 0); a missing
// reference says "no reference to compare" (never a guessed one); deaths never get a diagnosis, only "worth a vet look".
import { dmy, n0, n1, n2 } from "../format";
import { judge, REALISTIC_CONFIG } from "./realistic";
import { EGG_LIMITS } from "./engine";

export type Tone = "ok" | "watch" | "act";
export interface Meaning {
  tone: Tone;
  text: string;
  why: string;
  /** the next step on its own (also the end of `text`), so a list can show it on its own line */
  next?: string;
}

export const TONE_WORD: Record<Tone, { icon: string; word: string }> = {
  ok: { icon: "✔", word: "OK" },
  watch: { icon: "⚠", word: "Watch" },
  act: { icon: "✖", word: "Act" },
};
const RANK: Record<Tone, number> = { ok: 0, watch: 1, act: 2 };
export const worstTone = (ts: (Tone | null | undefined)[]): Tone => ts.reduce<Tone>((w, t) => (t && RANK[t] > RANK[w] ? t : w), "ok");

/** A change of less than this many eggs per 100 birds week on week is "about the same". */
export const STEADY_POINTS = 1;
/** Normal egg stock in days of laying (owner's words in the V24 brief): 1 to 3 days. The alert stays at EGG_LIMITS (5 days). */
export const STOCK_NORMAL_DAYS = { from: 1, to: 3 };
/** Feed per bird more than this % away from the farm's own normal for the age is worth a look (V24; a meaning, not an alert). */
export const FEED_BAND_PCT = 10;
export const EGGS_PER_TRAY = 30;

const ends = (text: string, next?: string): string => (next ? `${text} ${next}` : text);
const mk = (tone: Tone, text: string, why: string, next?: string): Meaning => ({ tone, text: ends(text, next), why, ...(next ? { next } : {}) });
const pts = (x: number) => n1(Math.abs(x));
const day = (d: string) => dmy(d).slice(0, 6); // "19 Dec"
/** "14 on 19 Dec and 12 on 20 Dec" */
export const listDays = (xs: { date: string; deaths: number }[]): string => {
  const parts = xs.map((x) => `${n0(x.deaths)} on ${day(x.date)}`);
  return parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
};

// ---- production -------------------------------------------------------------------------------------------------------------
export interface ProductionIn {
  /** eggs per 100 birds, last 7 days (null = not entered) */
  now: number | null;
  /** the 7 days before */
  prev: number | null;
  /** our realistic target for the age (learned from this farm or set by the owner); null = not learned */
  realistic: number | null;
  /** the breeder's book for the age; null = no book row */
  book: number | null;
  /** a flock still climbing to peak, or moulting: not judged against a target */
  state?: "ramping" | "moult" | null;
  /** extra words for the "no reference" case (e.g. "past the end of the breeder's table") */
  noRefWhy?: string | null;
}

/** "falling" / "steady" / "recovering" (or null without last week) — three different sentences. */
export function trendOf(now: number | null, prev: number | null): "falling" | "steady" | "rising" | null {
  if (now == null || prev == null) return null;
  const d = now - prev;
  return Math.abs(d) < STEADY_POINTS ? "steady" : d < 0 ? "falling" : "rising";
}

export function productionMeaning(i: ProductionIn): Meaning {
  if (i.now == null) return mk("watch", "No eggs-per-100-birds figure in the last 7 days: not entered.", "Eggs or birds are not entered for these days.", "Enter the missing days.");
  const t = trendOf(i.now, i.prev);
  const last = i.prev == null ? "" : `Last week it was ${n1(i.prev)}`;
  const bookWhy = i.book != null ? `The breeder's book says ${n1(i.book)} for this age (perfect conditions).` : "";
  if (i.state === "ramping" || i.state === "moult") {
    const what = i.state === "ramping" ? "Still climbing to peak" : "Moulting";
    const tr = t == null ? "" : ` ${last}${t === "falling" ? ", so it went down." : t === "rising" ? ", so it is going up." : ", about the same."}`;
    return mk(t === "falling" && i.state === "ramping" ? "watch" : "ok", `${n1(i.now)} eggs per 100 birds. ${what}: not judged against a target yet.${tr}`, `${i.state === "ramping" ? "A young flock is judged only after its first 60 days of lay." : "A moulting flock is not compared with a target."} ${bookWhy}`.trim());
  }
  const target = i.realistic ?? i.book;
  const against = i.realistic != null ? "our target" : i.book != null ? "the breeder's book" : null;
  if (target == null || against == null) {
    const tr = t == null ? "" : ` ${last}${t === "falling" ? ", so it is falling." : t === "rising" ? ", so it is going up." : ", about the same."}`;
    return mk(t === "falling" ? "watch" : "ok", `${n1(i.now)} eggs per 100 birds. No reference to compare.${tr}`, i.noRefWhy ? `No target for this age: ${i.noRefWhy}.` : "No target for this age.", t === "falling" ? "Watch it tomorrow." : undefined);
  }
  const gap = target - i.now; // positive = below
  const low = gap >= STEADY_POINTS;
  // tone: our realistic target uses the same cut-offs as the flock colour (90% / 80%); the book alone never colours a flock
  const j = i.realistic != null ? judge(i.now, i.realistic) : null;
  const within = low && j === "green" ? " (still within 90% of it)" : "";
  const head = `${n1(i.now)} vs ${against} ${n1(target)}: ${low ? `${pts(gap)} points low${within}` : gap <= -STEADY_POINTS ? `${pts(gap)} points above` : "on target"}.`;
  let tone: Tone = j === "red" ? "act" : j === "amber" ? "watch" : "ok";
  if (j == null && low && t === "falling") tone = "watch";
  if (tone === "ok" && low && t === "falling") tone = "watch";
  let tr = "";
  if (t != null) {
    if (low) tr = t === "falling" ? `${last}, so it is falling.` : t === "rising" ? `${last}, so it is coming back up.` : `${last}, so it is low but steady.`;
    else tr = t === "falling" ? `${last}, so it went down.` : t === "rising" ? `${last}, so it is going up.` : `${last}, about the same.`;
  }
  const next = tone === "act" ? "Check feed, water, lights and the birds today." : tone === "watch" && t === "falling" ? "Watch it tomorrow; if it falls again, check feed, water and lights." : undefined;
  const why = i.realistic != null
    ? `Our target is learned from this farm's own good weeks for this age. ${bookWhy}`.trim()
    : `Our own target is not learned for this age yet, so the gap is against the breeder's book (perfect conditions); the book alone never turns a flock red.`;
  return mk(tone, `${head}${tr ? ` ${tr}` : ""}`, why, next);
}

/** A group of flocks (main / young): its own week on week, and which flocks are below our target. */
export function groupEggsMeaning(i: { now: number | null; prev: number | null; wellBelow: string[]; below: string[]; ramping: number; /** a period: "the week before" (default "Last week" for the 7-day board) */ prevWord?: string; /** each named flock's own figure and the target it is judged against (ours, or the book when ours is not learned) */ figures?: Record<string, { hd: number | null; ours: number | null; book: number | null }> }): Meaning {
  if (i.now == null) return mk("watch", `No eggs-per-100-birds figure ${i.prevWord ? "in these days" : "in the last 7 days"}: not entered.`, "Eggs or birds are not entered for these days.");
  const t = trendOf(i.now, i.prev);
  const tr = t == null ? "" : ` ${i.prevWord ?? "Last week"} ${n1(i.prev)}${t === "falling" ? ": falling." : t === "rising" ? ": going up." : ": about the same."}`;
  const fig = (x: string) => {
    const f = i.figures?.[x];
    if (!f || f.hd == null || (f.ours == null && f.book == null)) return null;
    return `${x} at ${n1(f.hd)} (${f.ours != null ? `our target ${n1(f.ours)}` : `the book ${n1(f.book)}`})`;
  };
  const fl = (xs: string[], words: string) => {
    const each = xs.map(fig);
    // each figure names its own target (ours, or the book's), so the words do not say "our" here
    if (each.every((e) => e != null)) return ` ${xs.length === 1 ? "1 flock" : `${xs.length} flocks`} ${words.replace("our ", "")}: ${each.join(", ")}.`;
    return ` ${xs.length === 1 ? `1 flock (${xs[0]})` : `${xs.length} flocks (${xs.join(", ")})`} ${words}.`;
  };
  const who = i.wellBelow.length ? fl(i.wellBelow, "well below our target") : i.below.length ? fl(i.below, "a little below our target") : "";
  const tone: Tone = i.wellBelow.length ? "act" : i.below.length || t === "falling" ? "watch" : "ok";
  return mk(tone, `${n1(i.now)} eggs per 100 birds.${tr}${who}`, `Pooled over all the group's flocks: eggs ÷ birds × 100, ${i.prevWord ? "over the days of the period with figures" : "last 7 days with figures"}.${i.ramping ? ` ${i.ramping} flock${i.ramping === 1 ? " is" : "s are"} still climbing to peak and not judged.` : ""}`);
}

// ---- deaths -----------------------------------------------------------------------------------------------------------------
export interface DeathsIn {
  /** deaths per 1,000 birds over the last 7 days (null = not enough days entered) */
  per1000: number | null;
  /** birds lost in the 7 days */
  deaths: number | null;
  /** the normal weekly rate per 1,000 birds, and where it comes from */
  normalPer1000: number | null;
  normalFrom: "learned" | "owner" | "own4weeks" | "starting" | "prevPeriod" | null;
  /** a period longer than the board's 7 days: the rate is a week's average over it ("a week on average over these 31 days") */
  span?: string;
  seasonLabel?: string;
  /** the breeder's book weekly depletion per 1,000 (BV300 only) */
  bookPer1000: number | null;
  /** while "normal" is not learned: the starting limits (per 1,000 a week) the engine uses */
  limits?: { amber: number; red: number } | null;
  /** the engine's verdict when there is one (a flock's card); else it is worked out from the normal with the engine's multiples */
  status?: "green" | "amber" | "red" | "none" | null;
  /** days with deaths above the usual, to name them */
  highDays?: { date: string; deaths: number }[];
  /** the cost of one bird in ₹ when the owner has entered it; null = not known, so no rupees are shown (never guessed) */
  birdCost?: number | null;
}

export function deathsMeaning(i: DeathsIn): Meaning {
  if (i.per1000 == null) return mk("watch", `Deaths are not entered for enough days to judge ${i.span ? "these days" : "this week"}.`, "A weekly rate needs deaths and birds on at least 5 of the 7 days.", "Enter the missing days.");
  let status = i.status && i.status !== "none" ? i.status : null;
  if (!status && i.normalPer1000 != null && i.normalPer1000 > 0) {
    status = i.per1000 > i.normalPer1000 * REALISTIC_CONFIG.deathRedMultiple ? "red" : i.per1000 > i.normalPer1000 * REALISTIC_CONFIG.deathAmberMultiple ? "amber" : "green";
  }
  const lost = i.deaths != null ? ` (${n0(i.deaths)} bird${i.deaths === 1 ? "" : "s"}${i.birdCost != null && i.birdCost > 0 ? `, about ₹${n0(i.deaths * i.birdCost)} at ₹${n0(i.birdCost)} a bird` : ""})` : "";
  const head = `${n1(i.per1000)} death${n1(i.per1000) === "1" ? "" : "s"} per 1,000 birds ${i.span ?? "this week"}${lost}.`;
  const days = i.highDays?.length ? `: ${listDays(i.highDays)}` : "";
  const word = status === "red" ? "high" : status === "amber" ? "above normal" : "normal";
  const normal = i.normalPer1000 != null && i.normalFrom === "prevPeriod"
    ? ` The period before had ${n1(i.normalPer1000)} a week, so it is ${word}${status === "green" ? "" : days}.`
    : i.normalPer1000 != null
    ? ` Normal here is ${n1(i.normalPer1000)} a week, so it is ${word}${status === "green" ? "" : days}.`
    : i.limits && status
      ? ` The starting limit is ${n1(i.limits.amber)} a week (high above ${n1(i.limits.red)}), so it is ${word}${status === "green" ? "" : days}.`
      : " No normal to compare yet.";
  const tone: Tone = status === "red" ? "act" : status === "amber" ? "watch" : "ok";
  const next = tone === "act" ? "Worth a vet look." : tone === "watch" ? "Look at the dead birds, water and feed today." : undefined;
  const from = i.normalFrom === "learned" ? `Normal is this farm's own level for this age${i.seasonLabel ? ` in the ${i.seasonLabel} season` : ""}.` : i.normalFrom === "owner" ? "Normal is set by the owner." : i.normalFrom === "own4weeks" ? "Normal is the same birds' own 4 weeks before." : i.normalFrom === "prevPeriod" ? `Compared with the period of the same length just before (above ${REALISTIC_CONFIG.deathAmberMultiple} times it is above normal, above ${REALISTIC_CONFIG.deathRedMultiple} times high).` : i.normalFrom === "starting" ? "Normal is not learned yet: the starting limits apply (confirm them with the vet)." : "";
  const book = i.bookPer1000 != null ? ` The breeder's book says ${n1(i.bookPer1000)} per 1,000 a week (perfect conditions).` : "";
  const money = i.birdCost == null ? " No rupees shown: the cost of one bird is not entered." : "";
  return mk(tone, `${head}${normal}`, `${from}${book}${money}`.trim(), next);
}

// ---- egg stock --------------------------------------------------------------------------------------------------------------
export interface StockIn {
  /** days of eggs in stock: the ledger's closing ÷ the eggs added to that same ledger a day; null = not entered, or not enough days */
  days: number | null;
  /** the ledger's closing balance; null = not entered (never 0) */
  eggs: number | null;
  /** "Big egg stock" / "Small egg stock" */
  what: string;
  /** which egg ledger (V24 fix: one ledger at a time, never added together) */
  section?: "big" | "small";
  /** eggs added to this same ledger a day (average of its last 7 days), and on how many of the 7 days there is a figure */
  perDay?: number | null;
  addedDays?: number;
  /** days in a row with no sale of these eggs before the day (oldest, newest), null = there was a sale */
  noSale?: { from: string; to: string; days: number } | null;
  /** the egg rate over the last 7 days: first, highest and last (₹ an egg) */
  rate?: { first: number; firstDate: string; high: number; highDate: string; last: number; lastDate: string } | null;
  /** the stock limit of the alert (days) */
  limit?: number;
}

/** The rate's direction over 7 days, in words ("fell from 6.89 on 21 Dec to 6.22 on 25 Dec"). */
export function rateWords(r: NonNullable<StockIn["rate"]>): { dir: "fell" | "rose" | "steady"; text: string } {
  const top = r.high - r.last >= 0.05 && r.highDate !== r.lastDate ? { v: r.high, d: r.highDate } : { v: r.first, d: r.firstDate };
  const d = r.last - top.v;
  if (Math.abs(d) < 0.05) return { dir: "steady", text: `stayed about ₹${n2(r.last)}` };
  return { dir: d < 0 ? "fell" : "rose", text: `${d < 0 ? "fell" : "rose"} from ₹${n2(top.v)} on ${day(top.d)} to ₹${n2(r.last)} on ${day(r.lastDate)}` };
}

/** V24 fix: a ledger's stock is told in days only with this many days of "eggs added" figures (engine LEDGER_MIN_ADDED_DAYS). */
export const STOCK_MIN_ADDED_DAYS = 3;

export function stockMeaning(i: StockIn): Meaning {
  if (i.eggs == null) return mk("watch", `${i.what}: not entered for this day.`, "The egg stock ledger has no row for this day, so stock in days cannot be worked out.", "Enter the egg stock page.");
  const trays = `${n0(i.eggs)} eggs (${n0(i.eggs / EGGS_PER_TRAY)} trays)`;
  if (i.days == null) {
    const none = i.perDay === 0 && (i.addedDays ?? 0) >= STOCK_MIN_ADDED_DAYS;
    return mk(
      "watch",
      `${i.what}: ${trays}, not enough days to tell how many days of eggs this is.`,
      none
        ? "No eggs were added to this ledger in the last 7 days, so its stock cannot be told in days."
        : `Days of eggs need the "eggs added" figure of this ledger on at least ${STOCK_MIN_ADDED_DAYS} of the last 7 days; it has ${i.addedDays ?? 0}.`
    );
  }
  const limit = i.limit ?? EGG_LIMITS.main.stockDays;
  const added = i.perDay != null && i.perDay > 0 ? `, and about ${n0(i.perDay)} eggs go into it a day` : "";
  const head = `${i.what} is about ${n1(i.days)} days of eggs: ${trays}${added}. Normal is ${STOCK_NORMAL_DAYS.from} to ${STOCK_NORMAL_DAYS.to} days.`;
  const tone: Tone = i.days > limit ? "act" : i.days > STOCK_NORMAL_DAYS.to ? "watch" : "ok";
  const rw = i.rate ? rateWords(i.rate) : null;
  const ns = i.noSale ? (i.noSale.days === 1 ? `nothing was sold on ${day(i.noSale.from)}` : `nothing was sold ${day(i.noSale.from)}–${day(i.noSale.to)}`) : "";
  let link = "";
  if (rw && tone !== "ok") link = ` The rate ${rw.text}${ns ? ` while ${ns}` : ""}.`;
  else if (ns && tone !== "ok") link = ` ${ns[0].toUpperCase()}${ns.slice(1)}.`;
  else if (rw) link = ` The rate ${rw.text}.`;
  const next = tone === "act" ? (rw?.dir === "fell" ? "Arrange a pick-up or sale soon: unsold eggs are losing value." : "Arrange a pick-up or sale soon.") : tone === "watch" ? "Plan a sale in the next day or two." : undefined;
  return mk(tone, `${head}${link}`, `Days of eggs = the eggs in this ledger ÷ the eggs added to the same ledger a day (average of its last 7 days). The big and the small ledger are counted apart, never added. The alert starts above ${limit} days. The rate is the day's egg rate, one rate for both farms.`, next);
}

/** The short stock line of the verdict (the full line, with the rate and the next step, is in Money and stock or Needs you). */
export function stockShort(i: StockIn): Meaning {
  const full = stockMeaning(i);
  if (i.eggs == null) return mk(full.tone, `${i.what}: not entered for this day.`, full.why);
  if (i.days == null) return mk(full.tone, `${n0(i.eggs)} eggs: not enough days to tell.`, full.why);
  return mk(full.tone, `About ${n1(i.days)} days of eggs in stock. Normal is ${STOCK_NORMAL_DAYS.from} to ${STOCK_NORMAL_DAYS.to} days.`, full.why);
}

// ---- feed -------------------------------------------------------------------------------------------------------------------
export interface FeedIn {
  /** grams of feed per bird a day (last 7 days with feed) */
  g: number | null;
  /** the farm's own normal for the age (g per bird a day); null = no reference */
  normalG: number | null;
  /** days with a feed figure, of the days with rows */
  daysRecorded: number;
  daysInWindow: number;
}

export function feedMeaning(i: FeedIn): Meaning {
  if (i.g == null || i.daysRecorded === 0) return mk("watch", "Feed is not recorded for these days, so feed per bird cannot be judged.", "The register has no feed figure for these flocks on these days (not entered, never counted as 0).");
  const part = i.daysRecorded < i.daysInWindow ? ` (feed written on ${i.daysRecorded} of ${i.daysInWindow} days)` : "";
  if (i.normalG == null) return mk("ok", `${n0(i.g)} g of feed per bird a day${part}. No reference to compare.`, "This farm's own normal feed for this age is not learned yet.");
  const pct = ((i.g - i.normalG) / i.normalG) * 100;
  const head = `${n0(i.g)} g of feed per bird a day${part}; normal for this age here is ${n0(i.normalG)} g.`;
  if (Math.abs(pct) <= FEED_BAND_PCT) return mk("ok", `${head} About normal.`, `Normal is this farm's own learned feed for this age (the breeder's book × this farm's own ratio). More than ${FEED_BAND_PCT}% away is worth a look.`);
  return pct < 0
    ? mk("watch", `${head} The birds are eating ${n0(-pct)}% less than normal.`, "Eating less often comes before fewer eggs. Normal is this farm's own learned feed for this age.", "Check the feeders, water and the birds.")
    : mk("watch", `${head} The birds are using ${n0(pct)}% more than normal.`, "More feed with the same eggs costs money. Normal is this farm's own learned feed for this age.", "Check for spilt feed and the feeder level.");
}

// ---- money ------------------------------------------------------------------------------------------------------------------
export interface CostIn {
  revenuePerEgg: number | null; // ₹ an egg sold (priced sales only)
  costPerEgg: number | null; // ₹ an egg laid (estimate)
  eggsSold: number;
  missing: string[]; // cost inputs not entered
  unpricedEggs: number;
  /** the window, when it is more than one day ("Over the last 7 days, …") */
  days?: number;
  /** or the period's own words ("In December", "From 12 Dec to 25 Dec") */
  over?: string;
  /** eggs laid in the window: when far fewer were sold, the window's profit is low because eggs wait in stock */
  eggsLaid?: number;
}

export function costMeaning(i: CostIn): Meaning {
  const over = i.over ? `${i.over}, e` : i.days && i.days > 1 ? `Over the last ${i.days} days, e` : "E";
  const inc = i.missing.length ? ` Not entered: ${i.missing.join(", ")}, so the real cost is higher.` : "";
  if (i.costPerEgg == null) return mk("watch", "The cost per egg cannot be worked out: costs are not entered.", `Cost per egg needs the feed and the monthly costs.${inc}`);
  if (i.eggsSold === 0 || i.revenuePerEgg == null) {
    return mk("ok", `No priced eggs sold, so there is no money per egg to compare. Each egg costs about ₹${n2(i.costPerEgg)} to produce (₹${n0(i.costPerEgg * EGGS_PER_TRAY)} a tray, estimate).`, `Cost per egg = all costs ÷ eggs laid.${i.unpricedEggs ? ` ${n0(i.unpricedEggs)} eggs sold have no rate yet.` : ""}${inc}`);
  }
  const gap = (i.revenuePerEgg - i.costPerEgg) * EGGS_PER_TRAY;
  const head = `${over}ach tray sold earned ₹${n0(i.revenuePerEgg * EGGS_PER_TRAY)} and cost about ₹${n0(i.costPerEgg * EGGS_PER_TRAY)} to produce: ${gap >= 0 ? `₹${n0(gap)} a tray left` : `₹${n0(-gap)} a tray lost`} (estimate).`;
  const waiting = gap >= 0 && i.eggsLaid != null && i.eggsSold < i.eggsLaid * 0.9
    ? ` Only ${n0(i.eggsSold)} of the ${n0(i.eggsLaid)} eggs laid were sold, so the money for the rest comes only when they are sold.`
    : "";
  return mk(gap < 0 ? "act" : "ok", head + waiting, `Revenue per egg = money from eggs sold ÷ eggs sold; cost per egg = all costs ÷ eggs laid. A tray is 30 eggs.${i.unpricedEggs ? ` ${n0(i.unpricedEggs)} eggs sold have no rate yet.` : ""}${inc}`, gap < 0 ? "Look at the costs and the sale price." : undefined);
}

// ---- the verdict ------------------------------------------------------------------------------------------------------------
/** "Eggs are normal. 2 things need you today." — built from the group meanings and the Needs-you count, never free text. */
export function verdictSentence(i: { eggs: Tone[]; deaths: Tone[]; stock: Tone[]; needs: number; needsTone: Tone; when?: string }): { tone: Tone; text: string } {
  const when = i.when ?? "today";
  const e = worstTone(i.eggs);
  const d = worstTone(i.deaths);
  const parts = [e === "act" ? "Eggs are well below target." : e === "watch" ? "Eggs are a little low." : "Eggs are normal."];
  if (d !== "ok") parts.push(d === "act" ? "Deaths are high." : "Deaths are above normal.");
  const s = worstTone(i.stock);
  if (s !== "ok") parts.push(s === "act" ? "Egg stock is piling up." : "Egg stock is building.");
  parts.push(i.needs === 0 ? `Nothing needs you ${when}.` : `${i.needs} thing${i.needs === 1 ? "" : "s"} need${i.needs === 1 ? "s" : ""} you ${when}.`);
  const tone = worstTone([e, d, s, i.needs > 0 ? i.needsTone : "ok"]);
  return { tone, text: parts.join(" ") };
}
