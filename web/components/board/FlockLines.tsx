// The detail lines of one flock (moved unchanged from the Analytics page in V24, where they were on the flock card; they are
// now the folded part of the flock's row): feed on the day and over 7 days, eggs per kg, hen-housed, FCR.
import type { FlockCard } from "@/lib/analytics/engine";
import type { FeedEff } from "@/lib/analytics/feedEfficiency";
import type { flockHenHoused } from "@/lib/analytics/henHoused";
import type { FcrResult } from "@/lib/analytics/fcr";
import { n0, n1 } from "@/lib/format";

const n2 = (x: number) => x.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** V16: a flock's feed on the board day and over its last 7 rows, each with its period in the words. */
export function FlockFeedLines({ f }: { f: FlockCard["feed"] }) {
  if (f.week.daysRecorded === 0) return <div className="muted an-tiny">Feed: not recorded for this flock (the register has no feed figure on these days).</div>;
  return (
    <div className="muted an-tiny an-feedlines">
      <div>Feed today: {f.day.recorded ? <><b>{n0(f.day.bags)}</b> bags{f.day.gPerBird != null ? ` · ${n0(f.day.gPerBird)} g/bird` : ""}</> : "feed not recorded"}</div>
      <div>Feed, last 7 days: {n1(f.week.bagsPerDay)} bags a day on average · {f.week.gPerBird != null ? `${n0(f.week.gPerBird)} g/bird a day` : "–"}{f.week.daysRecorded < f.week.days ? ` (feed on ${f.week.daysRecorded} of ${f.week.days} days)` : ""}</div>
    </div>
  );
}

/** V17: a flock's eggs per kg of feed on the board day and over its last 7 rows, each labelled. */
export function FlockEffLine({ e }: { e: { day: FeedEff; week: FeedEff } }) {
  if (e.week.eggsPerKg == null) return <div className="muted an-tiny">Eggs per kg feed: feed not recorded for this flock on these days.</div>;
  return (
    <div className="muted an-tiny">
      Eggs per kg feed: today {e.day.eggsPerKg != null ? <b>{n2(e.day.eggsPerKg)}</b> : "feed not recorded"} · last 7 days {n2(e.week.eggsPerKg)}
      {e.week.daysWithFeed < e.week.days ? ` (${e.week.daysWithFeed} of ${e.week.days} days with feed)` : ""}
    </div>
  );
}

/** V17: a flock's hen-housed figures: since housing (eggs per hen housed, the book beside it when the number is real) and the last 7 days. */
export function FlockHHLine({ h }: { h: ReturnType<typeof flockHenHoused> }) {
  if (!h) return null;
  const s = h.since;
  const real = s.housed.source !== "standin";
  return (
    <div className="muted an-tiny">
      Hen-housed: <b>{n1(s.perHen)}</b> eggs per hen housed since {s.from.slice(8, 10).replace(/^0/, "")} {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(s.from.slice(5, 7)) - 1]}
      {real && s.book.perHen != null ? ` (book ${n1(s.book.perHen)})` : ""}
      {h.last7?.hhPct != null ? ` · last 7 days ${n1(h.last7.hhPct)}% of hens housed${h.last7.book.hhPct != null ? ` (book ${n1(h.last7.book.hhPct)})` : ""}` : ""}
      {real ? ` · ${n0(s.housed.count)} housed` : " · stand-in: the 2 Jul count, the number housed is not known"}
    </div>
  );
}

/** V18: a flock's FCR (estimated from the standard egg weight unless weighed) on the board day and over its last 7 rows. */
export function FlockFcrLine({ f }: { f: { day: FcrResult; week: FcrResult } }) {
  const w = f.week;
  if (w.fcr == null) return <div className="muted an-tiny">FCR: {w.why ?? "not available"}{w.feedPerEggG != null ? ` · feed ${n1(w.feedPerEggG)} g per egg (last 7 days)` : ""}</div>;
  return (
    <div className="muted an-tiny">
      FCR ({w.weight.actualRows ? "with weighed eggs" : "est. from standard egg weight"}): today {f.day.fcr != null ? <b>{n2(f.day.fcr)}</b> : (f.day.why?.startsWith("feed not recorded") ? "feed not recorded" : "–")} · last 7 days {n2(w.fcr)}
      {w.standardFcr != null ? ` (book ${n2(w.standardFcr)})` : ""} · feed {n1(w.feedPerEggG ?? 0)} g per egg
    </div>
  );
}
