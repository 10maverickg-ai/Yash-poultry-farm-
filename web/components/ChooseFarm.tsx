// V22: shown instead of a screen that works on one farm at a time while the switch is on "Both".
// "Both" only shows totals (Today, Analytics, Records); anything that saves needs one farm.
import { chooseFarm } from "@/app/farm-actions";
import { CHOOSE_FARM_FIRST, FARM_CODES, FARMS } from "@/lib/farm";

export function ChooseFarm({ title, back, what }: { title: string; back: string; what?: string }) {
  return (
    <>
      <h1>{title}</h1>
      <section className="card stack choose-farm" role="status">
        <p style={{ margin: 0 }}>
          <b>{CHOOSE_FARM_FIRST}.</b> {what ?? "This screen works on one farm at a time."} &ldquo;Both&rdquo; only shows the two farms&apos; totals side by side, on Today, Analytics and Records.
        </p>
        <form action={chooseFarm} className="choose-farm-buttons">
          <input type="hidden" name="back" value={back} />
          {FARM_CODES.map((c) => (
            <button key={c} type="submit" name="farm" value={c} style={{ background: FARMS[c].colour, borderColor: FARMS[c].colour }}>
              {FARMS[c].short}
            </button>
          ))}
        </form>
      </section>
    </>
  );
}

/** For a part of a screen that saves (a form under a read-only "Both" view). */
export function ChooseFarmNote({ what }: { what: string }) {
  return (
    <p className="flag-banner" style={{ margin: 0 }}>
      <b>{CHOOSE_FARM_FIRST}</b> to {what}.
    </p>
  );
}
