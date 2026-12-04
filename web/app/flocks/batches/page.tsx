import { SavedBanner } from "@/components/SavedBanner";
import { getFarm } from "@/lib/farmRequest";
import { ChooseFarm } from "@/components/ChooseFarm";
import Link from "next/link";
import { listBatches, chickDeathsByRow, listChicksFromOtherFarm, chickDeathRows, chickFeedByBatch, hasChickBatchColumn } from "@/lib/flocklife/load";
import { FARMS, YASH, farmShort, otherFarm } from "@/lib/farm";
import { chickRuns, deathsByBatch, noBatchRuns, chooseRuns, writtenAs, type ChickRun } from "@/lib/chickBatchRuns";
import { stocksWords } from "@/lib/feedStocks";
import { listFlocks } from "@/lib/flocks";
import { PHASES, phaseForAge, changeover, CHANGEOVER_STEPS } from "@/lib/flocklife/phases";
import { addBatch, updateBatch, linkChickRun, linkAllSuggested, unlinkChickRun } from "../life-actions";

export const dynamic = "force-dynamic";

const n0 = (x: number) => x.toLocaleString("en-IN");
// V22: the status "to_anil_farm" means "went to the other farm" (Anil farm seen from Yash farm, Yash farm seen from Anil farm)
const statusWords = (other: string): Record<string, string> => ({ in_chick_shed: "In the chick shed", moved_to_layer: "Moved to layer cages", to_anil_farm: `Went to ${other}`, mixed: `Split (${other} + top-up)` });

export const metadata = { title: "Chick batches" };

export default async function BatchesPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const farm = await getFarm();
  if (!farm) return <ChooseFarm title={metadata.title} back="/flocks/batches" />;
  const sp = await searchParams;
  const [batches, deaths, flocks, incoming, lineRows, feedByBatch, linkable] = await Promise.all([
    listBatches(farm), chickDeathsByRow(farm), listFlocks(farm), listChicksFromOtherFarm(farm), chickDeathRows(farm), chickFeedByBatch(farm), hasChickBatchColumn(),
  ]);
  // V22b: deaths by batch (linked rows), suggestions waiting for the owner, and lines with no batch card
  const runs = chickRuns(lineRows, batches.map((b) => ({ id: b.id, arrival: b.arrival, status: b.status, movedToLayer: b.movedToLayer })));
  const byBatch = new Map(deathsByBatch(runs, batches.map((b) => ({ id: b.id, arrival: b.arrival, status: b.status, movedToLayer: b.movedToLayer }))).map((d) => [d.batchId, d]));
  const suggested = runs.filter((r) => r.batchId == null && r.suggestedId != null);
  const noCard = noBatchRuns(runs);
  const choose = chooseRuns(runs);
  const linkedRuns = runs.filter((r) => r.batchId != null);
  const batchName = (id: number | null) => {
    const b = batches.find((x) => x.id === id);
    return b ? `the batch that arrived ${b.arrival}` : "a batch no longer listed";
  };
  const runJson = (r: ChickRun, b: number) => JSON.stringify({ p: r.position, l: r.label, f: r.from, t: r.to, n: r.hasNote, b });
  const runWords = (r: ChickRun) => `Row ${r.position} “${r.label}”${r.hasNote ? " (with a note)" : ""}, ${r.from === r.to ? r.from : `${r.from} to ${r.to}`}: ${n0(r.deaths)} death${r.deaths === 1 ? "" : "s"} on ${r.days} day${r.days === 1 ? "" : "s"}`;
  const hasStocks = FARMS[farm].feedStocks.length > 0;
  const other = farmShort(otherFarm(farm));
  const STATUS = statusWords(other);
  const yashHistory = farm === YASH; // the two Yash batches whose death rows are read by date below (history before V22)
  const today = new Date().toISOString().slice(0, 10);
  const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  const lastReg = deaths.byDay.length ? deaths.byDay[deaths.byDay.length - 1].date : null;

  // Row 4 "Chicks" from 19 Sept is the chick-shed batch that arrived 18 Sept; rows 1-3 are the older batch (left/right/third) and "Grower" from 19 Sept.
  const olderDeaths = deaths.rows.filter((r) => r.position <= 3 && r.label !== "Anil chicks").reduce((s, r) => s + r.deaths, 0);
  const row4 = deaths.rows.filter((r) => r.position === 4).reduce((s, r) => s + r.deaths, 0);

  return (
    <>
      <h1>Chick batches</h1>
      {incoming.length > 0 && (
        <div className="card stack">
          <h3 style={{ margin: 0 }}>Chicks from {other}</h3>
          <p className="muted an-tiny" style={{ margin: 0 }}>Written once, on {other}&apos;s batch, and shown here as arrivals: a move between the farms, not a loss and not a sale.</p>
          <ul className="an-list">
            {incoming.map((c) => (<li key={c.id}>{n0(c.count)} chicks of {other}&apos;s batch that arrived {c.arrival}</li>))}
          </ul>
        </div>
      )}
      {sp.saved && <SavedBanner farm={farm}>{sp.saved}</SavedBanner>}
      {sp.error && <div className="error-banner">{sp.error}</div>}

      {batches.map((b) => {
        const ageDays = days(b.arrival, b.status === "moved_to_layer" && b.movedToLayer ? b.movedToLayer : today);
        const ageWeeks = Math.floor(ageDays / 7);
        const phase = phaseForAge(ageWeeks);
        const co = b.status === "in_chick_shed" || b.status === "moved_to_layer" ? changeover(ageDays) : null;
        const isOlder = yashHistory && b.arrival === "2026-05-23";
        const isNewer = yashHistory && b.arrival === "2026-09-18";
        const dead = isOlder ? olderDeaths : isNewer ? row4 : null;
        const base = isOlder ? b.start + 737 : b.start - b.anil;
        const bd = byBatch.get(b.id);
        const feed = feedByBatch.find((x) => x.batchId === b.id);
        return (
          <div key={b.id} className="card stack">
            <h3 style={{ margin: 0 }}>
              Arrived {b.arrival} · {n0(b.start)} chicks <span className="badge badge-active">{STATUS[b.status] ?? b.status}</span>
            </h3>
            {b.note && <p style={{ margin: 0 }}>{b.note}</p>}
            <p className="muted" style={{ margin: 0 }}>
              {b.status === "mixed"
                ? `${n0(b.anil)} to ${other} · ${n0(b.start - b.anil)} filled a shortfall at ${farmShort(farm)}.`
                : `Age ${ageWeeks} weeks${b.status === "moved_to_layer" ? " when moved" : ""} · BV300 feed phase: ${phase.label} (${phase.note}).`}
            </p>
            {co && (
              <div className="flag-banner">
                Next feed ({co.to.label}) starts in {co.startsInDays} day{co.startsInDays === 1 ? "" : "s"}. Change over 10 days:{" "}
                {CHANGEOVER_STEPS.map((s) => `${s.days} ${s.mix}`).join(" · ")} <span className="muted">(day split assumed)</span>
              </div>
            )}
            {bd && bd.linkedRuns.length > 0 && (
              <p style={{ margin: 0 }}>
                Deaths (the register&apos;s rows linked to this batch): <b>{n0(bd.linked)}</b>
                {b.start - b.anil > 0 ? ` = ${((bd.linked / (b.start - b.anil)) * 100).toFixed(2)}% of ${n0(b.start - b.anil)}` : ""}. Written as {writtenAs(bd.linkedRuns)}.
              </p>
            )}
            {bd && bd.suggested > 0 && (
              <p className="muted" style={{ margin: 0 }}>
                {n0(bd.suggested)} more death{bd.suggested === 1 ? "" : "s"} look like this batch&apos;s (written as {writtenAs(bd.suggestedRuns)}); not counted until you confirm them below.
              </p>
            )}
            {hasStocks && (
              <p className="muted" style={{ margin: 0 }}>
                {feed && feed.bags != null
                  ? `Chick feed: ${n0(feed.bags)} bags used on ${feed.days} day${feed.days === 1 ? "" : "s"} (${stocksWords(feed.stocks)} stock, ${feed.from} to ${feed.to}), from the feed boxes linked to ${b.flockName ?? "this batch's flock"}.`
                  : "Chick feed: not linked. No Chick or Grower feed box is linked to a flock from this batch, so its feed is not shown (nothing is guessed from dates or names)."}
              </p>
            )}
            {dead != null && !(bd && bd.linkedRuns.length > 0) && (
              <p style={{ margin: 0 }}>
                Deaths recorded {isOlder ? "(rows 1–3 as written, since 12 Aug; the “Anil chicks” row is left out)" : "(row 4 “Chicks”, since 19 Sep)"}: <b>{n0(dead)}</b>
                {base > 0 ? ` = ${((dead / base) * 100).toFixed(2)}% of ${n0(base)}` : ""}.
                {isOlder ? " Deaths before 12 Aug are not in the database." : ""}
              </p>
            )}
            <form action={updateBatch.bind(null, b.id)} className="stack">
              <div className="row2">
                <label className="field"><span>Status</span>
                  <select name="status" defaultValue={b.status}>
                    {Object.entries(STATUS).map(([k, v]) => (<option key={k} value={k}>{v}</option>))}
                  </select>
                </label>
                <label className="field"><span>Moved to layer</span><input type="date" name="moved_to_layer_date" defaultValue={b.movedToLayer ?? ""} /></label>
              </div>
              <label className="field"><span>Became flock</span>
                <select name="resulting_flock_id" defaultValue={b.flockId ?? ""}>
                  <option value="">— not linked —</option>
                  {flocks.map((f) => (<option key={f.flock_internal_id} value={f.flock_internal_id}>{f.display_label}</option>))}
                </select>
              </label>
              <button type="submit" className="btn-secondary">Save</button>
            </form>
          </div>
        );
      })}

      <h2>Chick deaths by batch</h2>
      <p className="muted an-sub">
        A batch&apos;s deaths are written on a line whose name changes as the birds grow, and the same name can belong to another batch. So deaths are counted for a batch only when you link the line to it. The numbers are always the register&apos;s own; linking never changes them.
      </p>
      {!linkable && runs.length > 0 && (
        <div className="flag-banner">Linking needs database update 0055 (one new column). Until it is applied nothing is counted by batch; the suggestions below show where each line would go.</div>
      )}
      {runs.length === 0 && <p className="muted">No chick deaths are written for this farm yet.</p>}
      {linkedRuns.length > 0 && (
        <div className="card stack">
          <h3 style={{ margin: 0 }}>Linked</h3>
          <ul className="an-list">
            {linkedRuns.map((r) => (
              <li key={r.key}>
                {runWords(r)} → {batchName(r.batchId)}.{" "}
                <form action={unlinkChickRun} style={{ display: "inline" }}>
                  <input type="hidden" name="run" value={runJson(r, r.batchId!)} />
                  <button type="submit" className="btn-secondary btn-small">Unlink</button>
                </form>
              </li>
            ))}
          </ul>
        </div>
      )}
      {suggested.length > 0 && (
        <div className="card stack">
          <h3 style={{ margin: 0 }}>Waiting for you to confirm</h3>
          <p className="muted an-tiny" style={{ margin: 0 }}>Each line below is not counted for any batch yet. Check the batch and tap Link, or link them all at once.</p>
          <ul className="an-list">
            {suggested.map((r) => (
              <li key={r.key} className="stack">
                <span>{runWords(r)}. Suggested: <b>{batchName(r.suggestedId)}</b> ({r.why}).</span>
                <form action={linkChickRun} className="row2">
                  <input type="hidden" name="run" value={runJson(r, r.suggestedId!)} />
                  <label className="field"><span>Batch</span>
                    <select name="batch" defaultValue={String(r.suggestedId)}>
                      {batches.map((b) => (<option key={b.id} value={b.id}>Arrived {b.arrival} · {n0(b.start)} chicks</option>))}
                    </select>
                  </label>
                  <button type="submit" className="btn-secondary">Link</button>
                </form>
              </li>
            ))}
          </ul>
          {suggested.length > 1 && (
            <form action={linkAllSuggested}>
              {suggested.map((r) => (<input key={r.key} type="hidden" name="run" value={runJson(r, r.suggestedId!)} />))}
              <button type="submit">Link all {suggested.length} as suggested</button>
            </form>
          )}
        </div>
      )}
      {choose.length > 0 && (
        <div className="card stack">
          <h3 style={{ margin: 0 }}>Choose the batch</h3>
          <p className="muted an-tiny" style={{ margin: 0 }}>More than one batch could fit each line below, so the app does not pick one. Each is not counted for any batch until you choose its batch and tap Link.</p>
          <ul className="an-list">
            {choose.map((r) => (
              <li key={r.key} className="stack">
                <span>{runWords(r)} ({r.why}).</span>
                <form action={linkChickRun} className="row2">
                  <input type="hidden" name="run" value={runJson(r, 0)} />
                  <label className="field"><span>Batch</span>
                    <select name="batch" defaultValue="">
                      <option value="">— choose the batch —</option>
                      {[...batches].sort((a, b) => Number(r.candidates.includes(b.id)) - Number(r.candidates.includes(a.id))).map((b) => (
                        <option key={b.id} value={b.id}>Arrived {b.arrival} · {n0(b.start)} chicks{r.candidates.includes(b.id) ? "" : " (not in the shed then)"}</option>
                      ))}
                    </select>
                  </label>
                  <button type="submit" className="btn-secondary">Link</button>
                </form>
              </li>
            ))}
          </ul>
        </div>
      )}
      {noCard.length > 0 && (
        <div className="card stack">
          <h3 style={{ margin: 0 }}>Deaths with no batch card</h3>
          <p className="muted an-tiny" style={{ margin: 0 }}>These are in the farm&apos;s chick deaths but in no batch (for example an older batch that has no card). Nothing is wrong; link one only if it belongs to a batch above.</p>
          <ul className="an-list">
            {noCard.map((r) => (
              <li key={r.key} className="stack">
                <span>{runWords(r)} ({r.why}).</span>
                {batches.length > 0 && (
                  <form action={linkChickRun} className="row2">
                    <input type="hidden" name="run" value={runJson(r, 0)} />
                    <label className="field"><span>Batch</span>
                      <select name="batch" defaultValue="">
                        <option value="">— no batch card —</option>
                        {batches.map((b) => (<option key={b.id} value={b.id}>Arrived {b.arrival} · {n0(b.start)} chicks</option>))}
                      </select>
                    </label>
                    <button type="submit" className="btn-secondary">Link</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <h2>Chick shed deaths by row, as written</h2>
      <p className="muted an-sub">
        {yashHistory
          ? "Row 1 = left side, row 2 = right side (so a rise can be traced to one side). From 19 Sept the first three rows are written “Grower” and row 4 is “Chicks”. The third row before 27 Aug is “meaning not confirmed”."
          : "Each stretch of a line under the name written in the register (a new stretch starts when the name, the note or the link changes, or the line stops for more than 3 days). See Chick deaths by batch above for each batch's total."}
      </p>
      <div className="card an-scroll">
        <table className="an-table" style={{ minWidth: 0 }}>
          <thead><tr><th>Row</th><th>Written as</th><th>From</th><th>To</th><th className="num">Deaths</th></tr></thead>
          <tbody>
            {yashHistory
              ? deaths.rows.map((r, i) => (<tr key={i}><td>{r.position}{r.position === 1 ? " (left)" : r.position === 2 ? " (right)" : ""}</td><td>{r.label}</td><td>{r.from.slice(5)}</td><td>{r.to.slice(5)}</td><td className="num">{n0(r.deaths)}</td></tr>))
              : [...runs].sort((a, b) => a.position - b.position || (a.from < b.from ? -1 : 1)).map((r) => (<tr key={r.key}><td>{r.position}</td><td>{r.label}{r.hasNote ? " (with a note)" : ""}</td><td>{r.from.slice(5)}</td><td>{r.to.slice(5)}</td><td className="num">{n0(r.deaths)}</td></tr>))}
          </tbody>
        </table>
      </div>
      {lastReg && <p className="muted an-tiny">Latest chick-shed row: {lastReg}.</p>}

      <h2>BV300 feed phases</h2>
      <div className="card">
        <ul className="an-list">{PHASES.map((p) => (<li key={p.key}><b>{p.label}</b> from week {p.fromWeek} — {p.note}</li>))}</ul>
      </div>

      <form action={addBatch} className="card stack">
        <h3 style={{ margin: 0 }}>New batch</h3>
        <label className="field"><span>Arrival date</span><input type="date" name="arrival_date" defaultValue={today} /></label>
        <label className="field"><span>Chicks</span><input type="number" name="starting_count" min="1" inputMode="numeric" /></label>
        <div className="row2">
          <label className="field"><span>Source</span><input type="text" name="source" /></label>
          <label className="field"><span>Shed side</span><select name="shed_side" defaultValue=""><option value="">—</option><option value="left">Left</option><option value="right">Right</option><option value="both">Both</option></select></label>
        </div>
        <label className="field"><span>Note</span><input type="text" name="note" /></label>
        <button type="submit">Save batch</button>
      </form>
      <p><Link href="/flocks">← Flocks</Link></p>
    </>
  );
}
