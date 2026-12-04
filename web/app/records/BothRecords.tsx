// V22 A4: Records with the switch on "Both": this month so far side by side with the total, and the last 14 days of
// eggs and deaths for each farm. Read-only; each farm's register rows are on its own Records.
import { BothFarmsTable, BothIntro } from "@/components/BothFarms";
import { commonLatest, figuresFor, loadBothFarms, totalOf } from "@/lib/bothFarms";
import { dayTotals } from "@/lib/analytics/engine";
import { FARMS } from "@/lib/farm";
import { dmy, n0 } from "@/lib/format";

export async function BothRecords() {
  const data = await loadBothFarms();
  const day = commonLatest(data);
  const latest = data.map((d) => ({ farm: d.farm, date: d.latest }));
  const allDates = [...new Set(data.flatMap((d) => d.ctx.dates))].sort().reverse().slice(0, 14);
  const month = day ? data.map((d) => figuresFor(d, `${day.slice(0, 7)}-01`, day)) : [];
  const per = (date: string) => data.map((d) => dayTotals(d.ctx, date));
  const sum = (xs: (number | null)[]) => (xs.every((x) => x != null) ? xs.reduce((s: number, x) => s + (x as number), 0) : null);
  const table = (title: string, pick: (t: NonNullable<ReturnType<typeof dayTotals>>) => number) => (
    <section className="card">
      <h3 className="both-caption">{title}</h3>
      {/* V23 A1: a narrow four-column list (day, the two farms, total) sized by its content; it scrolls sideways rather than overlap */}
      <div className="both-days-wrap">
      <table className="no-stack both-days">
        <caption className="sr-only">{title}</caption>
        <thead>
          <tr>
            <th scope="col" style={{ textAlign: "left" }}>Day</th>
            {data.map((d) => <th key={d.farm} scope="col" style={{ color: FARMS[d.farm].colour }}>{FARMS[d.farm].short}</th>)}
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {allDates.map((date) => {
            const vals = per(date).map((t) => (t ? pick(t) : null));
            return (
              <tr key={date}>
                <th scope="row">{dmy(date)}</th>
                {vals.map((v, i) => <td key={data[i].farm} className="num">{v == null ? "no figures" : n0(v)}</td>)}
                <td className="num" style={{ fontWeight: 700 }}>{sum(vals) == null ? "–" : n0(sum(vals))}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </section>
  );
  return (
    <>
      <h1>Records: both farms</h1>
      <BothIntro day={day} latest={latest} />
      {!allDates.length ? (
        <p className="card muted">Neither farm has figures yet.</p>
      ) : (
        <>
          {day && <BothFarmsTable caption={`This month so far (${dmy(`${day.slice(0, 7)}-01`)} to ${dmy(day)})`} figures={month} total={totalOf(month)} notes={["Birds: on the last day with figures."]} />}
          {table("Eggs per day", (t) => t.eggs)}
          {table("Deaths per day", (t) => t.mort)}
          <p className="muted an-tiny">A total is left blank (–) on a day one farm has no figures for. Each farm&apos;s register rows are on its own Records: choose Yash farm or Anil farm at the top.</p>
        </>
      )}
    </>
  );
}
