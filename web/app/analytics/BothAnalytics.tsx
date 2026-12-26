// V24 Section 4: Analytics with the switch on "Both", answer first. 1 each farm's verdict side by side and which farm to look at
// first, 2 one Needs-you list with the farm on each item, 3 a fair per-bird comparison (and when it is not fair), 4 money and
// stock of both, 5 the four 14-day charts with a line per farm, 6 against the period before. Every number is worked out for each
// farm by the builders of its own screen (buildBoard, periodBoard); nothing is merged first. Read-only: no button here saves
// anything (an item's button only switches to its farm).
import Link from "next/link";
import { BothFarmsTable, BothIntro } from "@/components/BothFarms";
import { commonLatest, figuresFor, loadBothFarms, totalOf } from "@/lib/bothFarms";
import { compare, customRange, isIsoDate, rangeLabel, rangeOf, shiftRange, type PeriodKind, type PeriodRange } from "@/lib/analytics/period";
import { loadPeriodExtras } from "@/lib/analytics/periodLoad";
import { buildBoard, missingInputs, openFlags, rateWindow } from "@/lib/analytics/board";
import { periodBoard } from "@/lib/analytics/periodBoard";
import { bothTrends, combinedNeeds, fairCompare, firstLook, mainAge, sevenDays, type Side, type Tagged } from "@/lib/analytics/bothBoard";
import { listRates } from "@/lib/rates/store";
import { loadFlagReview } from "@/lib/flagReview";
import { todayIST } from "@/lib/weather/openMeteo";
import { dmy } from "@/lib/format";
import { NeedsBlock, needAnchor } from "@/components/board/Blocks";
import { BeforeBlock, BothMoneyBlock, BothTrendsBlock, CompareBlock, SidesBlock } from "@/components/board/Both";

type Sp = { date?: string; view?: string; p?: string; from?: string | string[]; to?: string | string[] };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const VIEWS: { key: string; label: string }[] = [
  { key: "day", label: "Day" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "year", label: "Year" },
  { key: "custom", label: "Dates" },
];
const noFlags = { days: [], otherOpen: { unresolved: 0, ledgerIssues: 0 } };

export async function BothAnalytics({ sp }: { sp: Sp }) {
  const [data, rateRows] = await Promise.all([loadBothFarms(), listRates(400)]);
  const [extrasAll, flagsAll] = await Promise.all([
    Promise.all(data.map((d) => loadPeriodExtras(d.farm))),
    Promise.all(data.map((d) => loadFlagReview(d.farm).catch(() => noFlags))), // a slow read never stops the board
  ]);
  const rates = rateRows.map((r) => ({ date: r.date, rate: r.bafta }));
  const today = todayIST();
  const latestDay = commonLatest(data);
  const latest = data.map((d) => ({ farm: d.farm, date: d.latest }));
  const view = sp.view === "week" || sp.view === "month" || sp.view === "year" || sp.view === "custom" ? sp.view : "day";
  if (!latestDay) {
    return (
      <>
        <h1>Analytics: both farms</h1>
        <BothIntro day={null} latest={latest} short />
        <p className="card muted">Neither farm has figures yet.</p>
      </>
    );
  }
  let range: PeriodRange;
  const notes: string[] = [];
  let prev: string | null = null;
  let next: string | null = null;
  if (view === "day") {
    const d = isIsoDate(sp.date) && sp.date <= latestDay ? sp.date : latestDay;
    range = { kind: "custom", from: d, to: d, days: 1, label: rangeLabel(d, d) };
    prev = `/analytics?date=${shiftDay(d, -1)}`;
    if (d < latestDay) next = `/analytics?date=${shiftDay(d, 1)}`;
  } else if (view === "custom") {
    const f = one(sp.from);
    const t = one(sp.to);
    const c = customRange(isIsoDate(f) ? f : shiftDay(latestDay, -6), isIsoDate(t) ? t : latestDay, { today });
    range = c.range;
    notes.push(...c.notes);
    prev = `/analytics?view=custom&from=${shiftRange(range, -1).from}&to=${shiftRange(range, -1).to}`;
    if (shiftRange(range, 1).from <= latestDay) next = `/analytics?view=custom&from=${shiftRange(range, 1).from}&to=${shiftRange(range, 1).to}`;
  } else {
    const kind = view as PeriodKind;
    const p = sp.p ?? "";
    const anchor = /^\d{4}(-\d{2}(-\d{2})?)?$/.test(p) ? (p.length === 4 ? `${p}-01-01` : p.length === 7 ? `${p}-01` : p) : latestDay;
    range = rangeOf(kind, isIsoDate(anchor) ? anchor : latestDay);
    const before = shiftRange(range, -1);
    const after = shiftRange(range, 1);
    prev = `/analytics?view=${kind}&p=${before.from}`;
    if (after.from <= latestDay) next = `/analytics?view=${kind}&p=${after.from}`;
  }

  // each farm on its own, by its own screen's builders
  const sides: Side[] = data.map((d, i) => {
    const extras = extrasAll[i];
    const more = { rates, today, flags: openFlags(flagsAll[i]) };
    if (view === "day") {
      const day = range.from;
      if (!d.ctx.dates.includes(day)) return { farm: d.farm, ctx: d.ctx, extras, asOf: null, verdict: null, groups: [], needs: [], stocks: [], main: null, all: null, allPrev: null, mainAge: null };
      const board = buildBoard(d.ctx, extras, d.cost, day, { ...more, missing: missingInputs(d.cost, rates, day) });
      const seven = sevenDays(d.ctx, d.cost, extras, day);
      return { farm: d.farm, ctx: d.ctx, extras, asOf: day, verdict: board.verdict, groups: board.groups, needs: board.needs, stocks: board.money.stocks, ...seven, mainAge: mainAge(board) };
    }
    const pb = periodBoard(d.ctx, extras, d.cost, range, { ...more, missing: pb0Missing(d.cost, rates, d.ctx.dates, range) });
    return { farm: d.farm, ctx: d.ctx, extras, asOf: pb.lastDate, verdict: pb.lastDate ? pb.verdict : null, groups: pb.groups, needs: pb.needs, stocks: pb.money.stocks, main: pb.groups.find((g) => g.segment === "main")?.now ?? null, all: pb.all, allPrev: pb.allPrev, mainAge: mainAge(pb.board) };
  });
  const first = firstLook(sides);
  const needs = combinedNeeds(sides);
  const cmp = fairCompare(sides);
  const end = view === "day" ? range.from : sides.map((s) => s.asOf).filter((x): x is string => !!x).sort()[0] ?? latestDay;
  const trends = bothTrends(sides, rates, end);
  const figs = data.map((d) => figuresFor(d, range.from, range.to));
  const rate = rateWindow(rates, end, view === "day" ? 7 : Math.max(7, range.days));
  const anchor = view === "day" ? range.from : latestDay;
  const isLatest = view === "day" ? range.from === latestDay : end === latestDay;
  const when = (s: Side) => (view === "day" ? (s.asOf === latestDay ? "today" : `on ${dmy(s.asOf!).slice(0, 6)}`) : range.label);
  const beforeWords = view === "day" ? "the 7 days before" : range.kind === "week" ? "the week before" : range.kind === "month" ? "the month before" : range.kind === "year" ? "the year before" : "the same number of days before";
  const changes = sides.map((s) => (s.all ? compare(s.all, s.allPrev) : []));
  const sideOf = new Map(sides.map((s) => [s.farm, s]));

  return (
    <>
      <h1>Analytics: both farms</h1>
      <BothIntro day={null} latest={latest} short />
      <nav className="pv-switch" aria-label="Analytics view">
        {VIEWS.map((v) => (
          <a key={v.key} href={v.key === "day" ? `/analytics?date=${anchor}` : v.key === "custom" ? "/analytics?view=custom" : `/analytics?view=${v.key}&p=${anchor}`} className={view === v.key ? "on" : ""} aria-current={view === v.key ? "page" : undefined}>
            {v.label}
          </a>
        ))}
      </nav>
      {view === "custom" && (
        <form method="get" action="/analytics" className="card both-range">
          <input type="hidden" name="view" value="custom" />
          <label className="field">From <input type="date" name="from" defaultValue={range.from} /></label>
          <label className="field">To <input type="date" name="to" defaultValue={range.to} /></label>
          <button type="submit">Show</button>
        </form>
      )}
      <p className="actions-bar pv-nav">
        {prev ? <Link href={prev} className="btn btn-secondary" aria-label="Earlier">← Earlier</Link> : null}
        <b className="an-tiny">{view === "day" ? dmy(range.from) : `${range.label}${range.kind === "custom" ? "" : ` (${dmy(range.from)} to ${dmy(range.to)})`}`}</b>
        {next ? <Link href={next} className="btn btn-secondary" aria-label="Later">Later →</Link> : null}
      </p>
      <p className="an-tiny"><Link href="/analytics/help">How to read this page →</Link></p>
      {notes.map((n, i) => <p key={i} className="muted an-tiny">{n}</p>)}

      {/* 1. each farm's answer, and which to look at first */}
      <SidesBlock sides={sides} first={first} when={when} span={view === "day" ? undefined : range.kind === "custom" ? "these days" : range.from <= today && range.to >= today ? `this ${range.kind} so far` : `in ${range.label}`} />
      {/* 2. one list for both farms */}
      <NeedsBlock
        items={needs}
        returnTo="/analytics"
        readOnly
        farmOf={(n) => (n as Tagged).farm}
        openOn={(n) => { const f = (n as Tagged).farm; const s = sideOf.get(f); return { farm: f, back: `/analytics?date=${s?.asOf ?? end}#${needAnchor(n)}` }; }}
        when={isLatest ? "today" : `on ${dmy(end).slice(0, 6)}`}
        heading={view === "day" ? "Needs you, both farms" : <>Needs you, both farms <span className="muted an-tiny">as of each farm&apos;s last day in {range.label}</span></>}
      />
      {/* 3. a fair comparison */}
      <CompareBlock sides={sides} rows={cmp.rows} notes={cmp.notes} caption={view === "day" ? `The 7 days to ${dmy(range.from).slice(0, 6)}.` : `${range.label}.`} />
      {/* 4. money and stock */}
      <BothMoneyBlock sides={sides} rate={rate ?? null}>
        <BothFarmsTable
          caption={view === "day" ? dmy(range.from) : `${range.label}${range.kind === "custom" ? "" : ` (${dmy(range.from)} to ${dmy(range.to)})`}`}
          figures={figs}
          total={totalOf(figs)}
          notes={[...(view === "day" ? ["Birds: the count at the end of the day. Revenue is the eggs sold that day, not laid."] : ["Birds: on the last day of the period with figures. Costs: the farm's monthly costs for the days so far."]), "Profit is an estimate; a cost not entered leaves it blank, never 0."]}
        />
      </BothMoneyBlock>
      {/* 5. the last 14 days */}
      <BothTrendsBlock sides={sides} t={trends} />
      {/* 6. against the period before */}
      <BeforeBlock sides={sides} changes={changes} words={beforeWords} />
      <p className="muted an-tiny">Each farm&apos;s flocks, month table and the rest are on its own Analytics: choose Yash farm or Anil farm at the top.</p>
    </>
  );
}

/** For a period: what is not entered on its last day with figures (the same list as the farm's own board). */
function pb0Missing(cost: Parameters<typeof missingInputs>[0], rates: Parameters<typeof missingInputs>[1], dates: readonly string[], range: PeriodRange) {
  const last = [...dates].filter((d) => d >= range.from && d <= range.to).pop();
  return last ? missingInputs(cost, rates, last) : [];
}

function shiftDay(d: string, n: number): string {
  return new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
}
