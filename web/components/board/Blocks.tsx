// V24: the Analytics board in six blocks, answer first and then proof. Each block answers ONE question, once; a later block
// only links back to an earlier one. 1 Verdict · 2 Needs you · 3 Money and stock · 4 Flocks, worst first · 5 Trends · 6 Details.
import Link from "next/link";
import type { ReactNode } from "react";
import { FarmTag } from "@/components/FarmTag";
import { TargetLines } from "@/components/TargetLines";
import { FeedPriceLine } from "@/components/FeedPriceLine";
import { markAlertReviewed, saveAlertFeedback } from "@/app/analytics/actions";
import { breedName, type Alert, type AlertKind, type CardStatus } from "@/lib/analytics/engine";
import { chip } from "@/lib/analytics/chips";
import { RANK_WORDS, stockNeedId, type NeedItem } from "@/lib/analytics/needsYou";
import { stockShort, type Meaning } from "@/lib/analytics/meaning";
import type { Board, FlockRow, Trends } from "@/lib/analytics/board";
import type { VerdictGroup } from "@/lib/analytics/periodBoard";
import { chooseFarm } from "@/app/farm-actions";
import { FARMS } from "@/lib/farm";
import type { DayEconomics } from "@/lib/costs/engine";
import { BAG_KG } from "@/lib/costs/engine";
import type { FarmCode } from "@/lib/farm";
import { dmy, n0, n1, n2, inr } from "@/lib/format";
import { Lead, MeaningLine, ToneChip, TrendChart } from "./parts";
import { FlockEffLine, FlockFcrLine, FlockFeedLines, FlockHHLine } from "./FlockLines";

// ---- Block 1 -----------------------------------------------------------------------------------------------------------------
export function VerdictBlock({ verdict, groups, title, id = "bd-verdict-h", span = "last 7 days" }: { verdict: Board["verdict"]; groups: VerdictGroup[]; title: ReactNode; id?: string; /** the window of the numbers, in the labels ("last 7 days", "this month") */ span?: string }) {
  return (
    <section className={`card bd-verdict bd-${verdict.tone}`} aria-labelledby={id}>
      <h2 id={id} className="bd-h">{title}</h2>
      <p className="bd-sentence"><ToneChip tone={verdict.tone} /> {verdict.text}</p>
      {groups.filter((g) => g.hasData).map((g) => <GroupLines key={g.segment} g={g} span={span} />)}
    </section>
  );
}

export function GroupLines({ g, heading = true, span = "last 7 days" }: { g: VerdictGroup; heading?: boolean; span?: string }) {
  return (
    <div className="bd-group">
      {heading && <h3 className="bd-group-h">{g.name}</h3>}
      <MeaningLine label={`Eggs per 100 birds, ${span}`} m={g.eggs.meaning} />
      <MeaningLine label={`Deaths per 1,000 birds, ${span}`} m={g.deaths.meaning} />
      {g.stocks.map((x) => <MeaningLine key={x.facts.section ?? "big"} label={span === "last 7 days" ? x.facts.what : `${x.facts.what} at the end`} m={stockShort(x.facts)} />)}
    </div>
  );
}

// ---- Block 2 -----------------------------------------------------------------------------------------------------------------
const KIND_LABEL: Record<AlertKind, string> = {
  production_drop: "Production drop",
  high_mortality: "High mortality",
  low_feed_stock: "Low feed stock",
  egg_buildup: "Egg stock build-up",
  bird_count_anomaly: "Bird-count change",
  feed_anomaly: "Feed anomaly",
  missing_day: "Missing data",
  flock_health: "Flock may be sick",
  feed_efficiency: "Feed giving fewer eggs",
  fcr: "Feed giving fewer egg kilos (FCR)",
};

const LINK_WORD: [RegExp, string][] = [
  [/^\/flocks\//, "Open the flock's page"],
  [/^\/egg-stock/, "Open the egg stock"],
  [/^\/feed-bag-stock/, "Open the feed box"],
  [/^\/flagged/, "Open Review flags"],
  [/^\/day/, "Open the day"],
  [/^\/purchases/, "Open Costs"],
  [/^\/analytics\/targets/, "How our targets are learned"],
  [/^\/analytics\/reference/, "Weather and reference"],
  [/^\/sales\/rates/, "Enter the rate"],
  [/^\/upload/, "Upload the photos"],
];
const linkWord = (href: string) => LINK_WORD.find(([r]) => r.test(href))?.[1] ?? "Open";

/** The "This was real / noise" and "Reviewed" buttons of one engine alert (unchanged from the old alert card). */
function AlertFeedback({ a, returnTo, verdict, named }: { a: Alert; returnTo: string; verdict?: string; named?: boolean }) {
  return (
    <div className="bd-feedback">
      {named && <p className="an-tiny" style={{ margin: "0 0 0.25rem" }}><b>{KIND_LABEL[a.kind]}</b> · {dmy(a.date)} — {a.reason}</p>}
      <div className="an-verdict">
        <span className="muted an-tiny">Was this alert useful?</span>
        <form action={saveAlertFeedback.bind(null, a.key, "real", returnTo)}>
          <button type="submit" className={verdict === "real" ? "an-small an-v-on" : "btn-secondary an-small"} aria-pressed={verdict === "real"}>This was real</button>
        </form>
        <form action={saveAlertFeedback.bind(null, a.key, "noise", returnTo)}>
          <button type="submit" className={verdict === "noise" ? "an-small an-v-on" : "btn-secondary an-small"} aria-pressed={verdict === "noise"}>This was noise</button>
        </form>
      </div>
      {a.source && (
        <form action={markAlertReviewed.bind(null, a.source.table, a.source.id, returnTo)}>
          <button type="submit" className="btn-secondary an-small">Reviewed — stop alerting on this record</button>
        </form>
      )}
    </div>
  );
}

export const needAnchor = (n: Pick<NeedItem, "id">) => `need-${n.id.replace(/[^a-z0-9]+/gi, "-").slice(0, 60)}`;

function NeedRow({ n, returnTo, verdicts, farm, readOnly, openOn }: { n: NeedItem; returnTo: string; verdicts?: Map<string, string>; farm?: FarmCode; readOnly?: boolean; openOn?: { farm: FarmCode; back: string } }) {
  return (
    <li id={needAnchor(n)} className={`bd-need bd-${n.tone}`}>
      <div className="bd-need-head">
        <ToneChip tone={n.tone} />
        <span className="bd-rank">{RANK_WORDS[n.rank]}</span>
        {farm && <FarmTag farm={farm} />}
      </div>
      <p className="bd-need-title"><b>{n.title}</b></p>
      <p className="bd-need-text"><Lead text={n.text} /></p>
      {n.next && <p className="bd-next"><b>Next:</b> {n.next}</p>}
      {openOn ? (
        // "Both" is look-only: the button switches to the item's farm and opens that farm's board at this item
        <form action={chooseFarm} className="bd-need-link">
          <input type="hidden" name="back" value={openOn.back} />
          <button type="submit" name="farm" value={openOn.farm} className="btn-secondary an-small">Open on {FARMS[openOn.farm].short} →</button>
        </form>
      ) : (
        <p className="bd-need-link"><Link href={n.href}>{linkWord(n.href)} →</Link></p>
      )}
      {(n.why || n.detail.length > 0) && (
        <details className="bd-why">
          <summary>Why? and the numbers behind it</summary>
          {n.why && <p className="an-tiny" style={{ margin: "0.2rem 0" }}>{n.why}</p>}
          {n.detail.map((d, i) => <p key={i} className="an-tiny muted" style={{ margin: "0.2rem 0" }}>{d}</p>)}
          {n.from.length > 1 && <p className="an-tiny muted" style={{ margin: "0.2rem 0" }}>Shown once here; it was found by: {n.from.join(", ")}.</p>}
        </details>
      )}
      {!readOnly && n.alerts.length === 1 && <AlertFeedback a={n.alerts[0]} returnTo={returnTo} verdict={verdicts?.get(n.alerts[0].key)} />}
      {!readOnly && n.alerts.length > 1 && (
        <details className="bd-why">
          <summary>Was this useful? ({n.alerts.length} alerts behind this)</summary>
          {n.alerts.map((a) => <AlertFeedback key={a.key} a={a} returnTo={returnTo} verdict={verdicts?.get(a.key)} named />)}
        </details>
      )}
    </li>
  );
}

export function NeedsBlock({ items, returnTo, verdicts, farmOf, openOn, readOnly, max = 5, when = "today", heading = "Needs you", lead }: { items: NeedItem[]; returnTo: string; verdicts?: Map<string, string>; farmOf?: (n: NeedItem) => FarmCode | undefined; openOn?: (n: NeedItem) => { farm: FarmCode; back: string } | undefined; readOnly?: boolean; max?: number; when?: string; heading?: ReactNode; lead?: ReactNode }) {
  const top = items.slice(0, max);
  const rest = items.slice(max);
  return (
    <section className="card bd-needs" aria-labelledby="bd-needs-h" id="needs">
      <h2 id="bd-needs-h" className="bd-h">{heading} <span className="badge badge-flagged">{items.length}</span></h2>
      {items.length === 0 ? (
        <p className="bd-empty"><span aria-hidden="true">✔</span> Nothing needs you {when}.</p>
      ) : (
        <>
          {lead}
          <p className="muted an-tiny" style={{ marginTop: 0 }}>Most important first: animals, then money, then eggs, then figures to check.</p>
          <ol className="bd-needs-list">
            {top.map((n) => <NeedRow key={n.id + (farmOf?.(n) ?? "")} n={n} returnTo={returnTo} verdicts={verdicts} farm={farmOf?.(n)} readOnly={readOnly} openOn={openOn?.(n)} />)}
          </ol>
          {rest.length > 0 && (
            <details className="bd-more">
              <summary>Show all ({items.length})</summary>
              <ol className="bd-needs-list" start={max + 1}>
                {rest.map((n) => <NeedRow key={n.id + (farmOf?.(n) ?? "")} n={n} returnTo={returnTo} verdicts={verdicts} farm={farmOf?.(n)} readOnly={readOnly} openOn={openOn?.(n)} />)}
              </ol>
            </details>
          )}
        </>
      )}
    </section>
  );
}

// ---- Block 3 -----------------------------------------------------------------------------------------------------------------
function moneyCell(v: number | null, blank: string | null) {
  if (blank) return <span className="muted">{blank}</span>;
  return v == null ? "–" : inr(v);
}

/** One egg ledger's stock (V24 fix: its own days, never added to the other ledger): eggs, trays, days of eggs, the rate, and
 * either its meaning or a link to its item in Needs you. */
export function LedgerStockBox({ s, needs, heading, rate }: { s: Board["money"]["stocks"][number]; needs: NeedItem[]; heading: string; rate: ReactNode }) {
  const st = s.facts;
  const need = needs.find((n) => n.id === stockNeedId(s.segment, st.section)) ?? null;
  return (
    <div className="bd-stock">
      <h3 className="bd-group-h">{heading}</h3>
      <dl className="bd-stock-nums">
        <div><dt>Eggs</dt><dd>{st.eggs != null ? n0(st.eggs) : "not entered"}</dd></div>
        <div><dt>Trays</dt><dd>{st.eggs != null ? n0(st.eggs / 30) : "–"}</dd></div>
        <div><dt>Days of eggs</dt><dd>{st.days != null ? n1(st.days) : st.eggs != null ? "not enough days to tell" : "–"}</dd></div>
        {rate}
      </dl>
      {need ? <p className="an-tiny"><a href={`#${needAnchor(need)}`}>This needs you: see “{need.title}” above ↑</a></p> : <MeaningLine m={s.meaning} />}
    </div>
  );
}

export function MoneyStockBlock({ day, week, neverEntered, cost, stocks, needs, moneyNeeds = [], laid, asOf }: {
  day: DayEconomics;
  week: { revenue: number; cost: number; profit: number | null; days: number; unpricedEggsSold: number };
  neverEntered: string[];
  cost: Meaning;
  stocks: Board["money"]["stocks"];
  /** Needs you: a ledger with its own item there is linked, not repeated */
  needs: NeedItem[];
  /** the "not entered" items of Needs you about money (no rate, costs never entered): linked here, not repeated */
  moneyNeeds?: NeedItem[];
  laid: number | null;
  asOf: string;
}) {
  const noProfit = neverEntered.length ? "not entered" : null;
  const rate = stocks[0]?.facts.rate;
  return (
    <section className="card bd-money" aria-labelledby="bd-money-h">
      <h2 id="bd-money-h" className="bd-h">Money and stock <span className="badge badge-flagged">estimate</span></h2>
      <table className="no-stack bd-money-table">
        <caption className="sr-only">Egg revenue, cost and profit: the day and the last 7 days</caption>
        <thead>
          <tr><td /><th scope="col">{dmy(asOf).slice(0, 6)}</th><th scope="col">Last {week.days} days</th></tr>
        </thead>
        <tbody>
          <tr><th scope="row">Egg revenue</th><td>{day.revenue ? inr(day.revenue) : "—"}</td><td>{week.revenue ? inr(week.revenue) : "—"}</td></tr>
          <tr><th scope="row">Cost</th><td>{inr(day.cost.total)}</td><td>{inr(week.cost)}</td></tr>
          <tr className="bd-strong"><th scope="row">Profit (estimate)</th><td>{moneyCell(day.revenue ? day.profit : null, noProfit)}</td><td>{moneyCell(week.revenue ? week.profit : null, noProfit ?? (week.unpricedEggsSold > 0 ? "some eggs not priced" : null))}</td></tr>
        </tbody>
      </table>
      <p className="an-tiny muted" style={{ margin: "0.3rem 0 0.5rem" }}>
        Revenue is the eggs <b>sold</b> that day, not laid: {n0(day.eggsSold)} sold{laid != null ? ` of ${n0(laid)} laid` : ""}.{day.eggsSold > 0 && laid != null && day.eggsSold < laid / 2 ? " So one day's profit is not a fair picture: look at the 7 days." : ""}
      </p>
      <MeaningLine label={`Money per tray (30 eggs), last ${week.days} days`} m={cost} />
      {stocks.map((x, i) => (
        <LedgerStockBox
          key={`${x.segment}-${x.facts.section}`}
          s={x}
          needs={needs}
          heading={x.facts.what}
          // one egg rate for both farms and both ledgers: shown once
          rate={i === 0 ? <div><dt>Egg rate, 7 days</dt><dd>{rate ? <>₹{n2(rate.first)} <span className="muted an-tiny">({dmy(rate.firstDate).slice(0, 6)})</span> → ₹{n2(rate.last)} <span className="muted an-tiny">({dmy(rate.lastDate).slice(0, 6)})</span></> : "not entered"}</dd></div> : null}
        />
      ))}
      {moneyNeeds.map((n) => <p key={n.id} className="an-tiny bd-uplink"><span aria-hidden="true">⚠</span> {n.text} <a href={`#${needAnchor(n)}`}>In Needs you ↑</a></p>)}
      {day.unpricedEggsSold > 0 && !moneyNeeds.some((n) => n.href.startsWith("/sales/rates")) && <div className="flag-banner" style={{ marginTop: "0.6rem" }}>{n0(day.unpricedEggsSold)} eggs were sold this day with no BAFTA rate entered, so revenue and profit are left out rather than guessed. <Link href="/sales/rates">Enter the rates</Link></div>}
      {neverEntered.length > 0 && !moneyNeeds.some((n) => n.href === "/purchases") && <div className="flag-banner" style={{ marginTop: "0.6rem" }}>Profit is left blank: {neverEntered.join(", ")} {neverEntered.length === 1 ? "has" : "have"} never been entered for this farm. <Link href="/purchases">Enter the costs</Link></div>}
      {day.missing.length > 0 && !moneyNeeds.some((n) => n.href === "/purchases") && <div className="flag-banner" style={{ marginTop: "0.6rem" }}>Cost is missing: {day.missing.join(", ")}.</div>}
      <details className="bd-why">
        <summary>How the cost is worked out</summary>
        <p className="muted an-foot">Feed is exact: each shed&apos;s bags × {BAG_KG} kg × its own price that day ({day.feedBy.length ? day.feedBy.map((g) => `${g.label.startsWith("Formula: ") ? g.label.slice(9) : "farm default"} ₹${g.perKg.toFixed(2)}/kg on ${n0(g.bags)} bags`).join("; ") : "no feed that day"}{day.feedNotPriced.length ? `; ${day.feedNotPriced.join(", ")}: price not entered` : ""}; <Link href="/feed-formulas">Feed formulas</Link>). Overheads that day: labour ₹{n0(day.cost.labour)} · electricity {day.sources.electricity.source === "missing" ? "not entered" : `₹${n0(day.cost.electricity)}${day.sources.electricity.source === "average" ? " (average)" : " (bill)"}`} · diesel {day.sources.diesel.source === "average" ? `₹${n0(day.cost.diesel)} (average)` : day.sources.diesel.source === "missing" ? "not entered" : `₹${n0(day.cost.diesel)}`} · miscellaneous {day.sources.miscellaneous.source === "average" ? `₹${n0(day.cost.miscellaneous)} (average)` : "not entered"} · medicines {day.sources.medicine.source === "in_feed" ? "included in feed price" : day.sources.medicine.source === "missing" ? "not entered" : `₹${n0(day.cost.medicine)}`} · packing ₹{n0(day.cost.packing)} (per tray sold) — each monthly amount ÷ the days of the month. Interest and top dressing: not entered. Feed ₹{n0(day.cost.feed)} of the ₹{n0(day.cost.total)}.{day.revenuePerEgg != null ? ` Revenue per egg ₹${n2(day.revenuePerEgg)}` : ""}{day.costPerEgg != null ? ` · cost per egg ₹${n2(day.costPerEgg)}` : ""}.</p>
      </details>
    </section>
  );
}

// ---- Block 4 -----------------------------------------------------------------------------------------------------------------
const SPARK_COLOR: Record<CardStatus, string> = { ramping: "var(--an-blue)", green: "var(--an-green)", amber: "var(--an-amber)", red: "var(--an-red)", moult: "var(--an-blue)", no_reference: "var(--muted)", left: "var(--muted)" };

function Spark({ values, color, label }: { values: number[]; color: string; label: string }) {
  if (values.length < 2) return null;
  const w = 84;
  const h = 26;
  const max = Math.max(...values, 1);
  const min = Math.min(...values.filter((v) => v > 0), max);
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 2 - ((Math.max(v, min) - min) / (max - min || 1)) * (h - 4)).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={label} className="bd-spark">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export interface FlockMore {
  eff: { day: import("@/lib/analytics/feedEfficiency").FeedEff; week: import("@/lib/analytics/feedEfficiency").FeedEff };
  hh: ReturnType<typeof import("@/lib/analytics/henHoused").flockHenHoused>;
  fcr: { day: import("@/lib/analytics/fcr").FcrResult; week: import("@/lib/analytics/fcr").FcrResult };
  price: import("@/lib/costs/feedPrice").FeedPrice;
  next: import("@/lib/costs/feedPrice").Formulation | null;
}

function FlockRowView({ r, more }: { r: FlockRow; more?: FlockMore }) {
  const c = r.card;
  const ch = chip(c);
  const target = c.realisticHd;
  const gap = c.hd7 != null && target != null ? c.hd7 - target : null;
  const need = r.need;
  const repeatsNeed = (cause: string) => need && (need.cause === cause || need.cause === "health");
  return (
    <details className={`bd-flock an-${c.status}`}>
      <summary>
        <span className="bd-flock-line1">
          <b className="bd-flock-name">{c.label}</b>
          <span className="muted an-tiny">{c.ageWeeks != null ? `week ${c.ageWeeks}` : "age not known"}</span>
          <span className={`an-pill an-pill-${ch.css}`}><span aria-hidden="true">{ch.icon}</span> {ch.label}{gap != null ? ` (${gap >= 0 ? "+" : "−"}${n1(Math.abs(gap))})` : ""}</span>
          {need && <span className="bd-flag-need"><span aria-hidden="true">{need.tone === "act" ? "✖" : "⚠"}</span> in Needs you</span>}
        </span>
        <span className="bd-flock-line2">
          <span><b>{c.hd7 != null ? n1(c.hd7) : "–"}</b> eggs per 100 birds</span>
          <span><b>{r.deathsPer1000 != null ? r.deathsPer1000.toFixed(1) : "–"}</b> deaths per 1,000 birds{r.deaths && r.deaths.tone !== "ok" ? <> <ToneChip tone={r.deaths.tone} small /></> : null}</span>
          <Spark values={c.hdSeries} color={SPARK_COLOR[c.status]} label={`${c.label}: eggs per 100 birds over the last 14 days`} />
        </span>
      </summary>
      <div className="bd-flock-body">
        <p className="muted an-tiny" style={{ margin: "0 0 0.3rem" }}>
          {[c.registerLabel !== c.label && c.registerLabel ? `written in the register as ${c.registerLabel}` : "", c.placementDate ? (c.tag ?? "") : "placement date not set", c.breed ? breedName(c.breed) : "", c.birds != null ? `${n0(c.birds)} birds` : ""].filter(Boolean).join(" · ")}
        </p>
        {need ? <p className="an-tiny"><a href={`#${needAnchor(need)}`}>In Needs you: “{need.title}” ↑</a></p> : null}
        {!repeatsNeed("eggs") && <MeaningLine label="Eggs" m={r.eggs} />}
        {r.deaths && !repeatsNeed("deaths") && <MeaningLine label="Deaths" m={r.deaths} />}
        <MeaningLine label="Feed" m={r.feed} />
        <TargetLines c={c} compact />
        <FlockFeedLines f={c.feed} />
        {more && <FlockEffLine e={more.eff} />}
        {more && <FlockHHLine h={more.hh} />}
        {more && <FlockFcrLine f={more.fcr} />}
        {more && <FeedPriceLine price={more.price} next={more.next} />}
        <p className="an-note">{c.statusNote}</p>
        {c.formerLabels.length > 0 && <p className="muted an-tiny">Written in the register on earlier days as: {c.formerLabels.join(", ")} (the register renumbered when flocks left; this flock is always {c.label} now)</p>}
        <p className="an-tiny"><Link href={`/flocks/${c.flockId}`}>Open {c.label}&apos;s page →</Link></p>
      </div>
    </details>
  );
}

export function FlocksBlock({ flocks, gone, more }: { flocks: Board["flocks"]; gone: Board["gone"]; more: Map<string, FlockMore> }) {
  return (
    <section className="card bd-flocks" aria-labelledby="bd-flocks-h" id="flocks">
      <h2 id="bd-flocks-h" className="bd-h">Flocks, worst first</h2>
      <p className="muted an-tiny" style={{ marginTop: 0 }}>Tap a flock for its feed, eggs per kg of feed, FCR and hen-housed. ✔ on our target (90% or more of it) · ⚠ below (80–90%) · ✖ well below (under 80%). The number in brackets is the gap to our target.</p>
      {flocks.map((g) => (
        <div key={g.segment}>
          <h3 className="bd-thin">{g.name} · {g.rows.length}</h3>
          {g.rows.map((r) => <FlockRowView key={r.card.flockId} r={r} more={more.get(r.card.flockId)} />)}
        </div>
      ))}
      {gone.length > 0 && (
        <details className="bd-more">
          <summary>Flocks no longer on the register ({gone.length})</summary>
          <ul className="an-list">
            {gone.map((c) => (
              <li key={c.flockId}>
                <strong>{c.label}</strong> {c.tag ? <span className="muted">({c.tag})</span> : null} — last reported {dmy(c.lastDate)}
                {c.formerLabels.length ? `; earlier labels ${c.formerLabels.join(", ")}` : ""}.
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

// ---- Block 5 -----------------------------------------------------------------------------------------------------------------
export function TrendsBlock({ t }: { t: Trends }) {
  const mark = t.dates.length - 1;
  const two = t.hd.slice(0, 2);
  return (
    <section className="card bd-trends" aria-labelledby="bd-trends-h">
      <h2 id="bd-trends-h" className="bd-h">The last 14 days</h2>
      <div className="bd-trend-grid">
        <TrendChart title="Eggs per 100 birds" unit="each day" dates={t.dates} mark={mark} lines={two.map((x) => ({ name: x.name, short: x.segment === "main" ? "Main" : "Young", values: x.values }))} meaning={t.meaning.hd} fmt={(v) => n1(v)} />
        <TrendChart title="Deaths per day" unit="birds" dates={t.dates} mark={mark} zero lines={[{ name: "Deaths", short: "Deaths", values: t.deaths }]} meaning={t.meaning.deaths} fmt={(v) => n0(v)} />
        <TrendChart title="Eggs sold and laid" unit="eggs a day" dates={t.dates} mark={mark} zero lines={[{ name: "Laid", short: "Laid", values: t.laid }, { name: "Sold", short: "Sold", values: t.sold }]} meaning={t.meaning.eggs} />
        <TrendChart title="Egg rate" unit="₹ an egg" dates={t.dates} mark={mark} lines={[{ name: "Rate", short: "Rate", values: t.rate }]} meaning={t.meaning.rate} fmt={(v) => n2(v)} />
      </div>
    </section>
  );
}

/** An earlier day's alert (in Details), with its feedback buttons. */
export function AlertCard({ a, farm, returnTo, compact, verdict }: { a: Alert; farm: FarmCode; returnTo: string; compact?: boolean; verdict?: string }) {
  return (
    <div className={`card an-alert an-alert-${a.kind}`}>
      <div className="an-alert-head">
        <FarmTag farm={farm} />
        <span className="badge badge-flagged">{KIND_LABEL[a.kind]}</span>
        {a.flockLabel && (
          <strong>
            {a.flockLabel}
            {a.registerLabel && a.registerLabel !== a.flockLabel ? <span className="muted an-tiny"> · register {a.registerLabel}</span> : null}
            {a.flockTag ? <span className="muted an-tiny"> · {a.flockTag}</span> : null}
          </strong>
        )}
        {!compact && <span className="muted an-tiny">{dmy(a.date)}</span>}
      </div>
      <p className="an-reason">{a.reason}</p>
      <AlertFeedback a={a} returnTo={returnTo} verdict={verdict} />
    </div>
  );
}
