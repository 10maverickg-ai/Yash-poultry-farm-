// V24: the meaning lines. A table of numbers → the exact sentence and tone the screen shows.   npx tsx scripts/meaning-check.mts
import { productionMeaning, groupEggsMeaning, deathsMeaning, stockMeaning, stockShort, feedMeaning, costMeaning, verdictSentence, trendOf, rateWords, worstTone, type Meaning } from "../lib/analytics/meaning.ts";

let failed = 0;
const ok = (n: string, c: boolean, x = "") => { if (!c) failed++; console.log(`${c ? "PASS" : "FAIL"}  ${n}${c ? "" : "  " + x}`); };
const is = (n: string, m: Meaning, tone: Meaning["tone"], text: string | RegExp) =>
  ok(n, m.tone === tone && (typeof text === "string" ? m.text === text : text.test(m.text)), `got ${m.tone}: "${m.text}"`);
const noBadWords = (m: Meaning) => !/\b0 (eggs|deaths|g)\b|NaN|undefined|null/.test(m.text + m.why);

// ---- production: the brief's own example, and the three trend sentences
is("production: the brief's example (76 vs target 84, last week 80: falling)", productionMeaning({ now: 76, prev: 80, realistic: 84, book: 89 }), "watch", "76 vs our target 84: 8 points low (still within 90% of it). Last week it was 80, so it is falling. Watch it tomorrow; if it falls again, check feed, water and lights.");
is("production: low but steady is its own sentence", productionMeaning({ now: 72, prev: 72.4, realistic: 84, book: 89 }), "watch", "72 vs our target 84: 12 points low. Last week it was 72.4, so it is low but steady.");
is("production: within 90% of our target and steady stays OK (same as the flock's colour)", productionMeaning({ now: 76, prev: 76.4, realistic: 84, book: 89 }), "ok", "76 vs our target 84: 8 points low (still within 90% of it). Last week it was 76.4, so it is low but steady.");
is("production: recovering is its own sentence", productionMeaning({ now: 72, prev: 68, realistic: 84, book: 89 }), "watch", "72 vs our target 84: 12 points low. Last week it was 68, so it is coming back up.");
is("production: well below (under 80% of our target) is Act with a next step", productionMeaning({ now: 60, prev: 60.5, realistic: 80, book: 90 }), "act", /^60 vs our target 80: 20 points low\. .*low but steady\. Check feed, water, lights and the birds today\.$/);
is("production: on target", productionMeaning({ now: 83.6, prev: 83.2, realistic: 84, book: 89 }), "ok", "83.6 vs our target 84: on target. Last week it was 83.2, about the same.");
is("production: above target", productionMeaning({ now: 88, prev: 86, realistic: 84, book: 89 }), "ok", "88 vs our target 84: 4 points above. Last week it was 86, so it is going up.");
{
  const m = productionMeaning({ now: 70, prev: 70, realistic: null, book: 85 });
  is("production: no learned target → the gap is against the book and SAYS so", m, "ok", "70 vs the breeder's book 85: 15 points low. Last week it was 70, so it is low but steady.");
  ok("production: the book alone never colours (why says so)", /book alone never turns a flock red/.test(m.why), m.why);
}
is("production: no reference at all", productionMeaning({ now: 67.1, prev: 66, realistic: null, book: null, noRefWhy: "past the end of the breeder's target table" }), "ok", "67.1 eggs per 100 birds. No reference to compare. Last week it was 66, so it is going up.");
is("production: not entered stays not entered", productionMeaning({ now: null, prev: 70, realistic: 80, book: 90 }), "watch", /not entered/);
is("production: ramping is not judged", productionMeaning({ now: 55, prev: 40, realistic: 80, book: 90, state: "ramping" }), "ok", /Still climbing to peak: not judged against a target yet\./);
ok("production: no last week, no trend words", !/Last week/.test(productionMeaning({ now: 80, prev: null, realistic: 84, book: 89 }).text));
ok("trend: under 1 point is steady; 1 or more is a change", trendOf(80, 80.9) === "steady" && trendOf(80, 81) === "falling" && trendOf(81, 80) === "rising" && trendOf(null, 80) === null);

// ---- a group (main / young) of flocks
is("group: names the flocks well below our target", groupEggsMeaning({ now: 75, prev: 75.1, wellBelow: ["BAB-5"], below: [], ramping: 0 }), "act", "75 eggs per 100 birds. Last week 75.1: about the same. 1 flock (BAB-5) well below our target.");
// V24: with each flock's own figure, the line says how far below (the year view, Yash: BAB-10 and BAB-11 against our target)
is("group: the low flocks' own numbers", groupEggsMeaning({ now: 66.7, prev: null, wellBelow: ["BAB-10", "BAB-11"], below: [], ramping: 0, prevWord: "The year before", figures: { "BAB-10": { hd: 66.4, ours: 87.3, book: 98 }, "BAB-11": { hd: 60.3, ours: 87.3, book: 98 } } }), "act", "66.7 eggs per 100 birds. 2 flocks well below target: BAB-10 at 66.4 (our target 87.3), BAB-11 at 60.3 (our target 87.3).");
is("group: our target not learned → the book is named", groupEggsMeaning({ now: 80, prev: 80, wellBelow: [], below: ["BAB-I"], ramping: 0, figures: { "BAB-I": { hd: 71.4, ours: null, book: 90.1 } } }), "watch", "80 eggs per 100 birds. Last week 80: about the same. 1 flock a little below target: BAB-I at 71.4 (the book 90.1).");
is("group: a figure missing → names only, never a guessed number", groupEggsMeaning({ now: 80, prev: 80, wellBelow: [], below: ["BAB-I"], ramping: 0, figures: { "BAB-I": { hd: null, ours: 85, book: 90 } } }), "watch", "80 eggs per 100 birds. Last week 80: about the same. 1 flock (BAB-I) a little below our target.");
is("group: all on target and steady → OK", groupEggsMeaning({ now: 85.4, prev: 85, wellBelow: [], below: [], ramping: 3 }), "ok", "85.4 eggs per 100 birds. Last week 85: about the same.");
is("group: falling alone is Watch", groupEggsMeaning({ now: 70, prev: 73, wellBelow: [], below: [], ramping: 0 }), "watch", /falling/);

// ---- deaths: the BAB-4 case (14 on 19 Dec, 12 on 20 Dec)
{
  const m = deathsMeaning({ per1000: 9.4, deaths: 87, normalPer1000: 3.5, normalFrom: "learned", seasonLabel: "cold", bookPer1000: 1.5, status: "red", highDays: [{ date: "2026-12-19", deaths: 14 }, { date: "2026-12-20", deaths: 12 }], birdCost: null });
  is("deaths: high, names the days, says 'worth a vet look' (no diagnosis)", m, "act", "9.4 deaths per 1,000 birds this week (87 birds). Normal here is 3.5 a week, so it is high: 14 on 19 Dec and 12 on 20 Dec. Worth a vet look.");
  ok("deaths: why names the reference and the book, and says no rupees (bird cost not entered)", /this farm's own level for this age in the cold season/.test(m.why) && /book says 1\.5/.test(m.why) && /No rupees shown/.test(m.why), m.why);
  ok("deaths: never a disease name", !/disease|infection|virus|flu|coccid/i.test(m.text + m.why));
}
is("deaths: rupees only when the bird cost is known", deathsMeaning({ per1000: 2, deaths: 10, normalPer1000: 2, normalFrom: "learned", bookPer1000: null, birdCost: 300 }), "ok", "2 deaths per 1,000 birds this week (10 birds, about ₹3,000 at ₹300 a bird). Normal here is 2 a week, so it is normal.");
is("deaths: worked out from the 4-week normal with the engine's multiples (1.5× = above normal)", deathsMeaning({ per1000: 3.2, deaths: 30, normalPer1000: 2, normalFrom: "own4weeks", bookPer1000: null }), "watch", /so it is above normal\. Look at the dead birds, water and feed today\.$/);
is("deaths: 2.5× the normal is high", deathsMeaning({ per1000: 5.1, deaths: 30, normalPer1000: 2, normalFrom: "own4weeks", bookPer1000: null }), "act", /so it is high\. Worth a vet look\.$/);
is("deaths: no normal yet (and 1 death, not '1 deaths')", deathsMeaning({ per1000: 1, deaths: 3, normalPer1000: null, normalFrom: null, bookPer1000: null }), "ok", "1 death per 1,000 birds this week (3 birds). No normal to compare yet.");
is("deaths: while not learned, the starting limits are named", deathsMeaning({ per1000: 6.8, deaths: 63, normalPer1000: null, normalFrom: "starting", bookPer1000: null, status: "red", limits: { amber: 3.5, red: 6 }, highDays: [{ date: "2026-12-19", deaths: 14 }, { date: "2026-12-20", deaths: 12 }] }), "act", "6.8 deaths per 1,000 birds this week (63 birds). The starting limit is 3.5 a week (high above 6), so it is high: 14 on 19 Dec and 12 on 20 Dec. Worth a vet look.");
is("deaths: not enough days entered", deathsMeaning({ per1000: null, deaths: null, normalPer1000: 2, normalFrom: "learned", bookPer1000: null }), "watch", /not entered/);

// ---- egg stock: Yash big ledger 458,970 on 25 Dec ÷ the 72,133 eggs a day added to that same ledger (V24 fix; it read 9.42 days
//      by the main flocks' eggs), no sale 21–24 Dec, rate 6.89 → 6.22
{
  const rate = { first: 6.68, firstDate: "2026-12-19", high: 6.89, highDate: "2026-12-21", last: 6.22, lastDate: "2026-12-25" };
  const m = stockMeaning({ days: 458970 / 72132.86, eggs: 458970, perDay: 72132.86, addedDays: 7, what: "Big egg stock", section: "big", noSale: { from: "2026-12-21", to: "2026-12-24", days: 4 }, rate });
  is("stock: the brief's case, linked to the falling rate and the days with no sale", m, "act", "Big egg stock is about 6.4 days of eggs: 4,58,970 eggs (15,299 trays), and about 72,133 eggs go into it a day. Normal is 1 to 3 days. The rate fell from ₹6.89 on 21 Dec to ₹6.22 on 25 Dec while nothing was sold 21 Dec–24 Dec. Arrange a pick-up or sale soon: unsold eggs are losing value.");
  ok("rate words: from the 7-day high when it fell from there", rateWords(rate).dir === "fell" && /6\.89/.test(rateWords(rate).text));
  ok("rate words: steady when it moved less than 5 paise", rateWords({ first: 6.2, firstDate: "2026-12-19", high: 6.22, highDate: "2026-12-20", last: 6.22, lastDate: "2026-12-25" }).dir === "steady");
}
is("stock: Anil closing 203,130 ÷ 33,137 a day (about 6.1 days) is Act", stockMeaning({ days: 203130 / 33137.14, eggs: 203130, perDay: 33137.14, addedDays: 7, what: "Big egg stock" }), "act", /^Big egg stock is about 6\.1 days of eggs: 2,03,130 eggs \(6,771 trays\), and about 33,137 eggs go into it a day\. Normal is 1 to 3 days\./);
is("stock: 2 days is normal", stockMeaning({ days: 2, eggs: 100000, what: "Big egg stock" }), "ok", "Big egg stock is about 2 days of eggs: 1,00,000 eggs (3,333 trays). Normal is 1 to 3 days.");
is("stock: fewer than 3 days of 'eggs added' is 'not enough days to tell', never a guessed number", stockMeaning({ days: null, eggs: 1650, perDay: 5040, addedDays: 2, what: "Small egg stock" }), "watch", "Small egg stock: 1,650 eggs (55 trays), not enough days to tell how many days of eggs this is.");
ok("stock: the short line says it too", stockShort({ days: null, eggs: 1650, what: "Small egg stock", addedDays: 2 }).text === "1,650 eggs: not enough days to tell.");
is("stock: 4 days is Watch (above normal, under the alert)", stockMeaning({ days: 4, eggs: 200000, what: "Big egg stock" }), "watch", /Plan a sale in the next day or two\.$/);
is("stock: no ledger row is 'not entered', never 0 days", stockMeaning({ days: null, eggs: null, what: "Small egg stock" }), "watch", "Small egg stock: not entered for this day. Enter the egg stock page.");

// ---- feed
is("feed: about normal", feedMeaning({ g: 110, normalG: 112, daysRecorded: 7, daysInWindow: 7 }), "ok", "110 g of feed per bird a day; normal for this age here is 112 g. About normal.");
is("feed: eating less", feedMeaning({ g: 95, normalG: 112, daysRecorded: 7, daysInWindow: 7 }), "watch", /eating 15% less than normal\. Check the feeders, water and the birds\.$/);
is("feed: using more", feedMeaning({ g: 130, normalG: 112, daysRecorded: 6, daysInWindow: 7 }), "watch", /\(feed written on 6 of 7 days\).*16% more than normal/);
is("feed: not recorded says so (never 0 g)", feedMeaning({ g: null, normalG: 112, daysRecorded: 0, daysInWindow: 7 }), "watch", "Feed is not recorded for these days, so feed per bird cannot be judged.");
is("feed: no normal → no reference to compare", feedMeaning({ g: 115, normalG: null, daysRecorded: 7, daysInWindow: 7 }), "ok", "115 g of feed per bird a day. No reference to compare.");

// ---- money per tray
is("cost: a loss per tray is Act, labelled estimate", costMeaning({ revenuePerEgg: 6.23, costPerEgg: 5.2, eggsSold: 4140, missing: [], unpricedEggs: 0 }), "ok", "Each tray sold earned ₹187 and cost about ₹156 to produce: ₹31 a tray left (estimate).");
is("cost: loss", costMeaning({ revenuePerEgg: 4.9, costPerEgg: 5.2, eggsSold: 1000, missing: ["interest"], unpricedEggs: 0 }), "act", "Each tray sold earned ₹147 and cost about ₹156 to produce: ₹9 a tray lost (estimate). Look at the costs and the sale price.");
ok("cost: missing inputs are named in the why", /Not entered: interest/.test(costMeaning({ revenuePerEgg: 4.9, costPerEgg: 5.2, eggsSold: 1000, missing: ["interest"], unpricedEggs: 0 }).why));
is("cost: nothing sold → no per-egg comparison, the cost per tray still shown", costMeaning({ revenuePerEgg: null, costPerEgg: 5.2, eggsSold: 0, missing: [], unpricedEggs: 0 }), "ok", /No priced eggs sold.*₹156 a tray, estimate/);

// ---- verdict sentence
ok("verdict: the brief's example", verdictSentence({ eggs: ["ok", "ok"], deaths: ["ok"], stock: ["ok"], needs: 2, needsTone: "watch" }).text === "Eggs are normal. 2 things need you today.");
ok("verdict: nothing needs you", verdictSentence({ eggs: ["ok"], deaths: ["ok"], stock: ["ok"], needs: 0, needsTone: "ok" }).text === "Eggs are normal. Nothing needs you today." && verdictSentence({ eggs: ["ok"], deaths: ["ok"], stock: ["ok"], needs: 0, needsTone: "ok" }).tone === "ok");
{
  const v = verdictSentence({ eggs: ["watch"], deaths: ["act"], stock: ["act"], needs: 1, needsTone: "watch", when: "this week" });
  ok("verdict: deaths and stock join the sentence; the worst tone wins", v.tone === "act" && v.text === "Eggs are a little low. Deaths are high. Egg stock is piling up. 1 thing needs you this week.", v.text);
  ok("verdict: an Act item in Needs you makes the verdict Act even when the groups are OK", verdictSentence({ eggs: ["ok"], deaths: ["ok"], stock: ["ok"], needs: 1, needsTone: "act" }).tone === "act");
}
ok("worst tone", worstTone(["ok", "watch", null]) === "watch" && worstTone([]) === "ok" && worstTone(["act", "ok"]) === "act");

// ---- every sentence: no "0 eggs" made up for missing data, no NaN / undefined
const all = [
  productionMeaning({ now: null, prev: null, realistic: null, book: null }), deathsMeaning({ per1000: null, deaths: null, normalPer1000: null, normalFrom: null, bookPer1000: null }),
  stockMeaning({ days: null, eggs: null, what: "Egg stock" }), feedMeaning({ g: null, normalG: null, daysRecorded: 0, daysInWindow: 0 }), costMeaning({ revenuePerEgg: null, costPerEgg: null, eggsSold: 0, missing: [], unpricedEggs: 0 }),
];
ok("missing everywhere: never a made-up 0, NaN or undefined", all.every(noBadWords), all.map((m) => m.text).join(" | "));
ok("short sentences: every text under 260 characters", all.concat([productionMeaning({ now: 76, prev: 80, realistic: 84, book: 89 })]).every((m) => m.text.length < 260));

console.log(failed ? `\n${failed} FAILED` : "\nall meaning checks passed");
process.exit(failed ? 1 : 0);
