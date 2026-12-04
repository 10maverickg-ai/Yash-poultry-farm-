"use server";

import { getFarm } from "@/lib/farmRequest";
import { FARMS, forFarm, CHOOSE_FARM_FIRST } from "@/lib/farm";

import { withTransaction, pool } from "@/lib/db";
import { insertDailyProductionRow } from "@/lib/extraction/writeDailyProduction";
import { applyWholeFarmEggCheck } from "@/lib/eggLedgerCheck";
import { hasChickBatchColumn } from "@/lib/flocklife/load";
import { writeEggLedgerSection, writeFeedBox } from "@/lib/extraction/writeLedgerFeed";
import type { ResolvedEggLedgerSection } from "@/lib/extraction/eggLedgerResolve";
import type { ResolvedFeedBox } from "@/lib/extraction/feedBoxResolve";
import type { EntryCategory } from "@/lib/eggstock-types";
import { answerCategory, answerLabel, checkDay, derive, parseDay, problems, reasonsFor, signedEggs, type LedgerDay } from "@/lib/day/manualDay";

export interface DayState {
  ok: boolean;
  message: string;
  problems?: string[]; // what does not tie (saved anyway, flagged)
  date?: string;
}

const SOURCE = "manual entry";

function resolvedLedger(section: "big" | "small", l: LedgerDay, produced: number, totalLine: number | null, computedClosing: number | null): ResolvedEggLedgerSection {
  return {
    section,
    openingBalanceEggs: l.opening,
    openingBalanceEggsOriginal: null,
    totalEggsProduced: produced,
    totalEggsProducedOriginal: null,
    totalLineEggs: totalLine,
    totalLineEggsOriginal: null,
    closingBalanceEggs: l.closing ?? computedClosing,
    closingBalanceEggsOriginal: null,
    // the writer stores deductions negative: amountEggs is the magnitude of what LEFT, so eggs ADDED are passed as a negative magnitude
    deductions: l.lines.map((ln) => ({
      labelAsWritten: ln.label.trim() || `${answerLabel(ln.answer)} (${signedEggs(ln) >= 0 ? "+" : "-"})`,
      amountEggs: -signedEggs(ln),
      amountEggsOriginal: null,
      categoryGuess: answerCategory(ln.answer) as EntryCategory,
      confidence: 1,
    })),
    autoCorrectionNote: null,
  };
}

/**
 * Saves the day the owner typed: the SAME writers the photo reader uses (insertDailyProductionRow, writeFeedBox, writeEggLedgerSection,
 * which also create the sales rows), so a manual day and a read day look the same in every table. The day's rows are tagged
 * "manual entry". Anything that does not tie is saved anyway and FLAGGED (the app never rejects a day); nothing is guessed.
 */
export async function saveManualDay(_prev: DayState | null, formData: FormData): Promise<DayState> {
  const farm = await getFarm();
  if (!farm) return { ok: false, message: `${CHOOSE_FARM_FIRST}. Nothing was saved.` };
  try {
    const parsed = parseDay(String(formData.get("payload") ?? ""));
    if (!parsed) return { ok: false, message: "The page could not be read. Reload it and try again; nothing was saved." };
    // V22b: the register's layout comes from the farm (lib/farm.ts), never from the form
    const whole = FARMS[farm].eggLedgers === "farm";
    const day = { ...parsed, layout: { wholeFarmLedgers: whole, feedStocks: FARMS[farm].feedStocks.length > 0 } };
    const checks = checkDay(day);
    const hard = checks.filter((c) => c.level === "error");
    if (hard.length) return { ok: false, message: hard.map((c) => c.text).join(" ") };
    const withData = day.flocks.filter((f) => f.mortality != null || f.feed != null || f.eggs != null || f.birds != null);
    if (withData.length === 0) return { ok: false, message: "No flock has any figures yet. Type the eggs and deaths first." };
    const { rows: ex } = await pool.query(`SELECT count(*)::int AS n FROM daily_production WHERE farm_code = $1 AND date = $2 AND deleted_at IS NULL`, [farm, day.date]);
    if (ex[0].n > 0 && formData.get("replace") !== "yes") return { ok: false, message: `${day.date} is already saved. Tick “Replace the saved day” if this typed page is the right one.` };
    const x = derive(day);
    const mainIds = day.flocks.filter((f) => f.group === "main").map((f) => f.flockId);
    const youngIds = day.flocks.filter((f) => f.group === "young").map((f) => f.flockId);
    const flags: string[] = [];

    // V22b: on a whole-farm register (Anil farm) a flock kept in two sheds is ONE row a day whose shed reads like "5+2"; a typed
    // day keeps each flock's shed as on its latest earlier row (never a fixed list). Yash farm's typed rows stay without a shed.
    const shedOf = new Map<string, string>();
    if (whole) {
      const { rows: sh } = await pool.query(
        `SELECT DISTINCT ON (flock_internal_id) flock_internal_id, shed_code FROM daily_production
          WHERE farm_code = $1 AND date < $2::date AND deleted_at IS NULL AND shed_code IS NOT NULL
          ORDER BY flock_internal_id, date DESC`,
        [farm, day.date]
      );
      for (const r of sh) shedOf.set(r.flock_internal_id, r.shed_code);
    }
    await withTransaction(async (client) => {
      for (const f of withData) {
        const r = await insertDailyProductionRow(client, farm, day.date, f.flockId, {
          displayLabelAsWritten: f.label,
          shedCode: shedOf.get(f.flockId) ?? null,
          mortality: f.mortality,
          // V22b: on a whole-farm register (Anil farm) any flock row may carry feed, and a blank one is not "missing"
          // (the grower flock's feed is often blank; the feed is checked per stock on the Feed bag stock screen)
          feedBags: whole || f.group === "main" ? f.feed : null,
          noFeedColumn: whole ? f.feed == null : f.group === "young",
          eggsTotal: f.eggs,
          birdPopulation: f.birds,
          hdPercentWritten: null,
          confidence: null,
          sourcePhotoUrl: null,
          sectionsFound: null,
          pageNotes: "Typed in the app (Enter a day by hand).",
          extraReasons: reasonsFor(checks, f.flockId),
        });
        await client.query(`UPDATE daily_production SET source_tag = $2 WHERE id = $1`, [r.rowId, SOURCE]);
        if (r.reasons.length) flags.push(`${f.label}: ${r.reasons.join("; ")}`);
      }
      // feed box: ONE box for the whole right page (group ALL), as in Yash farm's register since 21 Aug. A farm with separate
      // feed stocks (Anil farm) enters them on the Feed bag stock screen; this page writes no box for it.
      if (FARMS[farm].feedStocks.length === 0 && (day.feed.opening != null || day.feed.produced != null || day.feed.mill != null || day.feed.shed != null)) {
        const resolved: ResolvedFeedBox = {
          flockGroup: "ALL",
          openingBalanceBags: day.feed.opening, openingBalanceBagsOriginal: null,
          producedBags: day.feed.produced, producedBagsOriginal: null,
          totalBags: x.feedTotal, totalBagsOriginal: null,
          consumedBags: x.feedConsumed, consumedBagsOriginal: null,
          millInventoryBags: day.feed.mill, millInventoryBagsOriginal: null,
          shedInventoryBags: day.feed.shed, shedInventoryBagsOriginal: null,
          closingBalanceBags: day.feed.mill != null || day.feed.shed != null ? (day.feed.mill ?? 0) + (day.feed.shed ?? 0) : x.feedClosing,
          closingBalanceBagsOriginal: null,
          autoCorrectionNote: null,
        };
        const w = await writeFeedBox(client, farm, day.date, null, resolved, mainIds);
        await client.query(`UPDATE daily_feed_bag_stock SET source_tag = $2 WHERE id = $1`, [w.id, SOURCE]);
        if (w.flagged) flags.push(`Feed box: ${w.flagReason}`);
      }
      // V22b: a farm whose ledgers take all its flocks' eggs together (Anil farm) links no flocks to a ledger (each ledger is
      // not one page's flocks) and is checked big + small vs all the day's rows instead
      for (const [sec, led, v, ids] of [["big", day.big, x.big, mainIds], ["small", day.small, x.small, youngIds]] as const) {
        if (led.opening == null && led.lines.length === 0 && v.produced === 0 && led.laid == null) continue;
        const w = await writeEggLedgerSection(client, farm, day.date, null, resolvedLedger(sec, led, v.produced, v.totalLine, v.closing), whole ? [] : ids);
        await client.query(`UPDATE daily_egg_stock_summary SET source_tag = $2 WHERE id = $1`, [w.id, SOURCE]);
        if (w.flagged && !whole) flags.push(`${sec === "big" ? "Big" : "Small"} egg ledger: ${w.flagReason}`);
      }
      if (whole) {
        await applyWholeFarmEggCheck(client, farm, day.date);
        const { rows: fl } = await client.query(`SELECT section, flag_reason FROM daily_egg_stock_summary WHERE farm_code = $1 AND date = $2 AND deleted_at IS NULL AND flagged ORDER BY section`, [farm, day.date]);
        for (const r of fl) flags.push(`${r.section === "big" ? "Big" : "Small"} egg ledger: ${r.flag_reason}`);
      }
      // chick rows: the day's rows are replaced by what was typed. V22b: a line keeps its batch link (chick_batch_id) and,
      // when the same day is saved again, its note (chick_batch_note). On a new day only the link goes on, from the latest
      // earlier row with the same written name while that batch is still in the chick shed: a note is that day's own
      // register text (often a reading remark), so it is never copied to another day. The deaths are what was typed.
      const keep = await client.query(
        `SELECT DISTINCT ON (lower(trim(c.label_as_written)), c.date = $2::date)
                lower(trim(c.label_as_written)) AS name, c.row_position, c.date = $2::date AS today, c.chick_batch_note,
                CASE WHEN c.date = $2::date OR b.id IS NULL OR (b.status <> 'to_anil_farm' AND (b.moved_to_layer_date IS NULL OR b.moved_to_layer_date >= $2::date))
                     THEN (to_jsonb(c) ->> 'chick_batch_id')::bigint END AS batch_id
           FROM chick_daily_mortality c
           LEFT JOIN chick_batches b ON b.id = (to_jsonb(c) ->> 'chick_batch_id')::bigint
          WHERE c.farm_code = $1 AND c.date <= $2::date AND c.date >= $2::date - 7
          ORDER BY lower(trim(c.label_as_written)), c.date = $2::date, c.date DESC, c.row_position`,
        [farm, day.date]
      );
      const sameDay = keep.rows.filter((r) => r.today);
      const earlier = keep.rows.filter((r) => !r.today);
      const carry = (label: string) => {
        const name = label.trim().toLowerCase();
        return sameDay.length ? sameDay.find((r) => r.name === name) : earlier.find((r) => r.name === name);
      };
      const withBatch = await hasChickBatchColumn(client);
      await client.query(`DELETE FROM chick_daily_mortality WHERE farm_code = $1 AND date = $2`, [farm, day.date]);
      let pos = 0;
      for (const c of day.chick) {
        pos++;
        const k = carry(c.label);
        await client.query(
          withBatch
            ? `INSERT INTO chick_daily_mortality (farm_code, date, row_position, label_as_written, deaths, source, chick_batch_note, chick_batch_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`
            : `INSERT INTO chick_daily_mortality (farm_code, date, row_position, label_as_written, deaths, source, chick_batch_note) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [farm, day.date, pos, c.label, c.deaths, SOURCE, k?.today ? k.chick_batch_note ?? null : null, ...(withBatch ? [k?.batch_id ?? null] : [])]
        );
      }
    });

    const bad = problems(checks).map((c) => c.text);
    return {
      ok: true,
      date: day.date,
      problems: [...bad, ...flags.filter((f) => !bad.some((b) => f.includes(b.slice(0, 20))))],
      message: forFarm(farm, `${day.date} is saved: ${withData.length} flock rows, the feed box, the egg ledgers and the chick rows${bad.length ? `. ${bad.length} thing${bad.length === 1 ? "" : "s"} did not tie and ${bad.length === 1 ? "is" : "are"} flagged for review.` : ". Everything ties."}`),
    };
  } catch (e) {
    return { ok: false, message: `The day could not be saved just now (${e instanceof Error ? e.message.slice(0, 120) : "unknown error"}). Nothing on this screen was lost; try again in a moment.` };
  }
}
