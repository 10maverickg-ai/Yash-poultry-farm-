import { pool } from "@/lib/db";
import { farmShort, otherFarm, type FarmCode } from "@/lib/farm";

// V22b: eggs moving between the two farms. Anil farm's ledger writes them as "Yash (+)" (eggs came in from Yash farm) and
// "Yash (-)" (eggs went to Yash farm), category cross_farm_adjustment. A line is written ONCE, in the book of the farm that
// wrote it; this list shows it in BOTH farms' books, from the viewing farm's side (+ came in, − went out), and says whose
// book it is in. Display only: nothing is added to or taken from either farm's ledger, so no figure of the other farm moves.

export interface EggMove {
  entryId: number;
  date: string;
  recordedOn: FarmCode; // the farm whose ledger has the line
  section: string; // big / small
  label: string;
  eggs: number; // signed, from the VIEWING farm's side: + came in, − went out
  text: string;
}

export async function listEggsBetweenFarms(farm: FarmCode, from: string, to: string = from): Promise<EggMove[]> {
  const { rows } = await pool.query(
    `SELECT e.id, s.date::text AS date, s.farm_code, s.section, e.label_as_written, e.amount_eggs
       FROM daily_egg_stock_entries e
       JOIN daily_egg_stock_summary s ON s.id = e.egg_stock_summary_id
      WHERE s.farm_code = ANY($1) AND s.date BETWEEN $2 AND $3 AND s.deleted_at IS NULL
        AND e.category = 'cross_farm_adjustment'
      ORDER BY s.date, s.farm_code, s.section, e.sequence_order`,
    [[farm, otherFarm(farm)], from, to]
  );
  return rows.map((r) => {
    const recordedOn = r.farm_code as FarmCode;
    const mine = recordedOn === farm;
    const signed = Number(r.amount_eggs); // as stored on the writing farm's ledger: + added, − taken out
    const eggs = mine ? signed : -signed;
    const n = Math.abs(eggs).toLocaleString("en-IN");
    const sec = r.section === "small" ? "small" : "big";
    const dir = eggs >= 0 ? `+${n} eggs came in from ${farmShort(otherFarm(farm))}` : `−${n} eggs went to ${farmShort(otherFarm(farm))}`;
    return {
      entryId: Number(r.id),
      date: r.date,
      recordedOn,
      section: sec,
      label: r.label_as_written,
      eggs,
      text: `${r.date}: ${dir} (written in ${mine ? "this farm's" : `${farmShort(recordedOn)}'s`} ${sec}-egg ledger as “${r.label_as_written}”${mine ? "" : "; it is not added to this farm's ledger"}).`,
    };
  });
}
