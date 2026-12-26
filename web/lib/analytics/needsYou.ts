// V24 Block 2 "Needs you": ONE ranked list instead of the same fact in up to five places (segment panel, alert, slip items,
// "what can go wrong", flock card). Pure: every item comes from numbers the engine already has; nothing new is judged here
// except the order. De-duplicated by (who, cause): a flock with a production-drop alert, a red card and a "slipping below
// target" watch line is ONE "eggs" item; a flock-health case absorbs that flock's deaths and eggs items (its sentence already
// names both). Rank: 1 animals at risk, 2 money at risk, 3 production slipping, 4 data missing or flags.
import {
  addDays,
  alertsFor,
  EGG_LIMITS,
  flockCards,
  flockHealth,
  feedDaysLeft,
  feedStockWords,
  HEALTH_RULE,
  isActiveFlock,
  lastDayOfData,
  segmentName,
  SEGMENTS,
  watchList,
  type Alert,
  type AlertKind,
  type Ctx,
  type FlockCard,
  type Segment,
  usualDeathsPerDay,
} from "./engine";
import { slipItems } from "./realistic";
import { forecastAlerts } from "./heat";
import { deathsMeaning, productionMeaning, stockMeaning, costMeaning, type Meaning, type StockIn, type Tone, type CostIn } from "./meaning";
import { n0, n1, dmy } from "../format";

export type NeedRank = 1 | 2 | 3 | 4;
export const RANK_WORDS: Record<NeedRank, string> = { 1: "Animals at risk", 2: "Money at risk", 3: "Eggs slipping", 4: "Data to check" };
export type NeedCause = "health" | "deaths" | "eggs" | "feed-use" | "feed-stock" | "egg-stock" | "money" | "weather" | "target-slip" | "data" | "flags";

export interface NeedItem {
  /** (who, cause): the de-duplication key, stable across days */
  id: string;
  rank: NeedRank;
  tone: Exclude<Tone, "ok">;
  cause: NeedCause;
  flockId: string | null;
  segment: Segment | null;
  /** "BAB-4", "Main flocks (big eggs)", "Yash farm" */
  who: string;
  /** short heading: "BAB-4 may be sick" */
  title: string;
  /** the plain reason with its number(s) */
  text: string;
  /** what the number was compared with */
  why: string;
  /** the next step */
  next: string | null;
  /** where to tap: the flock page, the egg stock, the feed box ... */
  href: string;
  /** the engine alerts behind this item: the "This was real / noise" and "Reviewed" buttons work on these */
  alerts: Alert[];
  /** where the same fact used to appear (alert, flock card, watch list, slip, weather, flags, money) */
  from: string[];
  /** the engine's own longer sentences, folded under the item */
  detail: string[];
}

export interface NeedsExtra {
  /** the real date today (forecast weather is only shown on the latest day of data) */
  today?: string;
  /** per egg ledger (V24 fix: one ledger at a time), with the group it is shown with: the stock meaning input (with the rate
   * and the days without a sale), built by the board */
  stock?: { segment: Segment; facts: StockIn }[];
  /** the day's money: a loss per tray is money at risk */
  money?: CostIn | null;
  /** open items on the Review flags screen (egg entries and sales with an assumed price are named one by one) */
  flags?: { count: number; named: { date: string; text: string }[] } | null;
  /** missing inputs (no photo, no rate, costs not entered), as on Today */
  missing?: { text: string; href: string; cta: string }[];
  /** alert verdicts already given ("real" / "noise"): a "noise" alert alone does not make an item */
  verdicts?: Map<string, string>;
}

const KIND: Record<AlertKind, { cause: NeedCause; rank: NeedRank; tone: "act" | "watch" }> = {
  flock_health: { cause: "health", rank: 1, tone: "act" },
  high_mortality: { cause: "deaths", rank: 1, tone: "act" },
  low_feed_stock: { cause: "feed-stock", rank: 2, tone: "act" },
  egg_buildup: { cause: "egg-stock", rank: 2, tone: "act" },
  production_drop: { cause: "eggs", rank: 3, tone: "watch" },
  feed_efficiency: { cause: "feed-use", rank: 3, tone: "watch" },
  fcr: { cause: "feed-use", rank: 3, tone: "watch" },
  bird_count_anomaly: { cause: "data", rank: 4, tone: "watch" },
  feed_anomaly: { cause: "data", rank: 4, tone: "watch" },
  missing_day: { cause: "data", rank: 4, tone: "watch" },
};
const ALERT_WORD: Record<AlertKind, string> = {
  production_drop: "production-drop alert", high_mortality: "high-deaths alert", low_feed_stock: "low-feed alert", egg_buildup: "egg build-up alert",
  bird_count_anomaly: "bird-count alert", feed_anomaly: "feed-figure alert", missing_day: "missing-data alert", flock_health: "flock-health alert",
  feed_efficiency: "eggs-per-kg alert", fcr: "FCR alert",
};

/** The id of an egg ledger's stock item in Needs you (the group it is shown with, and the ledger): the money block links to it. */
export const stockNeedId = (segment: Segment, section: "big" | "small" = "big") => `${segment}-${section}|egg-stock`;

const toneRank = (t: Tone) => (t === "act" ? 0 : t === "watch" ? 1 : 2);

/** The flock-health sentence with the day of each high count ("14 on 19 Dec and 12 on 20 Dec"); "worth a vet look" is the next step. */
export function healthText(h: NonNullable<ReturnType<typeof flockHealth>>): string {
  const days = h.deathDays.map((d) => `${n0(d.deaths)} on ${dmy(d.date).slice(0, 6)}`);
  const list = days.length <= 2 ? days.join(" and ") : `${days.slice(0, -1).join(", ")} and ${days[days.length - 1]}`;
  return `Deaths were above its usual ${h.deathDays.length} days running (${list}; usual is about ${n0(h.usualPerDay)} a day), and eggs fell ${n0(h.fallPct)}% in a week (${n1(h.hdPrev)} to ${n1(h.hdNow)} eggs per 100 birds).`;
}

/** Days of the last 7 on which a flock lost more birds than its usual: the flock-health rule's own day test and usual. */
export function highDeathDays(ctx: Ctx, flockId: string, asOf: string): { date: string; deaths: number }[] {
  const rs = (ctx.byFlock.get(flockId) ?? []).filter((r) => r.date <= asOf && r.date > addDays(asOf, -7));
  return rs
    .filter((r) => r.mort != null && r.pop != null && r.pop > 0)
    .filter((r) => {
      const u = usualDeathsPerDay(ctx, flockId, r.date, r.pop!).v;
      return r.mort! > Math.max(u * HEALTH_RULE.deathMultiple, u + HEALTH_RULE.minExtraDeaths);
    })
    .map((r) => ({ date: r.date, deaths: r.mort! }));
}

/** The death meaning of one flock card (the engine's own weekly rate, usual and verdict, per 1,000 birds). */
export function flockDeathMeaning(ctx: Ctx, c: FlockCard, asOf: string): Meaning | null {
  const d = c.death;
  if (!d) return null;
  const deaths = (ctx.byFlock.get(c.flockId) ?? []).filter((r) => r.date <= asOf && r.date > addDays(asOf, -7)).reduce((s, r) => s + (r.mort ?? 0), 0);
  return deathsMeaning({
    per1000: d.weekPct == null ? null : d.weekPct * 10,
    deaths,
    normalPer1000: d.usual == null ? null : d.usual * 10,
    normalFrom: d.source,
    seasonLabel: d.source === "learned" ? d.seasonLabel : undefined,
    bookPer1000: d.bookPct == null ? null : d.bookPct * 10,
    status: d.status,
    limits: d.source === "starting" && d.amber != null && d.red != null ? { amber: d.amber * 10, red: d.red * 10 } : null,
    highDays: highDeathDays(ctx, c.flockId, asOf),
    birdCost: null, // the cost of one bird is not entered anywhere: no rupees (never guessed)
  });
}
/** "Big egg stock" → "Big eggs", "Egg stock" → "Eggs" */
const stockNoun = (what: string | undefined) => (what ? what.replace(/ stock$/, "s") : "Eggs");

/** The production meaning of one flock card (its 7 days, the 7 before, our target and the book). */
export function flockEggsMeaning(ctx: Ctx, c: FlockCard, asOf: string): Meaning {
  const win = (ctx.byFlock.get(c.flockId) ?? []).filter((r) => r.date <= asOf).slice(-7);
  const before = (ctx.byFlock.get(c.flockId) ?? []).filter((r) => win.length && r.date < win[0].date).slice(-7);
  const hds = before.map((r) => r.hd).filter((x): x is number => x != null);
  const prev = hds.length ? hds.reduce((s, x) => s + x, 0) / hds.length : null;
  return productionMeaning({
    now: c.hd7,
    prev,
    realistic: c.realisticHd,
    book: c.stdHd,
    state: c.status === "ramping" ? "ramping" : c.status === "moult" ? "moult" : null,
    noRefWhy: c.status === "no_reference" ? c.statusNote.replace(/\.$/, "") : null,
  });
}

export function needsYou(ctx: Ctx, asOf: string, extra: NeedsExtra = {}): NeedItem[] {
  const items = new Map<string, NeedItem>();
  const order: string[] = [];
  // the engine's alert words write a day as 2026-12-25; the owner reads "25 Dec 2026" (words only, the alert is unchanged)
  const days = (t: string) => t.replace(/\b(20\d\d-\d\d-\d\d)\b/g, (d) => dmy(d));
  const add = ({ key, ...x0 }: Omit<NeedItem, "id" | "alerts" | "from" | "detail"> & { alerts?: Alert[]; from: string; detail?: string[]; /** the "who" of the merge key when it is not the flock or group (an egg ledger) */ key?: string }) => {
    const x = { ...x0, text: days(x0.text), detail: x0.detail?.map(days) };
    const who = key ?? x.flockId ?? x.segment ?? "farm";
    const id = `${who}|${x.cause}`;
    const cur = items.get(id);
    if (!cur) {
      items.set(id, { ...x, id, alerts: x.alerts ?? [], from: [x.from], detail: x.detail ?? [] });
      order.push(id);
      return;
    }
    // merge: keep the strongest wording (lower rank, then Act over Watch), collect every alert and source once
    const stronger = x.rank < cur.rank || (x.rank === cur.rank && toneRank(x.tone) < toneRank(cur.tone));
    const merged: NeedItem = stronger ? { ...cur, ...x, id, alerts: cur.alerts, from: cur.from, detail: cur.detail } : cur;
    for (const a of x.alerts ?? []) if (!merged.alerts.some((b) => b.key === a.key)) merged.alerts.push(a);
    if (!merged.from.includes(x.from)) merged.from.push(x.from);
    for (const d of x.detail ?? []) if (!merged.detail.includes(d)) merged.detail.push(d);
    items.set(id, merged);
  };

  const latest = lastDayOfData(ctx);
  const cards = flockCards(ctx, asOf).filter((c) => c.status !== "left" && (asOf < latest || isActiveFlock(ctx, c.flockId)));
  const byId = new Map(cards.map((c) => [c.flockId, c]));
  const href = (flockId: string | null, fallback: string) => (flockId ? `/flocks/${flockId}` : fallback);
  const segWho = (s: Segment | null) => (s ? segmentName(ctx, s) : "The farm");

  // ---- 1. the engine's alerts of the day
  for (const a of alertsFor(ctx, asOf)) {
    const k = KIND[a.kind];
    const c = a.flockId ? byId.get(a.flockId) : undefined;
    const who = a.flockLabel ?? segWho(a.segment);
    let m: Meaning | null = null;
    const hl = a.kind === "flock_health" && a.flockId ? flockHealth(ctx, a.flockId, a.date) : null;
    if (hl) m = { tone: "act", text: healthText(hl), why: `Deaths above the usual ${HEALTH_RULE.days} days running AND eggs down more than ${HEALTH_RULE.eggFallPct}% in a week. Usual is ${hl.usualFrom}.` };
    if (c && (a.kind === "high_mortality")) m = flockDeathMeaning(ctx, c, asOf);
    if (c && a.kind === "production_drop") m = flockEggsMeaning(ctx, c, asOf);
    // the egg build-up alert names its ledger (facts.small); its item is that ledger's stock line
    const section = a.kind === "egg_buildup" ? (a.facts?.small ? "small" : "big") : null;
    const st = section ? extra.stock?.find((x) => x.segment === (a.segment ?? "main") && x.facts.section === section)?.facts : undefined;
    if (st && st.days != null) m = stockMeaning({ ...st, limit: EGG_LIMITS[a.segment ?? "main"].stockDays });
    const title =
      a.kind === "flock_health" ? `${who} may be sick` :
      a.kind === "high_mortality" ? `${who}: more deaths than usual` :
      a.kind === "production_drop" ? `${who}: fewer eggs than usual` :
      a.kind === "low_feed_stock" ? "Feed is running out" :
      a.kind === "egg_buildup" ? `${stockNoun(st?.what ?? (section === "small" ? "Small egg stock" : "Big egg stock"))} are piling up` :
      a.kind === "feed_efficiency" ? `${who}: fewer eggs from each kg of feed` :
      a.kind === "fcr" ? `${who}: more feed for each kg of eggs` :
      a.kind === "missing_day" ? "Figures are missing" :
      a.kind === "bird_count_anomaly" ? `${who}: bird count does not add up` : `${who}: a feed figure looks wrong`;
    const next =
      a.kind === "flock_health" ? "Worth a vet look today. Walk the shed: dead birds, drinkers and water, feed, shed temperature." :
      a.kind === "low_feed_stock" ? "Order or collect feed today." :
      a.kind === "egg_buildup" ? "Arrange a pick-up or sale." :
      a.kind === "missing_day" ? "Enter the missing figures." :
      a.kind === "bird_count_anomaly" ? "Check the bird count, and whether a sale or move was not written down." :
      a.kind === "feed_anomaly" ? "Check the feed figure written for this day." :
      a.kind === "feed_efficiency" || a.kind === "fcr" ? "Check for spilt feed, the feeder level, a change in the feed mix, and heat." :
      m?.next ?? null;
    add({
      key: section ? `${a.segment ?? "main"}-${section}` : undefined,
      rank: k.rank,
      tone: k.tone,
      cause: a.kind === "missing_day" || a.kind === "feed_anomaly" ? "data" : k.cause,
      flockId: a.kind === "missing_day" ? null : a.flockId,
      segment: a.kind === "missing_day" ? null : a.segment,
      who: a.kind === "missing_day" ? "The farm" : who,
      title,
      text: m ? m.text.replace(m.next ? ` ${m.next}` : "", "") : a.reason,
      why: m?.why ?? `From the ${ALERT_WORD[a.kind]} of ${dmy(a.date)}.`,
      next,
      href: a.kind === "egg_buildup" ? `/egg-stock?date=${asOf}` : a.kind === "low_feed_stock" ? "/feed-bag-stock" : a.kind === "missing_day" ? `/day?date=${asOf}` : href(a.flockId, `/analytics?date=${asOf}`),
      alerts: [a],
      from: "alert",
      detail: m ? [a.reason] : [],
    });
  }

  // ---- 2. each flock: still sick (shown while it lasts), deaths judged against our usual, our realistic target
  for (const c of cards) {
    const h = flockHealth(ctx, c.flockId, asOf);
    if (h) add({ rank: 1, tone: "act", cause: "health", flockId: c.flockId, segment: c.segment, who: c.label, title: `${c.label} may be sick`, text: healthText(h), why: `Deaths above the usual ${HEALTH_RULE.days} days running AND eggs down more than ${HEALTH_RULE.eggFallPct}% in a week. Usual is ${h.usualFrom}.`, next: "Worth a vet look today. Walk the shed: dead birds, drinkers and water, feed, shed temperature.", href: href(c.flockId, ""), from: "flock card" });
    const dm = flockDeathMeaning(ctx, c, asOf);
    if (dm && dm.tone !== "ok") add({ rank: 1, tone: dm.tone, cause: "deaths", flockId: c.flockId, segment: c.segment, who: c.label, title: `${c.label}: deaths ${dm.tone === "act" ? "are high" : "are above normal"}`, text: dm.text.replace(dm.next ? ` ${dm.next}` : "", ""), why: dm.why, next: dm.next ?? null, href: href(c.flockId, ""), from: "flock card" });
    if (c.status === "red" || c.status === "amber") {
      const em = flockEggsMeaning(ctx, c, asOf);
      add({ rank: 3, tone: c.status === "red" ? "act" : "watch", cause: "eggs", flockId: c.flockId, segment: c.segment, who: c.label, title: `${c.label}: ${c.status === "red" ? "far below" : "a little below"} our target`, text: em.text.replace(em.next ? ` ${em.next}` : "", ""), why: em.why, next: em.next ?? (c.status === "red" ? "Check feed, water, lights and the birds today." : null), href: href(c.flockId, ""), from: "flock card" });
    }
  }

  // ---- 3. the watch list ("what can go wrong next"): slipping below target, deaths creeping up, feed days
  for (const g of SEGMENTS) {
    for (const w of watchList(ctx, asOf, g)) {
      if (w.kind === "feed_days") {
        const fd = feedDaysLeft(ctx, asOf);
        if (fd && fd.days < 1) add({ rank: 2, tone: "watch", cause: "feed-stock", flockId: null, segment: "main", who: segWho("main"), title: "Feed is running out", text: `${feedStockWords(fd.stock)}: ${n0(fd.closing)} bags = about ${n1(fd.days)} days at ${n1(fd.perDay)} bags a day.`, why: "Bags in stock ÷ the bags used a day (average of the last 7 days). The mill delivers every day, so about 1 day is normal.", next: "Order or collect feed today.", href: "/feed-bag-stock", from: "watch list" });
        continue;
      }
      const c = w.flockId ? byId.get(w.flockId) : undefined;
      if (w.kind === "mortality_creeping") {
        const mm = /deaths ([\d.]+)\/day → ([\d.]+)\/day/.exec(w.text);
        add({ rank: 1, tone: "watch", cause: "deaths", flockId: w.flockId, segment: g, who: w.label ?? segWho(g), title: `${w.label}: deaths are creeping up`, text: mm ? `Deaths went from ${mm[1]} a day to ${mm[2]} a day.` : w.text, why: "The last 7 days against the 14 days before.", next: "Look at the dead birds, water and feed today.", href: href(w.flockId, ""), from: "watch list" });
      } else if (w.kind === "trending_below") {
        const em = c ? flockEggsMeaning(ctx, c, asOf) : null;
        add({ rank: 3, tone: "watch", cause: "eggs", flockId: w.flockId, segment: g, who: w.label ?? segWho(g), title: `${w.label}: eggs are going down`, text: em ? em.text.replace(em.next ? ` ${em.next}` : "", "") : w.text, why: em?.why ?? "The gap to the breeder's target grew week on week.", next: em?.next ?? "Watch it tomorrow; if it falls again, check feed, water and lights.", href: href(w.flockId, ""), from: "watch list", detail: [w.text] });
      }
    }
  }

  // ---- 4. our realistic level slipping (a band of ages), weather coming (latest day only)
  for (const s of slipItems(ctx)) add({ rank: 3, tone: "watch", cause: "target-slip", flockId: s.id, segment: s.group, who: segWho(s.group), title: "Our own good level is slipping", text: s.title.replace(/^Our realistic level is slipping: /, "").replace(/^./, (x) => x.toUpperCase()), why: s.detail, next: "Check housing, feed and ventilation.", href: "/analytics/targets", from: "slip" });
  if (asOf === latest && extra.today) {
    for (const f of forecastAlerts(ctx.input.weather ?? [], extra.today)) add({ rank: 1, tone: "watch", cause: "weather", flockId: f.id, segment: null, who: "The farm", title: f.kind === "hot" ? "Very hot weather coming" : "Very cold night coming", text: f.title, why: "From the 3-day weather forecast for the farm.", next: f.detail, href: "/analytics/reference", from: "weather" });
  }

  // ---- 5. money: egg stock against the 1–3 day normal (with the rate), a loss on each tray sold
  for (const { segment: g, facts: st } of extra.stock ?? []) {
    if (st.days == null) continue; // not entered, or not enough days to tell: never a stock alarm
    const m = stockMeaning({ ...st, limit: EGG_LIMITS[g].stockDays });
    if (m.tone === "ok") continue;
    add({ key: `${g}-${st.section ?? "big"}`, rank: 2, tone: m.tone, cause: "egg-stock", flockId: null, segment: g, who: segWho(g), title: `${stockNoun(st.what)} are ${m.tone === "act" ? "piling up" : "building up"}`, text: m.text.replace(m.next ? ` ${m.next}` : "", ""), why: m.why, next: m.next ?? null, href: `/egg-stock?date=${asOf}`, from: "money" });
  }
  if (extra.money) {
    const m = costMeaning(extra.money);
    if (m.tone === "act") add({ rank: 2, tone: "watch", cause: "money", flockId: null, segment: null, who: "The farm", title: "Each egg sold earned less than it cost", text: m.text.replace(m.next ? ` ${m.next}` : "", ""), why: m.why, next: m.next ?? null, href: "/purchases", from: "money" });
  }

  // ---- 6. data: open flags, missing inputs
  if (extra.flags && extra.flags.count > 0) {
    const named = extra.flags.named.slice(0, 3);
    add({ rank: 4, tone: "watch", cause: "flags", flockId: null, segment: null, who: "The farm", title: `${extra.flags.count} thing${extra.flags.count === 1 ? "" : "s"} to check on Review flags`, text: named.length ? named.map((x) => `${dmy(x.date).slice(0, 6)}: ${x.text}`).join(" ") : "Figures the reader was not sure about, or that do not add up.", why: "A flag means a person should look: the number may be read wrong or assumed.", next: "Open Review flags and confirm or correct them.", href: "/flagged", from: "flags" });
  }
  for (const m of extra.missing ?? []) add({ rank: 4, tone: "watch", cause: "data", flockId: `missing-${m.href}-${m.text.slice(0, 18)}`, segment: null, who: "The farm", title: "Not entered", text: m.text, why: "Missing figures stay missing: nothing is filled in as 0.", next: `${m.cta}.`, href: m.href, from: "missing" });

  // ---- a flock that may be sick: its deaths and eggs items are the same story
  for (const v of [...items.values()]) {
    if (v.cause !== "health" || !v.flockId) continue;
    for (const cause of ["deaths", "eggs"] as const) {
      const o = items.get(`${v.flockId}|${cause}`);
      if (!o) continue;
      for (const a of o.alerts) if (!v.alerts.some((b) => b.key === a.key)) v.alerts.push(a);
      for (const f of o.from) if (!v.from.includes(f)) v.from.push(f);
      v.detail.push(o.text);
      items.delete(o.id);
    }
  }
  // all "missing data" alerts of the day are one item
  const data = [...items.values()].filter((v) => v.cause === "data" && v.from.includes("alert") && v.flockId == null);
  if (data.length > 1) {
    const [first, ...rest] = data;
    for (const r of rest) { first.alerts.push(...r.alerts); first.detail.push(r.text); items.delete(r.id); }
    first.text = `${data.length} figures are missing or look wrong. ${first.text}`;
  }

  const pos = new Map(order.map((k, i) => [k, i]));
  return [...items.values()].sort((a, b) => a.rank - b.rank || toneRank(a.tone) - toneRank(b.tone) || (pos.get(a.id) ?? 0) - (pos.get(b.id) ?? 0));
}

/** For the verdict and the Both view: how many items, and how many put animals at risk. */
export function needsCount(list: NeedItem[]): { total: number; animals: number; money: number } {
  return { total: list.length, animals: list.filter((x) => x.rank === 1).length, money: list.filter((x) => x.rank === 2).length };
}

/** Plain words for the "Look at Anil farm first because ..." line of the Both view. */
export function firstReason(list: NeedItem[]): string | null {
  const top = list[0];
  if (!top) return null;
  // "Feed is running out" → "feed is running out"; a flock name ("BAB-4 may be sick") keeps its capitals
  const t = /^[A-Z][a-z]/.test(top.title) ? top.title[0].toLowerCase() + top.title.slice(1) : top.title;
  return `${t} (${RANK_WORDS[top.rank].toLowerCase()})`;
}
