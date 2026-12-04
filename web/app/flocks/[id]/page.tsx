import { SavedBanner } from "@/components/SavedBanner";
import { getFarm } from "@/lib/farmRequest";
import { FarmTag } from "@/components/FarmTag";
import { ChooseFarm } from "@/components/ChooseFarm";
import { notFound } from "next/navigation";
import { isPlaceholderDate } from "@/lib/ageWeeks";
import { getFlock, getLabelHistory, listSheds } from "@/lib/flocks";
import { FlockEditForm } from "@/components/FlockEditForm";
import { StageTransitionForm } from "@/components/StageTransitionForm";
import { DepleteFlockForm } from "@/components/DepleteFlockForm";
import { CorrectStageForm } from "@/components/CorrectStageForm";
import Link from "next/link";
import { weeksSince } from "@/lib/ageWeeks";
import { getStageHistory, getFlockMovements, sameLabelFlocks } from "@/lib/flocklife/load";
import { addStageEvent } from "../life-actions";
import { loadEngineInput } from "@/lib/analytics/load";
import { buildFarmCtx } from "@/lib/analytics/ctx";
import { flockCards, lastDayOfData } from "@/lib/analytics/engine";
import { flockHenHoused } from "@/lib/analytics/henHoused";
import { dmy as dmyHH } from "@/lib/format";
import { chip } from "@/lib/analytics/chips";
import { TargetLines } from "@/components/TargetLines";
import { FlockMedicinesCard } from "@/components/FlockMedicinesCard";
import { loadFlockMedicines } from "@/lib/medicines/boosterStore";
import { todayIST } from "@/lib/weather/openMeteo";
import { ShareMenu } from "@/components/ShareMenu";
import { shareQuery } from "@/lib/export/shareOptions";
import { addDays } from "@/lib/analytics/engine";
import { loadFeedPricing } from "@/lib/costs/formulaLoad";
import { feedPriceFor, nextFormulationFor } from "@/lib/costs/feedPrice";
import { FeedPriceLine } from "@/components/FeedPriceLine";

export const dynamic = "force-dynamic";

export default async function FlockDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const farm = await getFarm();
  if (!farm) return <ChooseFarm title="Flock" back="/flocks" />;
  const sp = await searchParams;
  const { id } = await params;
  const flock = await getFlock(farm, id);
  if (!flock) notFound();
  const [history, sheds, stageEvents, movements, sameLabel] = await Promise.all([getLabelHistory(id), listSheds(farm), getStageHistory(id), getFlockMovements(id), sameLabelFlocks(farm, id, flock.display_label)]);
  let card: ReturnType<typeof flockCards>[number] | null = null;
  let hh: ReturnType<typeof flockHenHoused> = null;
  let shareTo: string | null = null; // V18: the flock's last day with data (its share file covers the 7 days up to it)
  try {
    const { ctx } = buildFarmCtx(await loadEngineInput(farm));
    card = flockCards(ctx, lastDayOfData(ctx)).find((c) => c.flockId === id) ?? null;
    hh = flockHenHoused(ctx, id, lastDayOfData(ctx)); // V17: hen-housed, the breeder's definition
    const own = ctx.byFlock.get(id) ?? [];
    shareTo = own.length ? own[own.length - 1].date : null;
  } catch {
    card = null; // the targets box is extra information; never block the flock page
  }
  const medView = await loadFlockMedicines(farm, todayIST(), id).then((r) => r.views[0] ?? null).catch(() => null); // extra information; never blocks the flock page
  // V19 B2: the feed this flock eats today and its price (the formula for its shed, else the farm default)
  const pricing = await loadFeedPricing(farm).catch(() => null);
  const feedPrice = pricing ? feedPriceFor(pricing.settings, pricing.formulations, flock.display_label, todayIST()) : null;
  const feedNext = pricing ? nextFormulationFor(pricing.formulations, flock.display_label, todayIST()) : null;
  const placeholder = isPlaceholderDate(flock.placement_date, flock.placement_date_confirmed);
  const ageWeeks = flock.placement_date && !placeholder ? weeksSince(flock.placement_date) : null;
  const TYPE: Record<string, string> = { transfer_out: "moved out", transfer_in: "moved in", sale: "sold", cull: "culled", unexplained_out: "left (destination not known)", unexplained_in: "arrived (source not known)", count_adjustment: "count adjusted" };

  return (
    <>
      <h1>
        Flock {flock.display_label}{flock.current_shed ? ` · shed ${flock.current_shed}` : ""} <FarmTag farm={farm} />{" "}
        <span className={`badge badge-${flock.status}`}>{flock.status}</span>
      </h1>

      <p className="flock-compare"><Link href={`/analytics/compare?a=${encodeURIComponent(flock.display_label)}`} className="btn btn-secondary">Compare this flock with another</Link> <Link href={`/analytics?view=custom&f=${encodeURIComponent(flock.display_label)}`} className="btn btn-secondary">This flock over any dates</Link></p>
      {feedPrice && <FeedPriceLine price={feedPrice} next={feedNext} link />}
      {shareTo && <ShareMenu query={shareQuery({ view: "flock", from: addDays(shareTo, -6), to: shareTo, flocks: [flock.display_label] })} what={`${flock.display_label}, the 7 days to ${dmyHH(shareTo)}: its own eggs, feed, deaths and alerts (sales and costs are kept for the whole farm).`} />}
      {sp.saved && <SavedBanner farm={farm}>{sp.saved}</SavedBanner>}
      {sp.error && <div className="error-banner">{sp.error}</div>}
      {placeholder && (
        <div className="flag-banner">
          The placement date {flock.placement_date?.toString().slice(0, 10)} is a placeholder, so this flock&apos;s age is unknown and the standard check is off. Enter the real date below and tick “This is the real date”.
        </div>
      )}
      {ageWeeks != null && (
        <p className="muted">
          Age {ageWeeks} weeks{flock.placement_is_chick_date ? ` (placed as day-old chicks; lay starts about week 18)` : ""}.
          {flock.placement_date_confirmed !== true ? " Date not marked as confirmed." : ""}
        </p>
      )}

      {card && (
        <section className="card" aria-labelledby="fl-targets-h">
          <h2 id="fl-targets-h" style={{ marginTop: 0 }}>Laying against the targets</h2>
          <p style={{ margin: "0 0 0.3rem" }}>
            <span className={`an-pill an-pill-${chip(card).css}`}><span aria-hidden="true">{chip(card).icon}</span> {chip(card).label}</span>
          </p>
          <TargetLines c={card} />
          <p className="muted an-tiny">{card.statusNote}</p>
          <p className="an-tiny"><Link href="/analytics/targets">How is this learned? →</Link></p>
        </section>
      )}

      {hh && (
        <section className="card" aria-labelledby="fl-hh-h">
          <h2 id="fl-hh-h" style={{ marginTop: 0 }}>Hen-housed (breeder&apos;s definition)</h2>
          <p style={{ margin: "0 0 0.4rem" }}>
            <b>{hh.since.perHen.toFixed(1)}</b> eggs per hen housed from {dmyHH(hh.since.from)} to {dmyHH(hh.since.to)} ({hh.since.days} days)
            {hh.since.book.perHen != null ? <>; the breeder&apos;s book for the same weeks of age: <b>{hh.since.book.perHen.toFixed(1)}</b></> : ""}.
          </p>
          {hh.last7?.hhPct != null && (
            <p style={{ margin: "0 0 0.4rem" }}>
              Last 7 days: <b>{hh.last7.hhPct.toFixed(1)}%</b> of hens housed laid each day{hh.last7.book.hhPct != null ? ` (book ${hh.last7.book.hhPct.toFixed(1)}%)` : ""}; hen-day % for the same days {hh.last7.hdPct != null ? `${hh.last7.hdPct.toFixed(1)}%` : "–"} (eggs ÷ birds alive). The gap is what deaths, culls and sales cost.
            </p>
          )}
          <p className="muted an-tiny" style={{ margin: 0 }}>
            Hens housed: {hh.since.housed.note}.{hh.since.movedDays > 0 ? ` Birds moved in or out after that change the number from the day they moved (${hh.since.movedDays} of ${hh.since.days} days); deaths, culls and sales do not.` : " Deaths, culls and sales do not change the number housed."}
            {hh.since.housed.source === "standin" ? " The book is not shown because the eggs before that day are not in the app. Send the real number housed and the date, and it will be used." : hh.since.book.why ? ` ${hh.since.book.why}.` : ""}
          </p>
        </section>
      )}

      <FlockEditForm
        flockId={id}
        shedCodes={sheds.map((s) => s.shed_code)}
        flock={{
          display_label: flock.display_label,
          breed: flock.breed,
          placement_date: flock.placement_date,
          source_hatchery: flock.source_hatchery,
          hatchery_bill_photo_url: flock.hatchery_bill_photo_url,
          initial_chick_count: flock.initial_chick_count,
          current_bird_count: flock.current_bird_count,
          current_shed: flock.current_shed,
          notes: flock.notes,
          placement_is_chick_date: flock.placement_is_chick_date,
          placement_date_confirmed: flock.placement_date_confirmed,
        }}
      />

      {flock.status === "active" && (
        <StageTransitionForm
          flockId={id}
          currentStage={flock.current_stage}
          transitions={Object.entries(flock.stage_transition_dates ?? {})}
        />
      )}

      {flock.status === "active" && (
        <CorrectStageForm flockId={id} currentStage={flock.current_stage} />
      )}

      {flock.status === "active" && <DepleteFlockForm flockId={id} />}

      <h2>Medicines and vaccines</h2>
      {medView ? <FlockMedicinesCard flock={medView.flock} cells={medView.cells} given={medView.given} today={todayIST()} link={false} boosters={false} /> : <p className="card muted">This flock has left the farm; its medicines are under <Link href="/medicines/older">Older medicine tools</Link>.</p>}
      <p className="muted an-tiny"><Link href="/medicines/booster">Booster / top dressing given →</Link> · <Link href="/medicines/flocks">All flocks (older tools) →</Link></p>

      <h2>Lifecycle</h2>
      <div className="card stack">
        <p className="muted" style={{ margin: 0 }}>
          Chick → grower → pre-lay → layer → moulting → sold / depleted. Current stage: <b>{flock.current_stage ?? "not set"}</b>
          {" "}· <Link href="/flocks/moulting">Moulting</Link> · <Link href="/flocks/batches">Chick batches</Link>
        </p>
        {stageEvents.length > 0 && (
          <ul className="an-list">
            {stageEvents.map((e) => (<li key={e.id}><b>{e.stage.replace("_", "-")}</b> from {e.from}{e.to ? ` to ${e.to}` : " (now)"}{e.note ? <span className="muted"> — {e.note}</span> : null}</li>))}
          </ul>
        )}
        <form action={addStageEvent.bind(null, id)} className="stack">
          <div className="row2">
            <label className="field"><span>New stage</span>
              <select name="stage" defaultValue="">
                <option value="" disabled>Choose…</option>
                <option value="chick">Chick</option><option value="grower">Grower</option><option value="pre_lay">Pre-lay</option>
                <option value="layer">Layer</option><option value="moulting">Moulting</option><option value="sold">Sold</option><option value="depleted">Depleted</option>
              </select>
            </label>
            <label className="field"><span>From</span><input type="date" name="from_date" /></label>
          </div>
          <label className="field"><span>Note</span><input type="text" name="note" /></label>
          <button type="submit" className="btn-secondary">Add stage change</button>
        </form>
      </div>

      <h2>Bird movements</h2>
      {movements.length === 0 ? (
        <p className="card muted">No bird movements recorded for this flock.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Birds</th><th>What</th><th>Who / price</th><th>Reason</th></tr></thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id}>
                  <td>{m.date}</td>
                  <td>{m.change > 0 ? "+" : "−"}{Math.abs(m.change).toLocaleString("en-IN")}</td>
                  <td>{TYPE[m.type] ?? m.type}</td>
                  <td>{[m.counterpart, m.buyer, m.price != null ? `₹${m.price}/bird` : null].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="muted">{m.reason ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {sameLabel.length > 0 && (
        <p className="card muted">
          The label {flock.display_label} has also been used by {sameLabel.length} other flock{sameLabel.length === 1 ? "" : "s"}:{" "}
          {sameLabel.map((o) => (<span key={o.id + o.from}><Link href={`/flocks/${o.id}`}>{o.name}</Link> ({o.from}{o.to ? ` to ${o.to}` : ""}) </span>))}
          — each is a separate flock with its own history.
        </p>
      )}

      <h2>Label history</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Label</th>
              <th>From</th>
              <th>To</th>
            </tr>
          </thead>
          <tbody>
            {history.map((h) => (
              <tr key={h.id}>
                <td>{h.display_label}</td>
                <td>{h.effective_from}</td>
                <td>{h.effective_to ?? "current"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
