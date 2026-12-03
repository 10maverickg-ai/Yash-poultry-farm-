// V22b: chick deaths by batch, not by the line they were written on. Pure (no database): the loader and the tests use it.
//
// The register writes a batch's deaths on a line whose name changes as the birds grow (Anil farm: "Chicks" until 16 Nov,
// "Grower" from 17 Nov for the batch that arrived 14 Sep), and the same name can belong to another batch (an older
// "Grower" batch that left by 5 Nov and has no batch card). So a batch is never worked out from the name:
//  - a row counts for a batch only when it is LINKED to it (chick_daily_mortality.chick_batch_id, migration 0055), which
//    the owner confirms on Flocks → Chick batches;
//  - for rows not linked yet, the app SUGGESTS a batch only when the rows point to one batch (see chickRuns) and shows
//    why; when more than one batch could fit, nothing is preselected and the owner chooses; nothing is counted until
//    confirmed;
//  - a row with no batch is fine: it stays in the farm's chick deaths and is listed as "no batch card".
// The death numbers are always the register's own (owner decision): nothing here changes or replaces them.

export interface ChickDeathRow {
  id: number;
  date: string; // yyyy-mm-dd
  position: number;
  label: string;
  deaths: number;
  note: string | null; // chick_batch_note as entered
  batchId: number | null; // the confirmed link (null before migration 0055 or when not linked)
}
export interface ChickBatchInfo {
  id: number;
  arrival: string;
  status: string;
  movedToLayer: string | null;
}

/** A stretch of rows on the same line (position + written name), day after day, with the same link and note-or-not. */
export interface ChickRun {
  key: string; // stable id for a form: position|label|from|to
  position: number;
  label: string;
  from: string;
  to: string;
  days: number;
  deaths: number;
  hasNote: boolean;
  notes: string[]; // the distinct notes on the run's rows
  batchId: number | null; // confirmed link (every row of the run has it)
  suggestedId: number | null; // for an unlinked run: the suggested batch, or null (several could fit, or no batch card)
  candidates: number[]; // for an unlinked run with no suggestion: the batches that could fit (empty = no batch card)
  why: string; // plain words: why it is linked / suggested / not
}

const norm = (s: string) => s.trim().toLowerCase();

/** A batch on the farm's chick shed on a date: arrived on or before it, not gone to the other farm, not yet moved to the layer cages. */
const inShedOn = (b: ChickBatchInfo, date: string) =>
  b.arrival <= date && b.status !== "to_anil_farm" && (b.movedToLayer == null || b.movedToLayer >= date);

/** The batch that arrived most recently on or before the date and was still in the chick shed then. */
export function latestInShed(batches: ChickBatchInfo[], date: string): ChickBatchInfo | null {
  return [...batches].filter((b) => inShedOn(b, date)).sort((a, b) => (a.arrival < b.arrival ? 1 : a.arrival > b.arrival ? -1 : b.id - a.id))[0] ?? null;
}

const GAP_DAYS = 3; // a line left blank for up to this many chick days (a day with no deaths) does not start a new run
const NEW_LINE_DAYS = 3; // a new row that starts up to this many days after a batch arrived is that batch's first line
const dayDiff = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/**
 * Splits the rows into runs and suggests a batch for each run that is not linked. A run goes on while the line (row and
 * written name), its link and "has a note or not" stay the same, even if the line is blank for up to 3 of the farm's chick
 * days. A batch is suggested only when the rows point to ONE batch; otherwise the owner chooses. For a new run:
 *  1. a NEW row (not written on the previous chick day) that starts up to 3 days after a batch arrived, and that batch has
 *     no line yet: that batch (a batch's first line);
 *  2. the same written name (with or without a note, as this run) was written in the last 3 chick days, on another row or
 *     with another link: the batch of that line (several lines with different batches: the owner chooses);
 *  3. the same row was written on the previous chick day under another name (the name changed as the birds grow): that
 *     line's batch, if it had one and the batch was still in the chick shed;
 *  4. otherwise: the batch in the chick shed on the first day, if there was exactly one. Several: the owner chooses
 *     (nothing preselected). None had arrived: no suggestion ("no batch card").
 */
export function chickRuns(rows: ChickDeathRow[], batches: ChickBatchInfo[]): ChickRun[] {
  const sorted = [...rows].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.position - b.position));
  const dates = [...new Set(sorted.map((r) => r.date))];
  const idx = new Map(dates.map((d, i) => [d, i]));
  const runKey = (r: ChickDeathRow) => `${r.position}|${norm(r.label)}|${r.batchId ?? "-"}|${r.note ? 1 : 0}`;
  const byId = new Map(batches.map((b) => [b.id, b]));
  type Run = ChickRun & { last: number };
  const runs: Run[] = [];
  const openRun = new Map<string, Run>(); // runKey → its latest run
  const runOf = new Map<ChickDeathRow, Run>();
  const batchOf = (x: ChickDeathRow) => x.batchId ?? runOf.get(x)?.suggestedId ?? null;
  const hasLine = (id: number) => runs.some((x) => x.batchId === id || x.suggestedId === id);
  const arrived = (ids: number[]) => ids.map((id) => byId.get(id)?.arrival ?? "?").sort().join(" and ");

  for (const r of sorted) {
    const i = idx.get(r.date)!;
    const k = runKey(r);
    let run = openRun.get(k);
    if (run && i - run.last >= 1 && i - run.last <= GAP_DAYS) {
      run.to = r.date;
      run.days++;
      run.deaths += r.deaths;
      if (r.note && !run.notes.includes(r.note)) run.notes.push(r.note);
    } else {
      let suggestedId: number | null = null;
      let candidates: number[] = [];
      let why: string;
      if (r.batchId != null) {
        const b = byId.get(r.batchId);
        why = b ? `linked by you to the batch that arrived ${b.arrival}` : "linked to a batch that is no longer listed";
      } else {
        const earlier = sorted.filter((x) => runOf.has(x) && i - idx.get(x.date)! >= 1 && i - idx.get(x.date)! <= GAP_DAYS);
        const rowYesterday = earlier.filter((x) => idx.get(x.date) === i - 1 && x.position === r.position);
        const fresh = rowYesterday.length === 0
          ? batches.filter((b) => b.arrival <= r.date && dayDiff(b.arrival, r.date) <= NEW_LINE_DAYS && inShedOn(b, r.date) && !hasLine(b.id))
          : [];
        const sameNames = earlier.filter((x) => norm(x.label) === norm(r.label) && !!x.note === !!r.note);
        const lastSame = sameNames.length ? sameNames[sameNames.length - 1].date : null;
        const sameNameBatches = [...new Set(sameNames.filter((x) => x.date === lastSame).map(batchOf))];
        const sameRow = rowYesterday.find((x) => batchOf(x) != null);
        const rowBatch = sameRow ? byId.get(batchOf(sameRow)!) : undefined;
        if (fresh.length === 1) {
          suggestedId = fresh[0].id;
          why = `a new line ${dayDiff(fresh[0].arrival, r.date) === 0 ? "on the day" : `${dayDiff(fresh[0].arrival, r.date)} day${dayDiff(fresh[0].arrival, r.date) === 1 ? "" : "s"} after`} this batch arrived`;
        } else if (fresh.length > 1) {
          candidates = fresh.map((b) => b.id);
          why = `a new line just after more than one batch arrived, on ${arrived(candidates)}: choose the batch`;
        } else if (sameNameBatches.length === 1) {
          suggestedId = sameNameBatches[0];
          const b = suggestedId != null ? byId.get(suggestedId) : undefined;
          why = b ? `the line “${r.label}” was this batch's on ${lastSame}` : `the line “${r.label}” had no batch card on ${lastSame}`;
        } else if (sameNameBatches.length > 1) {
          candidates = sameNameBatches.filter((x): x is number => x != null);
          why = `the line “${r.label}” belonged to more than one batch on ${lastSame}: choose the batch`;
        } else if (sameRow && rowBatch && inShedOn(rowBatch, r.date)) {
          suggestedId = rowBatch.id;
          why = `row ${r.position} was “${sameRow.label}” of this batch on ${sameRow.date}; the written name changed`;
        } else {
          const inShed = batches.filter((b) => inShedOn(b, r.date));
          if (inShed.length === 1) {
            suggestedId = inShed[0].id;
            why = `the only batch in the chick shed on ${r.date}`;
          } else if (inShed.length > 1) {
            candidates = inShed.map((b) => b.id);
            why = `more than one batch was in the chick shed on ${r.date}, the ones that arrived ${arrived(candidates)}: choose the batch`;
          } else {
            why = `no batch card had arrived by ${r.date}: an older batch with no card`;
          }
        }
      }
      run = { last: i, key: "", position: r.position, label: r.label, from: r.date, to: r.date, days: 1, deaths: r.deaths, hasNote: !!r.note, notes: r.note ? [r.note] : [], batchId: r.batchId, suggestedId, candidates, why };
      runs.push(run);
      openRun.set(k, run);
    }
    run.last = i;
    runOf.set(r, run);
  }
  return runs.map((run) => ({
    key: `${run.position}|${run.label}|${run.from}|${run.to}`,
    position: run.position, label: run.label, from: run.from, to: run.to, days: run.days, deaths: run.deaths,
    hasNote: run.hasNote, notes: run.notes, batchId: run.batchId, suggestedId: run.suggestedId, candidates: run.candidates, why: run.why,
  }));
}

export interface BatchDeaths {
  batchId: number;
  linked: number; // deaths on rows linked to the batch (the batch's register deaths)
  linkedRuns: ChickRun[];
  suggested: number; // deaths on unlinked rows suggested for it, waiting for the owner
  suggestedRuns: ChickRun[];
}
/** Per batch: confirmed deaths and the suggested ones waiting for the owner. Rows with no batch are left out (see noBatch). */
export function deathsByBatch(runs: ChickRun[], batches: ChickBatchInfo[]): BatchDeaths[] {
  return batches.map((b) => {
    const linkedRuns = runs.filter((r) => r.batchId === b.id);
    const suggestedRuns = runs.filter((r) => r.batchId == null && r.suggestedId === b.id);
    return {
      batchId: b.id,
      linked: linkedRuns.reduce((s, r) => s + r.deaths, 0),
      linkedRuns,
      suggested: suggestedRuns.reduce((s, r) => s + r.deaths, 0),
      suggestedRuns,
    };
  });
}
/** Runs with no batch link, no suggestion and no batch that could fit: deaths of a batch with no card (still in the farm's chick deaths). */
export const noBatchRuns = (runs: ChickRun[]): ChickRun[] => runs.filter((r) => r.batchId == null && r.suggestedId == null && r.candidates.length === 0);
/** Runs with no batch link where more than one batch could fit: the owner chooses (nothing preselected, never in "Link all"). */
export const chooseRuns = (runs: ChickRun[]): ChickRun[] => runs.filter((r) => r.batchId == null && r.suggestedId == null && r.candidates.length > 0);

/** "Chicks (14 Sep – 16 Nov), Grower (17 Nov – 2 Dec)": the names a batch's deaths were written under, in date order. */
export function writtenAs(runs: ChickRun[]): string {
  const byName = new Map<string, { from: string; to: string }>();
  for (const r of [...runs].sort((a, b) => (a.from < b.from ? -1 : 1))) {
    const v = byName.get(r.label);
    if (!v) byName.set(r.label, { from: r.from, to: r.to });
    else {
      if (r.from < v.from) v.from = r.from;
      if (r.to > v.to) v.to = r.to;
    }
  }
  return [...byName.entries()].map(([name, v]) => `“${name}” ${v.from === v.to ? v.from : `${v.from} to ${v.to}`}`).join(", then ");
}
