// V23 C: prices fill in by themselves when a daily egg rate is saved.   npx tsx scripts/autoprice-check.mts
// Uses the database in DATABASE_URL (default: the local copy) with test sales on a far-future day that has no rate near it:
//   - sales with no price (both farms, Farmfresh and local) get one the moment the rate is saved, for that day and the next
//     3 days without a rate of their own; the answer counts them per farm;
//   - a price typed by hand, a gift, and a sale 5 days later (no rate within 3 days) are not touched;
//   - a CORRECTED rate changes nothing by itself: the sales at the old rate's price are counted, and only "Re-price them"
//     moves them (never the hand-typed one).
// Only the test's own rows are removed at the end. SKIPPED (not failed) when the database cannot be reached.
import { ANIL, YASH } from "../lib/farm.ts";
import { farmCountWords, noCount, addCount } from "../lib/rates/autoPrice.ts";

let failed = 0;
const ok = (n: string, c: boolean, x = "") => {
  if (!c) failed++;
  console.log(`${c ? "PASS" : "FAIL"}  ${n}${c ? "" : "  " + x}`);
};

const c = noCount();
addCount(c, YASH, 7);
addCount(c, ANIL, 5);
ok("the answer line: 'Yash farm 7, Anil farm 5'", farmCountWords(c) === "Yash farm 7, Anil farm 5" && c.total === 12, farmCountWords(c));
const one = noCount();
addCount(one, ANIL, 2);
ok("a farm with none is left out: 'Anil farm 2'", farmCountWords(one) === "Anil farm 2");

const MARK = "v23-autoprice-check";
const D = "2031-03-10"; // far ahead: no rate, no ledger near it
const add = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
let db: typeof import("../lib/db.ts") | null = null;
try {
  db = await import("../lib/db.ts");
  await db.pool.query("SELECT 1");
} catch (e) {
  console.log(`SKIP  database part: the database cannot be reached (${(e as Error).message})`);
  db = null;
}
if (db) {
  const { pool, withTransaction } = db;
  const { saveRates } = await import("../lib/rates/store.ts");
  const { repriceFromOldRate } = await import("../lib/rates/autoPrice.ts");
  const near = (await pool.query(`SELECT count(*)::int AS n FROM daily_egg_rates WHERE date BETWEEN $1 AND $2`, [add(D, -4), add(D, 6)])).rows[0].n;
  if (near > 0) {
    console.log(`SKIP  database part: a rate is already stored near ${D}`);
  } else {
    const sale = async (farm: string, date: string, type: string, eggs: number, price: number | null = null) =>
      Number((await pool.query(`INSERT INTO sales (date, farm_code, transaction_type, buyer_or_recipient, grade, eggs_quantity, price_per_unit, amount) VALUES ($1,$2,$3,$4,'big',$5,$6,$7) RETURNING id`, [date, farm, type, MARK, eggs, price, price == null ? null : Math.round(eggs * price * 100) / 100])).rows[0].id);
    const get = async (id: number) => {
      const r = (await pool.query(`SELECT price_per_unit, amount FROM sales WHERE id = $1`, [id])).rows[0];
      return { price: r.price_per_unit == null ? null : Number(r.price_per_unit), amount: r.amount == null ? null : Number(r.amount) };
    };
    try {
      const yFresh = await sale(YASH, D, "sale_farmfresh", 18000);
      const aLocal = await sale(ANIL, D, "local", 600);
      const yTyped = await sale(YASH, D, "sale_farmfresh", 3000, 6.5); // typed by hand on the sale's page
      const gift = await sale(YASH, D, "gift", 30);
      const aLater = await sale(ANIL, add(D, 2), "sale_farmfresh", 9000); // 2 days later: the rate carries to it
      const yFar = await sale(YASH, add(D, 5), "sale_farmfresh", 1200); // 5 days later: more than 3, stays unpriced

      const r1 = await saveRates([{ date: D, per100: 600, subsidyPaise: 0, original: MARK, dateInMessage: null, source: MARK }]);
      ok("saving the rate priced the 3 waiting sales: Yash farm 1, Anil farm 2", r1.priced.total === 3 && r1.priced.byFarm[YASH] === 1 && r1.priced.byFarm[ANIL] === 2, JSON.stringify(r1.priced));
      ok("Farmfresh = rate − 0.03 (5.97), local = rate + 0.01 (6.01); amount = eggs × price", (await get(yFresh)).price === 5.97 && (await get(yFresh)).amount === 107460 && (await get(aLocal)).price === 6.01 && (await get(aLater)).price === 5.97, JSON.stringify([await get(yFresh), await get(aLocal), await get(aLater)]));
      ok("a price typed by hand is never changed", (await get(yTyped)).price === 6.5);
      ok("a gift gets no price (no rate rule)", (await get(gift)).price === null);
      ok("a sale with no rate that day or in the 3 days before stays unpriced", (await get(yFar)).price === null);
      ok("a first rate is not a correction (nothing to ask)", r1.corrections.length === 0);

      const r2 = await saveRates([{ date: D, per100: 610, subsidyPaise: 0, original: MARK, dateInMessage: null, source: MARK }]);
      const cor = r2.corrections[0];
      ok("a CORRECTED rate asks first: 3 sales at the old rate's price are counted (the hand-typed one is not)", r2.corrections.length === 1 && cor.oldRate === 6 && cor.newRate === 6.1 && cor.atOld.total === 3 && r2.priced.total === 0, JSON.stringify(r2.corrections));
      ok("…and nothing was re-priced by the correction itself", (await get(yFresh)).price === 5.97 && (await get(aLocal)).price === 6.01);

      const rp = await withTransaction((client) => repriceFromOldRate(client, D, 6));
      ok("Re-price them: the 3 sales get the corrected rate (6.07 / 6.11)", rp.ok && rp.count.total === 3 && (await get(yFresh)).price === 6.07 && (await get(aLocal)).price === 6.11 && (await get(aLater)).price === 6.07, JSON.stringify(rp));
      ok("…the hand-typed price is still 6.50, the gift still has none", (await get(yTyped)).price === 6.5 && (await get(gift)).price === null);
      const again = await withTransaction((client) => repriceFromOldRate(client, D, 6));
      ok("pressing Re-price again changes nothing more", again.ok && again.count.total === 0);

      const r3 = await saveRates([{ date: add(D, 3), per100: 590, subsidyPaise: 0, original: MARK, dateInMessage: null, source: MARK }]);
      ok("when the next rate arrives, the sale that was waiting gets its price", r3.priced.total === 1 && (await get(yFar)).price === 5.87, JSON.stringify([r3.priced, await get(yFar)]));
    } catch (e) {
      ok("database part ran without an error", false, (e as Error).stack ?? String(e));
    } finally {
      // only this test's rows
      await pool.query(`DELETE FROM sales WHERE buyer_or_recipient = $1`, [MARK]);
      await pool.query(`DELETE FROM daily_egg_rates WHERE source = $1 AND original_text = $1`, [MARK]);
      const left = (await pool.query(`SELECT (SELECT count(*) FROM sales WHERE buyer_or_recipient = $1) + (SELECT count(*) FROM daily_egg_rates WHERE original_text = $1) AS n`, [MARK])).rows[0].n;
      ok("the test left nothing behind", Number(left) === 0);
    }
  }
  await pool.end();
}
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
