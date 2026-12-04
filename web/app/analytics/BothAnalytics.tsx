// V22 A4: Analytics with the switch on "Both": a day, a week, a month, a year or any range, each farm side by side with
// the total. Read-only; the charts, flock cards and alerts are on each farm's own Analytics.
import Link from "next/link";
import { BothFarmsTable, BothIntro } from "@/components/BothFarms";
import { commonLatest, figuresFor, loadBothFarms, totalOf } from "@/lib/bothFarms";
import { customRange, isIsoDate, rangeLabel, rangeOf, shiftRange, type PeriodKind, type PeriodRange } from "@/lib/analytics/period";
import { todayIST } from "@/lib/weather/openMeteo";
import { dmy } from "@/lib/format";

type Sp = { date?: string; view?: string; p?: string; from?: string | string[]; to?: string | string[] };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const VIEWS: { key: string; label: string }[] = [
  { key: "day", label: "Day" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "year", label: "Year" },
  { key: "custom", label: "Dates" },
];

export async function BothAnalytics({ sp }: { sp: Sp }) {
  const data = await loadBothFarms();
  const latestDay = commonLatest(data);
  const latest = data.map((d) => ({ farm: d.farm, date: d.latest }));
  const view = sp.view === "week" || sp.view === "month" || sp.view === "year" || sp.view === "custom" ? sp.view : "day";
  if (!latestDay) {
    return (
      <>
        <h1>Analytics: both farms</h1>
        <BothIntro day={null} latest={latest} />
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
    const c = customRange(isIsoDate(f) ? f : shiftDay(latestDay, -6), isIsoDate(t) ? t : latestDay, { today: todayIST() });
    range = c.range;
    notes.push(...c.notes);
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
  const figs = data.map((d) => figuresFor(d, range.from, range.to));
  const anchor = view === "day" ? range.from : latestDay;
  return (
    <>
      <h1>Analytics: both farms</h1>
      <BothIntro day={null} latest={latest} />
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
        {next ? <Link href={next} className="btn btn-secondary" aria-label="Later">Later →</Link> : null}
      </p>
      <BothFarmsTable
        caption={view === "day" ? dmy(range.from) : `${range.label}${range.kind === "custom" ? "" : ` (${dmy(range.from)} to ${dmy(range.to)})`}`}
        figures={figs}
        total={totalOf(figs)}
        notes={[...notes, view === "day" ? "Birds: the count at the end of the day." : "Birds: on the last day of the period with figures. Costs: the farm's monthly costs for the days so far."]}
      />
      <p className="muted an-tiny">Each farm&apos;s charts, flock cards and alerts are on its own Analytics: choose Yash farm or Anil farm at the top.</p>
    </>
  );
}

function shiftDay(d: string, n: number): string {
  return new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
}
