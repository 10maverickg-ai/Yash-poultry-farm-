// V21: WhatsApp alerts, with a FAKE WhatsApp server on this machine (no real call is ever made).
//   npx tsx scripts/whatsapp-check.mts <fixture-dir>
// Uses the database in DATABASE_URL (default: the local copy; needs migration 0054) under a test farm code, and leaves
// nothing behind. The phone numbers are made up at run time, never written in this file, and never printed.
// Covers: real-day texts (16, 18, 22, 25 Nov), English / Hindi / Both, grouping, trimming at the limit, de-duplication,
// "worse" re-sends, dry run, retry, missing settings, failed calls that never throw, the evening reminder, and that no
// number appears in the logs, the job's answer, this script's output, or git.
import { createServer, type IncomingMessage } from "node:http";
import { execSync } from "node:child_process";
import { randomInt, randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { loadInput } from "./fixtureInput.mts";
import { buildFarmCtx } from "../lib/analytics/ctx";
import { alertsFor, type Alert, type AlertKind } from "../lib/analytics/engine";
import { alertLine, buildFarmSummary, buildSummary, cleanParam, reminderWords, lineFor, LIST_LIMIT, renderTemplate, severityOf, TEMPLATE_TEXT, TEMPLATE_NO_ENTRY, TEMPLATE_SUMMARY } from "../lib/whatsapp/lines";
import { hideNumbers, maskPhone, readWhatsAppEnv, sendTemplate, type WhatsAppEnv } from "../lib/whatsapp/send";
import { normalizePhone } from "../lib/whatsapp/phone";
import { ANIL, YASH } from "../lib/farm";
import { DEFAULT_RETRY_DELAY_MS, runWhatsAppAlerts, sendTestMessage, tablesReady, type Db } from "../lib/whatsapp/runner";

const fx = process.argv[2];
if (!fx) { console.log("SKIP  no fixture folder given: run through scripts/run-all.mts or pass one"); process.exit(0); }

// everything this script prints is kept, to check at the end that no number is in it
const printed: string[] = [];
const say = (s: string) => { printed.push(s); console.log(s); };
let bad = 0;
const ok = (name: string, cond: boolean, detail = "") => { if (!cond) bad++; say(`${cond ? "PASS" : "FAIL"}  ${name}${detail && !cond ? "  " + hideNumbers(detail).slice(0, 300) : ""}`); };

// made-up Indian mobile numbers (+91 and 10 digits starting 9), different every run
const fakeNumber = () => `+919${String(randomInt(0, 1e9)).padStart(9, "0")}`;
const FATHER = fakeNumber();
const OWNER = fakeNumber();
const forms = (n: string) => [n, n.slice(1), n.slice(3), `${n.slice(0, 3)} ${n.slice(3, 8)} ${n.slice(8)}`];
const leaks = (text: string) => [FATHER, OWNER].some((n) => forms(n).some((f) => text.includes(f)));

// ---------------------------------------------------------------- 1. the message words, from the real data
const { ctx } = buildFarmCtx(loadInput(fx));
const day = (d: string) => alertsFor(ctx, d);
const listOf = (d: string, lang: "en" | "hi" | "both") => buildSummary(day(d), lang, d).list;

// 16 Nov, BAB-4 deaths (hand-worked: 21 deaths; its 7 days before, 9–15 Nov: 4+4+3+26+13+6+8 = 64 ÷ 7 = 9.1 a day; 21 is more
// than 2 × 9.1, at least 5, and more than 0.1% of its 9,546 birds → the rule fires). Big eggs: 3,16,890 ÷ 30 = 10,563 trays,
// ÷ 47,991 laid a day = 6.6 days (over the 5-day limit).
const d16 = day("2026-11-16");
const bab4 = d16.find((a) => a.kind === "high_mortality" && a.flockLabel === "BAB-4");
ok("16 Nov: the engine's deaths alert for BAB-4 is there", !!bab4);
ok("16 Nov: English line", !!bab4 && alertLine(bab4, "en") === "BAB-4: 21 birds died on 16 Nov (usual 9)", bab4 && alertLine(bab4, "en"));
ok("16 Nov: Hindi line", !!bab4 && alertLine(bab4, "hi") === "BAB-4: 16 नवंबर को 21 मुर्गियाँ मरीं (आम तौर पर 9)", bab4 && alertLine(bab4, "hi"));
const exp16 = "1) BAB-4: 21 birds died on 16 Nov (usual 9) / BAB-4: 16 नवंबर को 21 मुर्गियाँ मरीं (आम तौर पर 9) • 2) Big eggs piling up on 16 Nov: 10,563 trays, 6.6 days of laying / 16 नवंबर को बड़े अंडे जमा: 10,563 ट्रे, 6.6 दिन का उत्पादन";
ok("16 Nov: the whole list for Papa (Both), word for word", listOf("2026-11-16", "both") === exp16, listOf("2026-11-16", "both"));
const s16 = buildSummary(d16, "both", "2026-11-16");
ok("16 Nov: header and count", s16.header === "16 Nov 2026" && s16.count === "2", `${s16.header} | ${s16.count}`);
ok("16 Nov: the message as Papa reads it",
  renderTemplate(TEMPLATE_SUMMARY, s16.lang, [s16.header], [s16.count, s16.list]) ===
    `Farm alerts for 16 Nov 2026\nNew alerts from the farm app (2): ${exp16} Open the app to see the numbers and what to do.\nSent by the farm app\n[Open app]`);

// V22: one message, a part per farm, each starting with the farm's name (Yash farm first). The Anil farm part here re-uses
// the 16 Nov deaths alert under a Roman label, only to see the layout.
{
  const anilAlert = { ...bab4!, key: `${bab4!.key}|anil`, flockLabel: "BAB-IV", registerLabel: "BAB-IV" };
  const two = buildFarmSummary([{ farm: YASH, alerts: d16 }, { farm: ANIL, alerts: [anilAlert] }], "en", "2026-11-16");
  ok("two farms, English: \"Yash farm: 1) … | Anil farm: 1) …\"", two.list.startsWith("Yash farm: 1) BAB-4: 21 birds died on 16 Nov (usual 9) • 2) Big eggs") && / \| Anil farm: 1\) BAB-IV: 21 birds died on 16 Nov \(usual 9\)$/.test(two.list) && two.count === "3", two.list);
  const twoHi = buildFarmSummary([{ farm: YASH, alerts: d16 }, { farm: ANIL, alerts: [anilAlert] }], "hi", "2026-11-16");
  ok("two farms, Hindi: each part starts with the farm's Hindi name", twoHi.list.startsWith("यश फ़ार्म: 1) ") && twoHi.list.includes(" | अनिल फ़ार्म: 1) "), twoHi.list);
  const twoBoth = buildFarmSummary([{ farm: YASH, alerts: [] }, { farm: ANIL, alerts: [anilAlert] }], "both", "2026-11-16");
  ok("one farm with alerts: only its part, named in both languages", twoBoth.list.startsWith("Anil farm / अनिल फ़ार्म: 1) BAB-IV") && !twoBoth.list.includes("Yash farm"), twoBoth.list);
  ok("the reminder names the farms: \"Yash farm and Anil farm on 29 Nov 2026\"", reminderWords([YASH, ANIL], "2026-11-29", "en") === "Yash farm and Anil farm on 29 Nov 2026" && reminderWords([ANIL], "2026-11-29", "hi") === "अनिल फ़ार्म, 29 नवंबर 2026");
}

// 22 Nov, BAB-4: 15 deaths, but its usual over 15–21 Nov is 8+21+8+13+8+12+11 = 81 ÷ 7 = 11.6 a day; 15 is not more than
// 2 × 11.6 = 23.1, so the engine raises NO deaths alert (the rule is not changed here). The message has the egg build-up only:
// 3,92,310 eggs ÷ 30 = 13,077 trays, ÷ 50,113 a day = 7.8 days.
const d22 = day("2026-11-22");
ok("22 Nov: no deaths alert for BAB-4 (15 deaths vs its usual 11.6 a day is under 2×)", !d22.some((a) => a.kind === "high_mortality"));
ok("22 Nov: the whole list (English)", listOf("2026-11-22", "en") === "1) Big eggs piling up on 22 Nov: 13,077 trays, 7.8 days of laying", listOf("2026-11-22", "en"));
ok("22 Nov: the whole list (Hindi)", listOf("2026-11-22", "hi") === "1) 22 नवंबर को बड़े अंडे जमा: 13,077 ट्रे, 7.8 दिन का उत्पादन", listOf("2026-11-22", "hi"));

// 25 Nov, BAB-6: 6 deaths, usual 1+2+3+1+5+1+2 = 15 ÷ 7 = 2.1 a day (2.8×, and at least 5), but 6 is 0.093% of its 6,454 birds,
// under the 0.1% line → no deaths alert. Feed: 70 bags left, 157 a day used; big eggs 12,602 trays, 7.6 days.
const d25 = day("2026-11-25");
ok("25 Nov: no deaths alert for BAB-6 (6 deaths are under 0.1% of its 6,454 birds)", !d25.some((a) => a.kind === "high_mortality"));
ok("25 Nov: the whole list (English)",
  listOf("2026-11-25", "en") === "1) Feed is very low on 25 Nov: 70 bags left, 157 bags used a day • 2) Big eggs piling up on 25 Nov: 12,602 trays, 7.6 days of laying", listOf("2026-11-25", "en"));

// 18 Nov, low feed stock: closing 27 bags; used over the 7 days 12–18 Nov 147+159+163+158+155+150+163 = 1,095 ÷ 7 = 156.4 a day
const d18 = day("2026-11-18");
const feed18 = d18.find((a) => a.kind === "low_feed_stock");
ok("18 Nov: low feed stock, English", !!feed18 && alertLine(feed18, "en") === "Feed is very low on 18 Nov: 27 bags left, 156 bags used a day", feed18 && alertLine(feed18, "en"));
ok("18 Nov: low feed stock, Hindi", !!feed18 && alertLine(feed18, "hi") === "18 नवंबर को दाना बहुत कम: 27 बोरी बची, रोज़ 156 बोरी लगती है", feed18 && alertLine(feed18, "hi"));
ok("18 Nov: three alerts in one message, in the engine's order", buildSummary(d18, "en", "2026-11-18").list.startsWith("1) Feed is very low on 18 Nov") && buildSummary(d18, "en", "2026-11-18").count === "3");

// every kind and check has English and Hindi words; Hindi falls back to English when it has no words
const base = { segment: "main" as const, date: "2026-11-20", flockId: "f-1", flockLabel: "BAB-9", registerLabel: "BAB-9", flockTag: null, source: null, reason: "x" };
const mk = (kind: AlertKind, facts: Alert["facts"], extra: Partial<Alert> = {}): Alert => ({ ...base, key: `${kind}|2026-11-20|f-1`, kind, facts, ...extra });
const every: Alert[] = [
  mk("production_drop", { hd: 70.1, usual: 78.2, drop: 8.1, twoDays: null }),
  mk("production_drop", { hd: 70.1, usual: 73.4, drop: 3.3, twoDays: 3.1 }),
  mk("high_mortality", { deaths: 15, usual: 5, birds: 9000 }),
  mk("flock_health", { deaths: "12 and 9", usual: 3, hdPrev: 80.7, hdNow: 74.4, fallPct: 8 }),
  mk("feed_anomaly", { variant: "zero_feed", birds: 6400, usual: 20 }),
  mk("feed_anomaly", { variant: "box", box: "Main", used: 145, rows: 140 }, { flockId: null, flockLabel: null }),
  mk("bird_count_anomaly", { from: 6441, to: 6400, extra: -30, deaths: 11, moved: null }),
  mk("bird_count_anomaly", { from: 6441, to: 6500, extra: 40, deaths: 1, moved: 20 }),
  mk("low_feed_stock", { variant: "stock", bags: 27, perDay: 156.4, days: 0.17 }, { flockId: null, flockLabel: null }),
  mk("low_feed_stock", { variant: "shortfall", days: 3 }, { flockId: null, flockLabel: null }),
  mk("egg_buildup", { eggs: 392310, trays: 13077, days: 7.8, sinceSale: 5, small: 0 }, { flockId: null, flockLabel: null }),
  mk("egg_buildup", { eggs: 30000, trays: 1000, days: 6.1, sinceSale: null, small: 1 }, { flockId: null, flockLabel: null, segment: "young" }),
  mk("feed_efficiency", { now: 6.98, before: 7.66, pct: 8.9, group: "Main" }, { flockId: null, flockLabel: null }),
  mk("fcr", { group: "Main", now: 2.38, before: 2.24, vsBook: 2.38, book: 2.13, days: 1 }, { flockId: null, flockLabel: null }),
  mk("fcr", { group: "Young", now: null, before: null, vsBook: 2.36, book: 2.13, days: 3 }, { flockId: null, flockLabel: null }),
  mk("missing_day", { variant: "no_rows" }, { flockId: null, flockLabel: null }),
  mk("missing_day", { variant: "flock" }),
  mk("missing_day", { variant: "egg_section", section: "small" }, { flockId: null, flockLabel: null }),
  mk("missing_day", { variant: "feed_box" }, { flockId: null, flockLabel: null }),
];
const kinds = new Set(every.map((a) => a.kind));
ok("the wording test covers all 10 alert types", kinds.size === 10, [...kinds].join(","));
const dev = /[ऀ-ॿ]/;
for (const a of every) {
  const en = alertLine(a, "en");
  const hi = alertLine(a, "hi");
  ok(`${a.kind}${a.facts?.variant ? ` (${a.facts.variant})` : ""}: English and Hindi words, short and on one line`, !dev.test(en) && dev.test(hi) && en.length < 220 && hi.length < 220 && !/[\n\t]/.test(en + hi) && !/undefined|null|NaN/.test(en + hi), `${en} | ${hi}`);
}
ok("example from the owner's words: \"BAB-9: 15 birds died on 20 Nov (usual 5)\"", alertLine(every[2], "en") === "BAB-9: 15 birds died on 20 Nov (usual 5)", alertLine(every[2], "en"));
const odd = mk("feed_anomaly", { variant: "something new" });
ok("no Hindi words for a check → the English line is used", alertLine(odd, "hi") === alertLine(odd, "en") && alertLine(odd, "en").length > 0, alertLine(odd, "hi"));
ok("Both = English, then Hindi, in one item", lineFor(every[2], "both") === `${alertLine(every[2], "en")} / ${alertLine(every[2], "hi")}`);

// grouping and trimming at the limit
const many: Alert[] = Array.from({ length: 40 }, (_, i) => mk("high_mortality", { deaths: 10 + i, usual: 4, birds: 9000 }, { key: `high_mortality|2026-11-${String(1 + (i % 28)).padStart(2, "0")}|f-${i}`, date: `2026-11-${String(1 + (i % 28)).padStart(2, "0")}`, flockId: `f-${i}`, flockLabel: `BAB-${i}` }));
for (const lang of ["en", "hi", "both"] as const) {
  const s = buildSummary(many, lang, "2026-11-28");
  const whole = s.listed.every((a) => s.list.includes(lineFor(a, lang)));
  const newestKept = Math.min(...s.listed.map((a) => Date.parse(a.date))) >= Math.max(...s.counted.map((a) => Date.parse(a.date)));
  ok(`${lang}: 40 alerts → one message under ${LIST_LIMIT} characters, ending "and N more", every listed line whole, the oldest left out`,
    s.list.length <= LIST_LIMIT && s.listed.length + s.counted.length === 40 && s.counted.length > 0 && s.count === "40" && whole && newestKept && new RegExp(`(and|और) ${s.counted.length} `).test(s.list.slice(-60)),
    `${s.list.length} chars, ${s.listed.length} listed, ${s.counted.length} counted`);
  const body = renderTemplate(TEMPLATE_SUMMARY, s.lang, [s.header], [s.count, s.list]).split("\n")[1];
  ok(`${lang}: the filled message body stays under WhatsApp's 1,024 characters`, body.length <= 1024, String(body.length));
}
const one = buildSummary([many[0]], "en", "2026-11-28");
ok("a single alert: no \"and more\"", one.counted.length === 0 && !/more in the app/.test(one.list));

// WhatsApp's rules for templates and their variables
for (const [name, langs] of Object.entries(TEMPLATE_TEXT)) {
  for (const [lang, t] of Object.entries(langs)) {
    ok(`${name} (${lang}): header at most 60 characters, body does not start or end with a variable`, t.header.length <= 60 && !/^\{\{/.test(t.body) && !/\}\}[.।]?$/.test(t.body.trim()), t.body);
  }
}
ok("a variable never holds a new line, a tab or more than 4 spaces", cleanParam("a\nb\tc      d") === "a b c   d");

// severity: bigger = worse
ok("severity: deaths, eggs drop, fewer days of feed = worse", severityOf(every[2]) === 15 && severityOf(every[0]) === 8.1 && severityOf(every[8])! === -0.17 && severityOf(every[9]) === null);

// numbers, settings
ok("a number is taken with spaces and turned into +91XXXXXXXXXX", (() => { const r = normalizePhone(`${FATHER.slice(0, 3)} ${FATHER.slice(3, 8)} ${FATHER.slice(8)}`); return r.ok && r.e164 === FATHER; })());
ok("a number without the country code is refused, with plain words", (() => { const r = normalizePhone(FATHER.slice(3)); return !r.ok && /\+91/.test(r.message); })());
ok("+91 then 0 is refused; letters are refused; 00 91 is taken", !normalizePhone(`+910${FATHER.slice(4)}`).ok && !normalizePhone("+91 98abc").ok && normalizePhone(`0091${FATHER.slice(3)}`).ok);
ok("a +91 number that is not 10 digits starting 6–9 is refused", !normalizePhone(`+91${"1234567890"}`).ok && !normalizePhone(`${FATHER}1`).ok);
ok("the screen shows only the last 4 digits", maskPhone(FATHER) === `•••• ${FATHER.slice(-4)}` && !leaks(maskPhone(FATHER)));
ok("error text: a number in it is hidden", !leaks(hideNumbers(`Recipient ${FATHER} (or ${FATHER.slice(3)}) is not on WhatsApp`)) && hideNumbers("code 131026").includes("131026"));
const e0 = readWhatsAppEnv({});
ok("no setting has a default: nothing set = no token, no id, dry run, no cron secret", e0.token === null && e0.phoneNumberId === null && e0.enabled === false && e0.cronSecret === null);
ok("only exactly \"true\" switches sending on", ["TRUE", "1", "yes", "on", " true", "true "].every((v) => !readWhatsAppEnv({ WHATSAPP_ALERTS_ENABLED: v }).enabled) && readWhatsAppEnv({ WHATSAPP_ALERTS_ENABLED: "true" }).enabled);

// ---------------------------------------------------------------- 2. the job, against a fake WhatsApp server and the database
const { pool } = await import("../lib/db");
const db = pool as unknown as Db;
if (!(await tablesReady(db))) {
  ok("migration 0054 is applied in this database (needed for the rest)", false);
  await pool.end();
  process.exit(1);
}
const FARM = `TEST_WA_${randomUUID().slice(0, 8)}`;
const FARM2 = `TEST_WB_${randomUUID().slice(0, 8)}`;
type Got = { path: string; auth: string; body: { to: string; template: { name: string; language: { code: string }; components: { type: string; parameters: { text: string }[] }[] } } };
const got: Got[] = [];
let mode: "ok" | "fail" | "fail-once" = "ok";
let failedOnce = false;
const server = createServer((req: IncomingMessage, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const body = JSON.parse(raw || "{}");
    got.push({ path: req.url ?? "", auth: String(req.headers.authorization ?? ""), body });
    const fail = mode === "fail" || (mode === "fail-once" && !failedOnce);
    if (mode === "fail-once") failedOnce = true;
    res.setHeader("content-type", "application/json");
    if (fail) {
      res.statusCode = 400;
      // WhatsApp's errors can carry the number: it must never reach the database or the screen
      res.end(JSON.stringify({ error: { message: `(#131026) Message undeliverable to +${body.to}`, code: 131026 } }));
    } else res.end(JSON.stringify({ messaging_product: "whatsapp", messages: [{ id: `wamid.TEST.${got.length}` }] }));
  });
});
await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const logs: string[] = [];
const reports: unknown[] = [];
const TOKEN = `test-token-${randomUUID()}`;
const liveEnv: WhatsAppEnv = { token: TOKEN, phoneNumberId: "TESTPHONEID", enabled: true, cronSecret: "x" };
const dryEnv: WhatsAppEnv = { ...liveEnv, enabled: false };
const sleeps: number[] = [];
const run = async (env: WhatsAppEnv, alerts: Alert[], asOf: string, now: string, extra: Partial<Parameters<typeof runWhatsAppAlerts>[0]> = {}) => {
  const r = await runWhatsAppAlerts({ db, env, farmCode: FARM, now: new Date(now), send: { baseUrl }, retryDelayMs: 0, sleep: async (ms) => { sleeps.push(ms); }, log: (l) => logs.push(l), loadAlerts: async () => ({ asOf, alerts }), hasEntriesFor: async () => true, ...extra });
  reports.push(r);
  return r;
};
const rows = async (where = "") => (await pool.query(`SELECT alert_key, status, error_text, provider_message_id, recipient_id, batch_id FROM alert_deliveries WHERE farm_code = $1 ${where} ORDER BY id`, [FARM])).rows;
try {
  const ins = async (name: string, phone: string, language: string) => Number((await pool.query(`INSERT INTO alert_recipients (farm_code, name, phone_e164, language) VALUES ($1, $2, $3, $4) RETURNING id`, [FARM, name, phone, language])).rows[0].id);
  const ins2 = async (name: string, phone: string, language: string) => Number((await pool.query(`INSERT INTO alert_recipients (farm_code, name, phone_e164, language) VALUES ($1, $2, $3, $4) RETURNING id`, [FARM2, name, phone, language])).rows[0].id);
  const papa = await ins("Papa (test)", FATHER, "both");
  const me = await ins("Owner (test)", OWNER, "en");
  const MORNING_17 = "2026-11-17T03:00:00Z"; // 08:30 India time
  const EVENING_17 = "2026-11-17T15:00:00Z"; // 20:30 India time

  // dry run: nothing sent, the deliveries say dry_run, the log says counts only
  let r = await run(dryEnv, d16, "2026-11-16", MORNING_17);
  ok("dry run: nothing reaches WhatsApp", got.length === 0);
  ok("dry run: one line per alert per person, written as dry_run", (await rows()).length === 4 && (await rows()).every((x) => x.status === "dry_run"));
  ok("dry run: the log says \"dry run: would send 2 alerts to 2 recipients\"", logs.some((l) => /dry run: would send 2 alerts to 2 recipients/.test(l)), logs.join(" | "));
  r = await run(dryEnv, d16, "2026-11-16", EVENING_17);
  ok("dry run again: the same alerts are not written again", r.newAlerts === 0 && (await rows()).length === 4);

  // live: the dry runs do not count as sent; one message per person, the right template, language and words
  r = await run(liveEnv, d16, "2026-11-16", MORNING_17);
  ok("live: one message per person (2 people, 2 messages)", got.length === 2 && r.sent === 2 && r.messages === 2, `${got.length} ${r.sent}`);
  const toPapa = got.find((g) => g.body.to === FATHER.slice(1));
  const toMe = got.find((g) => g.body.to === OWNER.slice(1));
  ok("live: sent to the right numbers, with the token, at /{phone number id}/messages", !!toPapa && !!toMe && got.every((g) => g.auth === `Bearer ${TOKEN}` && g.path === "/TESTPHONEID/messages"));
  const params = (g: Got | undefined, t: string) => g?.body.template.components.find((c) => c.type === t)?.parameters.map((p) => p.text) ?? [];
  ok("live: template farm_alerts_summary, English template for Both and for English", got.every((g) => g.body.template.name === TEMPLATE_SUMMARY && g.body.template.language.code === "en"));
  ok("live: Papa (Both) gets the hand-worked 16 Nov list", params(toPapa, "header")[0] === "16 Nov 2026" && params(toPapa, "body")[0] === "2" && params(toPapa, "body")[1] === `${FARM}: ${exp16}`, params(toPapa, "body")[1]);
  ok("live: the owner (English) gets English only", !dev.test(params(toMe, "body")[1] ?? "") && (params(toMe, "body")[1] ?? "").startsWith(`${FARM}: 1) BAB-4: 21 birds died on 16 Nov (usual 9)`));
  ok("live: no variable holds a new line or a tab", got.every((g) => g.body.template.components.every((c) => c.parameters.every((p) => !/[\n\t]| {5,}/.test(p.text)))));
  ok("live: the deliveries say sent, with WhatsApp's message id", (await rows("AND status = 'sent'")).length === 4 && (await rows("AND status = 'sent'")).every((x) => String(x.provider_message_id).startsWith("wamid.TEST")));
  const n0 = got.length;
  r = await run(liveEnv, d16, "2026-11-16", EVENING_17);
  ok("live again, nothing new: no message at all (no \"all fine\" message)", got.length === n0 && r.messages === 0);

  // worse: the day's deaths corrected from 21 to 25 → that alert goes again, alone; the same again → nothing
  const worse = d16.map((a) => (a.kind === "high_mortality" ? { ...a, facts: { ...a.facts!, deaths: 25 } } : a));
  r = await run(liveEnv, worse, "2026-11-16", EVENING_17);
  ok("an alert that got worse is sent again (only that one)", got.length === n0 + 2 && params(got[got.length - 1], "body")[0] === "1" && /25 birds died/.test(params(got[got.length - 1], "body")[1]), params(got[got.length - 1], "body")[1]);
  r = await run(liveEnv, worse, "2026-11-16", EVENING_17);
  ok("the same, not worse: not sent again", got.length === n0 + 2);

  // retry: the first call fails, the retry works; the wait is asked for once
  mode = "fail-once"; failedOnce = false;
  sleeps.length = 0;
  r = await run(liveEnv, d18, "2026-11-18", "2026-11-19T03:00:00Z");
  ok("retry: one call failed, retried once after a wait, both people got the message", r.retried === 1 && r.sent === 2 && r.failed === 0 && sleeps.length === 1, JSON.stringify({ retried: r.retried, sent: r.sent, failed: r.failed, sleeps }));
  ok("retry: the failure is written down with WhatsApp's error, the number hidden", (await rows("AND status = 'failed'")).some((x) => /131026/.test(String(x.error_text)) && /number hidden/.test(String(x.error_text))));
  ok(`retry: the wait is ${DEFAULT_RETRY_DELAY_MS / 1000} seconds unless a test asks for less`, DEFAULT_RETRY_DELAY_MS === 30_000);

  // always failing: never throws, written as failed, and the next run includes them again
  mode = "fail";
  r = await run(liveEnv, d25, "2026-11-25", "2026-11-26T03:00:00Z");
  ok("failing calls: the job does not throw; 2 failed after one retry each", r.failed === 2 && r.retried === 2 && r.sent === 0, JSON.stringify(r));
  mode = "ok";
  const before25 = got.length;
  r = await run(liveEnv, d25, "2026-11-25", "2026-11-26T15:00:00Z");
  ok("the next run sends the alerts that failed", got.length === before25 + 2 && r.sent === 2);

  // WhatsApp cannot be reached at all / fetch throws: no throw, written as failed
  const dead = await runWhatsAppAlerts({ db, env: liveEnv, farmCode: FARM, now: new Date("2026-11-21T03:00:00Z"), send: { baseUrl: "http://127.0.0.1:9" }, retryDelayMs: 0, sleep: async () => {}, log: (l) => logs.push(l), loadAlerts: async () => ({ asOf: "2026-11-20", alerts: day("2026-11-20") }), hasEntriesFor: async () => true });
  reports.push(dead);
  ok("WhatsApp not reachable: the job finishes, both messages written as failed", dead.failed === 2 && dead.sent === 0);
  const thrown = await sendTemplate(liveEnv, FATHER, { name: TEMPLATE_SUMMARY, lang: "en", header: ["x"], body: ["1", "x"] }, { fetchImpl: (() => { throw new Error(`boom ${FATHER}`); }) as unknown as typeof fetch });
  ok("a call that throws comes back as a failure, number hidden", !thrown.ok && !leaks(String(thrown.error)));

  // settings missing (sending on, no token): nothing sent, no 30-second wait, the reason written down
  sleeps.length = 0;
  const gotBefore = got.length;
  r = await run({ ...liveEnv, token: null }, day("2026-11-26"), "2026-11-26", "2026-11-27T03:00:00Z");
  ok("token not set: no call, no wait, failed with \"Not set in Vercel: WHATSAPP_TOKEN\"", got.length === gotBefore && sleeps.length === 0 && r.failed === 2 && r.notes.some((n) => /WHATSAPP_TOKEN/.test(n)) && (await rows("AND error_text LIKE '%WHATSAPP_TOKEN%'")).length > 0);

  // a person switched off gets nothing
  await pool.query(`UPDATE alert_recipients SET active = false WHERE id = $1`, [me]);
  r = await run(liveEnv, day("2026-11-27"), "2026-11-27", "2026-11-28T03:00:00Z");
  ok("a person switched off gets nothing", got.slice(-r.sent).every((g) => g.body.to === FATHER.slice(1)) && r.recipients === 1 && r.sent === 1);

  // figures older than yesterday: nothing is sent for them
  r = await run(liveEnv, day("2026-11-24"), "2026-11-24", "2026-11-28T15:00:00Z");
  ok("figures older than yesterday: no alerts sent for them", r.messages === 0 && r.notes.some((n) => /older than yesterday/.test(n)));

  // the evening reminder: once per day, evening only, only when nothing came in
  const gotR = got.length;
  const noFigures = { hasEntriesFor: async () => false };
  r = await run(liveEnv, [], "2026-11-28", "2026-11-29T03:00:00Z", noFigures);
  ok("morning run: no reminder", r.reminder === "not the evening run" && got.length === gotR);
  r = await run(liveEnv, [], "2026-11-28", "2026-11-29T15:00:00Z", { hasEntriesFor: async () => true });
  ok("evening run with figures in: no reminder", r.reminder === "figures are in" && got.length === gotR);
  r = await run(liveEnv, [], "2026-11-28", "2026-11-29T15:00:00Z", noFigures);
  const rem = got[got.length - 1];
  ok("evening run, no figures for today: the reminder template, with the date", r.reminder === "sent" && got.length === gotR + 1 && rem.body.template.name === TEMPLATE_NO_ENTRY && params(rem, "body")[0] === `${FARM} on 29 Nov 2026`, params(rem, "body")[0]);
  r = await run(liveEnv, [], "2026-11-28", "2026-11-29T15:40:00Z", noFigures);
  ok("the reminder goes once for that date", r.reminder === "already sent" && got.length === gotR + 1);

  // V22: two farms in one run (two made-up farm codes). Papa is on both lists → ONE message with a part for each farm; the
  // owner is switched on for the second farm only → one message with that part only. The evening reminder names both.
  // (the owner was switched off for the first farm above and stays off there)
  await ins2("Papa (test)", FATHER, "both");
  await ins2("Owner (test)", OWNER, "en");
  const gotF = got.length;
  const anil16 = d16.filter((a) => a.kind === "high_mortality").map((a) => ({ ...a, key: `${a.key}|f2` }));
  r = await runWhatsAppAlerts({ db, env: liveEnv, farms: [FARM, FARM2], now: new Date("2026-12-01T03:00:00Z"), send: { baseUrl }, retryDelayMs: 0, sleep: async () => {}, log: (l) => logs.push(l),
    loadAlerts: async (f) => (f === FARM ? { asOf: "2026-11-30", alerts: day("2026-11-16").map((a) => ({ ...a, key: `${a.key}|f1`, date: "2026-11-30" })) } : { asOf: "2026-11-30", alerts: anil16.map((a) => ({ ...a, date: "2026-11-30" })) }), hasEntriesFor: async () => true });
  reports.push(r);
  const papaMsg = got.slice(gotF).find((g) => g.body.to === FATHER.slice(1));
  const meMsg = got.slice(gotF).find((g) => g.body.to === OWNER.slice(1));
  ok("two farms: one message per person, not one per farm", got.length === gotF + 2 && r.messages === 2 && r.farms.length === 2, JSON.stringify({ n: got.length - gotF, m: r.messages }));
  ok("two farms: Papa's message has a part for each farm, in order", !!papaMsg && params(papaMsg, "body")[1].startsWith(`${FARM}: 1) `) && params(papaMsg, "body")[1].includes(` | ${FARM2}: 1) `) && params(papaMsg, "body")[0] === "3", papaMsg && params(papaMsg, "body")[1]);
  ok("two farms: the owner (on the second farm only) gets that farm's part only", !!meMsg && params(meMsg, "body")[1].startsWith(`${FARM2}: 1) `) && !params(meMsg, "body")[1].includes(`${FARM}:`), meMsg && params(meMsg, "body")[1]);
  ok("two farms: each farm's deliveries are written under that farm", (await pool.query(`SELECT count(*) FROM alert_deliveries WHERE farm_code = $1 AND alert_key LIKE '%|f2'`, [FARM2])).rows[0].count === "2" && (await pool.query(`SELECT count(*) FROM alert_deliveries WHERE farm_code = $1 AND alert_key LIKE '%|f2'`, [FARM])).rows[0].count === "0");
  const gotE = got.length;
  r = await runWhatsAppAlerts({ db, env: liveEnv, farms: [FARM, FARM2], now: new Date("2026-12-01T15:00:00Z"), send: { baseUrl }, retryDelayMs: 0, sleep: async () => {}, log: (l) => logs.push(l), loadAlerts: async () => ({ asOf: "2026-11-30", alerts: [] }), hasEntriesFor: async () => false });
  reports.push(r);
  const papaRem = got.slice(gotE).find((g) => g.body.to === FATHER.slice(1));
  ok("two farms, evening, no figures on either: Papa gets ONE reminder naming both farms", got.slice(gotE).filter((g) => g.body.to === FATHER.slice(1)).length === 1 && params(papaRem, "body")[0] === `${FARM} and ${FARM2} on 1 Dec 2026`, papaRem && params(papaRem, "body")[0]);

  // the test message: says what is missing; with the settings, sends the summary template with TEST in it
  const t0 = await sendTestMessage({ db, env: { ...dryEnv, token: null, phoneNumberId: null }, farmCode: FARM }, papa);
  ok("test message without the settings: says WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID are not set", !t0.ok && /WHATSAPP_TOKEN/.test(t0.words) && /WHATSAPP_PHONE_NUMBER_ID/.test(t0.words), t0.words);
  const gotT = got.length;
  const t1 = await sendTestMessage({ db, env: dryEnv, farmCode: FARM, send: { baseUrl } }, papa);
  ok("test message works while sending is off (dry run), to ONE person, with TEST content", t1.ok && got.length === gotT + 1 && params(got[got.length - 1], "header")[0] === "TEST" && /TEST/.test(params(got[got.length - 1], "body")[1]) && !leaks(t1.words), t1.words);
  const t2 = await sendTestMessage({ db, env: dryEnv, farmCode: FARM, send: { baseUrl } }, papa);
  ok("a second test within a minute is refused (the screen has no login yet: no spamming)", !t2.ok && /less than a minute/.test(t2.words) && got.length === gotT + 1, t2.words);

  // the tables missing in a database: the job says so and does not throw
  const broken: Db = { query: async () => { throw new Error("relation \"alert_recipients\" does not exist"); } };
  const rb = await runWhatsAppAlerts({ db: broken, env: liveEnv, farmCode: FARM, log: (l) => logs.push(l) });
  ok("tables not in the database: the job finishes with a plain note", rb.notes.some((n) => /migration 0054/.test(n)));

  // ---------------------------------------------------------------- 3. no number anywhere it should not be
  const stored = (await rows()).map((x) => JSON.stringify(x)).join("\n");
  ok("no number in the job's log lines", !leaks(logs.join("\n")) && logs.length > 5);
  ok("no number in the job's answers", !leaks(JSON.stringify(reports)));
  ok("no number in the error texts written down", !leaks(stored));
} finally {
  await pool.query(`DELETE FROM alert_deliveries WHERE farm_code = ANY($1::text[])`, [[FARM, FARM2]]);
  await pool.query(`DELETE FROM alert_recipients WHERE farm_code = ANY($1::text[])`, [[FARM, FARM2]]);
  server.close();
}
const left = Number((await pool.query(`SELECT (SELECT count(*) FROM alert_deliveries WHERE farm_code = ANY($1::text[])) + (SELECT count(*) FROM alert_recipients WHERE farm_code = ANY($1::text[])) AS n`, [[FARM, FARM2]])).rows[0].n);
ok("nothing is left behind in the database", left === 0);
await pool.end();

// git: no phone number in any tracked file (Indian mobile with or without +91, or any + and 10 to 15 digits)
let gitHits = "";
try {
  gitHits = execSync(String.raw`git grep -nIE "(\+|00)91[ -]?[6-9][0-9]{4}[ -]?[0-9]{5}|(^|[^0-9a-zA-Z_.-])[6-9][0-9]{9}([^0-9a-zA-Z_]|$)|\+[1-9][0-9]{9,14}([^0-9]|$)" -- . ":!package-lock.json"`, { encoding: "utf8", cwd: new URL("..", import.meta.url).pathname, stdio: ["ignore", "pipe", "ignore"] });
} catch (e) {
  gitHits = (e as { status?: number }).status === 1 ? "" : "git grep did not run";
}
ok("git: no phone number in any file in the repository", gitHits.trim() === "", `${gitHits.split("\n").length} lines (not printed)`);
ok("this script's own output has no number in it", !leaks(printed.join("\n")));
process.exit(bad ? 1 : 0);
