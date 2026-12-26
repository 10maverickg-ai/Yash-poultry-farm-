import { FarmTag } from "@/components/FarmTag";
import { after } from "next/server";
import Link from "next/link";
import { refreshWeatherQuietly } from "@/lib/weather/store";
import { todayIST } from "@/lib/weather/openMeteo";
import { buildFarmCtx } from "@/lib/analytics/ctx";
import { loadEngineInput } from "@/lib/analytics/load";
import { addDays, alertsFor, dayTotals, SEGMENTS, segmentName, lastDayOfData, monthView, type Alert } from "@/lib/analytics/engine";
import { pool } from "@/lib/db";
import type { FarmCode } from "@/lib/farm";
import { getFarmChoice } from "@/lib/farmRequest";
import { BothAnalytics } from "./BothAnalytics";
import { loadCostInput } from "@/lib/costs/load";
import { loadPeriodExtras } from "@/lib/analytics/periodLoad";
import { PeriodView, RangeView, ViewSwitch } from "@/components/PeriodView";
import { DataStamp } from "@/components/DataStamp";
import { ShareMenu } from "@/components/ShareMenu";
import { feedPriceFor, nextFormulationFor } from "@/lib/costs/feedPrice";
import { shareQuery } from "@/lib/export/shareOptions";
import { dmy, n0 } from "@/lib/format";
import { farmCheck } from "@/lib/analytics/segments";
import { feedEfficiency, flockEff, effOn } from "@/lib/analytics/feedEfficiency";
import { flockHenHoused } from "@/lib/analytics/henHoused";
import { fcrOf, fcrOn, flockFcr } from "@/lib/analytics/fcr";
import { FarmLine, SegmentPanelView } from "@/components/SegmentPanels";
import { monthEconomics, flockMonthEconomics } from "@/lib/costs/engine";
import { listRates } from "@/lib/rates/store";
import { loadFlagReview } from "@/lib/flagReview";
import { boardTrends, buildBoard, missingInputs, openFlags } from "@/lib/analytics/board";
import { AlertCard, FlocksBlock, MoneyStockBlock, NeedsBlock, TrendsBlock, VerdictBlock, type FlockMore } from "@/components/board/Blocks";
import { MonthLinks, MonthTable } from "@/components/board/Details";

export const dynamic = "force-dynamic";

const iso = /^\d{4}-\d{2}-\d{2}$/;
const pretty = dmy;

export const metadata = { title: "Analytics" };

type AnalyticsParams = { date?: string; month?: string; view?: string; p?: string; from?: string | string[]; to?: string | string[]; f?: string | string[] };

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<AnalyticsParams> }) {
  const sp = await searchParams;
  const choice = await getFarmChoice();
  return choice === "ALL" ? <BothAnalytics sp={sp} /> : <FarmAnalytics farm={choice} sp={sp} />;
}

async function FarmAnalytics({ farm, sp }: { farm: FarmCode; sp: AnalyticsParams }) {
  // one wave of parallel reads (every extra round trip to the database costs a second on a slow connection)
  const [engineInput, costInput, extras, feedbackRows, rateRows, flagReview] = await Promise.all([
    loadEngineInput(farm),
    loadCostInput(farm),
    loadPeriodExtras(farm),
    pool.query(`SELECT alert_key, verdict FROM alert_feedback WHERE farm_code = $1`, [farm]),
    listRates(120), // one rate for both farms
    loadFlagReview(farm).catch(() => ({ days: [], otherOpen: { unresolved: 0, ledgerIssues: 0 } })), // a slow read never stops the board
  ]);
  const { ctx } = buildFarmCtx(engineInput);
  const rates = rateRows.map((r) => ({ date: r.date, rate: r.bafta }));
  const verdicts = new Map<string, string>(feedbackRows.rows.map((r) => [r.alert_key, r.verdict]));
  const flags = openFlags(flagReview);
  const boardMore = { rates, today: todayIST(), flags, verdicts };
  after(() => refreshWeatherQuietly()); // after the page is sent: the page never waits for the weather service
  const view = sp.view === "week" || sp.view === "month" || sp.view === "year" ? sp.view : "day";

  if (sp.view === "custom" && ctx.dates.length > 0) {
    return (
      <>
        <h1>Analytics <FarmTag farm={farm} /></h1>
        <DataStamp latest={lastDayOfData(ctx)} today={new Date().toISOString().slice(0, 10)} />
        <RangeView input={engineInput} cost={costInput} extras={extras} sp={sp} today={todayIST()} more={boardMore} />
      </>
    );
  }

  if (view !== "day" && ctx.dates.length > 0) {
    return (
      <>
        <h1>Analytics <FarmTag farm={farm} /></h1>
        <DataStamp latest={lastDayOfData(ctx)} today={new Date().toISOString().slice(0, 10)} />
        <PeriodView input={engineInput} cost={costInput} extras={extras} kind={view} p={sp.p} more={boardMore} />
      </>
    );
  }

  if (ctx.dates.length === 0) {
    return (
      <>
        <h1>Analytics <FarmTag farm={farm} /></h1>
        <p className="card muted">No days have been entered for this farm yet. <Link href="/upload">Upload the first register photo</Link>, or <Link href="/day/enter">enter a day by hand</Link>.</p>
      </>
    );
  }

  const latest = lastDayOfData(ctx);
  const asOf = iso.test(sp.date ?? "") && ctx.dates.includes(sp.date!) ? sp.date! : latest;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : asOf.slice(0, 7);
  const months = [...new Set(ctx.dates.map((d) => d.slice(0, 7)))];
  const returnTo = `/analytics?date=${asOf}&month=${month}`;
  const missing = missingInputs(costInput, rates, asOf);

  const board = buildBoard(ctx, extras, costInput, asOf, { rates, today: todayIST(), flags, missing, verdicts });
  const trends = boardTrends(ctx, extras, rates, asOf);
  const laid = dayTotals(ctx, asOf, "all")?.eggs ?? null;
  const more = new Map<string, FlockMore>(
    board.flocks.flatMap((g) => g.rows).map((r) => [r.card.flockId, {
      eff: flockEff(ctx, r.card.flockId, asOf),
      hh: flockHenHoused(ctx, r.card.flockId, asOf),
      fcr: flockFcr(ctx, r.card.flockId, asOf),
      price: feedPriceFor(costInput.settings, costInput.formulations ?? [], r.card.label, asOf),
      next: nextFormulationFor(costInput.formulations ?? [], r.card.label, asOf),
    }])
  );
  const earlier: { date: string; alerts: Alert[] }[] = [];
  for (let i = 1; i <= 6; i++) {
    const d = addDays(asOf, -i);
    const a = alertsFor(ctx, d);
    if (a.length) earlier.push({ date: d, alerts: a });
  }
  const chk = farmCheck(ctx, asOf);
  const noProfit = board.money.neverEntered;
  const monthMoney = monthEconomics(costInput, month);
  const flockMoney = new Map(flockMonthEconomics(costInput, month).map((f) => [f.flockId, f]));
  const mv = monthView(ctx, month);
  const monthBySeg = { main: monthView(ctx, month, "main"), young: monthView(ctx, month, "young") };
  // V17: eggs per kg of feed for each flock over the month (its own days with feed)
  const monthFcr = new Map([...ctx.byFlock].map(([id, rs]) => [id, fcrOf(ctx, rs.filter((r) => r.date.startsWith(month)))]));
  const monthEff = new Map([...ctx.byFlock].map(([id, rs]) => [id, feedEfficiency(rs.filter((r) => r.date.startsWith(month)).map((r) => ({ date: r.date, eggs: r.eggs, feed: r.feed })))]));
  const monthDates = ctx.dates.filter((d) => d.startsWith(month));
  const stockNeed = board.needs.find((n) => n.cause === "egg-stock") ?? null;
  const when = asOf === latest ? "today" : `on ${pretty(asOf)}`;
  const wk = board.money.week;

  return (
    <>
      <h1>Analytics <FarmTag farm={farm} /></h1>
      <DataStamp latest={latest} today={new Date().toISOString().slice(0, 10)} />
      <ViewSwitch view="day" anchor={asOf} />
      <form method="get" className="card an-picker">
        <label className="field">
          <span>Show the board as of</span>
          <select name="date" defaultValue={asOf}>
            {[...ctx.dates].reverse().map((d) => (
              <option key={d} value={d}>
                {pretty(d)}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn-secondary">
          Go
        </button>
      </form>
      <div className="bd-toolbar">
        <Link href="/analytics/help" className="an-tiny">How to read this page →</Link>
        <ShareMenu query={shareQuery({ view: "board", from: addDays(asOf, -6), to: asOf })} what={`The board's 7 days, ${pretty(addDays(asOf, -6))} to ${pretty(asOf)}, all flocks, in the same order as the screen. Other dates: "Choose what to share".`} />
      </div>

      {/* 1. the answer */}
      <VerdictBlock verdict={board.verdict} groups={board.groups} title={<>The farm {when}</>} />
      {/* 2. what needs the owner, most important first, each fact once */}
      <NeedsBlock items={board.needs} returnTo={returnTo} verdicts={verdicts} when={when} />
      {/* 3. money and egg stock */}
      <MoneyStockBlock day={board.money.day} week={{ revenue: wk.revenue, cost: wk.cost, profit: wk.revenue - wk.cost, days: wk.days, unpricedEggsSold: wk.unpricedEggsSold }} neverEntered={noProfit} cost={board.money.cost} stock={board.money.stock} stockNeed={stockNeed} moneyNeeds={board.needs.filter((n) => n.from.includes("missing") && (n.href === "/purchases" || n.href === "/sales/rates"))} laid={laid} asOf={asOf} />
      {/* 4. the flocks, worst first */}
      <FlocksBlock flocks={board.flocks} gone={board.gone} more={more} />
      {/* 5. two weeks of trend */}
      <TrendsBlock t={trends} />

      {/* 6. the proof, closed */}
      <details className="card bd-details" id="details" open={!!sp.month}>
        <summary><span className="bd-h">Details</span> <span className="muted an-tiny">month table, group figures, earlier alerts</span></summary>
        <h3>Month view</h3>
        <MonthLinks months={months} month={month} asOf={asOf} />
        <p className="muted an-tiny">Eggs per 100 birds and deaths for the month are in the <Link href={`/analytics?view=month&p=${month}`}>Month view</Link>; this table keeps the money and the feed.</p>
        {SEGMENTS.map((g) => {
          const m = monthBySeg[g];
          if (m.rows.length === 0) return null;
          return (
            <div key={g}>
              <h4 className="an-daystamp">{segmentName(ctx, g)}</h4>
              <MonthTable mv={m} monthMoney={monthMoney} flockMoney={flockMoney} effByFlock={monthEff} effTotal={effOn(ctx, monthDates, g)} fcrByFlock={monthFcr} fcrTotal={fcrOn(ctx, monthDates, g)} noProfit={noProfit.length > 0} />
            </div>
          );
        })}
        <h4 className="an-daystamp">Whole farm (sum of the groups)</h4>
        <MonthTable mv={mv} monthMoney={monthMoney} flockMoney={flockMoney} totalOnly effByFlock={monthEff} effTotal={effOn(ctx, monthDates, "all")} fcrByFlock={monthFcr} fcrTotal={fcrOn(ctx, monthDates, "all")} noProfit={noProfit.length > 0} />
        <p className="muted an-foot">
          Chick-shed deaths this month: {n0(mv.chickDeaths)} (not in the table).
          {monthMoney.revenue ? ` Farm: revenue ₹${n0(monthMoney.revenue)}, cost ₹${n0(monthMoney.cost.total)}, ${noProfit.length ? `profit left blank (never entered: ${noProfit.join(", ")})` : `estimated profit ₹${n0(monthMoney.profit)}`}${monthMoney.revenuePerEgg != null && monthMoney.costPerEgg != null ? `; revenue per egg ₹${monthMoney.revenuePerEgg.toFixed(2)} vs cost per egg ₹${monthMoney.costPerEgg.toFixed(2)}` : ""}. Per-flock profit is an estimate (feed exact, other costs by bird count, revenue by eggs laid).` : " Revenue and profit are left out for this month: no BAFTA rates have been entered, so nothing is priced."}
          {monthMoney.birdSaleRevenue > 0 ? ` Bird sales this month ₹${n0(monthMoney.birdSaleRevenue)} (not in egg revenue).` : ""}
        </p>

        <h3>Group figures, {pretty(asOf)}</h3>
        <p className="muted an-tiny">The rest of each group&apos;s figures (eggs per 100 birds, deaths per 1,000 and the egg stock are in the answer at the top).</p>
        {board.groups.map((g) => <SegmentPanelView key={g.segment} p={g.panel} proof />)}
        <FarmLine panels={board.groups.map((g) => g.panel)} eggs={chk.all?.eggs ?? 0} birds={chk.all?.birds ?? 0} hd={chk.all?.hd ?? null} unassigned={chk.unassigned} ok={chk.ok} />

        <h3 id="alerts">Alerts of the 6 days before</h3>
        {earlier.length === 0 && <p className="muted">No alerts in the 6 days before {pretty(asOf)}.</p>}
        {earlier.map((e) => (
          <div key={e.date}>
            <h4 className="an-daystamp">{pretty(e.date)}</h4>
            {e.alerts.map((a, i) => (
              <AlertCard key={i} a={a} farm={farm} returnTo={returnTo} compact verdict={verdicts.get(a.key)} />
            ))}
          </div>
        ))}
        <p className="muted an-foot">
          Left out on purpose: anything marked reviewed, a production drop or zero-feed day while a flock is moulting (inferred from the data — nothing records moults yet), and a flock that left with a bird-movement record.
          {ctx.weatherByDate.size === 0 ? " Weather is not available yet, so there are no heat or cold warnings." : ""}
        </p>
      </details>
    </>
  );
}
